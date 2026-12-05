// Semantic recall (5 Dec 2026): the one job nothing of ours did. The four /memory/* tools store and return by key;
// these two find a saved note by MEANING, on the SAME store and the SAME namespace secret rather than a second family.
//
// The store's own behaviour is driven directly, and the route is driven through the real paywalled Worker with a
// stubbed Workers AI (bge-m3), so the embedding costs nothing.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const path = require('node:path');
const Module = require('node:module');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

/** Loads a src/lib module in Node so a pure helper can be driven directly. */
async function loadCapacity() {
  const out = await build({ entryPoints: ['src/lib/capacity.ts'], bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const mod = new Module('capacity.cjs', null);
  mod.filename = path.resolve('capacity.cjs');
  mod.paths = Module._nodeModulePaths(process.cwd());
  mod._compile(out.outputFiles[0].text, mod.filename);
  return mod.exports;
}

const FACILITATOR_FIXTURE = `export function buildFacilitator(){return {
  getSupported: async () => ({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', assetTransferMethod: 'eip3009' } }], extensions: [] }),
  verify: async () => ({ isValid: true, payer: '0x' + '1'.repeat(40) }),
  settle: async () => ({ success: true, network: 'eip155:8453', transaction: '0x' + '2'.repeat(64), payer: '0x' + '1'.repeat(40), amount: '10000' }),
};}`;

// Workers AI is stubbed through a wrapper module (Miniflare's bindings cannot carry a function): the alias is a fixed
// word list, so the closest note to "what currency should invoices use" is the SEK one by construction, not by luck.
const AI_STUB = `
import core from "./core.mjs";
const WORDS = { currency: [1, 0, 0, 0], invoices: [0, 1, 0, 0], sek: [0, 0, 1, 0], weather: [0, 0, 0, 1] };
export default { fetch(req, env, ctx) {
  env.AI = { run: async (model, input) => {
    // The real bge-m3 answers { data: number[][] }, which is the shape /ai/embed reads (routes/ai-text.ts).
    const texts = Array.isArray(input?.text) ? input.text : [input?.text ?? ''];
    return { data: texts.map((t) => Object.keys(WORDS).filter((w) => t.toLowerCase().includes(w)).map((w) => WORDS[w]).reduce((a, b) => a.map((x, i) => x + b[i]), [0, 0, 0, 0])) };
  } };
  return core.fetch(req, env, ctx);
} }`;

let coreScript;
let mf;
before(async () => {
  const b = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers', 'node:*'],
    plugins: [
      { name: 'url', setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true })); } },
      { name: 'fixtures', setup(b) {
        b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: 'facilitator-fixture', namespace: 'fix-fac' }));
        b.onLoad({ filter: /.*/, namespace: 'fix-fac' }, () => ({ loader: 'js', contents: FACILITATOR_FIXTURE }));
      } },
    ] });
  coreScript = b.outputFiles[0].text;
  mf = new Miniflare(convertV4MiniflareOptions({
    name: 'test',
    // The first module is the entry point, so the AI wrapper comes first and imports the real Worker.
    modules: [
      { type: 'ESModule', path: '/worker.mjs', contents: AI_STUB },
      { type: 'ESModule', path: '/core.mjs', contents: coreScript },
    ],
    modulesRoot: '/',
    compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'on', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://rpc.invalid' },
    outboundService: async (r) => {
      const path = new URL(r.url).pathname;
      if (path.endsWith('/supported')) return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2' } }], extensions: [] });
      if (path.endsWith('/verify') || path.endsWith('/settle')) {
        const body = r.method === 'POST' ? await r.json() : undefined;
        const auth = body?.paymentPayload?.payload?.authorization ?? {};
        if (path.endsWith('/verify')) return Response.json({ isValid: true, payer: auth.from });
        return Response.json({ success: true, transaction: '0x' + 'b'.repeat(64), network: 'eip155:8453', payer: auth.from });
      }
      return new Response('fixture', { status: 404 });
    } }));
});
after(async () => { await mf?.dispose(); });

const O = 'https://api.test';
const NS = 'test-namespace-abcdef123456';

function payload(requirements, nonce = '3'.repeat(64)) {
  return Buffer.from(JSON.stringify({ x402Version: 2, resource: { url: O + '/memory/note' }, accepted: requirements,
    payload: { signature: '0x' + 'a'.repeat(130), authorization: { from: '0x' + '1'.repeat(40), to: requirements.payTo, value: requirements.amount, validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + 300), nonce: '0x' + nonce } } })).toString('base64');
}

/** One paid call: quote the path, sign the quote's own requirements, run it. */
async function paid(path, nonce) {
  const quote = await mf.dispatchFetch(O + path, { headers: { accept: 'application/json' } });
  if (quote.status !== 402) return { status: quote.status, body: await quote.json(), headers: quote.headers };
  const requirements = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64')).accepts[0];
  const r = await mf.dispatchFetch(O + path, { headers: { accept: 'application/json', 'PAYMENT-SIGNATURE': payload(requirements, nonce) } });
  return { status: r.status, body: await r.json(), headers: r.headers };
}

test('both tools quote a payment and an unpaid call never runs them', async () => {
  for (const p of ['/memory/note', '/memory/recall']) {
    const quote = await mf.dispatchFetch(O + p + (p === '/memory/note' ? '?text=x' : '?query=x'), { headers: { accept: 'application/json' } });
    assert.equal(quote.status, 402, `${p} quotes a payment: ${quote.status}`);
    const quoted = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64').toString('utf8'));
    assert.match(String(quoted.error ?? ''), /[Pp]ayment required/);
  }
});

