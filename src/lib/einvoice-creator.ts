// E-invoice creator (11 Dec 2026): /de/e-rechnung/erstellen and /e-invoice/creator. German businesses must issue
// e-invoices from 2027 (over EUR 800,000 turnover) and all of them from 2028, and public-sector clients have required
// XRechnung for years. Freelancers and small firms search "E-Rechnung erstellen"; the tools they find charge a monthly
// subscription (about EUR 10 with three free invoices a month). This page is a plain form over /einvoice/create:
// the visitor's first free calls make real invoices, and after that the existing $1 credit pack covers a hundred,
// because the tool's price and the pack decide it (nothing here sets a price). The answer downloads as the ZUGFeRD PDF
// (readable, with the XML inside) or the XRechnung XML. The visitor's own company details stay in their browser
// (localStorage) for the next invoice; nothing is stored on our side.
//
// The HTTP free calls renew every day (lib/free-calls.ts), which would give a freelancer every invoice they write for
// free. So the page counts its own free invoices in the browser and offers the credit pack after the first ones; the
// daily free calls behind it stay as they are for everyone else.
import { ENDPOINTS, SERVICE_NAME } from "../endpoints";
import { COMPANY_FOOTER } from "./legal";
import { PAGE_STYLE } from "./vat-pages";
import { TRY_FORM_CSS } from "./try-form";
import { CREDIT_PACKS } from "./credits";
import { FREE_HTTP_CALLS_PER_CALLER } from "./free-calls";
import { EINVOICE_BASE, EINVOICE_BASE_DE } from "./einvoice-pages";
import { EINVOICE_VIEWER, EINVOICE_VIEWER_DE } from "./einvoice-viewer";
import { metaDescription, seoTitle } from "./seo-text";
import { RULES } from "./einvoice/validate";
import { ruleDe } from "./einvoice/rules-de";

export const EINVOICE_CREATOR = `${EINVOICE_BASE}/creator`;
export const EINVOICE_CREATOR_DE = `${EINVOICE_BASE_DE}/erstellen`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

type Lang = "de" | "en";

/** German wording of every rule, with its fix, so a German visitor reads a refusal in German (lib/einvoice/rules-de.ts). */
export function germanRules(): Record<string, [string, string]> {
  const out: Record<string, [string, string]> = {};
  for (const r of RULES) { const de = ruleDe(r); if (de) out[r.id] = [de[0], de[1]]; }
  return out;
}

/** What one invoice costs and how many the smallest card pack buys, from the tool's price and the pack itself. */
export function creatorOffer() {
  const price = Number(ENDPOINTS.find((e) => e.path === "/einvoice/create")!.price.slice(1));
  const pack = CREDIT_PACKS[0];
  const creditsPerCall = Math.round(price * 1000);
  return { price, packUsd: pack.usdCents / 100, packUrl: pack.url, perPack: Math.floor(pack.credits / creditsPerCall), free: FREE_HTTP_CALLS_PER_CALLER };
}

