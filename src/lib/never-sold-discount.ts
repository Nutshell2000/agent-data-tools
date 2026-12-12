// Never-sold, zero-cost tools repriced $0.01 -> $0.002 (prices delegated to the operator; owner go-ahead 9 Dec 2026).
// Each path: no paid settlement on record since the ledger window opened (10 Nov 2026, verified against /revenue on
// 9 Dec), and its handler reaches no AI model, hosted browser, paid search or keyed upstream and calls no other tool
// (checked by a static scan of the handler and the helpers it calls). A door is listed only when its canonical tool is
// listed too, so no door undercuts a tool that sells. Measured 3-9 Dec: quote->attempt conversion is 0.43% at $0.002
// against 0.018% at $0.01. Zero-loss: nothing here has sold in the window, so a cut cannot take a cent.
// 12 Dec 2026 batch (owner, 10 Dec 2026: "we must fix the prices then"; 8 Dec 2026: "we can reprice stuff no problem"):
// each path below was verified against live /revenue (window since 2026-11-13) on 12 Dec 2026 — zero settlements, only
// :quote / :page_view / :free_call funnel rows — and its handler scan shows no AI model, hosted browser, paid search or
// keyed upstream (/recommend reads the public keyless CDP Bazaar search API; /arxiv/search OpenAlex, free with or without
// a key; /law/changes reads the bundled local index; the packs compose free public-RPC/HTTP/local tools). High quote
// counts in the window: /url/parse ~1.4k, /pack/contact-verify ~1.3k, /recommend ~1.2k, /pack/api-health and
// /pack/seo-toolkit ~1.1k each, /text/caesar /pack/text-analysis /pack/nft-analysis /pack/wallet-profile ~1k each,
// /pypi ~0.9k, /pack/vendor-check ~0.8k, /arxiv/search ~360, /law/changes ~160. No door names any of these paths
// (checked in src/routes/entry-paths.ts on 12 Dec 2026).
export const NEVER_SOLD_DISCOUNT_PATHS: ReadonlySet<string> = new Set([
  "/air-quality",
  "/airport/lookup",
  "/airport/status",
  "/arxiv/search",
  "/bic/validate",
  "/bridge/status",
  "/dockerfile/lint",
  "/company/search",
  "/contract/abi",
  "/country",
  "/csv/preflight",
  "/cz/company",
  "/defi/chains",
  "/defi/tvl",
  "/defi/yield-history",
  "/dex/new-pools",
  "/dex/pools",
  "/dex/trending",
  "/dictionary",
  "/domain/availability",
  "/domain/availability/bulk",
  "/earthquakes",
  "/econ/inflation",
  "/econ/national-debt",
  "/econ/population",
  "/econ/snapshot",
  "/econ/treasury-rates",
  "/econ/unemployment",
  "/ee/company",
  "/elevation",
  "/email/auth",
  "/evm/checksum",
  "/evm/decode-calldata",
  "/evm/verify-signature",
  "/exif",
  "/fi/company",
  "/fx/symbols",
  "/geo/distance",
  "/hackernews/top",
  "/html/to-text",
  "/hyperliquid/account",
  "/image/metadata",
  "/ip/info",
  "/language/detect",
  "/law/changes",
  "/lei/lookup",
  "/macro/data",
  "/markdown/to-html",
  "/market/is-open",
  "/math/evaluate",
  "/math/stats",
  "/mcp/inspect",
  "/network",
  "/openapi/summary",
  "/options/price",
  "/pack/api-health",
  "/pack/contact-verify",
  "/pack/email-deliverability",
  "/pack/encoding-toolbox",
  "/pack/evm-toolbox",
  "/pack/json-toolbox",
  "/pack/nft-analysis",
  "/pack/seo-toolkit",
  "/pack/string-toolbox",
  "/pack/text-analysis",
  "/pack/token-flows",
  "/pack/tx-explain",
  "/pack/vendor-check",
  "/pack/wallet-profile",
  "/phone/validate",
  "/polymarket/orderbook",
  "/pypi",
  "/recommend",
  "/se/company",
  "/sec/8k",
  "/sec/insider",
  "/seo/audit",
  "/slug",
  "/solana/token",
  "/stablecoin/supply",
  "/stock/brief",
  "/text/caesar",
  "/text/diff",
  "/text/extract",
  "/text/language",
  "/text/lorem",
  "/text/morse",
  "/text/pii",
  "/text/prompt-injection",
  "/text/stats",
  "/token/buyers",
  "/token/flow",
  "/token/supply",
  "/token/who-bought-sold",
  "/tx/decode",
  "/uniswap/liquidity",
  "/uniswap/pool",
  "/units/convert",
  "/unix",
  "/url/favicon",
  "/url/meta",
  "/url/parse",
  "/url/uptime",
  "/useragent/parse",
  "/uv",
  "/validate/isbn",
  "/validate/luhn",
  "/vat/validate",
  "/vin",
  "/wallet/balance-history",
  "/wallet/related",
  "/wallet/transactions",
]);

