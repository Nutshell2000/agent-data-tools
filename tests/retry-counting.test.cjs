// A v2 payment refused for its form only is sent on once, written our way, and counted once (21 Nov 2026):
// - a stale echo of our listing extensions ("extension_echo_mismatch") is dropped and the payment goes through;
// - the first pass of such a payment is neither a refusal nor a second attempt in the funnel and /metrics;
// - x402 v1 refusals say whether the address or the amount was wrong.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const O = 'https://agent-data-tools.test';
const PAY_TO = '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5';
const PAYER = '0x1111111111111111111111111111111111111111';
let mf, H;

before(async () => {
  const url = { name: 'url', setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true })); } };
  const worker = await build({ bundle: true, format: 'esm', platform: 'browser', write: false, logLevel: 'silent', external: ['cloudflare:workers', 'node:*'], plugins: [url],
    stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `import app, { Metrics } from './src/index.ts'; export { Metrics }; export default app;` } });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: worker.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO, NETWORK: 'eip155:8453', PAYWALL: 'on', QUOTE_CACHE: 'off', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid', PUBLIC_SITE_ORIGIN: O },
    outboundService: async (r) => {
      const u = new URL(r.url);
      if (u.hostname === 'fixture.invalid' && u.pathname.endsWith('/verify')) return Response.json({ isValid: true, payer: PAYER });
      if (u.hostname === 'fixture.invalid' && u.pathname.endsWith('/settle')) return Response.json({ success: true, transaction: '0x' + 'cd'.repeat(32), network: 'eip155:8453', payer: PAYER });
      if (u.hostname === 'fixture.invalid') return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2' } }], extensions: [], signers: {} });
      // The tool's own upstream (MET Norway and the geocoder): a small fixed answer.
      if (/geocod|nominatim|open-meteo/.test(u.hostname)) return Response.json({ results: [{ name: 'London', latitude: 51.5, longitude: -0.12, country: 'United Kingdom' }] });
      return Response.json({ properties: { meta: { updated_at: '2026-11-21T10:00:00Z' }, timeseries: [{ time: '2026-11-21T10:00:00Z', data: { instant: { details: { air_temperature: 8 } } } }] } });
    } }));
  const b = await build({ entryPoints: [require.resolve('@x402/core/http')], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} }; new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require); H = m.exports;
});
after(async () => { await mf?.dispose(); });

const day = () => new Date().toISOString().slice(0, 10);
const funnel = async () => ((await (await mf.dispatchFetch(`${O}/revenue`)).json()).funnel.days[day()] ?? {});
const payload = async (path, change) => {
  const quote = await mf.dispatchFetch(`${O}${path}`, { headers: { accept: 'application/json', 'user-agent': 'node' } });
  await quote.text();
  const required = H.decodePaymentRequiredHeader(quote.headers.get('payment-required'));
  const accepted = required.accepts.find((a) => a.network === 'eip155:8453');
  const now = Math.floor(Date.now() / 1000);
  const p = { x402Version: 2, resource: required.resource, accepted, payload: { signature: '0x' + 'ab'.repeat(65),
    authorization: { from: PAYER, to: accepted.payTo, value: accepted.amount, validAfter: String(now - 60), validBefore: String(now + 300), nonce: '0x' + Math.random().toString(16).slice(2).padEnd(64, '3').slice(0, 64) } } };
  change?.(p, required);
  return p;
};

test('a stale extension echo is dropped and the payment goes through; it counts as one attempt and one sale, no refusal', async () => {
  const before = await funnel();
  const p = await payload('/uuid', (p, required) => {
    // An echo of the Bazaar listing as a buyer's stored copy had it: same key, different info.
    const bazaar = JSON.parse(JSON.stringify(required.extensions?.bazaar ?? {}));
    bazaar.info = { ...(bazaar.info ?? {}), input: { type: 'http', method: 'GET', queryParams: { city: 'an older example' } } };
    p.extensions = { bazaar };
  });
  // Without the retry (its marker set) the library refuses this payment for the echo: the retry is what saves it.
  const unretried = await mf.dispatchFetch(`${O}/uuid`, { headers: { accept: 'application/json', 'user-agent': 'node', 'x-accepted-aligned': '1', 'payment-signature': H.encodePaymentSignatureHeader(p) } });
  await unretried.text();
  assert.equal(unretried.status, 402);
  assert.equal(H.decodePaymentRequiredHeader(unretried.headers.get('payment-required')).error, 'extension_echo_mismatch');
  p.payload.authorization.nonce = '0x' + '44'.repeat(32);
  const res = await mf.dispatchFetch(`${O}/uuid`, { headers: { accept: 'application/json', 'user-agent': 'node', 'payment-signature': H.encodePaymentSignatureHeader(p) } });
  const text = await res.text();
  assert.equal(res.status, 200, `paid on the retry: ${text.slice(0, 200)}`);
  assert.ok(res.headers.get('payment-response'), 'with a receipt');
  let now = before;
  const d = (k) => (now[`http:/uuid:${k}`] ?? 0) - (before[`http:/uuid:${k}`] ?? 0);
  for (let i = 0; i < 20 && d('settled') < 1; i++) { await new Promise((s) => setTimeout(s, 500)); now = await funnel(); }
  assert.equal(d('settled'), 1);
  assert.equal(d('attempt'), 1, 'one attempt for the retried payment (the control carries the retry marker, so it is not a new attempt), not two');
  assert.equal(d('refused_format') + d('refused_amount') + d('refused_network'), 1, 'only the unretried call is a refusal; the retried first pass is not');
});

test('a payment with no echo and our terms is not retried; a real refusal is still counted', async () => {
  const before = await funnel();
  const p = await payload('/uuid?version=4', (p) => { p.accepted = { ...p.accepted, amount: '1' }; });
  const res = await mf.dispatchFetch(`${O}/uuid?version=4`, { headers: { accept: 'application/json', 'user-agent': 'node', 'payment-signature': H.encodePaymentSignatureHeader(p) } });
  await res.text();
  assert.equal(res.status, 402, 'a different amount is never aligned');
  let now = before;
  const d = (k) => (now[`http:/uuid:${k}`] ?? 0) - (before[`http:/uuid:${k}`] ?? 0);
  for (let i = 0; i < 20 && d('refused_format') < 1; i++) { await new Promise((s) => setTimeout(s, 500)); now = await funnel(); }
  assert.equal(d('attempt'), 1);
  assert.equal(d('refused_format'), 1, 'counted as the refusal it is');
});
