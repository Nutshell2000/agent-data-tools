import { FREE_CALLS_PER_CALLER, FREE_CALLS_PER_DAY, FREE_HTTP_CALLS_PER_CALLER, FREE_NOT_FOR, FREE_REST_PAID, FREE_TOOLS_KIND } from "./lib/free-calls";
import { mcpName } from "./mcp-contract";
import { HOSTED_LANGUAGE_COUNT } from "./lib/melo";
import { listingName as bazaarName } from "./lib/bazaar-extension";
import { readerBuyingCss, readerBuyingHtml, type ReaderDemo } from "./guides/reader-buying";
import { TASK_GUIDES } from "./guides/task-guides";
import { PRODUCTS, productPaths } from "./lib/product-pages";
import { vatPagePaths } from "./lib/vat-pages";
import { GLYPHTOOLS_LEX_PATH, GLYPHTOOLS_ORIGIN, LEXGLYPH_SECURITY_PATH, LEX_ORIGIN } from "./lib/lexglyph-page";
import { UI_LANGS } from "./lib/lexglyph-i18n";
import { chainCloneOf } from "./lib/tool-clones";
import { registerPagePaths } from "./lib/register-pages";
import { ENTRY_OF } from "./routes/entry-paths";
import { LOWEST_PRICE, TOOL_COUNT, USUAL_PRICE } from "./endpoints";
import { SERVICE_BRAND } from "./lib/public-brand";
import { serviceIconUrl } from "./lib/public-site";
import { ENDPOINTS, EXTRA_LINKS, GUIDANCE, PAUSED_FAMILY_TOOLS, SERVICE_ICON_URL, SERVICE_ID, SERVICE_NAME, SERVICE_SUMMARY, SUPPORT_EMAIL, exampleParams, toolSlug, type Endpoint } from "./endpoints";
import { schemaFromExample } from "./lib/output-schema";
import { salesOrdered } from "./lib/discovery-index";

export * from "./endpoints";

/** Version of the MCP tool catalog (server.json and serverInfo); raised when tools are added or changed. */
export const MCP_SERVER_VERSION = "1.390.0";/** Version of the downloadable reader client under /clients/reader/ (package.json version). */
export const READER_VERSION = "1.7.7";

// Always carries at least one parameter so "path?query" stays well-formed.
export const exampleQuery = (e: Endpoint) =>
  exampleParams(e)
    .map(([k, p]) => `${k}=${encodeURIComponent(String(p.example))}`)
    .join("&") || "format=json";

const trialNote = (enabled: boolean) =>
  enabled
    ? `Free calls: every caller gets ${FREE_CALLS_PER_CALLER} free successful calls over MCP, used automatically before any payment, or ${FREE_HTTP_CALLS_PER_CALLER} over HTTP by adding trial=1 to a GET request (failed calls do not count). They run ${FREE_TOOLS_KIND}: ${FREE_NOT_FOR}, nor over HTTP PDF reading; at most ${FREE_CALLS_PER_DAY.toLocaleString("en-US")} free calls a day in total. ${FREE_REST_PAID} When they run out, a card key from /credits continues the same URLs (api_key=adt_… in the URL for clients that cannot set headers). The operator can switch this off.`
    : "Free trials are disabled. Requests with trial=1 receive the normal 402 payment challenge.";

/** Every way a buyer can pay per call: the x402 networks (primary first) and the MPP methods (Tempo first). */
export type PaymentRails = { networks: readonly string[]; mpp: readonly string[] };

// 30 Nov 2026: the marketplace identity. Coinbase's Agentic Market shows our rows with an empty description,
// category and providerUrl while the rows that win the same searches (Exa, Tavily, CoinGecko, Parallel) carry
// all four, so a buyer comparing services by use case cannot see us at all. Both fields are additive for any
// reader that ignores them.
export const SERVICE_CATEGORY = "Data";
export const SERVICE_PROVIDER_URL = "https://glyphcall.com/about";

export function serviceCard(origin: string, payTo: string, network: string, rails?: PaymentRails) {
  return {
    name: SERVICE_NAME,
    description: SERVICE_SUMMARY,
    category: SERVICE_CATEGORY,
    providerUrl: SERVICE_PROVIDER_URL,
    // `network` stays the primary one for older readers; `networks` and `mpp` list every accepted rail.
    payment: { protocol: "x402", version: 2, scheme: "exact", network, ...(rails ? { networks: rails.networks, mpp: rails.mpp } : {}), asset: "USDC", payTo },
    endpoints: salesOrdered(ENDPOINTS).map((e) => ({
      method: "GET",
      url: origin + e.path,
      price: e.price,
      summary: e.summary,
      params: e.params,
      example: `${origin}${e.path}?${exampleQuery(e)}`,
    })),
    docs: { buyerSkill: `${origin}/skills/spellzcode-x402-reader/SKILL.md`, buyerSkillIndex: `${origin}/skills/index.json`, readerSingleChecksum: `${origin}/clients/reader/${READER_VERSION}/reader-client.mjs.sha256`, localMcpChecksum: `${origin}/clients/reader/${READER_VERSION}/reader-mcp.mjs.sha256`, localMcpGuide: `${origin}/guides/local-mcp`, localMcpClient: `${origin}/clients/reader/${READER_VERSION}/reader-mcp.mjs`, readerClient: `${origin}/clients/reader/${READER_VERSION}/reader-client.mjs`, readerChecksum: `${origin}/clients/reader/${READER_VERSION}/SHA256SUMS`, readerExamples: `${origin}/examples/extract/manifest.json`, webReading: `${origin}/guides/web-reading`, bitcoinFees: `${origin}/guides/bitcoin-fees`, sitemap: `${origin}/guides/sitemap`, openapi: `${origin}/openapi.json`, llms: `${origin}/llms.txt`, llmsInstall: `${origin}/llms-install.md`, mcp: `${origin}/mcp`, dependencyAudit: `${origin}/guides/dependency-audit` },
  };
}

/** Advertises the MCP endpoint to clients that look for a server card. */
export function mcpServerCard(origin: string, networks: readonly string[] = ["base"]) {
  return {
    serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: MCP_SERVER_VERSION },
    description: SERVICE_SUMMARY,
    transport: { type: "streamable-http", endpoint: `${origin}/mcp` },
    // /mcp lists a small surface (find, describe, call and the most used tools) and runs every tool by name; the list
    // with every tool as its own definition is /mcp/all. toolCount is TOOL_COUNT, the one count (endpoints.ts).
    toolCount: TOOL_COUNT,
    // 24 Nov 2026: `tools` below lists every callable path (781), including names that are aliases of another tool,
    // while toolCount is the canonical count (673). Publish both names so a client validating the card does not
    // conclude the catalog is inconsistent.
    canonicalToolCount: TOOL_COUNT,
    callablePathCount: ENDPOINTS.length,
    fullList: { endpoint: `${origin}/mcp/all` },
    bundles: Object.entries(MCP_BUNDLES).map(([slug, title]) => ({ title, endpoint: `${origin}/mcp/${slug}`, tools: mcpListed(mcpBundleTools(slug)!).length })),
    // 19 Nov 2026: the focused task servers (documents, company-check, voice) existed at /mcp/<slug> but were not named
    // on any discovery surface — agents reading the card could not find the voice server built to sell voice calls.
    focusedServers: Object.entries(FOCUSED_SERVERS).map(([slug, s]) => ({ title: s.title, endpoint: `${origin}/mcp/${slug}`, registry: s.registry, tools: s.paths.length })),
    capabilities: { tools: { listChanged: false } },
    // /mcp needs no sign-in; /mcp/account is the same tools behind OAuth for app directories.
    authentication: { required: false, optional: { type: "oauth2", endpoint: `${origin}/mcp/account`, metadata: `${origin}/.well-known/oauth-authorization-server` } },
    freeCalls: { perCaller: FREE_CALLS_PER_CALLER, perCallerHttp: FREE_HTTP_CALLS_PER_CALLER },
    payment: {
      // MCP tool payments accept x402 on every network listed (the first is the default).
      protocol: "x402", asset: "USDC", network: networks[0], networks,
      // Card alternative: a prepaid key from /credits sent on the MCP request replaces x402 for every call.
      alternatives: [{ method: "card-credits", buy: `${origin}/credits`, header: "Authorization: Bearer adt_…", query: "api_key=adt_…", balance: `${origin}/credits/balance` }],
    },
    tools: salesOrdered(ENDPOINTS).map((e) => ({ name: mcpName(e.path), description: e.summary, price: e.price, ...("outputSchema" in e ? { outputSchema: e.outputSchema } : {}) })),
  };
}

/**
 * A2A agent card (/.well-known/agent.json, 1.84.0): the Agent2Agent discovery file that A2A registries and the FluxA
 * AgentMarket crawl. We are a tool provider, not a conversational agent, so every skill is one paid HTTP call, and the
 * card points at the x402 payment terms and the MCP endpoint instead of an A2A task endpoint.
 */
export function agentCard(origin: string, networks: readonly string[] = ["eip155:8453"], site?: string) {
  const lead = salesOrdered(ENDPOINTS).filter((e) => !Object.hasOwn(PAUSED_FAMILY_TOOLS, e.path)).slice(0, 60);
  return {
    name: SERVICE_BRAND,
    description: `${SERVICE_BRAND}: ${SERVICE_SUMMARY}`,
    url: origin,
    provider: { organization: "SpellzCode", url: `${origin}/about` },
    version: MCP_SERVER_VERSION,
    documentationUrl: `${origin}/llms.txt`,
    iconUrl: serviceIconUrl(site, SERVICE_ICON_URL),
    // A2A v1.0 reads supportedInterfaces[0] to pick a transport; without it a 1.0 client cannot use this card.
    // The endpoint exists: POST /a2a answers SendMessage by finding the paid calls for a job and returning their terms.
    capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false, extendedAgentCard: false },
    supportedInterfaces: [{ url: `${origin}/a2a`, protocolBinding: "JSONRPC", protocolVersion: "1.0" }],
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["application/json"],
    securitySchemes: {
      x402: { type: "http", scheme: "x402", description: `HTTP 402 per call; pay USDC on ${networks.join(", ")} with any x402 client, or MPP. Terms in each tool's 402 body.` },
      apiKey: { type: "apiKey", in: "header", name: "Authorization", description: `Prepaid card credits from ${origin}/credits: "Bearer adt_…" (or api_key=adt_… in the URL).` },
    },
    payment: { protocol: "x402", asset: "USDC", networks, freeCalls: FREE_CALLS_PER_CALLER, credits: `${origin}/credits` },
    interfaces: { openapi: `${origin}/openapi.json`, mcp: `${origin}/mcp`, llms: `${origin}/llms.txt`, llmsInstall: `${origin}/llms-install.md`, discovery: `${origin}/discovery/resources`, evidence: `${origin}/.well-known/seller-evidence.json` },
    skills: lead.map((e) => ({ id: mcpName(e.path), name: bazaarName(e.summary), description: e.description, tags: e.tags.slice(0, 5), price: e.price, examples: [`${origin}${e.path}?${exampleQuery(e)}`], inputModes: ["application/json"], outputModes: ["application/json"] })),
  };
}

