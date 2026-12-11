// 11 Dec 2026: the e-invoice creator page (lib/einvoice-creator.ts), a form over /einvoice/create.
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

test("the offer on the page comes from the tool's price and the smallest card pack", async () => {
  const C = await load("src/lib/einvoice-creator.ts"), D = await load("src/endpoints.ts"), K = await load("src/lib/credits.ts");
  const offer = C.creatorOffer();
  const price = Number(D.ENDPOINTS.find((e) => e.path === "/einvoice/create").price.slice(1));
  assert.equal(offer.perPack, Math.floor(K.CREDIT_PACKS[0].credits / Math.round(price * 1000)));
  assert.equal(offer.packUrl, K.CREDIT_PACKS[0].url);
  for (const lang of ["de", "en"]) {
    const page = C.einvoiceCreatorPage(lang, "https://example.test", "Glyphcall");
    assert.ok(page.includes(String(offer.perPack)) && page.includes(`${offer.packUsd} $`.replace(/^(.*) \$$/, lang === "de" ? "$1 $" : "$$$1")), `${lang} states the offer`);
  }
});

test("both creator pages are complete, name each other and only call the create tool", async () => {
  const C = await load("src/lib/einvoice-creator.ts");
  for (const [lang, path, other] of [["de", "/de/e-rechnung/erstellen", "/e-invoice/creator"], ["en", "/e-invoice/creator", "/de/e-rechnung/erstellen"]]) {
    const page = C.einvoiceCreatorPage(lang, "https://example.test", "Glyphcall");
    assert.ok(page.includes(`<html lang="${lang}">`) && page.includes(`<link rel="canonical" href="https://example.test${path}">`), lang);
    assert.ok(page.includes(`hreflang="de" href="https://example.test/de/e-rechnung/erstellen"`) && page.includes(`href="${other}"`), lang);
    assert.ok(!page.replace(/<script[\s\S]*?<\/script>/g, "").includes("undefined"), lang);
    const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(scripts.length, 1);
    assert.doesNotThrow(() => new Function(scripts[0]), lang);
    assert.deepEqual([...scripts[0].matchAll(/fetch\("([^"?]+)/g)].map((m) => m[1]), ["/einvoice/create"], `${lang}: the only request is the create tool`);
    for (const id of ["gc-text", "gc-offer", "gc-units"]) assert.doesNotThrow(() => JSON.parse(new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`).exec(page)[1]), id);
  }
});

test("the invoice the form sends, small-business case included, is accepted by /einvoice/create", async () => {
  const R = await load("src/routes/einvoice.ts");
  const base = { number: "RE-2026-001", issueDate: "2026-12-11", dueDate: "2026-12-25", buyerReference: "04011000-12345-06",
    seller: { name: "Muster Design", street: "Hauptstrasse 1", postCode: "10115", city: "Berlin", country: "DE", taxNumber: "12/345/67890", email: "a@example.test", phone: "+49 30 1", contactName: "Erika" },
    buyer: { name: "Kunde GmbH", street: "Marktplatz 5", postCode: "20095", city: "Hamburg", country: "DE" },
    lines: [{ name: "Webdesign", quantity: 10, unit: "HUR", unitPrice: 85, vatRate: 19 }, { name: "Hosting", quantity: 1, unit: "MON", unitPrice: 120, vatRate: 7 }],
    payment: { iban: "DE02120300000000202051", terms: "Zahlbar innerhalb von 14 Tagen ohne Abzug." } };
  for (const format of ["xrechnung", "zugferd"]) assert.equal(R.createEinvoice(base, format).validation.valid, true, format);
  const small = { ...base, lines: base.lines.map((l) => ({ ...l, vatRate: 0 })), vatCategory: "E", vatRate: 0, exemptionReason: "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet." };
  const made = R.createEinvoice(small, "zugferd");
  assert.equal(made.invoice.totals.tax, 0);
  assert.ok(made.xml.includes("<ram:CategoryCode>E</ram:CategoryCode>") && made.xml.includes("§ 19 UStG"));
});

test("a German visitor reads every refused rule in German, with its fix", async () => {
  const C = await load("src/lib/einvoice-creator.ts"), V = await load("src/lib/einvoice/validate.ts");
  const de = C.germanRules();
  assert.deepEqual(V.RULES.map((r) => r.id).filter((id) => !de[id]), []);
  const page = C.einvoiceCreatorPage("de", "https://example.test");
  const block = /<script type="application\/json" id="gc-rules" data-base="\/de\/e-rechnung\/regeln">([\s\S]*?)<\/script>/.exec(page);
  assert.ok(block && JSON.parse(block[1])["BR-DE-15"][0].includes("Käuferreferenz"));
});
