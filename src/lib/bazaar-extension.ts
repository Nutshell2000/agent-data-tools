import { declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { BUILDER_CODE, declareBuilderCodeExtension } from "@x402/extensions/builder-code";
import type { Endpoint } from "../endpoints";

/**
 * Our Base Builder Code (ERC-8021, registered on base.dev). Every x402 v2 and MPP evm payment declares it as the app
 * code; a facilitator that supports the builder-code extension appends it to the settlement transaction, which
 * attributes our onchain volume to us on Base (a prerequisite of the Base Builder Grants). It changes no price or term.
 */
export const BUILDER_APP_CODE = "bc_09e30bdm";

export function builderCodeExtension() {
  return { [BUILDER_CODE]: declareBuilderCodeExtension(BUILDER_APP_CODE) };
}
import { exampleParams } from "../endpoints";
import { schemaFromExample } from "./output-schema";

/**
 * The Coinbase Bazaar discovery metadata for one tool: what the facilitator indexes after the first settled
 * payment. Shared by the x402 paywall (every 402 carries it) and the MPP evm settlement (lib/mpp-evm.ts), which
 * sends it with the payment payload so an MPP settlement can index the tool too.
 */
/** A pattern for inputs that only take a 0x address or a 32-byte hash, so agents can validate before paying. */
function formatOf(p: Endpoint["params"][string]): { pattern?: string } {
  if (typeof p.example !== "string" || /\bens\b|name/i.test(p.description)) return {};
  // A list or a non-EVM value whose example happens to be one address must not be held to one address (14 Nov 2026: every
  // <network>/call listed `args` as a single address, so a schema-validating client could not send a number, two
  // arguments or a JSON array; `tokens` lists and a Solana `toAddress` had the same fault).
  if (/comma|JSON array|Solana/i.test(p.description)) return {};
  if (/^0x[0-9a-fA-F]{40}$/.test(p.example)) return { pattern: "^0x[0-9a-fA-F]{40}$" };
  if (/^0x[0-9a-fA-F]{64}$/.test(p.example)) return { pattern: "^0x[0-9a-fA-F]{64}$" };
  return {};
}

/** One input schema for every listing (HTTP 402 and MCP payments): types, enums, patterns and an example each. */
export function bazaarInputProperties(e: Endpoint) {
  return Object.fromEntries(
    // An optional input with an empty example has no value that is right for every call (an HTML section ID belongs to one
    // page), so it gets no `examples`: routers and agents fill every input from them, and an example section on another
    // page was a refused paid call (14 Nov 2026, /extract section "retry-policy", 9 in 7 days).
    Object.entries(e.params).map(([k, p]) => [k, { type: p.type, description: p.description, ...(p.enum ? { enum: p.enum } : {}), ...formatOf(p), ...(p.example !== "" ? { examples: [p.example] } : {}) }]),
  );
}
/**
 * Tools that take one of several inputs (city or lat and lon, symbol or address, ticker or CIK): no single input is
 * required, so their schema used to list none, and a router that plans calls from the schema called them with no input
 * at all. Mercator (mercator.sh, the router behind our steadiest buyer) held `"input": {}` as its plan for /weather on
 * 10 Nov 2026, got our 400 five times out of five and marked the tool "severely degraded" (score halved); /company and
 * /ip/lookup failed the same way. The LISTING therefore names the published example's input as required for these
 * tools. The tools themselves still take the alternatives (MCP and OpenAPI keep every input optional). The set must be
 * exactly the tools without a required input that refuse an empty call: tests/buyer-inputs.test.cjs runs them all.
 */
export const ONE_OF_INPUT_PATHS: ReadonlySet<string> = new Set([
  "/pack/kyb-eu", // 1.197.0: q, vat or lei
  "/voice/agent", // 1.204.0: text, or audio by url or upload
  "/payee/check", // payee records: domain, url or address
  "/price/token", "/token/price", "/price/crypto", "/price/tokens", "/token-price-api",
  "/audit/contract", "/contract/audit",
  "/law/search", // 1.350.0: q, or like (find similar provisions)
  "/se/company",
  "/no/company",
  "/fi/company",
  "/fr/company",
  "/cz/company", "/ee/company",
  "/vat/validate",
  "/x402/seller-record",
  "/sanctions/check", "/sanctions/screen", "/ofac/check", "/company", "/company/lookup",
  "/sec/filings", "/sec/edgar", "/sec/8k", "/sec/insider", "/sec/13f", "/sec/financials", "/stock/fundamentals", "/income-statement", "/polymarket/orderbook",
  "/number/roman", "/book/search", "/text/keyword-density", "/gov/clinical-trials", "/airport/lookup", "/lei/lookup",
  // Without ip these answer for the caller's own address over HTTP; a listing names the example's ip so a router plans a real lookup.
  "/ip/lookup", "/ip/geolocate", "/ip/geolocation", // 1.304.1: door to /ip/geolocate, one of ip or @caller-ip
  // An e-invoice arrives as a url, as xml text or as an uploaded file; the listing names the example's url.
  "/einvoice/validate", "/einvoice/to-json",
  // Business packs (16 Nov 2026): url, address or domain; an e-invoice by url, xml text or upload.
  "/pack/counterparty-full", "/pack/einvoice-check",
  // Lead packs (17 Nov 2026): contact-verify takes any of email, phone or website; the listing names the example's email.
  "/pack/contact-verify",
]);
/**
 * One-of tools whose listing states the alternatives themselves (16 Nov 2026): `anyOf` with one branch per input and no
 * single input required, so a planner may send either one alone (/price/token listed `required: ["symbol"]`, which ruled
 * out an address on its own). Only for tools that also answer an empty HTTP call (EMPTY_CALL_DEFAULTS in src/tools.ts):
 * a router that reads `required` alone plans `{}`, and must still get an answer (tests/buyer-inputs.test.cjs).
 */
export const EITHER_INPUT: Readonly<Record<string, readonly string[]>> = {
  "/price/token": ["symbol", "address"], "/token/price": ["symbol", "address"], "/price/crypto": ["symbol", "address"], "/token-price-api": ["symbol", "address"],
};
const eitherInput = (e: Endpoint) => (Object.hasOwn(EITHER_INPUT, e.path) ? { anyOf: EITHER_INPUT[e.path].map((name) => ({ required: [name] })) } : {});
/**
 * Tools that answer an empty call with a documented default (/weather: London) but whose LISTING still names the
 * published example's input as required (21 Nov 2026). Mercator planned all three weather paths as `"input": {}`, so a
 * "weather in Paris" job was answered, and paid, for London with no error anywhere. Naming `city` in the listing makes a
 * planner send the place; the tools still answer an empty call (tests/buyer-inputs.test.cjs checks both).
 */
export const PLANNED_INPUT_PATHS: ReadonlySet<string> = new Set(["/weather", "/weather/forecast", "/weather/current"]);
export const requiredInputs = (e: Endpoint) => {
  const required = Object.entries(e.params).filter(([, p]) => p.required).map(([k]) => k);
  if (PLANNED_INPUT_PATHS.has(e.path) && !required.length) return exampleParams(e).map(([k]) => k);
  return required.length || !ONE_OF_INPUT_PATHS.has(e.path) || Object.hasOwn(EITHER_INPUT, e.path) ? required : exampleParams(e).map(([k]) => k);
};
/** The published example call's inputs: what the Bazaar sends when it checks a listed tool (HTTP and MCP alike). */
export const exampleInput = (e: Endpoint) => Object.fromEntries(exampleParams(e).map(([k, p]) => [k, p.example]));
/**
 * The listing travels base64-encoded in the PAYMENT-REQUIRED header, next to one accepts entry per network and the
 * MPP challenges. Node's fetch (undici) refuses responses with more than 16 KB of headers, and /extract's full
 * output schema (6.9 KB) pushed its 402 to 16.7 KB on 22 Oct, so Node agents could not read the quote. A schema
 * larger than this budget is listed in its compact form, derived from the example; OpenAPI keeps the full one.
 */
const LISTING_SCHEMA_BUDGET = 3000;
export const listingOutputSchema = (e: Endpoint) =>
  e.outputSchema && JSON.stringify(e.outputSchema).length <= LISTING_SCHEMA_BUDGET ? e.outputSchema : schemaFromExample(e.outputExample);

export function bazaarExtensionFor(e: Endpoint) {
  return declareDiscoveryExtension({
    input: exampleInput(e),
    inputSchema: { properties: bazaarInputProperties(e), required: requiredInputs(e), ...eitherInput(e) },
    output: { example: e.outputExample, schema: listingOutputSchema(e) },
  });
}

/** Tags that most tools share; they say little to a search, so they go after the specific ones. */
const GENERIC_TAGS = new Set(["blockchain", "evm", "utility", "chain-data", "data"]);

/**
 * The task phrases buyers type into the Bazaar search, as tags, per tool (business/agentic/base-bots/search-ranks.mjs
 * measures them daily). Inside a tier of equal 30-day payers the Bazaar orders by text relevance; a tag holding a query
 * word won 55% of 206 tied pairs on 22 Oct 2026, the name 56%, price and recency nothing. Each phrase must describe
 * what the tool does.
 */
export const SEARCH_TAGS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "/search": ["web-search", "search-api", "exa-search", "web-search-api"],
  // 21 Nov 2026: its first five tags (vision, image, ocr, caption, ai) held no task phrase; Mercator ranked it #7 for "describe image".
  "/describe": ["describe-image", "image-description"],
  // "web research" on Mercator, 10 Dec 2026: our pack was not in the top 20 (AgentSearch, Tavily, Exa, Parallel were).
  "/pack/web-research": ["web-research", "deep-research", "search-and-read", "research-agent"],
  // "email auth" (9 results) and "spf dkim dmarc" (20) on 6 Nov 2026: our pack was absent from both.
  "/pack/email-deliverability": ["email-auth", "spf-dkim-dmarc", "dmarc-check", "email-deliverability"],
  "/hyperliquid/account": ["hyperliquid-account", "hyperliquid-positions", "trader-positions"],
  "/lei/lookup": ["lei-lookup", "legal-entity-identifier", "gleif"],
  "/vat/validate": ["vat-validation", "vat-number", "vies"],
  "/domain/availability": ["domain-availability", "domain-search", "domain-name"],
  "/fortune": ["random-fortune", "fortune-cookie", "daily-fortune"],
  // 8 Dec 2026: the "agent treats" task doors (Bazaar walk 7 Dec: fortune-cookie, jokes, excuse, compliment, riddle,
  // trivia, facts, horoscope, roast, countdown all sell live at $0.001-$0.01 on micro-hosts).
  "/fortune-cookie": ["fortune-cookie", "lucky-numbers", "open-a-fortune-cookie"], "/joke": ["joke", "dad-joke", "random-joke"],
  "/excuse": ["excuse-generator", "funny-excuse", "late-excuse"], "/compliment": ["compliment-generator", "random-compliment", "nice-compliment"],
  "/riddle": ["riddle", "riddle-of-the-day", "riddle-with-answer"], "/trivia": ["trivia", "trivia-question", "daily-trivia"],
  "/fact": ["fun-fact", "useless-fact", "cat-fact"], "/horoscope": ["horoscope", "daily-horoscope", "zodiac-reading"],
  "/roast": ["roast", "funny-roast", "playful-tease"], "/countdown": ["countdown", "days-until", "christmas-countdown"],
  "/pack/fun-toolbox": ["fun-tools", "agent-treats", "fun-toolbox-pack"],
  "/econ/snapshot": ["macro-economic-data", "economic-indicators", "world-bank-data"],
  "/macro/data": ["world-bank-data", "macro", "statistics"],
  // 12 Dec 2026 (Mercator "swap quote" wording): price-impact phrases lead, the winner lists with "swap quote and price impact".
  "/swap/quote": ["swap-quote", "dex-aggregator", "price-impact", "swap-price-impact", "best-route"],
  "/bridge/quote": ["bridge-quote", "cross-chain", "bridge"],
  "/bridge/status": ["bridge-status", "cross-chain", "bridge-tracker"],
  "/airport/lookup": ["airport-lookup", "airport-search", "iata-code"],
  "/defi/tvl": ["defi-tvl", "protocol-tvl", "tvl"],
  "/defi/chains": ["chain-tvl", "blockchain-tvl", "defi-tvl"],
  "/defi/yields": ["defi-yields", "best-apy", "yield-farming", "stablecoin-yield"],
  "/defi/yield-history": ["apy-history", "defi-yields", "yield-history"],
  "/llm/prices": ["llm-pricing", "model-prices", "ai-model-comparison", "ai-model-pricing-table"],
  "/options/price": ["option-pricing", "black-scholes", "option-greeks", "implied-volatility"],
  "/book/isbn": ["isbn-lookup", "book-lookup", "isbn"],
  "/book/search": ["book-search", "find-books"],
  "/merkle/tree": ["merkle-tree", "merkle-root", "merkle-proof", "airdrop"],
  "/merkle/verify": ["merkle-proof", "merkle-verify"],
  "/search/similar": ["find-similar", "similar-websites", "similar-pages", "competitor-search"],
  "/econ/gdp": ["gdp", "world-bank"], "/econ/inflation": ["inflation-rate"], "/econ/population": ["population"],
  "/econ/unemployment": ["unemployment-rate"], "/weather": ["weather-forecast"],
  // 12 Dec 2026 (Mercator "token price" / "crypto price" wordings): the API phrases lead.
  "/price/token": ["token-price-api", "token-price", "crypto-price", "live-crypto-price", "dex-price"],
  "/sanctions/check": ["sanctions-check", "ofac-screening", "aml-check"], "/check/payee": ["payee-screening"],
  "/wallet/balances": ["wallet-balance", "usdc-balance", "multi-chain-wallet", "bulk-balance"], "/wallet-audit": ["wallet-risk"], "/extract/rendered": ["web-page-to-markdown"],
  "/extract": ["scrape-website", "web-scraping", "web-fetch", "read-webpage", "web-read"], "/email": ["email-validation", "email-verification", "verify-email", "email-checker"], "/company": ["company-data"],
  "/domain-report": ["domain-lookup", "trust-score", "domain-check"], "/domain": ["dns-lookup", "whois-lookup"], "/eth/gas": ["gas-price", "gas-fee-estimate"],
  "/btc-fees": ["bitcoin-fees"], "/pdf/text": ["pdf-to-text"],
  // 12 Dec 2026 (Mercator "geocode" wording): place/address phrases lead the listing.
  "/geocode": ["geocoding", "forward-geocoding", "geocode-address", "place-or-address", "place-to-coordinates"], "/sec/filings": ["sec-filings", "sec-edgar-search"],
  "/token-report": ["honeypot-token-check", "token-security"],
  // 12 Dec 2026 (Mercator "token security check" wording): the winner opens with the phrase; we ranked #17 via /contract-risk.
  "/contract-risk": ["contract-risk-check", "smart-contract-risk", "token-security-check", "pre-approval-check", "base-contract-audit"],
  "/check/x402-seller": ["x402-audit"], "/x402/check": ["x402-endpoint", "x402-check"],
  "/ai/chat": ["chat-completions", "llm-chat-completion"],
  // 12 Dec 2026 (Mercator "embeddings" wording): the API phrases lead; the /ai/embeddings door carries the same five.
  "/ai/embed": ["embeddings-api", "text-embeddings", "vector-embeddings", "semantic-search", "rag-retrieval"],
  "/eth/balance": ["ethereum-balance"], "/hyperliquid/market": ["hyperliquid-funding"], "/airport/status": ["airport-delays"],
  "/fx": ["currency-converter", "currency-exchange-rate", "exchange-rates", "forex"], "/screenshot": ["website-screenshot"], "/ai/translate": ["translate-text"],
  "/ai/summarize-text": ["summarize-text"], "/image": ["image-generation"], "/transcribe": ["speech-to-text"],
  "/package": ["npm-package"], "/wikipedia": ["wikipedia-summary", "wikipedia-article-summary"], "/earthquakes": ["earthquakes", "earthquake-data", "usgs"],
  "/holidays": ["public-holidays"], "/feed": ["rss-feed"], "/sitemap": ["sitemap", "sitemap-parser"],
  "/text/prompt-injection": ["prompt-injection-detection"], "/json/repair": ["json-repair"],
  "/validate/iban": ["iban-validation"], "/base/token-transfers": ["token-transfers"], "/ens": ["ens-resolver", "reverse-ens", "ens-name"],
  "/liquidity-pool-audit": ["liquidity-pool"], "/check/counterparty": ["counterparty-risk", "aml-check", "due-diligence"], "/base-gas": ["base-gas", "gas-fee-estimate"],
  "/btc-price": ["btc-price"],
  // 12 Dec 2026 (Mercator "wallet portfolio" wording): the API phrases lead.
  "/wallet/portfolio": ["wallet-portfolio-api", "crypto-portfolio", "portfolio-value", "portfolio-tracker", "erc20-balances"], "/papers": ["research-papers"],
  "/dictionary": ["dictionary-definition"],
  // Second pass, 66 more searches measured on 22 Oct evening (absent or below #5 where the #1 has 1-4 payers).
  "/time": ["timezone", "time-converter", "time-zone", "current-time", "utc-timestamp"], "/hash": ["sha256", "hash"], "/uuid": ["uuid", "uuid-generator", "id-generator"], "/ping": ["ping", "x402-test", "payment-test", "test-payment", "health-check"],
  "/units/convert": ["unit-conversion"], "/text/stats": ["word-count", "readability"], "/slug": ["slugify"],
  "/text/diff": ["text-diff"], "/date/diff": ["date-difference"], "/validate/isbn": ["isbn"], "/color/contrast": ["color-contrast"],
  "/jwt/decode": ["jwt-decode"], "/random/password": ["password-generator"], "/sun": ["sunrise-sunset"],
  "/ai/classify": ["text-classification"], "/ai/keywords": ["keyword-extraction"], "/ai/extract-json": ["extract-json"],
  "/hyperliquid/orderbook": ["order-book"], "/hyperliquid/candles": ["ohlcv", "candles"], "/hyperliquid/funding-history": ["funding-history", "funding-rate"],
  "/hyperliquid/prices": ["crypto-prices"], "/http/security-headers": ["security-headers", "http-headers", "hsts-check", "csp-check"], "/url/meta": ["website-metadata", "link-preview"], "/cron/next": ["cron-expression"], "/case": ["case-converter"], "/image/metadata": ["exif"], "/text/language": ["language-detection"], "/useragent/parse": ["user-agent-parser"], "/pack/crypto-market": ["market-sentiment"], "/keccak": ["keccak256", "function-selector"], "/package-audit": ["dependency-audit", "package-audit", "npm-audit", "vulnerability-scan"], "/crypto/fear-greed": ["fear-greed-index", "fear-and-greed", "fear-greed"], "/ip/lookup": ["ip-lookup"], "/geo/distance": ["distance-between"], "/date/info": ["week-number"], "/hyperliquid/indicators": ["technical-indicators", "rsi", "macd"], "/news": ["news-headlines", "latest-news", "crypto-news"],
  // Fourth pass, 23 Nov 2026: the exact phrases the 28-row Mercator job-coverage audit found us absent or below #3 on.
  // The Bazaar matches the first five tags, so these lead the listing; each names a job the handler really does.
  // 12 Dec 2026 (Mercator "url safety check" / "is this link safe" wordings): the door phrases lead.
  "/url/safety-check": ["url-safety-check", "url-safety-preflight", "is-this-link-safe", "link-safety-check", "pre-payment-link-check"],
  "/phishing/check": ["phishing-link-check", "scam-link-check", "pre-payment-link-check", "phishing-report"],
  // 23 Nov 2026: three phrases Agent402 still cannot match, though the tools exist.
  "/page/markdown": ["webpage-to-markdown", "html-to-markdown", "page-text-extract"],
  "/timezone/convert": ["local-time-to-utc", "utc-converter", "timezone-conversion"],
  "/pack/url-safety": ["url-risk-report", "pre-payment-url-check", "multi-signal-url-check"],
  "/qr": ["qr-code-generator", "qr-code-api"],
  // Third pass, 25 Oct 2026: the 28 tools that carried fewer than 5 tags (the Bazaar matches the first 5), with the phrase
  // the demand probe found buyers searching (business/agentic/base-bots/demand-probe.mjs; we sat #2-#13 or absent).
  "/json/validate": ["json-validator", "validate-json"], "/json/format": ["json-formatter", "pretty-print"], "/json/minify": ["json-minifier", "minify-json"],
  "/json/to-csv": ["json-to-csv", "csv-export"], "/csv/to-json": ["csv-to-json", "csv-parser"], "/csv/preflight": ["csv-preflight", "csv-validation", "preflight-csv", "csv-quality"],
  "/base64/encode": ["base64-encode", "base64-encoder"], "/base64/decode": ["base64-decode", "base64-decoder"],
  "/url/encode": ["url-encode", "url-encoder"], "/url/decode": ["url-decode", "url-decoder"], "/url/parse": ["url-parser", "parse-url"],
  "/number/roman": ["roman-numerals", "roman-numeral-converter"], "/validate/luhn": ["luhn-check", "credit-card-validation"],
  "/color": ["hex-to-rgb", "color-converter"], "/ip/info": ["ip-address-info", "ip-address"], "/markdown/to-html": ["markdown-to-html", "markdown-converter"],
  "/html/to-text": ["html-to-text", "strip-html"], "/http/status": ["http-status-code", "status-code-meaning"], "/url/uptime": ["http-status-check", "uptime-check"],
  "/moon": ["moon-phase"], "/country": ["country-info", "country-data"], "/npm/downloads": ["npm-downloads", "npm-stats"],
  "/date/add": ["date-calculator", "add-days"], "/trade-insight": ["token-risk", "wallet-risk"],
  // Packs, 25 Oct 2026 probe: "developer tools" summed 181 payers and listed none of ours; "json tools", "hash generator",
  // "evm tools", "domain intelligence", "transaction explainer" and "crypto research" listed ours below #1.
  "/pack/hash-toolbox": ["hash-generator", "developer-tools"], "/pack/json-toolbox": ["json-tools", "developer-tools"],
  "/pack/encoding-toolbox": ["encoding-tools", "developer-tools"], "/pack/string-toolbox": ["string-utilities", "developer-tools"],
  "/pack/id-toolbox": ["id-generator", "ulid"], "/pack/evm-toolbox": ["evm-tools", "developer-utilities"],
  "/pack/domain-intel": ["domain-intel", "domain-intelligence", "company-enrichment", "company-research"], "/pack/tx-explain": ["transaction-explainer", "explain-transaction"],
  "/pack/coin-research": ["coin-research", "crypto-research"], "/pack/wallet-profile": ["wallet-profile", "wallet-analysis"],
  // Contract reads of 1.52.0 on every network, phrased like the most-paid single reads (onesource.io, 23 Oct).
  ...Object.fromEntries(["base", "eth", "arb", "op", "polygon"].flatMap((s) => [
    [`/${s}/nft-owner`, ["nft-owner"]], [`/${s}/nft-balance`, ["nft-balance"]], [`/${s}/nft-metadata`, ["nft-metadata"]],
    [`/${s}/storage`, ["storage-slot"]], [`/${s}/proxy`, ["proxy-implementation"]], [`/${s}/call`, ["eth-call", "contract-call"]],
    [`/${s}/estimate-gas`, ["estimate-gas", "gas-estimate"]], [`/${s}/gas-history`, ["gas-history", "gas-price-history"]], ...(s === "base" ? [] : [[`/${s}/allowance`, ["token-allowance"]]]),
  ])),
  // 12 Dec 2026 (Mercator wording gaps measured 12 Dec, ranks-1212.txt): task phrases for listings that had none.
  "/crypto/price": ["crypto-price-api", "coin-price-api", "live-crypto-price", "crypto-price", "coin-price"],
  "/tech/stack": ["tech-stack-detector", "website-technology-lookup", "tech-stack", "technology-detection", "website-tech-stack"],
  "/geocode/address": ["geocode-address", "place-or-address", "forward-geocoding", "place-to-coordinates", "geocode-place"],
  "/ai/embeddings": ["text-embeddings", "embeddings-api", "vector-embeddings", "semantic-search", "rag-retrieval"],
  "/token/security-check": ["token-security-check", "is-this-token-safe", "honeypot-check", "rug-pull-check", "scam-detection"],
});

