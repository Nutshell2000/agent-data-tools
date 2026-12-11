// E-invoice viewer (11 Dec 2026): /e-invoice/viewer and /de/e-rechnung/viewer. Since January 2025 every German business
// must accept XRechnung and ZUGFeRD invoices, and an XRechnung is bare XML a person cannot read. "E-Rechnung Viewer" is
// what they search for. This page opens the file in the browser and shows it as an ordinary invoice that prints or
// saves as PDF. The file never leaves the visitor's computer: the script reads it locally and makes no request, so
// the page costs nothing to serve and needs no free-call budget. It leads to the paid create and validate tools.
//
// The field paths mirror lib/einvoice/parse.ts (CII and UBL), and the PDF reading mirrors lib/einvoice/pdf-xml.ts
// (the XML embedded in a ZUGFeRD / Factur-X PDF), rewritten for the browser's DOMParser. Every value is written into
// the page with textContent, never as HTML.
import { SERVICE_NAME } from "../endpoints";
import { COMPANY_FOOTER } from "./legal";
import { PAGE_STYLE } from "./vat-pages";
import { TRY_FORM_CSS } from "./try-form";
import { EINVOICE_BASE, EINVOICE_BASE_DE, EINVOICE_RULES, EINVOICE_RULES_DE, languageLinks } from "./einvoice-pages";
import { createEinvoice, EXAMPLE_INVOICE_JSON } from "../routes/einvoice";
import { metaDescription, seoTitle } from "./seo-text";

export const EINVOICE_VIEWER = `${EINVOICE_BASE}/viewer`;
export const EINVOICE_VIEWER_DE = `${EINVOICE_BASE_DE}/viewer`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** JSON safe inside a <script> element. */
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

type Lang = "de" | "en";

const LABELS: Record<Lang, Record<string, string>> = {
  de: {
    invoice: "Rechnung", creditNote: "Gutschrift", corrected: "Rechnungskorrektur", partial: "Abschlagsrechnung", selfBilled: "Gutschrift (Selbstfakturierung)",
    number: "Rechnungsnummer", issueDate: "Rechnungsdatum", dueDate: "Fällig am", deliveryDate: "Leistungsdatum", buyerReference: "Käuferreferenz / Leitweg-ID",
    orderReference: "Bestellnummer", seller: "Verkäufer", buyer: "Käufer", vatId: "USt-IdNr.", taxNumber: "Steuernummer", legalId: "Registernummer",
    contact: "Kontakt", pos: "Pos.", item: "Bezeichnung", qty: "Menge", unit: "Einheit", unitPrice: "Einzelpreis", net: "Netto", vatRate: "USt.",
    vatBreakdown: "Umsatzsteuer", category: "Kategorie", basis: "Bemessungsgrundlage", tax: "Steuer", exemption: "Befreiungsgrund",
    lineNet: "Summe Positionen (netto)", allowances: "Nachlässe", charges: "Zuschläge", taxBasis: "Summe netto", taxTotal: "Umsatzsteuer",
    grand: "Gesamtbetrag (brutto)", prepaid: "Bereits gezahlt", payable: "Zu zahlen", payment: "Zahlung", iban: "IBAN", bic: "BIC",
    accountName: "Kontoinhaber", reference: "Verwendungszweck", terms: "Zahlungsbedingungen", means: "Zahlungsart", notes: "Hinweise",
    format: "Format", print: "Drucken oder als PDF speichern", another: "Andere Datei öffnen",
    noInvoice: "In dieser Datei wurde keine E-Rechnung gefunden. Erwartet wird eine XRechnung (XML, CII oder UBL) oder ein ZUGFeRD- / Factur-X-PDF mit eingebetteter XML.",
    badXml: "Die Datei ist kein lesbares XML.", tooBig: "Die Datei ist größer als 10 MB.", encrypted: "Das PDF ist verschlüsselt oder enthält keine eingebettete Rechnungs-XML.",
    unsupported: "Diese Ansicht listet nicht einzeln auf:", reading: "Datei wird gelesen …",
    allowancesDoc: "Nachlässe und Zuschläge auf Rechnungsebene", allowancesLine: "Nachlässe und Zuschläge auf Positionen", attachments: "angehängte Dokumente",
    payee: "abweichender Zahlungsempfänger", taxRep: "Steuervertreter", preceding: "Bezug auf eine frühere Rechnung",
  },
  en: {
    invoice: "Invoice", creditNote: "Credit note", corrected: "Corrected invoice", partial: "Partial invoice", selfBilled: "Self-billed invoice",
    number: "Invoice number", issueDate: "Invoice date", dueDate: "Due date", deliveryDate: "Delivery date", buyerReference: "Buyer reference / Leitweg-ID",
    orderReference: "Order number", seller: "Seller", buyer: "Buyer", vatId: "VAT ID", taxNumber: "Tax number", legalId: "Registration number",
    contact: "Contact", pos: "#", item: "Item", qty: "Qty", unit: "Unit", unitPrice: "Unit price", net: "Net", vatRate: "VAT",
    vatBreakdown: "VAT breakdown", category: "Category", basis: "Taxable amount", tax: "Tax", exemption: "Exemption reason",
    lineNet: "Sum of lines (net)", allowances: "Allowances", charges: "Charges", taxBasis: "Total net", taxTotal: "VAT",
    grand: "Total (gross)", prepaid: "Already paid", payable: "Amount due", payment: "Payment", iban: "IBAN", bic: "BIC",
    accountName: "Account holder", reference: "Payment reference", terms: "Payment terms", means: "Payment method", notes: "Notes",
    format: "Format", print: "Print or save as PDF", another: "Open another file",
    noInvoice: "No e-invoice was found in this file. Expected an XRechnung (XML, CII or UBL) or a ZUGFeRD / Factur-X PDF with the XML embedded.",
    badXml: "The file is not readable XML.", tooBig: "The file is larger than 10 MB.", encrypted: "The PDF is encrypted or carries no embedded invoice XML.",
    unsupported: "This view does not itemise:", reading: "Reading the file …",
    allowancesDoc: "document-level allowances and charges", allowancesLine: "line allowances and charges", attachments: "attached documents",
    payee: "a separate payee", taxRep: "a tax representative", preceding: "a reference to an earlier invoice",
  },
};

