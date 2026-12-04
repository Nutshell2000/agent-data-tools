// 4 Dec 2026: crawlers that followed our Stripe buy buttons opened ~280 checkout sessions in one day (opening a payment
// link creates one). Every Stripe checkout link on a page is rel="nofollow", the per-request /credits?back=… copies are
// noindex and out of robots.txt, and nothing a person sees or a payment header changes.
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { build } = require('esbuild');
const Module = require('node:module');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const asset = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
let mf, L;
before(async () => {
  const entry = require.resolve('../src/lib/checkout-links.ts');
  const lib = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const mod = new Module(entry, null); mod.filename = entry; mod._compile(lib.outputFiles[0].text, entry); L = mod.exports;
  const b = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false, logLevel: 'silent', external: ['cloudflare:workers', 'node:*'], plugins: [{ name: 'fixture-facilitator', setup(b) {
    b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true }));
    b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: 'fixture', namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ loader: 'js', contents: `export function buildFacilitator(){return {
      getSupported:async()=>({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453',extra:{name:'USD Coin',version:'2',asset:'${asset}',assetTransferMethod:'eip3009'}}],extensions:[]}),
      verify:async()=>({isValid:false,invalidReason:'fixture'}), settle:async()=>({success:false,errorReason:'fixture'})
    }}` }));
  } }] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'on', MPP_EVM: 'off', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid', STRIPE_READ_KEY: 'rk_test_fixture' },
    outboundService: async () => new Response('not used', { status: 500 }) }));
});
after(async () => { await mf?.dispose(); });

const browser = { accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' };
const stripeAnchors = (html) => (html.match(/<a\b[^>]*>/gi) || []).filter((t) => /href="https:\/\/(buy|billing)\.stripe\.com\//i.test(t));

test('the rewrite adds nofollow to Stripe links only, keeps an existing rel and leaves other links alone', () => {
  assert.equal(L.withNofollowCheckout('<a class="buy" href="https://buy.stripe.com/abc?client_reference_id=tool_x">$1</a>'), '<a rel="nofollow" class="buy" href="https://buy.stripe.com/abc?client_reference_id=tool_x">$1</a>');
  assert.equal(L.withNofollowCheckout('<a href="https://billing.stripe.com/p/1" rel="noopener">x</a>'), '<a href="https://billing.stripe.com/p/1" rel="noopener nofollow">x</a>');
  const already = '<a rel="nofollow" href="https://buy.stripe.com/a">x</a>';
  assert.equal(L.withNofollowCheckout(already), already);
  const other = '<a href="/credits">x</a> <a href="https://stripe.com/docs">docs</a>';
  assert.equal(L.withNofollowCheckout(other), other);
  assert.equal(L.isPerRequestCreditsPage(new URL('https://h.test/credits?back=%2Fpdf%2Ftext')), true);
  assert.equal(L.isPerRequestCreditsPage(new URL('https://h.test/credits')), false);
});

test('/credits?back=… : every Stripe buy link is nofollow and the page is noindex', async () => {
  const res = await mf.dispatchFetch('https://api.test/credits?back=%2Fpdf%2Ftext', { headers: browser });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  const anchors = stripeAnchors(await res.text());
  assert.ok(anchors.length >= 4, `expected the pack buttons, found ${anchors.length}`);
  for (const a of anchors) assert.match(a, /\brel="[^"]*\bnofollow\b/, a);
  assert.ok(anchors.some((a) => /client_reference_id=tool_/.test(a)), 'the buyer reference is kept');
});

test('/credits itself stays indexable while its Stripe links are nofollow', async () => {
  const res = await mf.dispatchFetch('https://api.test/credits', { headers: browser });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-robots-tag'), null);
  for (const a of stripeAnchors(await res.text())) assert.match(a, /\brel="[^"]*\bnofollow\b/, a);
});

test('the browser paywall keeps its 402 and payment header, and its Stripe links are nofollow', async () => {
  const res = await mf.dispatchFetch('https://api.test/weather?lat=59.33&lon=18.07', { headers: browser });
  assert.equal(res.status, 402);
  assert.ok(res.headers.get('payment-required'));
  const anchors = stripeAnchors(await res.text());
  assert.ok(anchors.length >= 1, 'the paywall shows card buy buttons');
  for (const a of anchors) assert.match(a, /\brel="[^"]*\bnofollow\b/, a);
});

test('robots.txt keeps the per-request credits pages out', async () => {
  const text = await (await mf.dispatchFetch('https://api.test/robots.txt')).text();
  assert.ok(text.split('\n').includes('Disallow: /credits?back='), text);
});
