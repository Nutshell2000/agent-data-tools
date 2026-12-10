// All table-generated endpoint families, in catalog order.
import { PRICE, type Entry } from "./family";
import { ANSWERS } from "./routes/answers";
import { EINVOICE } from "./routes/einvoice";
import { AI_TEXT, BASICS } from "./routes/ai-text";
import { CHAIN_READS } from "./routes/chain-reads";
import { CHECKS } from "./routes/checks";
import { COMPANY } from "./routes/company";
import { COUNTERPARTY } from "./routes/counterparty";
import { EXTRACT_RENDERED } from "./routes/extract-rendered";
import { FEEDS } from "./routes/feeds";
import { FUN } from "./routes/fun";
import { CALC } from "./routes/calc";
import { ECON } from "./routes/econ";
import { GOV_DATA } from "./routes/gov-data";
import { HYPERLIQUID } from "./routes/hyperliquid";
import { LOOKUPS } from "./routes/lookups";
import { GEO_IP } from "./routes/geo-ip";
import { EVM_TOOLS } from "./routes/evm-tools";
import { FEAR_GREED } from "./routes/fear-greed";
import { SOLANA } from "./routes/solana";
import { BIC } from "./routes/bic";
import { WEB_CHECKS } from "./routes/web-checks";
import { SITE_AUDIT } from "./routes/site-audit";
import { CONTRACT_AUDIT } from "./routes/contract-audit";
import { MATH_DATE } from "./routes/math-date";
import { GENERATORS } from "./routes/generators";
import { PACKS } from "./routes/packs";
import { TOOLBOXES } from "./routes/toolboxes";
import { PACKS_MORE } from "./routes/packs-more";
import { TOOLBOXES2 } from "./routes/toolboxes2";
import { GEO_MORE } from "./routes/geo-more";
import { AGENT_INFRA } from "./routes/agent-infra";
import { MEDIA_TEXT } from "./routes/media-text";
import { PACKS_INTEL } from "./routes/packs-intel";
import { PACKS_DAILY } from "./routes/packs-daily";
import { TOKEN_FLOWS } from "./routes/token-flows";
import { PACKS_LEAD } from "./routes/packs-lead";
import { PACKS_RESEARCH } from "./routes/packs-research";
import { BATCH } from "./routes/batch";
import { SAFETY } from "./routes/safety";
import { RETRIEVAL } from "./routes/retrieval";
import { WHALE } from "./routes/whale";
import { MEMORY } from "./routes/memory";
import { RECOMMEND } from "./routes/recommend";
import { GOV_MORE } from "./routes/gov-more";
import { SEC_FINANCIALS } from "./routes/sec-financials";
import { CHAIN_MORE } from "./routes/chain-more";
import { PAGES } from "./routes/pages";
import { PDF } from "./routes/pdf";
import { PRICES } from "./routes/prices";
import { PUBLIC_DATA } from "./routes/public-data";
import { SANCTIONS } from "./routes/sanctions";
import { SEARCH } from "./routes/search";
import { UTILS } from "./routes/utils";
import { X402_CHECK } from "./routes/x402-check";
import { AGENT_READINESS } from "./routes/agent-readiness";
import { WALLET_HISTORY } from "./routes/wallet-history";
import { FX_MORE } from "./routes/fx-more";
import { POLYMARKET } from "./routes/polymarket";
import { BUYER_GAPS } from "./routes/buyer-gaps";
import { STOCKS } from "./routes/stocks";
import { BOOKS } from "./routes/books";
import { MERKLE } from "./routes/merkle";
import { X402_FIND } from "./routes/x402-find";
import { TRUST } from "./routes/trust";
import { HL_ACCOUNT } from "./routes/hl-account";
import { OPTIONS } from "./routes/options";
import { LLM_PRICES } from "./routes/llm-prices";
import { DEFI_YIELDS } from "./routes/defi-yields";
import { DEFI_TVL } from "./routes/defi-tvl";
import { STABLECOIN_CHARTS } from "./routes/stablecoin-charts";
import { DOCUMENT } from "./routes/document";
import { INVOICE_CHECK } from "./routes/invoice-check";
import { RESALE } from "./routes/resale";
import { AIRPORT_TOOLS } from "./routes/airports";
import { LIFI } from "./routes/lifi";
import { REGISTRIES } from "./routes/registries";
import { SE_COMPANY } from "./routes/se-company";
import { NORDIC_COMPANY } from "./routes/nordic-company";
import { FR_COMPANY } from "./routes/fr-company";
import { COMPANY_SEARCH } from "./routes/company-search";
import { KYB } from "./routes/kyb";
import { PAYEE } from "./routes/payee";
import { PAYEE_PLAN } from "./routes/payee-plan";
import { LAW_SEARCH, LAW_CHANGES } from "./routes/law-search";
import { CZ_EE_COMPANY } from "./routes/cz-ee-company";
import { GITHUB } from "./routes/github";
import { CVE } from "./routes/cve";
import { ARXIV } from "./routes/arxiv";
import { KEYWORDS } from "./routes/keywords";
import { CRYPTO_TRENDING } from "./routes/crypto-trending";
import { TREASURY } from "./routes/treasury";
import { ENTRY_PATHS } from "./routes/entry-paths";

