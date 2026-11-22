// One budget for ALL free server work together, in dollars (21 Nov 2026). The owner's rule: free use for the whole
// operation must never cost more than $5 a month, whatever the traffic ("what if 10 million users want a trial?").
// The free offers are switched off; this is the safety net for any free path that is ever switched on again, not an
// offer of its own.
//
// How it holds:
//   - every free path charges its WORST-CASE cost (FREE_COST_NANO below, times the units it is about to use) BEFORE it
//     runs, to one counter for the UTC day;
//   - the counter is one record in the Metrics Durable Object instance "credits" (the same object as the free-call
//     counters), holding the day it counts for, and a charge is one storage transaction, so parallel requests cannot
//     pass it. No per-user record is written here;
//   - when the next item would pass the day's dollar budget, or the day's item ceiling, it is refused and NOTHING is
//     written; the path answers as it does when an allowance is used up (the payment answer where there is one);
//   - an item that failed gives its charge back.
// Requests-only work (a tool that only computes or reads public data, a D1 read, a page fetch) costs 0 dollars here
// but still counts against FREE_ITEMS_PER_DAY, so the number of free runs a day is bounded too.
//
// Money is counted in whole nano-dollars (1e-9 USD) so every sum is an exact integer.

import type { Env } from "./env";
import { activeTrace } from "./funnel";

/** The owner's ceiling for everything free together, per month. */
export const FREE_BUDGET_USD_PER_MONTH = 5;
export const NANO_PER_USD = 1_000_000_000;
/** The day's budget: a thirtieth of the month's, rounded down to a whole nano-dollar (166,666,666 = about $0.167). */
export const FREE_BUDGET_NANO_PER_DAY = Math.floor((FREE_BUDGET_USD_PER_MONTH * NANO_PER_USD) / 30);
/**
 * Free items a UTC day, whatever they cost: the request ceiling. 2,000 a day is 60,000 a month; each item is a few
 * Worker and Durable Object requests and row writes, which sit inside what the Workers Paid plan already includes
 * (millions of each a month), so they add nothing to the bill.
 */
export const FREE_ITEMS_PER_DAY = 2_000;

/**
 * The worst-case cost of ONE UNIT of each kind of free work, in nano-dollars. Where the numbers come from:
 *   free-call            A free tool call (MCP, HTTP trial=1, a free key's monthly call, review keys, ChatGPT daily
 *                        calls). Free calls never run a metered tool (FREE_EXCLUDED_METERED in lib/capacity.ts), so
 *                        requests only: 0, counted against FREE_ITEMS_PER_DAY.
 *   pdf-try, pdf-try-upload
 *                        The capped PDF try (lib/pdf-try.ts): text extraction in the Worker, no model. Requests only: 0.
 *   lexglyph-search      LexGlyph's free search (lib/lexglyph-page.ts): keyword search in D1 (lawKeywordDeps: no
 *                        embedding, no Vectorize). Requests only: 0.
 *   payee-claim          A free payee claim (src/index.ts /payee/claim): fetches the domain's declaration. Requests only: 0.
 *   free-key-email       One free-key sign-up e-mail (lib/free-keys.ts). Set at $0.001 a message, above the
 *                        per-message price of common transactional e-mail services (for example $0.0001); check it
 *                        against the current Cloudflare e-mail price when free keys are switched on.
 *   voice-test-speech    Per CHARACTER: Deepgram Aura-2 on Workers AI, $0.030 per 1,000 characters = $0.00003.
 *   voice-test-transcribe, voice-trial-transcribe
 *                        Per AUDIO MINUTE (rounded up): Whisper large-v3-turbo on Workers AI, $0.000513 per minute.
 *                        (Model prices read from Cloudflare's Workers AI pricing on 14 Nov 2026.)
 *   ai-unpaid            Any Workers AI call made by an unpaid request that did not already pay its worst case here
 *                        (lib/daily-cap.ts takeExactBudget). A ceiling, not a measured price: $0.01 a call, above a
 *                        single call of any model in lib/ai.ts MODELS at the published per-token and per-step prices.
 *   search-unpaid        A web search by an unpaid request (routes/search.ts): the Brave Search API, at most $9 per
 *                        1,000 requests on its dearest plan = $0.009.
 *   browser-unpaid       A hosted-browser launch by an unpaid request: Browser Rendering at $0.09 per browser hour,
 *                        for at most 100 seconds (a page load times out at 15 s and the session is closed with the
 *                        request) = $0.0025.
 */
export const FREE_COST_NANO = {
  "free-call": 0,
  "pdf-try": 0,
  "pdf-try-upload": 0,
  "lexglyph-search": 0,
  "payee-claim": 0,
  "free-key-email": 1_000_000,
  "voice-test-speech": 30_000,
  "voice-test-transcribe": 513_000,
  "voice-trial-transcribe": 513_000,
  "ai-unpaid": 10_000_000,
  "search-unpaid": 9_000_000,
  "browser-unpaid": 2_500_000,
} as const satisfies Record<string, number>;
export type FreeKind = keyof typeof FREE_COST_NANO;

/** A charge: which kind of work and how many of its units (characters, audio minutes, calls). */
export interface FreeCharge { kind: FreeKind; units: number }
/** The charge of one free tool call. */
export const FREE_CALL_CHARGE: FreeCharge = { kind: "free-call", units: 1 };

/** The day's spend, kept in ONE record that holds the day it counts for, so nothing accumulates per day. */
export interface FreeBudgetRecord { day: string; nano: number; items: number }
export const FREE_BUDGET_KEY = "free-budget";

