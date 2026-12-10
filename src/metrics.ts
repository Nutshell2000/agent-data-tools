import { DurableObject } from "cloudflare:workers";
import { reserveAmount, claimTransfer, type AmountReservation, type TransferClaim } from "./store/checkout-state";
import { saveSettlement, ledgerSummary, type SettlementRecord } from "./lib/settlement-ledger";
import { saveFunnel, funnelSummary, assertFunnelEvent, funnelLabel, COUNTED_ONLY, type FunnelEvent } from "./lib/funnel";
import { creditSession, finishRecoveryEmail, grantPlanInvoices, grantSubscriptionInvoice, issueCredits, issueFreeKey, reserveRecoveryEmail, spendCredits, refundCredits, finishCreditCall, creditCallStatus, listPendingCreditCalls, compactCreditCalls, rebateCredits, creditBalance, creditSummary, rotateKey } from "./lib/credits";
import { takeFreeCall, refundFreeCall, readFreeTrialState, takeDailyCall, refundDailyCall, compactFreeCallRows } from "./lib/free-calls";
import { freeSessionSecret, takeSessionFreeCall } from "./lib/free-calls";
import { giveBackFreeBudgetIn, takeFreeBudgetIn, type FreeCharge } from "./lib/free-budget";
import { claimReplay, swapReplay } from "./lib/mpp-store";
import type { MetricsBatch } from "./lib/metrics-batch";
import { FAILURE_PREFIX, REFUSED_PAYMENT } from "./lib/failure-reason";
import { takeCapacity, giveBackCapacity, readCapacity } from "./lib/capacity-count";
import { registerClient, markClientUsed, putExpiring, type ClientRegistration } from "./lib/oauth-clients";

/**
 * What happened to a request for a paid path. "failed" is a 4xx (caller error), "errored" a 5xx (ours or upstream),
 * "sample" a free ?sample=1 preview of the static example (the tool did not run).
 */
export type Outcome = "challenged" | "paid" | "unsettled" | "trial" | "failed" | "errored" | "marketplace" | "sample" | "credits" | "v1_payment" | "v2_payment" | "mpp_payment" | "paidfailed";
/** Outcomes where the tool ran and answered 2xx. */
const SERVED: readonly Outcome[] = ["paid", "unsettled", "trial", "marketplace", "credits"];
const STATUS_DAYS = 7;
/** Newest UTC days (today included) in /status `recent`, beside the 7-day figures. */
const RECENT_DAYS = 3;
const rate = (ok: number, errors: number): number | null => (ok + errors ? Math.round((ok / (ok + errors)) * 1000) / 1000 : null);
interface PathMetrics extends Partial<Record<Outcome, number>> {
  /** USD multiplied by 1,000,000, tracked only for settled x402 API calls. */
  revenueUsdMicros?: number;
  /** Settled x402 API calls included in revenueUsdMicros. */
  trackedPaidCalls?: number;
}
type Day = Record<string, PathMetrics>;
/** Per calling-software family: requests by outcome. */
type Callers = Record<string, Partial<Record<Outcome, number>>>;
/** MCP connections (initialize requests) per client name and connection mode. */
type McpClients = Record<string, Partial<Record<"open" | "key" | "account", number>>>;
/** Distinct software families kept per day; the rest count as "other". */
const MAX_CALLERS = 60;

const KEEP_DAYS = 30;
const today = () => new Date().toISOString().slice(0, 10);
const windowStart = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days + 1);
  return date.toISOString().slice(0, 10);
};
/**
 * Counters (per-path outcomes, callers, MCP clients, counted-only funnel stages) are added up in memory and
 * written at most once per FLUSH_MS, one row per day key. Writing them per request used up the free Durable
 * Objects allowance of 100,000 rows a day on 20 Oct, after which free calls and card credits failed with 500.
 * Settlements, credits, free calls and replay state still write immediately.
 */
const FLUSH_MS = 30_000;
type Counts = { [name: string]: number | Counts };
/**
 * Outcomes that mean a caller paid, spent credits or tried to pay. A software family that brings one keeps its own name
 * past the callers cap (up to HARD_CALLERS): on 21 Nov 2026 the cap of 60 families a day, filled by directory monitors
 * by mid-morning, had folded 1,411 of the week's 2,000 paid calls into "other", so nobody could tell who was buying.
 */
