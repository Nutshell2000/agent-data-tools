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
import { metaDescription, seoTitle } from "./seo-text";
import { RULES } from "./einvoice/validate";
import { ruleDe } from "./einvoice/rules-de";
import type { Lang } from "./i18n/locales";
import { LANGS_CSS, apiPath, dictOf, hreflangLinks, languageNav, ogLocale, rulesPath } from "./einvoice-i18n/index";
import { invoicePagePath } from "./einvoice-i18n/paths";
import { CREATOR_UNITS, fill } from "./einvoice-i18n/types";

export const EINVOICE_CREATOR = invoicePagePath("creator", "en");
export const EINVOICE_CREATOR_DE = invoicePagePath("creator", "de");

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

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


/** The creator in any site language that has an InvoiceDict (lib/einvoice-i18n). */
export function einvoiceCreatorPage(lang: Lang, origin: string, brand: string = SERVICE_NAME): string {
  const d = dictOf(lang), c = d.creator, t = c.t, offer = creatorOffer();
  const path = invoicePagePath("creator", lang), viewer = invoicePagePath("viewer", lang), check = invoicePagePath("check", lang), base = apiPath(lang);
  const title = seoTitle([...c.title], brand), description = metaDescription(c.description);
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebApplication", name: c.h1, url: origin + path, applicationCategory: "BusinessApplication", operatingSystem: "Any (web browser)", inLanguage: lang,
      offers: [{ "@type": "Offer", price: "0", priceCurrency: "USD", description: `${offer.free} free` }, { "@type": "Offer", price: offer.packUsd.toFixed(2), priceCurrency: "USD", description: `${offer.perPack} e-invoices` }] },
    { "@type": "FAQPage", inLanguage: lang, mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ] };
  const req = 'required maxlength="200"';
  const units = CREATOR_UNITS.map((code) => [code, c.units[code]]);
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(origin + path)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin + path)}"><meta property="og:image" content="${esc(origin)}/og.png"><meta property="og:type" content="website"><meta property="og:locale" content="${ogLocale(lang)}">
<link rel="icon" href="/favicon.ico">${hreflangLinks(origin, "creator")}
<script type="application/ld+json">${inScript(ld)}</script>
<style>${PAGE_STYLE}${TRY_FORM_CSS}${CREATOR_CSS}${LANGS_CSS}</style></head><body><main>
<nav class="crumbs"><a href="/">${esc(brand)}</a> › <a href="${base}">${esc(d.common.api)}</a></nav>
<h1>${esc(c.h1)}</h1>
<p class="tag">${esc(c.tag)}</p>
<p class="gc-offer">${esc(fill(c.offer, { free: offer.free, perPack: offer.perPack, usd: offer.packUsd }))}</p>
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
<p><a href="${viewer}">${esc(c.viewer)}</a> · <a href="${check}">${esc(c.check)}</a></p>
<h2>${esc(d.common.questions)}</h2>
${c.faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
${languageNav("creator", lang)}
<footer><a href="${base}">${esc(d.common.api)}</a> · <a href="${viewer}">${esc(d.viewer.h1)}</a> · ${COMPANY_FOOTER}</footer>
</main>
<script type="application/json" id="gc-text">${inScript(t)}</script>
<script type="application/json" id="gc-offer">${inScript(offer)}</script>
<script type="application/json" id="gc-units">${inScript(units)}</script>
<script type="application/json" id="gc-rules" data-base="${rulesPath(lang)}">${inScript(lang === "de" ? germanRules() : {})}</script>
<script>${SCRIPT}</script>
</body></html>`;
}
