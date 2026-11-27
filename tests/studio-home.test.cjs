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
  // The English page keeps its exact copy (the shipped page has not changed one word); every other language
  // prints its own words, so the assertions there check the same structure and targets, not English literals.
  const en = render("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  assert.match(en, /href="https:\/\/voice\.glyphcall\.com\/studio"[^>]*>Open Studio free/);
  assert.doesNotMatch(en, /href="[^"]*(?:transcrib|text-to-speech|lex\.glyphcall)|<(?:textarea|audio|iframe)\b/i);
  assert.match(en, /A creative workspace for everything you want to say/);
  assert.match(en, /<footer>[\s\S]*payment-marks[\s\S]*visa\.svg[\s\S]*apple-pay\.svg/);
  assert.doesNotMatch(en, /Payment options|Local payment methods|USDC|<h2>.*Pay/);
  assert.match(en, /rel="icon" href="\/favicon\.svg\?v=2"/);
  assert.match(en, /rel="apple-touch-icon" href="\/favicon\.png\?v=2"/);
  assert.ok(en.indexOf("studio-note") < en.indexOf("payment-marks"), "the Studio introduction comes before the footer marks");
  for (const lang of ["en", "sv"]) {
    const html = render("Glyphcall", "https://glyphcall.com", true, { lang });
    assert.match(html, new RegExp(`<html lang="${lang}">`));
    assert.match(html, new RegExp(`<main lang="${lang}">`));
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/studio"/, `${lang}: the Studio door`);
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/how-to\/"/, `${lang}: the how-to guides`);
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/terms"/, `${lang}: terms on the voice host`);
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/privacy"/, `${lang}: privacy on the voice host`);
    assert.match(html, /href="\/pricing"/, `${lang}: pricing stays on this host`);
    assert.doesNotMatch(html, /href="[^"]*(?:transcrib|text-to-speech|lex\.glyphcall)|<(?:textarea|audio|iframe)\b/i);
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


const loadTs = (entry) => {
  const out = esbuild.buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports;
};

test("the Studio homepage never links people to the developer tool catalog", () => {
  const { landingPage } = loadTs("src/lib/home-page.ts");
  for (const lang of ["en", "sv", "de", "es"]) {
    const html = landingPage("Glyphcall", "https://glyphcall.com", true, { lang });
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    for (const banned of ["/agents", "/tools", "/docs", "/guides", "/about", "/faq", "/terms", "/privacy", "/refunds", "/changelog", "/status", "/credits", "/llms.txt", "/openapi.json"]) {
      assert.ok(!hrefs.includes(banned), `${lang}: ${banned} is a developer/tool-call page`);
    }
    assert.doesNotMatch(html, />(?:Developers|Utvecklare|Entwickler|Desarrolladores)</, `${lang}: no developer nav item`);
    // The English page keeps its exact English link text; every language names those links in its own words.
    if (lang === "en") {
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/terms">Terms</);
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/privacy">Privacy</);
    } else {
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/terms">[^<]+</);
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/privacy">[^<]+</);
      assert.doesNotMatch(html, /<a[^>]*>Terms<\/a>|<a[^>]*>Privacy<\/a>/, `${lang}: the footer labels are translated`);
    }
  }
});

test("a dead link opened in a browser gets a Glyphcall page; agents keep the JSON answer", () => {
  const { wantsHtml, notFoundPage } = loadTs("src/lib/not-found-page.ts");
  const chrome = "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8";
  assert.equal(wantsHtml(chrome, "navigate"), true);
  assert.equal(wantsHtml(chrome, null), true);
  assert.equal(wantsHtml("*/*", null), false, "fetch/curl default stays JSON");
  assert.equal(wantsHtml("application/json", null), false);
  assert.equal(wantsHtml("application/json, text/html", null), false);
  assert.equal(wantsHtml(chrome, "cors"), false, "a script fetch is not a page visit");
  assert.equal(wantsHtml(undefined, undefined), false);
  const html = notFoundPage();
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/studio"/);
  assert.doesNotMatch(html, /\/agents|\/tools|x402|USDC|llms\.txt|openapi/);
});
