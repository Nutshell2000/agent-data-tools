// SEO and safety fixes of 21 Nov 2026 (technical SEO audit and external security scan of glyphcall.com):
// - lex.glyphcall.com serves only LexGlyph (root page, its own sitemap and robots.txt); every other path is a redirect to
//   the main site, and the main site's /lexglyph moves to lex (LexGlyph moved to lex.funwords.eu on 27 Nov 2026; the old
//   hostname answers a 301 to the same path and query there);
// - per-chain copies of one method stay up with noindex and leave the sitemap; the sitemap puts people's pages first,
//   lists the trust pages and no non-HTML file;
// - titles of at most 60 characters with the Glyphcall brand, descriptions of at most 160, twitter:card and og:image;
// - framing, base-uri, plugin and permission headers on HTML, Vary: Accept where the body depends on Accept, HSTS with
//   includeSubDomains;
// - the report routes answer anonymous callers from a 5-minute memo without forcing a counter write.
const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");
const path = require("node:path");
const { Miniflare, convertV4MiniflareOptions } = require("miniflare");

const SITE = "https://glyphcall.com", LEX = "https://lex.funwords.eu", LEX_OLD = "https://lex.glyphcall.com";
const BROWSER = { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36" };
const TOKEN = "owner-test-token";
let mf, H, T, D;

async function loadTs(rel) {
  const entry = require.resolve(rel);
  const r = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, logLevel: "silent" });
  const m = new Module(entry, null); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd()); m._compile(r.outputFiles[0].text, entry);
  return m.exports;
}

before(async () => {
  H = await loadTs("../src/lib/page-headers.ts");
  T = await loadTs("../src/lib/seo-text.ts");
  D = await loadTs("../src/discovery.ts");
  const b = await esbuild.build({ entryPoints: ["src/index.ts"], bundle: true, format: "esm", platform: "browser", write: false, logLevel: "silent", external: ["cloudflare:workers", "node:*"], alias: { "ajv/dist/2020.js": path.resolve("src/lib/ajv-unavailable.ts") }, plugins: [{ name: "url", setup(p) { p.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true })); } }] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: "2026-09-01", compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true } }, kvNamespaces: ["TRIALS"],
    bindings: { PAY_TO: "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5", NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "on", MPP_EVM: "off", QUOTE_CACHE: "off", FACILITATOR_URL: "https://fixture.invalid", BASE_RPC_URL: "https://fixture.invalid",
      PUBLIC_SITE_ORIGIN: SITE, RETIRED_PUBLIC_HOSTS: "tools.funwords.eu,www.glyphcall.com", PUBLIC_BRAND: "Glyphcall", REVENUE_TOKEN: TOKEN, REPORT_CACHE_SECONDS: "300" },
    outboundService: async () => new Response("offline", { status: 503 }) }));
});
after(async () => { await mf?.dispose(); });

const ask = (url, { method = "GET", headers = BROWSER, body } = {}) => mf.dispatchFetch(url, { method, headers, body, redirect: "manual" });
const page = async (url, headers) => { const r = await ask(url, { headers }); return { r, html: await r.text() }; };
const tag = (html, re) => (html.match(re) ?? [])[1];
const titleOf = (html) => tag(html, /<title>([^<]*)<\/title>/);
const descOf = (html) => tag(html, /<meta name="description" content="([^"]*)"/);
const canonicalOf = (html) => tag(html, /<link rel="canonical" href="([^"]*)"/);
const unesc = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

test("lex root is the LexGlyph page, canonical to the lex root, with every language and x-default", async () => {
  const { r, html } = await page(`${LEX}/`);
  assert.equal(r.status, 200);
  assert.equal(canonicalOf(html), `${LEX}/`);
  assert.match(html, /<link rel="alternate" hreflang="x-default" href="https:\/\/lex.funwords.eu\/">/);
  assert.match(html, /<link rel="alternate" hreflang="sv" href="https:\/\/lex.funwords.eu\/\?lang=sv">/);
  assert.match(html, /<form method="get" action="\/" role="search">/);
  assert.match(html, /href="https:\/\/glyphcall.com\/about"/, "footer links name the main site");
  assert.match(html, /href="\/lexglyph\/security\?lang=en"/, "LexGlyph's own pages stay on lex");
  assert.match(html, /GET https:\/\/glyphcall.com\/law\/search/);
  const sv = await page(`${LEX}/?lang=sv`);
  assert.equal(canonicalOf(sv.html), `${LEX}/?lang=sv`);
});

