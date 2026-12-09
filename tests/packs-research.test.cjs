const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

async function load() {
  const b = await build({ entryPoints: ['src/routes/packs-research.ts'], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}

test('url safety signals: bare IPs, punycode, new domains, plain HTTP, user@host and long chains', async () => {
  const { urlSignals } = await load();
  const u = (s) => new URL(s);
  assert.deepEqual(urlSignals(u('https://github.com/'), u('https://github.com/'), ['github.com'], 6000), { risk: 'low', signals: [] });
  const ip = urlSignals(u('http://192.0.2.1/login'), u('http://192.0.2.1/login'), ['192.0.2.1'], null);
  assert.equal(ip.risk, 'high');
  assert.deepEqual(ip.signals.map((s) => s.code), ['ip_host', 'no_https']);
  assert.equal(urlSignals(u('https://xn--80ak6aa92e.com/'), u('https://xn--80ak6aa92e.com/'), ['xn--80ak6aa92e.com'], 900).risk, 'medium');
  assert.equal(urlSignals(u('https://fresh.example/'), u('https://fresh.example/'), ['fresh.example'], 3).signals[0].code, 'very_new_domain');
  assert.ok(urlSignals(u('https://paypal.com@evil.example/'), u('https://evil.example/'), ['evil.example'], 900).signals.some((s) => s.code === 'userinfo'));
  assert.ok(urlSignals(u('https://a.example/'), u('https://d.example/'), ['a.example', 'b.example', 'c.example', 'd.example'], 900).signals.some((s) => s.code === 'cross_domain_redirects'));
});

test('url safety still answers from local signals when every upstream lookup fails', async () => {
  const { PACKS_RESEARCH } = await load();
  const safety = PACKS_RESEARCH.find((e) => e.endpoint.path === '/pack/url-safety');
  // No TRIALS, no network and no tool bindings: redirects, the domain report, the headers check and both
  // phishing lists all fail, but the pure address-level section resolves, so this is a 200, not a 502.
  const out = await safety.run({}, (n) => (n === 'url' ? 'https://no-such-host-12345.invalid/path' : undefined));
  assert.equal(out.pack, 'url-safety');
  assert.ok(['low', 'medium', 'high'].includes(out.risk), out.risk);
  assert.equal(out.security.https, true, 'the local HTTPS verdict is present even with no upstream');
  assert.ok(out.failed.redirects, JSON.stringify(out.failed));
  assert.equal(out.coverage.redirects, false);
  assert.notEqual(out.verdict, 'clear');
  assert.ok(out.signals.some(s => ['site_not_found', 'site_unreachable'].includes(s.code)));
  assert.ok(out.failed.blocklist, JSON.stringify(out.failed));
  assert.ok(out.failed.headers, JSON.stringify(out.failed));
  // Additive verdict/coverage fields describe what actually answered. The domain report resolves a non-resolving
  // host as low-trust, so the honest verdict is "caution" with a coverage map; risk stays in its existing enum.
  assert.ok(['block', 'caution', 'clear', 'unverified'].includes(out.verdict), out.verdict);
  assert.equal(typeof out.coverage.blocklist, 'boolean');
  assert.equal(typeof out.coverage.domain, 'boolean');
  assert.ok(['low', 'medium', 'high'].includes(out.risk), 'the existing risk enum is unchanged');
});

test('url safety distinguishes a missing page, a failed redirect and a completed walk', async (t) => {
  const { PACKS_RESEARCH } = await load();
  const safety = PACKS_RESEARCH.find(e => e.endpoint.path === '/pack/url-safety');
  const origin = 'https://example.com/';
  let status = 200;
  t.mock.method(globalThis, 'fetch', async (input) => {
    if (String(input) !== origin) throw new Error('test upstream unavailable');
    return new Response(null, { status, headers: status === 302 ? { location: origin + 'offline' } : {} });
  });
  for (const [code, signal] of [[200, null], [404, 'site_not_found'], [410, 'site_not_found'], [503, 'site_unreachable'], [302, 'site_unreachable']]) {
    status = code;
    const out = await safety.run({}, n => n === 'url' ? origin : undefined);
    assert.equal(out.coverage.redirects, code === 200, String(code));
    if (signal) {
      assert.ok(out.signals.some(s => s.code === signal), String(code));
      assert.ok(out.failed.redirects);
      assert.notEqual(out.verdict, 'clear');
    } else {
      assert.equal(out.finalUrl, origin);
      assert.equal(out.failed.redirects, undefined);
    }
  }
});

test('a gateway error for a confirmed nonexistent hostname reports site_not_found', async (t) => {
  const { PACKS_RESEARCH } = await load();
  const safety = PACKS_RESEARCH.find(e => e.endpoint.path === '/pack/url-safety');
  const target = 'https://missing.example.com/';
  t.mock.method(globalThis, 'fetch', async (input) => {
    if (String(input) === target) return new Response(null, { status: 530 });
    return Response.json({ Status: 3, Answer: [] });
  });
  const out = await safety.run({}, n => n === 'url' ? target : undefined);
  assert.equal(out.coverage.redirects, false);
  assert.ok(out.signals.some(s => s.code === 'site_not_found'), JSON.stringify(out.signals));
});

test('url safety: a high-risk link is never verdict "clear" (21 Nov 2026)', async () => {
  const { PACKS_RESEARCH } = await load();
  const safety = PACKS_RESEARCH.find((e) => e.endpoint.path === '/pack/url-safety');
  // A bare public IP as the host is a high local signal; with no upstream answering, the verdict must still warn.
  const out = await safety.run({}, (n) => (n === 'url' ? 'http://8.8.8.8/login' : undefined));
  assert.equal(out.risk, 'high');
  assert.ok(out.signals.some((s) => s.code === 'ip_host'), JSON.stringify(out.signals));
  assert.equal(out.verdict, 'caution');
});

test('url safety judges trick links instead of refusing them, and never opens a local or script address (21 Nov 2026)', async () => {
  const { PACKS_RESEARCH } = await load();
  const safety = PACKS_RESEARCH.find((e) => e.endpoint.path === '/pack/url-safety');
  const ask = (url) => safety.run({}, (n) => (n === 'url' ? url : undefined));
  const keys = ['pack', 'url', 'finalUrl', 'risk', 'verdict', 'coverage', 'signals', 'blocklist', 'redirects', 'domain', 'security', 'failed'];
  // A script or data URL is a block, judged from the address alone.
  const js = await ask('javascript:alert(document.cookie)');
  assert.equal(js.verdict, 'block'); assert.equal(js.risk, 'high');
  assert.equal(js.signals[0].code, 'script_or_data_url');
  for (const k of keys) assert.ok(k in js, `field ${k} kept`);
  assert.equal((await ask('data:text/html;base64,PGgxPmhpPC9oMT4=')).verdict, 'block');
  // A private or loopback host is a caution and is never fetched (no bindings here, so a fetch would fail loudly).
  for (const url of ['http://127.0.0.1/admin', 'http://localhost:80/', 'http://192.168.1.1/login', 'http://[::1]/']) {
    const out = await ask(url);
    assert.equal(out.verdict, 'caution', url); assert.equal(out.risk, 'high', url);
    assert.equal(out.signals[0].code, 'private_host', url);
    assert.deepEqual(out.coverage, { blocklist: false, redirects: false, domain: false, headers: false }, url);
  }
  // A user@host link is checked as the host it really opens, with the trick named and rated high.
  const tricked = await ask('https://paypal.com@no-such-host-12345.invalid/login');
  assert.equal(tricked.risk, 'high');
  assert.equal(tricked.signals[0].code, 'userinfo');
  assert.notEqual(tricked.verdict, 'clear');
  assert.ok(!tricked.url.includes('@'), 'the credentials are not carried into the checks');
  // A non-standard port is a caution, judged from the address.
  const port = await ask('https://example.com:8443/');
  assert.equal(port.verdict, 'caution'); assert.equal(port.signals[0].code, 'nonstandard_port');
  // Missing or malformed input is still refused, uncharged.
  for (const bad of [undefined, 'not a url', 'ftp://example.com/x']) await assert.rejects(Promise.resolve().then(() => safety.run({}, (n) => (n === 'url' ? bad : undefined))), (err) => err.status === 400, String(bad));
});

test('research packs: names within 32 characters, descriptions within 450, one cent, inputs checked before any request', async () => {
  const { PACKS_RESEARCH } = await load();
  assert.deepEqual(PACKS_RESEARCH.map((e) => e.endpoint.path), ['/pack/web-research', '/ai/answer', '/ai/fact-check', '/pack/news-sentiment', '/phishing/check', '/pack/url-safety']);
  for (const e of PACKS_RESEARCH) {
    assert.ok(e.endpoint.summary.split(':')[0].length <= 32, e.endpoint.summary);
    assert.ok(e.endpoint.description.length <= 450, `${e.endpoint.path} ${e.endpoint.description.length}`);
    // $0.03 on two of them for a few hours on 11 Nov 2026 (1.130.0); back at $0.01 in 1.136.0 (Mercator's gateway did not pay the dearer quote).
    // /phishing/check (1.222.0) is a single KV lookup at the entry price.
    assert.equal(e.endpoint.price, e.endpoint.path === '/phishing/check' ? '$0.002' : '$0.01', e.endpoint.path);
    await assert.rejects(Promise.resolve().then(() => e.run({}, () => undefined)), (err) => err.status === 400, e.endpoint.path);
  }
  await assert.rejects(Promise.resolve().then(() => PACKS_RESEARCH[2].run({}, (n) => (n === 'url' ? 'http://127.0.0.1/' : undefined))), (err) => err.status === 400);
});

test('url safety reads a bare domain as http://, and leaves every other input as sent (9 Dec 2026)', async () => {
  const { withWebScheme } = await load();
  assert.equal(withWebScheme('example.com'), 'http://example.com');
  assert.equal(withWebScheme(' www.shop.example/login?x=1 '), 'http://www.shop.example/login?x=1');
  assert.equal(withWebScheme('example.com:8080/a'), 'http://example.com:8080/a');
  for (const raw of ['https://example.com', 'http://example.com', 'javascript:alert(1)', 'data:text/html,hi', 'localhost', 'not a url', '10.0.0.1', 'mailto:a@b.co', ''])
    assert.equal(withWebScheme(raw), raw, raw);
});
