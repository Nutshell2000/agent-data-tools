// Every company page (about/faq/contact/privacy/terms/refunds/support/changelog, all built by src/lib/legal.ts)
// carries the full Open Graph set, its og:url matches its canonical, and its og:title matches its <title>.
// Measured live 7 Dec 2026: all 8 had twitter:card + og:image (added by lib/page-headers.ts's withSocialTags
// pass) but NOT og:type/site_name/title/description/url, so a share of /about showed a card with no title,
// no description and no URL. No network, no payment.
const assert = require("node:assert/strict");
const Module = require("node:module");
const { before, test } = require("node:test");
const esbuild = require("esbuild");

async function loadTypeScript(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const loaded = new Module(entry, module);
  loaded.filename = entry;
  loaded.paths = Module._nodeModulePaths(process.cwd());
  loaded._compile(result.outputFiles[0].text, entry);
  return loaded.exports;
}

let legal;
before(async () => { legal = await loadTypeScript(require.resolve("../src/lib/legal.ts")); });

const PAGES = [
  ["/privacy", () => legal.PRIVACY_HTML], ["/terms", () => legal.TERMS_HTML], ["/support", () => legal.SUPPORT_HTML],
  ["/contact", () => legal.CONTACT_HTML], ["/refunds", () => legal.REFUNDS_HTML], ["/faq", () => legal.FAQ_HTML],
  ["/about", () => legal.ABOUT_HTML], ["/changelog", () => legal.CHANGELOG_HTML],
];

test("every company page carries the full og set (7 Dec 2026)", () => {
  for (const [path, get] of PAGES) {
    const html = get();
    for (const tag of ["og:type", "og:site_name", "og:title", "og:description", "og:url"]) {
      assert.ok(html.includes(`property="${tag}"`), `${path} is missing ${tag}`);
    }
  }
});

test("og:url matches the canonical and og:title matches <title> on every company page", () => {
  for (const [path, get] of PAGES) {
    const html = get();
    const url = (html.match(/property="og:url" content="([^"]+)"/) || [])[1];
    const canonical = (html.match(/rel="canonical" href="([^"]+)"/) || [])[1];
    const ogTitle = (html.match(/property="og:title" content="([^"]+)"/) || [])[1];
    const titleTag = (html.match(/<title>([^<]+)<\/title>/) || [])[1];
    assert.equal(url, canonical, `${path}: og:url ${url} vs canonical ${canonical}`);
    assert.equal(ogTitle, titleTag, `${path}: og:title '${ogTitle}' vs <title> '${titleTag}'`);
    assert.match(html, /<meta property="og:description" content="[^"]{40,}"/, `${path}: og:description carries the page's own text`);
  }
});

test("the shared pass does not duplicate an og:image the page already declares", async () => {
  // withSocialTags adds og:image only when the page has none; the company pages get theirs from it, so the
  // pass must stay silent here (two og:image tags would be invalid).
  const { withSocialTags } = await loadTypeScript(require.resolve("../src/lib/page-headers.ts"));
  const origin = "https://glyphcall.com";
  for (const [path, get] of PAGES) {
    const once = withSocialTags(get(), origin, "Glyphcall");
    const images = (once.match(/<meta property="og:image"/g) || []).length;
    assert.equal(images, 1, `${path} carries ${images} og:image tags`);
    assert.ok(once.includes('name="twitter:card"'), `${path} keeps its twitter:card`);
    assert.ok(once.includes('<meta property="og:url"'), `${path} keeps the og:url this fix added`);
  }
});