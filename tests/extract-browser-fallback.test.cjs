// The page reader's browser escalation (3 Dec 2026, src/lib/extract-browser.ts), in a real Workers runtime.
// What must hold, because these are the calls a buyer paid for and got an error:
//   1. a bot wall (401/403/451), a target that answered 5xx or timed out, and a page whose content is built by
//      JavaScript come back as a real result, rendered in a browser, labelled `rendered: true` + `browser_fallback`;
//   2. anything a browser cannot cure — a missing page (404/410), a PDF, a bad URL — is answered exactly as before,
//      and no browser is launched for it;
//   3. the escalation never answers something worse: the browser failing, or its own daily budget being used up,
//      leaves the caller's original error standing and launches nothing new;
//   4. every escalated read takes one launch of its own per-UTC-day budget, so a busy scraping day cannot take the
//      browser routes' budget (withBrowserPage's own, BROWSER_DAILY_CAP) down with it.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

// A hosted browser that renders every page to the same real article, or fails the way the platform does.
const PUPPETEER_FIXTURE = `
let lastUrl = "about:blank";
let responseHandler;
const mainFrame = {};
export default {
  launch: async () => {
    globalThis.__launches = (globalThis.__launches ?? 0) + 1;
    const mode = globalThis.__browserMode ?? "ok";
    if (mode === "launch-refused") throw new Error("browser launch refused: another session is closing");
    return {
      newPage: async () => ({
        setRequestInterception: async () => {},
        on: (event, handler) => { if (event === "response") responseHandler = handler; },
        mainFrame: () => mainFrame,
        setViewport: async () => {},
        goto: async (url) => {
          lastUrl = url;
          if (mode.startsWith("loaded-timeout")) {
            responseHandler?.({ status: () => mode === "loaded-timeout-404" ? 404 : 200,
              request: () => ({ isNavigationRequest: () => true, frame: () => mainFrame }) });
            if (mode === "loaded-timeout-private") lastUrl = "http://127.0.0.1/private";
            throw new Error("Navigation timeout of 15000 ms exceeded");
          }
          if (mode === "timeout") throw new Error("Navigation timeout of 15000 ms exceeded");
          if (mode === "render-failed") throw new Error("the page could not be rendered");
          return { status: () => 200 };
        },
        content: async () => (mode === "empty" || mode === "loaded-timeout-empty") ? "" :
          '<html lang="en"><head><title>Rendered fixture</title></head><body><main><h1>Rendered article</h1><p>' + "Rendered body text. ".repeat(20) + "</p></main></body></html>",
        url: () => lastUrl,
      }),
      close: async () => {},
    };
  },
};
`;

// The worker under test: the escalation with a real KV-shaped budget, answering with the tool's own HTTP status.
const WORKER = `
import { extractInBrowser } from "./src/lib/extract-browser";
const day = () => new Date().toISOString().slice(0, 10);
const kv = new Map();
const TRIALS = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
const escalationKey = () => "cap:browser-extract:" + day();
export default { async fetch(r) {
  const u = new URL(r.url);
  if (u.searchParams.has("reset")) {
    kv.clear(); globalThis.__launches = 0; globalThis.__browserMode = "ok";
    return Response.json({ reset: true });
  }
  if (u.searchParams.has("setUsed")) {
    kv.set(escalationKey(), String(Number(u.searchParams.get("setUsed"))));
    return Response.json({ used: Number(kv.get(escalationKey())) });
  }
  if (u.searchParams.has("setMode")) { globalThis.__browserMode = u.searchParams.get("setMode"); return Response.json({ mode: globalThis.__browserMode }); }
  let out;
  const binding = u.searchParams.has("noenv") ? {} : { env: { BROWSER: {}, TRIALS } };
  try {
    out = { status: 200, ok: true, value: await extractInBrowser(u.searchParams.get("url"), u.searchParams.get("maxChars") ?? undefined, u.searchParams.get("format") ?? "text", undefined, binding) };
  } catch (e) {
    out = { status: e.status ?? 500, ok: false, error: e.message, code: e.code ?? null };
  }
  return new Response(JSON.stringify({ ...out, launches: globalThis.__launches ?? 0, used: Number(kv.get(escalationKey()) ?? 0) }), { status: out.status, headers: { "content-type": "application/json" } });
}};`;