const MONEY_OUTCOMES = ["paid", "unsettled", "credits", "marketplace", "v1_payment", "v2_payment", "mpp_payment"];
const HARD_CALLERS = 250;
const bringsMoney = (value: number | Counts) => typeof value === "object" && MONEY_OUTCOMES.some((o) => typeof value[o] === "number" && (value[o] as number) > 0);
/** Adds the numbers in b into a at any depth; a top-level name beyond `cap` distinct names counts as "other". */
function addCounts(a: Counts, b: Counts, cap?: number, keepPayers = false) {
  for (const [name, value] of Object.entries(b)) {
    const size = Object.keys(a).length;
    const key = Object.hasOwn(a, name) || cap === undefined || size < cap || (keepPayers && size < HARD_CALLERS && bringsMoney(value)) ? name : "other";
    if (typeof value === "number") a[key] = ((a[key] as number | undefined) ?? 0) + value;
    else addCounts((a[key] ??= {}) as Counts, value);
  }
}
/**
 * After the daily write allowance is used up every write fails, and a failed write resets the object and fails
 * the requests in flight with it. So buffered counters stop trying until the allowance resets (00:00 UTC). Kept
 * at module level so it outlives the reset of the object instance.
 */
let writesBlockedUntil = 0;
/** The last failed counter write, for the X-Metrics-State header on /metrics. */
let lastWriteError: { at: string; message: string } | null = null;
const nextUtcMidnight = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
function noteWriteError(err: unknown) {
  const message = String(err instanceof Error ? err.message : err);
  lastWriteError = { at: new Date().toISOString(), message: message.slice(0, 200) };
  if (message.includes("Exceeded allowed rows written")) writesBlockedUntil = nextUtcMidnight();
}
const writesBlocked = () => Date.now() < writesBlockedUntil;
export const __test = { writesBlocked, unblockWrites: () => { writesBlockedUntil = 0; } };
/** Distinct "path reason" failure keys kept per day; the rest count as "other" (one stored row stays far below 128 KiB). */
const MAX_FAILURE_REASONS = 200;
/**
 * Distinct caller-family labels kept per day in the funnel row (21 Nov 2026). `/read/<software>` and
 * `/caller/<software>` carry a name taken from the caller's User-Agent. Each isolate lets only a few new names
 * through (lib/caller.ts), but there are many isolates, and this one row is written in the same transaction as every
 * other counter: a row grown past the storage value limit would stop all counters for the day. So the row itself, the
 * only place that sees every isolate's names, holds the exact bound: once it has this many family labels, a new one is
 * counted under "other". Labels already in the row keep counting under their own name, and tool paths are not touched.
 * 300 is three times the list of known software.
 */
export const MAX_FAMILY_LABELS = 300;
const FAMILY_LABEL = /^(http|mcp):\/(read|caller)\/([^:]+):([a-z_]+)$/;
/** `incoming` with every family label that would pass the day's bound renamed to its "other" label. */
export function boundFamilyLabels(stored: Counts, incoming: Counts, max = MAX_FAMILY_LABELS): Counts {
  let kept = 0;
  for (const name of Object.keys(stored)) if (FAMILY_LABEL.test(name)) kept++;
  const out: Counts = {};
  for (const [name, value] of Object.entries(incoming)) {
    const label = FAMILY_LABEL.exec(name);
    let key = name;
    if (label && !Object.hasOwn(stored, name) && !Object.hasOwn(out, name)) {
      if (kept >= max && label[3] !== "other") key = `${label[1]}:/${label[2]}/other:${label[4]}`;
      else kept++;
    }
    if (typeof value === "number") out[key] = ((Object.hasOwn(out, key) ? out[key] : 0) as number) + value;
    else out[key] = value;
  }
  return out;
}
const bounded = (key: string, stored: Counts, counts: Counts) => (key.startsWith("funnel:day:") ? boundFamilyLabels(stored, counts) : counts);
const capFor = (key: string) => key.startsWith("callers:") || key.startsWith("mcpclients:") ? MAX_CALLERS : key.startsWith("errors:") ? MAX_FAILURE_REASONS : undefined;