const T: Record<Lang, Record<string, string>> = {
  de: {
    seller: "Ihre Firma (Rechnungssteller)", buyer: "Kunde (Rechnungsempfänger)", invoice: "Rechnung", lines: "Positionen", name: "Firma oder Name",
    street: "Straße und Hausnummer", postCode: "PLZ", city: "Ort", country: "Land (ISO, z. B. DE)", vatId: "USt-IdNr.", taxNumber: "Steuernummer",
    email: "E-Mail", phone: "Telefon (für XRechnung Pflicht)", contactName: "Ansprechpartner (für XRechnung Pflicht)", iban: "IBAN", bic: "BIC (optional)",
    buyerReference: "Käuferreferenz / Leitweg-ID (bei Behörden Pflicht)", number: "Rechnungsnummer", issueDate: "Rechnungsdatum", dueDate: "Fällig am",
    deliveryDate: "Leistungsdatum (optional)", terms: "Zahlungsbedingungen", note: "Hinweis auf der Rechnung (optional)",
    item: "Bezeichnung", qty: "Menge", unit: "Einheit", unitPrice: "Einzelpreis netto (€)", vatRate: "USt.", add: "+ Position", remove: "Entfernen",
    smallBusiness: "Kleinunternehmer nach § 19 UStG (keine Umsatzsteuer)", format: "Format", formatPdf: "ZUGFeRD-PDF: lesbare Rechnung mit eingebetteter XML (empfohlen)",
    formatXml: "XRechnung (XML): für Behörden und Kunden, die XRechnung verlangen", key: "Guthaben-Schlüssel (nur wenn Ihre kostenlosen Rechnungen aufgebraucht sind)",
    create: "E-Rechnung erstellen", net: "Netto", tax: "USt.", gross: "Gesamt",
    busy: "E-Rechnung wird erstellt …", done: "Fertig: {file} wurde heruntergeladen. Prüfen Sie die Datei vor dem Versand.", freeLeft: "Noch {n} kostenlose E-Rechnung(en).",
    downloadXml: "Auch die XML herunterladen", invalid: "Die Rechnung ist so noch nicht gültig (nichts wurde berechnet):",
    used: "Ihre kostenlosen E-Rechnungen sind aufgebraucht.", buy: "{n} E-Rechnungen für {usd} $ kaufen", buyAfter: "Nach der Zahlung zeigt die Bestätigungsseite Ihren Guthaben-Schlüssel. Tragen Sie ihn oben ein; er wird in diesem Browser gespeichert.",
    failed: "Das hat nicht geklappt:", defaultTerms: "Zahlbar innerhalb von 14 Tagen ohne Abzug.",
    exemption: "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.",
  },
  en: {
    seller: "Your company (seller)", buyer: "Customer (buyer)", invoice: "Invoice", lines: "Lines", name: "Company or name",
    street: "Street and number", postCode: "Postcode", city: "City", country: "Country (ISO, e.g. DE)", vatId: "VAT ID", taxNumber: "Tax number",
    email: "Email", phone: "Phone (required for XRechnung)", contactName: "Contact person (required for XRechnung)", iban: "IBAN", bic: "BIC (optional)",
    buyerReference: "Buyer reference / Leitweg-ID (required by public bodies)", number: "Invoice number", issueDate: "Invoice date", dueDate: "Due date",
    deliveryDate: "Delivery date (optional)", terms: "Payment terms", note: "Note on the invoice (optional)",
    item: "Description", qty: "Qty", unit: "Unit", unitPrice: "Unit price, net (€)", vatRate: "VAT", add: "+ Line", remove: "Remove",
    smallBusiness: "Small business under § 19 UStG (no VAT charged)", format: "Format", formatPdf: "ZUGFeRD PDF: a readable invoice with the XML inside (recommended)",
    formatXml: "XRechnung (XML): for public bodies and customers who ask for XRechnung", key: "Credit key (only once your free invoices are used up)",
    create: "Create e-invoice", net: "Net", tax: "VAT", gross: "Total",
    busy: "Creating the e-invoice …", done: "Done: {file} was downloaded. Check the file before you send it.", freeLeft: "{n} free e-invoice(s) left.",
    downloadXml: "Download the XML too", invalid: "The invoice is not valid yet (nothing was charged):",
    used: "Your free e-invoices are used up.", buy: "Buy {n} e-invoices for ${usd}", buyAfter: "After paying, the confirmation page shows your credit key. Enter it above; it is kept in this browser.",
    failed: "That did not work:", defaultTerms: "Payable within 14 days without deduction.",
    exemption: "No VAT is charged under § 19 UStG (small business).",
  },
};

const UNIT_OPTIONS: Record<Lang, [string, string][]> = {
  de: [["HUR", "Std."], ["C62", "Stk."], ["DAY", "Tag"], ["MON", "Monat"], ["LS", "pauschal"], ["KMT", "km"]],
  en: [["HUR", "hour"], ["C62", "piece"], ["DAY", "day"], ["MON", "month"], ["LS", "lump sum"], ["KMT", "km"]],
};

