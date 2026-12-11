const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

async function load(entry = 'src/lib/related.ts') {
  const b = await build({ entryPoints: [entry], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}

test('related tools: three others, same category first, best sellers first, never the tool itself', async () => {
  const { relatedTools, relatedLinkHeader, relatedList } = await load();
  const weather = relatedTools('/weather');
  assert.equal(weather.length, 3);
  assert.ok(weather.every((e) => e.path !== '/weather'));
  assert.ok(weather.every((e) => ['/geocode', '/geocode/reverse', '/pack/location-brief', '/airport/status', '/econ/gdp', '/econ/inflation', '/econ/population', '/econ/unemployment', '/time', '/holidays', '/earthquakes', '/sun', '/moon', '/country', '/npm/downloads', '/pypi'].includes(e.path)), weather.map((e) => e.path).join(','));
  const payee = relatedTools('/check/payee');
  // The full counterparty pack runs /check/payee, so it comes first (1.215.0).
  assert.deepEqual(payee.map((e) => e.path), ['/pack/counterparty-full', '/check/counterparty', '/check/x402-seller']);
  // A tool that a pack runs offers that pack first: the same price buys four to six tools (25 Oct 2026).
  assert.equal(relatedTools('/eth/balance')[0].path, '/pack/wallet-profile');
  assert.equal(relatedTools('/hash')[0].path, '/pack/hash-toolbox');
  assert.equal(relatedTools('/url/uptime')[0].path, '/pack/website-audit');
  assert.ok(!relatedTools('/pack/wallet-profile').some((e) => e.path === '/pack/wallet-profile'));
  // An entry path is the same purchase as its canonical tool (10 Nov 2026): the door new wallets arrive through must not
  // spend a link on the tool it runs, it gets that tool's pack, and no list offers an entry path as a "next" tool.
  const door = relatedTools('/weather/forecast').map((e) => e.path);
  assert.equal(door.length, 3);
  assert.ok(!door.includes('/weather'), door.join(','));
  assert.equal(door[0], '/pack/location-brief');
  const { ENTRY_OF } = await load('src/routes/entry-paths.ts');
  for (const path of ['/weather', '/weather/forecast', '/extract', '/ai/chat', '/price/token', '/domain']) {
    assert.ok(relatedTools(path).every((e) => !Object.hasOwn(ENTRY_OF, e.path)), `${path}: ${relatedTools(path).map((e) => e.path).join(',')}`);
  }
  const header = relatedLinkHeader('https://api.test', '/btc-fees');
  assert.equal((header.match(/rel="related"/g) ?? []).length, 3);
  assert.match(header, /^<https:\/\/api\.test\/[a-z/-]+>; rel="related"; title="[^"]+"/);
  const list = relatedList('https://api.test', '/btc-fees');
  assert.equal(list.length, 3);
  for (const r of list) { assert.match(r.url, /^https:\/\/api\.test\//); assert.match(r.price, /^\$\d/); assert.ok(r.name.length <= 32); }
  // 19 Nov 2026: the URL-safety pack (our top paid call) points at the domain/merchant trust job first.
  const safety = relatedTools('/pack/url-safety').map((e) => e.path);
  assert.equal(safety[0], '/domain-report', `URL-safety next job: ${safety.join(',')}`);
  assert.ok(!Object.hasOwn(ENTRY_OF, safety[0]), 'the next job is a canonical tool, not an entry door');
});

test('document and page readers recommend the next reading/parsing job, not unrelated sellers', async () => {
  const { relatedTools, relatedList } = await load();
  const expected = {
    '/pdf/text': ['/document/text', '/document/extract', '/extract'],
    '/pdf/extract': ['/document/text', '/document/extract', '/extract'],
    '/document/text': ['/document/extract', '/pdf/text', '/invoice/check'],
    '/extract': ['/extract/rendered', '/url/meta', '/pdf/text'],
    '/invoice/check': ['/document/extract', '/document/text', '/pack/contact-verify'],
    '/feed': ['/news', '/summarize', '/extract'],
  };
  for (const [path, want] of Object.entries(expected)) {
    assert.deepEqual(relatedTools(path).map((e) => e.path), want, path);
    const list = relatedList('https://api.test', path);
    assert.equal(list.length, 3);
    assert.ok(!list.some((r) => r.url.includes('payee') || r.url.includes('counterparty')), `${path}: ${list.map((r) => r.url).join(',')}`);
  }
  // Entry paths that run these tools get the same sensible set, without the tool they already run.
  const door = relatedTools('/pdf/extract').map((e) => e.path);
  assert.ok(!door.includes('/pdf/text'), door.join(','));
});

test('short speech 402 steps buyers up to the heavier paid voice jobs', async () => {
  const { relatedTools, relatedList, relatedLinkHeader } = await load();
  const paths = relatedTools('/ai/speech').map((e) => e.path);
  assert.deepEqual(paths, ['/text-to-speech', '/text-to-speech/captions', '/voice/agent']);
  const list = relatedList('https://api.test', '/ai/speech');
  assert.deepEqual(list.map((r) => r.price), ['$0.08', '$0.08', '$0.05']);
  assert.ok(list.every((r) => Number(r.price.slice(1)) > 0.01), 'each next voice job costs more than /ai/speech');
  assert.deepEqual(relatedTools('/ai/tts').map((e) => e.path), paths, 'the /ai/tts door inherits /ai/speech step-up');
  assert.match(relatedLinkHeader('https://api.test', '/ai/speech'), /<https:\/\/api\.test\/text-to-speech>; rel="related"/);
  // Every heavier voice tool keeps its next step inside the paid voice family, never back to cheap text tools.
  const family = ['/text-to-speech', '/text-to-speech/captions', '/voice/agent', '/dub'];
  for (const path of family) {
    const next = relatedTools(path).map((e) => e.path);
    assert.equal(next.length, 3, `${path}: ${next.join(',')}`);
    assert.ok(next.every((n) => family.includes(n) && n !== path), `${path}: ${next.join(',')}`);
  }
});

test('transcription 402s step buyers up to the heavier paid jobs, never back to cheap chat', async () => {
  const { relatedTools, relatedList, relatedLinkHeader } = await load();
  const family = ['/transcribe/long', '/transcribe/summary', '/transcribe/speakers', '/subtitles/translate'];
  assert.deepEqual(relatedTools('/transcribe').map((e) => e.path), family.slice(0, 3));
  for (const path of ['/transcribe', ...family]) {
    const next = relatedTools(path).map((e) => e.path);
    assert.equal(next.length, 3, `${path}: ${next.join(',')}`);
    assert.ok(next.every((n) => family.includes(n) && n !== path), `${path}: ${next.join(',')}`);
    const list = relatedList('https://api.test', path);
    assert.ok(list.every((r) => Number(r.price.slice(1)) > 0.01), `${path}: ${list.map((r) => r.price).join(',')}`);
  }
  assert.match(relatedLinkHeader('https://api.test', '/transcribe'), /<https:\/\/api\.test\/transcribe\/long>; rel="related"/);
});

test('token tools with quote traffic name the token verdict as their next job', async () => {
  const { relatedTools } = await load();
  for (const path of ['/token-report', '/token', '/price/token', '/pack/token-analysis', '/contract-risk']) {
    const next = relatedTools(path).map((e) => e.path);
    assert.equal(next[0], '/token/verdict', `${path}: ${next.join(',')}`);
    assert.equal(next.length, 3, path);
  }
  assert.ok(!relatedTools('/token/verdict').some((e) => e.path === '/token/verdict'));
});
