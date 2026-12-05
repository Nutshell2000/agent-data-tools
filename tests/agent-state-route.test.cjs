// Agent state through the route (4 Dec 2026): the store's own tests call its functions directly, so this harness
// drives the real paywalled Worker with a fixture facilitator, a stubbed AI (the embedding model) and a real KV,
// and proves the jobs a buyer actually asks for: put then read back, list, delete, an absent key answering
// value=null, one wallet never reaching another wallet's state, and the free path refusing all seven.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const Module = require('node:module');
const path = require('node:path');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

/** Loads a src/lib module in Node (esbuild to CJS), so a pure helper can be driven directly. */
const load = async (entry, name = 'agent-route-loaded.mjs') => {
  const out = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const mod = new Module(name, null);
  mod.filename = path.resolve(name);
  mod.paths = Module._nodeModulePaths(process.cwd());
  mod._compile(out.outputFiles[0].text, mod.filename);
  return mod.exports;
};

const FACILITATOR_FIXTURE = `export function buildFacilitator(){return {
  getSupported: async () => ({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', assetTransferMethod: 'eip3009' } }], extensions: [] }),
  verify: async () => ({ isValid: true, payer: '0x' + '1'.repeat(40) }),
  settle: async () => ({ success: true, network: 'eip155:8453', transaction: '0x' + '2'.repeat(64), payer: '0x' + '1'.repeat(40), amount: '3000' }),
};}`;

// Workers AI is stubbed through a wrapper module: Miniflare's bindings cannot carry a function, so the isolate's
// entry point is wrapped and env.AI is replaced before the Worker sees it (lib/ai.ts calls env.AI.run). The stub
// answers a deterministic vector per text, so a search's ranking is reproducible, and no metered money is spent.
const AI_STUB = `
import core from "./core.mjs";
export default {
  fetch(req, env, ctx) {
    env.AI = { run: async (model, input) => {
      const texts = Array.isArray(input?.text) ? input.text : [input?.text ?? ''];
      return { data: texts.map((t) => ({ embedding: [...t].slice(0, 64).map((c) => (c.codePointAt(0) % 97) / 97) })) };
    } };
    return core.fetch(req, env, ctx);
  },
}`;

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
    // The first module is the entry point (measured with tests/_ai-probe.mjs): the AI wrapper must come first,
    // and it imports the real Worker as ./core.mjs.
    modules: [
      { type: 'ESModule', path: '/worker.mjs', contents: AI_STUB },
      { type: 'ESModule', path: '/core.mjs', contents: coreScript },
    ],
    modulesRoot: '/',
    defaultPersist: null,
    compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'on', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://rpc.invalid', MPP_SECRET_KEY: 'agent-state-mpp-test-secret' },
    outboundService: async (r) => {
      if (r.url === 'https://fixture.invalid/') return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', assetTransferMethod: 'eip3009' } }], extensions: [] });
      const path = new URL(r.url).pathname;
      // The facilitator as the Worker sees it (tests/mpp-evm.test.cjs's own shape): /supported, /verify and /settle.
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

function payload(requirements, payer = '1'.repeat(40), nonce = '3'.repeat(64)) {
  return Buffer.from(JSON.stringify({ x402Version: 2, resource: { url: O + '/agent/kv/put' }, accepted: requirements,
    payload: { signature: '0x' + 'a'.repeat(130), authorization: { from: '0x' + payer, to: requirements.payTo, value: requirements.amount, validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + 300), nonce: '0x' + nonce } } })).toString('base64');
}

/** One paid call: quote the path, sign the quote's own requirements, and run it. */
async function paid(path, payer, nonce, extraHeaders = {}) {
  const quote = await mf.dispatchFetch(O + path, { headers: { accept: 'application/json' } });
  if (quote.status !== 402) return { status: quote.status, body: await quote.json(), headers: quote.headers };
  const requirements = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64')).accepts[0];
  const r = await mf.dispatchFetch(O + path, { headers: { accept: 'application/json', 'PAYMENT-SIGNATURE': payload(requirements, payer, nonce), ...extraHeaders } });
  return { status: r.status, body: await r.json(), headers: r.headers };
}