/**
 * Phrase tags for the 20 tools whose listing went out with three or four tags (quote sweep of 11 Nov 2026): the Bazaar
 * matches a listing's first five, so a missing one is a search the tool cannot be found by. They follow SEARCH_TAGS and
 * come before the tool's own tags. tests/listing-quality.test.cjs requires five on every tool.
 */
export const FILL_TAGS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "/case": ["camelcase", "snake-case"], "/text/stats": ["reading-time", "character-count"], "/text/diff": ["compare-text", "diff-checker"],
  "/regex/test": ["regular-expression", "regex-match"], "/echo": ["echo-test", "paid-call-test"],
  "/air-quality": ["aqi", "air-pollution"], "/uv": ["uv-index", "sun-safety"], "/elevation": ["altitude", "terrain-height", "height-above-sea-level"],
  "/crypto/price": ["crypto-prices", "coin-price"], "/hackernews/top": ["hacker-news", "top-stories"], "/iss": ["iss-location", "space-station"],
  "/coin": ["coin-flip", "heads-or-tails", "flip-a-coin"], "/dice": ["dice-roll", "roll-dice"], "/magic-8-ball": ["magic-8-ball", "fortune"],
  "/random/number": ["random-number", "random-number-generator", "rng"], "/random/pick": ["random-picker", "random-choice"],
  "/random/shuffle": ["shuffle-list", "randomize-list", "random-order"], "/random/teams": ["team-generator", "random-teams", "group-maker"],
  "/random/color": ["random-color", "color-generator"], "/yes-no": ["yes-or-no", "decision-maker", "random-decision"],
});