interface Txn { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void> }
export interface FreeBudgetStorage { transaction<T>(callback: (txn: Txn) => Promise<T>): Promise<T> }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const whole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const onDay = (r: FreeBudgetRecord | undefined, day: string): FreeBudgetRecord =>
  r && r.day === day && whole(r.nano) && whole(r.items) ? r : { day, nano: 0, items: 0 };

export const utcDay = () => new Date().toISOString().slice(0, 10);
/** The UTC day a counter name refers to: its trailing YYYY-MM-DD ("voicetest:2026-11-21"), or today. */
export const budgetDayOf = (name: string): string => /(\d{4}-\d{2}-\d{2})$/.exec(name)?.[1] ?? utcDay();

/** The cost of a charge in nano-dollars, or null when the charge is not valid (unknown kind, units not a whole number >= 0). */
export function costOf(kind: string, units: number): number | null {
  if (!Object.hasOwn(FREE_COST_NANO, kind)) return null;
  if (typeof units !== "number" || !Number.isFinite(units) || units < 0) return null;
  const cost = FREE_COST_NANO[kind as FreeKind] * Math.ceil(units);
  return Number.isSafeInteger(cost) ? cost : null;
}

/**
 * Charges one item inside an open transaction (so a caller can combine it with its own counter atomically). False,
 * with nothing written, when the item would pass the day's budget or item ceiling, or the charge is not valid.
 */
export async function chargeInTxn(txn: Txn, day: string, kind: string, units: number): Promise<boolean> {
  const cost = costOf(kind, units);
  if (cost === null || !DAY.test(day)) return false;
  const now = onDay(await txn.get<FreeBudgetRecord>(FREE_BUDGET_KEY), day);
  if (now.items + 1 > FREE_ITEMS_PER_DAY || now.nano + cost > FREE_BUDGET_NANO_PER_DAY) return false;
  await txn.put(FREE_BUDGET_KEY, { day, nano: now.nano + cost, items: now.items + 1 } satisfies FreeBudgetRecord);
  return true;
}

/** Gives one item's charge back inside an open transaction. A charge of another day is not touched. */
export async function giveBackInTxn(txn: Txn, day: string, kind: string, units: number): Promise<void> {
  const cost = costOf(kind, units);
  if (cost === null || !DAY.test(day)) return;
  const stored = await txn.get<FreeBudgetRecord>(FREE_BUDGET_KEY);
  if (!stored || stored.day !== day || !whole(stored.nano) || !whole(stored.items) || stored.items < 1) return;
  await txn.put(FREE_BUDGET_KEY, { day, nano: Math.max(0, stored.nano - cost), items: stored.items - 1 } satisfies FreeBudgetRecord);
}

/** Takes one item's worst-case cost from the day's budget: one transaction. False when it does not fit. */
export function takeFreeBudgetIn(storage: FreeBudgetStorage, day: string, kind: string, units: number): Promise<boolean> {
  return storage.transaction((txn) => chargeInTxn(txn, day, kind, units));
}

/** Gives a failed item's charge back: one transaction. */
export function giveBackFreeBudgetIn(storage: FreeBudgetStorage, day: string, kind: string, units: number): Promise<void> {
  return storage.transaction((txn) => giveBackInTxn(txn, day, kind, units));
}

/** What the day has spent, for reports and tests. */
export function readFreeBudget(storage: FreeBudgetStorage, day: string): Promise<FreeBudgetRecord> {
  return storage.transaction(async (txn) => onDay(await txn.get<FreeBudgetRecord>(FREE_BUDGET_KEY), day));
}

const COUNTER_WAIT_MS = 2_000;
function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms);
    work.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

/**
 * The one helper every free path outside the Durable Object calls before it runs: true when the item's worst case fits
 * the day's budget (and is now charged), false when it does not. Fails CLOSED: when the counter exists but cannot be
 * reached, the free item is refused (an uncounted free run is never worth it). Without a METRICS binding at all (unit
 * tests, odd deployments) there is nothing to count against, as in lib/daily-cap.ts, and the item goes on.
 */
export async function takeFreeBudget(env: Pick<Env, "METRICS">, kind: FreeKind, units = 1): Promise<boolean> {
  if (!env.METRICS) return true;
  try {
    const store = env.METRICS.get(env.METRICS.idFromName("credits"));
    return (await within(store.freeBudgetTake(utcDay(), kind, units), COUNTER_WAIT_MS)) === true;
  } catch (e) {
    console.error(`free budget ${kind}: counter unavailable, the free item is refused (${e instanceof Error ? e.message : String(e)})`);
    return false;
  }
}

/** Gives a failed free item's charge back. Never rejects. */
export async function giveBackFreeBudget(env: Pick<Env, "METRICS">, kind: FreeKind, units = 1): Promise<void> {
  if (!env.METRICS) return;
  try {
    const store = env.METRICS.get(env.METRICS.idFromName("credits"));
    await within(store.freeBudgetGiveBack(utcDay(), kind, units), COUNTER_WAIT_MS);
  } catch (e) {
    console.error(`free budget ${kind}: giving a charge back failed`, e);
  }
}

// A free path that charged a worst case covering its model or browser use (a voice key: Aura-2 or Whisper) marks the
// running request, so the catch-all charge for unpaid AI and browser use (lib/daily-cap.ts) does not charge it twice.
const covered = new WeakSet<object>();
/** Call after charging a worst case that includes the request's model or browser use. */
export function markFreeBudgetCovered(): void {
  const trace = activeTrace();
  if (trace) covered.add(trace);
}
/** True when the running request already paid its model or browser worst case here. */
export function freeBudgetCovered(): boolean {
  const trace = activeTrace();
  return Boolean(trace && covered.has(trace));
}
