// 26 Nov 2026, owner: tool pages leave glyphcall.com. With TOOL_PAGES_ORIGIN set, a browser's GET of a tool page on any host but the
// tool host is a 301 there; a voice page on the tool host is a 301 to glyphcall.com; machine routes answer on every host; each
// host's sitemap lists only its own pages. Same Worker bundle and fixtures as workers-dev-browser-pages.test.cjs.
const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { readFileSync } = require("node:fs");
const esbuild = require("esbuild");
const Module = require("node:module");
const { Miniflare, convertV4MiniflareOptions } = require("miniflare");

const W = "https://agent-data-tools.revmesh2074.workers.dev", SITE = "https://glyphcall.com", STAGING = "https://agent-data-tools-staging.revmesh2074.workers.dev";
const recipient = "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5", asset = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", payer = "0x" + "1".repeat(40);
const BROWSER = { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36" };
const CURL = { accept: "*/*", "user-agent": "curl/8.5.0" };
const JSON_CLIENT = { accept: "application/json", "user-agent": "node" };

let S, moved, asBefore, glyphTools;
before(async () => {
  const entry = require.resolve("../src/lib/public-site.ts");
  const lib = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(lib.outputFiles[0].text, entry); S = mod.exports;
  // The facilitator is a fixture (as in tests/payment-delivery-runtime.test.cjs): no network, no signer, no money.
  const b = await esbuild.build({ entryPoints: ["src/index.ts"], bundle: true, format: "esm", platform: "browser", write: false, logLevel: "silent", external: ["cloudflare:workers", "node:*"], alias: { "ajv/dist/2020.js": require("node:path").resolve("src/lib/ajv-unavailable.ts") }, plugins: [{ name: "fixture-facilitator", setup(p) {
    p.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true }));
    p.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: "fixture", namespace: "fixture" }));
    p.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ loader: "js", contents: `export function buildFacilitator(){return {
      getSupported:async()=>({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453',extra:{name:'USD Coin',version:'2',asset:'${asset}',assetTransferMethod:'eip3009'}}],extensions:[]}),
      verify:async p=>({isValid:true,payer:'${payer}'}),
      settle:async p=>({success:true,network:'eip155:8453',transaction:'0x'+'2'.repeat(64),payer:'${payer}',amount:'2000'})
    }}` }));
  } }] });
  const worker = (extra) => new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: "2026-09-01", compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true } }, kvNamespaces: ["TRIALS"],
    bindings: { PAY_TO: recipient, NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "on", MPP_EVM: "off", QUOTE_CACHE: "off", FACILITATOR_URL: "https://fixture.invalid", BASE_RPC_URL: "https://fixture.invalid", STRIPE_READ_KEY: "rk_test_fixture",
      PUBLIC_SITE_ORIGIN: SITE, RETIRED_PUBLIC_HOSTS: "www.glyphcall.com", TOOL_PAGES_ORIGIN: "https://tools.funwords.eu", PUBLIC_BRAND: "Glyphcall", ...extra },
    outboundService: async (r) => {
      const url = new URL(r.url);
      if (url.hostname === "api.stripe.com") return Response.json({ mode: "payment", status: "complete", payment_status: "paid", currency: "usd", amount_total: 500, metadata: { adt_credits: "5000" } });
      return new Response("<html><title>Paid fixture</title><main><h1>Useful result</h1><p>Static page for the paid call on the workers.dev host.</p></main></html>", { headers: { "content-type": "text/html" } });
    } }));
  moved = worker({ BROWSER_PAGES_MOVED_HOSTS: new URL(W).hostname });
  asBefore = worker({ TOOL_PAGES_ORIGIN: "" });
  glyphTools = worker({ TOOL_PAGES_ORIGIN: "https://www.glyphtools.com" });
});
after(async () => { await moved?.dispose(); await asBefore?.dispose(); await glyphTools?.dispose(); });

const ask = (mf, url, { method = "GET", headers = BROWSER, body } = {}) => mf.dispatchFetch(url, { method, headers: { ...headers, ...(body ? { "content-type": "application/json" } : {}) }, body, redirect: "manual" });
const TOOLS = "https://tools.funwords.eu";
const loc = (r) => r.headers.get("location");

test("tool pages move to the tool host from glyphcall.com, www and workers.dev, with the query", async () => {
  for (const [host, path] of [["https://glyphcall.com", "/tools/time?a=1"], ["https://www.glyphcall.com", "/guides"], [W, "/docs"], [SITE, "/pdf-to-text-api"], [SITE, "/e-invoice"]]) {
    const r = await ask(moved, host + path);
    assert.equal(r.status, 301, host + path);
    assert.equal(loc(r), TOOLS + path, host + path);
  }
});