test('all seven tools quote a price, and an unpaid call never runs them', async () => {
  for (const p of ['/agent/kv/put', '/agent/kv/get', '/agent/kv/list', '/agent/kv/delete', '/agent/memory/put', '/agent/memory/search', '/agent/memory/delete']) {
    const quote = await mf.dispatchFetch(O + p + (p.endsWith('/put') || p.endsWith('/search') ? '' : '?key=x' ) + (p === '/agent/memory/search' ? '?query=x' : ''), { headers: { accept: 'application/json' } });
    assert.equal(quote.status, 402, `${p} quotes a payment: ${quote.status}`);
    const quoted = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64').toString('utf8'));
    assert.match(String(quoted.error ?? ''), /[Pp]ayment required/, `${p} answers with the payment header`);
  }
  // An unpaid call with no payment header at all is the same 402, never the store.
  const r = await mf.dispatchFetch(O + '/agent/kv/get?key=last-run', { headers: { accept: 'application/json' } });
  assert.equal(r.status, 402);
});

test('a paid put writes, the same key reads back, and a missing key answers value=null', async () => {
  const put = await paid('/agent/kv/put?key=last-run&value=' + encodeURIComponent('{"cursor":1842,"note":"read to the last article"}'), '1'.repeat(40), 'a'.repeat(64));
  assert.equal(put.status, 200, JSON.stringify(put.body).slice(0, 200));
  assert.equal(put.body.stored, true);
  assert.equal(put.body.chars, 49, 'the stored length is the value\'s own length');
  assert.ok(put.body.expiresAt, 'the expiry is named');
  assert.ok(put.headers.has('PAYMENT-RESPONSE'), 'the payment settled');

  const get = await paid('/agent/kv/get?key=last-run', '1'.repeat(40), 'b'.repeat(64));
  assert.equal(get.status, 200);
  assert.equal(get.body.found, true);
  assert.equal(get.body.value, '{"cursor":1842,"note":"read to the last article"}');

  const missing = await paid('/agent/kv/get?key=never-written', '1'.repeat(40), 'c'.repeat(64));
  assert.equal(missing.status, 200, 'an absent key is not an error');
  assert.equal(missing.body.found, false);
  assert.equal(missing.body.value, null);
});

test('list names the keys with sizes and expiry, delete removes one, and a second delete says deleted=false', async () => {
  const payer = '2'.repeat(40);
  await paid('/agent/kv/put?key=a&value=one&bucket=work', payer, 'd'.repeat(64));
  await new Promise((r) => setTimeout(r, 3));
  await paid('/agent/kv/put?key=b&value=two22&bucket=work', payer, 'e'.repeat(64));
  const list = await paid('/agent/kv/list?bucket=work', payer, 'f'.repeat(64));
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.keys.map((k) => k.key), ['b', 'a'], 'newest touched first');
  assert.deepEqual(list.body.keys.map((k) => k.chars), [5, 3]);
  assert.equal(list.body.cursor, null);

  const del = await paid('/agent/kv/delete?key=b&bucket=work', payer, '1'.repeat(64));
  assert.equal(del.body.deleted, true);
  const again = await paid('/agent/kv/delete?key=b&bucket=work', payer, '2'.repeat(64));
  assert.equal(again.body.deleted, false, 'a second delete says so rather than guessing');
  assert.equal((await paid('/agent/kv/get?key=b&bucket=work', payer, '3'.repeat(64))).body.found, false);
});

test('one wallet reads its own state and never another wallet\'s, and a bucket stays apart', async () => {
  const payer = '3'.repeat(40);
  await paid('/agent/kv/put?key=mine&value=secret&bucket=private', payer, '4'.repeat(64));
  const other = await paid('/agent/kv/get?key=mine&bucket=private', '4'.repeat(40), '5'.repeat(64));
  assert.equal(other.body.found, false, 'another wallet reaches nothing of this namespace');
  const same = await paid('/agent/kv/get?key=mine&bucket=private', payer, '6'.repeat(64));
  assert.equal(same.body.found, true);
  const wrongBucket = await paid('/agent/kv/get?key=mine&bucket=public', payer, '7'.repeat(64));
  assert.equal(wrongBucket.body.found, false, 'a different bucket is a different namespace');
});

