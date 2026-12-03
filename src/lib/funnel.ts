import { keylessPath } from "./url-keys";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Env } from "./env";
import { canBatch, queueBatched } from "./metrics-batch";
import { boundedFamily } from "./caller";

// A payment attempt that never reached the facilitator ends in one of the refused_* stages: wrong amount or
// recipient, a network we do not accept, or a header we could not read. facilitator_unavailable means the
// facilitator itself could not be reached, so the buyer was told to retry and was not charged.
// free_exhausted marks a caller who asked for a free call after using them all: the moment they are asked to pay.
// free_exhausted_by counts the same moment at /caller/<software family>: on 31 Oct about 1,800 a day were machine traffic.
// beacon counts a step a person took on one of our sites (lib/beacon.ts), at /beacon/<site>/<event>: page view, a play,
// a trial start, a click on a plan or a Stripe link. It is the human half of the funnel, readable in /revenue.
export const STAGES = ["visit", "quote", "attempt", "verified", "verification_failed", "settled", "settlement_failed", "completed", "execution_failed", "free_call", "free_exhausted", "free_exhausted_by", "credits_call", "credits_bought", "free_key_call", "free_key_issued", "refused_amount", "refused_network", "refused_format", "facilitator_unavailable", "page_view", "referral", "discovery_read", "beacon"] as const;
export type FunnelStage = typeof STAGES[number];
export interface FunnelEvent {
  storefront?: string; entryRequestId?: string;
  requestId: string; path: string; transport: "http" | "mcp";
  source?: string; stage: FunnelStage; at: string;
}
const toolStorefronts = new Set(["www.glyphtools.com", "agent-data-tools.revmesh2074.workers.dev", "tools.funwords.eu", "lex.funwords.eu",
  "defi-yields.revmesh2074.workers.dev", "prediction-markets.revmesh2074.workers.dev"]);
export const toolStorefront = (host?: string) => host && toolStorefronts.has(host) ? host : undefined;

interface Trace {
  storefront?: string;
  entryRequestId?: string;
  requestId: string; path: string; transport: "http" | "mcp"; source?: string;
  emit: (event: FunnelEvent) => void; stages: Set<FunnelStage>;
}
const traces = new AsyncLocalStorage<Trace>();
export const activeTrace = () => traces.getStore();
export const safeSource = (source?: string | null) => source && /^[a-z0-9_-]{1,40}$/.test(source) ? source : undefined;

export function withRequestTrace<T>(env: Env, path: string, source: string | null, waitUntil: (p: Promise<unknown>) => void, callback: () => T, host?: string): T {
  // The path is counted: an MCP connector address never brings its key along (lib/url-keys.ts).
  const parent = activeTrace();
  const storefront = toolStorefront(host);
  const entryRequestId = storefront && parent?.storefront === storefront ? parent.entryRequestId ?? parent.requestId : undefined;
  const trace: Trace = { storefront, entryRequestId, requestId: crypto.randomUUID(), path: keylessPath(path), transport: "http", source: safeSource(source), stages: new Set(), emit(event) {
    if (!env.METRICS) return;
    try {
      const stub = env.METRICS.get(env.METRICS.idFromName("global"));
      // Counted-only stages ride the isolate's batch; payment stages are recorded at once.
      if (COUNTED_ONLY.has(event.stage) && canBatch(stub)) return queueBatched(stub, waitUntil, (b) => b.funnel.push(event));
      waitUntil(stub.recordFunnel(event).catch(() => console.error("funnel: recording failed")));
    }
    catch { console.error("funnel: recording unavailable"); }
  } };
  return traces.run(trace, callback);
}

export function withToolTrace<T>(path: string, callback: () => T): T {
  const parent = activeTrace();
  if (!parent) return callback();
  return traces.run({ ...parent, requestId: crypto.randomUUID(), path, transport: "mcp", stages: new Set() }, callback);
}