const CATALOG: Entry[] = [...ANSWERS, ...CHAIN_READS, ...WALLET_HISTORY, ...SOLANA, ...PRICES, ...FX_MORE, ...POLYMARKET, ...BUYER_GAPS, ...CRYPTO_TRENDING, ...STOCKS, ...GITHUB, ...CVE, ...ARXIV, ...SEARCH, ...KEYWORDS, ...PDF, ...DOCUMENT, ...INVOICE_CHECK, ...RESALE, ...EXTRACT_RENDERED, ...FEEDS, ...COMPANY, ...SANCTIONS, ...CHECKS, ...COUNTERPARTY, ...X402_CHECK, ...X402_FIND, ...TRUST, ...AGENT_READINESS, ...UTILS, ...CALC, ...LOOKUPS, ...BOOKS, ...GEO_IP, ...EVM_TOOLS, ...MERKLE, ...BIC, ...WEB_CHECKS, ...SITE_AUDIT, ...CONTRACT_AUDIT, ...MATH_DATE, ...GENERATORS, ...PACKS, ...TOOLBOXES, ...PACKS_MORE, ...TOOLBOXES2, ...GEO_MORE, ...AGENT_INFRA, ...MEDIA_TEXT, ...PACKS_INTEL, ...PACKS_DAILY, ...TOKEN_FLOWS, ...PACKS_LEAD, ...PACKS_RESEARCH, ...BATCH, ...SAFETY, ...RETRIEVAL, ...PAGES, ...WHALE, ...MEMORY, ...RECOMMEND, ...GOV_MORE, ...SEC_FINANCIALS, ...CHAIN_MORE, ...PUBLIC_DATA, ...GOV_DATA, ...ECON, ...TREASURY, ...HYPERLIQUID, ...HL_ACCOUNT, ...OPTIONS, ...LLM_PRICES, ...DEFI_YIELDS, ...DEFI_TVL, ...STABLECOIN_CHARTS, ...AIRPORT_TOOLS, ...LIFI, ...REGISTRIES, ...SE_COMPANY, ...NORDIC_COMPANY, ...FR_COMPANY, ...FEAR_GREED, ...ENTRY_PATHS, ...FUN, ...BASICS, ...AI_TEXT];

/**
 * Price test, part 2 (26 Oct to 2 Nov 2026, the owner's go-ahead): pure-computation tools (no outside data source, no
 * AI, nothing to pay upstream) go from $0.01 to $0.002. The shopper bots that repeat-buy across hundreds of sellers
 * (wallets 0x2465, 0x38b6, 0xb83b, 0xe827: about 3,000 payments each a week, median $0.0013-0.002) bought identical
 * hash, JSON, encoding, UUID and IP tools elsewhere at $0.001-0.002 hundreds of times and ours once. $0.002, not
 * $0.001: CDP charges $0.001 a settlement above 1,000 a month, so $0.001 would net nothing. Revert to PRICE if they
 * do not come (business/agentic/base-bots/payments-to-us.mjs).
 * Ended 27 Oct 2026 with the chain-read test (READ_TEST_PRICE in routes/chain-reads.ts): back at PRICE.
 */
