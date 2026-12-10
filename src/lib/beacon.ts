// Cookieless measurement on Workers Analytics Engine (16 Nov 2026). Why: Search Console shows almost no clicks, a
// referrer header is not proof of a person, and the funnel counters live in a Durable Object with a write budget. A data
// point here is one non-blocking `writeDataPoint`: no Durable Object or KV write, nothing awaited, and nothing at all
// when the `ANALYTICS` binding is missing (tests, local runs).
//
// What a data point may hold: an event name, a path without its query, FAMILY names (referrer family, software family of
// the user agent, AI crawler name, MCP client software name), a two-letter country, a validated `src` tag and one of our
// own host names. Never an IP address, a full user agent, a full referrer, a cookie, a key, or any other query value.
//
// Four things live here, behind the one `measurement()` hook in src/index.ts:
//   1. GET /e?ev=<event>&p=<path>      the beacon pages call (also HEAD and POST, for navigator.sendBeacon). Always 204.
//   2. MCP `initialize` on any /mcp…    the client's software name and the `?src=` of the connection URL.
//   3. AI crawlers                      one point per GET of a page or discovery file by a crawler in lib/ai-crawlers.ts.
//   4. references into Stripe links    a page opened with utm_source (or src) hands it to its Stripe payment links as
//                                       client_reference_id=utm_<source>[_<medium>[_<campaign>]]; a page opened without one
//                                       tags its bare Stripe links page_<base64url of the path> (7 Dec 2026), so every link
//                                       a person can click names the page that sold it. A campaign tag wins over a page_
//                                       reference; topup_/tool_ references are never touched. Needs no binding.
// Layouts and SQL: scripts/analytics-queries.mjs.
import type { Context, MiddlewareHandler } from "hono";
import type { Env } from "./env";
import { aiCrawlerName } from "./ai-crawlers";
import { callerFamily, mcpClientName } from "./caller";
import { apiKeyFrom, pageReferenceForPage } from "./credits";
import { isCatalogFile, isHumanPage, referrerFamily, safeSource } from "./funnel";
import { canBatch, queueBatched } from "./metrics-batch";

export const BEACON_PATH = "/e";
/** Events only the Worker itself may write; a beacon that names one is answered 204 and dropped. */
export const SERVER_EVENTS: ReadonlySet<string> = new Set(["mcp_initialize", "ai_crawler", "compatibility_post"]);

// The binding is declared here, not in lib/env.ts, so this file is the only one that knows it.
interface Dataset { writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void }
const dataset = (env: Env) => (env as Env & { ANALYTICS?: Dataset }).ANALYTICS;
type Ctx = Context<{ Bindings: Env }>;

/** One counted data point: index and blob1 are the event, doubles [1]. Never throws and never waits. */
export function writeEvent(env: Env, event: string, blobs: string[]): void {
  try { dataset(env)?.writeDataPoint({ indexes: [event], blobs: [event, ...blobs], doubles: [1] }); }
  catch { console.error("measurement: data point not written"); }
}

const hostOf = (url: string | undefined) => { try { return url ? new URL(url).hostname.toLowerCase() : undefined; } catch { return undefined; } };
/** Our own hosts: the one this request came to and the public site, with their subdomains (voice.glyphcall.com). */
const ownHosts = (c: Ctx) => [hostOf(c.req.url), hostOf(c.env.PUBLIC_SITE_ORIGIN)].filter((h): h is string => Boolean(h));
const isOwn = (host: string, own: string[]) => own.some((h) => host === h || host.endsWith(`.${h}`));

/**
 * A path that is safe to store: starts with "/", query and fragment dropped, URL path characters only, at most `max`.
 * A key in a connector URL (/mcp/k/<key>) and the id of a published page (/p/<id>) are replaced by a placeholder.
 */
