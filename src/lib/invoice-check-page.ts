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
import { metaDescription, seoTitle } from "./seo-text";
import type { Lang } from "./i18n/locales";
import { LANGS_CSS, apiPath, dictOf, hreflangLinks, languageNav, ogLocale } from "./einvoice-i18n/index";
import { invoicePagePath } from "./einvoice-i18n/paths";
import { fill } from "./einvoice-i18n/types";

export const INVOICE_CHECK_PAGE = invoicePagePath("check", "en");
export const INVOICE_CHECK_PAGE_DE = invoicePagePath("check", "de");

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** The tool's price and how many checks the smallest card pack buys. */
export function checkOffer() {
  const tool = ENDPOINTS.find((e) => e.path === "/invoice/check")!;
  const price = Number(tool.price.slice(1));
  const pack = CREDIT_PACKS[0];
  return { price, packUsd: pack.usdCents / 100, packUrl: pack.url, perPack: Math.floor(pack.credits / Math.round(price * 1000)), example: tool.outputExample };
}


const SCRIPT = String.raw`(() => {
"use strict";
const T = JSON.parse(document.getElementById("ic-text").textContent), O = JSON.parse(document.getElementById("ic-offer").textContent);
const $ = (id) => document.getElementById(id), out = $("ic-result"), msg = $("ic-msg");
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const el = (tag, attrs, text) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); if (text !== undefined && text !== null) e.textContent = String(text); return e; };
function render(r, note) {
  out.replaceChildren();
  if (note) out.append(el("p", { class: "ic-note" }, note));
  out.append(el("p", { class: "ic-verdict ic-" + r.verdict, "aria-label": T.verdict }, T[r.verdict] || r.verdict));
  if (r.summary && document.documentElement.lang === "en") out.append(el("p", {}, r.summary));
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


/** The invoice check in any site language that has an InvoiceDict (lib/einvoice-i18n). */
export function invoiceCheckPage(lang: Lang, origin: string, brand: string = SERVICE_NAME): string {
  const d = dictOf(lang), c = d.check, offer = checkOffer();
  const path = invoicePagePath("check", lang), creator = invoicePagePath("creator", lang), base = apiPath(lang);
  const title = seoTitle([...c.title], brand), description = metaDescription(c.description);
  const price = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(offer.price);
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
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin + path)}"><meta property="og:image" content="${esc(origin)}/og.png"><meta property="og:type" content="website"><meta property="og:locale" content="${ogLocale(lang)}">
<link rel="icon" href="/favicon.ico">${hreflangLinks(origin, "check")}
<script type="application/ld+json">${inScript(ld)}</script>
<style>${PAGE_STYLE}${TRY_FORM_CSS}${CSS}${LANGS_CSS}</style></head><body><main>
<nav class="crumbs"><a href="/">${esc(brand)}</a> › <a href="${base}">${esc(d.common.api)}</a></nav>
<h1>${esc(c.h1)}</h1>
<p class="tag">${esc(c.tag)}</p>
<ul>${c.checks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
<p class="gc-offer" style="background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px">${esc(fill(c.offer, { price, perPack: offer.perPack, usd: offer.packUsd }))}</p>
<form class="try" id="ic-form">
<div class="field"><label for="ic-file">${esc(c.file)}</label><input id="ic-file" type="file" accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp,application/pdf,image/*" required></div>
<div class="field"><label for="ic-key">${esc(c.key)}</label><input id="ic-key" autocomplete="off" spellcheck="false" maxlength="200"></div>
<button type="submit" class="btn primary" id="ic-submit">${esc(c.submit)}</button> <button type="button" class="btn" id="ic-sample">${esc(c.sample)}</button>
</form>
<div id="ic-msg" role="status" aria-live="polite" hidden></div>
<section id="ic-result" aria-live="polite" hidden></section>
<p><a href="${creator}">${esc(c.creator)}</a></p>
<h2>${esc(d.common.questions)}</h2>
${c.faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
${languageNav("check", lang)}
<footer><a href="${base}">${esc(d.common.api)}</a> · <a href="${creator}">${esc(c.creator)}</a> · ${COMPANY_FOOTER}</footer>
</main>
<script type="application/json" id="ic-text">${inScript(c.t)}</script>
<script type="application/json" id="ic-offer">${inScript(offer)}</script>
<script>${SCRIPT}</script>
</body></html>`;
}