test("every other path on lex is a redirect to the same path on the main site; LexGlyph's own paths stay", async () => {
  for (const p of ["/tools/weather", "/weather?city=Oslo", "/about", "/docs", "/eu-law-search-api"]) {
    const r = await ask(LEX + p);
    assert.equal(r.status, 301, p);
    assert.equal(r.headers.get("location"), SITE + p, p);
  }
  const post = await ask(`${LEX}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(post.status, 308, "a POST keeps its method and body");
  const old = await ask(`${LEX}/lexglyph?lang=de`);
  assert.equal(old.status, 301);
  assert.equal(old.headers.get("location"), "/?lang=de");
  assert.equal((await ask(`${LEX}/lexglyph/security`)).status, 200);
});

test("lex has its own sitemap, named in its robots.txt; the main site's /lexglyph moves to lex", async () => {
  const xml = await (await ask(`${LEX}/sitemap.xml`)).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length >= 2 && locs.length <= 10, String(locs.length));
  assert.ok(locs.every((u) => u.startsWith(`${LEX}/`)), "only lex pages");
  assert.equal(locs[0], `${LEX}/`);
  assert.match(await (await ask(`${LEX}/robots.txt`)).text(), /Sitemap: https:\/\/lex.funwords.eu\/sitemap.xml/);
  const moved = await ask(`${SITE}/lexglyph?lang=sv`);
  assert.equal(moved.status, 301);
  assert.equal(moved.headers.get("location"), `${LEX}/?lang=sv`);
});

test("lex's old hostname lex.glyphcall.com sends everything on in one hop: LexGlyph's own paths to lex.funwords.eu, the rest to the main site", async () => {
  for (const [p, want] of [["/", `${LEX}/`], ["/?lang=sv", `${LEX}/?lang=sv`], ["/lexglyph", `${LEX}/`], ["/lexglyph?lang=de", `${LEX}/?lang=de`], ["/lexglyph/security", `${LEX}/lexglyph/security`], ["/robots.txt", `${LEX}/robots.txt`], ["/sitemap.xml", `${LEX}/sitemap.xml`], ["/about", SITE + "/about"], ["/tools/weather", SITE + "/tools/weather"]]) {
    const r = await ask(LEX_OLD + p);
    assert.equal(r.status, 301, p);
    assert.equal(r.headers.get("location"), want, p);
  }
  const post = await ask(`${LEX_OLD}/lexglyph/export`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "q=hello" });
  assert.equal(post.status, 308, "a POST keeps its method and body");
  assert.equal(post.headers.get("location"), `${LEX}/lexglyph/export`);
});

test("the main sitemap: people's pages first, trust pages in, no lex page, no SKILL.md, one page per chain method", async () => {
  const xml = await (await ask(`${SITE}/sitemap.xml`)).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  assert.deepEqual(paths.slice(0, 17), ["/", "/es/", "/de/", "/fr/", "/sv/", "/nl/", "/lt/", "/th/", "/pt/", "/ru/", "/zh/", "/uk/", "/hi/", "/id/", "/start", "/pricing", "/alternatives/elevenlabs"], "the front page in each language, then pricing and the comparison");
  for (const p of ["/about", "/faq", "/contact", "/tools/eth-balance", "/tools/eth-call", "/vat-number-check"]) assert.ok(paths.includes(p), p);
  for (const p of ["/tools/base-balance", "/tools/gnosis-gas-history", "/lexglyph", "/skills/spellzcode-x402-reader/SKILL.md"]) assert.ok(!paths.includes(p), p);
  assert.equal(new Set(paths).size, paths.length, "no URL twice");
  // The invoice viewer, creator and check in 14 languages add 42 pages; the cap still catches a per-chain or per-tool flood.
  assert.ok(paths.length < 800, `sitemap has ${paths.length} URLs`);
});

test("a per-chain copy keeps its page with noindex, follow; the representative stays indexable", async () => {
  const clone = await page(`${SITE}/tools/base-balance`);
  assert.equal(clone.r.status, 200);
  assert.match(clone.html, /<meta name="robots" content="noindex, follow">/);
  assert.match(clone.html, /href="\/tools\/eth-balance"/);
  const rep = await page(`${SITE}/tools/eth-balance`);
  assert.doesNotMatch(rep.html, /noindex/);
});

test("titles fit 60 characters with the Glyphcall brand, descriptions fit 160, social tags and one brand", async () => {
  for (const p of ["/tools/eth-balance", "/tools/weather", "/tools/extract", "/tools", "/about", "/terms", "/vat-number-check"]) {
    const { html } = await page(SITE + p);
    const title = unesc(titleOf(html));
    assert.ok(title.length <= 60, `${p}: ${title.length} "${title}"`);
    assert.doesNotMatch(title, /GlyphTools/, p);
    const d = descOf(html);
    if (d) assert.ok(unesc(d).length <= 160, `${p}: description ${unesc(d).length}`);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, p);
    assert.match(html, /<meta property="og:image" content="https:\/\/glyphcall.com\/og-glyphcall.png">/, p);
  }
  assert.match(titleOf((await page(`${SITE}/tools/extract`)).html), / \| Glyphcall$/, "the brand where it fits");
  const tool = (await page(`${SITE}/tools/weather`)).html;
  assert.match(tool, /"provider":\{"@type":"Organization","name":"Glyphcall"/);
  assert.match(tool, /"@type":"BreadcrumbList"/);
  const about = (await page(`${SITE}/about`)).html;
  assert.equal(titleOf(about), "About | Glyphcall");
  assert.equal(canonicalOf(about), `${SITE}/about`);
});

test("HTML answers carry Permissions-Policy; HSTS covers subdomains; / varies on Accept", async () => {
  const r = await ask(`${SITE}/credits`);
  await r.arrayBuffer();
  assert.match(r.headers.get("permissions-policy"), /camera=\(\).*microphone=\(self\)/);
  assert.equal(r.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.match(r.headers.get("vary") ?? "", /Accept/);
  for (const headers of [BROWSER, { accept: "application/json", "user-agent": "node" }]) {
    const root = await ask(`${SITE}/`, { headers });
    await root.arrayBuffer();
    assert.match(root.headers.get("vary") ?? "", /Accept/, headers.accept);
  }
  const json = await ask(`${SITE}/health`, { headers: { accept: "application/json" } });
  await json.arrayBuffer();
  assert.equal(json.headers.get("permissions-policy"), null, "JSON answers keep their headers");
});

test("only Permissions-Policy is added to HTML (framing and referrer belong to lib/response-headers.ts), and Vary keeps what is there", () => {
  const h1 = new Headers({ "content-security-policy": "frame-ancestors 'self'", "permissions-policy": "camera=()" });
  H.setHtmlHeaders(h1);
  assert.equal(h1.get("content-security-policy"), "frame-ancestors 'self'");
  assert.equal(h1.get("permissions-policy"), "camera=()", "a route's own policy is kept");
  assert.equal(h1.get("x-frame-options"), null);
  const h2 = new Headers();
  H.setHtmlHeaders(h2);
  assert.deepEqual([...h2.keys()], ["permissions-policy"]);
  const v = new Headers({ vary: "Origin" });
  H.varyOnAccept(v); H.varyOnAccept(v);
  assert.equal(v.get("vary"), "Origin, Accept");
});

test("titles and descriptions are cut at a word boundary", () => {
  assert.equal(T.seoTitle("Weather API", "Glyphcall"), "Weather API | Glyphcall");
  const long = "A very long page title that certainly goes past the sixty character limit of results";
  const t = T.seoTitle(long, "Glyphcall");
  assert.ok(t.length <= 60 && t.endsWith("…") && !/\s…$/.test(t), t);
  assert.equal(T.seoTitle([long, "Short form"], "Glyphcall"), "Short form | Glyphcall");
  const d = T.metaDescription("word ".repeat(60));
  assert.ok(d.length <= 160 && d.endsWith("word…"), d);
});

test("the report routes: anonymous reads are cached for 5 minutes without internal state; the owner gets a fresh one", async () => {
  for (const p of ["/metrics", "/metrics/callers", "/status", "/revenue"]) {
    const r = await ask(SITE + p, { headers: { accept: "application/json" } });
    await r.arrayBuffer();
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get("cache-control"), "public, max-age=300", p);
    assert.equal(r.headers.get("x-metrics-state"), null, p);
  }
  for (let i = 0; i < 2; i++) {
    const r = await ask(`${SITE}/metrics`, { headers: { accept: "application/json" } });
    const days = await r.json();
    const coverage = JSON.parse(r.headers.get("x-metrics-coverage"));
    assert.equal(coverage.windowDays, 30);
    assert.equal(coverage.observedDays, Object.keys(days).length);
    assert.equal(coverage.completeness, "unknown");
  }
  const owner = await ask(`${SITE}/metrics`, { headers: { accept: "application/json", authorization: `Bearer ${TOKEN}` } });
  await owner.arrayBuffer();
  assert.ok(owner.headers.get("x-metrics-state"), "the owner sees the counter state");
  assert.equal(owner.headers.get("cache-control"), "private, no-store");
  const rev = await (await ask(`${SITE}/revenue`, { headers: { accept: "application/json", authorization: `Bearer ${TOKEN}` } })).json();
  assert.ok("cardCredits" in rev, "card figures only with the token");
});

test("sitemapPaths keeps the people-first order and drops each per-chain copy", () => {
  const paths = D.sitemapPaths();
  assert.equal(paths[0], "/");
  assert.ok(paths.indexOf("/about") < paths.indexOf("/tools"));
  assert.ok(!paths.some((p) => p.endsWith(".md")));
});

test("/about and /faq on glyphcall.com describe the voice product; the seller and wallet facts stay on /about", async () => {
  const about = await (await ask(`${SITE}/about`)).text();
  assert.match(about, /<h1>About Glyphcall<\/h1>/);
  assert.ok(!about.includes("GlyphTools is a service"), "the developer catalog no longer introduces the brand");
  for (const fact of ["SpellzCode, Sweden", "/.well-known/paycheck.json", "/status", 'id="security"']) assert.ok(about.includes(fact), fact);
  const faq = await (await ask(`${SITE}/faq`)).text();
  assert.match(faq, /"@type":"FAQPage"/, "FAQ rich-result markup");
  assert.ok(faq.includes("for the basics") && !faq.includes("10,000"), "free is the basics (owner, 27 Nov 2026)");
  assert.ok(!/x402|USDC|trial=1/.test(faq), "no payment-protocol talk in the people FAQ");
  assert.ok(faq.includes('href="/pricing"') && faq.includes('href="/credits"'));
  assert.match(faq, /name="description" content="[^"]*plans and pricing/);
  assert.ok(faq.includes("54 voices in 9 languages"), "the voice languages (CONSOLE_VOICE_LANGS), not the transcription list");
  assert.ok(!/commercially/.test(faq), "no promise about commercial use that is not checked for every voice");
  assert.ok(about.includes("Glyphcall is a SpellzCode service") && !about.includes("GlyphTools is a SpellzCode service"), "Glyphcall footer");
});

test("every inline script on the people pages parses (a template-string escape once left /account with a syntax error)", async () => {
  // 26 Nov 2026: /account served .replace(/+/g,'-').replace(///g,'_') because backslashes inside a template literal are
  // consumed, so the whole sign-in script failed to load. This only compiles each script, it never runs one.
  for (const path of ["/", "/pricing", "/account", "/transcribe-pro", "/about", "/faq", "/contact", "/sv/"]) {
    const res = await ask(`${SITE}${path}`);
    assert.equal(res.status, 200, path);
    const html = await res.text();
    const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="(?:application\/ld\+json|module)")[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    for (const [i, body] of scripts.entries()) assert.doesNotThrow(() => new Function(body), `${path}: inline script ${i} does not parse`);
  }
});

test("the people pages keep the accessibility basics an automated scan found missing (26 Nov 2026)", async () => {
  for (const path of ["/about", "/faq"]) {
    const html = await (await ask(`${SITE}${path}`)).text();
    assert.match(html, /<main>[\s\S]*<h1>[\s\S]*<\/main>/, `${path}: content is inside a main landmark`);
    assert.match(html, /<footer>[\s\S]*<\/footer>/, `${path}: the footer is a footer element`);
  }
  for (const path of ["/pricing", "/transcribe-pro"]) {
    const html = await (await ask(`${SITE}${path}`)).text();
    assert.ok(html.includes('class="scroll" tabindex="0" role="region"'), `${path}: the scrollable table can be reached from the keyboard`);
    assert.ok(html.includes('<th scope="col"><span class="sr">Feature</span></th>'), `${path}: the first table header has a name`);
    assert.ok(/p a:not\(\.btn\)\{text-decoration:underline/.test(html), `${path}: links in text are underlined, not colour only`);
  }
  const home = await (await ask(`${SITE}/`)).text();
  assert.ok(!home.includes("<aside"), "the Director box is not a nested landmark");
});
test("coherence (26 Nov 2026): the account page sells the real ladder; consumer pages link consumer legal pages; counts match the tools", async () => {
  const acct = await (await ask(`${SITE}/account`)).text();
  assert.ok(acct.includes("Starter · $3/month") && acct.includes("Scale · $129/month") && acct.includes("One-time pack · $1"), "the real plan ladder");
  assert.ok(!/Voice Pro|Voice \+ Transcribe|\$5\/month|\$7\/month|\$19\/month|19,000 credits/.test(acct), "no retired or developer plans on the account page");
  assert.ok(acct.includes('href="/credits"'), "API plans are one link away");
  for (const path of ["/about", "/faq", "/contact"]) {
    const html = await (await ask(`${SITE}${path}`)).text();
    assert.ok(html.includes("https://voice.glyphcall.com/terms") && html.includes("https://voice.glyphcall.com/privacy") && html.includes("https://voice.glyphcall.com/refunds"), `${path}: consumer Terms, Privacy and Refunds`);
    const footer = /<footer>([\s\S]*?)<\/footer>/.exec(html)[1];
    assert.ok(!footer.includes('href="/status"') && !footer.includes('href="/changelog"'), `${path}: no developer Status or Changelog links in the footer`);
    assert.ok(!html.includes("GlyphTools is a SpellzCode service") && html.includes("26 November 2026"), `${path}: Glyphcall footer and today's date`);
  }
  const pro = await (await ask(`${SITE}/transcribe-pro`)).text();
  assert.ok(pro.includes("19 to choose from") && !pro.includes("23 to choose from"), "the free transcription tool lists 19 languages (counted from its select)");
  assert.ok(!pro.includes("50 studio voices"), "hosted voices wording");
});
test("the homepage links the pages people search for, each on one of our own hosts (traffic plan, 26 Nov 2026)", async () => {
  const html = await (await ask(`${SITE}/`)).text();
  const section = /<details class="dd"><summary>Use cases<\/summary>[\s\S]*?<\/details>/.exec(html);
  assert.ok(section, "the Use cases menu exists");
  const hrefs = [...section[0].matchAll(/<a href="([^"]+)" data-ev="home_use_click"/g)].map((m) => m[1]);
  assert.equal(hrefs.length, 10);
  assert.equal(new Set(hrefs).size, 10, "no duplicate links");
  for (const h of hrefs) assert.match(h, /^https:\/\/(voice|studio)\.glyphcall\.com\/[a-z0-9-]+$/, h);
  for (const need of ["pdf-to-audio", "epub-to-audiobook", "read-pdf-aloud", "text-to-mp3", "subtitle-generator"]) assert.ok(hrefs.some((h) => h.endsWith(`/${need}`)), need);
  assert.ok(!/ElevenLabs/.test(section[0]), "no rival named on the home page (owner rule, 17 Nov)");
});
test("the credits page has no dead homepage anchors (26 Nov 2026)", async () => {
  const html = await (await ask(`${SITE}/credits`)).text();
  assert.ok(!/href="\/#(try|tools|pricing)"/.test(html), "/credits must not link to #try, #tools or #pricing on the homepage: the homepage has none of them");
});
test("/alternatives/elevenlabs is an honest comparison: dated, no cloning claim, no tool catalog, in the sitemap", async () => {
  const r = await ask(`${SITE}/alternatives/elevenlabs`);
  assert.equal(r.status, 200);
  const html = await r.text();
  const title = /<title>([^<]*)<\/title>/.exec(html)[1], desc = /name="description" content="([^"]*)"/.exec(html)[1];
  assert.ok(title.length <= 60, `title ${title.length}`);
  assert.ok(desc.length <= 160, `description ${desc.length}`);
  assert.match(html, /"@type":"FAQPage"/);
  assert.ok(html.includes("26 November 2026"), "the competitor column says when it was read");
  assert.ok(html.includes("54 voices in 9 languages") || html.includes("54 free voices in 9 languages"), "our voice and language counts come from the catalog");
  assert.ok(html.includes("Not offered") && html.includes("We do not offer voice cloning"), "we say plainly that we do not clone voices");
  assert.ok(!/<img|elevenlabs\.(png|svg)/i.test(html), "no images of the other company");
  assert.ok(!/\$19|x402|USDC|\/agents/.test(html), "no developer catalog on a consumer page");
  assert.ok(!html.includes("10,000 speech"), "free has no monthly cap (owner, 26 Nov)");
  const sm = await (await ask(`${SITE}/sitemap.xml`)).text();
  assert.ok(sm.includes("<loc>https://glyphcall.com/alternatives/elevenlabs</loc>"), "listed in the sitemap");
  const home = await (await ask(`${SITE}/`)).text();
  assert.ok(home.includes('href="/alternatives/elevenlabs"') && !home.includes("ElevenLabs"), "linked from the homepage footer without naming a rival there (owner rule, 17 Nov; page approved 26 Nov)");
});

