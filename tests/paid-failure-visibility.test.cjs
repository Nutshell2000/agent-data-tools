// A call that PAID and then failed must be visible on /status apart from an unpaid probe's 400
// (3 Dec 2026: 11 of /scrape's 28 payment attempts answered an error, and /status showed the tool
// successRate 1 with 14 undifferentiated "buyerErrors" — nobody could tell 11 lost sales from 3 bad inputs).
// Real Worker in Miniflare: a fixture facilitator, a target that refuses automated readers, and the real
// Durable Object counter behind /status.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const FACILITATOR = `export function buildFacilitator(){return {
  getSupported: async () => ({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', assetTransferMethod: 'eip3009' } }], extensions: [] }),
  verify: async () => ({ isValid: true, payer: '0x' + '1'.repeat(40) }),
  settle: async () => ({ success: true, network: 'eip155:8453', transaction: '0x' + '2'.repeat(64), payer: '0x' + '1'.repeat(40), amount: '2000' }),
};}`;

let mf;
before(async () => {
  const b = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers', 'node:*', 'url', 'node:url'],
    plugins: [
      { name: 'url', setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true })); } },
      { name: 'fixture', setup(b) {
        b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: 'facilitator-fixture', namespace: 'fix-fac' }));
        b.onLoad({ filter: /.*/, namespace: 'fix-fac' }, () => ({ loader: 'js', contents: FACILITATOR }));
      } },
    ] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'off', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid' },
    outboundService: async (r) => {
      const u = new URL(r.url);
      if (u.hostname === 'fixture.invalid') return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', assetTransferMethod: 'eip3009' } }], extensions: [] });
      if (u.pathname === '/botwall') return new Response('forbidden', { status: 403 });
      return new Response('<html lang="en"><head><title>Static fixture</title></head><body><main><h1>Useful article</h1><p>' + "Research evidence. ".repeat(12) + '</p></main></body></html>', { headers: { 'content-type': 'text/html' } });
    } }));
});
after(async () => { await mf?.dispose(); });

const O = 'https://api.test';
const target = 'https://public.example/botwall';
const path = '/scrape?url=' + encodeURIComponent(target);
function payload(requirements, nonce) {
  return Buffer.from(JSON.stringify({ x402Version: 2, resource: { url: O + path }, accepted: requirements,
    payload: { signature: '0x' + 'a'.repeat(130), authorization: { from: '0x' + '1'.repeat(40), to: requirements.payTo, value: requirements.amount, validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + 300), nonce: '0x' + nonce } } })).toString('base64');
}
const paid = async (url, nonce) => {
  const quote = await mf.dispatchFetch(O + url, { headers: { accept: 'application/json' } });
  const requirements = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64')).accepts[0];
  return mf.dispatchFetch(O + url, { headers: { accept: 'application/json', 'PAYMENT-SIGNATURE': payload(requirements, nonce) } });
};

test('a paid call that fails is counted apart on /status, and an unpaid bad input is not', async () => {
  // 1. A paid call on a bot wall: the tool answered 422 after the payment was verified.
  const refused = await paid(path, '3'.repeat(64));
  assert.equal(refused.status, 422, 'the bot wall is refused');
  assert.equal(refused.headers.has('PAYMENT-RESPONSE'), false, 'nothing was settled');

  // 2. An unpaid request with a bad input: the paywall answers 402 before the input is ever validated, so it is a
  // quote (a "challenged" counter), never a failure at all.
  const unpaid = await mf.dispatchFetch(O + '/scrape?url=not-a-url', { headers: { accept: 'application/json' } });
  assert.equal(unpaid.status, 402, 'an unpaid request is quoted, not failed');

  // 3. /status must separate them.
  const status = await (await mf.dispatchFetch(O + '/status', { headers: { accept: 'application/json' } })).json();
  const row = status.tools.find((t) => t.path === '/scrape');
  assert.ok(row, '/scrape is on /status');
  assert.equal(row.paidFailures, 1, 'the paid call that failed is counted');
  // buyerErrors keeps its total (the paid failure is still a caller-side error), and the unpaid quote added nothing
  // to either counter: the two are now separable, which is the whole point.
  assert.equal(row.buyerErrors, 1, 'the total is unchanged and nothing unpaid was counted as a failure');
  assert.ok(status.paidFailures >= 1, 'the summary carries it too');
  // And the reason is still on the page, so the failure can be explained without logs.
  assert.ok((row.topFailures ?? []).some((f) => /refused automated access/.test(f.reason)), 'the reason is named');
  // successRate keeps its meaning (server errors only) and does not move because of a caller error.
  assert.equal(row.serverErrors, 0);
  assert.ok(row.successRate === null || row.successRate === 1, 'a caller error never lowers the success rate');
});