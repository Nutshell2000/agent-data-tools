// Agent state (4 Dec 2026): the store's own behaviour, in a real KV. The two jobs 1gateway.dev sells 153 endpoints
// for and we sold none of (measured: the market's largest single payment, $9.590 in one call, went to it).
//
// The fixture is a tiny Worker that names the store's exports explicitly, so the module is not eval'd (a bundler
// refuses an eval'd import) and each test gets a real KVNamespace reached through the handler's env argument.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const FIXTURE = `
import { agentScope, readRow, writeRow, touchRow, listRows, kvKey, kvPrefix, normalizeKey, daysParam, MAX_KEYS } from "./src/lib/agent-store";
// Every entry takes (kv, ...args) so the dispatch is uniform; the pure helpers ignore the kv.
const fns = {
  agentScope: (kv, caller, bucket) => agentScope(kv, caller, bucket),
  readRow: (kv, scope, key) => readRow(kv, scope, key),
  writeRow: (kv, scope, key, value, days) => writeRow(kv, scope, key, value, days),
  touchRow: (kv, scope, key, days) => touchRow(kv, scope, key, days),
  listRows: (kv, scope, limit) => listRows(kv, scope, limit),
  kvKey: (kv, scope, key) => kvKey(scope, key),
  kvPrefix: (kv, scope) => kvPrefix(scope),
  normalizeKey: (kv, raw) => normalizeKey(raw),
  daysParam: (kv, d) => daysParam(d),
  MAX_KEYS: () => MAX_KEYS,
  // Two raw KV helpers, so the test can fill a namespace and count its rows without reaching into the store.
  __put: (kv, key, value, opts) => kv.put(key, value, opts),
  __list: async (kv, prefix, limit) => { const p = await kv.list({ prefix, limit }); return p.keys.map((k) => k.name); },
};
export default {
  async fetch(r, env) {
    const [name, argsJson] = (await r.text()).split("\\u0000");
    const args = JSON.parse(argsJson || "[]");
    const kv = env[r.headers.get("x-kv") ?? "STORE"];
    try {
      const v = await fns[name](kv, ...args);
      return Response.json({ ok: v === undefined ? null : v });
    } catch (e) {
      return Response.json({ err: String((e && e.message) || e) });
    }
  },
};`;

let mf;
/** The store's own cap, read once from the module so a fill matches exactly. */
let MAX_KEYS = 500;
/** Call one store export against one test namespace. */
const call = (name, args, kv = 'A') =>
  mf.dispatchFetch('https://w.test/', { method: 'POST', headers: { 'x-kv': kv, 'content-type': 'text/plain' }, body: `${name}\u0000${JSON.stringify(args)}` }).then((r) => r.json());

before(async () => {
  const b = await build({ stdin: { contents: FIXTURE, resolveDir: process.cwd(), sourcefile: 'store-fixture.ts' }, bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers'] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01',
    kvNamespaces: ['A', 'B', 'C', 'D'] }));
  const read = (await call('MAX_KEYS', [])).ok;
  if (typeof read === 'number') MAX_KEYS = read;
});
after(async () => { await mf?.dispose(); });

/** Fill one namespace to MAX_KEYS rows directly (one KV write each, as the store does), oldest first. */
async function fill(kv, scope) {
  for (let i = 0; i < MAX_KEYS; i++) {
    const key = (await call('kvKey', [scope, 'k' + String(i).padStart(4, '0')], kv)).ok;
    await call('__put', [key, JSON.stringify({ v: 'v' + i, x: Date.now() + 7 * 86400000, t: 1000 + i }), { expirationTtl: 7 * 86400, metadata: { t: 1000 + i } }], kv);
  }
}
const listPrefix = (kv, prefix) => call('__list', [prefix, 1000], kv);

test('a namespace is stable for a caller and differs per bucket and per caller', async () => {
  const a = (await call('agentScope', ['0xabc', 'default'])).ok;
  const b = (await call('agentScope', ['0xabc', 'default'])).ok;
  const c = (await call('agentScope', ['0xabc', 'other'])).ok;
  const d = (await call('agentScope', ['0xdef', 'default'])).ok;
  assert.equal(a.length, 64);
  assert.equal(a, b, 'the same caller and bucket always map to the same namespace');
  assert.notEqual(a, c, 'a different bucket is a different namespace');
  assert.notEqual(a, d, 'a different caller is a different namespace');
  // No KV and no caller: null, so the tool answers 503 rather than another caller's state.
  const noKv = await mf.dispatchFetch('https://w.test/', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'agentScope\u0000["0xabc","default"]' }).then((r) => r.json());
  assert.equal(noKv.ok, null, 'no KV binding: null');
  assert.equal((await call('agentScope', ['', 'default'])).ok, null, 'no caller: null');
});

test('a written row reads back with its TTL, an expired row reads as absent, and a touch extends it', async () => {
  const sc = (await call('agentScope', ['0xabc', 'default'], 'B')).ok;
  const put = (await call('writeRow', [sc, 'k1', 'hello', 7], 'B')).ok;
  assert.equal(put.v, 'hello');
  assert.ok(put.x > Date.now(), 'the TTL is in the future');
  assert.equal((await call('readRow', [sc, 'k1'], 'B')).ok.v, 'hello', 'the row reads back');
  // A key never written reads as absent.
  assert.equal((await call('readRow', [sc, 'never'], 'B')).ok, null, 'a missing key reads as absent');
  // A row whose stored expiry has passed reads as absent, even while KV still holds it.
  await call('writeRow', [sc, 'short', 'value', 7], 'B');
  const sk = (await call('kvKey', [sc, 'short'], 'B')).ok;
  await call('__put', [sk, JSON.stringify({ v: 'value', x: Date.now() - 1000, t: Date.now() - 2000 }), { expirationTtl: 7 * 86400 }], 'B');
  assert.equal((await call('readRow', [sc, 'short'], 'B')).ok, null, 'an expired row reads as absent, never as a value');
  const touched = (await call('touchRow', [sc, 'k1', 30], 'B')).ok;
  const after = (await call('readRow', [sc, 'k1'], 'B')).ok;
  assert.ok(touched.x > put.x, 'a touch extends the TTL');
  assert.equal(after.v, 'hello', 'a touch keeps the value');
  assert.equal((await call('touchRow', [sc, 'nope', 7], 'B')).ok, null, 'touching a missing row is null');
});

test('list returns keys newest first with no cursor, and a caller never sees another namespace', async () => {
  const sc = (await call('agentScope', ['0xabc', 'default'], 'C')).ok;
  await call('writeRow', [sc, 'a', '1', 7], 'C');
  await new Promise((r) => setTimeout(r, 5));
  await call('writeRow', [sc, 'b', '22', 7], 'C');
  const page = (await call('listRows', [sc, 200], 'C')).ok;
  assert.deepEqual(page.rows.map((r) => r.key), ['b', 'a'], 'newest touched first');
  assert.deepEqual(page.rows.map((r) => r.chars), [2, 1]);
  assert.equal(page.cursor, null, 'a complete page has no cursor');
  const other = (await call('agentScope', ['0xdef', 'default'], 'C')).ok;
  assert.equal((await call('listRows', [other, 200], 'C')).ok.rows.length, 0, 'another caller sees nothing of this namespace');
});

test('a namespace at MAX_KEYS evicts the oldest touched row, and the write still lands', async () => {
  const sc = (await call('agentScope', ['0xabc', 'default'], 'D')).ok;
  const prefix = (await call('kvPrefix', [sc], 'D')).ok;
  await fill('D', sc);
  const before = (await listPrefix('D', prefix)).ok.length;
  await call('writeRow', [sc, 'kNEW', 'newest', 7], 'D');
  const after = (await listPrefix('D', prefix)).ok.length;
  assert.equal(before, MAX_KEYS, `the namespace was filled to its cap: ${before}`);
  assert.equal(after, MAX_KEYS, `the namespace stays at its cap: ${after}`);
  assert.equal((await listPrefix('D', prefix + 'kNEW')).ok.length, 1, 'the newest write landed');
  assert.equal((await listPrefix('D', prefix + 'k0000')).ok.length, 0, 'the oldest row was evicted to make room');
});

test('key and days inputs are refused before anything is written', async () => {
  assert.match((await call('normalizeKey', ['bad key!'])).err, /must be 1-64 characters/);
  assert.match((await call('normalizeKey', [''])).err, /must be 1-64 characters/);
  assert.equal((await call('normalizeKey', ['ok.key-1_2'])).ok, 'ok.key-1_2');
  assert.equal((await call('daysParam', [null])).ok, 7, 'an absent parameter is the default');
  assert.equal((await call('daysParam', [''])).ok, 7, 'an empty parameter is the default');
  assert.equal((await call('daysParam', ['   '])).ok, 7, 'a blank parameter is the default');
  assert.equal((await call('daysParam', ['90'])).ok, 90);
  assert.match((await call('daysParam', ['0'])).err, /whole number from 1 to 90/);
  assert.match((await call('daysParam', ['1.5'])).err, /whole number from 1 to 90/);
  assert.match((await call('daysParam', ['abc'])).err, /whole number from 1 to 90/);
  assert.equal((await call('daysParam', ['500'])).ok, 90, 'a huge TTL is held to the ceiling');
});