// Three tools to try next, for the bot that just bought (or was quoted) one of ours. Bot C reached
// /check/counterparty through our discovery file after buying /btc-fees; this puts that next step in the answer
// itself: a `Link: …; rel="related"` header on every tool response, and a `related` list in the readable 402 body.
// Same category first, then the best sellers (salesOrdered), never the tool itself. Nothing here changes a tool's
// output body or its output contract.
import { ENDPOINTS, type Endpoint } from "../endpoints";
import { categoryOf } from "../discovery";
import { listingName } from "./bazaar-extension";
import { salesOrdered } from "./discovery-index";
import { ENTRY_OF } from "../routes/entry-paths";

const cache = new Map<string, Endpoint[]>();

/**
 * 1.256.0: the category-first rule called payee screening a "next tool" for /extract, and web search for the PDF
 * readers. Those three links appear in every unpaid 402 body (41k quotes on /pdf/text alone in 30 days), so a wrong
 * set is wasted distribution. These are the jobs an agent reading a document or a page actually does next. Paths
 * that are not in the catalog are skipped, and the current tool is never offered to itself.
 */
const RELATED_OVERRIDE: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "/pdf/text": ["/document/text", "/document/extract", "/extract", "/pdf/extract"],
  "/pdf/extract": ["/pdf/text", "/document/text", "/document/extract", "/extract"],
  "/document/text": ["/document/extract", "/pdf/text", "/invoice/check", "/extract"],
  "/document/extract": ["/document/text", "/invoice/check", "/pdf/text", "/extract"],
  "/extract": ["/extract/rendered", "/url/meta", "/pdf/text", "/document/text"],
  "/extract/rendered": ["/extract", "/screenshot", "/url/meta", "/summarize"],
  "/scrape": ["/extract", "/extract/rendered", "/url/meta", "/document/text"],
  "/invoice/check": ["/document/extract", "/document/text", "/pack/contact-verify", "/pdf/text"],
  "/feed": ["/news", "/summarize", "/extract", "/news/search"],
  "/summarize": ["/extract", "/feed", "/news", "/pdf/text"],
  "/screenshot": ["/extract/rendered", "/url/meta", "/extract", "/scrape"],
  // 19 Nov 2026: /pack/url-safety is our leading paid call (about 695 settled calls a day). The next job for a URL
  // screener is the trust of the domain/merchant behind the link — the same check buyers name "safety merchant".
  // Put that canonical tool first (entry doors are filtered out, so name /domain-report, not /merchant/trust).
  "/pack/url-safety": ["/domain-report", "/check/counterparty", "/check/payee", "/pack/vendor-check"],
  // 20 Nov 2026: /ai/speech is the short-form voice door (~18k quotes, 10 paid settlements at $0.01). Its 402
  // pointed at /ai/chat ($0.002) and /ai/embed ($0.01) — cheaper text jobs, never the heavier voice work the buyer
  // wants. Every tool below is CAPACITY_LIMITED (paid from the first call) and priced 5-10x /ai/speech, so this is a
  // larger paid job, not a freebie. The heavy voice tools pointed back at cheap chat too, so keep the whole family
  // in the paid lane at the quote moment — exactly the /pack/url-safety -> /domain-report step-up from 19 Nov.
  "/ai/speech": ["/text-to-speech", "/text-to-speech/captions", "/voice/agent"],
  "/text-to-speech": ["/text-to-speech/captions", "/dub", "/voice/agent"],
  "/text-to-speech/captions": ["/text-to-speech", "/dub", "/voice/agent"],
  "/voice/agent": ["/dub", "/text-to-speech", "/text-to-speech/captions"],
  "/dub": ["/voice/agent", "/text-to-speech", "/text-to-speech/captions"],
  // 20 Nov 2026, transcription family: /transcribe ($0.01) and its heavier siblings also pointed at /ai/chat
  // ($0.002) at the quote moment — a cheaper text job offered to a buyer who asked to transcribe. Same step-up as
  // the voice family above: every tool here is CAPACITY_LIMITED and priced above /transcribe, so each link is a
  // guaranteed paid job, never a freebie.
  "/transcribe": ["/transcribe/long", "/transcribe/summary", "/transcribe/speakers"],
  "/transcribe/long": ["/transcribe/summary", "/transcribe/speakers", "/subtitles/translate"],
  "/transcribe/summary": ["/transcribe/long", "/transcribe/speakers", "/subtitles/translate"],
  "/transcribe/speakers": ["/transcribe/long", "/transcribe/summary", "/subtitles/translate"],
  "/subtitles/translate": ["/transcribe/long", "/transcribe/summary", "/transcribe/speakers"],
  // 11 Dec 2026, token family: /token-report, /token and /pack/token-analysis each draw about 500 quotes a day, while
  // /token/verdict (the job the market buys most: a plain verdict on a token, "is it safe to buy") draws none, because
  // no 402 body ever names it. Its job is the step these buyers are on, so it leads their next-tool links.
  "/token-report": ["/token/verdict", "/token/flow", "/token/buyers"],
  "/token": ["/token/verdict", "/token-report", "/price/token"],
  "/price/token": ["/token/verdict", "/token-report", "/price/tokens"],
  "/pack/token-analysis": ["/token/verdict", "/token-report", "/token/flow"],
  "/contract-risk": ["/token/verdict", "/audit/contract", "/token-report"],
  "/token/verdict": ["/token-report", "/token/flow", "/pack/token-analysis"],
});