test("/pricing is a real page with every plan from the code; /de goes to the German pages", async () => {
  // 26 Nov 2026: /pricing used to redirect (first to the Swedish home with a dead anchor, then to Studio#plans).
  // It is now the pricing page itself, built from PLAN_LADDER and the $1 pack (lib/pricing-page.ts).
  const p = await ask(`${SITE}/pricing?ref=x`);
  assert.equal(p.status, 200);
  assert.match(p.headers.get("vary") ?? "", /CF-IPCountry/, "it carries the language picker and the country offer (lib/i18n)");
  const html = await p.text();
  assert.ok(html.includes('og:locale'), "the language row and locale tags are added");
  const C = await loadTs("../src/lib/credits.ts");
  for (const step of C.PLAN_LADDER) {
    assert.ok(html.includes(`$${step.usdCents / 100}<small> / month`), `${step.name} price on the page`);
    assert.ok(html.includes(step.url), `${step.name} checkout link`);
  }
  assert.ok(html.includes(C.VOICE_HOURS_PACK_URL), "the $1 pack link");
  assert.ok(html.includes("1,000 characters") && !html.includes("10,000 speech"), "free is the basics (owner, 27 Nov 2026)");
  assert.ok(!/\$19|\$5<|\$7</.test(html), "no developer or retired plans on the consumer pricing page");
  assert.ok(html.includes("54 voices in 9 languages"), "voice languages, not the 23 transcription languages");
  assert.ok(!html.includes("/agents"), "no tool catalog links");
  const title = /<title>([^<]*)<\/title>/.exec(html)[1], desc = /name="description" content="([^"]*)"/.exec(html)[1];
  assert.ok(title.length <= 60, `title ${title.length}`);
  assert.ok(desc.length <= 160, `description ${desc.length}`);
  const home = await (await ask(`${SITE}/`)).text();
  assert.ok(home.includes('href="/pricing"'), "the homepage Pricing link stays on this host");
  assert.ok(!home.includes("studio#plans"), "no homepage link jumps to the Studio plans view any more");
  const s = await ask(`${SITE}/studio`);
  assert.equal(s.status, 301, "/studio used to 404 while every surface says 'Open Studio'");
  assert.equal(s.headers.get("location"), "https://voice.glyphcall.com/studio");
  const d = await ask(`${SITE}/de`);
  assert.equal(d.status, 301);
  assert.equal(d.headers.get("location"), "/de/", "the German front page (lib/i18n), which links the e-Rechnung section");
});

