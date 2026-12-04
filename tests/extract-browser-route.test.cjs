// The browser escalation THROUGH THE ROUTE (3 Dec 2026 fix): the module's own tests call extractInBrowser
// directly, and the staging proof on 4 Dec answered 422 TARGET_REFUSED without a browser launch, so this
// harness drives the real paywalled GET and asserts the recovery happens on the route a buyer actually calls.
// Real Worker in Miniflare: a fixture facilitator (nothing is settled), a fixture hosted browser, and a
// target that refuses automated readers.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const PUPPETEER_FIXTURE = `
let lastUrl = "about:blank";
export default { launch: async () => {
  globalThis.__launches = (globalThis.__launches ?? 0) + 1;
  console.info('FIXTURE BROWSER LAUNCH #' + globalThis.__launches);
  return { newPage: async () => ({
    setRequestInterception: async () => {}, on: () => {}, setViewport: async () => {},
    goto: async (u) => { lastUrl = u; return { status: () => 200 }; },
    content: async () => '<html lang="en"><head><title>Rendered fixture</title></head><body><main><h1>Rendered article</h1><p>' + "Rendered body text. ".repeat(20) + "</p></main></body></html>",
    url: () => lastUrl,
  }), close: async () => {} };
} };`;

const FACILITATOR_FIXTURE = `export function buildFacilitator(){return {
  getSupported: async () => ({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', assetTransferMethod: 'eip3009' } }], extensions: [] }),
  verify: async () => ({ isValid: true, payer: '0x' + '1'.repeat(40) }),
  settle: async () => ({ success: true, network: 'eip155:8453', transaction: '0x' + '2'.repeat(64), payer: '0x' + '1'.repeat(40), amount: '2000' }),
};}`;

let mf;
before(async () => {
  const b = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers', 'node:*'],
    plugins: [
      { name: 'url', setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true })); } },
      { name: 'fixtures', setup(b) {
        b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: 'facilitator-fixture', namespace: 'fix-fac' }));
        b.onLoad({ filter: /.*/, namespace: 'fix-fac' }, () => ({ loader: 'js', contents: FACILITATOR_FIXTURE }));
        b.onResolve({ filter: /^@cloudflare\/puppeteer$/ }, () => ({ path: 'puppeteer-fixture', namespace: 'fix-pup' }));
        b.onLoad({ filter: /.*/, namespace: 'fix-pup' }, () => ({ loader: 'js', contents: PUPPETEER_FIXTURE }));
      } },
    ] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'on', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid', EXTRACT_BROWSER_DAILY_CAP: '1000', BROWSER: {}, BROWSER_DAILY_CAP: '1000' },
    outboundService: async (r) => {
      const u = new URL(r.url);
      if (u.hostname === 'fixture.invalid') return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', assetTransferMethod: 'eip3009' } }], extensions: [] });
      // A target that refuses automated readers (the reason the escalation exists).
      if (u.pathname === '/botwall') return new Response('forbidden', { status: 403 });
      if (u.pathname === '/nope') return new Response('not here', { status: 404 });
      return new Response('<html lang="en"><head><title>Static fixture</title></head><body><main><h1>Useful article</h1><p>' + "Research evidence. ".repeat(12) + '</p></main></body></html>', { headers: { 'content-type': 'text/html' } });
    } }));
});
after(async () => { await mf?.dispose(); });

const O = 'https://api.test';
const target = 'https://public.example/botwall';
const path = '/scrape?url=' + encodeURIComponent(target);

function payload(requirements, nonce = '3'.repeat(64)) {
  return Buffer.from(JSON.stringify({ x402Version: 2, resource: { url: O + path }, accepted: requirements,
    payload: { signature: '0x' + 'a'.repeat(130), authorization: { from: '0x' + '1'.repeat(40), to: requirements.payTo, value: requirements.amount, validAfter: '0', validBefore: String(Math.floor(Date.now() / 1000) + 300), nonce: '0x' + nonce } } })).toString('base64');
}

const paid = async () => {
  const quote = await mf.dispatchFetch(O + path, { headers: { accept: 'application/json' } });
  assert.equal(quote.status, 402, 'the quote');
  const requirements = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64')).accepts[0];
  return mf.dispatchFetch(O + path, { headers: { accept: 'application/json', 'PAYMENT-SIGNATURE': payload(requirements) } });
};

test('a paid call on a bot wall is read in a browser and comes back as a real answer', async () => {
  const r = await paid();
  const v = await r.json();
  assert.equal(r.status, 200, `expected the rendered answer, got ${r.status}: ${JSON.stringify(v).slice(0, 200)}`);
  assert.equal(v.rendered, true, 'rendered');
  assert.match(v.text, /Rendered body text/);
  assert.ok(v.warnings.includes('browser_fallback'), 'browser_fallback warning');
  assert.equal(v.browser.source, 'Cloudflare Browser Rendering');
  assert.equal(v.url, target, 'the caller own URL stays the answer url');
  assert.ok(r.headers.has('PAYMENT-RESPONSE'), 'the payment settled');
});

test('the same path still refuses a missing page with no browser launched', async () => {
  const quote = await mf.dispatchFetch(O + '/scrape?url=' + encodeURIComponent('https://public.example/nope'), { headers: { accept: 'application/json' } });
  const requirements = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64')).accepts[0];
  const r = await mf.dispatchFetch(O + '/scrape?url=' + encodeURIComponent('https://public.example/nope'), { headers: { accept: 'application/json', 'PAYMENT-SIGNATURE': payload(requirements, '4'.repeat(64)) } });
  const v = await r.json();
  // A target's 404 is the caller's input: the reader answers 422 naming the missing page, and no browser runs for it.
  assert.equal(r.status, 422);
  assert.match(v.error, /the page was not found/);
  assert.equal(v.code ?? null, null, 'no refusal code, so it is not browser-worthy');
  assert.equal(r.headers.has('PAYMENT-RESPONSE'), false, 'nothing was settled for a failed call');
});

test('a static page is read plainly: no browser, no rendered flag', async () => {
  const quote = await mf.dispatchFetch(O + '/scrape?url=' + encodeURIComponent('https://public.example/article'), { headers: { accept: 'application/json' } });
  const requirements = JSON.parse(Buffer.from(quote.headers.get('PAYMENT-REQUIRED'), 'base64')).accepts[0];
  const r = await mf.dispatchFetch(O + '/scrape?url=' + encodeURIComponent('https://public.example/article'), { headers: { accept: 'application/json', 'PAYMENT-SIGNATURE': payload(requirements, '5'.repeat(64)) } });
  const v = await r.json();
  assert.equal(r.status, 200);
  assert.equal(v.rendered, undefined, 'a static read is not marked rendered');
  assert.match(v.text, /Research evidence/);
  assert.ok(r.headers.has('PAYMENT-RESPONSE'));
});