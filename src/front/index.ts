/**
 * Quote front (19 Nov 2026, owner: "Yes, build it"), step 3: the small Worker that answers unpaid quotes.
 *
 * Why: routers probe each listing with an unpaid request and count anything slower than ~1.5 s as a failure (Mercator),
 * and our full Worker is a 15 MB bundle whose cold isolates take 0.7-3 s. This Worker is under 1 MB: it starts in
 * milliseconds and answers a repeated unpaid quote from KV, with fresh MPP challenges, without waking the core.
 *
 * What it answers itself: a GET from a program (not a browser) with no payment, key, cookie or free-call request, for a
 * URL whose exact quote the core gave before in this release. The stored quote is the core's own answer, byte for byte
 * (status, headers, PAYMENT-REQUIRED, body); only the MPP challenges are minted fresh (src/front/challenges.ts), because
 * a challenge pays once. Everything else, and anything in doubt, is passed to the core unchanged (service binding CORE).
 *
 * Release safety: the core stamps every answer with X-Quote-Release (its quote fingerprint: version plus payment
 * settings). A stored quote carries the fingerprint it was made under and is used only while that is the current one,
 * which the front learns from the core's answers and keeps in KV (`q:release`). A deploy of the core therefore retires
 * every stored quote as soon as any request reaches the new core.
 */
import { WorkerEntrypoint } from "cloudflare:workers";
import { challengeSecretHex, mintChallenge, termsOf, type MppMethod, type MppTerms } from "./challenges";
import { splitChallenges } from "./template";
import { callerFamily } from "../lib/caller";
import { canBatch, queueBatched } from "../lib/metrics-batch";

// A Worker module may export only handlers: helpers stay module-private (workerd refuses other exports).

export interface FrontEnv {
  CORE: { fetch(request: Request): Promise<Response> };
  QUOTES: KVNamespace;
  MPP_SECRET_KEY?: string;
  CDP_API_KEY_SECRET?: string;
  /** "off" passes every request to the core (the first rollback step: a config deploy, no code change). */
  FRONT?: string;
  /** Flood guard (wrangler.front.jsonc `ratelimits`): requests per address and minute, counted per Cloudflare location. */
  FLOOD?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** The core's Metrics object (wrangler.front.jsonc `script_name`): quotes the front answers itself are counted there. */
  METRICS?: DurableObjectNamespace;
}

/**
 * Counts a quote the front answered itself (21 Nov 2026). Until then /metrics, /metrics/callers and the funnel's
 * "quote" stage counted only the quotes that reached the core, so every repeated probe answered here was invisible and
 * quote-to-payment conversion per caller could not be measured. The count is the core's own: "challenged" for the path
 * and caller software family, plus one funnel "quote" event, sent in the same per-isolate batch the core uses (one
 * Metrics call per 10 seconds or 500 items per isolate, no per-request write). Counting never delays or fails an answer.
 */
function countHit(env: FrontEnv, ctx: ExecutionContext, url: URL, request: Request) {
  if (!env.METRICS) return;
  try {
    const stub = env.METRICS.get(env.METRICS.idFromName("global"));
    if (!canBatch(stub)) return;
    const path = url.pathname, caller = callerFamily(request.headers.get("user-agent") ?? undefined);
    queueBatched(stub, (p) => ctx.waitUntil(p), (b) => {
      b.bumps.push([path, "challenged", undefined, caller]);
      if (/^\/[a-zA-Z0-9/.-]{0,80}$/.test(path)) b.funnel.push({ requestId: crypto.randomUUID(), path, transport: "http", stage: "quote", at: new Date().toISOString() });
    });
  } catch {
    // Counting is a report only.
  }
}

/**
 * Flood guard (21 Nov 2026, safety audit): nothing limited how fast one address could ask, and every request is billed.
 * The limit is far above any caller measured so far (the busiest directory monitor sent about 86 requests a minute on
 * average on 19 Nov), so a monitor's sweep of the whole catalogue and a router's paid burst pass. One address and
 * Cloudflare location above it gets 429 with Retry-After until the minute ends; nothing reaches KV or the core.
 * An IPv6 caller is counted as its /64. The guard never fails a request: with no binding, no address, or an error in
 * the limiter, the request goes on as before.
 */
