// 11 Dec 2026: the three invoice pages for people (viewer, creator, invoice check) in every site language.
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

/** Every string in a dictionary with its dotted path. */
function strings(value, path = "", out = []) {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) strings(v, path ? `${path}.${k}` : k, out);
  return out;
}
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

test("every language has every string, none empty, with the same placeholders as English", async () => {
  const I = await load("src/lib/einvoice-i18n/index.ts"), L = await load("src/lib/i18n/locales.ts");
  assert.deepEqual(Object.keys(I.INVOICE_DICTS).sort(), [...L.LANGS].sort());
  const en = new Map(strings(I.INVOICE_DICTS.en));
  for (const lang of L.LANGS) {
    const own = new Map(strings(I.INVOICE_DICTS[lang]));
    assert.deepEqual([...own.keys()].filter((k) => !/^(viewer|creator|check)\.faq\[/.test(k)).sort(), [...en.keys()].filter((k) => !/^(viewer|creator|check)\.faq\[/.test(k)).sort(), lang);
    for (const [path, text] of own) {
      assert.ok(text.trim().length > 0, `${lang} ${path} is empty`);
      if (en.has(path)) assert.equal(placeholders(text), placeholders(en.get(path)), `${lang} ${path} placeholders`);
    }
    for (const page of ["viewer", "creator", "check"]) assert.ok(I.INVOICE_DICTS[lang][page].faq.length >= 4, `${lang} ${page} FAQ`);
  }
});

test("no language is left in English by mistake", async () => {
  const I = await load("src/lib/einvoice-i18n/index.ts");
  const en = new Map(strings(I.INVOICE_DICTS.en));
  // Words that are the same in most languages: codes, names of formats and standards, units.
  const shared = (s) => s.length <= 4 || /^(IBAN|BIC|VAT|Format|E-Mail|Email|Kontakt|Contact|Total|Status|kWh|km)$/i.test(s);
  for (const [lang, dict] of Object.entries(I.INVOICE_DICTS)) {
    if (lang === "en") continue;
    const same = strings(dict).filter(([path, text]) => en.get(path) === text && !shared(text));
    assert.ok(same.length <= 3, `${lang} keeps ${same.length} English strings: ${same.slice(0, 5).map(([p]) => p).join(", ")}`);
  }
});

test("each page in each language renders whole and names all its language versions", async () => {
  const V = await load("src/lib/einvoice-viewer.ts"), C = await load("src/lib/einvoice-creator.ts"), K = await load("src/lib/invoice-check-page.ts");
  const P = await load("src/lib/einvoice-i18n/paths.ts"), L = await load("src/lib/i18n/locales.ts");
  const render = { viewer: V.einvoiceViewerPage, creator: C.einvoiceCreatorPage, check: K.invoiceCheckPage };
  for (const page of ["viewer", "creator", "check"]) {
    for (const lang of L.LANGS) {
      const html = render[page](lang, "https://example.test", "Glyphcall");
      const path = P.invoicePagePath(page, lang);
      assert.ok(html.includes(`<html lang="${lang}">`) && html.includes(`<link rel="canonical" href="https://example.test${path}">`), `${page} ${lang}`);
      assert.equal((html.match(/<link rel="alternate" hreflang=/g) || []).length, L.LANGS.length + 1, `${page} ${lang} hreflang`);
      for (const other of L.LANGS) if (other !== lang) assert.ok(html.includes(`href="${P.invoicePagePath(page, other)}" hreflang="${other}"`), `${page} ${lang} links ${other}`);
      const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
      assert.ok(!visible.includes("undefined") && !/\{(free|perPack|usd|price|n|file)\}/.test(visible), `${page} ${lang}: an unfilled value`);
      const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      assert.equal(scripts.length, 1);
      assert.doesNotThrow(() => new Function(scripts[0]), `${page} ${lang} script`);
    }
  }
});

test("all 42 language versions are in the sitemap, and the German ones keep their German addresses", async () => {
  const E = await load("src/lib/einvoice-pages.ts"), P = await load("src/lib/einvoice-i18n/paths.ts");
  const listed = new Set(E.einvoicePagePaths());
  for (const path of P.allInvoicePagePaths()) assert.ok(listed.has(path), path);
  assert.equal(P.allInvoicePagePaths().length, 42);
  assert.deepEqual(["viewer", "creator", "check"].map((p) => P.invoicePagePath(p, "de")), ["/de/e-rechnung/viewer", "/de/e-rechnung/erstellen", "/de/e-rechnung/rechnung-pruefen"]);
  assert.equal(P.invoicePagePath("creator", "sv"), "/sv/e-invoice/creator");
});