const UNITS: Record<Lang, Record<string, string>> = {
  de: { C62: "Stk.", H87: "Stk.", XPP: "Stk.", EA: "Stk.", HUR: "Std.", MIN: "Min.", DAY: "Tag", WEE: "Woche", MON: "Monat", ANN: "Jahr", KGM: "kg", GRM: "g", TNE: "t", MTR: "m", KMT: "km", MTK: "m²", MTQ: "m³", LTR: "l", KWH: "kWh", LS: "pauschal", SET: "Satz" },
  en: { C62: "pc", H87: "pc", XPP: "pc", EA: "each", HUR: "h", MIN: "min", DAY: "day", WEE: "week", MON: "month", ANN: "year", KGM: "kg", GRM: "g", TNE: "t", MTR: "m", KMT: "km", MTK: "m²", MTQ: "m³", LTR: "l", KWH: "kWh", LS: "lump sum", SET: "set" },
};

const MEANS: Record<Lang, Record<string, string>> = {
  de: { "10": "Bar", "30": "Überweisung", "31": "Überweisung", "42": "Zahlung auf Bankkonto", "48": "Kartenzahlung", "49": "Lastschrift", "54": "Kreditkarte", "55": "Debitkarte", "57": "Dauerauftrag", "58": "SEPA-Überweisung", "59": "SEPA-Lastschrift", "97": "Verrechnung", ZZZ: "Sonstige" },
  en: { "10": "Cash", "30": "Credit transfer", "31": "Debit transfer", "42": "Payment to bank account", "48": "Card payment", "49": "Direct debit", "54": "Credit card", "55": "Debit card", "57": "Standing order", "58": "SEPA credit transfer", "59": "SEPA direct debit", "97": "Clearing between partners", ZZZ: "Other" },
};

