// Every language's InvoiceDict, and the parts of the page head and foot the three invoice pages share: the hreflang
// links naming every language version, and the list of languages a visitor can switch to.
import { LANG_INFO, LANGS, type Lang } from "../i18n/locales";
import type { InvoiceDict } from "./types";
import { invoicePagePath, type InvoicePage } from "./paths";
import { en } from "./en";
import { de } from "./de";
import { es } from "./es";
import { fr } from "./fr";
import { sv } from "./sv";
import { nl } from "./nl";
import { lt } from "./lt";
import { th } from "./th";
import { pt } from "./pt";
import { ru } from "./ru";
import { zh } from "./zh";
import { uk } from "./uk";
import { hi } from "./hi";
import { id } from "./id";

/** Every site language: TypeScript refuses a build that leaves one out. */
export const INVOICE_DICTS: Record<Lang, InvoiceDict> = { en, es, de, fr, sv, nl, lt, th, pt, ru, zh, uk, hi, id };
/** The languages the invoice pages exist in, in the site's order. */
export const invoiceLangs = (): Lang[] => LANGS.filter((l) => Object.hasOwn(INVOICE_DICTS, l));
export const dictOf = (lang: Lang): InvoiceDict => INVOICE_DICTS[lang];

/** The look of the languages line, shared by the three pages. */
export const LANGS_CSS = "nav.langs{margin:28px 0 8px;color:var(--muted);font-size:.9rem;line-height:1.9}nav.langs a{white-space:nowrap}";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** <link rel="alternate" hreflang> for every language version of `page`, English as x-default. */
export function hreflangLinks(origin: string, page: InvoicePage): string {
  const links = invoiceLangs().map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(origin + invoicePagePath(page, l))}">`);
  return links.join("") + `<link rel="alternate" hreflang="x-default" href="${esc(origin + invoicePagePath(page, "en"))}">`;
}

/** The languages line at the foot of a page: each other version by its own name. */
export function languageNav(page: InvoicePage, lang: Lang): string {
  const items = invoiceLangs().map((l) => l === lang
    ? `<strong>${esc(LANG_INFO[l].name)}</strong>`
    : `<a href="${invoicePagePath(page, l)}" hreflang="${l}" lang="${l}">${esc(LANG_INFO[l].name)}</a>`);
  return `<nav class="langs" aria-label="${esc(dictOf(lang).common.languages)}">${esc(dictOf(lang).common.languages)}: ${items.join(" · ")}</nav>`;
}

export const ogLocale = (lang: Lang) => LANG_INFO[lang].ogLocale;

/** Where the e-invoice API page and the rule pages are for a language: German has its own, the others read English. */
export const apiPath = (lang: Lang) => (lang === "de" ? "/de/e-rechnung" : "/e-invoice");
export const rulesPath = (lang: Lang) => (lang === "de" ? "/de/e-rechnung/regeln" : "/e-invoice/rules");
