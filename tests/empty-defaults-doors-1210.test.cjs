// 10 Dec 2026: a door (entry path) answers a flagged empty HTTP call with its canonical's documented default.
// Live evidence: /status put /dns/records first among paid failures — 7 paid calls answered "400 name is
// required [sent nothing]" — because EMPTY_CALL_DEFAULTS was keyed by the requested path only, while the canonical
// /dns/lookup answered example.com. The fallback now resolves through ENTRY_OF (src/tools.ts).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

async function load(entry) {
  const b = await build({ entryPoints: [entry], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}

test('empty flagged call on a door uses the canonical default', async () => {
  const T = await load('src/tools.ts');
  const EP = await load('src/routes/entry-paths.ts');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('NET'); };
  const env = new Proxy({}, { get: () => undefined });
  try {
    const doors = Object.entries(EP.ENTRY_OF).filter(([, canon]) => Object.hasOwn(T.EMPTY_CALL_DEFAULTS, canon));
    // The known doors over defaulted canonicals: /dns/records, /llm/chat, /chat/completions, /pdf/extract,
    // /pdf/to-text, plus the price doors /token/price, /price/crypto, /token-price-api.
    assert.ok(doors.length >= 8, `expected at least the 8 known doors over defaulted canonicals, got ${doors.length}`);
    for (const [door, canon] of doors) {
      assert.ok(Object.hasOwn(T.TOOLS, door), `${door} is served`);
      // No flag: the tool refuses a plain empty call (400 on input validation, or 502 when the canonical's
      // documented default fills all required inputs and the network then fails).
      await assert.rejects(T.TOOLS[door](env, () => undefined), (e) => e.status >= 400, `${door} still refuses a plain empty call`);
      // With the HTTP route's flag, the canonical's default is swapped in; the cut network fails later, not at the input check.
      await assert.rejects(T.TOOLS[door](env, (n) => (n === T.NO_INPUT ? '1' : undefined)), (e) => e.status !== 400, `${door} accepts the flagged empty call (canonical ${canon})`);
      // A caller that names the main input keeps it: send the default's own value under its real name.
      const d = T.EMPTY_CALL_DEFAULTS[canon].input;
      const first = Object.keys(d)[0];
      await assert.rejects(T.TOOLS[door](env, (n) => (n === first ? d[first] : undefined)), (e) => e.status !== 400, `${door} keeps a named ${first}`);
    }
  } finally { globalThis.fetch = realFetch; }
});