test("voice pages stay on glyphcall.com and the tool host sends them back", async () => {
  for (const path of ["/", "/pricing", "/about", "/transcribe-pro", "/sv/", "/text-to-speech-api", "/alternatives/elevenlabs"]) {
    const r = await ask(moved, SITE + path);
    assert.notEqual(r.status, 301, "stays: " + path);
    await r.arrayBuffer();
  }
  const back = await ask(moved, TOOLS + "/pricing?x=1");
  assert.equal(back.status, 301); assert.equal(loc(back), SITE + "/pricing?x=1");
  const root = await ask(moved, TOOLS + "/");
  assert.equal(root.status, 301); assert.equal(loc(root), TOOLS + "/tools");
  const page = await ask(moved, TOOLS + "/tools/time");
  assert.equal(page.status, 200);
  const body = await page.text();
  assert.ok(body.includes('<link rel="canonical" href="' + TOOLS + '/tools/time">'), "tool page is its own canonical on the tool host");
});

test("machine routes and non-browser clients are answered on every host as before", async () => {
  for (const host of [SITE, TOOLS, W]) {
    for (const path of ["/openapi.json", "/llms.txt", "/.well-known/x402", "/discovery/resources", "/status", "/credits"]) {
      const r = await ask(moved, host + path);
      assert.ok(r.status < 300 || r.status === 404 || r.status === 503, host + path + " " + r.status);
      assert.notEqual(r.status, 301, host + path);
      await r.arrayBuffer();
    }
    const curl = await ask(moved, host + "/tools/time", { headers: CURL });
    assert.notEqual(curl.status, 301, "curl keeps its answer on " + host);
    await curl.arrayBuffer();
  }
  const unpaid = await ask(moved, W + "/time?tz=UTC", { headers: BROWSER });
  assert.equal(unpaid.status, 402, "an unpaid tool call with a browser Accept still gets its quote");
});

test("each host's sitemap lists only its own pages, and robots on the tool host names only its own sitemap", async () => {
  const urls = async (host) => [...(await (await ask(moved, host + "/sitemap.xml", { headers: CURL })).text()).matchAll(new RegExp('<loc>([^<]+)</loc>','g'))].map((m) => m[1]);
  const voice = await urls(SITE), tools = await urls(TOOLS);
  assert.ok(voice.includes(SITE + "/") && voice.includes(SITE + "/pricing"));
  assert.ok(!voice.some((u) => new RegExp('^https://[^/]+/(tools|guides|docs|e-invoice)(/|$)').test(u)), "no tool page on glyphcall.com");
  assert.ok(tools.includes(TOOLS + "/tools") && tools.some((u) => u.startsWith(TOOLS + "/tools/")));
  assert.ok(!tools.includes(TOOLS + "/") && !tools.includes(TOOLS + "/pricing"), "no voice page on the tool host");
  const robots = await (await ask(moved, TOOLS + "/robots.txt", { headers: CURL })).text();
  assert.ok(robots.includes("Sitemap: " + TOOLS + "/sitemap.xml") && !robots.includes("glyphcall.com"));
});

test("without TOOL_PAGES_ORIGIN nothing moves", async () => {
  const r = await ask(asBefore, SITE + "/tools/time");
  assert.equal(r.status, 200, "got " + r.status + " " + loc(r)); await r.arrayBuffer();
});