const SCRIPT = String.raw`(() => {
"use strict";
const T = JSON.parse(document.getElementById("gc-text").textContent), O = JSON.parse(document.getElementById("gc-offer").textContent);
const UNITS = JSON.parse(document.getElementById("gc-units").textContent);
const RULES_DE = JSON.parse(document.getElementById("gc-rules").textContent), RULE_BASE = document.getElementById("gc-rules").dataset.base;
const LANG = document.documentElement.lang || "en";
const $ = (id) => document.getElementById(id), form = $("gc-form"), msg = $("gc-msg"), linesBox = $("gc-lines");
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const money = (v) => new Intl.NumberFormat(LANG, { style: "currency", currency: "EUR" }).format(v || 0);
const round2 = (v) => Math.round(v * 100) / 100;
const today = new Date(), iso = (d) => d.toISOString().slice(0, 10);
const el = (tag, attrs, text) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); if (text !== undefined) e.textContent = text; return e; };

function addLine(v) {
  v = v || {};
  const row = el("div", { class: "gc-line" });
  const name = el("input", { "aria-label": T.item, placeholder: T.item, required: "", maxlength: "200" }); name.value = v.name || "";
  const qty = el("input", { "aria-label": T.qty, type: "number", step: "any", min: "0", required: "" }); qty.value = v.quantity ?? 1;
  const unit = el("select", { "aria-label": T.unit }); for (const [code, label] of UNITS) unit.append(el("option", { value: code }, label)); unit.value = v.unit || "HUR";
  const price = el("input", { "aria-label": T.unitPrice, type: "number", step: "0.01", required: "" }); price.value = v.unitPrice ?? "";
  const rate = el("select", { "aria-label": T.vatRate, class: "gc-rate" }); for (const r of ["19", "7", "0"]) rate.append(el("option", { value: r }, r + " %")); rate.value = String(v.vatRate ?? 19);
  const del = el("button", { type: "button", class: "btn", "aria-label": T.remove }, "×");
  del.addEventListener("click", () => { if (linesBox.children.length > 1) { row.remove(); totals(); } });
  for (const i of [qty, price, rate]) i.addEventListener("input", totals);
  row.append(name, qty, unit, price, rate, del);
  linesBox.append(row);
  syncRates();
}
function lines() {
  return Array.from(linesBox.children).map((row) => { const [name, qty, unit, price, rate] = row.querySelectorAll("input,select"); return { name: name.value.trim(), quantity: Number(qty.value), unit: unit.value, unitPrice: Number(price.value), vatRate: small() ? 0 : Number(rate.value) }; });
}
const small = () => $("gc-small").checked;
function syncRates() { for (const r of linesBox.querySelectorAll(".gc-rate")) r.disabled = small(); totals(); }
function totals() {
  let net = 0, tax = 0;
  for (const l of lines()) { const n = round2((l.quantity || 0) * (l.unitPrice || 0)); net += n; tax += n * (l.vatRate || 0) / 100; }
  net = round2(net); tax = round2(tax);
  $("gc-net").textContent = money(net); $("gc-tax").textContent = money(tax); $("gc-gross").textContent = money(net + tax);
}
const SELLER = ["s-name", "s-street", "s-postCode", "s-city", "s-country", "s-vatId", "s-taxNumber", "s-email", "s-phone", "s-contactName", "s-iban", "s-bic", "gc-small"];
function remember() { const v = {}; for (const id of SELLER) v[id] = $(id).type === "checkbox" ? $(id).checked : $(id).value; store.set("gc-seller", JSON.stringify(v)); }
function recall() {
  try { const v = JSON.parse(store.get("gc-seller") || "{}"); for (const id of SELLER) if (v[id] !== undefined) { if ($(id).type === "checkbox") $(id).checked = v[id]; else $(id).value = v[id]; } } catch {}
  const key = store.get("gc-key"); if (key) $("gc-key").value = key;
}
const val = (id) => { const v = $(id).value.trim(); return v || undefined; };
function party(p) { return { name: val(p + "name"), street: val(p + "street"), postCode: val(p + "postCode"), city: val(p + "city"), country: (val(p + "country") || "DE").toUpperCase(), vatId: val(p + "vatId"), taxNumber: p === "s-" ? val(p + "taxNumber") : undefined, email: val(p + "email"), phone: p === "s-" ? val(p + "phone") : undefined, contactName: p === "s-" ? val(p + "contactName") : undefined }; }
function invoice() {
  const inv = { number: val("i-number"), issueDate: val("i-issueDate"), dueDate: val("i-dueDate"), buyerReference: val("b-buyerReference"),
    seller: party("s-"), buyer: party("b-"), lines: lines(), payment: { iban: (val("s-iban") || "").replace(/\s+/g, "") || undefined, bic: val("s-bic"), terms: val("i-terms") } };
  const delivery = val("i-deliveryDate"); if (delivery) inv.deliveryDate = delivery;
  const note = val("i-note"); if (note) inv.note = note;
  if (small()) { inv.vatCategory = "E"; inv.vatRate = 0; inv.exemptionReason = T.exemption; }
  return JSON.parse(JSON.stringify(inv));
}
function show(nodes, kind) { msg.replaceChildren(...nodes); msg.className = kind || ""; msg.hidden = false; msg.scrollIntoView({ behavior: "smooth", block: "center" }); }
function download(name, blob) { const a = el("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
function fromBase64(b64) { const s = atob(b64), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
function buyBox() {
  const box = el("div", { class: "gc-buy" });
  box.append(el("p", {}, T.used), el("a", { class: "btn primary", href: O.packUrl, rel: "noopener" }, T.buy.replace("{n}", O.perPack).replace("{usd}", O.packUsd)), el("p", {}, T.buyAfter));
  return box;
}
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const key = $("gc-key").value.trim();
  if (key) store.set("gc-key", key);
  remember();
  const pdf = form.elements.format.value === "zugferd-pdf";
  const q = new URLSearchParams({ format: form.elements.format.value, language: LANG === "de" ? "de" : "en", invoice: JSON.stringify(invoice()) });
  const freeUsed = Number(store.get("gc-free-used") || 0);
  if (!key && freeUsed >= O.free) { show([buyBox()], "warn"); return; }
  if (!key) q.set("trial", "1");
  show([el("span", {}, T.busy)]);
  $("gc-submit").disabled = true;
  try {
    const res = await fetch("/einvoice/create?" + q, { headers: Object.assign({ Accept: "application/json" }, key ? { Authorization: "Bearer " + key } : {}) });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      const file = body.filename || (pdf ? "e-rechnung.pdf" : "e-rechnung.xml");
      if (pdf && body.pdfBase64) download(file, new Blob([fromBase64(body.pdfBase64)], { type: "application/pdf" }));
      else download(file, new Blob([body.xml || ""], { type: "application/xml" }));
      const nodes = [el("p", {}, T.done.replace("{file}", file))];
      if (!key) { store.set("gc-free-used", String(freeUsed + 1)); nodes.push(el("p", {}, T.freeLeft.replace("{n}", String(Math.max(0, O.free - freeUsed - 1))))); }
      if (pdf && body.xml) { const b = el("button", { type: "button", class: "btn" }, T.downloadXml); b.addEventListener("click", () => download(file.replace(/\.pdf$/i, ".xml"), new Blob([body.xml], { type: "application/xml" }))); nodes.push(b); }
      show(nodes, "ok");
    } else if (res.status === 402 || res.status === 429) {
      show([buyBox()], "warn");
    } else {
      const text = String(body.error || body.message || res.statusText || res.status);
      const list = el("ul");
      // A refusal lists rules as "BR-DE-15: message"; each becomes the rule in the page's language with how to fix it and a link.
      const parts = text.replace(/^.*?\(nothing was charged\)\.\s*/, "").split(" | ");
      for (const part of parts) {
        const m = /^(BR-[A-Z0-9-]+):\s*(.*)$/.exec(part.trim()), li = el("li");
        if (m) {
          const de = RULES_DE[m[1]];
          li.append(el("a", { href: RULE_BASE + "/" + m[1].toLowerCase(), target: "_blank", rel: "noopener" }, m[1]), document.createTextNode(": " + (de ? de[0] + " " + de[1] : m[2])));
        } else li.textContent = part;
        list.append(li);
      }
      show([el("p", {}, res.status === 422 ? T.invalid : T.failed), list], "warn");
    }
  } catch (err) { show([el("p", {}, T.failed + " " + (err && err.message ? err.message : ""))], "warn"); }
  finally { $("gc-submit").disabled = false; }
});
$("gc-add").addEventListener("click", () => addLine());
$("gc-small").addEventListener("change", syncRates);
$("i-issueDate").value = iso(today);
const due = new Date(today); due.setDate(due.getDate() + 14); $("i-dueDate").value = iso(due);
$("i-number").value = "RE-" + today.getFullYear() + "-001";
$("i-terms").value = T.defaultTerms;
recall();
addLine();
})();`;