/** The tool's tags with its search-phrase tags first, without duplicates (the full list, for our own discovery index). */
export function searchTagged(tags: readonly string[], path?: string): string[] {
  return [...new Set([...(path ? [...(SEARCH_TAGS[path] ?? []), ...(FILL_TAGS[path] ?? [])] : []), ...tags])];
}

/**
 * The tags a directory listing carries. The Bazaar keeps the first 5 and drops the rest without a warning, so the
 * search phrases go first, then the specific tags (usdc, payments, sanctions…), and the shared ones last.
 */
export function listingTags(tags: readonly string[], path?: string): string[] {
  return orderedTags(tags, path).slice(0, 5);
}

/**
 * The full tag list in listing order (generic tags last), for our own discovery files. 21 Nov 2026: those files used
 * searchTagged's order, so 241 tools showed blockchain, evm, utility or data among their first five, unlike the 402; a
 * crawler that keeps five tags from our file then read different tags than the Bazaar holds.
 */
export function orderedTags(tags: readonly string[], path?: string): string[] {
  const all = searchTagged(tags, path);
  return [...all.filter((t) => !GENERIC_TAGS.has(t)), ...all.filter((t) => GENERIC_TAGS.has(t))];
}

const TRAILING_FILLER = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "into", "its", "of", "on", "or", "the", "to", "under", "up", "via", "with", "without"]);