/**
 * The pack that runs a tool among others, for the tool's first related link (25 Oct 2026). A pack runs four to six tools
 * in one paid call, at or near the price of one of them (prices differ per pack since the 6 Nov acquisition prices).
 * Paths missing from the catalog are skipped, so the map may name tools that are paused.
 */
const PACK_OF: Readonly<Record<string, string>> = Object.freeze(Object.fromEntries(([
  ["/pack/wallet-profile", ["/wallet/balances", "/wallet/portfolio", "/wallet", "/base/is-contract", "/base/nonce", "/eth/nonce", "/base/token-transfers", "/sanctions/check", "/eth/balance", "/base/balance"]],
  ["/pack/crypto-market", ["/crypto/fear-greed", "/hyperliquid/market", "/hyperliquid/prices", "/btc-fees", "/btc-price"]],
  ["/pack/coin-research", ["/hyperliquid/indicators", "/hyperliquid/funding-history", "/hyperliquid/orderbook", "/hyperliquid/candles"]],
  ["/pack/token-analysis", ["/price/token", "/price/tokens", "/token", "/token-report", "/contract-risk", "/eth/token-info", "/base/token-info", "/eth/proxy", "/base/proxy"]],
  ["/pack/website-audit", ["/url/uptime", "/url/redirects", "/http/security-headers", "/robots", "/http/status"]],
  ["/pack/seo-toolkit", ["/seo/audit", "/text/keyword-density", "/url/meta", "/url/favicon"]],
  ["/pack/domain-intel", ["/tech/stack", "/domain", "/domain-report", "/company"]],
  ["/pack/ip-intelligence", ["/ip/info", "/ip/lookup"]],
  ["/pack/email-deliverability", ["/email", "/dns/lookup", "/dns/propagation"]],
  ["/pack/location-brief", ["/geocode", "/geocode/reverse", "/sun", "/country", "/weather"]],
  ["/pack/text-analysis", ["/text/stats", "/text/extract", "/text/prompt-injection", "/text/language"]],
  ["/pack/hash-toolbox", ["/hash", "/keccak", "/hmac"]],
  ["/pack/json-toolbox", ["/json/validate", "/json/format", "/json/minify", "/json/schema", "/json/repair", "/json/to-yaml", "/yaml/to-json"]],
  ["/pack/encoding-toolbox", ["/base64/encode", "/base64/decode", "/url/encode", "/url/decode"]],
  ["/pack/string-toolbox", ["/case", "/slug"]],
  ["/pack/id-toolbox", ["/uuid", "/random/password"]],
  ["/pack/evm-toolbox", ["/evm/checksum", "/evm/decode-calldata", "/evm/verify-signature"]],
  ["/pack/gas-tracker", ["/eth/gas", "/base-gas", "/arb/gas", "/op/gas", "/polygon/gas", "/eth/gas-history", "/base/gas-history"]],
  ["/pack/tx-explain", ["/eth/tx", "/eth/receipt", "/base-tx", "/base/receipt", "/arb/tx", "/op/tx", "/polygon/tx"]],
  ["/pack/nft-analysis", ["/eth/nft-owner", "/eth/nft-metadata", "/base/nft-owner", "/base/nft-metadata", "/polygon/nft-owner", "/polygon/nft-metadata"]],
  ["/pack/api-health", ["/x402/check", "/openapi/summary", "/mcp/inspect"]],
  ["/ai/answer", ["/search", "/ai/chat"]],
  ["/pack/web-research", ["/extract", "/summarize"]],
  ["/pack/news-sentiment", ["/news", "/ai/sentiment"]],
  ["/pack/url-safety", ["/url/redirects", "/domain-report", "/text/prompt-injection", "/pack/contact-verify", "/pack/vendor-check"]],
  ["/pack/email-verify", ["/email", "/pack/contact-verify", "/pack/email-deliverability", "/domain-report"]],
  ["/pack/contact-verify", ["/pack/email-verify", "/phone/validate", "/pack/url-safety", "/pack/domain-intel"]],
  ["/pack/vendor-check", ["/sanctions/check", "/pack/url-safety", "/pack/kyb-eu", "/pack/domain-intel"]],
  ["/pack/counterparty-full", ["/check/x402-seller", "/x402/payout-check", "/payee/check", "/check/counterparty", "/check/payee"]],
  ["/pack/einvoice-check", ["/einvoice/validate", "/einvoice/to-json"]],
] as const).flatMap(([pack, tools]) => tools.map((t) => [t, pack]))));

