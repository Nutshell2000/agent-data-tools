// Never-sold, zero-cost tools repriced $0.01 -> $0.002 (prices delegated to the operator; owner go-ahead 9 Dec 2026).
// Each path: no paid settlement on record since the ledger window opened (10 Nov 2026, verified against /revenue on
// 9 Dec), and its handler reaches no AI model, hosted browser, paid search or keyed upstream and calls no other tool
// (checked by a static scan of the handler and the helpers it calls). A door is listed only when its canonical tool is
// listed too, so no door undercuts a tool that sells. Measured 3-9 Dec: quote->attempt conversion is 0.43% at $0.002
// against 0.018% at $0.01. Zero-loss: nothing here has sold in the window, so a cut cannot take a cent.
export const NEVER_SOLD_DISCOUNT_PATHS: ReadonlySet<string> = new Set([
  "/air-quality",
  "/airport/lookup",
  "/airport/status",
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
  "/pack/email-deliverability",
  "/pack/encoding-toolbox",
  "/pack/evm-toolbox",
  "/pack/json-toolbox",
  "/pack/string-toolbox",
  "/pack/token-flows",
  "/pack/tx-explain",
  "/phone/validate",
  "/polymarket/orderbook",
  "/polymarket/price-history",
  "/se/company",
  "/sec/8k",
  "/sec/insider",
  "/seo/audit",
  "/slug",
  "/solana/token",
  "/stablecoin/supply",
  "/stock/brief",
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

// 11 Dec 2026 (prices delegated to the operator; zero-loss): the next never-sold batch, verified against live
// /revenue on 11 Dec (29-day window): zero external settlements each, and a static scan of the handler files
// shows no AI model, hosted browser, paid search (Brave) or keyed upstream — all read free public sources
// (DNS/DoH, RDAP, SEC EDGAR, arXiv, VIES, public RPC, our own KV). Quote volume is high while attempts are
// ~0 at $0.01 (measured 10 Dec: quote->attempt conversion 0.43% at $0.002 vs 0.018% at $0.01), so the cut
// cannot take a cent and is the only lever these tools have. Doors are listed with their canonical so both
// keep one price. Excluded on purpose: /company and /sec/financials (each has external settlements in the
// window, incl. via doors), /papers (PR #809), the /search family (Brave costs $0.005/call, price stays
// $0.01) and /token-report (its /honeypot/check door earns).
export const NEVER_SOLD_DISCOUNT_11DEC: ReadonlySet<string> = new Set([
  "/agent-readiness",
  "/arxiv/search",
  "/check/counterparty",
  "/check-x402-endpoint-before-paying",
  "/einvoice/create",
  "/einvoice/to-json",
  "/einvoice/validate",
  "/evidence/bundle",
  "/pack/api-health",
  "/pack/contact-verify",
  "/pack/counterparty-full",
  "/pack/einvoice-check",
  "/pack/nft-analysis",
  "/pack/seo-toolkit",
  "/pack/text-analysis",
  "/pack/vendor-check",
  "/pack/wallet-profile",
  "/payee/check",
  "/payee/plan",
  "/verify-x402-payment",
  "/x402/check",
  "/x402/payout-check",
  "/x402/receipt",
  "/x402/seller-record",
]);

// 11 Dec 2026: the same rule for the never-sold tools priced above $0.01 ($0.02-$0.05, zero external
// settlements in the 29-day window, no per-call cost). Cut to $0.005, not $0.002: they keep a premium over
// the everyday tools and $0.005 is the band /pdf/text already sells in. Zero-loss: nothing here has sold.
export const PREMIUM_NEVER_SOLD_11DEC: ReadonlySet<string> = new Set([
  "/dns/propagation",
  "/document/extract",
  "/invoice/check",
  "/pack/kyb-eu",
]);
