// The installable app was removed on 27 Nov 2026 (owner: "we only use our online studio"): its old addresses go to Studio.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");

test("the Worker redirects /app and /<lang>/app to the online Studio, and lists none of them", () => {
  const src = fs.readFileSync("src/index.ts", "utf8");
  assert.match(src, /APP_GONE = new RegExp\(/);
  assert.match(src, /c\.redirect\(VOICE_SITE \+ "\/studio", 301\)/);
  assert.ok(!/app\.get\(APP_PATH/.test(src), "no install page route is left");
  const disc = fs.readFileSync("src/discovery.ts", "utf8");
  assert.ok(!/PEOPLE_FIRST = \[[^\]]*"\/app"/.test(disc), "the sitemap lists no install page");
});

test("a browser on the voice site is sent from the API's legal pages to the voice product's own", async () => {
  const esbuild = require("esbuild");
  const r = esbuild.buildSync({ entryPoints: ["src/lib/tool-page-split.ts"], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  const mk = (url) => ({ method: "GET", url, header: (n) => (n === "accept" ? "text/html" : undefined) });
  const res = { status: 200, contentType: "text/html" };
  const to = (url) => m.exports.movedToolPageUrl(mk(url), res, "https://tools.funwords.eu", new Set(), "lex.example");
  assert.equal(to("https://glyphcall.com/terms"), "https://voice.glyphcall.com/terms");
  assert.equal(to("https://glyphcall.com/privacy"), "https://voice.glyphcall.com/privacy");
  assert.equal(to("https://glyphcall.com/refunds"), "https://voice.glyphcall.com/refunds");
  assert.equal(to("https://glyphcall.com/support"), "https://glyphcall.com/contact");
  assert.equal(to("https://glyphcall.com/agents"), "https://tools.funwords.eu/agents");
  assert.equal(to("https://glyphcall.com/changelog"), "https://tools.funwords.eu/changelog");
  assert.equal(to("https://tools.funwords.eu/terms"), null, "the tool host keeps its own terms");
  const back = m.exports.movedVoicePageUrl(mk("https://tools.funwords.eu/terms"), res, "https://tools.funwords.eu", "https://glyphcall.com", new Set());
  assert.equal(back, null, "and does not bounce them to the voice site");
});
