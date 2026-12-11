// 11 Dec 2026: the free e-invoice viewer reads XRechnung / ZUGFeRD files in the browser (lib/einvoice-viewer.ts).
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

test("both viewer pages are complete, name each other and make no request of their own", async () => {
  const V = await load("src/lib/einvoice-viewer.ts");
  const origin = "https://example.test";
  for (const [lang, path, other] of [["de", "/de/e-rechnung/viewer", "/e-invoice/viewer"], ["en", "/e-invoice/viewer", "/de/e-rechnung/viewer"]]) {
    const page = V.einvoiceViewerPage(lang, origin, "Glyphcall");
    assert.ok(page.includes(`<html lang="${lang}">`) && page.includes(`<link rel="canonical" href="${origin}${path}">`), lang);
    assert.ok(page.includes(`href="${origin}${other}"`), `${lang} names the other language`);
    assert.ok(!page.replace(/<script[\s\S]*?<\/script>/g, "").includes("undefined"), `${lang}: no unfilled value in the visible page`);
    // The privacy promise: no fetch, XMLHttpRequest, sendBeacon or external script in the page.
    assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|<script[^>]+src=/.test(page), `${lang}: the file is never sent anywhere`);
    // Every inline script parses.
    const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(scripts.length, 1);
    assert.doesNotThrow(() => new Function(scripts[0]), lang);
    // The data blocks are JSON, and the example is a real XRechnung.
    for (const id of ["gv-labels", "gv-units", "gv-means", "gv-example"]) {
      const m = new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`).exec(page);
      assert.ok(m, `${lang}: ${id}`);
      const value = JSON.parse(m[1]);
      if (id === "gv-example") assert.match(value, /<rsm:CrossIndustryInvoice[\s>]/);
    }
  }
});

test("the viewer pages join the sitemap and the API pages link to them", async () => {
  const EN = await load("src/lib/einvoice-pages.ts"), DE = await load("src/lib/einvoice-pages-de.ts");
  const paths = EN.einvoicePagePaths();
  assert.ok(paths.includes("/e-invoice/viewer") && paths.includes("/de/e-rechnung/viewer"));
  assert.ok(EN.einvoiceIndexPage("https://example.test", true).includes('href="/e-invoice/viewer"'));
  assert.ok(DE.einvoiceIndexPageDe("https://example.test", true).includes('href="/de/e-rechnung/viewer"'));
});
