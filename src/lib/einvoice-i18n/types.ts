// The words of the three invoice pages for people (viewer, creator, invoice check) in every site language
// (lib/i18n/locales.ts LANGS). One file per language holds one InvoiceDict; TypeScript makes every language carry every
// key, and tests/invoice-pages-i18n.test.cjs checks that none is empty or left in English by mistake.
// Placeholders in braces ({free}, {perPack}, {usd}, {price}, {file}, {n}) are filled in by the page or its script.

export const VIEWER_LABEL_KEYS = [
  "invoice", "creditNote", "corrected", "partial", "selfBilled", "number", "issueDate", "dueDate", "deliveryDate", "buyerReference",
  "orderReference", "seller", "buyer", "vatId", "taxNumber", "legalId", "contact", "pos", "item", "qty", "unit", "unitPrice", "net", "vatRate",
  "vatBreakdown", "category", "basis", "tax", "exemption", "lineNet", "allowances", "charges", "taxBasis", "taxTotal", "grand", "prepaid",
  "payable", "payment", "iban", "bic", "accountName", "reference", "terms", "means", "notes", "format", "print", "another", "noInvoice",
  "badXml", "tooBig", "encrypted", "unsupported", "reading", "allowancesDoc", "allowancesLine", "attachments", "payee", "taxRep", "preceding",
] as const;
export const UNIT_CODES = ["C62", "H87", "XPP", "EA", "HUR", "MIN", "DAY", "WEE", "MON", "ANN", "KGM", "GRM", "TNE", "MTR", "KMT", "MTK", "MTQ", "LTR", "KWH", "LS", "SET"] as const;
export const MEANS_CODES = ["10", "30", "31", "42", "48", "49", "54", "55", "57", "58", "59", "97", "ZZZ"] as const;
export const CREATOR_KEYS = [
  "seller", "buyer", "invoice", "lines", "name", "street", "postCode", "city", "country", "vatId", "taxNumber", "email", "phone", "contactName",
  "iban", "bic", "buyerReference", "number", "issueDate", "dueDate", "deliveryDate", "terms", "note", "item", "qty", "unit", "unitPrice", "vatRate",
  "add", "remove", "smallBusiness", "format", "formatPdf", "formatXml", "key", "create", "net", "tax", "gross", "busy", "done", "freeLeft",
  "downloadXml", "invalid", "used", "buy", "buyAfter", "failed", "defaultTerms", "exemption",
] as const;
/** The six units the creator offers, in this order. */
export const CREATOR_UNITS = ["HUR", "C62", "DAY", "MON", "LS", "KMT"] as const;
export const CHECK_KEYS = [
  "pass", "review", "fail", "verdict", "seller_vat", "buyer_vat", "iban", "totals", "vat_rate", "line_items", "dates", "invoice_number",
  "s_pass", "s_fail", "s_warn", "s_missing", "s_unavailable", "s_skipped", "read", "seller", "number", "date", "total", "busy", "noKey", "buy",
  "buyAfter", "failed", "noFile", "sampleNote",
] as const;

export type Faq = readonly (readonly [question: string, answer: string])[];

export interface InvoiceDict {
  /** Shared words: the language list's label, the FAQ heading, the API page's name. */
  common: { languages: string; questions: string; api: string; rules: string };
  viewer: {
    labels: Record<(typeof VIEWER_LABEL_KEYS)[number], string>;
    units: Record<(typeof UNIT_CODES)[number], string>;
    means: Record<(typeof MEANS_CODES)[number], string>;
    title: readonly [long: string, short: string];
    description: string; h1: string; tag: string; drop: string; choose: string; sample: string; privacy: string;
    next: string; nextCreate: string; nextValidate: string;
    faq: Faq;
  };
  creator: {
    t: Record<(typeof CREATOR_KEYS)[number], string>;
    units: Record<(typeof CREATOR_UNITS)[number], string>;
    title: readonly [long: string, short: string];
    /** {free}, {perPack}, {usd} */
    description: string; h1: string; tag: string; offer: string;
    viewer: string; check: string;
    faq: Faq;
  };
  check: {
    t: Record<(typeof CHECK_KEYS)[number], string>;
    title: readonly [long: string, short: string];
    /** offer: {price}, {perPack}, {usd} */
    description: string; h1: string; tag: string; checks: readonly string[]; file: string; key: string; submit: string; sample: string; offer: string;
    creator: string;
    faq: Faq;
  };
}

/** Fills {name} placeholders. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (all, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : all));