const CREATOR_CSS = `.gc-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}.gc-grid .wide{grid-column:1/-1}
form.try input,form.try select{width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);font:inherit}
fieldset{border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:0 0 14px}legend{font-weight:700;padding:0 6px}
.gc-line{display:grid;grid-template-columns:3fr 1fr 1.2fr 1.4fr 1fr auto;gap:6px;margin-bottom:6px}.gc-line .btn{padding:6px 10px}
.gc-sum{display:grid;grid-template-columns:max-content max-content;gap:2px 16px;justify-content:end;margin:10px 0}.gc-sum dd{margin:0;text-align:right}
.gc-check{display:flex;gap:8px;align-items:center;font-weight:400!important}.gc-check input{width:auto!important}
#gc-msg{padding:12px 14px;border-radius:8px;border:1px solid var(--line);background:var(--card);margin:12px 0}#gc-msg.ok{border-color:#1a7f37}#gc-msg.warn{border-color:#bf8700}
.gc-offer{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:0 0 16px}
@media (max-width:640px){.gc-grid{grid-template-columns:1fr}.gc-line{grid-template-columns:1fr 1fr}.gc-line input:first-child{grid-column:1/-1}}`;

const field = (id: string, label: string, attrs = "", wide = false) => `<div class="field${wide ? " wide" : ""}"><label for="${id}">${esc(label)}</label><input id="${id}" ${attrs}></div>`;

