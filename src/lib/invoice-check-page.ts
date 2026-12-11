// Invoice check for people (11 Dec 2026): /de/e-rechnung/rechnung-pruefen and /e-invoice/check-invoice. Fake invoices
// and invoices with a swapped IBAN are a common fraud against German businesses; before paying, a bookkeeper wants to
// know whether the supplier's VAT number is real and registered to that name, whether the IBAN is valid and whether
// the sums add up. /invoice/check does exactly that ($0.05, paid only) and had no page a person could use. Here the
// visitor uploads the invoice (PDF, Word, Excel, scan or photo) with their credit key, which the e-invoice creator
// already keeps in the same browser, and reads the verdict and each check in their language. Without a key the page
// shows the published example's result and the smallest credit pack. The file goes only to /invoice/check.
import { ENDPOINTS, SERVICE_NAME } from "../endpoints";
import { COMPANY_FOOTER } from "./legal";
import { PAGE_STYLE } from "./vat-pages";
import { TRY_FORM_CSS } from "./try-form";
import { CREDIT_PACKS } from "./credits";
import { EINVOICE_BASE, EINVOICE_BASE_DE } from "./einvoice-pages";
import { metaDescription, seoTitle } from "./seo-text";

export const INVOICE_CHECK_PAGE = `${EINVOICE_BASE}/check-invoice`;
export const INVOICE_CHECK_PAGE_DE = `${EINVOICE_BASE_DE}/rechnung-pruefen`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

type Lang = "de" | "en";

/** The tool's price and how many checks the smallest card pack buys. */
export function checkOffer() {
  const tool = ENDPOINTS.find((e) => e.path === "/invoice/check")!;
  const price = Number(tool.price.slice(1));
  const pack = CREDIT_PACKS[0];
  return { price, packUsd: pack.usdCents / 100, packUrl: pack.url, perPack: Math.floor(pack.credits / Math.round(price * 1000)), example: tool.outputExample };
}

const T: Record<Lang, Record<string, string>> = {
  de: {
    pass: "Unauffällig", review: "Genauer ansehen", fail: "Nicht bezahlen, erst klären", verdict: "Ergebnis",
    seller_vat: "USt-IdNr. des Verkäufers", buyer_vat: "USt-IdNr. des Käufers", iban: "IBAN", totals: "Summen", vat_rate: "Steuersatz", line_items: "Positionen",
    dates: "Daten", invoice_number: "Rechnungsnummer",
    s_pass: "in Ordnung", s_fail: "fehlerhaft", s_warn: "auffällig", s_missing: "fehlt", s_unavailable: "nicht prüfbar", s_skipped: "übersprungen",
    read: "Gelesene Angaben", seller: "Verkäufer", number: "Rechnungsnummer", date: "Datum", total: "Gesamtbetrag",
    busy: "Rechnung wird geprüft …", noKey: "Für die Prüfung brauchen Sie Guthaben.", buy: "{n} Prüfungen für {usd} $ kaufen",
    buyAfter: "Nach der Zahlung zeigt die Bestätigungsseite Ihren Guthaben-Schlüssel. Tragen Sie ihn oben ein; er wird in diesem Browser gespeichert.",
    failed: "Das hat nicht geklappt:", noFile: "Bitte wählen Sie eine Rechnungsdatei.", sampleNote: "Beispiel: so sieht das Ergebnis aus (eine echte Rechnung aus einem öffentlichen Testdatensatz).",
  },
  en: {
    pass: "Looks fine", review: "Look closer", fail: "Do not pay before clarifying", verdict: "Result",
    seller_vat: "Seller VAT ID", buyer_vat: "Buyer VAT ID", iban: "IBAN", totals: "Totals", vat_rate: "VAT rate", line_items: "Lines",
    dates: "Dates", invoice_number: "Invoice number",
    s_pass: "ok", s_fail: "failed", s_warn: "unusual", s_missing: "missing", s_unavailable: "could not be checked", s_skipped: "skipped",
    read: "What was read", seller: "Seller", number: "Invoice number", date: "Date", total: "Total",
    busy: "Checking the invoice …", noKey: "A check needs credit.", buy: "Buy {n} checks for ${usd}",
    buyAfter: "After paying, the confirmation page shows your credit key. Enter it above; it is kept in this browser.",
    failed: "That did not work:", noFile: "Please choose an invoice file.", sampleNote: "Example: this is what a result looks like (a real invoice from a public test set).",
  },
};