/** Legacy ChatGPT plugin manifest: some agent crawlers still look for it first; it only points at the OpenAPI. */
export function aiPluginManifest(origin: string) {
  return {
    schema_version: "v1",
    name_for_human: SERVICE_NAME,
    name_for_model: "agent_data_tools",
    description_for_human: "Pay-per-call data tools for AI agents: payee and sanctions checks, prices, chain data, web reading.",
    description_for_model: `${SERVICE_SUMMARY} Every unpaid call answers HTTP 402 with x402 and MPP payment terms; ${FREE_HTTP_CALLS_PER_CALLER} free calls per caller with trial=1 (${FREE_CALLS_PER_CALLER} over MCP) on ${FREE_TOOLS_KIND}, ${FREE_NOT_FOR}. Pick a tool from ${origin}/llms.txt or ${origin}/discovery/resources.`,
    auth: { type: "none" },
    api: { type: "openapi", url: `${origin}/openapi.json` },
    logo_url: `${origin}/logo.png`,
    contact_email: SUPPORT_EMAIL,
    legal_info_url: `${origin}/terms`,
  };
}

/** Words in a guessed URL that say nothing about the tool wanted. */
const PATH_NOISE = new Set(["api", "v1", "v2", "v3", "get", "tool", "tools", "data", "paid", "rest", "json", "query", "lookup", "info", "check", "the", "www", "http", "https"]);

/** Words agents use for a tool whose path says it differently. */
const PATH_SYNONYMS: Record<string, string[]> = {
  ofac: ["sanctions"], sdn: ["sanctions"], aml: ["sanctions"], kyc: ["counterparty"], kyt: ["counterparty"],
  honeypot: ["token", "report"], rug: ["token", "report"], scrape: ["extract"], scraper: ["extract"], markdown: ["extract"],
  crawl: ["extract"], whois: ["domain"], rdap: ["domain"], dns: ["domain"], currency: ["fx"], exchange: ["fx"],
  mempool: ["btc", "fees"], forecast: ["weather"], geoip: ["ip"], edgar: ["sec", "filings"], stock: ["sec", "filings"],
};

/**
 * Tools whose path shares a word with a path that does not exist ("/api/v1/weather" -> /weather), best sellers first
 * on ties, so a bot that guessed our URL scheme is sent to the paid tool instead of a dead end.
 */
export function suggestTools(path: string, max = 3): string[] {
  // Browsers asking for an icon or image of ours are not guessing at a tool (/favicon.ico would match /url/favicon).
  if (/\.(ico|png|jpe?g|gif|svg|webp)$/i.test(path)) return [];
  const words = path.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !PATH_NOISE.has(w));
  for (const w of [...words]) words.push(...(PATH_SYNONYMS[w] ?? []));
  if (!words.length) return [];
  const scored = salesOrdered(ENDPOINTS).map((e, rank) => {
    const own = e.path.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const hits = words.filter((w) => own.some((o) => o === w || (w.length >= 4 && (o.startsWith(w) || w.startsWith(o)) && o.length >= 3))).length;
    return { path: e.path, hits, extra: own.length - hits, rank };
  });
  return scored.filter((s) => s.hits > 0).sort((a, b) => b.hits - a.hits || a.extra - b.extra || a.rank - b.rank).slice(0, max).map((s) => s.path);
}