export function safePath(raw: string | undefined, max = 200): string | undefined {
  const path = (raw ?? "").split(/[?#]/)[0];
  if (path.length > max || !/^\/[A-Za-z0-9._~%/-]*$/.test(path)) return undefined;
  return path.replace(/^\/mcp\/k\/[^/]+/, "/mcp/k/:key").replace(/^\/p\/[^/]+/, "/p/:id");
}

/** The family a visit came from, from the page's own `document.referrer` (param `r`); only the family name is kept. */
function beaconReferrer(r: string | undefined, own: string[]): string {
  if (r === undefined) return "unknown";
  if (r.length > 2_000) return "other";
  const host = hostOf(r);
  return referrerFamily(r || undefined, host && isOwn(host, own) ? host : "");
}

/**
 * Beacon events that are also counted in the funnel (21 Nov 2026), so the steps between a visit and a purchase can be
 * read from /revenue without the Analytics Engine token nobody holds: every one of these had gone unread since 16 Nov.
 * Only these names and only our own site hosts become labels, so the funnel row stays small whatever a page sends.
 */
export const FUNNEL_BEACON_EVENTS: ReadonlySet<string> = new Set(["page_view", "engaged_15s", "play", "trial_start", "trial_end", "download", "install_app", "credits_click", "pack_click", "pro_click", "checkout_click",
  // The pricing-page one-tap check-in and its optional next step. These are aggregate clicks only: no free text,
  // account, or identifier is sent.
  "pricing_fit_yes", "pricing_fit_no", "pricing_try_free", "pricing_calculator", "pricing_contact",
  // Buying steps that pages already send but the funnel dropped (10 Dec 2026): the monthly-plan buttons on /credits
  // (credits_tier_<plan id>), the plan, tool-page, USDC and trial buttons, and the key copy/download that follow a
  // purchase. Without them /revenue showed thousands of /credits views and no plan click at all.
  "credits_tier_starter", "credits_tier_creator", "credits_tier_pro", "credits_tier_scale", "credits_tier_business",
  "plan_click", "toolpage_buy", "usdc_click", "trial_click", "free_start", "home_start_click", "home_use_click", "key_copy", "key_download", "welcome_manage",
  // The Studio's own workflow events (30 Nov 2026), measured on voice.glyphcall.com: the pages send
  // studio_click and the app sends its ws_* names. Without these, the counts a buyer's Studio session produces
  // reached Analytics Engine but never the funnel, so /revenue could show page views and plays and nothing else.
  "studio_click", "transcribe_done", "ws_open", "ws_studio_speech", "ws_director_script_success", "ws_director_draft_success", "ws_director_revision_success", "ws_purchase_claimed", "ws_limit_buy_pack", "ws_limit_buy_monthly",
  "studio_voiceover_click", "studio_captions_click", "studio_home_click", "voiceover_ready", "transcript_ready", "voiceover_export", "transcript_export",
  "ws_voice_preview", "ws_palette", "ws_tour", "ws_view", "ws_transcript_save_ok", "ws_result_save_ok", "ws_project_save_ok", "ws_files_backup_ok", "ws_limit_shown", "ws_unlock_shown", "ws_unlock_shown_studio", "ws_buy_pack", "ws_buy_monthly", "ws_checkout_return"]);

/** Queues one counted-only funnel event `/beacon/<site>/<event>` in the isolate's batch. Never throws. */
function countBeaconStep(c: Ctx, ev: string, site: string, countable = true) {
  if (!countable || !FUNNEL_BEACON_EVENTS.has(ev) || !c.env.METRICS) return;
  const label = /^[a-z0-9.-]{1,60}$/.test(site) ? site : "other";
  try {
    const stub = c.env.METRICS.get(c.env.METRICS.idFromName("global"));
    if (!canBatch(stub)) return;
    queueBatched(stub, (p) => c.executionCtx.waitUntil(p), (b) => b.funnel.push({ requestId: crypto.randomUUID(), path: `/beacon/${label}/${ev.replace(/_/g, "-")}`, transport: "http", stage: "beacon", at: new Date().toISOString() }));
  } catch { console.error("measurement: beacon step not counted"); }
}

/**
 * The beacon events that mean a PERSON did something on a page for people (1 Dec 2026): a view, an engaged
 * read, a play, a click toward buying, a completed job. These are the funnel's steps and the only ones a
 * reader should treat as "real visitors".
 *
 * Owner: "we gotta have that sorted so it only shows real visitors — its supposed to be a real people funnel".
 * The dataset already stored the software family on every point (blob4) and `beacon-by-referrer` already
 * filtered `blob4 = 'browser'`, but the funnel counts did not: an agent running a headless browser fires the
 * page beacon like any other, so its visit was counted beside a person's. Those points are still written to
 * the dataset — nothing is lost, and `beacon-by-software` still names the automation — they simply stop
 * inflating the people's funnel.
 */
const HUMAN_BEACON_EVENTS: ReadonlySet<string> = new Set([
  "page_view", "engaged_15s", "play", "trial_start", "trial_end", "download", "install_app",
  "credits_click", "pack_click", "pro_click", "checkout_click",
  "studio_click", "transcribe_done",
  "studio_voiceover_click", "studio_captions_click", "studio_home_click",
  "voiceover_ready", "transcript_ready", "voiceover_export", "transcript_export",
  // The Studio's own steps, counted from 1 Dec 2026.
  "ws_open", "ws_studio_speech", "ws_voice_preview", "ws_palette", "ws_tour", "ws_view",
  "ws_transcript_save_ok", "ws_result_save_ok", "ws_project_save_ok", "ws_files_backup_ok",
  "ws_director_script_success", "ws_director_draft_success", "ws_director_revision_success",
  "ws_limit_shown", "ws_limit_buy_pack", "ws_limit_buy_monthly", "ws_unlock_shown", "ws_unlock_shown_studio",
  "ws_buy_pack", "ws_buy_monthly", "ws_checkout_return", "ws_purchase_claimed",
]);

/**
 * Clients that name themselves automation even though their agent starts with Mozilla. The AI-crawler table
 * (lib/ai-crawlers.ts) is deliberately conservative — only agents whose operators document them — so it does
 * not contain Googlebot, Bingbot or a headless browser. A test written for this rule caught both: a Googlebot
 * visit and a self-naming HeadlessChrome were being counted as people.
 */
const SELF_NAMED_AUTOMATION: RegExp[] = [
  /googlebot|google-inspectiontool/i, /bingbot/i, /duckduckbot/i, /yandexbot|yandeximages/i, /baiduspider/i,
  /applebot/i, /petalbot/i, /semrushbot/i, /ahrefsbot/i, /mj12bot/i, /dotbot/i, /dataforseobot/i, /screaming frog/i,
  /headlesschrome|phantomjs|puppeteer|playwright|selenium|webdriver|chrome-lighthouse|lighthouse/i,
  /wget|curl\/|python-requests|python-httpx|go-http-client|okhttp|java\/|axios|got\/|node-fetch|undici|postmanruntime/i,
];

/**
 * True only for a browser a person drives. The measurement cannot tell a headless browser from a real one,
 * and does not pretend to: this catches what announces itself. A named AI crawler is never a person (some
 * send a Mozilla agent), every non-Mozilla client — an HTTP library, a payment agent, a probe — never was,
 * and a missing User-Agent is automation too. What this cannot catch is a headless browser that lies; those
 * stay counted, and the honest answer to "how many people" is "at least this many".
 */
export function isHumanBrowser(userAgent: string | undefined): boolean {
  const ua = (userAgent ?? "").trim();
  if (!ua) return false;
  if (aiCrawlerName(ua)) return false;
  if (SELF_NAMED_AUTOMATION.some((pattern) => pattern.test(ua))) return false;
  return /^Mozilla\//.test(ua);
}

function beacon(c: Ctx): Response {
  c.header("Cache-Control", "no-store");
  const ev = safeSource(c.req.query("ev"));
  const path = safePath(c.req.query("p"));
  if (ev && path && !SERVER_EVENTS.has(ev) && dataset(c.env)) {
    const own = ownHosts(c);
    // Which of our sites sent it: the calling page's host when it is one of ours, never a foreign host name.
    const from = hostOf(c.req.header("origin")) ?? hostOf(c.req.header("referer"));
    const country = (c.req.raw as { cf?: { country?: unknown } }).cf?.country;
    writeEvent(c.env, ev, [
      path,
      beaconReferrer(c.req.query("r"), own),
      callerFamily(c.req.header("user-agent")),
      typeof country === "string" && /^[A-Z0-9]{2}$/.test(country) ? country : "",
      safeSource(c.req.query("src")) ?? safeSource(c.req.query("utm_source")) ?? "",
      !from ? "unknown" : isOwn(from, own) ? from.slice(0, 60) : "other",
    ]);
  }
  if (ev && path && !SERVER_EVENTS.has(ev)) {
    const own = ownHosts(c);
    const from = hostOf(c.req.header("origin")) ?? hostOf(c.req.header("referer"));
    // A person's step counts in the funnel; an agent's step was already written to the dataset above and is
    // still named by beacon-by-software, so nothing is lost by not counting it as a visit.
    const human = isHumanBrowser(c.req.header("user-agent")) || !HUMAN_BEACON_EVENTS.has(ev);
    countBeaconStep(c, ev, from && isOwn(from, own) ? from : "other", human);
  }
  return c.body(null, 204);
}

/** At most `max` bytes of a request body, read from a clone so the handler still gets the whole body. */
async function boundedBody(request: Request, max = 16_384): Promise<string | undefined> {
  try {
    if (Number(request.headers.get("content-length") ?? 0) > max) return undefined;
    const reader = request.clone().body?.getReader();
    if (!reader) return undefined;
    const chunks: Uint8Array[] = [];
    for (let size = 0; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) { void reader.cancel().catch(() => undefined); return undefined; }
      chunks.push(value);
    }
    return await new Blob(chunks).text();
  } catch { return undefined; }
}

/** The MCP route without anything secret (/mcp, /mcp/chain, /mcp/account, /mcp/k/:key/compact) and how the caller is known. */
export function mcpRoute(path: string, hasKeyHeader: boolean): { route: string; mode: "open" | "key" | "account" } {
  const parts = path.split("/").filter(Boolean).slice(1);
  const keyed = parts[0] === "k";
  const rest = keyed ? parts.slice(2) : parts;
  const route = rest.length <= 2 && rest.every((s) => /^[a-z0-9-]{1,40}$/.test(s)) ? `/mcp${keyed ? "/k/:key" : ""}${rest.map((s) => `/${s}`).join("")}` : "/mcp/other";
  return { route, mode: parts[0] === "account" || parts[0] === "chatgpt" ? "account" : keyed || hasKeyHeader ? "key" : "open" };
}

/** Pages and discovery files whose reads by an AI crawler are counted: never a tool call, never anything under /mcp. */
function crawlerCounted(path: string, res: Response, paidPaths: ReadonlySet<string>): boolean {
  if (paidPaths.has(path) || /^\/mcp(\/|$)/.test(path) || path === BEACON_PATH) return false;
  if (isHumanPage(path) || isCatalogFile(path) || path === "/sitemap.xml" || path === "/robots.txt") return true;
  // Every other page for people (legal pages, e-invoice rules, comparisons, payee records…): an HTML answer that is not an error.
  return res.status < 400 && (res.headers.get("content-type") ?? "").includes("text/html");
}

/** One part of a campaign tag as Stripe's client_reference_id takes it: a-z, 0-9 and dashes, at most 40 characters. */
const utmPart = (raw: string | null) => (raw ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 40).replace(/-+$/, "");

/**
 * `utm_<source>[_<medium>[_<campaign>]]` from a page URL's utm_source (or src), utm_medium and utm_campaign; undefined
 * without a source. At most 126 characters of [a-z0-9_-], inside Stripe's 200. A missing medium before a campaign is "-".
 * It never starts with "topup_", so the top-up parser (keyHashFromReference in lib/credits.ts) reads it as "no key named".
 */
export function utmReference(params: URLSearchParams): string | undefined {
  const source = utmPart(params.get("utm_source")) || utmPart(params.get("src"));
  if (!source) return undefined;
  const medium = utmPart(params.get("utm_medium")), campaign = utmPart(params.get("utm_campaign"));
  return ["utm", source, ...(medium || campaign ? [medium || "-"] : []), ...(campaign ? [campaign] : [])].join("_");
}

/**
 * Adds the reference to every bare Stripe payment link of a page; top-up (topup_) and tool (tool_) links keep their
 * own. A campaign reference (utm_…) also replaces a page's own page_ reference on its Stripe links — the campaign
 * says where the visitor came from, the more useful attribution, and both are Stripe-safe ([A-Za-z0-9_-], ≤200).
 * A page_ reference never overwrites another page_ reference, so a page that tags its links with a placement
 * (/pricing/starter) keeps it when the visitor arrived without a campaign.
 */
export const withReferenceOnStripeLinks = (html: string, reference: string) => {
  const replaced = reference.startsWith("utm_")
    ? html.replace(/(href="https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+[^"]*?)client_reference_id=page_[A-Za-z0-9_-]+/g, `$1client_reference_id=${reference}`)
    : html;
  return replaced.replace(/(href="https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+)(?=")/g, `$1?client_reference_id=${reference}`);
};