const SCRIPT = String.raw`(() => {
"use strict";
const T = JSON.parse(document.getElementById("ic-text").textContent), O = JSON.parse(document.getElementById("ic-offer").textContent);
const $ = (id) => document.getElementById(id), out = $("ic-result"), msg = $("ic-msg");
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const el = (tag, attrs, text) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); if (text !== undefined && text !== null) e.textContent = String(text); return e; };
function render(r, note) {
  out.replaceChildren();
  if (note) out.append(el("p", { class: "ic-note" }, note));
  out.append(el("p", { class: "ic-verdict ic-" + r.verdict }, T.verdict + ": " + (T[r.verdict] || r.verdict)));
  if (r.summary && document.documentElement.lang !== "de") out.append(el("p", {}, r.summary));
  const t = el("table"), head = el("tr"); head.append(el("th", {}, ""), el("th", {}, ""), el("th", {}, "")); t.append(head);
  for (const c of r.checks || []) { const row = el("tr", { class: "ic-row-" + c.status }); row.append(el("td", {}, T[c.check] || c.check), el("td", { class: "ic-s" }, T["s_" + c.status] || c.status), el("td", {}, c.detail || "")); t.append(row); }
  const wrap = el("div", { class: "wrap" }); wrap.append(t); out.append(wrap);
  const i = r.invoice || {}, dl = el("dl");
  for (const [k, v] of [["seller", i.seller_name], ["number", i.invoice_number], ["date", i.invoice_date], ["total", i.total_amount !== undefined ? i.total_amount + " " + (i.currency || "") : undefined]]) if (v) dl.append(el("dt", {}, T[k]), el("dd", {}, v));
  if (dl.children.length) out.append(el("h3", {}, T.read), dl);
  out.hidden = false;
}
function buyBox() { const b = el("div"); b.append(el("p", {}, T.noKey), el("a", { class: "btn primary", href: O.packUrl, rel: "noopener" }, T.buy.replace("{n}", O.perPack).replace("{usd}", O.packUsd)), el("p", {}, T.buyAfter)); return b; }
function show(nodes, kind) { msg.replaceChildren(...nodes); msg.className = kind || ""; msg.hidden = false; }
const key = store.get("gc-key"); if (key) $("ic-key").value = key;
$("ic-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = $("ic-file").files[0], k = $("ic-key").value.trim();
  if (!file) return show([el("p", {}, T.noFile)], "warn");
  if (!k) return show([buyBox()], "warn");
  store.set("gc-key", k);
  show([el("p", {}, T.busy)]); out.hidden = true; $("ic-submit").disabled = true;
  try {
    const body = new FormData(); body.append("file", file);
    const res = await fetch("/invoice/check", { method: "POST", body, headers: { Accept: "application/json", Authorization: "Bearer " + k } });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { msg.hidden = true; render(data); }
    else if (res.status === 402) show([buyBox()], "warn");
    else show([el("p", {}, T.failed + " " + String(data.error || data.message || res.status))], "warn");
  } catch (err) { show([el("p", {}, T.failed + " " + (err && err.message ? err.message : ""))], "warn"); }
  finally { $("ic-submit").disabled = false; }
});
$("ic-sample").addEventListener("click", () => { msg.hidden = true; render(O.example, T.sampleNote); });
})();`;

const CSS = `#ic-msg{padding:12px 14px;border-radius:8px;border:1px solid var(--line);background:var(--card);margin:12px 0}#ic-msg.warn{border-color:#bf8700}
#ic-result{border:1px solid var(--line);border-radius:10px;padding:16px;margin:16px 0}.ic-verdict{font-size:1.25rem;font-weight:700;margin:0 0 8px}
.ic-pass{color:#1a7f37}.ic-review{color:#9a6700}.ic-fail{color:#cf222e}.ic-row-fail td.ic-s{color:#cf222e;font-weight:600}.ic-row-pass td.ic-s{color:#1a7f37}
.ic-note{color:var(--muted);font-size:.9rem}#ic-result dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 14px}#ic-result dd{margin:0}
form.try input{width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);font:inherit}
@media (prefers-color-scheme:dark){.ic-pass{color:#3fb950}.ic-review{color:#d29922}.ic-fail,.ic-row-fail td.ic-s{color:#f85149}}`;