async function flooded(request: Request, env: FrontEnv): Promise<boolean> {
  if (!env.FLOOD) return false;
  const ip = (request.headers.get("cf-connecting-ip") ?? "").trim().toLowerCase();
  if (!ip) return false;
  let key = ip;
  if (ip.includes(":")) {
    const [head = "", tail = ""] = ip.split("::");
    const h = head ? head.split(":").filter(Boolean) : [];
    const t = tail ? tail.split(":").filter(Boolean) : [];
    key = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t].slice(0, 4).join(":");
  }
  try {
    return !(await env.FLOOD.limit({ key })).success;
  } catch {
    return false;
  }
}

const TOO_MANY = JSON.stringify({ error: "too many requests from this network address in one minute; slow down and retry. Nothing was charged.", code: "RATE_LIMITED" });

/** A quote as the core gave it, minus what belongs to one answer. */
export interface StoredQuote { v: 1; release: string; status: number; headers: [string, string][]; body: string; mpp: MppTerms[] }

const RELEASE_HEADER = "x-quote-release";
const RELEASE_KEY = "q:release";
const RELEASE_MEMO_MS = 60_000;
const QUOTE_TTL_SECONDS = 6 * 3600;
const MEMO_MS = 60_000;
const MEMO_MAX = 2000;
const WRITES_PER_ISOLATE_HOUR = 300;

/** Headers that belong to one answer, never stored (www-authenticate is rebuilt from the terms). */
const PER_ANSWER = new Set(["www-authenticate", "x-request-id", "date", "content-length", "set-cookie", "x-quote-cache", "cf-ray", "report-to", "nel", "server", "alt-svc", RELEASE_HEADER,
  // Encoding is negotiated per client by the runtime; a stored "br" would be sent to a client that never accepted it.
  "content-encoding", "transfer-encoding"]);
const CREDENTIAL_HEADERS = ["payment-signature", "x-payment", "authorization", "x-api-key", "x-rapidapi-proxy-secret", "x-fluxa-proxy-secret", "x-orthogonal-proxy-secret", "cookie", "origin"];
const CONTROL_PARAMS = ["trial", "sample", "api_key", "apikey", "key"];
/** Paths that are never a tool quote; they go straight to the core without a KV read. */
const NEVER = /^\/(?:$|mcp|v1\/|\.well-known|tools|credits|account|guides|discovery|openapi|llms|sitemap|robots|favicon|og|metrics|revenue|status|health|e$|app|docs|from\/)/;
/**
 * Paid tools whose path starts with one of the NEVER prefixes (21 Nov 2026). The prefixes are meant for /sitemap.xml,
 * /robots.txt, /openapi.json and the /mcp servers, but they also caught these four tools, so every probe of their
 * listings woke the core. tests/quote-front-worker.test.cjs fails when a catalogue path is caught and not listed here.
 */
const TOOLS_UNDER_NEVER = new Set(["/sitemap", "/robots", "/openapi/summary", "/mcp/inspect"]);
/**
 * The only path spelling a quote is stored or looked up for (21 Nov 2026, safety audit). Until now "/btc-%66ees" was a
 * key of its own, stored on its first miss, so anyone could fill KV and use up the write allowance with spellings of
 * one tool. A catalogue path is lower-case letters, digits, "-", "_" and "." in segments divided by single slashes.
 * Anything else ("/BTC-FEES", "/btc-fees/", "//weather", a percent-escape) is passed to the core, which answers it as
 * the tool where it is one: never an error here, only never a stored quote. The front does not know the catalogue, so
 * the second half of the rule is in toStored(): the core's quote must name this very path as its resource.
 */
const PLAIN_PATH = /^(?:\/[a-z0-9._-]+)+$/;

/** Whether this request may be answered from a stored quote (the core's own quote-cache rules, plus Origin). */
function quotable(request: Request): URL | undefined {
  if (request.method !== "GET") return undefined;
  for (const name of CREDENTIAL_HEADERS) if (request.headers.has(name)) return undefined;
  if (/text\/html/i.test(request.headers.get("accept") ?? "") || /mozilla/i.test(request.headers.get("user-agent") ?? "")) return undefined;
  const url = new URL(request.url);
  if (NEVER.test(url.pathname) && !TOOLS_UNDER_NEVER.has(url.pathname)) return undefined;
  if (!PLAIN_PATH.test(url.pathname)) return undefined;
  for (const name of CONTROL_PARAMS) if (url.searchParams.has(name)) return undefined;
  if (url.href.length > 1500) return undefined;
  return url;
}

const quoteKey = (release: string, href: string) => `q:${release}:${href}`;