/**
 * Counts requests per paid path per day, including gross revenue for x402 settlements.
 * Public reports contain aggregates only. Private settlement records retain payer
 * and authorization identities for deduplication and operator reconciliation.
 */
export class Metrics extends DurableObject {
  /** Unwritten counter increments by storage key (day:, callers:, mcpclients:, funnel:day:). */
  private pending = new Map<string, Counts>();
  /** Unwritten last-success times by path. */
  private pendingLast = new Map<string, string>();
  private alarmSet = false;
  /** When the oldest unwritten count arrived (0 when nothing is buffered). */
  private pendingSince = 0;
  /** When this instance started and last wrote its counters (for the X-Metrics-State header). */
  private readonly startedAt = new Date().toISOString();
  private lastFlushAt: string | null = null;

  /** Buffer and write state, so an operator can see from /metrics whether counters are being written. */
  async flushState() {
    return {
      instanceStartedAt: this.startedAt,
      lastFlushAt: this.lastFlushAt,
      pendingKeys: this.pending.size,
      pendingSince: this.pendingSince ? new Date(this.pendingSince).toISOString() : null,
      alarmSet: this.alarmSet,
      writesBlockedUntil: writesBlocked() ? new Date(writesBlockedUntil).toISOString() : null,
      lastWriteError,
    };
  }

  private add(key: string, counts: Counts) {
    const current = this.pending.get(key) ?? {};
    addCounts(current, counts);
    this.pending.set(key, current);
    if (!this.pendingSince) this.pendingSince = Date.now();
  }

  /** When this instance last wrote its counters (0: never, so the first update writes at once). */
  private lastFlushMs = 0;

  /**
   * An idle object is evicted with its memory, often before its alarm, which then wakes a new, empty instance:
   * on staging on 21 Oct a paid call's count was in /metrics at once and gone two minutes later, a lone quote's
   * count never arrived, and production never kept a paid count. So an update writes at once when the last
   * write is FLUSH_MS old or more (a quiet object writes its first update straight away; a busy one still writes
   * at most once per FLUSH_MS), and the alarm only covers the tail of a busy spell.
   */
  private async schedule() {
    if (writesBlocked()) return;
    if (this.pending.size && Date.now() - this.lastFlushMs >= FLUSH_MS) {
      try { await this.flush(); return; } catch { /* stays buffered; the alarm retries */ }
    }
    if (this.alarmSet) return;
    this.alarmSet = true;
    try { await this.ctx.storage.setAlarm(Date.now() + FLUSH_MS); }
    catch (err) { this.alarmSet = false; noteWriteError(err); throw err; }
  }

  /** Writes buffered counters in one transaction; on failure they stay buffered for the next try. */
  async flush() {
    if (!this.pending.size && !this.pendingLast.size) return;
    if (writesBlocked()) return;
    const batch = this.pending, last = this.pendingLast;
    this.pending = new Map(); this.pendingLast = new Map(); this.pendingSince = 0;
    this.lastFlushMs = Date.now(); // also on failure, so a failing write is not retried on every request
    try {
      await this.ctx.storage.transaction(async (txn) => {
        for (const [key, counts] of batch) {
          const stored = (await txn.get<Counts>(key)) ?? {};
          addCounts(stored, bounded(key, stored, counts), capFor(key), key.startsWith("callers:"));
          await txn.put(key, stored);
        }
        for (const [path, at] of last) await txn.put(`last:${path}`, at);
      });
      this.lastFlushAt = new Date().toISOString();
    } catch (err) {
      for (const [key, counts] of batch) this.add(key, counts);
      for (const [path, at] of last) if (!this.pendingLast.has(path)) this.pendingLast.set(path, at);
      noteWriteError(err);
      throw err;
    }
  }

  async alarm() {
    this.alarmSet = false;
    await this.flush();
    if (!writesBlocked()) await this.compactOnce();
  }

