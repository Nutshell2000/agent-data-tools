// A v2 payment names the terms it accepts (`accepted`), and the x402 library runs the payment only when that object is
// exactly one of the terms this service quotes: scheme, network, amount, asset, payTo and maxTimeoutSeconds compared
// field by field, as typed. A buyer that built `accepted` itself (from a stored quote, a marketplace listing or the
// v1-shaped body) is refused with "No matching payment requirements" for a difference that changes nothing about the
// money: an address in another letter case, a v1 network name, a missing or different timeout, an extra field.
// 21 Nov 2026: one buyer was refused 21 times in three days on /contents this way and paid twice; /weather/forecast
// refused 15 payments in one day.
//
// `accepted` only selects which of our terms the payment is for. What moves money is the signed authorization inside the
// payload (recipient, token, value, validity, nonce), and the facilitator checks that against OUR terms whatever
// `accepted` said. So when the buyer's `accepted` clearly means one of our terms (same scheme and network, the same
// amount, and the same recipient and token where it names them), the payment is sent on with that term written exactly
// as we quote it. A different amount is never aligned: the price is ours to state and the buyer's to agree to.
import { decodePaymentRequiredHeader, decodePaymentSignatureHeader, encodePaymentSignatureHeader } from "@x402/core/http";

const V1_NETWORKS: Readonly<Record<string, string>> = { base: "eip155:8453", polygon: "eip155:137", arbitrum: "eip155:42161", "base-sepolia": "eip155:84532", solana: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" };
const CORE_FIELDS = new Set(["scheme", "network", "amount", "asset", "payTo", "maxTimeoutSeconds", "extra"]);

type Terms = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const same = (a: unknown, b: unknown) => text(a).toLowerCase() === text(b).toLowerCase();
/** A whole number of atomic units as written ("10000", 10000, "10000.0"), or null. */
const atomic = (v: unknown): bigint | null => { const m = /^(\d+)(?:\.0+)?$/.exec(text(v)); return m ? BigInt(m[1]) : null; };
export const paymentNetwork = (v: unknown) => { const n = text(v).toLowerCase(); return Object.hasOwn(V1_NETWORKS, n) ? V1_NETWORKS[n] : text(v); };

export interface Alignment {
  /** The payment header to send on, when the buyer's `accepted` means one of our terms; else undefined. */
  header?: string;
  /** What differs between the buyer's `accepted` and the nearest of our terms: field names, never values. */
  differs: string[];
}

/** Adapt a flat v2 envelope only when it carries an exact EVM authorization for the live quote. */
function alignFlatEvm(payload: Terms, ours: Terms[]): Alignment {
  const missing = { differs: ["accepted missing"] };
  if (payload.accepted !== undefined || (payload.x402Version !== 2 && payload.x402Version !== "2") || payload.scheme !== "exact") return missing;
  const network = paymentNetwork(payload.network);
  if (!/^eip155:\d+$/.test(network)) return missing;
  const signed = payload.payload as { signature?: unknown; authorization?: { to?: unknown; value?: unknown } } | undefined;
  if (typeof signed?.signature !== "string" || !/^0x[0-9a-f]+$/i.test(signed.signature) || !signed.authorization) return missing;
  const candidates = ours.filter((term) => term.scheme === "exact" && term.network === network);
  if (candidates.length !== 1) return missing;
  const [term] = candidates;
  const amount = atomic(term.amount);
  if (amount === null || atomic(signed.authorization.value) !== amount) return { differs: ["flat authorization amount differs"] };
  if (!same(signed.authorization.to, term.payTo) || (payload.payTo !== undefined && !same(payload.payTo, term.payTo)))
    return { differs: ["flat authorization payTo differs"] };
  if (payload.asset !== undefined && !same(payload.asset, term.asset)) return { differs: ["flat authorization asset differs"] };
  for (const quoted of [payload.amount, payload.maxAmountRequired]) {
    if (quoted !== undefined && atomic(quoted) !== amount) return { differs: ["flat envelope amount differs"] };
  }
  // The facilitator still verifies the unchanged signature against the live token and network.
  return { header: encodePaymentSignatureHeader({ ...payload, x402Version: 2, accepted: term } as never), differs: ["flat exact EVM envelope"] };
}

/**
 * Compares a v2 payment's `accepted` with the terms of the 402 it was answered with. Never throws; an unreadable header
 * gives `{ differs: ["unreadable"] }`.
 */
export function alignAccepted(paymentHeader: string | null | undefined, requiredHeader: string | null | undefined): Alignment {
  let payload: Record<string, unknown>, ours: Terms[];
  try {
    payload = decodePaymentSignatureHeader(paymentHeader ?? "") as unknown as Record<string, unknown>;
    ours = (decodePaymentRequiredHeader(requiredHeader ?? "").accepts ?? []) as unknown as Terms[];
  } catch { return { differs: ["unreadable"] }; }
  const theirs = payload?.accepted;
  if (!theirs || typeof theirs !== "object" || Array.isArray(theirs)) return alignFlatEvm(payload ?? {}, ours);
  const t = theirs as Terms;
  const scheme = text(t.scheme) || "exact";
  const network = paymentNetwork(t.network);
  const onNetwork = ours.filter((o) => text(o.network) === network);
  if (!onNetwork.length) return { differs: [network ? "network not offered" : "network missing"] };
  const term = onNetwork.find((o) => text(o.scheme) === scheme);
  if (!term) return { differs: ["scheme"] };

  const differs: string[] = [];
  const theirAmount = atomic(t.amount ?? t.maxAmountRequired), ourAmount = atomic(term.amount);
  const amountOk = theirAmount !== null && ourAmount !== null && theirAmount === ourAmount;
  if (!amountOk) differs.push(theirAmount === null ? "amount missing" : ourAmount !== null && theirAmount > ourAmount ? "amount higher than quoted" : "amount lower than quoted");
  else if (t.amount !== term.amount) differs.push("amount form");
  const assetOk = t.asset === undefined || same(t.asset, term.asset);
  if (!assetOk) differs.push("asset"); else if (t.asset !== term.asset) differs.push("asset form");
  const payToOk = t.payTo === undefined || same(t.payTo, term.payTo);
  if (!payToOk) differs.push("payTo"); else if (t.payTo !== term.payTo) differs.push("payTo form");
  if (t.network !== term.network) differs.push("network form");
  if (t.scheme !== term.scheme) differs.push("scheme form");
  if (t.maxTimeoutSeconds !== term.maxTimeoutSeconds) differs.push("maxTimeoutSeconds");
  const ourExtra = (term.extra && typeof term.extra === "object" ? term.extra : {}) as Terms;
  const theirExtra = (t.extra && typeof t.extra === "object" && !Array.isArray(t.extra) ? t.extra : {}) as Terms;
  if (Object.keys(ourExtra).some((k) => JSON.stringify(theirExtra[k]) !== JSON.stringify(ourExtra[k]))) differs.push("extra");
  const added = Object.keys(t).filter((k) => !CORE_FIELDS.has(k) && k !== "maxAmountRequired").sort();
  if (added.length) differs.push(`added fields ${added.slice(0, 6).map((k) => k.replace(/[^A-Za-z0-9_]/g, "").slice(0, 24)).join(",")}`);

  if (!differs.length || !amountOk || !assetOk || !payToOk) return { differs };
  try {
    // Their own extra entries are kept (a token domain a client added); ours win where both name one.
    const accepted = { ...term, ...(Object.keys(theirExtra).length || Object.keys(ourExtra).length ? { extra: { ...theirExtra, ...ourExtra } } : {}) };
    return { header: encodePaymentSignatureHeader({ ...payload, x402Version: 2, accepted } as never), differs };
  } catch { return { differs }; }
}

/** " (differs: a, b)" for a refusal reason, or "" when nothing can be said. */
export const differsNote = (a: Alignment) => (a.differs.length ? ` (differs: ${a.differs.join(", ")})` : "");

// Echoed extensions (21 Nov 2026). A v2 payment may echo the extensions of the quote it answers (Bazaar listing info,
// builder codes). The library refuses the payment with "extension_echo_mismatch" when an echoed value differs from what
// this release advertises, which is what a buyer paying from a stored listing sends after any listing change: on 21 Nov
// /weather/forecast refused three payments that way. The echo is not part of what moves money (the signed authorization),
// and a payment that echoes nothing passes the same check. So such a payment is sent on once without its echo.

/** The marker header on the one retry; a request that carries it is never retried again. */
export const RETRY_HEADER = "x-accepted-aligned";

/** The payment header without the client's `extensions` echo, or undefined when it echoes nothing or cannot be read. */
export function withoutEchoedExtensions(paymentHeader: string | null | undefined): string | undefined {
  try {
    const payload = decodePaymentSignatureHeader(paymentHeader ?? "") as unknown as Record<string, unknown>;
    if (!payload.extensions || typeof payload.extensions !== "object" || !Object.keys(payload.extensions).length) return undefined;
    const { extensions: _dropped, ...rest } = payload;
    return encodePaymentSignatureHeader(rest as never);
  } catch { return undefined; }
}

/**
 * The payment header to send on once, when the library refused the payment for its form only (`reason` is the refusal
 * in our 402): terms written another way, or a stale extension echo. A term alignment drops the echo too: it was built
 * from the same stored listing. Undefined when nothing can be retried.
 */
export function retryHeader(paymentHeader: string | null | undefined, requiredHeader: string | null | undefined, reason: string): { header: string; why: string } | undefined {
  if (reason === "No matching payment requirements") {
    const aligned = alignAccepted(paymentHeader, requiredHeader);
    if (!aligned.header) return undefined;
    return { header: withoutEchoedExtensions(aligned.header) ?? aligned.header, why: `terms aligned${differsNote(aligned)}` };
  }
  if (reason === "extension_echo_mismatch") {
    const header = withoutEchoedExtensions(paymentHeader);
    return header ? { header, why: "stale extension echo dropped" } : undefined;
  }
  return undefined;
}

/**
 * Whether this answer to a GET is the first pass of a payment that will be retried once (retryHeader). Its refusal is
 * not counted: the retry is counted instead, so a payment that went through on the retry is one attempt and one sale.
 */
export function retryFollows(request: Headers, response: Headers): boolean {
  const signed = request.get("payment-signature");
  const required = response.get("payment-required");
  if (!signed || !required || request.has(RETRY_HEADER)) return false;
  let reason: string;
  try { reason = String(decodePaymentRequiredHeader(required).error ?? ""); } catch { return false; }
  return retryHeader(signed, required, reason) !== undefined;
}