/** RFC 9727 API catalog pointing at the machine-readable descriptions. */
export function apiCatalog(origin: string) {
  return {
    linkset: [
      {
        anchor: origin,
        "service-desc": [{ href: `${origin}/openapi.json`, type: "application/openapi+json" }],
        "service-doc": [{ href: `${origin}/llms.txt`, type: "text/markdown" }],
      },
    ],
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/** The first sentence of an entry path's OpenAPI description: which tool it is another name for, and whether it matches it. */
export function aliasSentence(e: Endpoint): string {
  const canonical = ENTRY_OF[e.path]!;
  const c = ENDPOINTS.find((x) => x.path === canonical);
  const keys = (p: Endpoint["params"]) => Object.keys(p).sort().join();
  const same = !!c && c.price === e.price && keys(c.params) === keys(e.params);
  return same ? `Another name for ${canonical}: the same tool, inputs and price.` : `Another name for ${canonical}, with its own price and inputs as listed here.`;
}

function catalogEndpoint(path: string): Endpoint {
  const endpoint = ENDPOINTS.find((item) => item.path === path);
  if (!endpoint) throw new Error(`Missing catalog endpoint ${path}`);
  return endpoint;
}

function endpointSpendCap(path: string) {
  const endpoint = catalogEndpoint(path);
  const match = /^\$(\d+)(?:\.(\d{1,6}))?$/.exec(endpoint.price);
  if (!match) throw new Error(`Cannot express ${endpoint.price} as six-decimal USDC`);
  const atomic = BigInt(match[1]) * 1_000_000n + BigInt((match[2] ?? "").padEnd(6, "0") || "0");
  return { price: endpoint.price, atomic: atomic.toString() };
}

/**
 * The per-payment cap in the published client example: the ordinary per-call price, which most tools charge.
 * An example capped at the cheapest tool's price would make an agent that copies it refuse almost every tool.
 */
/**
 * The copied client's spending cap: the lowest price that covers at least nine tools in ten (9 Dec 2026). It was the
 * modal price, which became $0.003 when the chain reads moved there on 8 Dec, so a client copied from llms.txt refused
 * every $0.005-$0.01 tool, the top seller /pack/url-safety among them.
 */
export const ORDINARY_PRICE = (() => {
  const prices = ENDPOINTS.map((e) => Number(e.price.slice(1))).sort((a, b) => a - b);
  const at = prices[Math.min(prices.length - 1, Math.ceil(prices.length * 0.9) - 1)];
  return ENDPOINTS.find((e) => Number(e.price.slice(1)) === at)!.price;
})();
export { USUAL_PRICE };
const atomicOf = (price: string) => {
  const match = /^\$(\d+)(?:\.(\d{1,6}))?$/.exec(price);
  if (!match) throw new Error(`Cannot express ${price} as six-decimal USDC`);
  return (BigInt(match[1]) * 1_000_000n + BigInt((match[2] ?? "").padEnd(6, "0") || "0")).toString();
};
const exampleSpendCap = () => ({ price: ORDINARY_PRICE, atomic: atomicOf(ORDINARY_PRICE) });
/** The dearest tool's price (21 Nov 2026): buyer guidance used to say "up to $0.10" while two tools cost $1.00. */
export const TOP_PRICE = `$${Math.max(...ENDPOINTS.map((e) => Number(e.price.slice(1)))).toFixed(2)}`;

/**
 * capMode "exact" (tool guides) pins the one tool's price; "ordinary" (homepage, llms.txt, OpenAPI guidance)
 * caps at ORDINARY_PRICE so the copied client can pay for every ordinary tool, unless the tool costs more.
 */
export function paymentClientExample(origin: string, payTo: string, path = "/extract", query = "url=https%3A%2F%2Fexample.com", capMode: "exact" | "ordinary" = "exact") {
  const own = endpointSpendCap(path);
  const ordinary = exampleSpendCap();
  const cap = capMode === "ordinary" && BigInt(own.atomic) <= BigInt(ordinary.atomic) ? ordinary : own;
  const capNote = cap === own ? `the current ${path} price` : `the ordinary per-call price (${path} costs ${own.price})`;
  const requestPath = `${path}?${query}`;
  return [
    "// Save as client.ts; set X402_PRIVATE_KEY in your environment, never in source.",
    'import { ExactEvmScheme } from "@x402/evm";',
    'import { wrapFetchWithPayment, x402Client } from "@x402/fetch";',
    'import { privateKeyToAccount } from "viem/accounts";',
    "",
    "const rawPrivateKey = process.env.X402_PRIVATE_KEY;",
    'if (!rawPrivateKey || !/^0x[0-9a-fA-F]{64}$/.test(rawPrivateKey)) {',
    '  throw new Error("Set X402_PRIVATE_KEY in a secret manager or process environment.");',
    "}",
    "const account = privateKeyToAccount(rawPrivateKey as `0x${string}`);",
    `const serviceOrigin = ${JSON.stringify(origin)};`,
    `const expectedPayTo = ${JSON.stringify(payTo.toLowerCase())};`,
    'const baseUsdc = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";',
    `const maxUsdcAtomic = ${cap.atomic}n; // ${cap.price} USDC, ${capNote}`,
    "",
    'const client = new x402Client()',
    '  .register("eip155:8453", new ExactEvmScheme(account))',
    `  .setSpendControls({ maxAmountPerPayment: "${cap.price}" })`,
    "  .registerPolicy((_version, requirements) =>",
    "    requirements.filter((requirement) => {",
    '      if (requirement.network !== "eip155:8453" || requirement.scheme !== "exact") return false;',
    "      if (requirement.payTo.toLowerCase() !== expectedPayTo) return false;",
    "      if (requirement.asset.toLowerCase() !== baseUsdc.toLowerCase()) return false;",
    "      return /^\\d+$/.test(requirement.amount) && BigInt(requirement.amount) <= maxUsdcAtomic;",
    "    }),",
    "  );",
    "",
    "const fetchWithPayment = wrapFetchWithPayment(fetch, client);",
    `const response = await fetchWithPayment(new URL(${JSON.stringify(requestPath)}, serviceOrigin));`,
    'if (!response.ok) throw new Error(`API returned HTTP ${response.status}`);',
    "console.log(await response.json());",
  ].join("\n");
}

function clientGuidance() {
  const cap = exampleSpendCap().price;
  return `Start with /guides/web-reading and the bundled Node CLI at /clients/reader/${READER_VERSION}/reader-client.mjs; quote needs no key and never signs, while buy requires an explicit cap. Cached examples: /examples/extract/manifest.json. The homepage and llms.txt also include a TypeScript x402 client example pinned to Base, this service's PAY_TO recipient and Base USDC. It caps each payment at ${cap}, the ordinary per-call price, so it pays for every tool priced at ${cap} or less. Most tools cost ${USUAL_PRICE} and nine in ten ${cap} or less; a few cost up to ${TOP_PRICE} (each tool lists its price), so raise the cap to call those.`;
}

/** Catalog sections for people browsing: first matching rule wins, everything else is a utility. */
const CATEGORY_RULES: [string, (path: string) => boolean][] = [
  ["Prices and DeFi", (p) => /^\/(bitcoin\/price|market\/sentiment|price\/|wallet\/portfolio|token|trade-insight|liquidity-pool-audit|mev-simulator|contract-risk|wallet-audit|btc-price|hyperliquid\/|crypto\/fear-greed|crypto\/fear-and-greed|crypto\/trending|pack\/crypto-market|pack\/daily-brief|pack\/token-analysis|pack\/coin-research|fx|dex\/trending|polymarket\/|stock\/|options\/|defi\/|swap\/|bridge\/)/.test(p)],
  ["Chain data", (p) => p.startsWith("/merkle/") || /^\/(base|eth|arb|op|polygon|solana|evm|avax|gnosis|linea|zksync|scroll|mantle|celo|sonic|unichain|hyperevm|bera|ink|sei)\//.test(p) || /^\/(bitcoin\/fees|gas\/price|tx\/decode|base-gas|base-tx|base-allowance|ens|wallet|wallet\/balance|wallet\/balances|wallet\/related|wallet\/transactions|wallet\/balance-history|pack\/wallet-profile|pack\/tx-explain|pack\/nft-analysis|pack\/evm-toolbox|pack\/gas-tracker|whale\/transfers|whales|balance\/wallet|uniswap\/liquidity|stablecoin\/supply|token\/supply|contract\/abi|uniswap\/pool|dex\/new-pools|btc-fees|btc-address|ln-invoice|network|keccak)$/.test(p)],
  ["Web, documents and search", (p) => /^\/(url\/unshorten|exif|contents|scrape|web\/fetch|tech\/detect|crypto\/news|page\/publish|page\/host|extract|extract\/rendered|sitemap|summarize|screenshot|pdf\/text|pdf\/extract|feed|url\/meta|url\/redirects|url\/uptime|url\/favicon|image\/metadata|tech\/stack|pack\/seo-toolkit|seo\/audit|audit\/website|keywords\/|robots|search|search\/web|web\/search|news|news\/search|screenshot\/website|wikipedia|dictionary|papers|pack\/web-research|pack\/news-sentiment|agent-readiness)$/.test(p)],
  ["Company, compliance and checks", (p) => /^\/(company\/enrichment|company|company\/lookup|email\/auth|lei\/lookup|vat\/validate|domain\/availability|domain\/whois|email\/verify|email\/validate|sanctions\/check|sanctions\/screen|ofac\/check|whois\/lookup|dns\/records|sec\/edgar|check\/counterparty|check\/payee|check\/x402-seller|domain|domain-report|email|package|package-audit|github\/repo|github\/search|github\/releases|x402\/check|sec\/filings|sec\/8k|sec\/insider|sec\/13f|gov\/federal-register|text\/prompt-injection|text\/pii|http\/security-headers|dockerfile\/lint|dns\/lookup|dns\/propagation|ip\/lookup|pack\/api-health|openapi\/summary|mcp\/inspect|pack\/email-deliverability|pack\/website-audit|pack\/ip-intelligence|pack\/domain-intel|pack\/url-safety)$/.test(p)],
  ["AI", (p) => p.startsWith("/ai/") || /^\/(image|image\/generate|llm\/chat|llm\/inference|transcribe|describe|text-to-speech)$/.test(p)],
  ["Everyday data", (p) => /^\/(weather|weather\/forecast|weather\/current|holidays\/public|pack\/location-brief|geocode\/reverse|geocode\/address|time|holidays|geocode|earthquakes|airport\/status|airport\/lookup|gov\/clinical-trials|sun|moon|country|npm\/downloads|pypi)$/.test(p) || p.startsWith("/econ/") || p.startsWith("/book/")],
];
export const CATEGORY_ORDER = [...CATEGORY_RULES.map(([name]) => name), "Utilities"];
/** Paths placed by name, read before the rules above (10 Nov 2026): a new tool or door adds a line here instead of growing a rule's pattern. */
const CATEGORY_OF_PATH: Readonly<Record<string, string>> = Object.freeze({
  // 1.259.0: the /macro/data door sits with the econ tools it runs, not in Utilities.
  "/macro/data": "Everyday data",
  // Mercator (19 Nov 2026): the new ranking doors keep their canonical's section.
  "/exa/search": "Web, documents and search", "/web/read": "Web, documents and search", "/web-research": "Web, documents and search",
  "/chat/completions": "AI", "/token-price-api": "Prices and DeFi",
  // 1.345.0 (23 Nov 2026): the honeypot door keeps /token-report's Prices and DeFi section.
  "/honeypot/check": "Prices and DeFi",
  // 1.303.0 (19 Nov 2026): Agent402 task-worded doors keep their canonical chain-read section.
  "/erc20/balance": "Chain data", "/token/balance": "Chain data", "/block/number": "Chain data",
  // 1.304.0 (20 Nov 2026): big-paying-job doors keep their canonical section.
  "/full-website-audit": "Web, documents and search", "/web/extraction": "Web, documents and search",
  "/website/audit": "Company, compliance and checks",
  "/text-to-speech-generate": "AI", "/sentiment/analysis": "AI", "/image/generation": "AI",
  // 1.309.0 (20 Nov 2026): the crypto/coin research doors keep their canonical pack section.
  "/crypto/research": "Prices and DeFi", "/coin/research": "Prices and DeFi",
  // 1.312.0 (20 Nov 2026): the lead-enrichment door keeps the canonical company section.
  "/lead/enrichment": "Company, compliance and checks",
  // 20 Nov 2026: round-13 exact-phrase doors keep their canonical sections.
  "/speech/to-text": "AI", "/pdf/to-text": "Web, documents and search", "/web/scraping": "Web, documents and search",
  "/news/sentiment": "Web, documents and search",
  // 1.306.0 (20 Nov 2026): market/DEX/whale/orderbook doors keep their canonical section.
  "/market/data": "Prices and DeFi", "/dex/pools": "Prices and DeFi", "/orderbook-live": "Prices and DeFi",
  "/whale/alert": "Chain data",
  // 1.315.0 (20 Nov 2026): weather doors keep their canonical section (our top earner).
  "/weather-api": "Everyday data", "/live-weather": "Everyday data", "/48-hour-forecast": "Everyday data",
  "/perpetual/funding/rates": "Prices and DeFi", // fix: 1.318.0 door was missing its section
  // 1.312.0 (20 Nov 2026): check-before-paying doors keep their canonical section.
  "/check-x402-endpoint-before-paying": "Company, compliance and checks", "/vet-x402-seller": "Company, compliance and checks",
  "/verify-x402-payment": "Company, compliance and checks",
  // 1.180.0 (14 Nov 2026): at the top, away from lines other queued releases edit.
  "/transcribe/long": "AI", "/text-to-speech/lite": "AI", "/transcribe/summary": "AI", "/transcribe/speakers": "AI", "/subtitles/translate": "AI", "/dub": "AI", "/voice/agent": "AI", "/dialogue": "AI", "/text-to-speech/captions": "AI", "/audio/transcribe": "AI", // 1.192.0: they fell to Utilities
  "/invoice/check": "Company, compliance and checks",
  "/linkedin/profile": "Company, compliance and checks", "/linkedin/company-posts": "Web, documents and search", "/x/search": "Web, documents and search",
  "/cve": "Company, compliance and checks",
  // 17 Nov 2026: lead and contact packs (src/routes/packs-lead.ts).
  "/pack/email-verify": "Company, compliance and checks", "/pack/contact-verify": "Company, compliance and checks", "/pack/vendor-check": "Company, compliance and checks",
  "/se/company": "Company, compliance and checks",
  "/no/company": "Company, compliance and checks",
  "/fi/company": "Company, compliance and checks",
  "/fr/company": "Company, compliance and checks",
  "/company/search": "Company, compliance and checks",
  "/pack/kyb-eu": "Company, compliance and checks", // 1.197.0
  "/payee/check": "Company, compliance and checks", // payee records
  "/payee/plan": "Company, compliance and checks", // payee records, step A
  "/pack/counterparty-full": "Company, compliance and checks", "/pack/einvoice-check": "Company, compliance and checks", // business packs, 16 Nov 2026
  "/pack/company-brief": "Company, compliance and checks", // 12 Dec 2026
  "/law/search": "Company, compliance and checks",
  "/cz/company": "Company, compliance and checks", "/ee/company": "Company, compliance and checks",
  "/x402/payout-check": "Company, compliance and checks", "/x402/seller-record": "Company, compliance and checks", "/x402/receipt": "Company, compliance and checks",
  "/audit/contract": "Company, compliance and checks", "/contract/audit": "Company, compliance and checks",
  "/perp/funding": "Prices and DeFi",
  "/pack/token-flows": "Prices and DeFi", "/token/flow": "Prices and DeFi", "/token/who-bought-sold": "Prices and DeFi", // 18 Nov 2026: token flows
  "/pack/token-safety": "Prices and DeFi", // 12 Dec 2026
  "/phishing/check": "Company, compliance and checks", "/url/safety-check": "Company, compliance and checks", "/merchant/trust": "Company, compliance and checks", // 18 Nov 2026: phishing blocklists
  "/stablecoin/charts": "Prices and DeFi",
  "/document/text": "Web, documents and search", "/document/extract": "Web, documents and search", "/page/find": "Web, documents and search", "/site/crawl": "Web, documents and search",
  "/gpt/pricing": "Utilities", "/claude/pricing": "Utilities", "/grok/pricing": "Utilities", "/minimax/pricing": "Utilities",
  "/solana/price": "Utilities", "/ethereum/price": "Utilities", // with /crypto/price, the tool they run
  "/time/now": "Everyday data", "/weather/alerts": "Everyday data", "/weather/history": "Everyday data", "/fx/history": "Prices and DeFi", "/timezone/convert": "Everyday data",
  "/arxiv/search": "Web, documents and search", "/page/markdown": "Web, documents and search",
  "/cve/lookup": "Company, compliance and checks", "/github/user": "Company, compliance and checks", "/wiki/summary": "Web, documents and search",
  "/market/trending": "Prices and DeFi", "/market/ohlcv": "Prices and DeFi", "/commodity/price": "Prices and DeFi", "/market/is-open": "Prices and DeFi", "/rss/parse": "Web, documents and search",
  "/sec/financials": "Company, compliance and checks", "/stock/fundamentals": "Company, compliance and checks", "/income-statement": "Company, compliance and checks",
  "/einvoice/create": "Company, compliance and checks", "/einvoice/validate": "Company, compliance and checks", "/einvoice/to-json": "Company, compliance and checks",
});
export const categoryOf = (path: string) => (Object.hasOwn(CATEGORY_OF_PATH, path) ? CATEGORY_OF_PATH[path] : CATEGORY_RULES.find(([, match]) => match(path))?.[0] ?? "Utilities");
/**
 * Smaller MCP servers, one per catalog section, at /mcp/<slug>. Many MCP clients cap or slow
 * down past a few dozen tools, and every listed tool costs the agent context.
 */
export const MCP_BUNDLES: Readonly<Record<string, string>> = Object.freeze({
  prices: "Prices and DeFi",
  chain: "Chain data",
  web: "Web, documents and search",
  compliance: "Company, compliance and checks",
  ai: "AI",
  everyday: "Everyday data",
  utilities: "Utilities",
});
/** What a server's tools/list shows of its tools: entry paths (second names, ENTRY_OF) run by name and are not listed. */
export const mcpListed = <T extends { path: string }>(tools: readonly T[]) => tools.filter((e) => !Object.hasOwn(ENTRY_OF, e.path));
export const mcpBundleTools = (slug: string) =>
  Object.hasOwn(MCP_BUNDLES, slug) ? ENDPOINTS.filter((e) => categoryOf(e.path) === MCP_BUNDLES[slug]) : undefined;

/**
 * Hand-picked MCP servers, one per product (14 Nov 2026), at /mcp/<slug> beside the section servers. Glama scores every
 * registry entry on its own: the section servers lost points for size and overlap (compliance: 62 tools, "an agent cannot
 * reliably tell which of these to choose"), while small single-purpose servers rank first in its searches. So each of
 * these holds a few canonical tools with distinct jobs: no entry paths (second names), no packs that repeat its tools.
 * `kinds` and `pick` replace the catalog-wide wording in the server's instructions, so it describes only what it offers.
 */
export const FOCUSED_SERVERS: Readonly<Record<string, { title: string; registry: string; kinds: string; pick: string; paths: readonly string[] }>> = Object.freeze({
  documents: {
    title: "Documents to text",
    registry: "PDF, Word, Excel, PowerPoint and web pages to Markdown; invoice fields as JSON",
    kinds: "documents and web pages to text: PDF text page by page, Word, Excel and PowerPoint to Markdown, named fields from a document as JSON, and web pages as clean Markdown",
    pick: "Pick by task: a PDF's text, page by page → pdf_text; a .docx, .xlsx, .pptx or PDF as Markdown → document_text; named fields (invoice number, totals, line items) as JSON → document_extract; a web page as Markdown → extract (pages built with JavaScript: extract_rendered).",
    paths: ["/pdf/text", "/document/text", "/document/extract", "/extract", "/extract/rendered"],
  },
  "company-check": {
    title: "Company and VAT check",
    registry: "EU VAT (VIES), Nordic and French company registers, LEI and OFAC sanctions checks",
    kinds: "company checks: EU VAT number validation through VIES, the Swedish, Norwegian, Finnish and French company registers, LEI lookup, OFAC sanctions screening and a company profile by name or domain",
    pick: "Pick by task: is an EU VAT number valid, and whose is it → vat_validate; a company in Sweden → se_company, Norway → no_company, Finland → fi_company, France → fr_company (by registration number or name); a Legal Entity Identifier → lei_lookup; is a person, company or wallet on the OFAC list → sanctions_check; a company's profile by name or website → company.",
    paths: ["/vat/validate", "/company/search", "/law/search", "/se/company", "/no/company", "/fi/company", "/fr/company", "/lei/lookup", "/sanctions/check", "/company"],
  },
  // 15 Nov 2026, owner: "start selling more voice calls". About 20 voice calls a week, all found through the big catalog;
  // no small voice server existed for Glama or MCP clients to rank.
  voice: {
    title: "Speech to text and text to speech",
    registry: "Transcribe audio and video (SRT/VTT subtitles, an hour for $0.05) and text to speech as MP3",
    kinds: `voice: speech to text for audio and video files with SRT or VTT subtitles and word timings (Whisper large-v3-turbo, 90+ languages, up to an hour in one call), a summary of a recording, and text to speech as an MP3 file (Deepgram Aura voices, ${HOSTED_LANGUAGE_COUNT} languages)`,
    pick: "Pick by task: a short audio or video clip to text, subtitles or word timings → transcribe; a recording up to 60 minutes (MP3 or WAV, up to 25 MB) → transcribe_long; the gist and action points of a recording → transcribe_summary; who said what, with speaker labels → transcribe_speakers; subtitles in another language → subtitles_translate; a clip spoken again in English or Spanish → dub; a voice bot that hears a question and answers aloud → voice_agent; up to 2,000 characters as one MP3 → text_to_speech; the same with subtitles timed to the voice → text_to_speech_captions; a script with several speakers as one MP3 → dialogue.",
    paths: ["/transcribe", "/transcribe/long", "/transcribe/summary", "/transcribe/speakers", "/subtitles/translate", "/dub", "/voice/agent", "/text-to-speech", "/text-to-speech/captions", "/dialogue"],
  },
});
export const focusedServerTools = (slug: string) =>
  Object.hasOwn(FOCUSED_SERVERS, slug) ? FOCUSED_SERVERS[slug].paths.map((p) => ENDPOINTS.find((e) => e.path === p)).filter((e): e is Endpoint => Boolean(e)) : undefined;
/** Tools shown first on the homepage. */
const START_HERE = ["/extract", "/price/token", "/wallet/portfolio", "/check/counterparty", "/company", "/pdf/text"];
export const byCategory = () => CATEGORY_ORDER.map((name) => ({ name, tools: ENDPOINTS.filter((e) => categoryOf(e.path) === name) })).filter((g) => g.tools.length);

/**
 * Page title. x402scan scrapes it as the origin title and puts it in the search text of every one of
 * our resources (origin title | resource description | origin description | tags), so it names what
 * buyers search for, not just a tool count.
 */
// Google Search Console ownership (URL-prefix property for the worker origin, added by the owner on 2026-10-20). Public by design.
const GOOGLE_SITE_VERIFICATION = "HeQjGo464TFyKSavKXvOaOF3C2o62GLeO5XySvLiHco";
/** What a tool does first, then its fine print: directories and agents read the opening words to pick a tool. */
export const fullDescription = (e: Pick<Endpoint, "description"> & { details?: string }) => e.details ? `${e.description} Details: ${e.details}` : e.description;

export const PAGE_TITLE = `${SERVICE_NAME}: token prices, wallet and chain data, OFAC sanctions screening, web and PDF reading. ${TOOL_COUNT} tools, ${FREE_CALLS_PER_CALLER} free calls over MCP, then from ${LOWEST_PRICE}`;

/**
 * One-click installs of the MCP server: Cursor and VS Code deep links (each opens the editor's own "add server"
 * prompt), the Claude Code command and the Claude.ai/ChatGPT connector URL. Directories send developers to the
 * homepage and the README; before these, both only showed the bare URL to copy.
 * Since 1.132.0 the links, the command and our own packages (Claude plugin, Gemini extension, npm client) connect the
 * compact server, /mcp/compact: three tools instead of several hundred definitions in the assistant's context. `full`
 * is the server with every tool as its own definition: /mcp/all since 16 Nov 2026, when /mcp itself got a small list.
 */
export function mcpInstallLinks(origin: string) {
  const url = `${origin}/mcp/compact`;
  const vscodeConfig = encodeURIComponent(JSON.stringify({ name: "agent-data-tools", type: "http", url }));
  return {
    url,
    full: `${origin}/mcp/all`,
    cursor: `cursor://anysphere.cursor-deeplink/mcp/install?name=agent-data-tools&config=${encodeURIComponent(btoa(JSON.stringify({ url })))}`,
    vscode: `vscode:mcp/install?${vscodeConfig}`,
    vscodeInsiders: `vscode-insiders:mcp/install?${vscodeConfig}`,
    claudeCode: `claude mcp add --transport http agent-data-tools ${url}`,
    claudeAi: `${origin}/mcp/account`,
    // The npm client (clients/agent-data-tools, 1.4.1): writes the client's MCP configuration, or runs a local stdio bridge.
    npx: "npx -y agent-data-tools setup",
  };
}

/** Human-readable front page for people arriving from a directory listing. */
export function homePage(origin: string, payTo: string, trialsEnabled = false, demo?: ReaderDemo) {
  const clientExample = paymentClientExample(origin, payTo, "/extract", "url=https%3A%2F%2Fexample.com", "ordinary");
  const install = mcpInstallLinks(origin);
  const row = (e: (typeof ENDPOINTS)[number]) =>
    `<tr><td class="path"><a href="/tools/${esc(toolSlug(e.path))}"><code>${esc(e.path)}</code></a></td><td>${esc(e.summary)}</td><td class="price">${esc(e.price)}</td></tr>`;
  const starters = START_HERE.map((p) => ENDPOINTS.find((e) => e.path === p)).filter((e): e is (typeof ENDPOINTS)[number] => Boolean(e));
  const head = "<tr><th>Endpoint</th><th>What it does</th><th>Price</th></tr>";
  const rows = [
    `<h3 class="cat">Start here</h3><div class="wrap"><table>${head}${starters.map(row).join("")}</table></div>`,
    ...byCategory().map((g) => `<h3 class="cat">${esc(g.name)} (${g.tools.length})</h3><div class="wrap"><table>${head}${g.tools.map(row).join("")}</table></div>`),
  ].join("");
  // Per-tool details live on /tools/<slug> (10 Nov 2026): repeating all of them here made this page 800 KB and a duplicate of 660 pages.
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(PAGE_TITLE)}</title>
<link rel="canonical" href="${esc(origin)}/">
<meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION}">
<meta name="description" content="${esc(SERVICE_SUMMARY)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SERVICE_NAME)}">
<meta property="og:title" content="${esc(PAGE_TITLE)}">
<meta property="og:description" content="${esc(SERVICE_SUMMARY)}">
<meta property="og:url" content="${esc(origin)}/">
<meta property="og:image" content="${esc(origin)}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(SERVICE_NAME)}: pay-per-call data tools for AI agents over x402">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(origin)}/og.png">
<style>
:root { --bg:#fbfaf7; --fg:#1d1b16; --muted:#6b665c; --line:#e3ded3; --accent:#0b6e4f; --code:#f1ede4; }
@media (prefers-color-scheme: dark) { :root { --bg:#15140f; --fg:#ece8dd; --muted:#a39d8f; --line:#2e2b23; --accent:#5fd0a5; --code:#221f18; } }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif; }
main { max-width:860px; margin:0 auto; padding:40px 16px 64px; }
h1 { font-size:2rem; margin:0 0 8px; letter-spacing:-0.01em; }
h2 { font-size:1.15rem; margin:40px 0 12px; }
h3 { font-size:1rem; margin:0 0 6px; display:flex; gap:12px; align-items:baseline; flex-wrap:wrap; }
h3.cat { display:block; margin:24px 0 8px; }
p { margin:0 0 12px; }
.lead { color:var(--muted); font-size:1.05rem; }
code { background:var(--code); padding:2px 6px; border-radius:4px; font:0.9em ui-monospace,Consolas,monospace; overflow-wrap:anywhere; }
table { width:100%; border-collapse:collapse; }
td, th { text-align:left; padding:8px 10px 8px 0; border-bottom:1px solid var(--line); vertical-align:top; }
.price, .path { white-space:nowrap; }
.price { color:var(--accent); font-weight:600; }
section { border-top:1px solid var(--line); padding:18px 0 6px; }
ul { margin:0 0 12px; padding-left:20px; }
a { color:var(--accent); overflow-wrap:anywhere; }
.ex, .note { color:var(--muted); font-size:0.92rem; }
.wrap { overflow-x:auto; }
pre { overflow-x:auto; padding:16px; border:1px solid var(--line); border-radius:6px; background:var(--code); white-space:pre; }
pre code { padding:0; background:transparent; }
.start { border:1px solid var(--line); border-radius:8px; padding:4px 18px 8px; margin:18px 0 26px; }
.start h2 { margin:14px 0 6px; font-size:1.1rem; } .start li { margin:8px 0; }
.install { display:flex; flex-wrap:wrap; gap:8px; margin:8px 0 4px; } .install a { display:inline-block; padding:6px 12px; border:1px solid var(--line); border-radius:6px; text-decoration:none; font-weight:600; }
input,select,button{font:inherit;padding:8px;max-width:100%}label{display:inline-block;margin:6px 10px 6px 0}#reader-url{display:block;width:100%;min-width:min(600px,75vw)}#reader-builder-error{color:#b24430}button{cursor:pointer}nav a{line-height:2}${readerBuyingCss}</style>
</head>
<body>
<main>
<h1>${esc(SERVICE_NAME)}</h1>
<p class="lead">${esc(SERVICE_SUMMARY)}</p>
<p><strong>APIs for developers, by monthly plan or pay as you go:</strong> ${PRODUCTS.map((p) => `<a href="/${p.slug}">${esc(p.name)}</a>`).join(" · ")}</p>
${firstCallHtml(origin, trialsEnabled)}
<section class="start" aria-label="Get started"><h2>Get started</h2><ol>
<li><strong>Try it free from Claude, Cursor or any MCP client.</strong> Add <code>${esc(origin)}/mcp</code> as a remote MCP server. The first ${FREE_CALLS_PER_CALLER} successful calls on ${FREE_TOOLS_KIND} are free (${FREE_NOT_FOR}), and failed calls never count.
<div class="install"><a href="${esc(install.cursor)}">Add to Cursor</a><a href="${esc(install.vscode)}">Install in VS Code</a><a href="${esc(install.vscodeInsiders)}">VS Code Insiders</a></div>
Claude Code: <code>${esc(install.claudeCode)}</code>. Any of these, or Claude Desktop, from a terminal: <code>${esc(install.npx)}</code> (it prints or writes the configuration for the client you name). To pay per call from your own wallet with no account, start <code>npx -y agent-data-tools mcp</code> with <code>AGENT_DATA_TOOLS_WALLET_KEY</code> set (USDC on Base, $0.10 a call and $1 a day at most by default); for the Vercel AI SDK, <code>agent-data-tools/ai-sdk</code>: <a href="/guides/ai-sdk">AI SDK and wallet guide</a>. These connect the compact server, <code>${esc(install.url)}</code>: three tools that find, describe and run any tool in the catalog at the same prices, so your assistant's context stays small. AI chat apps that take a connector URL: add a custom connector with <code>${esc(install.claudeAi)}</code>. For every tool as its own definition, connect <code>${esc(install.full)}</code>, or one section, such as <code>${esc(origin)}/mcp/web</code> or <code>/mcp/chain</code>.</li>
<li><strong>Pay by card, no wallet.</strong> <a href="/credits">Buy credits from $1</a> (1,000 credits; most tools cost 10, simple ones 2). The key works over HTTP (<code>Authorization: Bearer adt_…</code>, or <code>api_key=adt_…</code> in the URL for clients that can only fetch a URL) and MCP.</li>
<li><strong>Agents with a wallet pay per call:</strong> x402 (USDC on Base, Polygon, Arbitrum or Solana) or MPP (Tempo). Terms are in every 402; see <a href="/llms.txt">llms.txt</a>.</li>
</ol></section>
${readerBuyingHtml(origin, READER_VERSION, TOOL_COUNT, demo)}
<p><strong>Guides by job:</strong> ${TASK_GUIDES.slice(0, 8).map((g) => `<a href="/guides/${g.slug}">${esc(g.phrase)}</a>`).join(" · ")} · <a href="/guides">all ${TASK_GUIDES.length} guides</a></p>
<p><a href="/guides/web-reading">Full reader guide, three-page research workflow and failure handling</a> · <a href="/guides/sitemap">Discover documentation URLs from a sitemap for $0.002</a> · Secondary tool: <a href="/guides/bitcoin-fees">Bitcoin fees for $0.002</a></p>

<h2 id="tools" tabindex="-1">Tools and prices: all ${TOOL_COUNT}${ENDPOINTS.length > TOOL_COUNT ? ` (${ENDPOINTS.length} paths: some tools also answer under a second name)` : ""}</h2>
${rows}

<h2>How paying works</h2>
<p>Call any endpoint. Without payment it answers <code>402 Payment Required</code> with a <code>PAYMENT-REQUIRED</code> header describing the price in USDC on Base (x402 v2, exact scheme) and a <code>WWW-Authenticate: Payment</code> challenge for MPP (USDC on Base or USDC.e on Tempo). An x402 client signs the payment and retries with a <code>PAYMENT-SIGNATURE</code> header; an MPP client (mppx) answers the challenge in <code>Authorization: Payment</code>. Calls that fail are not charged.</p>
<p>${esc(trialNote(trialsEnabled))}</p>
<p class="note">Payments go to <code>${esc(payTo)}</code> on Base.</p>
<p><strong>Speak OpenAI already?</strong> Point an OpenAI SDK at <code>${origin}/v1</code>: <code>POST /v1/chat/completions</code>, <code>POST /v1/responses</code>, <code>POST /v1/embeddings</code>, <code>POST /v1/images/generations</code> and <code>POST /v1/audio/speech</code> run the same paid tools at the same prices (Llama 4 Scout with function calling at ${catalogEndpoint(CHAT_TOOL_PATH).price}, Llama 3.3 70B or gpt-oss-120b at ${catalogEndpoint(CHAT_LARGE_TOOL_PATH).price} by model name, BGE-M3 embeddings at ${catalogEndpoint(EMBED_TOOL_PATH).price}). Pay with an x402 or MPP fetch wrapper, or use a card-credit key as the SDK apiKey. GET-only clients send the same inputs in the query (<code>/v1/chat/completions?prompt=…</code>).</p>
    <p><strong>No crypto wallet? Pay by card.</strong> <a href="/credits">Buy prepaid credits</a> ($1, $5, $20 or $100) and get an API key; send it as <code>Authorization: Bearer adt_…</code> on any call or on the MCP server, or as <code>api_key=adt_…</code> in the URL when your client can only fetch a URL. Same prices, and failed calls cost nothing.</p>

<h2>Advanced TypeScript client</h2>
<p>Install with <code>npm install @x402/fetch @x402/evm viem</code> and <code>npm install --save-dev typescript tsx @types/node</code>. Save this as <code>client.ts</code> and run <code>npx tsx client.ts</code>. It reads the private key only from the environment, pins Base, this service's recipient and Base USDC, and caps spend at the <code>/extract</code> price. It does not request a free trial. Most tools cost ${USUAL_PRICE} and nine in ten ${ORDINARY_PRICE} or less; a few cost up to ${TOP_PRICE}, so raise the cap to call those.</p>
<pre class="client-example"><code>${esc(clientExample)}</code></pre>

<p class="note">GlyphTools is a service of <a href="/about">SpellzCode</a>, Sweden · <a href="/status">Status</a> · <a href="/changelog">Changelog</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/support">Support</a></p>

<h2>For agents and developers</h2>
<ul>
<li>MCP server (streamable HTTP): <code>${esc(origin)}/mcp</code>. Smaller servers, one per section: ${Object.keys(MCP_BUNDLES).map((slug) => `<code>/mcp/${slug}</code>`).join(", ")}</li>
<li><a href="/openapi.json">OpenAPI 3.1 description</a></li>
<li><a href="/status">Reliability: success rate and last success per tool over 7 days</a></li>
<li><a href="/.well-known/seller-evidence.json">Signed seller evidence: 30-day settlement totals (including credit packs, not proof of paid tool delivery) and reliability, verifiable by the published Ed25519 key</a></li>
<li><a href="/llms.txt">llms.txt</a></li>
<li><a href="/.well-known/x402">x402 resource list</a></li>${EXTRA_LINKS.map((l) => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join("")}
</ul>

<h2>Endpoint details</h2>
<p>Every tool has its own page with its inputs, a request you can copy, a result and a free run: follow a tool's link in <a href="#tools">Tools and prices</a> above, or browse <a href="/tools">all tools</a>.</p>
</main>
</body>
</html>`;
}

/**
 * EIP-191 signatures of the bare public origin ("https://agent-data-tools.revmesh2074.workers.dev")
 * by the PAY_TO wallet. x402scan and AgentCash read them from openapi.json and then list the
 * origin as ownership_verified. Produce one with scripts/sign-ownership-proof.mjs; a test
 * rejects any entry that does not recover to PAY_TO. Signatures are public, not secrets.
 */
export const OWNERSHIP_PROOFS: readonly string[] = [
  // EIP-191 signature of the bare origin by PAY_TO (the desk's income wallet, a plain key held by Eyconomics on the
  // owner's PC since 2026-11-07; it replaced the Coinbase Wallet account so tool income can be swept and invested
  // without a click). A plain EOA signature: CI recovers it offline with scripts/check-ownership-proofs.mjs.
  "0x04e3d8999bc5f3147fc91e439fef915328e3d02ccac5fe874859d4d3b3df435e38945d7b4ab8ca53317c5d1396ff8692a3919a607933b9168e61f25e7446c75f1b",
];

type MppOffer = { mpp: { method: string; intent: string; currency: string } };
/** `mpp`: the MPP offers each tool also accepts (lib/mpp-evm.ts, lib/mpp-tempo.ts), declared next to x402 while on. */
export function openApi(origin: string, trialsEnabled = false, mpp: readonly MppOffer[] = []) {
  const guidance = `${GUIDANCE} ${clientGuidance()} ${trialNote(trialsEnabled)} No USDC wallet: buy card credits at ${origin}/credits and send the key as Authorization: Bearer adt_….`;
  return {
    openapi: "3.1.0",
    info: {
      title: SERVICE_NAME,
      version: MCP_SERVER_VERSION,
      description: SERVICE_SUMMARY,
      contact: { name: "SpellzCode support", email: SUPPORT_EMAIL, url: `${origin}/support` },
      termsOfService: `${origin}/terms`,
      "x-status": `${origin}/status`,
      "x-guidance": guidance,
      "x-card-credits": `${origin}/credits`,
    },
    externalDocs: { description: "Reader buying guide, real examples and capped CLI", url: `${origin}/guides/web-reading` },
    // Optional alternative to x402, so not applied as a requirement on any operation.
    components: { securitySchemes: { cardCredits: { type: "http", scheme: "bearer", description: `Optional: an adt_ API key bought by card at ${origin}/credits pays any call instead of x402.` } }, ...TOOL_ERROR_COMPONENTS },
    // x-agentcash-provenance is the current field; x-discovery is the older one some indexers still read.
    ...(OWNERSHIP_PROOFS.length
      ? { "x-agentcash-provenance": { ownershipProofs: [...OWNERSHIP_PROOFS] }, "x-discovery": { ownershipProofs: [...OWNERSHIP_PROOFS] } }
      : {}),
    servers: [{ url: origin }],
    paths: completeResponses({ ...openAiOpenApiPaths(origin, { small: catalogEndpoint(CHAT_TOOL_PATH).price, large: catalogEndpoint(CHAT_LARGE_TOOL_PATH).price }, mpp), ...openAiEmbeddingsOpenApiPath(origin, catalogEndpoint(EMBED_TOOL_PATH).price, mpp), ...openAiImagesOpenApiPath(origin, catalogEndpoint(IMAGE_TOOL_PATH).price, mpp), ...openAiSpeechOpenApiPath(origin, { short: catalogEndpoint(SPEECH_TOOL_PATH).price, long: catalogEndpoint(SPEECH_LONG_TOOL_PATH).price }, mpp), ...openAiVoicesOpenApiPath(), ...voiceFrontsOpenApiPaths(origin, { speechShort: catalogEndpoint(SPEECH_TOOL_PATH).price, speechLong: catalogEndpoint(SPEECH_LONG_TOOL_PATH).price, transcribe: catalogEndpoint("/transcribe").price, transcribeLong: catalogEndpoint("/transcribe/long").price }, mpp),...anthropicMessagesOpenApiPath(origin, { small: catalogEndpoint(CHAT_TOOL_PATH).price, large: catalogEndpoint(CHAT_LARGE_TOOL_PATH).price }, mpp),...openAiResponsesOpenApiPath(origin, { small: catalogEndpoint(CHAT_TOOL_PATH).price, large: catalogEndpoint(CHAT_LARGE_TOOL_PATH).price }, mpp), ...Object.fromEntries(
      salesOrdered(ENDPOINTS).map((e) => [
        e.path,
        {
          get: {
            operationId: mcpName(e.path),
            summary: e.summary,
            // An entry path is a second name for a tool (routes/entry-paths.ts). 4 Dec 2026 (Orthogonal's review: "mark the
            // alias routes as such"): the operation names its canonical tool, in x-alias-of and in its first sentence.
            description: Object.hasOwn(ENTRY_OF, e.path)
              ? `${aliasSentence(e as Endpoint)} ${fullDescription(e as Endpoint)}`
              : fullDescription(e as Endpoint),
            ...(Object.hasOwn(ENTRY_OF, e.path) ? { "x-alias-of": ENTRY_OF[e.path] } : {}),
            ...(e.path === "/sitemap" ? { externalDocs: { description: "Discover documentation URLs before choosing pages to read", url: `${origin}/guides/sitemap` } } : {}),
            ...(e.path === "/extract" ? { externalDocs: { description: "Read a public documentation page for $0.002", url: `${origin}/guides/web-reading` } } : {}),
            ...(e.path === "/package-audit" ? { externalDocs: { description: "Dependency audit buying guide and capped client", url: `${origin}/guides/dependency-audit` } } : {}),
            // Every other operation links its own tool page (examples, inputs, curl/Node/Python), which directories such as Orthogonal read per endpoint.
            ...(e.path === "/sitemap" || e.path === "/extract" || e.path === "/package-audit" ? {} : { externalDocs: { description: "Tool page with inputs and examples", url: `${origin}/tools/${toolSlug(e.path)}` } }),
            tags: e.tags,
            // Shape required by x402scan's discovery spec. Amount is decimal USD. x402 tooling keeps reading the
            // x402 entry; MPP directories (MPPScan) read the mpp one.
            "x-payment-info": paymentInfo({ amount: e.price }, mpp),
            parameters: ((alt) => Object.entries(e.params).map(([name, p]) => ({
              name,
              in: "query",
              required: p.required ?? false,
              description: p.description,
              schema: { type: p.type, ...(p.enum ? { enum: p.enum } : {}) },
              // An empty example means "no example to offer" (see bazaarInputProperties): planners fill parameters from it.
              ...(p.example !== "" && !alt.has(name) ? { example: p.example } : {}),
            })))(alternativeInputs(e.params)),
            responses: {
              "200": {
                description: "Result",
                content: {
                  "application/json": {
                    // 18 Nov 2026 (owner: "Drop example bodies"): the full example answer is no longer repeated here (256 KB of the
                    // 2 MB cap); each tool's page, its 402 body and its Bazaar listing still carry it.
                    schema: (e as Endpoint).outputSchema ?? schemaFromExample(e.outputExample),
                  },
                },
              },
              "402": { description: "Payment Required" },
              ...TOOL_ERROR_REFS,
            },
          },
        },
      ]),
    ) }),
  };
}

type Operation = { responses?: Record<string, { description?: string; content?: Record<string, { schema?: unknown; example?: unknown }> }> };

/**
 * Every 200 an agent can be charged for describes its body: a GET variant without content takes its POST's 200, and
 * a 200 with only an example gets a schema derived from it (MPP discovery warns "output-schema-missing" otherwise).
 */
// What a tool answers when it does not deliver, documented once and referenced from every tool (11 Nov 2026). Coinbase's
// curation requirements ask for "documented error responses"; until now each tool said only "400: Invalid input".
// A payment is settled only after the tool succeeded, so none of these is charged. The body is what src/index.ts
// writes: `error` always, `code` on the named conditions, `inputs` and `example` on a 400.
/**
 * 4 Dec 2026 (Orthogonal's documentation review): a tool that takes one input OR another ("give orgnr or name", "lat and
 * lon, instead of city") published an example on every alternative, so a client that filled in every example sent both
 * and got a 400. The alternative, the parameter whose description says "instead of <another parameter>" or starts
 * "Or", keeps its description and loses its example; the main input keeps the one example a planner fills in.
 */
export const alternativeInputs = (params: Endpoint["params"]): Set<string> => {
  const names = Object.keys(params);
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]));
  const out = new Set<string>();
  names.forEach((name, i) => {
    const d = params[name]!.description;
    const m = /(?<!with or )instead of (?:a |an |the )?([A-Za-z_]+)/i.exec(d);
    const other = m ? lower.get(m[1]!.toLowerCase()) : undefined;
    if (other && other !== name && params[other]!.example !== "") out.add(name);
    else if (/^Or\b/.test(d) && names.slice(0, i).some((n) => !out.has(n) && params[n]!.example !== "")) out.add(name);
  });
  return out;
};

const errorResponse = (description: string) => ({ description, content: { "application/json": { schema: { $ref: "#/components/schemas/ToolError" } } } });
export const TOOL_ERROR_COMPONENTS = {
  schemas: {
    ToolError: {
      type: "object", required: ["error"],
      properties: {
        error: { type: "string", description: "What went wrong, in plain words" },
        code: { type: "string", description: "A stable name for the condition, when it has one (for example TARGET_UNAVAILABLE)" },
        inputs: { type: "object", description: "On a 400: the tool's inputs and which are required" },
        example: { type: "string", description: "On a 400: a call that works" },
      },
    },
  },
  responses: {
    InvalidInput: errorResponse("Invalid or missing input. Not charged. The body names the inputs and shows a working example."),
    // No 404: a tool that finds nothing answers 422 with code NOT_FOUND (src/index.ts), because routers read a 404 as a broken endpoint.
    Unprocessable: errorResponse("Nothing exists for this input (code NOT_FOUND: unknown name, address, ID or no data), or the input was understood but could not be processed (for example an unreadable page or a reverted contract call). Not charged."),
    SourceFailed: errorResponse("An outside data source or the target site failed or timed out. Not charged; retry."),
    Unavailable: errorResponse("Temporarily unavailable or at capacity. Not charged; retry after the Retry-After header."),
  },
} as const;
export const TOOL_ERROR_REFS = {
  "400": { $ref: "#/components/responses/InvalidInput" },
  "422": { $ref: "#/components/responses/Unprocessable" },
  "502": { $ref: "#/components/responses/SourceFailed" },
  "503": { $ref: "#/components/responses/Unavailable" },
} as const;

export function completeResponses<T extends Record<string, Record<string, unknown>>>(paths: T): T {
  for (const item of Object.values(paths)) {
    const get = item.get as Operation | undefined;
    const post = item.post as Operation | undefined;
    if (get?.responses?.["200"] && !get.responses["200"].content && post?.responses?.["200"]?.content) {
      get.responses["200"] = { ...post.responses["200"], description: get.responses["200"].description ?? post.responses["200"].description };
    }
    for (const op of Object.values(item) as Operation[]) {
      const json = op?.responses?.["200"]?.content?.["application/json"];
      if (json && !json.schema && json.example !== undefined) json.schema = schemaFromExample(json.example as Record<string, unknown>);
    }
  }
  return paths;
}

// Left out of marketplace listings: these run on a limited daily allowance, which a
// subscription plan with a monthly quota could exhaust.
import { CAPACITY_LIMITED } from "./lib/capacity";
import { CHAT_LARGE_TOOL_PATH, CHAT_TOOL_PATH, openAiOpenApiPaths } from "./lib/openai-chat";
import { EMBED_TOOL_PATH, openAiEmbeddingsOpenApiPath } from "./lib/openai-embeddings";
import { IMAGE_TOOL_PATH, openAiImagesOpenApiPath } from "./lib/openai-images";
import { SPEECH_LONG_TOOL_PATH, SPEECH_TOOL_PATH, openAiSpeechOpenApiPath } from "./lib/openai-speech";
import { openAiVoicesOpenApiPath } from "./lib/openai-voices";
import { voiceFrontsOpenApiPaths } from "./lib/voice-fronts-openapi";
import { anthropicMessagesOpenApiPath } from "./lib/anthropic-messages";
import { openAiResponsesOpenApiPath } from "./lib/openai-responses";
import { MODELS } from "./lib/ai";
import { paymentInfo } from "./lib/payment-info";
import { usdcPrepayLine } from "./lib/credits";
import { firstCall } from "./lib/first-call";
/** The agent catalogue page opens with a request that needs no key, and its published answer (lib/first-call.ts). */
function firstCallHtml(origin: string, trials: boolean): string {
  const call = trials ? firstCall(origin) : null;
  return call ? `<section class="start" aria-label="First call"><h2>First call: no key, no wallet</h2><pre><code>${esc(call.curl)}</code></pre><pre><code>${esc(call.output)}</code></pre><p>Add <code>trial=1</code> to a GET request: ${FREE_HTTP_CALLS_PER_CALLER} free successful calls per caller over HTTP (${FREE_CALLS_PER_CALLER} over MCP) on ${FREE_TOOLS_KIND}: ${FREE_NOT_FOR}. Failed calls do not count.</p></section>` : "";
}
export { CAPACITY_LIMITED };

/** The same tools described for an API marketplace, where the marketplace handles payment. */
export function marketplaceOpenApi(origin: string, trialsEnabled = false) {
  const doc = openApi(origin, trialsEnabled);
  return {
    openapi: doc.openapi,
    info: {
      title: SERVICE_NAME,
      version: doc.info.version,
      description:
        "Everyday lookups in one API: currency exchange rates, weather, time zones, email validation, domain DNS and WHOIS, web page text extraction, package metadata and bounded dependency-risk signals, academic paper search, Bitcoin price, fees and address balances, Lightning invoice decoding, ENS names, and Base token, wallet, transaction and gas data. All endpoints are GET and return JSON.",
    },
    servers: doc.servers,
    paths: Object.fromEntries(
      // Tools only: the OpenAI-style /v1 paths are a front for /ai/chat and stay out too.
      (Object.entries(doc.paths) as unknown as [string, { get: { "x-payment-info"?: unknown; responses: Record<string, unknown>; [key: string]: unknown } }][])
        .filter(([path]) => !CAPACITY_LIMITED.has(path) && !path.startsWith("/v1/"))
        .map(([path, item]) => {
          const { "x-payment-info": _payment, responses, ...get } = item.get;
          const { "402": _unpaid, ...rest } = responses;
          return [path, { get: { ...get, responses: { ...rest, "404": { description: "Not found" } } } }];
        }),
    ),
  };
}

export function llmsTxt(origin: string, trialsEnabled: boolean, payTo: string) {
  const clientExample = paymentClientExample(origin, payTo, "/extract", "url=https%3A%2F%2Fexample.com", "ordinary");
  const lines = [
    `# ${SERVICE_NAME}`,
    "",
    `> ${SERVICE_SUMMARY}`,
    "",
    "All endpoints are GET (a POST with a flat JSON body of the same inputs works too), return JSON, and cost a fixed price per successful call. An unpaid request returns HTTP 402 with a PAYMENT-REQUIRED header (x402 v2, exact scheme, USDC on Base) and a WWW-Authenticate: Payment challenge (MPP: evm/charge with USDC on Base, or tempo/charge with USDC.e on Tempo). Pay with x402 (sign and retry with PAYMENT-SIGNATURE) or with MPP (an mppx client answers the challenge in Authorization: Payment; the receipt comes back in Payment-Receipt). With mppx, tempo({ account }) pays the Tempo challenge as is; the evm method needs the token named, because a challenge cannot carry its EIP-712 name: charge({ account, currencies: [assets.base.USDC], networks: [8453] }) from mppx/evm/client. Failed calls (4xx/5xx) are not charged on either path.",
    "",
    trialNote(trialsEnabled),
    "",
    `npm package agent-data-tools: Vercel AI SDK tools (agent-data-tools/ai-sdk) and a local MCP server that can pay each call from your own wallet (AGENT_DATA_TOOLS_WALLET_KEY, USDC on Base): ${origin}/guides/ai-sdk.md`,
    `Products for people who pay by card (a monthly plan or one-off packs, one API key; code in curl, Python and Node.js): ${PRODUCTS.map((p) => `${p.name}: ${origin}/${p.slug}`).join("; ")}. EU VAT number formats and a check per country: ${origin}/vat-number-check.`,
    `Guides by job (what to call, the request in every way an agent can make it): ${TASK_GUIDES.map((g) => `${g.phrase}: ${origin}/guides/${g.slug}.md`).join("; ")}. Index: ${origin}/guides.`,
    "",
    `No USDC wallet? Pay by card instead: buy prepaid credits at ${origin}/credits ($1 = 1,000 credits, $5 = 5,000, $20 = 22,000, $100 = 125,000; 1 credit = $0.001, the same prices as x402). You get an API key; send it as \`Authorization: Bearer adt_…\` or \`X-API-Key\` on any tool call or on the MCP server, or as \`api_key=adt_…\` in the tool URL when your client can only fetch a URL, and no x402 payment is needed. Failed calls are refunded. Balance: ${origin}/credits/balance. A key that travels in URLs can end up in logs; rotate it at POST ${origin}/credits/rotate if it was shared.`,
    "",
    `Which tool for a job: GET ${origin}/find?need=<the job in plain words> is free and answers with the exact calls, inputs and prices from this catalog. ${usdcPrepayLine(origin)} To add credits to a key later, send it as X-API-Key on the same request.`,
    `Small task-focused MCP servers for agents that want a short tool list: ${Object.entries(FOCUSED_SERVERS).map(([slug, s]) => `${s.title}: ${origin}/mcp/${slug}`).join("; ")}.`,
    "",
    `Agent skill for the whole catalog (which path for which job, how to pay): ${origin}/skills/agent-data-tools/SKILL.md; discovery index ${origin}/.well-known/agent-skills/index.json; download the SKILL.md into your host's skills folder.`,
    "",
    `Start here: ${origin}/guides/web-reading.md (static web reading, capped HTTP and x402-capable MCP examples, $0.002 per call). Bitcoin fees: ${origin}/guides/bitcoin-fees.md ($0.002).`,
    "",
    `OpenAI-compatible chat: POST ${origin}/v1/chat/completions with the usual {"messages":[...]} body (Llama 4 Scout; "stream": true answers as server-sent events; tools and JSON mode work), same price and payment paths as /ai/chat (${catalogEndpoint(CHAT_TOOL_PATH).price}); model "llama-3.3-70b" or "gpt-oss-120b" routes to /ai/chat-large (${catalogEndpoint(CHAT_LARGE_TOOL_PATH).price}); POST ${origin}/v1/embeddings (one input string, BGE-M3, 1,024 dimensions) is the same front for /ai/embed (${catalogEndpoint(EMBED_TOOL_PATH).price}). POST ${origin}/v1/responses takes the OpenAI Responses shape (input, instructions, max_output_tokens) for the same models and prices. GET ${origin}/v1/models is free. Each of the three also answers GET with the same inputs in the query (prompt= or input=, plus system/instructions, model, max_tokens, temperature) for clients that cannot POST. Proven recipe with the official SDK: new OpenAI({ baseURL: "${origin}/v1", apiKey: "x402", fetch: wrapFetchWithPayment(fetch, client) }) with the @x402/fetch client from the example below; or set apiKey to a card-credit key (adt_…) from ${origin}/credits and no wrapper is needed.`,
    "",
    "Smaller answers: add only=<comma-separated top-level keys> to any tool (for example /btc-fees?only=fastestFee); unknown keys are ignored and no match returns the full result.",
    "",
    `Local MCP adapter: ${origin}/guides/local-mcp.md; download ${origin}/clients/reader/${READER_VERSION}/reader-mcp.mjs. Quotes only by default; explicit paid mode requires a bounded session allowance and per-call maxUsdc. No automatic retries.`,
    "",
    `Portable buyer skill: ${origin}/skills/spellzcode-x402-reader/SKILL.md. Read ${origin}/skills/index.json for installation context; publishing it does not install or authorize spending.`,
    "",
    `Read a specific HTML heading/container with optional section=<exact-id> on /extract, --section on the CLI, or section in local/remote MCP. Scope is explicit in result.section. URL fragments alone do not select. Missing/ambiguous targets fail before settlement. Cached proof: ${origin}/examples/extract/section-result.json.`,
    "",
    `Discover documentation URLs first: ${origin}/guides/sitemap.md. The current standalone client supports quote-sitemap and buy-sitemap with --contains, --max-urls and --offset; each explicit buy remains capped at $0.002.`,
    "",
    `Secondary Bitcoin fee-data entry: node reader-client.mjs quote-btc-fees, then an authorized buy-btc-fees --max-usdc 0.002. No URL or Bitcoin key. Local MCP uses btc_fees_quote/btc_fees_buy under the same process cap as reader/sitemap calls. This buys data in Base USDC, never sends Bitcoin. Guide: ${origin}/guides/bitcoin-fees.md.`,
    "",
    `Dependency audit buying guide: ${origin}/guides/dependency-audit.md (up to 10 pinned package versions, ${catalogEndpoint("/package-audit").price} USDC per successful request; dedicated capped client included).`,
    "",
    "## Buy a static page with the standalone Node CLI",
    "",
    `Download: ${origin}/clients/reader/${READER_VERSION}/reader-client.mjs`,
    `Verify just the CLI download: ${origin}/clients/reader/${READER_VERSION}/reader-client.mjs.sha256. Instructions: ${origin}/guides/web-reading.md. The complete SHA256SUMS list covers all artifacts and requires those files when checked in full.`,
    `Inspect real cached outputs first: ${origin}/examples/extract/manifest.json (demonstrations, not customer receipts).`,
    "Requires Node.js 20.19 or newer. No package installation or TypeScript required.",
    "```sh",
    "node reader-client.mjs quote https://example.com --format both",
    "node reader-client.mjs buy https://example.com --max-usdc 0.002 --format both",
    "```",
    "Quote needs no key and never signs. Buy requires an existing funded Base wallet via X402_PRIVATE_KEY and an explicit positive cap of at most 0.002 USDC. Both support --format text|markdown|both and --max-chars 500..100000. The client pins this service, recipient, native Base USDC and exact payment terms. At most one authorization per invocation; never automatically retry an unknown payment outcome. Keys remain on the buyer device.",
    "Static public HTML/plain text only; no JavaScript rendering, login or paywall access. Input limit 2 MiB, default output 20,000 characters with explicit truncation. Ordinary MCP discovery does not pay automatically.",
    "",
    "## Advanced TypeScript x402 client",
    "",
    `The example below pins Base, this service's PAY_TO recipient and Base USDC, and caps each payment at ${exampleSpendCap().price}, the ordinary per-call price, so it pays for every tool priced at ${exampleSpendCap().price} or less (/extract costs ${catalogEndpoint("/extract").price}). Most tools cost ${USUAL_PRICE} and nine in ten ${exampleSpendCap().price} or less; a few cost up to ${TOP_PRICE}, so raise the cap to call those. It never sends trial=1.`,
    "",
    "Install with `npm install @x402/fetch @x402/evm viem` and `npm install --save-dev typescript tsx @types/node`. Save as `client.ts` and run `npx tsx client.ts`. Set `X402_PRIVATE_KEY` in a secret manager or process environment; never paste it into source or commit it.",
    "",
    "```typescript",
    clientExample,
    "```",
    "",
    "## Start here",
    "",
    // The tools paying agents pick first, in the same order as /discovery/resources.
    ...salesOrdered(ENDPOINTS).slice(0, 12).map((e) => `- GET ${origin}${e.path} (${e.price}): ${e.summary}`),
    "",
    "## Endpoints",
    "",
    ...byCategory().flatMap((g) => [`### ${g.name}`, "", ...salesOrdered(g.tools).flatMap((e) => [
      `#### GET ${e.path} — ${e.price}`,
      fullDescription(e as Endpoint),
      ...Object.entries(e.params).map(([k, p]) => `- \`${k}\` (${p.type}${p.required ? ", required" : ""}): ${p.description}`),
      `Example: ${origin}${e.path}?${exampleQuery(e)}`,
      "",
    ])]),
    "## Machine-readable",
    "",
    `- MCP server (streamable HTTP, same tools and prices): ${origin}/mcp (lists find_tool, describe_tool, call_tool and the most used tools, and runs every tool by name; every tool as its own definition: ${origin}/mcp/all)`,
    `- Set it up in Claude Code, Claude Desktop, Cursor or VS Code from a terminal: npx -y agent-data-tools setup (npm package agent-data-tools; "npx -y agent-data-tools mcp" is a local stdio server for clients that only start commands)`,
    `- Smaller MCP servers, one per section: ${Object.entries(MCP_BUNDLES).map(([slug, title]) => `${origin}/mcp/${slug} (${title}, ${mcpListed(mcpBundleTools(slug)!).length} tools)`).join("; ")}`,
    `- [OpenAPI 3.1](${origin}/openapi.json)`,
    `- [Reliability per tool, last 7 days](${origin}/status)`,
    `- [Signed seller evidence, 30-day settlement totals (including credit packs, not proof of paid tool delivery) and reliability](${origin}/.well-known/seller-evidence.json)`,
    `- [Service card](${origin}/service-card.json)`,
    `- [x402 resource list](${origin}/.well-known/x402)`,
    ...EXTRA_LINKS.map((l) => `- [${l.label}](${origin}${l.href})`),
  ];
  return lines.join("\n");
}

export const robotsTxt = (origin: string) =>
  ["User-agent: *", "Allow: /", "Disallow: /*trial=1", "Disallow: /credits?back=", "Content-Signal: ai-train=no, search=yes, ai-input=yes", "", `Sitemap: ${origin}/sitemap.xml`].join("\n");

import { lastmodTag } from "./lib/page-lastmod";
import { appPath } from "./lib/voice-app";
import { SITEMAP_XHTML_NS, sitemapAlternates, OTHER_LANGS, homePath } from "./lib/i18n/locales";
import { sitemapFor } from "./lib/tool-page-split";
/** The pages people land on first, at the head of the sitemap (SEO audit, 21 Nov 2026). */
const PEOPLE_FIRST = ["/", "/es/", "/de/", "/fr/", "/sv/", "/nl/", "/lt/", "/th/", "/pt/", "/ru/", "/zh/", "/uk/", "/hi/", "/id/", "/start", "/pricing", "/alternatives/elevenlabs", "/alternatives/speechify", "/alternatives/naturalreader", "/alternatives/ttsmaker", "/alternatives/otter", "/transcribe-pro", "/text-to-speech-api", "/speech-to-text-api"] as const;
/** Trust pages, linked from every footer (lib/legal.ts COMPANY_FOOTER); each names itself canonical. */
export const TRUST_PAGES = ["/about", "/faq", "/contact"] as const;

/**
 * The sitemap's paths, people's pages first. Only owned, free HTML pages: never payment URLs, never a non-HTML file
 * (the reader skill's SKILL.md is in llms.txt), never a tool's second name (ENTRY_OF) or a per-chain copy of another
 * network's page (lib/tool-clones.ts: those pages stay up with noindex). LexGlyph lives on its own host and sitemap.
 */
export function sitemapPaths(): string[] {
  const guides = ["/guides", ...TASK_GUIDES.map((g) => `/guides/${g.slug}`), "/guides/web-reading", "/guides/bitcoin-fees", "/guides/dependency-audit", "/guides/sitemap", "/guides/local-mcp", "/guides/ai-sdk"];
  const tools = ENDPOINTS.filter((e) => !Object.hasOwn(ENTRY_OF, e.path) && !chainCloneOf(e.path)).map((e) => `/tools/${toolSlug(e.path)}`);
  return [...new Set([...PEOPLE_FIRST, ...productPaths(), ...guides, ...vatPagePaths(), ...registerPagePaths(), "/docs", "/credits", ...TRUST_PAGES, "/examples/extract/", "/tools", ...tools])];
}

const urlset = (urls: string[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${SITEMAP_XHTML_NS}>${urls.join("")}</urlset>`;

/** Index only owned, free documentation and demonstrations, never payment URLs. */
export function sitemapXml(origin: string, kind: "tools" | "voice" | "all" = "all") {
  // The install page exists in every language, so its <loc> gets the alternates of its own cluster, not the front
  // page's; every other path that has a cluster is the front page's.
  const alternatesFor = (path: string) => (path === appPath("en") || OTHER_LANGS.some((l) => appPath(l) === path) ? appPath : homePath);
  const paths = sitemapFor(kind, sitemapPaths());
  if (origin === GLYPHTOOLS_ORIGIN && kind === "tools") {
    paths.push(GLYPHTOOLS_LEX_PATH, `${GLYPHTOOLS_LEX_PATH}/security`,
      ...UI_LANGS.filter(lang => lang !== "en").map(lang => `${GLYPHTOOLS_LEX_PATH}?lang=${lang}`));
  }
  return urlset(paths.map((path) => `<url><loc>${esc(origin + path)}</loc>${lastmodTag(path)}${sitemapAlternates(origin, path, alternatesFor(path))}</url>`));
}

/** LexGlyph's own sitemap (LEX_ORIGIN, lex.funwords.eu since 27 Nov 2026): the page in each interface language, and its security page. */
export function lexSitemapXml() {
  const urls = [`${LEX_ORIGIN}/`, ...UI_LANGS.filter((l) => l !== "en").map((l) => `${LEX_ORIGIN}/?lang=${l}`), `${LEX_ORIGIN}${LEXGLYPH_SECURITY_PATH}`];
  return urlset(urls.map((u) => `<url><loc>${esc(u)}</loc>${lastmodTag("/lexglyph")}</url>`));
}