  /**
   * Keeps this object's stored rows bounded (30 Nov 2026): old counters, free-call rows, and settled credit-call
   * journal entries outside the reporting window are deleted. Unresolved credit calls are retained for reconciliation.
   * Without compaction each day added rows that were never removed, and Cloudflare
   * refused every write with "Exceeded allowed rows written in Durable Objects free tier" - which stopped the free
   * trials and the money ledger together, because they share this one object. Readers only look at KEEP_DAYS, so
   * deleting older days changes nothing a reader can see. Runs at most once per UTC day, and a failure never
   * escapes into the alarm, which also covers the counter flush.
   */
  private async compactOnce(): Promise<void> {
    const day = today();
    try {
      if ((await this.ctx.storage.get<string>("compact:last")) === day) return;
      const dead: string[] = [];
      const oldest = windowStart(day, KEEP_DAYS);
      for (const prefix of ["day:", "errors:", "funnel:day:", "callers:", "mcpclients:"]) {
        let start: string | undefined;
        for (;;) {
          const page = await this.ctx.storage.list({ prefix, limit: 200, ...(start ? { start } : {}) });
          if (!page.size) break;
          dead.push(...[...page.keys()].filter((key) => key < prefix + oldest));
          if (page.size < 200) break;
          start = ([...page.keys()].pop() as string) + "\u0000";
        }
      }
      if (dead.length) await this.ctx.storage.delete(dead);
      await compactFreeCallRows(this.ctx.storage, day);
      await compactCreditCalls(this.ctx.storage, `${oldest}T00:00:00.000Z`);
      await this.ctx.storage.put("compact:last", day);
    } catch (err) { noteWriteError(err); }
  }

  /**
   * Stored rows plus the unwritten counts, without writing: a failed write resets the object and fails every
   * request in flight, so reads must work while the daily write allowance is used up.
   */
  private async listMerged<T>(options: DurableObjectListOptions & { prefix: string }): Promise<Map<string, T>> {
    const stored = await this.ctx.storage.list<Counts>(options);
    const keys = new Set(stored.keys());
    for (const key of this.pending.keys()) if (key.startsWith(options.prefix) && (!options.start || key >= options.start) && (!options.end || key < options.end)) keys.add(key);
    const sorted = [...keys].sort();
    if (options.reverse) sorted.reverse();
    return new Map(sorted.slice(0, options.limit ?? sorted.length).map((key) => {
      const row = structuredClone(stored.get(key) ?? {});
      const extra = this.pending.get(key);
      if (extra) addCounts(row, bounded(key, row, extra), capFor(key), key.startsWith("callers:"));
      return [key, row as T];
    }));
  }

  async recordSettlement(record: SettlementRecord): Promise<boolean> {
    return saveSettlement(this.ctx.storage, record);
  }

  async revenueSummary(includeBreakdown = false) {
    return { ...await ledgerSummary(this.ctx.storage, includeBreakdown), funnel: await funnelSummary(this.ctx.storage, (o) => this.listMerged({ ...o, prefix: o.prefix ?? "" })) };
  }

  async recordFunnel(event: FunnelEvent) {
    if (!COUNTED_ONLY.has(event.stage)) return saveFunnel(this.ctx.storage, event);
    this.addFunnel(event);
    await this.schedule();
  }

  private addFunnel(event: FunnelEvent) {
    assertFunnelEvent(event);
    this.add(`funnel:day:${event.at.slice(0, 10)}`, { [funnelLabel(event)]: 1 });
  }

  /** One call for an isolate's batch of counter updates (lib/metrics-batch.ts); a bad item is skipped. */
  async ingest(batch: MetricsBatch) {
    for (const [path, outcome, revenueUsdMicros, caller] of batch.bumps ?? []) this.addBump(path, outcome, revenueUsdMicros, caller);
    for (const event of batch.funnel ?? []) {
      if (!COUNTED_ONLY.has(event.stage)) { await saveFunnel(this.ctx.storage, event).catch(() => {}); continue; }
      try { this.addFunnel(event); } catch { console.error("metrics: invalid funnel event in batch"); }
    }
    for (const [client, mode] of batch.mcp ?? []) this.addMcpClient(client, mode);
    await this.schedule();
  }

