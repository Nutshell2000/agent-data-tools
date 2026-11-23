const assert = require("node:assert/strict");
const { test } = require("node:test");
const esbuild = require("esbuild");

test("the public homepage sends creators to Studio and shows payment methods", () => {
  const result = esbuild.buildSync({
    entryPoints: ["src/lib/home-page.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  const homepage = { exports: {} };
  new Function("module", "exports", "require", result.outputFiles[0].text)(homepage, homepage.exports, require);
  const render = homepage.exports.landingPage;
  for (const lang of ["en", "sv"]) {
    const html = render("Glyphcall", "https://glyphcall.com", true, { lang });
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/studio"[^>]*>Open Studio free/);
    assert.doesNotMatch(html, /href="[^"]*(?:transcrib|text-to-speech|lex\.glyphcall)|<(?:textarea|audio|iframe)\b/i);
    assert.match(html, /<footer>[\s\S]*Card[\s\S]*Apple Pay[\s\S]*Google Pay[\s\S]*Link[\s\S]*USDC/);
  }
  assert.doesNotMatch(render("Glyphcall", "https://glyphcall.com", false), /Apple Pay/);
});