/**
 * The per-tool `serviceName` in the 402 resource. Zero.xyz names a crawled capability after it and its search
 * is lexical on that name, so one shared "Agent Data Tools" matched no buyer query. The x402 schema allows
 * 32 printable ASCII characters: the summary's lead phrase (before a colon), cut at a word within 32 characters,
 * without trailing filler words. Example: "Weather forecast: current weather…" -> "Weather forecast".
 */
/**
 * Listing names that are not the tool's lead phrase (1.222.0, 18 Nov 2026). Mercator (the router behind our biggest
 * buyer) imports us from the Coinbase Bazaar as ONE service and names all 727 endpoints after our best-ranked listing in
 * the Bazaar default list (on 7 Nov /news: "News headlines, latest news"; on 18 Nov /btc-fees: "Bitcoin fee rates"; other
 * sellers the same way). Its reranker reads that name: endpoints under a mismatched service name ("Bitcoin fee rates /cve",
 * "Weather Forecast /v1/cve") rank below lower-scored ones, so our /cve had the top score for "cve lookup" and sat at #12.
 * /btc-fees is our best-ranked listing, so it carries a service-wide name; /bitcoin/fees keeps the "bitcoin fees" phrase
 * and the description still opens with "Bitcoin fee rates". If another listing becomes our best-ranked, add it here.
 */