// The browser script. Plain ES2020, no dependencies, no network: it reads the chosen file and writes the invoice.
const SCRIPT = String.raw`(() => {
"use strict";
const L = JSON.parse(document.getElementById("gv-labels").textContent);
const LANG = document.documentElement.lang || "en";
const $ = (id) => document.getElementById(id);
const out = $("gv-invoice"), msg = $("gv-msg"), bar = $("gv-bar");
const MAX = 10 * 1024 * 1024;

// XML access by local name, as lib/einvoice/parse.ts does.
const kid = (n, name) => n ? Array.from(n.children).find((c) => c.localName === name) : undefined;
const kids = (n, name) => n ? Array.from(n.children).filter((c) => c.localName === name) : [];
const at = (n, ...p) => { for (const x of p) n = kid(n, x); return n; };
const txt = (n, ...p) => { const v = at(n, ...p); const t = v && v.textContent.trim(); return t || undefined; };
const num = (n, ...p) => { const t = txt(n, ...p); if (t === undefined) return undefined; const v = Number(t); return Number.isFinite(v) ? v : undefined; };
const iso = (s) => s && /^\d{8}$/.test(s) ? s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6) : s;
const d102 = (n, ...p) => iso(txt(at(n, ...p), "DateTimeString"));

function ciiParty(p) {
  const reg = kids(p, "SpecifiedTaxRegistration").map((r) => kid(r, "ID")).filter(Boolean);
  const c = kid(p, "DefinedTradeContact");
  return { name: txt(p, "Name"), vatId: (reg.find((r) => r.getAttribute("schemeID") === "VA") || {}).textContent, taxNumber: (reg.find((r) => r.getAttribute("schemeID") === "FC") || {}).textContent,
    legalId: txt(p, "SpecifiedLegalOrganization", "ID"), street: txt(p, "PostalTradeAddress", "LineOne"), street2: txt(p, "PostalTradeAddress", "LineTwo"),
    postCode: txt(p, "PostalTradeAddress", "PostcodeCode"), city: txt(p, "PostalTradeAddress", "CityName"), country: txt(p, "PostalTradeAddress", "CountryID"),
    contact: txt(c, "PersonName") || txt(c, "DepartmentName"), phone: txt(c, "TelephoneUniversalCommunication", "CompleteNumber"), email: txt(c, "EmailURIUniversalCommunication", "URIID") };
}
function fromCii(root) {
  const doc = kid(root, "ExchangedDocument"), tx = kid(root, "SupplyChainTradeTransaction");
  const ag = kid(tx, "ApplicableHeaderTradeAgreement"), dl = kid(tx, "ApplicableHeaderTradeDelivery"), st = kid(tx, "ApplicableHeaderTradeSettlement");
  const sum = kid(st, "SpecifiedTradeSettlementHeaderMonetarySummation"), means = kid(st, "SpecifiedTradeSettlementPaymentMeans"), terms = kid(st, "SpecifiedTradePaymentTerms");
  const un = [];
  if (kids(st, "SpecifiedTradeAllowanceCharge").length) un.push("allowancesDoc");
  if (kid(ag, "SellerTaxRepresentativeTradeParty")) un.push("taxRep");
  if (kid(st, "PayeeTradeParty")) un.push("payee");
  if (kids(ag, "AdditionalReferencedDocument").length) un.push("attachments");
  if (kid(st, "InvoiceReferencedDocument")) un.push("preceding");
  const lines = kids(tx, "IncludedSupplyChainTradeLineItem").map((l) => {
    const ls = kid(l, "SpecifiedLineTradeSettlement"), q = at(l, "SpecifiedLineTradeDelivery", "BilledQuantity");
    if (kids(ls, "SpecifiedTradeAllowanceCharge").length && !un.includes("allowancesLine")) un.push("allowancesLine");
    return { id: txt(l, "AssociatedDocumentLineDocument", "LineID"), name: txt(l, "SpecifiedTradeProduct", "Name"), description: txt(l, "SpecifiedTradeProduct", "Description"),
      quantity: q ? Number(q.textContent.trim()) : undefined, unit: q ? q.getAttribute("unitCode") : undefined,
      unitPrice: num(l, "SpecifiedLineTradeAgreement", "NetPriceProductTradePrice", "ChargeAmount"), net: num(ls, "SpecifiedTradeSettlementLineMonetarySummation", "LineTotalAmount"),
      vatRate: num(ls, "ApplicableTradeTax", "RateApplicablePercent") };
  });
  const vat = kids(st, "ApplicableTradeTax").map((v) => ({ category: txt(v, "CategoryCode"), rate: num(v, "RateApplicablePercent"), basis: num(v, "BasisAmount"), tax: num(v, "CalculatedAmount"), exemption: txt(v, "ExemptionReason") || txt(v, "ExemptionReasonCode") }));
  return { spec: txt(kid(root, "ExchangedDocumentContext"), "GuidelineSpecifiedDocumentContextParameter", "ID"), syntax: "CII",
    number: txt(doc, "ID"), issueDate: d102(doc, "IssueDateTime"), type: txt(doc, "TypeCode"), currency: txt(st, "InvoiceCurrencyCode"),
    dueDate: d102(terms, "DueDateDateTime"), deliveryDate: d102(dl, "ActualDeliverySupplyChainEvent", "OccurrenceDateTime"),
    buyerReference: txt(ag, "BuyerReference"), orderReference: txt(ag, "BuyerOrderReferencedDocument", "IssuerAssignedID"),
    notes: kids(doc, "IncludedNote").map((n) => txt(n, "Content")).filter(Boolean),
    seller: ciiParty(kid(ag, "SellerTradeParty")), buyer: ciiParty(kid(ag, "BuyerTradeParty")), lines, vat,
    totals: { lineNet: num(sum, "LineTotalAmount"), allowances: num(sum, "AllowanceTotalAmount"), charges: num(sum, "ChargeTotalAmount"), taxBasis: num(sum, "TaxBasisTotalAmount"),
      taxTotal: kids(sum, "TaxTotalAmount")[0] ? Number(kids(sum, "TaxTotalAmount")[0].textContent.trim()) : undefined, grand: num(sum, "GrandTotalAmount"), prepaid: num(sum, "TotalPrepaidAmount"), payable: num(sum, "DuePayableAmount") },
    payment: { means: txt(means, "TypeCode"), iban: txt(means, "PayeePartyCreditorFinancialAccount", "IBANID") || txt(means, "PayeePartyCreditorFinancialAccount", "ProprietaryID"),
      bic: txt(means, "PayeeSpecifiedCreditorFinancialInstitution", "BICID"), accountName: txt(means, "PayeePartyCreditorFinancialAccount", "AccountName"),
      reference: txt(st, "PaymentReference"), terms: txt(terms, "Description") }, unsupported: un };
}
function ublParty(w) {
  const p = kid(w, "Party"), schemes = kids(p, "PartyTaxScheme"), c = kid(p, "Contact");
  const isVat = (s) => (txt(s, "TaxScheme", "ID") || "VAT").toUpperCase() === "VAT";
  return { name: txt(p, "PartyLegalEntity", "RegistrationName") || txt(p, "PartyName", "Name"), vatId: txt(schemes.find(isVat), "CompanyID"), taxNumber: txt(schemes.find((s) => !isVat(s)), "CompanyID"),
    legalId: txt(p, "PartyLegalEntity", "CompanyID"), street: txt(p, "PostalAddress", "StreetName"), street2: txt(p, "PostalAddress", "AdditionalStreetName"),
    postCode: txt(p, "PostalAddress", "PostalZone"), city: txt(p, "PostalAddress", "CityName"), country: txt(p, "PostalAddress", "Country", "IdentificationCode"),
    contact: txt(c, "Name"), phone: txt(c, "Telephone"), email: txt(c, "ElectronicMail") };
}
function fromUbl(root) {
  const credit = root.localName === "CreditNote", total = kid(root, "LegalMonetaryTotal"), means = kid(root, "PaymentMeans"), taxTotal = kids(root, "TaxTotal")[0];
  const un = [];
  if (kids(root, "AllowanceCharge").length) un.push("allowancesDoc");
  if (kid(root, "TaxRepresentativeParty")) un.push("taxRep");
  if (kid(root, "PayeeParty")) un.push("payee");
  if (kids(root, "AdditionalDocumentReference").length) un.push("attachments");
  if (kid(root, "BillingReference")) un.push("preceding");
  const lines = kids(root, credit ? "CreditNoteLine" : "InvoiceLine").map((l) => {
    if (kids(l, "AllowanceCharge").length && !un.includes("allowancesLine")) un.push("allowancesLine");
    const q = kid(l, credit ? "CreditedQuantity" : "InvoicedQuantity"), item = kid(l, "Item");
    return { id: txt(l, "ID"), name: txt(item, "Name"), description: txt(item, "Description"), quantity: q ? Number(q.textContent.trim()) : undefined, unit: q ? q.getAttribute("unitCode") : undefined,
      unitPrice: num(l, "Price", "PriceAmount"), net: num(l, "LineExtensionAmount"), vatRate: num(item, "ClassifiedTaxCategory", "Percent") };
  });
  const vat = kids(taxTotal, "TaxSubtotal").map((v) => ({ category: txt(v, "TaxCategory", "ID"), rate: num(v, "TaxCategory", "Percent"), basis: num(v, "TaxableAmount"), tax: num(v, "TaxAmount"), exemption: txt(v, "TaxCategory", "TaxExemptionReason") || txt(v, "TaxCategory", "TaxExemptionReasonCode") }));
  return { spec: txt(root, "CustomizationID"), syntax: "UBL", number: txt(root, "ID"), issueDate: txt(root, "IssueDate"), type: txt(root, credit ? "CreditNoteTypeCode" : "InvoiceTypeCode") || (credit ? "381" : "380"),
    currency: txt(root, "DocumentCurrencyCode"), dueDate: txt(root, "DueDate") || txt(means, "PaymentDueDate"), deliveryDate: txt(root, "Delivery", "ActualDeliveryDate"),
    buyerReference: txt(root, "BuyerReference"), orderReference: txt(root, "OrderReference", "ID"), notes: kids(root, "Note").map((n) => n.textContent.trim()).filter(Boolean),
    seller: ublParty(kid(root, "AccountingSupplierParty")), buyer: ublParty(kid(root, "AccountingCustomerParty")), lines, vat,
    totals: { lineNet: num(total, "LineExtensionAmount"), allowances: num(total, "AllowanceTotalAmount"), charges: num(total, "ChargeTotalAmount"), taxBasis: num(total, "TaxExclusiveAmount"),
      taxTotal: num(taxTotal, "TaxAmount"), grand: num(total, "TaxInclusiveAmount"), prepaid: num(total, "PrepaidAmount"), payable: num(total, "PayableAmount") },
    payment: { means: txt(means, "PaymentMeansCode"), iban: txt(means, "PayeeFinancialAccount", "ID"), bic: txt(means, "PayeeFinancialAccount", "FinancialInstitutionBranch", "ID"),
      accountName: txt(means, "PayeeFinancialAccount", "Name"), reference: txt(means, "PaymentID"), terms: txt(root, "PaymentTerms", "Note") }, unsupported: un };
}
function readXml(text) {
  if (/<!DOCTYPE/i.test(text.slice(0, 2048))) throw new Error(L.badXml);
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.getElementsByTagName("parsererror").length) throw new Error(L.badXml);
  const root = xml.documentElement;
  if (root.localName === "CrossIndustryInvoice") return fromCii(root);
  if (root.localName === "Invoice" || root.localName === "CreditNote") return fromUbl(root);
  throw new Error(L.noInvoice);
}

// The XML inside a ZUGFeRD / Factur-X PDF, as lib/einvoice/pdf-xml.ts reads it.
const latin1 = (b, from, to) => { let s = ""; for (let i = from; i < to; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, Math.min(to, i + 8192))); return s; };
function find(b, needle, from) {
  const f = needle.charCodeAt(0);
  outer: for (let i = b.indexOf(f, from); i !== -1 && i <= b.length - needle.length; i = b.indexOf(f, i + 1)) {
    for (let j = 1; j < needle.length; j++) if (b[i + j] !== needle.charCodeAt(j)) continue outer;
    return i;
  }
  return -1;
}
async function inflate(data) {
  try {
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
    const parts = []; let size = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 5 * 1024 * 1024) { reader.cancel(); return null; } parts.push(value); }
    const all = new Uint8Array(size); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    return all;
  } catch { return null; }
}
const looksLikeInvoice = (x) => /<(\w+:)?(CrossIndustryInvoice|Invoice|CreditNote)[\s>]/.test(x);
async function xmlFromPdf(b) {
  let found = null, pos = 0, opened = 0;
  for (let guard = 0; guard < 5000; guard++) {
    const s = find(b, "stream", pos);
    if (s === -1) break;
    pos = s + 6;
    if (s >= 3 && b[s - 1] === 0x64 && b[s - 2] === 0x6e && b[s - 3] === 0x65) continue;
    const dict = latin1(b, Math.max(0, s - 600), s), open = dict.lastIndexOf(" obj"), head = open === -1 ? dict : dict.slice(open);
    if (!/\/Type\s*\/EmbeddedFile|\/Subtype\s*\/(text|application)(#2F|\/)xml/i.test(head)) continue;
    let start = s + 6;
    if (b[start] === 0x0d) start++;
    if (b[start] === 0x0a) start++;
    const len = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(head);
    let end = len ? start + Number(len[1]) : -1;
    const endAt = end === -1 ? -1 : find(b, "endstream", end);
    if (end === -1 || end > b.length || endAt === -1 || endAt - end > 4) {
      end = find(b, "endstream", start);
      if (end === -1) continue;
      while (end > start && (b[end - 1] === 0x0a || b[end - 1] === 0x0d)) end--;
    }
    const raw = b.subarray(start, end), packed = /\/FlateDecode/.test(head);
    if (packed && ++opened > 40) break;
    const data = packed ? await inflate(raw) : raw;
    if (!data) continue;
    const xml = new TextDecoder().decode(data);
    if (looksLikeInvoice(xml)) found = xml;
  }
  return found;
}

// Writing the invoice: elements and textContent only.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; };
const money = (v, cur) => { if (v === undefined || v === null) return ""; try { return new Intl.NumberFormat(LANG, { style: "currency", currency: cur || "EUR" }).format(v); } catch { return v.toFixed(2) + " " + (cur || ""); } };
const date = (s) => { if (!s) return ""; const d = new Date(s + "T12:00:00Z"); return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString(LANG, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }); };
const qty = (v) => v === undefined || Number.isNaN(v) ? "" : new Intl.NumberFormat(LANG, { maximumFractionDigits: 4 }).format(v);
const pct = (v) => v === undefined ? "" : new Intl.NumberFormat(LANG, { maximumFractionDigits: 2 }).format(v) + " %";
const TYPES = { "380": "invoice", "381": "creditNote", "384": "corrected", "326": "partial", "389": "selfBilled" };
const UNITS = JSON.parse(document.getElementById("gv-units").textContent), MEANS = JSON.parse(document.getElementById("gv-means").textContent);

function party(title, p) {
  const box = el("div", "gv-party");
  box.append(el("h3", "", title), el("p", "gv-name", p.name || "—"));
  for (const line of [p.street, p.street2, [p.postCode, p.city].filter(Boolean).join(" "), p.country]) if (line) box.append(el("p", "", line));
  const dl = el("dl");
  for (const [k, v] of [["vatId", p.vatId], ["taxNumber", p.taxNumber], ["legalId", p.legalId], ["contact", [p.contact, p.phone, p.email].filter(Boolean).join(" · ")]]) if (v) dl.append(el("dt", "", L[k]), el("dd", "", v));
  if (dl.children.length) box.append(dl);
  return box;
}
function table(head, rows, numericFrom) {
  const wrap = el("div", "wrap"), t = el("table", "gv-table"), tr = el("tr");
  head.forEach((h, i) => tr.append(el("th", i >= numericFrom ? "n" : "", h)));
  t.append(tr);
  for (const r of rows) { const row = el("tr"); r.forEach((c, i) => row.append(el("td", i >= numericFrom ? "n" : "", c))); t.append(row); }
  wrap.append(t);
  return wrap;
}
function render(inv) {
  out.replaceChildren();
  const cur = inv.currency;
  const h = el("div", "gv-head");
  h.append(el("h2", "", (L[TYPES[inv.type]] || L.invoice) + (inv.number ? " " + inv.number : "")));
  const meta = el("dl", "gv-meta");
  for (const [k, v] of [["issueDate", date(inv.issueDate)], ["dueDate", date(inv.dueDate)], ["deliveryDate", date(inv.deliveryDate)], ["buyerReference", inv.buyerReference], ["orderReference", inv.orderReference]]) if (v) meta.append(el("dt", "", L[k]), el("dd", "", v));
  h.append(meta);
  const parties = el("div", "gv-parties");
  parties.append(party(L.seller, inv.seller), party(L.buyer, inv.buyer));
  out.append(h, parties);
  out.append(table([L.pos, L.item, L.qty, L.unit, L.unitPrice, L.vatRate, L.net], inv.lines.map((l, i) => [l.id || String(i + 1), [l.name, l.description].filter(Boolean).join(" — "), qty(l.quantity), UNITS[l.unit] || l.unit || "", money(l.unitPrice, cur), pct(l.vatRate), money(l.net, cur)]), 2));
  if (inv.vat.length) { out.append(el("h3", "", L.vatBreakdown)); out.append(table([L.category, L.vatRate, L.basis, L.tax, L.exemption], inv.vat.map((v) => [v.category || "", pct(v.rate), money(v.basis, cur), money(v.tax, cur), v.exemption || ""]), 1)); }
  const t = inv.totals, sums = el("dl", "gv-totals");
  const optional = ["allowances", "charges", "prepaid"];
  for (const k of ["lineNet", "allowances", "charges", "taxBasis", "taxTotal", "grand", "prepaid", "payable"]) if (t[k] !== undefined && !(optional.includes(k) && !t[k])) sums.append(el("dt", k === "payable" ? "gv-strong" : "", L[k]), el("dd", k === "payable" ? "gv-strong" : "", money(t[k], cur)));
  out.append(sums);
  const p = inv.payment, pay = el("dl");
  for (const [k, v] of [["means", MEANS[p.means] || p.means], ["iban", p.iban && p.iban.replace(/(.{4})(?=.)/g, "$1 ")], ["bic", p.bic], ["accountName", p.accountName], ["reference", p.reference], ["terms", p.terms]]) if (v) pay.append(el("dt", "", L[k]), el("dd", "", v));
  if (pay.children.length) { out.append(el("h3", "", L.payment), pay); }
  if (inv.notes.length) { out.append(el("h3", "", L.notes)); for (const n of inv.notes) out.append(el("p", "gv-note", n)); }
  if (inv.unsupported.length) out.append(el("p", "gv-warn", L.unsupported + " " + inv.unsupported.map((k) => L[k]).join(", ") + "."));
  out.append(el("p", "gv-spec", L.format + ": " + inv.syntax + (inv.spec ? " · " + inv.spec : "")));
  out.hidden = false; bar.hidden = false;
  out.scrollIntoView({ behavior: "smooth", block: "start" });
}
function fail(text) { out.hidden = true; bar.hidden = true; msg.textContent = text; msg.hidden = false; }
async function open(file) {
  msg.hidden = true;
  if (!file) return;
  if (file.size > MAX) return fail(L.tooBig);
  msg.textContent = L.reading; msg.hidden = false;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    const text = isPdf ? await xmlFromPdf(bytes) : new TextDecoder().decode(bytes);
    if (!text) return fail(L.encrypted);
    render(readXml(text));
    msg.hidden = true;
  } catch (e) { fail(e && e.message ? e.message : L.noInvoice); }
}
$("gv-file").addEventListener("change", (e) => open(e.target.files[0]));
const drop = $("gv-drop");
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); open(e.dataTransfer.files[0]); });
$("gv-sample").addEventListener("click", () => { msg.hidden = true; try { render(readXml(JSON.parse(document.getElementById("gv-example").textContent))); } catch (e) { fail(e.message); } });
$("gv-print").addEventListener("click", () => window.print());
$("gv-again").addEventListener("click", () => { $("gv-file").value = ""; out.hidden = true; bar.hidden = true; $("gv-file").click(); });
})();`;

