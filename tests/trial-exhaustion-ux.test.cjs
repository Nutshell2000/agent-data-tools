const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const asset = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
async function load(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const loaded = new Module(entry, module);
  loaded.filename = entry;
  loaded.paths = Module._nodeModulePaths(process.cwd());
  loaded._compile(result.outputFiles[0].text, entry);
  return loaded.exports;
}

let free, browser, endpoints, mf;
before(async () => {
  free = await load(require.resolve('../src/lib/free-calls.ts'));
  browser = await load(require.resolve('../src/lib/browser-402.ts'));
  endpoints = await load(require.resolve('../src/endpoints.ts'));
  const b = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers', 'node:*'], plugins: [{ name: 'fixture-facilitator', setup(b) {
    b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true }));
    b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: 'fixture', namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ loader: 'js', contents: `export function buildFacilitator(){return {
      getSupported:async()=>({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453',extra:{name:'USD Coin',version:'2',asset:'${asset}',assetTransferMethod:'eip3009'}}],extensions:[]}),
      verify:async()=>({isValid:false,invalidReason:'fixture'}), settle:async()=>({success:false,errorReason:'fixture'})
    }}` }));
  } }] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'on', MPP_EVM: 'off', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid' },
    outboundService: async () => new Response('not used', { status: 500 }) }));
});
after(async () => { await mf?.dispose(); });

function memoryStorage() {
  const map = new Map();
  return { transaction: async (cb) => cb({ get: async (k) => map.get(k), put: async (k, v) => { map.set(k, v); } }) };
}

test('the shared daily ceiling is distinguished from a caller spending its own three calls', async () => {
  const storage = memoryStorage();
  const day = '2026-11-24';
  for (let i = 0; i < 3; i++) assert.notEqual(await free.takeFreeCall(storage, 'caller-a', day, 3), null);
  assert.equal(await free.readFreeTrialState(storage, 'caller-a', day, 3), 'exhausted');
  for (let i = 0; i < free.FREE_CALLS_PER_DAY; i++) await free.takeFreeCall(storage, `other-${i}`, day, 3);
  assert.equal(await free.readFreeTrialState(storage, 'caller-a', day, 3), 'global');
});