export const LOCAL_TEST_PRICE = "$0.002";
// LOCAL_PATHS tools that have already sold at $0.01 keep that price (zero-loss rule:
// never cut below what a tool has been paid). Measured 10 Dec 2026 against live /revenue
// (29-day window, sinceUtc 2026-11-11): six LOCAL_PATHS tools carry settlements -
// /text/caesar 1, /color/palette 1, /url/parse 1, /econ/gdp 1, /validate/iban 1,
// /http/status 2. Every other LOCAL_PATHS default-price tool has zero settlements and
// moves to $0.002.
export const SOLD_LOCAL_PATHS: ReadonlySet<string> = new Set(["/text/caesar", "/color/palette", "/url/parse", "/econ/gdp", "/validate/iban", "/http/status"]);
// LOCAL_PATHS tools that already carry an explicit $0.002 in their route file (the 6 Dec
// acquisition tier). Listed here rather than imported to avoid a circular import; excluded
// from the LOCAL_PATHS cascade so the catalogue keeps one declaration of that price.
// /regex/test is NOT excluded: its route entry declares no price, so this cascade gives it
// $0.002 (endpoints.ts lifts it via ACQUISITION_PATHS); /pack/ paths are excluded by the
// startsWith("/pack/") guard in the cascade below.
export const ACQUISITION_COVERED: ReadonlySet<string> = new Set(["/hash", "/hmac", "/uuid", "/mime"]);
// EU company search over the official registers (1.185.0, routes/company-search.ts). Added here, not in the CATALOG line,
// so releases prepared at the same time that add to that one line do not collide with it.
CATALOG.push(...COMPANY_SEARCH);
CATALOG.push(...KYB);
// Verified payee records (2027 flagship, Phase 0; routes/payee.ts).
CATALOG.push(...PAYEE);
CATALOG.push(...PAYEE_PLAN);
// Business packs (16 Nov 2026, routes/packs-business.ts): /pack/counterparty-full and /pack/einvoice-check.
import { PACKS_BUSINESS } from "./routes/packs-business";
CATALOG.push(...PACKS_BUSINESS);
// EU law search over our own index (1.185.0, routes/law-search.ts).
CATALOG.push(...LAW_SEARCH, ...LAW_CHANGES);
// Czech (ARES) and Estonian (e-Business Register) company lookups, also searched by /company/search (routes/cz-ee-company.ts).
CATALOG.push(...CZ_EE_COMPANY);
const LOCAL_FAMILIES: Entry[][] = [UTILS, CALC, EVM_TOOLS, BIC, MATH_DATE, GENERATORS, TOOLBOXES, TOOLBOXES2, FUN];
// Glyphcall Voice tools (1.189.0, routes/voice.ts): /transcribe/long and /text-to-speech/lite. Placed between the lines
// other releases add pushes around (after LOCAL_TEST_PRICE, before FAMILIES), so parallel releases do not collide.
import { VOICE } from "./routes/voice";
CATALOG.push(...VOICE);
// Glyphcall Voice round 4 (1.204.0, routes/voice-plus.ts): speaker labels and subtitle translation.
import { VOICE_PLUS } from "./routes/voice-plus";
CATALOG.push(...VOICE_PLUS);
// Glyphcall Voice round 5 (1.206.0, routes/voice-studio.ts): dialogue audio and speech with captions.
import { VOICE_STUDIO } from "./routes/voice-studio";
CATALOG.push(...VOICE_STUDIO);
export const LOCAL_PATHS: ReadonlySet<string> = new Set([
  ...LOCAL_FAMILIES.flatMap((family) => family.map((e) => e.endpoint.path)),
  "/yaml/to-json", "/json/to-yaml", "/phone/validate", "/geo/distance", "/useragent/parse", "/text/language", "/keccak",
  // Health-probe tools: x402 settlement checkers repeat-buy ping endpoints (api-xpay /x402/ping: 254 payers, 7,283 calls).
  "/ping", "/echo", "/network",
  // Computed or read from data bundled with the code (World Bank snapshot, holiday rules, local checks): no upstream cost.
  "/sun", "/moon", "/holidays", "/econ/gdp", "/econ/inflation", "/econ/population", "/econ/unemployment",
  "/text/prompt-injection", "/text/pii", "/dockerfile/lint",
]);
// E-invoice tools (14 Nov 2026), added here and not in the list above so parallel releases do not edit the same line.
CATALOG.push(...EINVOICE);
export const FAMILIES: Entry[] = CATALOG.map((e) =>
  LOCAL_PATHS.has(e.endpoint.path) && e.endpoint.price === PRICE && !SOLD_LOCAL_PATHS.has(e.endpoint.path) && !ACQUISITION_COVERED.has(e.endpoint.path) && !e.endpoint.path.startsWith("/pack/") ? { ...e, endpoint: { ...e.endpoint, price: LOCAL_TEST_PRICE } } : e);