const VIEWER_CSS = `.gv-drop{border:2px dashed var(--line);border-radius:10px;padding:22px 16px;text-align:center;margin:8px 0 12px}.gv-drop.over{border-color:var(--accent)}
.gv-drop input{max-width:100%}.gv-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:center;margin-top:10px}
#gv-msg{padding:10px 12px;border-radius:8px;background:var(--card);border:1px solid var(--line)}
#gv-invoice{border:1px solid var(--line);border-radius:10px;padding:20px 16px;margin:16px 0}
.gv-head h2{margin:0 0 8px}.gv-meta,.gv-totals,#gv-invoice dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 14px;margin:8px 0}
#gv-invoice dt{color:var(--muted)}#gv-invoice dd{margin:0}.gv-parties{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:16px 0}
.gv-party h3{margin:0 0 4px;font-size:.9rem;color:var(--muted)}.gv-party p{margin:0}.gv-name{font-weight:600}
.gv-table td.n,.gv-table th.n{text-align:right;white-space:nowrap}.gv-totals{margin-left:auto;max-width:420px}.gv-totals dd{text-align:right}
.gv-strong{font-weight:700}.gv-warn{color:var(--muted);font-size:.9rem}.gv-spec{color:var(--muted);font-size:.8rem;word-break:break-all}
#gv-bar{display:flex;gap:10px;flex-wrap:wrap}
@media (max-width:560px){.gv-parties{grid-template-columns:1fr}}
@media print{nav,header,footer,.gv-drop,#gv-bar,#gv-msg,.gv-hide-print,h1,.tag{display:none!important}main{padding:0}#gv-invoice{border:0;padding:0;margin:0}body{background:#fff;color:#000}}`;

