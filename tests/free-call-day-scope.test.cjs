// 30 Nov 2026: the free-call caller rows are day-scoped, and the Durable Object compacts the old days. Both came
// from one measurement: Cloudflare refused every write with "Exceeded allowed rows written in Durable Objects free
// tier" because `free:caller:<hash>` rows were written once per distinct caller and never deleted, which stopped
// the free trials AND the money ledger (they share one object) - and a caller returning the next UTC day was still
// counted at their previous day's three.
const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const { build } = require('esbuild');

async function load(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const m = new Module(entry, module); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}

let lib;
before(async () => { lib = await load(require.resolve('../src/lib/free-calls.ts')); });

/** A storage that behaves like the Durable Object's: a Map, a transaction, a paged list and a delete. */
function storage(rows = new Map()) {
  let pending = Promise.resolve();
  return { rows, storage: {
    async get(key) { return rows.get(key); },
    async put(key, value) { rows.set(key, value); },
    async delete(keys) { for (const k of [].concat(keys)) rows.delete(k); },
    async list(options = {}) {
      const out = new Map();
      for (const [k, v] of [...rows.entries()].sort()) {
        if (options.prefix && !k.startsWith(options.prefix)) continue;
        if (options.start && k < options.start) continue;
        if (out.size >= (options.limit ?? 1000)) break;
        out.set(k, v);
      }
      return out;
    },
    transaction(callback) {
      const next = pending.then(() => callback({
        get: async (key) => rows.get(key),
        put: async (key, value) => { rows.set(key, value); },
        delete: async (keys) => { for (const k of [].concat(keys)) rows.delete(k); },
        list: async (options = {}) => {
          const out = new Map();
          for (const [k, v] of [...rows.entries()].sort()) {
            if (options.prefix && !k.startsWith(options.prefix)) continue;
            if (options.start && k < options.start) continue;
            if (out.size >= (options.limit ?? 1000)) break;
            out.set(k, v);
          }
          return out;
        },
      }));
      pending = next.catch(() => {});
      return next;
    },
  } };
}

test('a caller starts again on the next UTC day, and yesterday rows are compacted away', async () => {
  const { storage: store, rows } = storage();
  // Today: the caller takes their three.
  assert.equal(await lib.takeFreeCall(store, 'caller-a', '2026-11-28', 3), 2);
  assert.equal(await lib.takeFreeCall(store, 'caller-a', '2026-11-28', 3), 1);
  assert.equal(await lib.takeFreeCall(store, 'caller-a', '2026-11-28', 3), 0);
  assert.equal(await lib.takeFreeCall(store, 'caller-a', '2026-11-28', 3), null, 'the per-caller limit holds');
  // Yesterday's row exists too (written before the fix, and still readable for its own day).
  assert.equal(await lib.takeFreeCall(store, 'caller-a', '2026-11-27', 3), 2, 'a new day is a new allowance');
  // An old day, from before the day-scoped keys: it must be deletable.
  assert.equal(await lib.takeFreeCall(store, 'caller-a', '2026-11-20', 3), 2);
  // Today, which the compaction must never touch.
  assert.equal(await lib.takeFreeCall(store, 'caller-a', '2026-11-30', 3), 2);

  assert.equal(await lib.readFreeTrialState(store, 'caller-a', '2026-11-28', 3), 'exhausted');
  assert.equal(await lib.readFreeTrialState(store, 'caller-a', '2026-11-27', 3), 'available');
  assert.equal(await lib.readFreeTrialState(store, 'caller-a', '2026-11-30', 3), 'available', 'a later day is not blocked by an earlier one');

  const before = rows.size;
  assert.ok(before >= 4, `caller and day rows for two days: ${before}`);
  // The compaction runs with keepDays 3: 26 Nov and older go, 28 and 30 Nov stay.
  const removed = await lib.compactFreeCallRows(store, '2026-11-30', 3);
  assert.ok(removed >= 1, `the older day's rows are deleted (removed ${removed})`);
  assert.deepEqual([...rows.keys()].filter((k) => k.includes('2026-11-20')), [], 'the old day is gone');
  assert.ok([...rows.keys()].some((k) => k.includes('2026-11-28')), 'the recent day stays');
  assert.ok([...rows.keys()].some((k) => k.includes('2026-11-30')), 'today stays');
});

test('a refund gives the call back on the same day only', async () => {
  const { storage: store, rows } = storage();
  assert.equal(await lib.takeFreeCall(store, 'caller-b', '2026-11-29', 3), 2);
  await lib.refundFreeCall(store, 'caller-b', '2026-11-29');
  assert.equal(await lib.readFreeTrialState(store, 'caller-b', '2026-11-29'), 'available', 'the refund put it back');
  // A refund for another day does not invent a row for it.
  await lib.refundFreeCall(store, 'caller-b', '2026-11-29');
  const keys = [...rows.keys()].filter((k) => k.startsWith('free:caller:'));
  assert.ok(keys.every((k) => k.includes('2026-11-29')), 'refunds stay on their own day');
});