/** The one hook: mount it after CORS and before the routes. `paidPaths` are the tool and purchase paths, which it never touches. */
export function measurement(paidPaths: ReadonlySet<string>): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const path = c.req.path, method = c.req.method;
    if (path === BEACON_PATH && (method === "GET" || method === "HEAD" || method === "POST")) return beacon(c);

    if (method === "POST" && /^\/mcp(\/|$)/.test(path) && dataset(c.env)) {
      // Counted on initialize only, like mcpConnections (src/mcp.ts), and only when the server accepted the request.
      const client = mcpClientName(await boundedBody(c.req.raw) ?? "");
      await next();
      if (client && c.res.status < 400) {
        const { route, mode } = mcpRoute(path, Boolean(apiKeyFrom((name) => c.req.header(name))));
        writeEvent(c.env, "mcp_initialize", [route, client, mode, "", safeSource(c.req.query("src")) ?? "", hostOf(c.req.url) ?? ""]);
      }
      return;
    }

    await next();
    if (method !== "GET") return;
    const crawler = dataset(c.env) ? aiCrawlerName(c.req.header("user-agent")) : undefined;
    if (crawler && crawlerCounted(path, c.res, paidPaths)) {
      writeEvent(c.env, "ai_crawler", [safePath(path, 120) ?? "/other", crawler, `${Math.floor(c.res.status / 100)}xx`, "", "", hostOf(c.req.url) ?? ""]);
    }
    // A visitor who arrived with a campaign tag keeps it through the Stripe checkout; without one, every bare Stripe
    // link of the page is tagged with the page itself (page_…), so a purchase can still be attributed to the page that
    // sold it. Pages only (200, HTML, not a tool path), so it never reaches a quote, a 402 body or a JSON answer; the
    // page is rewritten for this request alone.
    if (c.res.status !== 200 || paidPaths.has(path) || !(c.res.headers.get("content-type") ?? "").includes("text/html")) return;
    const reference = utmReference(new URL(c.req.url).searchParams) ?? (pageReferenceForPage(path) || undefined);
    if (!reference) return;
    const headers = new Headers(c.res.headers);
    headers.delete("content-length");
    const tagged = new Response(withReferenceOnStripeLinks(await c.res.text(), reference), { status: 200, headers });
    c.res = undefined as never;
    c.res = tagged;
  };
}