test("GlyphTools serves Lex and keeps legacy tool API buyers on their original origin", async () => {
  const target = "https://www.glyphtools.com";
  const oldLex = "https://lex.funwords.eu";
  const oldRoot = await ask(glyphTools, oldLex + "/?lang=sv");
  assert.equal(oldRoot.status, 301);
  assert.equal(loc(oldRoot), target + "/lex?lang=sv");
  const oldExport = await ask(glyphTools, oldLex + "/lexglyph/export", { method: "POST", body: "{}" });
  assert.equal(oldExport.status, 308);
  assert.equal(loc(oldExport), target + "/lex/export");
  const root = await ask(glyphTools, target + "/");
  assert.equal(root.status, 302);
  assert.equal(loc(root), "/tools");
  const catalog = await ask(glyphTools, target + "/tools");
  assert.equal(catalog.status, 200);
  assert.match(await catalog.text(), /href="\/lex">LexGlyph/);
  const oldCatalog = await ask(glyphTools, TOOLS + "/tools?ref=directory");
  assert.equal(loc(oldCatalog), target + "/tools?ref=directory");
  const detail = await ask(glyphTools, target + "/tools/btc-fees");
  assert.equal(detail.status, 200);
  assert.match(await detail.text(), /GlyphTools/);
  const agentDocs = await ask(glyphTools, target + "/llms.txt", { headers: JSON_CLIENT });
  assert.match(await agentDocs.text(), /^# GlyphTools/);
  const lex = await ask(glyphTools, target + "/lex?lang=sv");
  assert.equal(lex.status, 200);
  assert.ok((await lex.text()).includes(`href="${target}/lex?lang=sv"`));
  const api = await ask(glyphTools, TOOLS + "/btc-fees", { headers: JSON_CLIENT });
  const newApi = await ask(glyphTools, target + "/btc-fees", { headers: JSON_CLIENT });
  for (const [response, host] of [[api, TOOLS], [newApi, target]]) {
    assert.equal(response.status, 402);
    assert.equal(loc(response), null);
    const quote = JSON.parse(Buffer.from(response.headers.get("PAYMENT-REQUIRED"), "base64"));
    assert.ok(quote.resource.url.startsWith(host + "/btc-fees"));
  }
});

test("GlyphTools home opens the catalog for browsers and preserves machine discovery", async () => {
  for (const host of ["glyphtools.com", "www.glyphtools.com"]) {
    const url = `https://${host}/?ref=directory`;
    const browser = await ask(moved, url);
    assert.equal(browser.status, 302);
    assert.equal(new URL(loc(browser), url).pathname, "/tools");
    assert.equal(new URL(loc(browser), url).search, "?ref=directory");
    const agent = await ask(moved, url, { headers: { accept: "application/json" } });
    assert.equal((await agent.json()).id, "agent-data-tools");
  }
});

// 3 Dec 2026: GlyphTools is its own storefront. Every human page it serves names GlyphTools, the catalogue home says
// what the store sells and how a call is bought, and the buy page links the catalogue instead of the voice product.
test("GlyphTools pages carry the storefront's own name, not the voice brand", async () => {
  const target = "https://www.glyphtools.com";
  for (const path of ["/tools", "/tools/pdf-text", "/guides", "/guides/pdf-to-text-api", "/pdf-to-text-api", "/e-invoice", "/docs"]) {
    const r = await ask(glyphTools, target + path);
    assert.equal(r.status, 200, path);
    const html = await r.text();
    assert.match(html, /<title>[^<]*\| GlyphTools<\/title>/, "title names GlyphTools: " + path);
    assert.doesNotMatch(html, /<title>[^<]*\| Glyphcall<\/title>/, path);
  }
  const home = await (await ask(glyphTools, target + "/tools")).text();
  assert.match(home, /<h1>674 tools your AI agent can call<\/h1>|<h1>\d+ tools your AI agent can call<\/h1>/);
  // 10 Dec 2026: with card payments ready the key button opens the $1 checkout (tagged page_/tools); otherwise /credits.
  assert.match(home, /href="\/credits">Get a key from \$1<|data-ev="pack_click">Get a key: \$1 by card</);
  assert.match(home, /Failed calls are never charged/);
  const buy = await (await ask(glyphTools, target + "/credits")).text();
  assert.match(buy, /<title>API credits by card[^<]*\| GlyphTools<\/title>/);
  assert.match(buy, /<a href="\/tools"[^>]*>GlyphTools<\/a>/);
  assert.doesNotMatch(buy, /Building voices or transcripts instead|Transcribe Pro|Free voice tools/, "no voice upsell on the tool store's buy page");
  // The same page on the tool host before the move keeps its shipped Glyphcall header and crumbs.
  const old = await (await ask(moved, "https://tools.funwords.eu/credits")).text();
  assert.match(old, /Free voice tools/);
});

test("the GlyphTools 404 and status pages carry its name; the voice 404 is unchanged", () => {
  const load = (file) => { const entry = require.resolve("../" + file); const out = esbuild.buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false }); const m = new Module(entry, null); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd()); m._compile(out.outputFiles[0].text, entry); return m.exports; };
  const { notFoundPage } = load("src/lib/not-found-page.ts");
  const store = notFoundPage("tools", "GlyphTools");
  assert.match(store, /<title>Page not found \| GlyphTools<\/title>/);
  assert.match(store, /href="\/tools">Browse the tool catalogue/);
  assert.doesNotMatch(store, /voice\.glyphcall\.com\/studio|Glyphcall/, "no other brand on the store's 404");
  assert.match(notFoundPage("tools"), /Open Studio/, "the shared tools 404 keeps its Studio button");
  assert.match(notFoundPage(), /<title>Page not found \| Glyphcall<\/title>/);
  const { statusPage } = load("src/lib/status-page.ts");
  const empty = { windowDays: 7, coverage: { sinceUtc: "", throughUtc: "", observedDays: 0, missingDays: 7, recentObservedDays: 0, recentMissingDays: 3, note: "No rows." }, served: 0, serverErrors: 0, successRate: null, recent: { days: 3, served: 0, serverErrors: 0, successRate: null }, medianDailySuccessRate: null, daysAt99: 0, byDay: [], tools: [] };
  assert.match(statusPage("https://www.glyphtools.com", empty, "n", "GlyphTools"), /\| GlyphTools<\/title>[\s\S]*class="brand" href="\/">GlyphTools</);
  assert.match(statusPage("https://glyphcall.com", empty, "n"), /\| Glyphcall<\/title>/);
});