let mf;
before(async () => {
  const bundle = await build({ stdin: { contents: WORKER, resolveDir: process.cwd(), sourcefile: 'extract-browser-fixture.ts' }, bundle: true, write: false, format: 'esm', platform: 'browser', external: ['cloudflare:workers', 'node:*'],
    plugins: [{ name: 'fake-puppeteer', setup(b) {
      b.onResolve({ filter: /^@cloudflare\/puppeteer$/ }, () => ({ path: 'puppeteer-fixture', namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ loader: 'js', contents: PUPPETEER_FIXTURE }));
    } }] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2026-09-01',
    outboundService: async request => {
      const path = new URL(request.url).pathname;
      // No archived capture anywhere: the Internet Archive is a different fallback, tested in
      // tests/extract-runtime.test.cjs and tests/pdf-fallback.test.cjs.
      if (new URL(request.url).hostname.endsWith('web.archive.org')) return new Response(null, { status: 404 });
      if (path === '/botwall') return new Response('forbidden', { status: 403 });
      if (path === '/login-wall') return new Response('auth required', { status: 401 });
      if (path === '/down') return new Response('upstream error', { status: 503 });
      if (path === '/missing') return new Response('not here', { status: 404 });
      if (path === '/file.pdf') return new Response('%PDF', { headers: { 'content-type': 'application/pdf' } });
      if (path === '/shell') return new Response('<html><body><div id="app"></div><script>document.write("JS_ONLY")</script></body></html>', { headers: { 'content-type': 'text/html' } });
      return new Response('<html lang="en"><head><title>Static fixture</title></head><body><main><h1>Useful article</h1><p>' + "Research evidence and context. ".repeat(12) + '</p></main></body></html>', { headers: { 'content-type': 'text/html' } });
    } }));
});
after(async () => { await mf?.dispose(); });

const call = (path) => mf.dispatchFetch(`https://worker.test/?url=${encodeURIComponent('https://public.example' + path)}`);
const reset = () => mf.dispatchFetch('https://worker.test/?reset=1');
const setMode = (mode) => mf.dispatchFetch(`https://worker.test/?setMode=${mode}`);
const setUsed = (n) => mf.dispatchFetch(`https://worker.test/?setUsed=${n}`);

test('a bot wall, a down target and a JavaScript shell are read in a browser, and the answer says so', async () => {
  await reset();
  for (const path of ['/botwall', '/login-wall', '/down', '/shell']) {
    const r = await call(path);
    const v = await r.json();
    assert.equal(r.status, 200, `${path} should be read in a browser, got ${r.status}: ${v.error ?? ''}`);
    assert.match(v.value.text, /Rendered body text/, `${path}: the rendered body`);
    assert.equal(v.value.rendered, true, `${path}: rendered`);
    assert.equal(v.value.title, 'Rendered fixture', `${path}: the rendered title`);
    assert.ok(v.value.warnings.includes('browser_fallback'), `${path}: browser_fallback warning`);
    assert.equal(v.value.browser.source, 'Cloudflare Browser Rendering', `${path}: the browser is named`);
    assert.match(v.value.browser.reason, /could not be read as a plain document/i, `${path}: the reason`);
    assert.equal(v.value.url, 'https://public.example' + path, `${path}: the caller's own URL stays the answer's url`);
    assert.equal(v.value.truncated, false, `${path}: nothing truncated`);
  }
});

test('the plain read is untouched when it succeeds: no browser, no rendered flag', async () => {
  await reset();
  const r = await call('/article');
  const v = await r.json();
  assert.equal(r.status, 200);
  assert.match(v.value.text, /Research evidence/);
  assert.equal(v.value.rendered, undefined, 'a static read is not marked rendered');
  assert.equal(v.value.warnings.includes('browser_fallback'), false);
  assert.equal(v.launches, 0, 'no browser was launched');
});

test('a missing page, a PDF and a bad URL are answered exactly as before, with no browser launched', async () => {
  await reset();
  // A 404 is the caller's input, and this reader reads PDFs itself (routes/extract.ts): both are 422 answers with no
  // refusal code, so neither is browser-worthy — the proof that a 422 alone is never escalated.
  for (const [path, status, code] of [['/missing', 422, null], ['/file.pdf', 422, null]]) {
    const r = await call(path);
    const v = await r.json();
    assert.equal(r.status, status, path);
    assert.equal(v.ok, false, path);
    assert.equal(v.code, code, `${path}: code`);
    assert.equal(v.launches, 0, `${path}: no browser was launched`);
  }
  // A private host is refused by the input check, before any read at all.
  const privateRead = await mf.dispatchFetch('https://worker.test/?url=' + encodeURIComponent('http://127.0.0.1/private'));
  assert.equal(privateRead.status, 400);
  assert.equal((await privateRead.json()).launches, 0);
});