const COPY: Record<Lang, { title: [string, string]; description: string; h1: string; tag: string; offer: (o: ReturnType<typeof creatorOffer>) => string;
  faq: [string, string][]; viewer: string; api: string; other: string; questions: string }> = {
  de: {
    title: ["E-Rechnung erstellen: XRechnung und ZUGFeRD online, ohne Abo", "E-Rechnung erstellen"],
    description: "E-Rechnung online erstellen: ZUGFeRD-PDF oder XRechnung aus einem einfachen Formular, gegen die Geschäftsregeln geprüft. Die ersten kostenlos, danach 100 E-Rechnungen für 1 $. Kein Abo, keine Anmeldung.",
    h1: "E-Rechnung erstellen", tag: "Formular ausfüllen, ZUGFeRD-PDF oder XRechnung herunterladen. Ohne Abo, ohne Anmeldung, ohne Software.",
    offer: (o) => `Die ersten ${o.free} E-Rechnungen sind kostenlos. Danach kosten ${o.perPack} E-Rechnungen einmalig ${o.packUsd} $ (Guthaben, kein Abo, verfällt nicht monatlich). Fehlerhafte Rechnungen werden nie berechnet.`,
    faq: [
      ["Ist das eine gültige E-Rechnung?", "Ja: ZUGFeRD 2.x im Profil EN 16931 bzw. XRechnung 3.0, die beiden Formate, die das Wachstumschancengesetz anerkennt. Vor dem Schreiben wird die Rechnung gegen die Geschäftsregeln von EN 16931 und XRechnung geprüft; ist etwas falsch, sehen Sie die Regel und es wird nichts berechnet. Es ist nicht der offizielle KoSIT-Validator und keine Steuerberatung."],
      ["ZUGFeRD oder XRechnung?", "ZUGFeRD ist ein lesbares PDF mit der XML darin: Ihr Kunde kann es öffnen wie jede Rechnung, sein System liest die Daten. XRechnung ist reine XML und wird von Behörden (mit Leitweg-ID) und manchen Firmen verlangt."],
      ["Ab wann muss ich E-Rechnungen schreiben?", "Für Rechnungen zwischen Unternehmen in Deutschland: ab 1. Januar 2027 bei mehr als 800.000 Euro Vorjahresumsatz, ab 1. Januar 2028 für alle (Rechtsstand Dezember 2026). Empfangen können muss jedes Unternehmen schon seit 2025."],
      ["Und als Kleinunternehmer?", "Kleinunternehmer nach § 19 UStG sind vom Ausstellen ausgenommen, dürfen aber E-Rechnungen schreiben. Haken Sie die Kleinunternehmer-Option an: Die Rechnung weist dann keine Umsatzsteuer aus und nennt § 19 UStG."],
      ["Werden meine Daten gespeichert?", "Die Rechnung wird nur für die eine Anfrage verarbeitet und nicht gespeichert. Ihre eigenen Firmendaten merkt sich nur Ihr Browser, damit Sie sie beim nächsten Mal nicht neu eingeben."],
      ["Was kostet es?", "Die ersten Rechnungen sind kostenlos. Danach kaufen Sie Guthaben: 1 $ für 100 E-Rechnungen, per Karte, Apple Pay oder Google Pay. Kein Abo, keine Kündigung nötig."],
    ],
    viewer: "Eine erhaltene E-Rechnung lesen? Zum kostenlosen Viewer", api: "E-Rechnungs-API", other: "English", questions: "Fragen und Antworten",
  },
  en: {
    title: ["Create an e-invoice: XRechnung and ZUGFeRD online, no subscription", "Create an e-invoice"],
    description: "Create an e-invoice online: a ZUGFeRD PDF or XRechnung from a simple form, checked against the business rules. The first ones free, then 100 e-invoices for $1. No subscription, no sign-up.",
    h1: "Create an e-invoice", tag: "Fill in the form, download a ZUGFeRD PDF or XRechnung. No subscription, no sign-up, no software.",
    offer: (o) => `Your first ${o.free} e-invoices are free. After that, ${o.perPack} e-invoices cost $${o.packUsd} once (credit, no subscription). An invoice that fails the rules is never charged.`,
    faq: [
      ["Is this a valid e-invoice?", "Yes: ZUGFeRD 2.x in the EN 16931 profile or XRechnung 3.0. Before writing, the invoice is checked against the EN 16931 and XRechnung business rules; if something is wrong you see the rule and nothing is charged. It is not the official KoSIT validator and not tax advice."],
      ["ZUGFeRD or XRechnung?", "ZUGFeRD is a readable PDF with the XML inside: your customer opens it like any invoice and their system reads the data. XRechnung is XML only, required by German public bodies (with a Leitweg-ID) and some companies."],
      ["When must German businesses issue e-invoices?", "For invoices between businesses in Germany: from 1 January 2027 above EUR 800,000 turnover, from 1 January 2028 for everyone (law as of December 2026). Every business must be able to receive them since 2025."],
      ["Is my data stored?", "The invoice is processed for the one request and not stored. Your own company details are remembered by your browser only, so you need not type them again."],
      ["What does it cost?", "The first invoices are free. After that you buy credit: $1 for 100 e-invoices, by card, Apple Pay or Google Pay. No subscription."],
    ],
    viewer: "Need to read an e-invoice you received? Open the free viewer", api: "E-invoice API", other: "Deutsch", questions: "Questions",
  },
};

