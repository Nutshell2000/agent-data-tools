import { bazaarExtensionFor, listingDescription, listingName, listingNameFor, orderedTags } from "./bazaar-extension";

/** The extension with `method: "GET"` on its input, as the live 402 has it (every catalog tool is a GET). */
export function withGetMethod<T>(ext: T): T {
  const info = (ext as { bazaar?: { info?: { input?: Record<string, unknown> } } })?.bazaar?.info;
  if (!info?.input || info.input.method) return ext;
  return { ...ext, bazaar: { ...(ext as { bazaar: object }).bazaar, info: { ...info, input: { ...info.input, method: "GET" } } } } as T;
}
// The x402 discovery index of this service at /discovery/resources, in the shape the facilitator-run Bazaar
// (`GET /discovery/resources`) and the @x402/extensions bazaar client use, so crawlers that read sellers directly
// (x402-discovery-index and the like) can index every tool without a first settled payment. Nothing here is a
// quote: the paywall still issues the real terms on each 402.
import { ENDPOINTS, SERVICE_NAME } from "../endpoints";
import type { Env } from "./env";
import { CDP_SOLANA_FEE_PAYER, paymentOptions, SOLANA_NETWORK, SOLANA_USDC, USDC_BY_NETWORK, USDC_DOMAIN } from "./networks";
import { usdMicros } from "./revenue";

// 24 Nov 2026: a module-load timestamp is 1970 in the deployed isolate, so every discovery item looked stale to
// crawlers that rank by freshness. Compute one timestamp per response instead.
const lastUpdatedNow = () => new Date().toISOString();
// 1,000 since 1.82.0 (564 tools): crawlers that read only the first page must still see the whole catalog.
export const DISCOVERY_PAGE_LIMIT = 1000;

/** x402 v2 "exact" requirements for one price on every EVM network we accept with a known USDC domain. */
export function usdcRequirements(env: Pick<Env, "NETWORK" | "EXTRA_NETWORKS" | "PAY_TO" | "SOLANA_PAY_TO">, price: string) {
  const atomic = usdMicros(price);
  if (atomic === null) return [];
  return paymentOptions(env)
    .filter(({ network }) => network === SOLANA_NETWORK || (USDC_BY_NETWORK[network] && USDC_DOMAIN[network]))
    .map(({ network, payTo }) => ({
      scheme: "exact" as const,
      network,
      amount: String(atomic), // USDC has 6 decimals on every network here, so micro-dollars are atomic units
      // Solana (since 1.178.0): the live 402 always quoted it, but these files listed it on no tool, so Solana-first
      // routers that read them (Dexter's verifier: "no chain this route accepts") saw nothing they could pay on.
      asset: network === SOLANA_NETWORK ? SOLANA_USDC : USDC_BY_NETWORK[network],
      payTo,
      maxTimeoutSeconds: 300,
      extra: network === SOLANA_NETWORK ? { feePayer: CDP_SOLANA_FEE_PAYER } : { ...USDC_DOMAIN[network] },
    }));
}

/**
 * The order buyers see in the discovery files (/discovery/resources and /.well-known/x402). Paying bots reach a
 * seller through its Bazaar listings and then pick a tool by task from these files (21 Oct 2026: bot 0x171d…0fCA
 * bought /check/counterparty, then 98th of 179). Jobs the Bazaar's buyers pay for most come first: payee and risk
 * checks, prices, chain reads and the data tools with measured competitor demand. Then the rest of the catalog
 * in its own order, and the toys last.
 */
