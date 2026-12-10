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
import { recoverTypedDataAddress } from "viem";
import { decodePaymentRequiredHeader, decodePaymentSignatureHeader, encodePaymentSignatureHeader } from "@x402/core/http";

const V1_NETWORKS: Readonly<Record<string, string>> = { base: "eip155:8453", polygon: "eip155:137", arbitrum: "eip155:42161", "base-sepolia": "eip155:84532", solana: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" };
const CORE_FIELDS = new Set(["scheme", "network", "amount", "asset", "payTo", "maxTimeoutSeconds", "extra"]);

type Terms = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const same = (a: unknown, b: unknown) => text(a).toLowerCase() === text(b).toLowerCase();
/** A whole number of atomic units as written ("10000", 10000, "10000.0"), or null. */
const atomic = (v: unknown): bigint | null => { const m = /^(\d+)(?:\.0+)?$/.exec(text(v)); return m ? BigInt(m[1]) : null; };
const networkOf = (v: unknown) => { const n = text(v).toLowerCase(); return Object.hasOwn(V1_NETWORKS, n) ? V1_NETWORKS[n] : text(v); };

export interface Alignment {
  /** The payment header to send on, when the buyer's `accepted` means one of our terms; else undefined. */
  header?: string;
  /** What differs between the buyer's `accepted` and the nearest of our terms: field names, never values. */
  differs: string[];
}

/**
 * 23 Nov 2026: two refusals had no `accepted` at all. When the signed authorization already names our payTo and exactly
 * the quoted amount, and only one of our terms matches both, writing that term into `accepted` changes nothing about
 * the money — the facilitator still checks the signature against OUR terms. Where several terms match (the same price
 * is quoted on four chains) we cannot know which chain the client signed for, so we refuse as before rather than guess.
 */
function synthesizeFromAuthorization(payload: Record<string, unknown>, ours: Terms[]): Terms | undefined {
  const inner = payload.payload;
  const auth = inner && typeof inner === "object" && !Array.isArray(inner) ? (inner as Terms).authorization : undefined;
  if (!auth || typeof auth !== "object" || Array.isArray(auth)) return undefined;
  const a = auth as Terms;
  const to = text(a.to), value = atomic(a.value);
  if (!to || value === null) return undefined;
  const matches = ours.filter((o) => same(o.payTo, to) && atomic(o.amount) === value);
  return matches.length === 1 ? matches[0] : undefined;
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
  if (!theirs || typeof theirs !== "object" || Array.isArray(theirs)) {
    const term = synthesizeFromAuthorization(payload, ours);
    if (term) return { header: encodePaymentSignatureHeader({ ...payload, x402Version: 2, accepted: term } as never), differs: ["accepted missing (synthesized)"] };
    return { differs: ["accepted missing"] };
  }
  const t = theirs as Terms;
  const scheme = text(t.scheme) || "exact";
  const network = networkOf(t.network);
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

// The same price is quoted on several EVM chains with the same payTo, so an authorization alone does not say which
// one the buyer meant. Its signature does: the token's EIP-712 domain carries the chain id and the token contract.
// The signer is recovered against each candidate term, and only a single one that recovers to `from` is used. Nothing
// about the money changes, and the facilitator still checks the signature against OUR term.
const AUTHORIZATION_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" },
  ],
} as const;

/** True when this signature over this authorization, in the term's token domain, is the `from` wallet's. */
async function signedByFrom(term: Terms, a: Record<string, string>, signature: `0x${string}`): Promise<boolean> {
  const chain = /^eip155:(\d+)$/.exec(text(term.network));
  const extra = (term.extra ?? {}) as Terms;
  if (!chain) return false;
  const signer = await recoverTypedDataAddress({
    domain: { name: text(extra.name), version: text(extra.version), chainId: Number(chain[1]), verifyingContract: text(term.asset) as `0x${string}` },
    types: AUTHORIZATION_TYPES,
    primaryType: "TransferWithAuthorization",
    message: { from: a.from as `0x${string}`, to: a.to as `0x${string}`, value: BigInt(a.value), validAfter: BigInt(a.validAfter), validBefore: BigInt(a.validBefore), nonce: a.nonce as `0x${string}` },
    signature,
  });
  return same(signer, a.from);
}

// An ECDSA signature has two equal forms, s and n - s (with the recovery bit flipped). Token contracts accept only the
// lower one; some signers (key management services among them) hand out either. Rewriting the upper form authorizes the
// same transfer with the same nonce, signed by the same wallet.
const CURVE_ORDER = BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141");