export const LISTING_NAME_OF: Readonly<Record<string, string>> = Object.freeze({
  "/btc-fees": "Web, crypto and security data",
  // 1.295.0, 19 Nov 2026: exact task phrases buyers search (mercator-rank.mjs / bazaar-demand-map.mjs). Each <=32 chars.
  "/extract": "Extract web content, Markdown",
  "/scrape": "Scrape a web page to Markdown",
  "/document/text": "Document to text, OCR",
  "/token/verdict": "Token verdict, rug check",
  "/token-report": "Is this token safe, token risk",
  "/pack/token-analysis": "Token analysis, due diligence",
  // Fortune is a $84/day job; our /magic-8-ball is in Mercator's catalog and ranks #3 for "fortune" at 0.385 vs #1's 0.398.
  "/magic-8-ball": "Fortune teller, magic 8-ball",
  // 1.303.0, 19 Nov 2026: the remaining evidence-backed phrase gaps (local data-mining + router-substitution).
  // Each <=32 chars and a literal description of what the tool returns; no engine or data claim is added.
  "/company": "Company enrichment, profile",
  "/news": "News, latest headlines",
  // 21 Nov 2026: the tool reads Base only, so the name says Base ("live EVM gas fees" claimed every EVM network).
  "/base-gas": "Gas price on Base, live gas fees",
  // 12 Dec 2026: the searched phrase is "text embeddings API"; the description now opens with it too.
  "/ai/embed": "Text embeddings API",
  "/check/payee": "Address and wallet screening",
  "/sanctions/check": "Sanctions screening, OFAC",
  "/sitemap": "Sitemap, list site URLs",
  "/domain/whois": "WHOIS, domain RDAP lookup",
  "/ip/geolocate": "IP geolocation, IPv4 & IPv6",
  // 1.314.0, 20 Nov 2026: "smart money" / whale flow is a $688/30d Bazaar job (3 listings, 6-17 payers each) where
  // we rank #2 for "whale transfers" but are absent for "smart money". This is a raw large-transfer feed of USDC and
  // USDT with unlabelled addresses, so the name says what it returns. 21 Nov 2026: "smart money flow" was removed (it
  // implies labelled wallets, which the tool's own description rules out, and the name was 33 characters, over the 32
  // the x402 schema allows).
  "/whale/transfers": "Whale transfers, stablecoin flow",
  // 23 Nov 2026: the Mercator job-coverage audit found these doors absent or below #3 even though we answer the job.
  // Each name is the phrase the buyer used, <=32 ASCII characters, and only claims signals the handler returns.
  "/url/safety-check": "URL safety check before you pay",
  "/phishing/check": "Phishing and scam link check",
  "/page/markdown": "Webpage to Markdown, clean text",
  "/timezone/convert": "Local time to UTC converter",
  "/pack/url-safety": "URL safety check: is this link safe to open or pay?",
  "/x402/check": "Check an x402 seller before paying",
  "/qr": "QR code generator from text",
  "/sec/filings": "SEC filings by ticker or CIK",
  "/http/security-headers": "Security headers, HSTS and CSP",
  "/llm/prices": "LLM pricing, compare model cost",
});
/**
 * Paths whose listing description must open with the override name, not the summary's lead phrase (19 Nov 2026).
 * `listingDescription()` used `listingName(summary)`, so a `LISTING_NAME_OF` override reached the Bazaar card but not
 * the router's description-head ranking (a description starting with the query phrase won 56% of tied pairs). These
 * phrases must lead the description too. /btc-fees is deliberately excluded: its override is a service-wide brand
 * that must never displace "Bitcoin fee rates" at the head of a task description.
 */