  // Card credits. Called only on the instance named "credits" (see lib/credit-routes.ts).
  async issueCredits(grant: Parameters<typeof issueCredits>[1]) { return issueCredits(this.ctx.storage, grant); }
  async creditSession(sessionId: string) { return creditSession(this.ctx.storage, sessionId); }
  async reserveRecoveryEmail(sessionId: string, email: string) { return reserveRecoveryEmail(this.ctx.storage, sessionId, email); }
  async finishRecoveryEmail(sessionId: string, sent: boolean) { return finishRecoveryEmail(this.ctx.storage, sessionId, sent); }
  async grantPlanInvoices(keyHash: string, subscriptionId: string, invoiceIds: string[]) { return grantPlanInvoices(this.ctx.storage, keyHash, subscriptionId, invoiceIds); }
  async grantSubscriptionInvoice(subscriptionId: string, invoiceId: string) { return grantSubscriptionInvoice(this.ctx.storage, subscriptionId, invoiceId); }
  async spendCredits(keyHash: string, micros: number, freeMonth?: string, operationId?: string) { return spendCredits(this.ctx.storage, keyHash, micros, freeMonth, operationId); }
  async finishCreditCall(operationId: string, outcome: "succeeded" | "failed", source?: "operator", recipe?: "weather-alerts" | "screen-urls", result?: string) { return finishCreditCall(this.ctx.storage, operationId, outcome, source, recipe, result); }
  async creditCallStatus(operationId: string) { return creditCallStatus(this.ctx.storage, operationId); }
  async listPendingCreditCalls(cursor?: string) { return listPendingCreditCalls(this.ctx.storage, cursor); }
  async refundCredits(keyHash: string, micros: number, freeCall = false) { return refundCredits(this.ctx.storage, keyHash, micros, freeCall); }
  async rebateCredits(keyHash: string, micros: number) { return rebateCredits(this.ctx.storage, keyHash, micros); }
  async issueFreeKey(grant: Parameters<typeof issueFreeKey>[1]) { return issueFreeKey(this.ctx.storage, grant); }
  async creditBalance(keyHash: string) { return creditBalance(this.ctx.storage, keyHash); }
  async creditSummary() { return creditSummary(this.ctx.storage); }
  async rotateKey(oldHash: string, newKey: string, newHash: string) { return rotateKey(this.ctx.storage, oldHash, newKey, newHash); }
  // OAuth sign-in records (clients, codes, hashed tokens); see lib/oauth.ts. Expiry is checked by the caller.
  async oauthGet(key: string): Promise<unknown> { return (await this.ctx.storage.get(`oauth:${key}`)) ?? null; }
  async oauthPut(key: string, value: unknown) { await this.ctx.storage.put(`oauth:${key}`, value); }
  /** A code or a hashed token: stored with its expiry and removed once it has passed (lib/oauth-clients.ts). */
  async oauthPutExpiring(key: string, value: unknown, expiresAt: number) { await putExpiring(this.ctx.storage, `oauth:${key}`, value, expiresAt, Date.now()); }
  async oauthTake(key: string): Promise<unknown> {
    return this.ctx.storage.transaction(async (txn) => {
      const value = await txn.get(`oauth:${key}`);
      if (value !== undefined) await txn.delete(`oauth:${key}`);
      return value ?? null;
    });
  }
  // OAuth client registrations with a daily limit per address and an expiry while unused (lib/oauth-clients.ts). Called on "credits".
  async oauthRegisterClient(registration: ClientRegistration) { return registerClient(this.ctx.storage, registration); }
  async oauthClientUsed(clientId: string) { return markClientUsed(this.ctx.storage, clientId); }
  // The exact daily count of a metered upstream, with the share for unpaid use (lib/capacity-count.ts). Called on
  // "global". While the day's write allowance is used up a write would reset this object and fail the requests in
  // flight, so it refuses at once and the caller falls back to its approximate count (lib/daily-cap.ts).
  async capacityTake(kind: string, day: string, cap: number, unpaidCap: number | null) {
    if (writesBlocked()) throw new Error("capacity: writes are blocked until 00:00 UTC");
    return takeCapacity(this.ctx.storage, kind, day, cap, unpaidCap);
  }
  async capacityGiveBack(kind: string, day: string, unpaid: boolean) {
    if (writesBlocked()) return;
    return giveBackCapacity(this.ctx.storage, kind, day, unpaid);
  }
  async capacityUsed(kind: string, day: string) { return readCapacity(this.ctx.storage, kind, day); }
  // MPP replay state for per-call Tempo payments (lib/mpp-tempo.ts), shared by every isolate. Called on "global".
  async mppGet(key: string): Promise<unknown> { return (await this.ctx.storage.get(`mpp:${key}`)) ?? null; }
  async mppPut(key: string, value: unknown) { await this.ctx.storage.put(`mpp:${key}`, value); }
  async mppDelete(key: string) { await this.ctx.storage.delete(`mpp:${key}`); }
  async mppClaim(key: string, expires: number) { return claimReplay(this.ctx.storage, key, expires); }
  async mppSwap(key: string, expected: string, next: { value: unknown } | null) { return swapReplay(this.ctx.storage, key, expected, next); }
  // `charge` (lib/free-budget.ts): the call's worst case for the day's budget of all free work; omitted, a free tool
  // call; null charges nothing (the issue gate). Called on "credits".
  async takeFreeCall(caller: string, day: string, limit?: number, charge?: FreeCharge | null, browser?: boolean) { return takeFreeCall(this.ctx.storage, caller, day, limit, charge, browser); }
  async refundFreeCall(caller: string, day: string, charge?: FreeCharge | null, browser?: boolean) { return refundFreeCall(this.ctx.storage, caller, day, charge, browser); }
  async freeTrialStatus(caller: string, day: string, limit?: number, browser?: boolean) { return readFreeTrialState(this.ctx.storage, caller, day, limit, browser); }
  // The day's budget for all free work, for free paths that have no counter of their own here. Called on "credits".
  async freeBudgetTake(day: string, kind: string, units: number) { return takeFreeBudgetIn(this.ctx.storage, day, kind, units); }
  async freeBudgetGiveBack(day: string, kind: string, units: number) { return giveBackFreeBudgetIn(this.ctx.storage, day, kind, units); }
  // Free MCP calls counted per connection (lib/free-sessions.ts). Called on "credits".
  async freeSessionSecret() { return freeSessionSecret(this.ctx.storage); }
  async takeSessionFreeCall(session: string, address: string, day: string, limit?: number) { return takeSessionFreeCall(this.ctx.storage, session, address, day, limit); }
  async takeDailyCall(caller: string, day: string, perCaller: number, total: number) { return takeDailyCall(this.ctx.storage, caller, day, perCaller, total); }
  async refundDailyCall(caller: string, day: string) { return refundDailyCall(this.ctx.storage, caller, day); }

