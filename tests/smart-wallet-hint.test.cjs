// Smart-contract wallet refusals (21 Nov 2026): a payment refused because an undeployed smart wallet signed without its
// ERC-6492 deployment data gets the exact fix and the ways to pay that need no wallet change; other refusals are untouched.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const O = 'https://agent-data-tools.test';
const PAY_TO = '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5';
let mf, H, refusal = 'smart';
const REASONS = {
  // As seen on /status in production: the facilitator's reason carries the Go error after the code.
  smart: { isValid: false, invalidReason: 'invalid_exact_evm_payload_signature: failed to unpack result: abi: attempting to unmarshal an empty string while arguments are expected', payer: '0x1111111111111111111111111111111111111111' },
  funds: { isValid: false, invalidReason: 'insufficient_funds', invalidMessage: 'contract call failed', payer: '0x1111111111111111111111111111111111111111' },
};

before(async () => {
  const url = { name: 'url', setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true })); } };
  const worker = await build({ bundle: true, format: 'esm', platform: 'browser', write: false, logLevel: 'silent', external: ['cloudflare:workers', 'node:*'], plugins: [url],
    stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `import app, { Metrics } from './src/index.ts'; export { Metrics }; export default app;` } });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: worker.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO, NETWORK: 'eip155:8453', PAYWALL: 'on', QUOTE_CACHE: 'off', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid', PUBLIC_SITE_ORIGIN: O },
    outboundService: async (r) => {
      const u = new URL(r.url);
      if (u.hostname !== 'fixture.invalid') return new Response('offline', { status: 503 });
      if (u.pathname.endsWith('/verify')) return Response.json(REASONS[refusal]);
      if (u.pathname.endsWith('/settle')) return Response.json({ success: false, errorReason: 'not expected' });
      return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2' } }], extensions: [], signers: {} });
    } }));
  H = await (async () => {
    const b = await build({ entryPoints: [require.resolve('@x402/core/http')], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
    const m = { exports: {} }; new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require); return m.exports;
  })();
});
after(async () => { await mf?.dispose(); });

const pay = async (path) => {
  const quote = await mf.dispatchFetch(`${O}${path}`, { headers: { accept: 'application/json', 'user-agent': 'node' } });
  await quote.text();
  const required = H.decodePaymentRequiredHeader(quote.headers.get('payment-required'));
  const accepted = required.accepts.find((a) => a.network === 'eip155:8453');
  const now = Math.floor(Date.now() / 1000);
  const payload = { x402Version: 2, resource: required.resource, accepted, payload: {
    signature: '0x' + 'ab'.repeat(65),
    authorization: { from: '0x1111111111111111111111111111111111111111', to: accepted.payTo, value: accepted.amount, validAfter: String(now - 60), validBefore: String(now + 300), nonce: '0x' + '22'.repeat(32) } } };
  return mf.dispatchFetch(`${O}${path}`, { headers: { accept: 'application/json', 'user-agent': 'node', 'payment-signature': H.encodePaymentSignatureHeader(payload) } });
};

test('a smart-wallet signature refusal names the fix and the ways to pay without a wallet change; nothing is charged', async () => {
  refusal = 'smart';
  const res = await pay('/weather');
  const text = await res.text();
  assert.equal(res.status, 402);
  const hint = res.headers.get('x-payment-hint');
  assert.ok(hint, 'X-Payment-Hint is set');
  for (const words of ['ERC-6492', 'deploy the wallet first', 'MPP on Tempo', `${O}/credits`, 'Nothing was charged']) assert.ok(hint.includes(words), words);
  assert.ok(Buffer.byteLength(hint) < 1024, 'the hint stays small');
  if ((res.headers.get('content-type') ?? '').includes('json')) { const b = JSON.parse(text); assert.equal(b.paymentHint, hint, 'and in the JSON body'); assert.ok(b.hint && b.hint !== hint, 'the general hint is kept'); }
  assert.match(H.decodePaymentRequiredHeader(res.headers.get('payment-required')).error ?? '', /unmarshal an empty/, 'the facilitator reason still reaches the buyer');
});

test('other refusals and plain quotes get no hint', async () => {
  refusal = 'funds';
  const res = await pay('/weather');
  await res.text();
  assert.equal(res.status, 402);
  assert.equal(res.headers.get('x-payment-hint'), null);
  const quote = await mf.dispatchFetch(`${O}/weather`, { headers: { accept: 'application/json', 'user-agent': 'node' } });
  await quote.text();
  assert.equal(quote.headers.get('x-payment-hint'), null);
});