/** Marks a stage once per request; `path` overrides the request path (used for /from/<referrer family>). */
export function markStage(stage: FunnelStage, path?: string) {
  const trace = activeTrace();
  if (!trace || trace.stages.has(stage)) return;
  trace.stages.add(stage);
  // /read/<software> and /caller/<software> carry a name the caller chose (its User-Agent token): the number of
  // different names is bounded before it becomes a key of the day's counter row (21 Nov 2026; lib/caller.ts).
  const labelled = path === undefined ? null : /^\/(read|caller)\/(.+)$/.exec(path);
  if (labelled) path = `/${labelled[1]}/${boundedFamily(labelled[2])}`;
  trace.emit({ ...(trace.storefront ? { storefront: trace.storefront } : {}), ...(trace.entryRequestId ? { entryRequestId: trace.entryRequestId } : {}),
    requestId: trace.requestId, path: path ?? trace.path, transport: trace.transport,
    ...(trace.source ? { source: trace.source } : {}), stage, at: new Date().toISOString() });
}

// High-volume stages are only counted per day (buffered in the Metrics object, see metrics.ts): one stored row
// per request for crawler quotes used up the free Durable Objects write allowance (100,000 rows a day) on 20 Oct.
// Payment stages keep their per-request evidence row.
export const COUNTED_ONLY: ReadonlySet<FunnelStage> = new Set(["visit", "quote", "free_call", "free_exhausted", "free_exhausted_by", "credits_call", "free_key_call", "page_view", "referral", "discovery_read", "beacon"]);
export const funnelLabel = (event: FunnelEvent) => `${event.transport}:${event.path}:${event.stage}`;

export function assertFunnelEvent(event: FunnelEvent) {
  if (!/^[0-9a-f-]{36}$/.test(event.requestId) || !STAGES.includes(event.stage) ||
      !/^\/[a-zA-Z0-9/.-]{0,80}$/.test(event.path) || !["http", "mcp"].includes(event.transport) ||
      (event.source !== undefined && safeSource(event.source) !== event.source) || !Number.isFinite(Date.parse(event.at))) throw new Error("invalid funnel event");
}

/** Minimal request evidence only; no input URLs, signatures, page content or keys. */
export async function saveFunnel(storage: DurableObjectStorage, event: FunnelEvent) {
  assertFunnelEvent(event);
  // Copy only allowlisted fields, even on an internal RPC call.
  const clean = { ...(toolStorefront(event.storefront) ? { storefront: event.storefront } : {}),
    ...(event.entryRequestId && /^[0-9a-f-]{36}$/.test(event.entryRequestId) ? { entryRequestId: event.entryRequestId } : {}),
    requestId: event.requestId, path: event.path, transport: event.transport,
    source: safeSource(event.source), stage: event.stage, at: event.at };
  const day = event.at.slice(0, 10);
  await storage.transaction(async txn => {
    const key = `funnel:event:${day}:${event.requestId}`;
    const previous = await txn.get<Partial<Record<FunnelStage, FunnelEvent>>>(key) ?? {};
    if (previous[event.stage]) return;
    previous[event.stage] = clean;
    const dayKey = `funnel:day:${day}`;
    const counts = await txn.get<Record<string, number>>(dayKey) ?? {};
    const label = funnelLabel(event);
    counts[label] = (counts[label] ?? 0) + 1;
    await txn.put(key, previous); await txn.put(dayKey, counts);
  });
  // Bounded opportunistic retention cleanup; no timer or scheduled agent run.
  const cutoff = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const old = await storage.list({ prefix: "funnel:event:", end: `funnel:event:${cutoff}`, limit: 100 });
  if (old.size) await storage.delete([...old.keys()]);
}

/** `list` defaults to storage.list; the Metrics object passes one that adds its unwritten counts. */
export async function funnelSummary(storage: DurableObjectStorage, list: (options: DurableObjectListOptions) => Promise<Map<string, Record<string, number>>> = (o) => storage.list(o)) {
  const from = new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);
  const days = await list({ prefix: "funnel:day:", start: `funnel:day:${from}` });
  return { sinceUtc: from, days: Object.fromEntries([...days].map(([k, v]) => [k.slice(11), v])),
    note: "Missing day rows are unknown, not zero; present rows can be incomplete due to buffering or write failures. Visits include machine discovery, bots and operator checks. Stages count events, not unique people or customer conversion. Free calls and quotes are not demand. Completed means a result was prepared after settlement, not that the buyer received it. Source tags are untrusted. Tests and unidentified self-payments cannot be excluded from these counters." };
}

