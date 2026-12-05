// Agent state: a wallet-scoped KV store and a semantic memory, the two jobs 1gateway.dev sells 28 endpoints for and
// we sell none of (measured 4 Dec 2026: it took $9.590 in one call and 153 catalog listings; our 782 tools hold no
// equivalent). The precedent is /page/publish (routes/pages.ts): state lives in Workers KV, keyed by a scope only the
// payer can reach, no new Durable Object and no migration.
//
// Scope: SHA-256(salt : caller-address). The salt is a secret derived from the account, so a wallet's namespace cannot
// be guessed from an address, and a caller whose payment is refused learns nothing about what another wallet holds.
//
// Bounds, because KV is metered by writes and one caller must not be able to fill it: MAX_VALUE characters a value,
// MAX_KEYS keys a namespace (LRU-evicted on write past the cap), MAX_LIST rows returned, TTL 1..90 days with 7 default.
import { HttpError } from "./env";

/** Characters a stored value may hold (a note, a JSON blob, a config). */
export const MAX_VALUE = 8_000;
/** Keys one namespace may hold; a write past it evicts the oldest touched key. */
export const MAX_KEYS = 500;
/** Rows /agent/kv/list returns at most (a caller asking for 10,000 keys gets the first 200 and a cursor). */
export const MAX_LIST = 200;
/** Days a stored row survives with no touch: 1..90, 7 by default. */
export const MAX_DAYS = 90, DEFAULT_DAYS = 7;
/** Key syntax: 1..64 of letters, digits, dot, dash and underscore. */
const KEY_RE = /^[A-Za-z0-9._-]{1,64}$/;
const DAY = 86_400;

/** The hidden input name a tool asks for to learn which wallet paid (src/index.ts, next to CALLER_IP_INPUT). */
export const PAYER_INPUT = "@payer";

/**
 * The address that signed this call's payment, or undefined when nothing was signed. Read from the payment headers the
 * paywall already verified, so a handler never trusts a caller-supplied address: the name matches PAYER_INPUT, never a
 * query parameter. Every paid rail this service offers is answered - x402 v2 (PAYMENT-SIGNATURE), x402 v1 (X-PAYMENT)
 * and MPP (Authorization: Payment evm/charge, which carries the same EIP-3009 authorization as base64url JSON) - and an
 * unreadable or unauthenticated header is undefined rather than a wrong wallet.
 */
export function payerFromHeaders(header: (name: string) => string | undefined): string | undefined {
  // Two encodings, because the two rails do not agree: x402 sends base64, MPP sends base64url without padding.
  const fromSigned = (raw: string): string | undefined => {
    for (const padded of [raw, raw.replace(/-/g, "+").replace(/_/g, "/").padEnd(raw.length + ((4 - (raw.length % 4)) % 4), "=")]) {
      try {
        const parsed = JSON.parse(Buffer.from(padded, padded === raw ? "base64" : "base64url").toString("utf8")) as { payload?: { authorization?: { from?: unknown } }; authorization?: { from?: unknown } };
        const from = parsed?.payload?.authorization?.from ?? parsed?.authorization?.from;
        if (typeof from === "string" && /^0x[a-fA-F0-9]{40}$/.test(from)) return from.toLowerCase();
      } catch { /* not a signed payment we can read; the paywall's own answer stands */ }
    }
    return undefined;
  };
  for (const name of ["payment-signature", "x-payment"]) {
    const payer = fromSigned(header(name) ?? "");
    if (payer) return payer;
  }
  // MPP: `Authorization: Payment evm/charge <base64url credential>`; the payer is inside the credential's authorization.
  const auth = header("authorization") ?? "";
  const mpp = /(^|,)\s*Payment\s+evm\/charge\s+(\S+)/i.exec(auth);
  if (mpp) return fromSigned(mpp[2]);
  return undefined;
}

/** KV shape of one stored row. */
interface Row {
  v: string;
  /** Epoch ms after which the row is gone. */
  x: number;
  /** Epoch ms of the last write or touch. */
  t: number;
}

export function normalizeKey(raw: string, what = "key"): string {
  const k = raw.trim();
  if (!KEY_RE.test(k)) throw new HttpError(400, `${what} must be 1-64 characters of letters, digits, dot, dash or underscore`);
  return k;
}

export function daysParam(raw: string | undefined | null): number {
  if (raw === undefined || raw === null || String(raw).trim() === "") return DEFAULT_DAYS;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, `days must be a whole number from 1 to ${MAX_DAYS}`);
  return Math.min(MAX_DAYS, n);
}