/**
 * The path the core's quote names as its resource, or undefined when PAYMENT-REQUIRED cannot be read. The core answers
 * "/weather.json" as the tool /weather and names "/weather" in the quote: that difference is how the front, which does
 * not know the catalogue, tells a tool's own address from another spelling of it.
 */
function quotedPath(paymentRequired: string): string | undefined {
  try {
    const terms = JSON.parse(atob(paymentRequired)) as { resource?: { url?: unknown } };
    return typeof terms.resource?.url === "string" ? new URL(terms.resource.url).pathname : undefined;
  } catch {
    return undefined;
  }
}

/** A stored quote from one core answer, or undefined when the answer is not a plain x402 quote for exactly this path. */
function toStored(response: Response, body: string, release: string, pathname: string): StoredQuote | undefined {
  const paymentRequired = response.headers.get("payment-required");
  if (response.status !== 402 || !paymentRequired) return undefined;
  if (response.headers.has("x-free-trial-unavailable") || response.headers.has("set-cookie")) return undefined;
  if (quotedPath(paymentRequired) !== pathname) return undefined;
  const headers: [string, string][] = [];
  response.headers.forEach((value, name) => { if (!PER_ANSWER.has(name.toLowerCase())) headers.push([name, value]); });
  const mpp: MppTerms[] = [];
  for (const raw of splitChallenges(response.headers.get("www-authenticate"))) {
    const terms = termsOf(raw);
    if (!terms) return undefined;
    mpp.push(terms);
  }
  if (body.length > 200_000) return undefined;
  return { v: 1, release, status: 402, headers, body, mpp };
}

// Per-isolate state. Memo entries are copies of KV (never authoritative); a miss always falls back to KV, then the core.
let release: { value: string | null; at: number } | undefined;
const memo = new Map<string, { quote: StoredQuote; at: number }>();
const seenMisses = new Set<string>();
const secrets = new Map<MppMethod, Promise<string>>();
let writes = { hour: 0, count: 0 };

async function currentRelease(env: FrontEnv): Promise<string | null> {
  if (release && Date.now() - release.at < RELEASE_MEMO_MS) return release.value;
  const value = await env.QUOTES.get(RELEASE_KEY);
  release = { value, at: Date.now() };
  return value;
}

function noteRelease(env: FrontEnv, ctx: ExecutionContext, seen: string | null) {
  if (!seen || release?.value === seen) return;
  release = { value: seen, at: Date.now() };
  memo.clear();
  ctx.waitUntil(env.QUOTES.put(RELEASE_KEY, seen).catch(() => {}));
}

function rootSecret(env: FrontEnv): string | undefined { return env.MPP_SECRET_KEY || env.CDP_API_KEY_SECRET || undefined; }

function secretFor(env: FrontEnv, method: MppMethod): Promise<string> {
  let s = secrets.get(method);
  if (!s) { s = challengeSecretHex(rootSecret(env)!, method); secrets.set(method, s); }
  return s;
}

async function lookup(env: FrontEnv, href: string): Promise<StoredQuote | undefined> {
  const rel = await currentRelease(env);
  if (!rel) return undefined;
  const key = quoteKey(rel, href);
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.quote;
  const quote = await env.QUOTES.get<StoredQuote>(key, "json");
  if (!quote || quote.v !== 1 || quote.release !== rel) return undefined;
  if (memo.size >= MEMO_MAX) memo.clear();
  memo.set(key, { quote, at: Date.now() });
  return quote;
}

/** The answer rebuilt from a stored quote, with fresh MPP challenges in the core's order. */
async function answerFrom(env: FrontEnv, quote: StoredQuote, url: URL): Promise<Response> {
  const headers = new Headers(quote.headers);
  for (const terms of quote.mpp) headers.append("WWW-Authenticate", mintChallenge(terms, url.host, await secretFor(env, terms.method)));
  headers.set("X-Quote-Front", "hit");
  return new Response(quote.body, { status: quote.status, headers });
}

function mayWrite(): boolean {
  const hour = Math.floor(Date.now() / 3_600_000);
  if (writes.hour !== hour) writes = { hour, count: 0 };
  return writes.count++ < WRITES_PER_ISOLATE_HOUR;
}