test('the payer is read from every paid rail, and a forged header cannot name another wallet', async () => {
  // The route test above drives the paywalled Worker; this one drives the reader itself, because the payer is the
  // whole security property of this family. Every rail this service offers is answered: x402 v2 (PAYMENT-SIGNATURE),
  // x402 v1 (X-PAYMENT) and MPP (Authorization: Payment evm/charge), each in its own encoding.
  const { payerFromHeaders } = await load('src/lib/agent-store.ts');
  const signed = (from) => Buffer.from(JSON.stringify({ x402Version: 2, payload: { authorization: { from } } })).toString('base64');
  const b64u = (from) => Buffer.from(JSON.stringify({ payload: { authorization: { from } } })).toString('base64url');
  const A = '0x' + '1'.repeat(40), B = '0x' + 'ab'.repeat(20);
  assert.equal(payerFromHeaders((n) => (n === 'payment-signature' ? signed(A) : undefined)), A, 'x402 v2: the signer of the verified payment');
  assert.equal(payerFromHeaders((n) => (n === 'x-payment' ? signed(A) : undefined)), A, 'x402 v1: the same address under the v1 header');
  assert.equal(payerFromHeaders((n) => (n === 'authorization' ? 'Payment evm/charge ' + b64u(A) : undefined)), A, 'MPP: the EIP-3009 authorization signer, base64url');
  // A caller-supplied address is never read: the only sources are the signed payment headers.
  assert.equal(payerFromHeaders((n) => (n === 'x-payer' ? B : n === 'payer' ? B : n === 'wallet' ? B : undefined)), undefined, 'a query or header naming a wallet is ignored');
  // A header the paywall did not verify cannot name a wallet either.
  assert.equal(payerFromHeaders((n) => (n === 'payment-signature' ? 'not-base64-json' : undefined)), undefined, 'an unreadable payment header is undefined, not a guess');
  assert.equal(payerFromHeaders(() => undefined), undefined, 'no payment at all is undefined, so the tool answers 503 and charges nothing');
});

test('a note is saved and recalled by meaning, with a score, and delete forgets it', async () => {
  const payer = '5'.repeat(40);
  const put = await paid('/agent/memory/put?text=' + encodeURIComponent('The owner wants Swedish invoices in SEK, not USD.') + '&id=user-prefers-metric', payer, '8'.repeat(64));
  assert.equal(put.status, 200, JSON.stringify(put.body).slice(0, 200));
  assert.equal(put.body.stored, true);
  const search = await paid('/agent/memory/search?query=' + encodeURIComponent('what currency should invoices use') + '&bucket=default', payer, '9'.repeat(64));
  assert.equal(search.status, 200);
  assert.equal(search.body.results.length, 1, 'the stored note is recalled');
  assert.equal(search.body.results[0].id, 'user-prefers-metric');
  assert.equal(search.body.results[0].text, 'The owner wants Swedish invoices in SEK, not USD.');
  assert.ok(typeof search.body.results[0].score === 'number' && search.body.results[0].score >= 0 && search.body.results[0].score <= 1);
  const del = await paid('/agent/memory/delete?id=user-prefers-metric', payer, 'a'.repeat(64));
  assert.equal(del.body.deleted, true);
  const empty = await paid('/agent/memory/search?query=' + encodeURIComponent('what currency should invoices use'), payer, 'b'.repeat(64));
  assert.equal(empty.body.count, 0, 'a deleted note is not recalled');
});

test('a bad key, a missing required field and an over-long value are refused before any write', async () => {
  const payer = '6'.repeat(40);
  const badKey = await paid('/agent/kv/put?key=bad%20key&value=x', payer, 'c'.repeat(64));
  assert.equal(badKey.status, 400, JSON.stringify(badKey.body).slice(0, 200));
  const noValue = await paid('/agent/kv/put?key=k', payer, 'd'.repeat(64));
  assert.equal(noValue.status, 400);
  const noKey = await paid('/agent/kv/get', payer, 'e'.repeat(64));
  assert.equal(noKey.status, 400);
  const big = await paid('/agent/kv/put?key=big&value=' + encodeURIComponent('x'.repeat(8001)), payer, 'f'.repeat(64));
  assert.equal(big.status, 400, 'a value past MAX_VALUE is refused');
  assert.match(String(big.body.error ?? ''), /8,000|8000/);
});

test('the free paths refuse every tool in this family', async () => {
  for (const p of ['/agent/kv/put', '/agent/kv/get', '/agent/kv/list', '/agent/kv/delete', '/agent/memory/put', '/agent/memory/search', '/agent/memory/delete']) {
    const trial = await mf.dispatchFetch(O + p + (p === '/agent/kv/put' ? '?key=x&value=y' : p === '/agent/memory/put' ? '?text=y' : p === '/agent/memory/search' ? '?query=y' : '?key=x'), { headers: { accept: 'application/json', 'x-free-trial': '1' } });
    assert.equal(trial.status, 402, `${p} is not a free call`);
  }
});