  async reserveCheckoutAmount(reservation: AmountReservation): Promise<boolean> {
    return reserveAmount(this.ctx.storage, reservation);
  }

  async claimCheckoutPayment(claim: TransferClaim): Promise<boolean> {
    return claimTransfer(this.ctx.storage, claim);
  }

  async bump(path: string, outcome: Outcome, revenueUsdMicros?: number, caller?: string): Promise<void> {
    this.addBump(path, outcome, revenueUsdMicros, caller);
    // A paid call is rare and is the count that matters: write it now, with whatever else is buffered.
    if (outcome === "paid" && !writesBlocked()) {
      try { await this.flush(); return; } catch { /* stays buffered; the alarm retries */ }
    }
    await this.schedule();
  }

  private addBump(path: string, outcome: Outcome, revenueUsdMicros?: number, caller?: string) {
    if (typeof path !== "string" || typeof outcome !== "string") return;
    if (path.startsWith(FAILURE_PREFIX)) return this.add(`errors:${today()}`, { [path.slice(FAILURE_PREFIX.length).slice(0, 160)]: 1 });
    const paid = outcome === "paid" && revenueUsdMicros !== undefined && Number.isSafeInteger(revenueUsdMicros) && revenueUsdMicros > 0;
    this.add(`day:${today()}`, { [path]: { [outcome]: 1, revenueUsdMicros: paid ? revenueUsdMicros : 0, trackedPaidCalls: paid ? 1 : 0 } });
    if (caller) this.add(`callers:${today()}`, { [caller]: { [outcome]: 1 } });
    if (SERVED.includes(outcome)) this.pendingLast.set(path, new Date().toISOString());
  }