/** The tool a path runs: an entry path's canonical tool, or the path itself. */
const canonicalOf = (path: string): string => (Object.hasOwn(ENTRY_OF, path) ? ENTRY_OF[path] : path);

/** An entry path gets its canonical tool's pack: the door and the tool are the same purchase. */
export function packOf(path: string): Endpoint | undefined {
  const pack = PACK_OF[canonicalOf(path)];
  return pack ? ENDPOINTS.find((e) => e.path === pack) : undefined;
}

export function relatedTools(path: string, max = 3): Endpoint[] {
  let related = cache.get(path);
  if (!related) {
    const category = categoryOf(path);
    const pack = packOf(path);
    const override = RELATED_OVERRIDE[canonicalOf(path)] ?? RELATED_OVERRIDE[path];
    if (override) {
      const self = canonicalOf(path);
      related = override.map((p) => ENDPOINTS.find((e) => e.path === p))
        .filter((e): e is Endpoint => !!e && e.path !== path && e.path !== self && e.path !== pack?.path && !Object.hasOwn(ENTRY_OF, e.path))
        .slice(0, max);
      cache.set(path, related);
      return related;
    }
    // Never the same purchase under another name (10 Nov 2026): /weather/forecast, the door new wallets arrive through,
    // offered its own canonical /weather as a "next" tool. Entry paths are left out of every list, and so is the tool
    // this path itself runs, so each of the three links is a different job.
    const self = canonicalOf(path);
    const others = salesOrdered(ENDPOINTS).filter((e) => e.path !== path && e.path !== self && e.path !== pack?.path && !Object.hasOwn(ENTRY_OF, e.path));
    related = [...(pack ? [pack] : []), ...others.filter((e) => categoryOf(e.path) === category), ...others.filter((e) => categoryOf(e.path) !== category)].slice(0, max);
    cache.set(path, related);
  }
  return related;
}

/** RFC 8288 Link header value: `<url>; rel="related"; title="…"` per tool. */
export function relatedLinkHeader(origin: string, path: string): string {
  return relatedTools(path).map((e) => `<${origin}${e.path}>; rel="related"; title="${listingName(e.summary).replace(/"/g, "")}"`).join(", ");
}

/** The same three tools for a JSON body: url, name and price. */
export function relatedList(origin: string, path: string) {
  return relatedTools(path).map((e) => ({ url: `${origin}${e.path}`, name: listingName(e.summary), price: e.price }));
}
