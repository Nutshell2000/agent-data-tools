// The product site's front page and docs (src/lib/site-pages.ts): they sell the products by plan, name no payment
// protocol before the agents section, and promise nothing the service does not do.
const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");

async function loadTypeScript(entry) {
  const built = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, external: ["cloudflare:workers"] });
  const mod = new Module(entry, null);
  mod.filename = entry;
  mod.paths = Module._nodeModulePaths(process.cwd());
  mod._compile(built.outputFiles[0].text, entry);
  return mod.exports;
}

let landingPage, docsPage, PRODUCTS, productOffers, isHumanPage, sitemapXml, ENDPOINTS;
before(async () => {
  ({ landingPage, docsPage } = await loadTypeScript(require.resolve("../src/lib/site-pages.ts")));
  ({ PRODUCTS, productOffers } = await loadTypeScript(require.resolve("../src/lib/product-pages.ts")));
  ({ isHumanPage } = await loadTypeScript(require.resolve("../src/lib/funnel.ts")));
  ({ sitemapXml } = await loadTypeScript(require.resolve("../src/discovery.ts")));
  ({ ENDPOINTS } = await loadTypeScript(require.resolve("../src/endpoints.ts")));
});

test("the docs say how to send a key, what is charged, and how to send a file", () => {
  const html = docsPage("Glyphcall", "https://x.test");
  assert.match(html, /Authorization: Bearer \$API_KEY/);
  assert.match(html, /X-API-Key/);
  assert.match(html, /\/credits\/balance/);
  assert.match(html, /\/credits\/rotate/);
  assert.match(html, /-F &quot;file=@report\.pdf&quot;/);
  assert.match(html, /<td>5xx<\/td>[\s\S]*?<td>No<\/td>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/x\.test\/docs">/);
  assert.ok(ENDPOINTS.some((e) => e.path === "/vat/validate") && ENDPOINTS.some((e) => e.path === "/pdf/text"), "the tools the docs show exist");
  assert.doesNotMatch(html, /rate limit/i, "no limit is promised that the service does not enforce");
});

test("the new pages are counted and listed", () => {
  assert.ok(isHumanPage("/docs"));
  assert.ok(isHumanPage("/agents"));
  assert.ok(sitemapXml("https://x.test").includes("<loc>https://x.test/docs</loc>"));
  // 19 Nov 2026: the two high-intent voice/commercial pages were built but invisible to sitemap-driven crawlers.
  const sm = sitemapXml("https://x.test");
  assert.ok(sm.includes("<loc>https://x.test/app</loc>"), "the free app is in the sitemap");
  assert.ok(sm.includes("<loc>https://x.test/transcribe-pro</loc>"), "Transcribe Pro is in the sitemap");
  assert.ok(sm.includes("<loc>https://x.test/guides</loc>"), "the guide hub is in the sitemap");
  // 20 Nov 2026: the two indexable acquisition pages (card credits + free key) were absent from the sitemap.
  assert.ok(sm.includes("<loc>https://x.test/credits</loc>"), "the pricing page is in the sitemap");
  // 21 Nov 2026: free keys by e-mail are off, so their page is not listed (an unpaid probe must not meet a 404 on a listed path).
  assert.ok(!sm.includes("<loc>https://x.test/keys/free</loc>"), "the switched-off free-key page is not in the sitemap");
});
