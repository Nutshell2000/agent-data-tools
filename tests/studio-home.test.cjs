const assert = require("node:assert/strict");
const { test } = require("node:test");
const esbuild = require("esbuild");

test("the public homepage sends creators to Studio and keeps checkout logos discreet", () => {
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
    assert.match(html, /A creative workspace for everything you want to say/);
    assert.match(html, /<footer>[\s\S]*payment-marks[\s\S]*visa\.svg[\s\S]*apple-pay\.svg/);
    assert.doesNotMatch(html, /Payment options|Local payment methods|USDC|<h2>.*Pay/);
    assert.match(html, /rel="icon" href="\/favicon\.svg\?v=2"/);
    assert.match(html, /rel="apple-touch-icon" href="\/favicon\.png\?v=2"/);
    assert.ok(html.indexOf("studio-note") < html.indexOf("payment-marks"), "the Studio introduction comes before the footer marks");
  }
  const noCheckout = render("Glyphcall", "https://glyphcall.com", false);
  assert.doesNotMatch(noCheckout, /<ul class="payment-marks"|src="\/payment-logos\//);
  const logoResult = esbuild.buildSync({ entryPoints: ["src/lib/logo.ts"], bundle: true, platform: "node", format: "cjs", write: false });
  const logoModule = { exports: {} };
  new Function("module", "exports", logoResult.outputFiles[0].text)(logoModule, logoModule.exports);
  const logo = logoModule.exports;
  assert.match(logo.FAVICON_SVG, /#4f46e5/);
  assert.doesNotMatch(logo.FAVICON_SVG, /#1f7a4d|\{ \}/i);
  const png = Buffer.from(logo.LOGO_PNG_BASE64, "base64");
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
  assert.equal(png.readUInt32BE(16), 512);
});