/** The low-s form of a 65-byte signature whose s is in the upper half; undefined when there is nothing to rewrite. */
export function lowS(signature: unknown): `0x${string}` | undefined {
  const m = /^0x([0-9a-f]{64})([0-9a-f]{64})(00|01|1b|1c)$/i.exec(typeof signature === "string" ? signature : "");
  if (!m) return undefined;
  const s = BigInt(`0x${m[2]}`);
  if (s <= CURVE_ORDER / 2n || s >= CURVE_ORDER) return undefined;
  const v = parseInt(m[3], 16);
  const parity = v >= 27 ? v - 27 : v;
  return `0x${m[1]}${(CURVE_ORDER - s).toString(16).padStart(64, "0")}${(28 - parity).toString(16)}`;
}

/** The payment header with its signature in the low-s form, when that is what a signature refusal was about. */
async function withLowS(paymentHeader: string | null | undefined, requiredHeader: string | null | undefined): Promise<string | undefined> {
  try {
    const payload = decodePaymentSignatureHeader(paymentHeader ?? "") as unknown as Record<string, unknown>;
    const { signature, authorization: a } = (payload.payload ?? {}) as { signature?: string; authorization?: Record<string, string> };
    const fixed = lowS(signature);
    if (!fixed || !a) return undefined;
    const network = networkOf((payload.accepted as Terms | undefined)?.network);
    const ours = (decodePaymentRequiredHeader(requiredHeader ?? "").accepts ?? []) as unknown as Terms[];
    const term = ours.find((o) => text(o.network) === network);
    if (!term || !(await signedByFrom(term, a, fixed))) return undefined;
    return encodePaymentSignatureHeader({ ...payload, payload: { ...(payload.payload as Terms), signature: fixed } } as never);
  } catch { return undefined; }
}

/**
 * Every retry the service makes for a refused payment. The counters ask the same question through `retryFollows`, so a
 * payment that is retried is never also counted as refused.
 */
export async function retryFor(paymentHeader: string | null | undefined, requiredHeader: string | null | undefined, reason: string): Promise<{ header: string; why: string } | undefined> {
  const quick = retryHeader(paymentHeader, requiredHeader, reason);
  if (quick) return quick;
  let header: string | undefined, why = "";
  if (reason === "No matching payment requirements") {
    header = await synthesizeFromSignature(paymentHeader, requiredHeader);
    why = "terms named by the signature";
  } else if (/signature/i.test(reason)) {
    header = await withLowS(paymentHeader, requiredHeader);
    why = "signature rewritten to its low-s form";
  }
  return header ? { header: withoutEchoedExtensions(header) ?? header, why } : undefined;
}

/** The payment header with `accepted` written in, when the signature names exactly one of our terms; else undefined. */
export async function synthesizeFromSignature(paymentHeader: string | null | undefined, requiredHeader: string | null | undefined): Promise<string | undefined> {
  try {
    const payload = decodePaymentSignatureHeader(paymentHeader ?? "") as unknown as Record<string, unknown>;
    if (payload.accepted) return undefined;
    const ours = (decodePaymentRequiredHeader(requiredHeader ?? "").accepts ?? []) as unknown as Terms[];
    const { signature, authorization: a } = (payload.payload ?? {}) as { signature?: `0x${string}`; authorization?: Record<string, string> };
    if (!signature || !a) return undefined;
    const matches: Terms[] = [];
    for (const term of ours) {
      if (!same(term.payTo, a.to) || atomic(term.amount) !== atomic(a.value)) continue;
      if (await signedByFrom(term, a, signature)) matches.push(term);
    }
    return matches.length === 1 ? encodePaymentSignatureHeader({ ...payload, x402Version: 2, accepted: matches[0], payload: { ...(payload.payload as Terms), signature: lowS(signature) ?? signature } } as never) : undefined;
  } catch { return undefined; }
}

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
export async function retryFollows(request: Headers, response: Headers): Promise<boolean> {
  const signed = request.get("payment-signature");
  const required = response.get("payment-required");
  if (!signed || !required || request.has(RETRY_HEADER)) return false;
  let reason: string;
  try { reason = String(decodePaymentRequiredHeader(required).error ?? ""); } catch { return false; }
  return (await retryFor(signed, required, reason)) !== undefined;
}