  /** Per-path reliability over the last STATUS_DAYS days: executed calls only, never unpaid quotes. */
  async status(paths: readonly string[]) {
    const nowDay = today();
    const start = windowStart(nowDay, STATUS_DAYS);
    const end = `${nowDay}\uffff`;
    const dayRows = await this.listMerged<Day>({ prefix: "day:", start: `day:${start}`, end: `day:${end}`, reverse: true, limit: STATUS_DAYS });
    const days = [...dayRows.values()];
    // Recent window (11 Nov 2026): the newest RECENT_DAYS UTC days, today included. One incident day (7 Nov) kept the
    // 7-day rate of most tools at 20-40% for a week while every later day was above 98%. Both figures are shown; the
    // 7-day fields keep their meaning, so readers that already parse them see no change.
    const recentStart = windowStart(nowDay, RECENT_DAYS);
    const recentDays = [...dayRows].filter(([key]) => key.slice(4) >= recentStart).map(([, day]) => day);
    const last = await this.ctx.storage.list<string>({ prefix: "last:" });
    // Failure reasons ("<path> <status> <message without the caller's input>"), summed over the same days.
    const reasons = new Map<string, Map<string, number>>();
    for (const day of (await this.listMerged<Record<string, number>>({ prefix: "errors:", start: `errors:${start}`, end: `errors:${end}`, reverse: true, limit: STATUS_DAYS })).values()) {
      for (const [key, n] of Object.entries(day)) {
        const at = key.indexOf(" ");
        if (at < 1) continue;
        const byReason = reasons.get(key.slice(0, at)) ?? new Map<string, number>();
        byReason.set(key.slice(at + 1), (byReason.get(key.slice(at + 1)) ?? 0) + n);
        reasons.set(key.slice(0, at), byReason);
      }
    }
    // Payment attempts that never settled over the same days (lib/funnel.ts stages): the wider number the
    // revenue funnel calls "failed". It counts a payment we refused or could not verify, and a retry whose
    // first pass was not counted, so it is always at least the paid-failure count. 6 Dec 2026: the same week
    // read 35 on /revenue's funnel and 9 on this page's paid-failure tile and neither page said which was
    // which, so both numbers live here with their definitions (status-page.ts).
    let attempts = 0, settlements = 0;
    for (const day of (await this.listMerged<Record<string, number>>({ prefix: "funnel:day:", start: `funnel:day:${start}`, end: `funnel:day:${end}`, reverse: true, limit: STATUS_DAYS })).values()) {
      for (const [label, n] of Object.entries(day)) {
        if (label.endsWith(":attempt")) attempts += n;
        else if (label.endsWith(":settled")) settlements += n;
      }
    }
    const unsettledAttempts = Math.max(0, attempts - settlements);
    const rows = paths.map((path) => {
      let served = 0, serverErrors = 0, buyerErrors = 0, paidFailures = 0;
      for (const day of days) {
        const row = day[path] ?? {};
        served += SERVED.reduce((n, o) => n + (row[o] ?? 0), 0);
        serverErrors += row.errored ?? 0;
        buyerErrors += (row.failed ?? 0) + (row.paidfailed ?? 0);
        paidFailures += row.paidfailed ?? 0;
      }
      const ran = served + serverErrors;
      let recentServed = 0, recentErrors = 0;
      for (const day of recentDays) {
        const row = day[path] ?? {};
        recentServed += SERVED.reduce((n, o) => n + (row[o] ?? 0), 0);
        recentErrors += row.errored ?? 0;
      }
      const recent = { days: RECENT_DAYS, served: recentServed, serverErrors: recentErrors, successRate: rate(recentServed, recentErrors) };
      const counted = [...(reasons.get(path) ?? [])].sort((a, b) => b[1] - a[1]);
      // Six, not three (7 Nov 2026): /extract's top three explained 56 of its 328 refused calls in a week.
      const topOf = (refused: boolean) => counted.filter(([reason]) => reason.startsWith(`${REFUSED_PAYMENT} `) === refused).slice(0, 6).map(([reason, count]) => ({ reason, count }));
      const top = topOf(false), refusals = topOf(true);
      return { path, served, serverErrors, buyerErrors, ...(paidFailures ? { paidFailures } : {}), successRate: ran ? Math.round((served / ran) * 1000) / 1000 : null, recent, lastSuccessAt: this.pendingLast.get(path) ?? last.get(`last:${path}`) ?? null, ...(top.length ? { topFailures: top } : {}), ...(refusals.length ? { paymentRefusals: refusals } : {}) };
    });
    const served = rows.reduce((n, r) => n + r.served, 0), serverErrors = rows.reduce((n, r) => n + r.serverErrors, 0), paidFailures = rows.reduce((n, r) => n + (r.paidFailures ?? 0), 0);
    // Per day (11 Nov 2026): one bad hour that monitors hammered (7 Nov: 4,800 errors in two hours) made the week read 54%
    // while six of its seven days were above 98%. The week's figure counts calls; these rows show which day they fell on.
    const known = new Set(paths);
    const byDay = [...dayRows].map(([key, day]) => {
      let ok = 0, errors = 0, failed = 0;
      for (const [path, row] of Object.entries(day)) { if (!known.has(path)) continue; ok += SERVED.reduce((n, o) => n + (row[o] ?? 0), 0); errors += row.errored ?? 0; failed += row.paidfailed ?? 0; }
      return { day: key.slice("day:".length), served: ok, serverErrors: errors, ...(failed ? { paidFailures: failed } : {}), successRate: ok + errors ? Math.round((ok / (ok + errors)) * 1000) / 1000 : null };
    }).sort((a, b) => (a.day < b.day ? 1 : -1));
    const rated = byDay.map((d) => d.successRate).filter((r): r is number => r !== null).sort((a, b) => a - b);
    const recentServed = rows.reduce((n, r) => n + r.recent.served, 0), recentErrors = rows.reduce((n, r) => n + r.recent.serverErrors, 0);
    return {
      windowDays: STATUS_DAYS, served, serverErrors, ...(paidFailures ? { paidFailures } : {}), ...(unsettledAttempts ? { unsettledAttempts } : {}), successRate: served + serverErrors ? Math.round((served / (served + serverErrors)) * 1000) / 1000 : null,
      recent: { days: RECENT_DAYS, served: recentServed, serverErrors: recentErrors, successRate: rate(recentServed, recentErrors) },
      coverage: { sinceUtc: start, throughUtc: nowDay, observedDays: byDay.length, missingDays: STATUS_DAYS - byDay.length,
        recentObservedDays: recentDays.length, recentMissingDays: RECENT_DAYS - recentDays.length,
        note: "Missing rows are unknown, not zero traffic. Present rows may also be incomplete due to buffering or write failures." },
      medianDailySuccessRate: rated.length ? rated[rated.length >> 1] : null, daysAt99: rated.filter((r) => r >= 0.99).length, byDay, tools: rows,
    };
  }

