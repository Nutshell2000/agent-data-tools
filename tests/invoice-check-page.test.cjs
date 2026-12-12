// 11 Dec 2026: the invoice check page for people (lib/invoice-check-page.ts), an upload form over /invoice/check.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");

async function load(rel) {
  const entry = require.resolve(`../${rel}`);
  const out = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, logLevel: "silent" });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(out.outputFiles[0].text, entry);
  return mod.exports;
}

test("the invoice check pages state the tool's own price and only send the file to /invoice/check", async () => {
  const P = await load("src/lib/invoice-check-page.ts"), D = await load("src/endpoints.ts"), K = await load("src/lib/credits.ts");
  const tool = D.ENDPOINTS.find((e) => e.path === "/invoice/check");
  const offer = P.checkOffer();
  assert.equal(offer.price, Number(tool.price.slice(1)));
  assert.equal(offer.perPack, Math.floor(K.CREDIT_PACKS[0].credits / Math.round(offer.price * 1000)));
  assert.deepEqual(offer.example, tool.outputExample, "the sample result is the published example");
  for (const [lang, path] of [["de", "/de/e-rechnung/rechnung-pruefen"], ["en", "/e-invoice/check-invoice"]]) {
    const page = P.invoiceCheckPage(lang, "https://example.test");
    assert.ok(page.includes(`<link rel="canonical" href="https://example.test${path}">`), lang);
    assert.ok(page.includes(`${offer.perPack} `), `${lang} names how many checks the pack buys`);
    assert.ok(!page.replace(/<script[\s\S]*?<\/script>/g, "").includes("undefined"), lang);
    const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(scripts.length, 1);
    assert.doesNotThrow(() => new Function(scripts[0]), lang);
    assert.deepEqual([...scripts[0].matchAll(/fetch\("([^"]+)"/g)].map((m) => m[1]), ["/invoice/check"]);
  }
  const EN = await load("src/lib/einvoice-pages.ts");
  assert.ok(EN.einvoicePagePaths().includes("/de/e-rechnung/rechnung-pruefen") && EN.einvoicePagePaths().includes("/e-invoice/check-invoice"));
});