test('the browser failing, or its day budget being used up, leaves the caller original error standing', async () => {
  await reset();
  // The browser cannot render the page either: the bot-wall refusal the buyer would have heard without it.
  await setMode('render-failed');
  let v = await (await call('/botwall')).json();
  assert.equal(v.ok, false);
  assert.equal(v.status, 422);
  assert.match(v.error, /refused automated access/);
  assert.equal(v.launches, 1, 'the browser was tried once');

  // The platform refuses the launch (its own capacity): the caller's own error for that target stands, not the
  // browser's 503, which is an answer about our capacity and none of the buyer's business.
  await setMode('launch-refused');
  v = await (await call('/down')).json();
  assert.equal(v.ok, false);
  assert.equal(v.status, 422, "the caller's original target error stands (the target's own 5xx is answered as 422 TARGET_UNAVAILABLE)");
  assert.match(v.error, /target responded with HTTP/);

  // The escalation's own daily budget is used up: the plain refusal, never a 503 of our own.
  await setMode('ok');
  const launchesBefore = v.launches;
  await setUsed(25);
  v = await (await call('/botwall')).json();
  assert.equal(v.ok, false);
  assert.equal(v.status, 422);
  assert.match(v.error, /refused automated access/);
  assert.equal(v.launches, launchesBefore, 'no browser was launched over the budget');
  // The same for a call whose plain read failed as empty: the 422 that names the rendered route, unchanged.
  v = await (await call('/shell')).json();
  assert.equal(v.status, 422);
  assert.match(v.error, /\/extract\/rendered/);
});

test('without the Worker env the escalation is off: the plain read answers, error and all', async () => {
  await reset();
  // The same call with no env: the plain read still answers, and a failure the plain read would have refused is refused
  // here too — never a 503 about our own capacity, which would be a worse answer than the caller earned.
  const plain = await mf.dispatchFetch('https://worker.test/?url=' + encodeURIComponent('https://public.example/article') + '&noenv=1');
  const v = await plain.json();
  assert.equal(v.ok, true);
  assert.match(v.value.text, /Research evidence/);
  assert.equal(v.launches, 0);
  const refused = await mf.dispatchFetch('https://worker.test/?url=' + encodeURIComponent('https://public.example/botwall') + '&noenv=1');
  const w = await refused.json();
  assert.equal(w.ok, false);
  assert.equal(w.status, 422, 'the caller original refusal, not a capacity answer');
  assert.match(w.error, /refused automated access/);
  assert.equal(w.launches, 0, 'no browser was launched');
});

test('every escalated read takes exactly one launch of its own budget, beside the browser routes own', async () => {
  await reset();
  const first = await (await call('/shell')).json();
  assert.equal(first.ok, true, 'a shell renders');
  assert.equal(first.launches, 1, 'one browser launch');
  assert.equal(first.used, 1, "the escalation took one of its own day budget");
  const second = await (await call('/down')).json();
  assert.equal(second.ok, true);
  assert.equal(second.used, 2, 'the budget is cumulative per UTC day');
  // A call that never fails takes none of it.
  const plain = await (await call('/article')).json();
  assert.equal(plain.used, 2);
  assert.equal(plain.launches, 2);
});

test('readers recover a loaded article when ongoing requests prevent network idle, without a second launch', async () => {
  await reset(); await setMode('loaded-timeout');
  const response = await call('/shell'); const out = await response.json();
  assert.equal(response.status, 200, JSON.stringify(out));
  assert.match(out.value.text, /Rendered body text/);
  assert.equal(out.value.rendered, true);
  assert.equal(out.launches, 1);
  assert.equal(out.used, 1);
});

test('timeout recovery still refuses empty, missing and private documents or a timeout before a response', async () => {
  for (const mode of ['timeout', 'loaded-timeout-empty', 'loaded-timeout-404', 'loaded-timeout-private']) {
    await reset(); await setMode(mode);
    const response = await call('/shell'); const out = await response.json();
    assert.equal(response.status, 422, mode + JSON.stringify(out));
    assert.equal(out.ok, false);
    assert.equal(out.launches, 1);
  }
});