  /** One MCP connection (initialize) by client name and how it connected: open, key or account. */
  async bumpMcpClient(client: string, mode: "open" | "key" | "account"): Promise<void> {
    this.addMcpClient(client, mode);
    await this.schedule();
  }

  private addMcpClient(client: string, mode: "open" | "key" | "account") {
    if (typeof client === "string" && typeof mode === "string") this.add(`mcpclients:${today()}`, { [client]: { [mode]: 1 } });
  }

  async mcpClients(): Promise<Record<string, McpClients>> {
    const day = today();
    const days = await this.listMerged<McpClients>({ prefix: "mcpclients:", start: `mcpclients:${windowStart(day, KEEP_DAYS)}`, end: `mcpclients:${day}\uffff`, reverse: true, limit: KEEP_DAYS });
    return Object.fromEntries([...days].map(([k, v]) => [k.slice(11), v]));
  }

  /** Requests per day by calling software (see callerFamily) and outcome, newest first. */
  async callers(): Promise<Record<string, Callers>> {
    const day = today();
    const days = await this.listMerged<Callers>({ prefix: "callers:", start: `callers:${windowStart(day, KEEP_DAYS)}`, end: `callers:${day}\uffff`, reverse: true, limit: KEEP_DAYS });
    return Object.fromEntries([...days].map(([k, v]) => [k.slice(8), v]));
  }

  async report(): Promise<Record<string, Day>> {
    const day = today();
    const days = await this.listMerged<Day>({ prefix: "day:", start: `day:${windowStart(day, KEEP_DAYS)}`, end: `day:${day}\uffff`, reverse: true, limit: KEEP_DAYS });
    return Object.fromEntries([...days].map(([k, v]) => [k.slice(4), v]));
  }
}