test('the exhausted browser page gives the buy-and-reuse-this-URL next step', () => {
  const endpoint = endpoints.ENDPOINTS.find((e) => e.path === '/time');
  assert.ok(endpoint, 'the real /time endpoint definition');
  const normal = browser.browserToolPage(endpoint, 'https://api.test/time?zone=UTC', true);
  assert.match(normal, /Run it free/);
  const exhausted = browser.browserToolPage(endpoint, 'https://api.test/time?zone=UTC&trial=1', false, {
    exhausted: true, retryWithKey: 'https://api.test/time?zone=UTC&api_key=adt_%E2%80%A6',
  });
  assert.match(exhausted, /You've used your 3 free calls here/);
  assert.match(exhausted, /api_key=adt_/);
  assert.doesNotMatch(exhausted, /Run it free/);
  assert.match(exhausted, /over MCP are free/);
  const paused = browser.browserToolPage(endpoint, 'https://api.test/time?zone=UTC', false, { paused: true });
  assert.match(paused, /paused until 00:00 UTC/);
  assert.doesNotMatch(paused, /Run it free/);
});

test('a spent caller gets the buy path on a plain 402, in HTML and JSON', async () => {
  const ip = '198.51.100.211';
  const headers = { 'cf-connecting-ip': ip, accept: 'text/html,application/xhtml+xml', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36' };
  for (let i = 0; i < 3; i++) {
    const trial = await mf.dispatchFetch('https://api.test/time?zone=UTC&trial=1', { headers });
    assert.equal(trial.status, 200, `trial ${i + 1} succeeded`);
  }
  const html = await (await mf.dispatchFetch('https://api.test/time?zone=UTC', { headers })).text();
  assert.match(html, /You've used your 3 free calls here/);
  assert.match(html, /api_key=adt_/);
  assert.doesNotMatch(html, /Run it free/);
  const body = await (await mf.dispatchFetch('https://api.test/time?zone=UTC', { headers: { 'cf-connecting-ip': ip, accept: 'application/json' } })).json();
  assert.match(body.hint, /You've used your 3 free calls here/);
  assert.equal(body.freeTrial, undefined, 'no stale free-trial offer after exhaustion');
  assert.ok(body.resume && /api_key=adt_/.test(body.resume.retryWithKey));
});

test('a spent caller\'s quote is not kept for the next caller', async () => {
  const url = 'https://api.test/time?zone=Europe%2FOslo';
  const spent = { 'cf-connecting-ip': '198.51.100.212', accept: 'application/json' };
  for (let i = 0; i < 3; i++) assert.equal((await mf.dispatchFetch(url + '&trial=1', { headers: spent })).status, 200);
  const first = await mf.dispatchFetch(url, { headers: spent });
  assert.match((await first.json()).hint, /You've used your 3 free calls here/);
  assert.ok(first.headers.get('x-free-trial-unavailable'), 'the front is told not to store it');
  await new Promise((resolve) => setTimeout(resolve, 200));
  const other = await mf.dispatchFetch(url, { headers: { 'cf-connecting-ip': '198.51.100.213', accept: 'application/json' } });
  const body = await other.json();
  assert.ok(body.freeTrial, 'a new caller is still offered the free try');
  assert.doesNotMatch(body.hint, /You've used/);
  assert.equal(other.headers.get('x-free-trial-unavailable'), null);
});

test('browser-style callers cannot take the free calls kept for programs', async () => {
  const day = '2026-12-10';
  const storage = memoryStorage();
  for (let i = 0; i < free.FREE_BROWSER_CALLS_PER_DAY; i++) assert.notEqual(await free.takeFreeCall(storage, `browser-${i}`, day, 3, null, true), null);
  assert.equal(await free.takeFreeCall(storage, 'one-more-browser', day, 3, null, true), null);
  assert.equal(await free.readFreeTrialState(storage, 'one-more-browser', day, 3, true), 'global');
  assert.equal(await free.readFreeTrialState(storage, 'a-program', day, 3), 'available');
  for (let i = free.FREE_BROWSER_CALLS_PER_DAY; i < free.FREE_CALLS_PER_DAY; i++) assert.notEqual(await free.takeFreeCall(storage, `program-${i}`, day, 3, null), null);
  assert.equal(await free.takeFreeCall(storage, 'late-program', day, 3, null), null, 'the day total is unchanged');
  // A failed browser call gives its place back.
  const other = memoryStorage();
  await free.takeFreeCall(other, 'b', day, 3, null, true);
  await free.refundFreeCall(other, 'b', day, null, true);
  for (let i = 0; i < free.FREE_BROWSER_CALLS_PER_DAY; i++) assert.notEqual(await free.takeFreeCall(other, `again-${i}`, day, 3, null, true), null);
  for (const ua of ['Mozilla/5.0 (Windows NT 10.0) Chrome/130.0', 'meta-externalagent/1.1']) assert.equal(free.isBrowserStyle(ua), true, ua);
  for (const ua of ['node', 'python-requests/2.32', 'axios/1.7', undefined]) assert.equal(free.isBrowserStyle(ua), false, String(ua));
});

test('over HTTP, programs still get a free call after browsers have used their share', async () => {
  const browserUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36';
  const call = (n, ua) => mf.dispatchFetch('https://api.test/time?zone=UTC&trial=1', { headers: { 'cf-connecting-ip': `10.9.${Math.floor(n / 200)}.${n % 200}`, 'user-agent': ua, accept: 'application/json' } });
  let served = 0, last;
  for (let i = 0; i <= free.FREE_BROWSER_CALLS_PER_DAY; i++) {
    last = await call(i, browserUa);
    if (last.status !== 200) break;
    await last.arrayBuffer();
    served++;
  }
  assert.ok(served > 650 && served <= free.FREE_BROWSER_CALLS_PER_DAY, `browsers were stopped at their share, served ${served}`);
  assert.equal(last.status, 402);
  assert.equal((await call(900, 'node')).status, 200);
});