const COPY: Record<Lang, { title: [string, string]; description: string; h1: string; tag: string; drop: string; choose: string; sample: string; privacy: string;
  faq: [string, string][]; next: string; nextCreate: string; nextValidate: string; api: string; rules: string; other: string }> = {
  de: {
    title: ["E-Rechnung Viewer: XRechnung und ZUGFeRD kostenlos lesen und drucken", "E-Rechnung Viewer"],
    description: "XRechnung (XML) und ZUGFeRD-/Factur-X-PDF im Browser öffnen und als lesbare Rechnung anzeigen, drucken oder als PDF speichern. Kostenlos, ohne Anmeldung, die Datei verlässt Ihren Rechner nicht.",
    h1: "E-Rechnung Viewer", tag: "XRechnung oder ZUGFeRD öffnen und als normale Rechnung lesen, drucken oder als PDF speichern. Kostenlos und ohne Anmeldung.",
    drop: "XRechnung (.xml) oder ZUGFeRD-/Factur-X-PDF hierher ziehen", choose: "Datei auswählen", sample: "Beispielrechnung ansehen",
    privacy: "Die Datei wird nur in Ihrem Browser gelesen. Sie wird nicht hochgeladen, nicht gespeichert und nirgendwohin gesendet.",
    faq: [
      ["Wie öffne ich eine XRechnung?", "Ziehen Sie die XML-Datei auf diese Seite oder wählen Sie sie aus. Die Rechnung erscheint mit Verkäufer, Käufer, Positionen, Umsatzsteuer, Summen und Bankverbindung, so wie eine Papierrechnung."],
      ["Kann ich die E-Rechnung als PDF speichern?", "Ja. „Drucken oder als PDF speichern“ öffnet den Druckdialog Ihres Browsers; dort wählen Sie „Als PDF speichern“. Für die Buchhaltung bleibt die XML-Datei das Original."],
      ["Werden meine Rechnungen hochgeladen?", "Nein. Das Lesen geschieht vollständig in Ihrem Browser. Die Seite sendet die Datei an keinen Server."],
      ["Welche Formate werden angezeigt?", "XRechnung 3.0 in beiden Syntaxen (CII und UBL), ZUGFeRD 2.x und Factur-X (die XML im PDF wird gelesen) sowie Peppol BIS Billing 3.0 und andere Rechnungen nach EN 16931."],
      ["Muss ich E-Rechnungen empfangen können?", "Ja: Seit dem 1. Januar 2025 müssen alle Unternehmen in Deutschland E-Rechnungen von anderen Unternehmen annehmen. Ausstellen müssen Unternehmen mit mehr als 800.000 Euro Vorjahresumsatz ab 2027, alle ab 2028 (Rechtsstand Dezember 2026)."],
      ["Prüft der Viewer, ob die Rechnung korrekt ist?", "Nein, er zeigt sie nur an. Die Prüfung gegen die Geschäftsregeln von EN 16931 und XRechnung (BR-DE-15, BR-CO-15 …) finden Sie auf der Seite der E-Rechnungs-API."],
    ],
    next: "Selbst E-Rechnungen ausstellen?", nextCreate: "XRechnung und ZUGFeRD aus Ihren Rechnungsdaten erstellen", nextValidate: "E-Rechnung gegen die Geschäftsregeln prüfen",
    api: "E-Rechnungs-API", rules: "Alle Prüfregeln", other: "English",
  },
  en: {
    title: ["E-invoice viewer: read and print XRechnung and ZUGFeRD free", "E-invoice viewer"],
    description: "Open an XRechnung (XML) or a ZUGFeRD / Factur-X PDF in your browser and see it as a readable invoice you can print or save as PDF. Free, no sign-up, and the file never leaves your computer.",
    h1: "E-invoice viewer", tag: "Open an XRechnung or ZUGFeRD file and read it as an ordinary invoice, then print it or save it as PDF. Free, no sign-up.",
    drop: "Drop an XRechnung (.xml) or a ZUGFeRD / Factur-X PDF here", choose: "Choose a file", sample: "See an example invoice",
    privacy: "The file is read in your browser only. It is not uploaded, not stored and not sent anywhere.",
    faq: [
      ["How do I open an XRechnung?", "Drop the XML file on this page or choose it. The invoice appears with seller, buyer, lines, VAT, totals and bank details, like a paper invoice."],
      ["Can I save the e-invoice as a PDF?", "Yes. \"Print or save as PDF\" opens your browser's print dialog, where you choose \"Save as PDF\". For bookkeeping, the XML file stays the original."],
      ["Are my invoices uploaded?", "No. Reading happens entirely in your browser; the page sends the file to no server."],
      ["Which formats does it show?", "XRechnung 3.0 in both syntaxes (CII and UBL), ZUGFeRD 2.x and Factur-X (the XML inside the PDF is read), Peppol BIS Billing 3.0 and other EN 16931 invoices."],
      ["Does the viewer check that the invoice is correct?", "No, it only shows it. Checking against the EN 16931 and XRechnung business rules (BR-DE-15, BR-CO-15 …) is on the e-invoice API page."],
    ],
    next: "Need to send e-invoices yourself?", nextCreate: "Create XRechnung and ZUGFeRD from your invoice data", nextValidate: "Check an e-invoice against the business rules",
    api: "E-invoice API", rules: "All validation rules", other: "Deutsch",
  },
};