const SALES_FIRST = [
  // 24 Oct 2026, Bazaar income by seller: inference, speech and media sell to buyers who call thousands of times (dTelecom
  // STT/TTS $36k, Venice and BlockRun inference, KORUS music); one-call utilities earn cents however many payers they have.
  // The tools in those categories therefore lead every list a crawler or MCP client reads.
  "/ai/chat", "/ai/chat-large", "/ai/embed", "/transcribe", "/ai/speech", "/image", "/describe", "/search", "/pack/web-research", "/news", "/ai/summarize-text", "/ai/translate", "/ai/extract-json",
  "/check/payee", "/check/counterparty",
  "/ai/answer", "/ai/fact-check", "/text-to-speech", "/check/x402-seller", "/sanctions/check", "/pack/news-sentiment", "/pack/url-safety", "/token-report", "/token", "/wallet-audit", "/audit/contract", "/contract-risk",
  "/liquidity-pool-audit", "/x402/check", "/price/token", "/price/tokens", "/wallet/portfolio", "/wallet/balances",
  "/hyperliquid/market", "/sec/filings", "/contents",
  // 1.320.0, 20 Nov 2026: new tools with measured router demand — lead discovery lists, after the demanded data tools.
  "/stock/brief", "/stock/screen", "/csv/preflight", "/ai/rerank", "/memory/set", "/memory/get", "/whale/transfers", "/dex/new-pools", "/recommend", "/airport/status",
  // Packs (1.60.0): several tools in one paid call, cheaper than buying them one by one.
  // 1.320.0 task doors with measured router demand (after the demanded data tools).
  "/weather/forecast", "/weather-api", "/live-weather", "/48-hour-forecast", "/check-x402-endpoint-before-paying", "/vet-x402-seller", "/verify-x402-payment", "/market/data", "/dex/pools", "/whale/alert", "/orderbook-live",
  "/pack/token-analysis", "/pack/wallet-profile", "/pack/crypto-market", "/pack/daily-brief", "/pack/website-audit", "/pack/email-deliverability", "/pack/ip-intelligence", "/pack/hash-toolbox", "/pack/json-toolbox", "/pack/encoding-toolbox",
  "/pack/tx-explain", "/pack/nft-analysis", "/pack/text-analysis", "/pack/location-brief", "/pack/id-toolbox", "/pack/string-toolbox", "/pack/coin-research", "/pack/api-health", "/openapi/summary", "/mcp/inspect", "/text/language", "/image/metadata", "/url/favicon", "/useragent/parse", "/pack/evm-toolbox", "/pack/seo-toolkit", "/pack/gas-tracker", "/pack/domain-intel", "/pack/email-verify", "/pack/contact-verify", "/pack/vendor-check", "/pack/fun-toolbox", "/tech/stack", "/btc-fees", "/btc-price", "/eth/balance", "/eth/gas",
  "/base-gas", "/extract", "/extract/rendered", "/email", "/company", "/domain", "/domain-report", "/weather",
  "/econ/gdp", "/econ/inflation", "/econ/population", "/econ/unemployment", "/pdf/text", "/package", "/package-audit",
];
/** The paths of SALES_FIRST, for short lists that feature a few of them (lib/first-call.ts). */
export const salesFirstPaths = (): readonly string[] => SALES_FIRST;
const SALES_LAST = /^\/(coin|dice|magic-8-ball|fortune|fortune-cookie|joke|excuse|compliment|riddle|trivia|fact|horoscope|roast|countdown|yes-no|echo|ping)$|^\/random\//;
export function salesOrdered<T extends { path: string }>(list: readonly T[]): T[] {
  const rank = (path: string) => {
    const first = SALES_FIRST.indexOf(path);
    return first >= 0 ? first : SALES_LAST.test(path) ? SALES_FIRST.length + 2 : SALES_FIRST.length + 1;
  };
  return list.map((e, i) => ({ e, i })).sort((a, b) => rank(a.e.path) - rank(b.e.path) || a.i - b.i).map(({ e }) => e);
}

/** One page of the discovery index: every paid tool as a Bazaar-style resource item. Without a limit the page
 *  holds the whole catalog, so a crawler that reads only the first page still sees every tool. */
/** `only`: a category host's paths (lib/tts-host.ts); the index then lists just those tools. */
export function discoveryResources(env: Env, origin: string, limit = DISCOVERY_PAGE_LIMIT, offset = 0, only?: ReadonlySet<string>) {
  const lastUpdated = lastUpdatedNow();
  const items = salesOrdered(ENDPOINTS).filter((e) => !only || only.has(e.path)).map((e) => ({
    resource: origin + e.path,
    type: "http",
    x402Version: 2,
    accepts: usdcRequirements(env, e.price),
    lastUpdated,
    // 20 Nov 2026 conformance: the @x402/extensions DiscoveryResource type declares description/mimeType/
    // serviceName/tags at the TOP level, not nested under metadata, and a Bazaar discovery client that wants to
    // construct a call reads extensions.bazaar.info.input before any 402. Publish both (keep metadata for compatibility).
    description: listingDescription(e),
    mimeType: "application/json",
    serviceName: listingNameFor(e),
    tags: orderedTags(e.tags, e.path),
    // 21 Nov 2026: the live 402 carries the method (the x402 library adds it from the route); the extension built here did
    // not, although its own embedded schema requires ["type", "method"], so a strict client validating this file refused it.
    extensions: withGetMethod(bazaarExtensionFor(e)),
    metadata: { description: listingDescription(e), mimeType: "application/json", serviceName: listingNameFor(e), tags: orderedTags(e.tags, e.path), openapi: `${origin}/openapi.json` },
  }));
  const size = Math.min(Math.max(1, Math.floor(limit) || DISCOVERY_PAGE_LIMIT), DISCOVERY_PAGE_LIMIT);
  const start = Math.max(0, Math.floor(offset) || 0);
  return { x402Version: 2, items: items.slice(start, start + size), pagination: { limit: size, offset: start, total: items.length } };
}