/**
 * A second write limit that the isolates of one Cloudflare location share (21 Nov 2026, safety audit). The limit above
 * is per isolate, so a caller who is spread over many isolates multiplies it. This count lives in the location's edge
 * cache: free, no KV or Durable Object write, and touched only when a quote is about to be stored, never per request.
 * It is approximate (two isolates can read the same count at once) and it is per location, not global: a limit over
 * all locations would need a central store written per quote, which this service does not do for unpaid traffic.
 * 2,000 an hour lets one warm-up run of the whole catalogue through. With no cache, or on any error, the write goes on.
 */
const WRITES_PER_LOCATION_HOUR = 2000;
async function locationMayWrite(): Promise<boolean> {
  try {
    const cache = edgeCache();
    if (!cache) return true;
    const key = new Request(`https://quote-front-writes.invalid/${Math.floor(Date.now() / 3_600_000)}`);
    const held = await cache.match(key);
    const count = held ? Number(await held.text()) || 0 : 0;
    if (count >= WRITES_PER_LOCATION_HOUR) return false;
    await cache.put(key, new Response(String(count + 1), { headers: { "cache-control": "max-age=3600" } }));
  } catch {
    // The count is a guard only.
  }
  return true;
}

async function store(env: FrontEnv, url: URL, response: Response, rel: string) {
  try {
    const href = url.href;
    const quote = toStored(response, await response.text(), rel, url.pathname);
    // The limits are asked last, so an answer that is not a storable quote never uses them up.
    if (!quote || !mayWrite() || !(await locationMayWrite())) return;
    await env.QUOTES.put(quoteKey(rel, href), JSON.stringify(quote), { expirationTtl: QUOTE_TTL_SECONDS });
  } catch {
    // Storing is an optimization only.
  }
}

export default {
  async fetch(request: Request, env: FrontEnv, ctx: ExecutionContext): Promise<Response> {
    if (await flooded(request, env)) return new Response(TOO_MANY, { status: 429, headers: { "Content-Type": "application/json; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" } });
    const url = env.FRONT === "off" || !rootSecret(env) ? undefined : quotable(request);
    if (url) {
      try {
        const quote = await lookup(env, url.href);
        if (quote) {
          const answer = await answerFrom(env, quote, url);
          countHit(env, ctx, url, request);
          return answer;
        }
      } catch (e) {
        console.error("quote front: stored quote unusable, asking the core", e);
      }
    }
    const response = await env.CORE.fetch(request);
    const rel = response.headers.get(RELEASE_HEADER);
    noteRelease(env, ctx, rel);
    // Store a quote only for a bare tool path or a URL asked before in this colo: a crawler's one-off URLs never reach
    // KV, while a router's repeated probe of a listing does after its second miss. The "asked before" mark lives in the
    // colo's edge cache (free, shared by its isolates): an isolate-only mark missed on the rehearsal Worker (19 Nov),
    // because consecutive requests landed on different isolates. Since 21 Nov 2026 only a plain path whose quote names
    // that same path is stored (PLAIN_PATH, toStored), within a per-isolate and a per-location write allowance.
    if (url && rel && response.status === 402) {
      const copy = response.clone();
      ctx.waitUntil((async () => {
        if (url.search !== "" && !(await askedBefore(url.href))) return;
        await store(env, url, copy, rel);
      })());
    }
    return response;
  },
};

const edgeCache = () => (typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined);

/** True when this colo saw the URL miss before (within an hour); otherwise marks it and answers false. Never throws. */
async function askedBefore(href: string): Promise<boolean> {
  if (seenMisses.has(href)) return true;
  if (seenMisses.size > 5000) seenMisses.clear();
  seenMisses.add(href);
  try {
    const cache = edgeCache();
    if (!cache) return false;
    const key = new Request(`https://quote-front-seen.invalid/${encodeURIComponent(href)}`);
    if (await cache.match(key)) return true;
    await cache.put(key, new Response("1", { headers: { "cache-control": "max-age=3600" } }));
  } catch {
    // The mark is an optimization only.
  }
  return false;
}

/**
 * The production secrets for the core (lib/front-secrets.ts in the core). Cloudflare keeps secrets with a Worker's name,
 * and this Worker keeps the name "agent-data-tools" through the cut-over, so it holds them. A named entrypoint is
 * reachable only through a service binding in this account (the core's FRONT_SECRETS); no HTTP request reaches it.
 * Returns every string setting of this Worker except its own switch FRONT: secrets added later travel too.
 */
export class Secrets extends WorkerEntrypoint<FrontEnv> {
  read(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [name, value] of Object.entries(this.env as unknown as Record<string, unknown>)) if (typeof value === "string" && name !== "FRONT") out[name] = value;
    return out;
  }
}