let exampleXml: string | undefined;
/** A real XRechnung written by our own create tool, for the "see an example" button. */
const example = () => (exampleXml ??= createEinvoice(JSON.parse(EXAMPLE_INVOICE_JSON), "xrechnung").xml);

/** /e-invoice/viewer (lang "en") or /de/e-rechnung/viewer (lang "de"). */
export function einvoiceViewerPage(lang: Lang, origin: string, brand: string = SERVICE_NAME): string {
  const c = COPY[lang];
  const path = lang === "de" ? EINVOICE_VIEWER_DE : EINVOICE_VIEWER;
  const base = lang === "de" ? EINVOICE_BASE_DE : EINVOICE_BASE;
  const rules = lang === "de" ? EINVOICE_RULES_DE : EINVOICE_RULES;
  const otherPath = lang === "de" ? EINVOICE_VIEWER : EINVOICE_VIEWER_DE;
  const title = seoTitle(c.title, brand);
  const description = metaDescription(c.description);
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebApplication", name: c.h1, url: origin + path, applicationCategory: "BusinessApplication", operatingSystem: "Any (web browser)", inLanguage: lang, isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" } },
    { "@type": "FAQPage", inLanguage: lang, mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ] };
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(origin + path)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin + path)}"><meta property="og:image" content="${esc(origin)}/og.png"><meta property="og:type" content="website">
<link rel="icon" href="/favicon.ico">${languageLinks(origin, EINVOICE_VIEWER)}
<script type="application/ld+json">${inScript(ld)}</script>
<style>${PAGE_STYLE}${TRY_FORM_CSS}${VIEWER_CSS}</style></head><body><main>
<nav class="crumbs"><a href="/">${esc(brand)}</a> › <a href="${base}">${esc(c.api)}</a> · <a href="${otherPath}" hreflang="${lang === "de" ? "en" : "de"}" lang="${lang === "de" ? "en" : "de"}">${esc(c.other)}</a></nav>
<h1>${esc(c.h1)}</h1>
<p class="tag">${esc(c.tag)}</p>
<div class="gv-drop" id="gv-drop">
<label for="gv-file"><strong>${esc(c.drop)}</strong></label>
<div class="gv-row"><input id="gv-file" type="file" accept=".xml,.pdf,application/xml,text/xml,application/pdf" aria-label="${esc(c.choose)}"><button type="button" class="btn" id="gv-sample">${esc(c.sample)}</button></div>
<p class="gv-hide-print" style="margin:10px 0 0;color:var(--muted);font-size:.9rem">${esc(c.privacy)}</p>
</div>
<p id="gv-msg" role="status" hidden></p>
<div id="gv-bar" hidden><button type="button" class="btn primary" id="gv-print">${esc(COPY_LABEL(lang, "print"))}</button><button type="button" class="btn" id="gv-again">${esc(COPY_LABEL(lang, "another"))}</button></div>
<section id="gv-invoice" aria-live="polite" hidden></section>
<div class="gv-hide-print">
<h2>${esc(c.next)}</h2>
<ul><li><a href="${lang === "de" ? `${EINVOICE_BASE_DE}/erstellen` : `${EINVOICE_BASE}/creator`}">${esc(c.nextCreate)}</a></li><li><a href="${base}">${esc(c.nextValidate)}</a> · <a href="${rules}">${esc(c.rules)}</a></li></ul>
<h2>${lang === "de" ? "Fragen und Antworten" : "Questions"}</h2>
${c.faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
</div>
<footer><a href="${base}">${esc(c.api)}</a> · <a href="${rules}">${esc(c.rules)}</a> · ${COMPANY_FOOTER}</footer>
</main>
<script type="application/json" id="gv-labels">${inScript(LABELS[lang])}</script>
<script type="application/json" id="gv-units">${inScript(UNITS[lang])}</script>
<script type="application/json" id="gv-means">${inScript(MEANS[lang])}</script>
<script type="application/json" id="gv-example">${inScript(example())}</script>
<script>${SCRIPT}</script>
</body></html>`;
}

const COPY_LABEL = (lang: Lang, key: "print" | "another") => LABELS[lang][key];