test("guide links do not swallow the punctuation after a URL", async () => {
  for (const p of ["/guides/ai-sdk", "/guides/local-mcp"]) {
    const { html } = await page(SITE + p);
    assert.doesNotMatch(html, /href="https:\/\/[^"]*[.,:;!?]"/, p);
  }
});

test("VIES: the free checker for people and the API page for developers link to each other", async () => {
  const idx = (await page(`${SITE}/vat-number-check`)).html;
  const t = unesc(titleOf(idx));
  assert.match(t, /VIES/); assert.match(t, /VAT/); assert.match(t, /validation/); assert.ok(t.length <= 60, t);
  assert.ok(unesc(descOf(idx)).length <= 160);
  assert.match(idx, /<label for="vatc-vat">VAT number, e\.g\. SE556677889901<\/label>/);
  assert.match(idx, /data-ev="vat_check"/);
  assert.match(idx, /<form class="try vatc" method="get" action="\/vat\/validate"/, "the plain form still works without JavaScript");
  assert.match(idx, /href="\/tools\/vat-validate"/);
  const de = unesc(titleOf((await page(`${SITE}/vat-number-check/germany`)).html));
  assert.match(de, /^VIES VAT number validation for Germany/);
  const api = (await page(`${SITE}/tools/vat-validate`)).html;
  assert.match(unesc(titleOf(api)), /^VIES VAT validation API/);
  const top = api.slice(api.indexOf("<h1>"), api.indexOf("<h2>"));
  assert.match(top, /<a href="\/vat-number-check">Check a VAT number by hand: free VIES checker<\/a>/, "above the API details");
  assert.doesNotMatch(api, /vat-checker/);
});

test("the checker words a busy register, used free checks and paused free checks for people", async () => {
  const V = await loadTs("../src/lib/vat-pages.ts");
  const per = V.checksPerDollar({ path: "/vat/validate", price: "$0.01" });
  assert.match(per, /^\d[\d,]*$/);
  assert.equal(V.checkerOutcome(503, false, per).text, "The EU register is busy. Try again in a moment; nothing was charged.");
  assert.match(V.checkerOutcome(402, false, per).text, /^Your 3 free checks are used\. Buy checks by card: \$1 for [\d,]+ checks\.$/);
  assert.match(V.checkerOutcome(402, true, per).text, /^Free checks are paused right now\./);
  assert.equal(V.checkerOutcome(402, false, "").text, "Your 3 free checks are used. Buy checks by card from $1.");
  assert.equal(V.checkerOutcome(200, false, per), null);
});

test("/app was removed (27 Nov 2026): it is a permanent redirect to the online Studio", async () => {
  const { r } = await page(`${SITE}/app`);
  assert.equal(r.status, 301);
  assert.equal(r.headers.get("location"), "https://voice.glyphcall.com/studio");
});