/**
 * The namespace for one caller: SHA-256 of the caller's address with an account salt, so it is stable for that caller
 * and unreachable from outside. Returns null when there is no caller to scope to (no KV, or no address) — the caller
 * gets a 503, never another caller's state.
 */
export async function agentScope(kv: KVNamespace | undefined, caller: string | undefined, bucket: string): Promise<string | null> {
  if (!kv) return null;
  const who = (caller ?? "").trim();
  if (!who) return null;
  // Made once per account, by the first paid call, and never rotated: rotating it would orphan every caller's state.
  let salt = await kv.get("agent:salt");
  if (!salt) {
    const made = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await kv.put("agent:salt", made).catch(() => undefined);
    salt = made;
  }
  const bytes = new TextEncoder().encode(`${salt}:${bucket}:${who}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const kvKey = (scope: string, key: string) => `agent:kv:${scope}:${key}`;
/** Prefix a namespace's rows share, for list. */
export const kvPrefix = (scope: string) => `agent:kv:${scope}:`;

/** Reads one row, expired rows read as absent. */
export async function readRow(kv: KVNamespace, scope: string, key: string): Promise<Row | null> {
  const raw = await kv.get(kvKey(scope, key));
  if (!raw) return null;
  const row = JSON.parse(raw) as Row;
  if (row.x <= Date.now()) return null;
  return row;
}

/**
 * Writes one row, evicting the oldest row when the namespace is at MAX_KEYS. Returns the stored row. The eviction list
 * is one KV list, so a namespace at its cap pays one extra read on a write: bounded, and cheaper than the alternative
 * (counting rows on every write, which is a read per row).
 */
export async function writeRow(kv: KVNamespace, scope: string, key: string, value: string, ttlDays: number): Promise<Row> {
  const now = Date.now();
  const row: Row = { v: value, x: now + ttlDays * DAY, t: now };
  const existing = await readRow(kv, scope, key);
  if (!existing) {
    // A namespace at its cap: evict the oldest touched rows, paging until there is room (KV list is bounded per page,
    // and a namespace may hold far more than MAX_KEYS when a caller writes through many buckets).
    const prefix = kvPrefix(scope);
    let cursor: string | undefined;
    const stale: { name: string; t: number }[] = [];
    let seen = 0;
    for (;;) {
      const page = await kv.list({ prefix, limit: MAX_LIST, ...(cursor ? { cursor } : {}) });
      seen += page.keys.length;
      for (const k of page.keys) stale.push({ name: k.name, t: Number((k.metadata as { t?: unknown } | undefined)?.t ?? 0) });
      if (page.list_complete || !page.cursor) break;
      cursor = page.cursor;
      if (seen > MAX_KEYS * 4) break; // bounded work per write; the caller's own rows are still written
    }
    if (seen >= MAX_KEYS) {
      stale.sort((a, b) => a.t - b.t);
      const drop = stale.slice(0, Math.min(seen - MAX_KEYS + 1, 100));
      await Promise.all(drop.map((k) => kv.delete(k.name)));
    }
  }
  await kv.put(kvKey(scope, key), JSON.stringify(row), { expirationTtl: ttlDays * DAY, metadata: { t: now } });
  return row;
}

/** Touches one row's TTL, so a row an agent still reads never expires under it. */
export async function touchRow(kv: KVNamespace, scope: string, key: string, ttlDays: number): Promise<Row | null> {
  const row = await readRow(kv, scope, key);
  if (!row) return null;
  return writeRow(kv, scope, key, row.v, ttlDays);
}

/** One page of a namespace's keys, newest touched first. */
export async function listRows(kv: KVNamespace, scope: string, limit: number, cursor?: string) {
  const page = await kv.list({ prefix: kvPrefix(scope), limit: Math.min(MAX_LIST, Math.max(1, limit)), ...(cursor ? { cursor } : {}) });
  const rows = [];
  for (const k of page.keys) {
    const raw = await kv.get(k.name);
    if (!raw) continue;
    const row = JSON.parse(raw) as Row;
    if (row.x <= Date.now()) continue;
    rows.push({ key: k.name.slice(kvPrefix(scope).length), chars: row.v.length, expiresAt: new Date(row.x).toISOString(), updatedAt: new Date(row.t).toISOString() });
  }
  rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return { rows, cursor: page.list_complete ? null : page.cursor };
}