export const DESCRIPTION_HEAD_OF: Readonly<Record<string, string>> = Object.freeze({
  "/extract": LISTING_NAME_OF["/extract"],
  "/scrape": LISTING_NAME_OF["/scrape"],
  "/document/text": LISTING_NAME_OF["/document/text"],
  "/token/verdict": LISTING_NAME_OF["/token/verdict"],
  "/token-report": LISTING_NAME_OF["/token-report"],
  "/pack/token-analysis": LISTING_NAME_OF["/pack/token-analysis"],
  "/magic-8-ball": LISTING_NAME_OF["/magic-8-ball"],
  "/company": LISTING_NAME_OF["/company"],
  "/news": LISTING_NAME_OF["/news"],
  "/base-gas": LISTING_NAME_OF["/base-gas"],
  "/ai/embed": LISTING_NAME_OF["/ai/embed"],
  "/check/payee": LISTING_NAME_OF["/check/payee"],
  "/sanctions/check": LISTING_NAME_OF["/sanctions/check"],
  "/sitemap": LISTING_NAME_OF["/sitemap"],
  "/domain/whois": LISTING_NAME_OF["/domain/whois"],
  "/ip/geolocate": LISTING_NAME_OF["/ip/geolocate"],
  "/whale/transfers": LISTING_NAME_OF["/whale/transfers"],
  "/url/safety-check": LISTING_NAME_OF["/url/safety-check"],
  "/phishing/check": LISTING_NAME_OF["/phishing/check"],
  "/page/markdown": LISTING_NAME_OF["/page/markdown"],
  "/timezone/convert": LISTING_NAME_OF["/timezone/convert"],
  "/pack/url-safety": LISTING_NAME_OF["/pack/url-safety"],
  "/x402/check": LISTING_NAME_OF["/x402/check"],
  "/qr": LISTING_NAME_OF["/qr"],
  "/sec/filings": LISTING_NAME_OF["/sec/filings"],
  "/http/security-headers": LISTING_NAME_OF["/http/security-headers"],
  "/llm/prices": LISTING_NAME_OF["/llm/prices"],
});
/** The `serviceName` a listing carries: the override above, else `listingName(summary)`. */
export function listingNameFor(e: { path: string; summary: string }): string {
  return Object.hasOwn(LISTING_NAME_OF, e.path) ? LISTING_NAME_OF[e.path] : listingName(e.summary);
}
/**
 * The phrase that opens a listing's description: the description-head override when present, else `listingName(summary)`.
 * /btc-fees keeps its natural "Bitcoin fee rates" head even though its `serviceName` is the service-wide brand.
 */
