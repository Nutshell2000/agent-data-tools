// Where each invoice page lives in each site language. English at /e-invoice/…, German at /de/e-rechnung/… (the German
// e-invoice section already lives there, with German slugs people search for), every other language at /<lang>/e-invoice/….
// Kept free of page imports so lib/einvoice-pages.ts can list these paths in the sitemap without a cycle.
import { LANGS, type Lang } from "../i18n/locales";

export type InvoicePage = "viewer" | "creator" | "check";
export const INVOICE_PAGES: readonly InvoicePage[] = ["viewer", "creator", "check"];
const SLUG: Record<InvoicePage, string> = { viewer: "viewer", creator: "creator", check: "check-invoice" };
const SLUG_DE: Record<InvoicePage, string> = { viewer: "viewer", creator: "erstellen", check: "rechnung-pruefen" };

export function invoicePagePath(page: InvoicePage, lang: Lang): string {
  if (lang === "en") return `/e-invoice/${SLUG[page]}`;
  if (lang === "de") return `/de/e-rechnung/${SLUG_DE[page]}`;
  return `/${lang}/e-invoice/${SLUG[page]}`;
}

/** Every language version of every page, English first. */
export const allInvoicePagePaths = () => INVOICE_PAGES.flatMap((p) => LANGS.map((l) => invoicePagePath(p, l)));
/** The versions outside English and German, which lib/einvoice-pages.ts lists on top of its own. */
export const otherLanguageInvoicePagePaths = () => INVOICE_PAGES.flatMap((p) => LANGS.filter((l) => l !== "en" && l !== "de").map((l) => invoicePagePath(p, l)));

/** The page and language a path belongs to, or null. */
export function invoicePageOf(path: string): { page: InvoicePage; lang: Lang } | null {
  for (const page of INVOICE_PAGES) for (const lang of LANGS) if (invoicePagePath(page, lang) === path) return { page, lang };
  return null;
}
