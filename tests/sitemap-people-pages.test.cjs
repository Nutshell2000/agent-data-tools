// 3 Dec 2026: the voice site's sitemap is its people pages. A live crawl found the reader's demo page
// (/examples/extract/, served on every host for machines) listed on glyphcall.com with no description, and the
// About page carrying the placeholder description "Glyphcall: About." (17 characters) in search results.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");

function load(rel) {
  const entry = require.resolve(rel);
  const out = esbuild.buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, logLevel: "silent" });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd());
  mod._compile(out.outputFiles[0].text, entry);
  return mod.exports;
}

test("a listed page under a never-moved machine prefix goes to the tool sitemap, not the voice one", () => {
  const { sitemapFor } = load("../src/lib/tool-page-split.ts");
  const paths = ["/", "/pricing", "/about", "/credits", "/examples/extract/", "/tools", "/tools/pdf-text", "/guides/x"];
  const voice = sitemapFor("voice", paths), tools = sitemapFor("tools", paths);
  assert.deepEqual(voice, ["/", "/pricing", "/about", "/credits"]);
  assert.ok(tools.includes("/examples/extract/"));
  assert.equal(voice.length + tools.length, paths.length, "every listed page is in exactly one sitemap");
});

test("the Glyphcall About page has a real description", () => {
  const { GLYPHCALL_ABOUT_HTML } = load("../src/lib/legal.ts");
  const d = (GLYPHCALL_ABOUT_HTML.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  assert.ok(d && d.length >= 70 && d.length <= 160, `description length ${d && d.length}`);
  assert.doesNotMatch(d, /^Glyphcall: About\.$/);
});