// Router-price matches (10 Dec 2026, prices delegated to the operator). Mercator ranks a task's sellers partly on price,
// and on these jobs every seller it shows first costs $0.001-$0.002 while ours stood at $0.01, so we were missing or
// ranked low ("ip geolocation": not in the top 20; "public holidays": #3; "swap quote": #8). Each handler has no
// per-call cost (bundled DB-IP data read from KV; bundled holiday rules; keyless DEX quote APIs, with an optional free
// LI.FI key). Most a cut can lose: one $0.01 sale in 29 days for the geolocation pair and one for the holidays pair,
// i.e. $0.008 each; /swap/quote never sold. A door is listed with its canonical tool so both keep one price.
export const ROUTER_PRICE_MATCH_PATHS: ReadonlySet<string> = new Set([
  "/ip/geolocate",
  "/ip/geolocation",
  "/holidays",
  "/holidays/public",
  "/swap/quote",
  // 10 Dec 2026: "verify email address" / "email verification" on Mercator show $0.001-$0.005 first (NetIntel $0.001,
  // Resolve402 $0.003, Bytecheck $0.002) while ours ranked #4-#7 at $0.01. The handler reads public DNS (DoH) and a
  // cached disposable-domain list: no per-call cost. Most a cut can lose: 2 + 3 sales in 29 days, $0.04 at the old price.
  "/email",
  "/email/verify",
  "/email/validate",
  // 11 Dec 2026: "whois" on Mercator shows a $0.002 seller first while /domain/whois ranks #7 at $0.01. /domain reads
  // public RDAP and DNS over HTTPS: no per-call cost.
  // Its two WHOIS doors share its price.
  "/domain",
  "/domain/whois",
  "/whois/lookup",
  // 10 Dec 2026: two packs cost more than the tools they run bought one by one, since those tools moved to $0.002 on
  // 9 Dec: /pack/ip-intelligence runs /ip/info and /ip/lookup ($0.004 apart, plus a free PTR lookup) and
  // /pack/location-brief runs /geocode, /weather, /sun and /country ($0.008 apart). An agent that compares buys the parts.
  // Neither pack calls a model or a keyed upstream. Most a cut can lose: one $0.01 location-brief sale in 29 days.
  "/pack/ip-intelligence",
  "/pack/location-brief",
  // 10 Dec 2026: "llm pricing" on Mercator shows $0.002 (MonimakerCryptoPrice) and $0.004 (1gateway) above our
  // /llm/prices at $0.01 (#3). The tool reads OpenRouter's public model list, kept 10 minutes in memory: no per-call
  // cost. A price table is a job an agent re-runs on a schedule. Most a cut can lose: 2 sales in 29 days ($0.016).
  // The four provider doors share the canonical's price.
  "/llm/prices",
  "/gpt/pricing",
  "/claude/pricing",
  "/grok/pricing",
  "/minimax/pricing",
]);

// Premium never-sold discount (12 Dec 2026; owner 10 Dec 2026 "we must fix the prices then" and 8 Dec 2026 "we can
// reprice stuff no problem"). Never-sold tools priced above the $0.01 default keep a premium over the acquisition
// tier instead of dropping to it. /dns/propagation sat at $0.03 from the ended 5-19 Nov 2026 price test: live
// /revenue on 12 Dec shows zero external settlements in the 29-day window (4,942 quotes, 8 free calls, 0 payment
// attempts) and its handler queries only five keyless public DoH resolvers (web-checks.ts), so the cut cannot lose
// a cent and costs nothing upstream; no entry door points at it. $0.005, not $0.002: a premium read inside the
// <=$0.005 band routers actually pay (the $0.02+ band converts 0.00%). Re-settle its Bazaar listing after the ship.
export const PREMIUM_NEVER_SOLD_DISCOUNT_PRICE = "$0.005";
export const PREMIUM_NEVER_SOLD_DISCOUNT_PATHS: ReadonlySet<string> = new Set([
  "/dns/propagation",
]);