const COPY: Record<Lang, { title: [string, string]; description: string; h1: string; tag: string; checks: string[]; file: string; key: string; submit: string; sample: string;
  offer: (o: ReturnType<typeof checkOffer>) => string; faq: [string, string][]; questions: string; creator: string; api: string; other: string }> = {
  de: {
    title: ["Rechnung prüfen vor dem Bezahlen: USt-IdNr., IBAN und Summen", "Rechnung prüfen"],
    description: "Eingangsrechnung prüfen, bevor Sie zahlen: USt-IdNr. im EU-System VIES mit dem registrierten Namen, IBAN, Summen, Steuersatz und Daten. PDF, Scan oder Foto hochladen, Ergebnis in Sekunden.",
    h1: "Rechnung prüfen, bevor Sie zahlen", tag: "Gefälschte Rechnungen und ausgetauschte IBANs kosten Firmen viel Geld. Laden Sie eine Eingangsrechnung hoch und sehen Sie in Sekunden, ob die Angaben stimmen.",
    checks: ["USt-IdNr. des Verkäufers (und des Käufers) im EU-System VIES, mit dem dort registrierten Namen", "IBAN: Prüfziffer und Land", "Netto + Umsatzsteuer = Gesamtbetrag, und die Positionen ergeben die Summe", "Steuersatz passend zum Land", "Rechnungsdatum und Fälligkeit"],
    file: "Rechnung: PDF, Word, Excel, Scan oder Foto (bis 10 MB)", key: "Guthaben-Schlüssel", submit: "Rechnung prüfen", sample: "Beispielergebnis ansehen",
    offer: (o) => `Eine Prüfung kostet ${o.price.toFixed(2).replace(".", ",")} $: ${o.perPack} Prüfungen für ${o.packUsd} $, als Guthaben ohne Abo. Dasselbe Guthaben gilt für das Erstellen von E-Rechnungen. Eine Datei, die nicht gelesen werden kann, wird nicht berechnet.`,
    faq: [
      ["Was bedeutet das Ergebnis?", "„Unauffällig“: jede Prüfung, die laufen konnte, war in Ordnung. „Genauer ansehen“: etwas fehlt, ist unklar oder konnte nicht geprüft werden (etwa wenn VIES gerade nicht antwortet). „Nicht bezahlen, erst klären“: eine Prüfung ist fehlgeschlagen, zum Beispiel eine ungültige USt-IdNr. oder IBAN oder Summen, die nicht aufgehen. Das Ergebnis ist ein Hinweis, kein Beweis für Betrug."],
      ["Was wird mit meiner Rechnung gemacht?", "Die Datei wird für diese eine Prüfung gelesen (die Felder liest ein KI-Modell aus) und weder gespeichert noch protokolliert."],
      ["Woher kommen die Daten zur USt-IdNr.?", "Aus VIES, dem Abfragesystem der EU-Kommission für Umsatzsteuer-Identifikationsnummern. Es nennt, ob eine Nummer gültig ist und, je nach Land, auf welchen Namen sie registriert ist."],
      ["Ersetzt das die Prüfung durch meine Buchhaltung?", "Nein. Es findet die häufigsten Unstimmigkeiten schnell, ersetzt aber weder Ihre Freigabe noch Steuerberatung. Bei einer geänderten Bankverbindung fragen Sie immer telefonisch beim bekannten Kontakt nach."],
    ],
    questions: "Fragen und Antworten", creator: "Selbst E-Rechnungen erstellen", api: "E-Rechnungs-API", other: "English",
  },
  en: {
    title: ["Check an invoice before you pay: VAT ID, IBAN and totals", "Check an invoice"],
    description: "Check a supplier invoice before paying: the VAT ID in the EU's VIES with its registered name, the IBAN, totals, VAT rate and dates. Upload a PDF, scan or photo; the result comes in seconds.",
    h1: "Check an invoice before you pay", tag: "Fake invoices and swapped IBANs cost businesses a lot. Upload a supplier invoice and see in seconds whether its details hold up.",
    checks: ["The seller's (and buyer's) VAT ID in the EU's VIES, with the name registered there", "IBAN: check digits and country", "Net + VAT = total, and the lines add up", "VAT rate plausible for the country", "Invoice date and due date"],
    file: "Invoice: PDF, Word, Excel, scan or photo (up to 10 MB)", key: "Credit key", submit: "Check invoice", sample: "See an example result",
    offer: (o) => `A check costs $${o.price.toFixed(2)}: ${o.perPack} checks for $${o.packUsd}, as credit with no subscription. The same credit pays for creating e-invoices. A file that cannot be read is not charged.`,
    faq: [
      ["What does the result mean?", "\"Looks fine\": every check that could run passed. \"Look closer\": something is missing, unclear or could not be checked (for instance when VIES does not answer). \"Do not pay before clarifying\": a check failed, such as an invalid VAT ID or IBAN, or totals that do not add up. The result is a pointer, not proof of fraud."],
      ["What happens to my invoice?", "The file is read for this one check (an AI model reads the fields) and is neither stored nor logged."],
      ["Where does the VAT ID data come from?", "From VIES, the European Commission's VAT number lookup. It says whether a number is valid and, depending on the country, the name it is registered to."],
      ["Does this replace my bookkeeper's review?", "No. It finds the most common inconsistencies fast, but replaces neither your approval nor tax advice. When bank details change, always call the contact you already know."],
    ],
    questions: "Questions", creator: "Create e-invoices yourself", api: "E-invoice API", other: "Deutsch",
  },
};