export function listingDescriptionHead(e: { path: string; summary: string }): string {
  return Object.hasOwn(DESCRIPTION_HEAD_OF, e.path) ? DESCRIPTION_HEAD_OF[e.path] : listingName(e.summary);
}

export function listingName(summary: string): string {
  const head = summary.split(":")[0].replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim();
  if (head.length <= 32) return head || "Glyphcall";
  let words = head.slice(0, 33).split(" ");
  if (words.length > 1) words.pop(); // the last word may be cut
  // A connecting word near the end starts a phrase that no longer fits ("…filings for a US"): cut before it.
  const late = words.map((w) => TRAILING_FILLER.has(w.toLowerCase())).lastIndexOf(true);
  if (late >= 3 && late >= words.length - 3) words = words.slice(0, late);
  while (words.length > 1 && TRAILING_FILLER.has(words[words.length - 1].toLowerCase())) words.pop();
  let name = words.join(" ");
  if (name.lastIndexOf("(") > name.lastIndexOf(")")) name = name.slice(0, name.lastIndexOf("(")); // no open bracket
  return name.slice(0, 32).replace(/[\s,(]+$/, "");
}

/**
 * The description a directory listing carries: the tool's description, opened by its listing name when it does not
 * already start with it, so the searched phrase is in the first words (inside a tier of equal payers the Bazaar orders
 * by text relevance; a description starting with the query phrase won 56% of 206 tied pairs on 22 Oct 2026).
 */
export function listingDescription(e: { path: string; summary: string; description: string }): string {
  const name = listingDescriptionHead(e);
  return e.description.toLowerCase().startsWith(name.toLowerCase()) ? e.description : `${name}. ${e.description}`;
}