/** Pages a person reads before buying: home, tool index, tool pages, task guides and the card-credit pages. */
export const isHumanPage = (path: string) => path === "/" || path === "/start" || /^\/(es|de|fr)\/$/.test(path) || path === "/docs" || path === "/agents" || path === "/tools" || path === "/app" || path === "/transcribe-pro" || path === "/pricing" || path === "/alternatives/elevenlabs" || /^\/tools\/[a-z0-9-]{1,60}$/.test(path) || /^\/guides\/[a-z0-9-]{1,80}$/.test(path) || path === "/credits" || path === "/credits/claim" || /^\/[a-z0-9-]{3,60}-api$/.test(path) || /^\/(vat-number-check|company-register)(\/[a-z-]{4,20})?$/.test(path);

const REFERRER_FAMILIES: [RegExp, string][] = [
  [/(^|\.)google\./, "google"], [/(^|\.)bing\.com$/, "bing"], [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, "chatgpt"], [/(^|\.)claude\.ai$|(^|\.)anthropic\.com$/, "claude"],
  [/(^|\.)perplexity\.ai$/, "perplexity"], [/(^|\.)github\.com$/, "github"], [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)ycombinator\.com$/, "hackernews"], [/(^|\.)glama\.ai$/, "glama"], [/(^|\.)mcp\.so$/, "mcpso"],
  [/(^|\.)x402scan\.com$/, "x402scan"], [/(^|\.)zero\.xyz$/, "zero"], [/(^|\.)yandex\./, "yandex"],
];

/** Where a page visit came from, as a family name only (no URL, path or query is kept). */
export function referrerFamily(referer: string | undefined, ownHost: string): string {
  if (!referer) return "direct";
  let host: string;
  try { host = new URL(referer).hostname.toLowerCase(); } catch { return "other"; }
  if (host === ownHost) return "internal";
  return REFERRER_FAMILIES.find(([pattern]) => pattern.test(host))?.[1] ?? "other";
}

/** The machine-readable catalogs agents and directories read before buying (a subset of the discovery visits). */
export const isCatalogFile = (path: string) => ["/llms.txt", "/openapi.json", "/.well-known/x402", "/.well-known/x402.json", "/discovery/resources", "/.well-known/mcp/server-card.json", "/.well-known/mcp.json", "/.well-known/mcp", "/.well-known/ai-plugin.json", "/llms-full.txt", "/.well-known/api-catalog"].includes(path);

/** Successful reads of published buying resources; no identity or cross-request tracking. */
export function isDiscoveryVisit(method: string, path: string, status: number): boolean {
  if (method !== "GET" || status < 200 || status >= 300) return false;
  // Every SKILL.md we actually serve (src/index.ts): the primary catalog skill and the reader skill, at both the
  // repository path and the .well-known/agent-skills path, plus both index files. These are the files an agent reads
  // before installing; omitting the primary skill hid the main discovery funnel from /revenue and /metrics.
  if (["/skills/index.json", "/.well-known/agent-skills/index.json",
    "/skills/agent-data-tools/SKILL.md", "/.well-known/agent-skills/agent-data-tools/SKILL.md",
    "/skills/spellzcode-x402-reader/SKILL.md", "/.well-known/agent-skills/spellzcode-x402-reader/SKILL.md"].includes(path)) return true;
  if (["/", "/llms.txt", "/openapi.json", "/.well-known/x402", "/.well-known/x402.json", "/discovery/resources", "/.well-known/api-catalog", "/.well-known/mcp/server-card.json", "/examples/extract/", "/examples/extract/manifest.json", "/examples/sitemap/", "/examples/sitemap/manifest.json", "/examples/sitemap/result.json", "/examples/sitemap/source.xml", "/examples/sitemap/index.xml"].includes(path)) return true;
  if (/^\/guides\/(web-reading|bitcoin-fees|dependency-audit|sitemap|local-mcp)(\.md)?$/.test(path)) return true;
  if (/^\/clients\/reader\/\d+\.\d+\.\d+\/(reader-client\.mjs(?:\.sha256)?|reader-mcp\.mjs(?:\.sha256)?|SHA256SUMS)$/.test(path)) return true;
  return /^\/examples\/extract\/(technical-guide|short-article|long-document|section-result)\.json$/.test(path);
}