/** /e-invoice/check-invoice (lang "en") or /de/e-rechnung/rechnung-pruefen (lang "de"). */
export function invoiceCheckPage(lang: Lang, origin: string, brand: string = SERVICE_NAME): string {
  const c = COPY[lang], offer = checkOffer();
  const path = lang === "de" ? INVOICE_CHECK_PAGE_DE : INVOICE_CHECK_PAGE, other = lang === "de" ? INVOICE_CHECK_PAGE : INVOICE_CHECK_PAGE_DE;
  const base = lang === "de" ? EINVOICE_BASE_DE : EINVOICE_BASE, creator = lang === "de" ? `${EINVOICE_BASE_DE}/erstellen` : `${EINVOICE_BASE}/creator`;
  const title = seoTitle(c.title, brand), description = metaDescription(c.description);
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebApplication", name: c.h1, url: origin + path, applicationCategory: "BusinessApplication", operatingSystem: "Any (web browser)", inLanguage: lang,
      offers: { "@type": "Offer", price: offer.packUsd.toFixed(2), priceCurrency: "USD", description: `${offer.perPack} checks` } },
    { "@type": "FAQPage", inLanguage: lang, mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ] };
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(origin + path)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin + path)}"><meta property="og:image" content="${esc(origin)}/og.png"><meta property="og:type" content="website">
<link rel="icon" href="/favicon.ico">
<link rel="alternate" hreflang="en" href="${esc(origin + INVOICE_CHECK_PAGE)}"><link rel="alternate" hreflang="de" href="${esc(origin + INVOICE_CHECK_PAGE_DE)}"><link rel="alternate" hreflang="x-default" href="${esc(origin + INVOICE_CHECK_PAGE)}">
<script type="application/ld+json">${inScript(ld)}</script>
<style>${PAGE_STYLE}${TRY_FORM_CSS}${CSS}</style></head><body><main>
<nav class="crumbs"><a href="/">${esc(brand)}</a> › <a href="${base}">${esc(c.api)}</a> · <a href="${other}" hreflang="${lang === "de" ? "en" : "de"}" lang="${lang === "de" ? "en" : "de"}">${esc(c.other)}</a></nav>
<h1>${esc(c.h1)}</h1>
<p class="tag">${esc(c.tag)}</p>
<ul>${c.checks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
<p class="gc-offer" style="background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px">${esc(c.offer(offer))}</p>
<form class="try" id="ic-form">
<div class="field"><label for="ic-file">${esc(c.file)}</label><input id="ic-file" type="file" accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp,application/pdf,image/*" required></div>
<div class="field"><label for="ic-key">${esc(c.key)}</label><input id="ic-key" autocomplete="off" spellcheck="false" maxlength="200"></div>
<button type="submit" class="btn primary" id="ic-submit">${esc(c.submit)}</button> <button type="button" class="btn" id="ic-sample">${esc(c.sample)}</button>
</form>
<div id="ic-msg" role="status" aria-live="polite" hidden></div>
<section id="ic-result" aria-live="polite" hidden></section>
<p><a href="${creator}">${esc(c.creator)}</a></p>
<h2>${esc(c.questions)}</h2>
${c.faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
<footer><a href="${base}">${esc(c.api)}</a> · <a href="${creator}">${esc(c.creator)}</a> · ${COMPANY_FOOTER}</footer>
</main>
<script type="application/json" id="ic-text">${inScript(T[lang])}</script>
<script type="application/json" id="ic-offer">${inScript(offer)}</script>
<script>${SCRIPT}</script>
</body></html>`;
}