/** /e-invoice/creator (lang "en") or /de/e-rechnung/erstellen (lang "de"). */
export function einvoiceCreatorPage(lang: Lang, origin: string, brand: string = SERVICE_NAME): string {
  const c = COPY[lang], t = T[lang], offer = creatorOffer();
  const path = lang === "de" ? EINVOICE_CREATOR_DE : EINVOICE_CREATOR, other = lang === "de" ? EINVOICE_CREATOR : EINVOICE_CREATOR_DE;
  const base = lang === "de" ? EINVOICE_BASE_DE : EINVOICE_BASE, viewer = lang === "de" ? EINVOICE_VIEWER_DE : EINVOICE_VIEWER;
  const title = seoTitle(c.title, brand), description = metaDescription(c.description);
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebApplication", name: c.h1, url: origin + path, applicationCategory: "BusinessApplication", operatingSystem: "Any (web browser)", inLanguage: lang,
      offers: [{ "@type": "Offer", price: "0", priceCurrency: "USD", description: `${offer.free} free` }, { "@type": "Offer", price: offer.packUsd.toFixed(2), priceCurrency: "USD", description: `${offer.perPack} e-invoices` }] },
    { "@type": "FAQPage", inLanguage: lang, mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ] };
  const req = 'required maxlength="200"';
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(origin + path)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin + path)}"><meta property="og:image" content="${esc(origin)}/og.png"><meta property="og:type" content="website">
<link rel="icon" href="/favicon.ico">
<link rel="alternate" hreflang="en" href="${esc(origin + EINVOICE_CREATOR)}"><link rel="alternate" hreflang="de" href="${esc(origin + EINVOICE_CREATOR_DE)}"><link rel="alternate" hreflang="x-default" href="${esc(origin + EINVOICE_CREATOR)}">
<script type="application/ld+json">${inScript(ld)}</script>
<style>${PAGE_STYLE}${TRY_FORM_CSS}${CREATOR_CSS}</style></head><body><main>
<nav class="crumbs"><a href="/">${esc(brand)}</a> › <a href="${base}">${esc(c.api)}</a> · <a href="${other}" hreflang="${lang === "de" ? "en" : "de"}" lang="${lang === "de" ? "en" : "de"}">${esc(c.other)}</a></nav>
<h1>${esc(c.h1)}</h1>
<p class="tag">${esc(c.tag)}</p>
<p class="gc-offer">${esc(c.offer(offer))}</p>
<form class="try" id="gc-form">
<fieldset><legend>${esc(t.seller)}</legend><div class="gc-grid">
${field("s-name", t.name, req, true)}${field("s-street", t.street, req, true)}${field("s-postCode", t.postCode, 'required maxlength="20"')}${field("s-city", t.city, req)}
${field("s-country", t.country, 'value="DE" maxlength="2"')}${field("s-vatId", t.vatId, 'maxlength="20" placeholder="DE123456789"')}${field("s-taxNumber", t.taxNumber, 'maxlength="30"')}${field("s-contactName", t.contactName, 'maxlength="100"')}
${field("s-email", t.email, 'type="email" maxlength="200"')}${field("s-phone", t.phone, 'maxlength="40"')}${field("s-iban", t.iban, 'required maxlength="42"')}${field("s-bic", t.bic, 'maxlength="11"')}
<div class="field wide"><label class="gc-check"><input type="checkbox" id="gc-small"> ${esc(t.smallBusiness)}</label></div>
</div></fieldset>
<fieldset><legend>${esc(t.buyer)}</legend><div class="gc-grid">
${field("b-name", t.name, req, true)}${field("b-street", t.street, req, true)}${field("b-postCode", t.postCode, 'required maxlength="20"')}${field("b-city", t.city, req)}
${field("b-country", t.country, 'value="DE" maxlength="2"')}${field("b-vatId", t.vatId, 'maxlength="20"')}${field("b-email", t.email, 'type="email" maxlength="200"')}${field("b-buyerReference", t.buyerReference, 'maxlength="100"')}
</div></fieldset>
<fieldset><legend>${esc(t.invoice)}</legend><div class="gc-grid">
${field("i-number", t.number, 'required maxlength="60"')}${field("i-issueDate", t.issueDate, 'type="date" required')}${field("i-dueDate", t.dueDate, 'type="date"')}${field("i-deliveryDate", t.deliveryDate, 'type="date"')}
${field("i-terms", t.terms, 'maxlength="300"', true)}${field("i-note", t.note, 'maxlength="500"', true)}
</div></fieldset>
<fieldset><legend>${esc(t.lines)}</legend><div id="gc-lines"></div><button type="button" class="btn" id="gc-add">${esc(t.add)}</button>
<dl class="gc-sum"><dt>${esc(t.net)}</dt><dd id="gc-net"></dd><dt>${esc(t.tax)}</dt><dd id="gc-tax"></dd><dt><strong>${esc(t.gross)}</strong></dt><dd><strong id="gc-gross"></strong></dd></dl></fieldset>
<fieldset><legend>${esc(t.format)}</legend>
<label class="gc-check"><input type="radio" name="format" value="zugferd-pdf" checked> ${esc(t.formatPdf)}</label>
<label class="gc-check"><input type="radio" name="format" value="xrechnung"> ${esc(t.formatXml)}</label></fieldset>
${field("gc-key", t.key, 'autocomplete="off" spellcheck="false" maxlength="200"')}
<button type="submit" class="btn primary" id="gc-submit">${esc(t.create)}</button>
</form>
<div id="gc-msg" role="status" aria-live="polite" hidden></div>
<p><a href="${viewer}">${esc(c.viewer)}</a> · <a href="${lang === "de" ? `${EINVOICE_BASE_DE}/rechnung-pruefen` : `${EINVOICE_BASE}/check-invoice`}">${lang === "de" ? "Eingangsrechnung vor dem Bezahlen prüfen" : "Check a supplier invoice before paying"}</a></p>
<h2>${esc(c.questions)}</h2>
${c.faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
<footer><a href="${base}">${esc(c.api)}</a> · <a href="${viewer}">Viewer</a> · ${COMPANY_FOOTER}</footer>
</main>
<script type="application/json" id="gc-text">${inScript(t)}</script>
<script type="application/json" id="gc-offer">${inScript(offer)}</script>
<script type="application/json" id="gc-units">${inScript(UNIT_OPTIONS[lang])}</script>
<script type="application/json" id="gc-rules" data-base="${lang === "de" ? `${EINVOICE_BASE_DE}/regeln` : `${EINVOICE_BASE}/rules`}">${inScript(lang === "de" ? germanRules() : {})}</script>
<script>${SCRIPT}</script>
</body></html>`;
}