test('a paid note is saved and recalled by meaning, ranked above an unrelated note', async () => {
  const put = await paid(`/memory/note?namespace=${NS}&key=currency&text=${encodeURIComponent('The owner wants Swedish invoices in SEK, not USD.')}`, 'a'.repeat(64));
  assert.equal(put.status, 200, JSON.stringify(put.body).slice(0, 200));
  assert.equal(put.body.saved, true);
  assert.equal(put.body.size, 49);
  assert.ok(put.body.expiresAt, 'the expiry is named');
  assert.ok(put.headers.has('PAYMENT-RESPONSE'), 'the payment settled');

  // An unrelated note in the SAME namespace, so the ranking is a real comparison.
  await paid(`/memory/note?namespace=${NS}&key=sky&text=${encodeURIComponent('The weather tomorrow is sunny and warm.')}`, 'b'.repeat(64));

  const recall = await paid(`/memory/recall?namespace=${NS}&query=${encodeURIComponent('what currency should invoices use')}`, 'c'.repeat(64));
  assert.equal(recall.status, 200);
  assert.equal(recall.body.results.length, 2, 'both notes are candidates');
  assert.equal(recall.body.results[0].key, 'currency', 'the invoice note ranks first for the invoice query');
  assert.equal(recall.body.results[1].key, 'sky');
  assert.ok(recall.body.results[0].score > recall.body.results[1].score, 'the score orders them');
  assert.ok(recall.body.results[0].score >= 0 && recall.body.results[0].score <= 1, 'cosine similarity is in [0,1]');
  assert.equal(recall.body.results[0].text, 'The owner wants Swedish invoices in SEK, not USD.');
});

test('a limit of 1 returns the closest note only, and an empty namespace answers count 0', async () => {
  await paid(`/memory/note?namespace=${NS}&key=currency&text=${encodeURIComponent('The owner wants Swedish invoices in SEK, not USD.')}`, 'd'.repeat(64));
  const one = await paid(`/memory/recall?namespace=${NS}&query=${encodeURIComponent('invoices currency')}&limit=1`, 'e'.repeat(64));
  assert.equal(one.body.count, 1);
  assert.equal(one.body.results.length, 1);

  const empty = await paid(`/memory/recall?namespace=${NS}-empty-abcd1234&query=${encodeURIComponent('anything at all')}`, 'f'.repeat(64));
  assert.equal(empty.status, 200, 'an empty namespace is not an error');
  assert.equal(empty.body.count, 0);
  assert.deepEqual(empty.body.results, []);
});

test('the four shipped memory tools stay exactly as they were', async () => {
  // A plain /memory/set value carries no vector, so /memory/recall does not return it - and it still reads back by key.
  const set = await paid(`/memory/set?namespace=${NS}&key=plain&value=${encodeURIComponent('{"language":"en"}')}`, '1'.repeat(64));
  assert.equal(set.status, 200);
  assert.equal(set.body.saved, true);
  assert.equal(set.body.price, undefined, 'no price field leaks into the answer');
  const get = await paid(`/memory/get?namespace=${NS}&key=plain`, '2'.repeat(64));
  assert.equal(get.status, 200);
  assert.equal(get.body.value, '{"language":"en"}');
  // And the plain value is not returned by a recall: a caller learns the difference rather than losing the value.
  const recall = await paid(`/memory/recall?namespace=${NS}&query=${encodeURIComponent('language')}`, '3'.repeat(64));
  const keys = recall.body.results.map((r) => r.key);
  assert.ok(!keys.includes('plain'), 'a plain value is not searched, and the answer says why');
  assert.match(recall.body.notice ?? '', /\/memory\/note/);
});

test('a bad namespace is refused before anything is written or charged', async () => {
  const bad = await paid(`/memory/note?namespace=short&key=k&text=${encodeURIComponent('x')}`, '4'.repeat(64));
  assert.equal(bad.status, 400, JSON.stringify(bad.body).slice(0, 160));
  const noText = await paid(`/memory/note?namespace=${NS}&key=k`, '5'.repeat(64));
  assert.equal(noText.status, 400);
  const noQuery = await paid(`/memory/recall?namespace=${NS}`, '6'.repeat(64));
  assert.equal(noQuery.status, 400);
});

test('the free paths refuse both new tools and keep the four shipped KV tools free', async () => {
  for (const p of ['/memory/note', '/memory/recall']) {
    const trial = await mf.dispatchFetch(O + p + (p === '/memory/note' ? '?text=x' : '?query=x'), { headers: { accept: 'application/json', 'x-free-trial': '1' } });
    assert.equal(trial.status, 402, `${p} runs a model, so it is not a free call`);
  }
  // The free set itself is read from the repo's own list (lib/capacity.ts), which is what every free path asks:
  // the four shipped tools spend only KV and stay free, the two new ones run a model and do not.
  const { freeEligible } = await loadCapacity();
  for (const p of ['/memory/set', '/memory/get', '/memory/list', '/memory/delete']) assert.equal(freeEligible(p), true, `${p} stays free-eligible`);
  for (const p of ['/memory/note', '/memory/recall']) assert.equal(freeEligible(p), false, `${p} is excluded from the free calls`);
});