// The hosted-browser PDF reader registers itself with /pdf/text (lib/pdf-browser.ts).
import "./lib/pdf-browser";
import { sitemapGuideHtml, sitemapGuideMarkdown } from "./guides/sitemap";
import { isPerRequestCreditsPage, withNofollowCheckout } from "./lib/checkout-links";
import { sendBatchNow } from "./lib/metrics-batch";
import { localMcpHtml, localMcpMarkdown } from "./guides/local-mcp";
import { installMcpMarkdown } from "./guides/install-mcp";
import { VOICE_SITE } from "./lib/voice-console";
import { aiSdkHtml, aiSdkMarkdown } from "./guides/ai-sdk";
import { readerSkillMarkdown, readerSkillIndex, READER_SKILL_NAME, READER_SKILL_DESCRIPTION } from "./guides/reader-skill";
import { agentSkillsIndex, catalogSkillMarkdown, CATALOG_SKILL_NAME } from "./guides/catalog-skill";
import { loadReaderDemo } from "./guides/reader-buying";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { paymentMiddleware } from "@x402/hono";
import type { RouteConfig } from "@x402/core/server";
import { readable402, wantsV1Body } from "./lib/readable-402";
import { SERVICE_CARD_PATH, llmsShortTxt, rootCard, type FirstCallFacts } from "./lib/first-call";
import { relatedLinkHeader } from "./lib/related";
import { browserTrialErrorPage, browserTrialPausedPage, browserTrialResultPage, freeCallsPausedNote, hoursToUtcMidnight, isBrowser } from "./lib/browser-402";
import { toolBySlug, toolDocPage, toolIndexPage } from "./lib/tool-pages";
import { PRODUCTS as PRODUCT_PAGES, productPage } from "./lib/product-pages";
import { PACK_PAGES, packPage } from "./lib/pack-pages";
import { removedPageTarget } from "./lib/removed-pages";
import { GLYPHTOOLS_LEX_PATH, GLYPHTOOLS_ORIGIN, glyphToolsLexPath, LEXGLYPH_EXPORT_PATH, LEXGLYPH_PATH, LEXGLYPH_SECURITY_PATH, LEXGLYPH_VERSION_PATH, LEX_ORIGIN, lexglyphHtml } from "./lib/lexglyph-page";
import { lexglyphExport, lexglyphVersionHtml } from "./lib/lexglyph-extra";
import { lexglyphSecurityHtml } from "./lib/lexglyph-security";
import { pickUiLang } from "./lib/lexglyph-i18n";
import { VOICE_PRO_PATH, setVoicePrices, voicePrices, voiceProPage } from "./lib/voice-pro";
import { PRICING_PATH, pricingPage } from "./lib/pricing-page";
import { START_PATH, startPage } from "./lib/start-page";
import { ALTERNATIVE_PAGES } from "./lib/alternatives-page";
import { VAT_BASE, vatCountry, vatCountryPage, vatIndexPage } from "./lib/vat-pages";
import { EINVOICE_BASE, EINVOICE_BASE_DE, EINVOICE_RULES, EINVOICE_RULES_DE, einvoiceIndexPage, einvoiceRule, einvoiceRulePage, einvoiceRulesIndexPage, withEinvoicePages } from "./lib/einvoice-pages";
import { einvoiceIndexPageDe, einvoiceRulePageDe, einvoiceRulesIndexPageDe } from "./lib/einvoice-pages-de";
import { EINVOICE_VIEWER, EINVOICE_VIEWER_DE, einvoiceViewerPage } from "./lib/einvoice-viewer";
import { EINVOICE_CREATOR, EINVOICE_CREATOR_DE, einvoiceCreatorPage } from "./lib/einvoice-creator";
import { INVOICE_CHECK_PAGE, INVOICE_CHECK_PAGE_DE, invoiceCheckPage } from "./lib/invoice-check-page";
import { REGISTER_BASE, registerCountry, registerCountryPage, registerIndexPage } from "./lib/register-pages";
import { liveAnswer } from "./lib/live-pages";
import { isToolPagePath, movedToolPageUrl, movedVoicePageUrl } from "./lib/tool-page-split";
import { movedBrowserPageUrl, movedPageUrl, serviceIconUrl, withPublicCanonical, withPublicSitemap } from "./lib/public-site";
import { categoryHostOf, ttsHostAnswer } from "./lib/tts-host";
import { publicBrand, SERVICE_BRAND } from "./lib/public-brand";
import { docsPage, landingPage } from "./lib/site-pages";
import { demoPage } from "./lib/demo-page";
import { TOOL_COUNT } from "./endpoints";
import { asV2Header, payV1, v1Requirements } from "./lib/x402-v1";
import { sitemapPaths, CAPACITY_LIMITED, ENDPOINTS, PAUSED_FAMILY_TOOLS, READER_VERSION, SERVICE_NAME, exampleQuery, agentCard, aiPluginManifest, apiCatalog, byCategory, homePage, llmsTxt, marketplaceOpenApi, mcpServerCard, openApi, robotsTxt, sitemapXml, lexSitemapXml, serviceCard, suggestTools } from "./discovery";
import { HttpError, trialsEnabled, type Env } from "./lib/env";
import { withFrontSecrets } from "./lib/front-secrets";
import { toolErrorAnswer } from "./lib/tool-errors";
import { recoverSettledDelivery, resourceServer } from "./lib/payments";
import { auditGuideHtml, auditGuideMarkdown } from "./guides/dependency-audit";
import { toolGuideHtml, toolGuideMarkdown } from "./guides/tool-buying";
import { guidesIndexHtml, taskGuide, taskGuideHtml, taskGuideMarkdown } from "./guides/task-guides";
import { headPaymentProbe } from "./lib/payment-probe";
import { prefersHtml } from "./lib/negotiate";
import { OTHER_LANGS, type Lang, type OtherLang, chosenLanguage, decideHome, homePath, withLanguages } from "./lib/i18n/locales";
import { HSTS, NEGOTIATED_PATHS, setHtmlHeaders, varyOnAccept, withSocialTags } from "./lib/page-headers";
import { decodedChallengeError, requestMetricsMiddleware } from "./lib/request-metrics";
import { paymentHintFor } from "./lib/smart-wallet-hint";
import { alignAccepted, differsNote, retryFor, RETRY_HEADER, retryFollows } from "./lib/accepted-terms";
import { parseBody, unwrapBody } from "./lib/post-body";
import { claimV2Payment } from "./lib/v2-claim";
import { decodePaymentRequiredHeader, encodePaymentRequiredHeader } from "@x402/core/http";
/** The reason a v2 client reads when its payment is already running another call or was settled. */
const PAYMENT_IN_USE = "this payment is already in use or was already settled; sign a new payment";
import { plainToolPath, rejoinedTargetUrl } from "./lib/target-url";
/** Tools whose `url` input is used exactly as sent: the URL-safety pack and its entry path are never changed. */
const TARGET_URL_AS_SENT: ReadonlySet<string> = new Set(["/pack/url-safety", "/url/safety-check"]);
import { callerFamily } from "./lib/caller";
import { writeEvent, measurement } from "./lib/beacon";
import { activeTrace, isCatalogFile, isDiscoveryVisit, isHumanPage, markStage, referrerFamily, withRequestTrace } from "./lib/funnel";
import { handleMcp } from "./mcp";
import { Metrics } from "./metrics";
import { Accounts } from "./accounts";
import { account } from "./lib/account-routes";
import { PRODUCTS } from "./store/catalog";
import { buyAssetPreflight, BUY_PATHS, buyOpenApiPaths, store } from "./store/routes";
import { ALIAS_OF, NO_INPUT, TOOLS } from "./tools";
import { marketplaceOf, orthogonalSecret } from "./lib/marketplace";
import { FAVICON_ICO_BASE64 } from "./lib/favicon";
import { OG_IMAGE_PNG_BASE64 } from "./lib/og-image";
import { OG_GLYPHCALL_PNG_BASE64 } from "./lib/og-glyphcall";
import { APP_PATH, appManifest, appPage, appPath, appServiceWorker } from "./lib/voice-app";
import { FAVICON_SVG, LOGO_PNG_BASE64 } from "./lib/logo";
import { SERVICE_ICON_URL, SUPPORT_EMAIL } from "./endpoints";
import { INDEXING_TEST_HOST, pageHtml, readPage } from "./routes/pages";
import { paymentOptions, priceOn } from "./lib/networks";
import { DISCOVERY_PAGE_LIMIT, discoveryResources, salesOrdered } from "./lib/discovery-index";
import { USDC_PACKS, apiKeyFrom, usdcPackPath } from "./lib/credits";
import { keyPrice } from "./lib/key-prices";
import { chargeCredits, credits, freeCallStatus, useFreeCall } from "./lib/credit-routes";
import { freeKeys, freeKeysOn } from "./lib/free-keys";
import { freeEligible, httpFree, marketplaceMayRun } from "./lib/capacity";
import { quoteCacheKey, quoteFingerprint, readQuote, writeQuote } from "./lib/quote-cache";
import { MCP_SERVER_VERSION } from "./discovery";
import { pdfTryFor, pdfTryOn, pdfTryRequests, refundPdfTry, takePdfTry } from "./lib/pdf-try";
import { PDF_TRY_INPUT, PDF_TRY_PAGES } from "./routes/pdf";
import { isFileRef, FILE_INPUT, FILE_INPUT_PATHS, FILE_REF_INPUT, holdFile, releaseFile, sentFile } from "./lib/file-input";
import { FREE_HTTP_CALLS_PER_CALLER, isBrowserStyle } from "./lib/free-calls";
import { legal } from "./lib/legal";
import { mppCreditOpenApiPaths, mppEnabled } from "./lib/mpp-credits";
import { usdcCreditOpenApiPaths } from "./lib/usdc-credits";
import { recommend } from "./routes/recommend";
import { CALLER_IP_INPUT } from "./routes/geo-ip";
import { paycheckDeclaration } from "./lib/payout-wallets";
import { sellerEvidence } from "./lib/seller-evidence";
import { handleA2a } from "./routes/a2a";
import { CLAIM_COOLDOWN_MIN, DECLARATION_PATH, KEYS_PATH, attest, ISSUER, ownDeclaration, payeeDeps, payeeDomain, publicKeys, readRecord, registry, storeRecord, verifyPayee } from "./routes/payee";
import { payeeLandingPage, payeeRecordPage } from "./lib/payee-pages";
import { takeDailyBudget } from "./lib/daily-cap";
/** Query parameters that steer the call and are not tool input. */
const CONTROL_PARAMS: ReadonlySet<string> = new Set(["only", "trial", "sample", "api_key", "apikey", "key", "x402"]);
import { payTempo, tempoChallenge, tempoEnabled, tempoProtocol } from "./lib/mpp-tempo";
import { credentialMethod, evmChallenge, evmEnabled, evmProtocol, payEvm } from "./lib/mpp-evm";
import { bazaarExtensionFor, builderCodeExtension, listingDescription, listingName, listingNameFor, listingTags } from "./lib/bazaar-extension";
import { pickFields } from "./lib/fields";
import { LONG_INPUT_MIN, holdLongInput, longFieldsFor, releaseLongInput } from "./lib/long-input";
import { OPENAI_CHAT_PATH, OPENAI_MODELS_PATH, openAiChatCompletions, openAiModels } from "./lib/openai-chat";
import { OPENAI_EMBEDDINGS_PATH, openAiEmbeddings } from "./lib/openai-embeddings";
import { OPENAI_IMAGES_PATH, openAiImages } from "./lib/openai-images";
import { OPENAI_SPEECH_PATH, openAiSpeech } from "./lib/openai-speech";
import { OPENAI_VOICES_PATH, audioModels, openAiVoiceList } from "./lib/openai-voices";
import { chargeVoiceKey, voiceKeyKind, voiceKeys, voiceTestKeysOn } from "./lib/voice-keys";
import { voiceClone } from "./routes/voice-clone";
import { frontKeyPrice } from "./lib/voice-billing";
import { ELEVEN_STT_PATH, ELEVEN_TTS_PATH, ELEVEN_TTS_STREAM_PATH, OPENAI_TRANSCRIPTIONS_PATH, admitTrialUpload, elevenLabsSpeech, transcribeFront } from "./lib/voice-fronts";
import { ELEVEN_TTS_TIMESTAMPS_PATH, elevenSpeechWithTimestamps } from "./lib/eleven-timestamps";
import { ELEVEN_LIST_HEADERS, ELEVEN_SUBSCRIPTION_PATH, ELEVEN_USER_PATH, ELEVEN_VOICES_PATHS, ELEVEN_VOICE_PATH, elevenModels, elevenSubscriptionRoute, elevenUserRoute, elevenVoiceRoute, elevenVoicesRoute, wantsElevenShape } from "./lib/eleven-account";
import { ANTHROPIC_MESSAGES_PATH, ANTHROPIC_COUNT_TOKENS_PATH, anthropicMessages, anthropicModels, countTokens } from "./lib/anthropic-messages";
import { OPENAI_MODERATIONS_PATH, openAiModerations } from "./lib/openai-moderations";
import { COHERE_RERANK_PATH, COHERE_RERANK_V2_PATH, cohereRerank } from "./lib/cohere-rerank";
import { COHERE_EMBED_V2_PATH, cohereEmbed } from "./lib/cohere-embed";
import { SEARCH_API_PATHS, searchApi, type SearchApiPath } from "./lib/search-api";
import { OPENAI_RESPONSES_PATH, openAiResponses } from "./lib/openai-responses";
import { declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { grantFromRequest, oauth, unauthorized } from "./lib/oauth";
import { allowedValue } from "./family";
import { isUpstreamFailure } from "./lib/env";
import { withSafetyHeaders } from "./lib/response-headers";
import { loggable } from "./lib/url-keys";
import { beaconed } from "./lib/page-beacon";
import { readUpTo } from "./lib/fetch";
import { notFoundPage, wantsHtml } from "./lib/not-found-page";
import { statusPage } from "./lib/status-page";

const app = new Hono<{ Bindings: Env }>();
const PAID_PATHS = new Set([...ENDPOINTS.map((e) => e.path), ...BUY_PATHS]);
/** Largest POST body the tool flattener reads (lib/fetch.ts readUpTo); above it the call is refused with 413. */
const POST_BODY_MAX = 2 * 1_048_576;
const USDC_PACK_PATHS: ReadonlySet<string> = new Set(USDC_PACKS.map((p) => usdcPackPath(p)));
const DEFERRED_PATHS = [
  "/airdrop-scanner",
  "/liquidity-return-analyzer",
  "/token-holder-analysis",
  "/pair-analyzer",
  "/wallet-history",
] as const;

// ---------- the language switcher on every page a person reads (lib/i18n/locales.ts) ----------
// The front page is the page that really exists in 13 languages (lib/i18n/home-*.ts), so it carries the hreflang
// alternates and the one-tap bar. The installable app is the second page that really exists in every language
// (lib/i18n/app-strings.ts, one URL each: "/es/app"), so it carries the alternates too and its switcher leads to the
// app in each language. Every other page a person reads - the pricing and product pages, the legal pages - is
// English today. Those carry no hreflang alternate (hreflang must point at a page that is
// really in that language), but they do carry the switcher, and the bar on them offers the front page in the
// visitor's language, worded for that: "Ver el sitio en español". The language comes from the visitor's own browser
// or from the country their connection comes from (Cloudflare's request.cf.country, read from the IP), and it is
// only ever an offer: one tap switches, and the tap is remembered in the gc_lang cookie. Crawlers see none of it.
// Registered first, so it wraps whatever the page handlers answer.
const LANGUAGE_PAGES: ReadonlySet<string> = new Set([
  VOICE_PRO_PATH, PRICING_PATH, ...ALTERNATIVE_PAGES.map((p) => p.path), "/docs", "/contact", "/support", "/faq", "/about", "/changelog", "/terms", "/privacy", "/refunds",
  // The choices page between the front page and Studio: a visitor who chose a language and then took this step
  // kept no way to switch back (29 Nov 2026). The sign-in page is the other one: the top bar of every language
  // links to it, and the way out now returns to the visitor's own language, so the switcher belongs there too.
  START_PATH, "/account",
  ...PRODUCT_PAGES.map((p) => `/${p.slug}`),
  // The install page in each language: it is real in all of them, so it carries the alternates and the picker.
  ...OTHER_LANGS.map((l) => appPath(l)),
]);
/** The country and browser headers decide the offer; a crawler, a program and an explicit choice never see a bar. */
const languageOfferFor = (c: Context<{ Bindings: Env }>): { offer?: OtherLang; chosen?: OtherLang } => {
  const country = (c.req.raw as unknown as { cf?: { country?: unknown } }).cf?.country;
  const decision = decideHome({
    userAgent: c.req.header("user-agent"),
    acceptLanguage: c.req.header("accept-language"),
    cookie: c.req.header("cookie"),
    country: typeof country === "string" ? country : undefined,
  });
  return "redirect" in decision ? { chosen: decision.redirect } : { offer: decision.offer };
};
app.use(async (c, next) => {
  await next();
  const path = new URL(c.req.url).pathname;
  if (!LANGUAGE_PAGES.has(path)) return;
  const res = c.res;
  if (!(res.headers.get("content-type") ?? "").includes("text/html")) return;
  const body = await res.text();
  if (!body.includes("</body>")) return;
  const { offer, chosen } = languageOfferFor(c);
  // Every page served here is English until translated, /transcribe-pro included: its title and description
  // stay English too, so a share or a screen reader never reads a localized title over an English body with
  // lang="en" (7 Dec 2026, measured live: a Swedish title "60 timmar i månaden" over the English body).
  // No alternate is offered that the page does not have.
  const localized = body;
  // The installable app exists in every language, in its own URL for each: the page is rendered in that language
  // already, so the switcher leads to the app in every language and the alternates are real. The English /app is
  // still an offer: the bar leads to this page in the visitor's language, not to the front page.
  const appLang = appLangOf(path);
  const isAppPage = path === APP_PATH || Boolean(appLang);
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  // The bar now depends on the country the connection comes from as well as on the browser's own list and the
  // cookie, so a cached copy (the install page is cached for five minutes) must not be served to another country:
  // Cloudflare varies on CF-IPCountry, the header it adds with the request's country.
  const vary = headers.get("vary");
  headers.set("vary", vary ? (vary.includes("CF-IPCountry") ? vary : `${vary}, CF-IPCountry`) : "CF-IPCountry");
  c.res = new Response(withLanguages(localized, origin(c.req.url), appLang ?? "en", appLang ? undefined : (chosen ? undefined : offer), { alternates: isAppPage, offerSite: !isAppPage, pathOf: isAppPage ? appPath : undefined }), { status: res.status, statusText: res.statusText, headers });
});
/** The install page's own language for its path ("/es/app" -> "es"); the English "/app" and every other path have none. */
const appLangOf = (path: string): Lang | undefined => (path === APP_PATH ? undefined : OTHER_LANGS.find((l) => appPath(l) === path));

// A tool address written another way (21 Nov 2026): "/btc-fees/", "/BTC-FEES", "//weather" and "/weather.json" answered
// 404, which a router counts as a failed endpoint and a client as a dead link. When such a path is not a route of its
// own and its plain form is a tool, the request is answered as that tool (same method, headers, query and body). No
// redirect: a client that carries a payment may not resend it after one.
app.use(async (c, next) => {
  const plain = PAID_PATHS.has(c.req.path) ? undefined : plainToolPath(c.req.path);
  if (!plain || !PAID_PATHS.has(plain)) return next();
  const url = new URL(c.req.url);
  url.pathname = plain;
  return app.fetch(new Request(url.href, c.req.raw), c.env, c.executionCtx);
});

app.use(
  cors({
    origin: "*",
    exposeHeaders: ["WWW-Authenticate", "PAYMENT-REQUIRED", "PAYMENT-RESPONSE", "EXTENSION-RESPONSES", "X-PAYMENT-RESPONSE", "Payment-Receipt", "Mcp-Session-Id", "X-Request-ID"],
  }),
);

// HSTS on every response: the Worker is HTTPS-only, and MCP directories score this header.
// X-Quote-Release (19 Nov 2026): the quote fingerprint (release plus payment settings) on every answer, so the quote
// front (src/front/index.ts) retires its stored quotes as soon as it sees a new core. A hash, nothing secret.
let releaseStamp: { env: unknown; value: string } | undefined;
app.use(async (c, next) => {
  await next();
  if (releaseStamp?.env !== c.env) releaseStamp = { env: c.env, value: quoteFingerprint(c.env, MCP_SERVER_VERSION) };
  try {
    c.res.headers.set("Strict-Transport-Security", HSTS);
    c.res.headers.set("X-Quote-Release", releaseStamp.value);
  } catch {
    c.res = new Response(c.res.body, c.res); // immutable headers (e.g. asset responses): copy first
    c.res.headers.set("Strict-Transport-Security", HSTS);
    c.res.headers.set("X-Quote-Release", releaseStamp.value);
  }
});
// HTML pages (21 Nov 2026, lib/page-headers.ts): Permissions-Policy (framing, nosniff and referrer come from
// lib/response-headers.ts, release 1.328.0); twitter:card
// and og:image where a page has none; Vary: Accept where the body depends on Accept. Runs after every page rewrite
// below (canonical, moves). No storage is touched; a 200 HTML GET is read once more as text, nothing else is.
app.use(async (c, next) => {
  await next();
  const type = c.res.headers.get("content-type") ?? "";
  const html = /text\/html/i.test(type);
  const negotiated = NEGOTIATED_PATHS.has(c.req.path);
  if (!html && !negotiated) return;
  if (html && c.req.method === "GET" && c.res.status === 200) {
    const text = await c.res.text();
    const headers = new Headers(c.res.headers);
    headers.delete("content-length");
    const page = new Response(withNofollowCheckout(withSocialTags(text, origin(c.req.url), toolBrand(c.env, c.req.url))), { status: 200, headers });
    c.res = undefined as never;
    c.res = page;
  } else if (html && c.req.method === "GET" && c.res.status === 402) {
    // The browser paywall carries card buy buttons too (lib/checkout-links.ts); every payment header is kept as it is.
    const text = await c.res.text();
    const headers = new Headers(c.res.headers);
    headers.delete("content-length");
    const page = new Response(withNofollowCheckout(text), { status: 402, headers });
    c.res = undefined as never;
    c.res = page;
  } else {
    c.res = new Response(c.res.body, c.res); // headers of some responses are immutable: copy first
  }
  if (html) setHtmlHeaders(c.res.headers);
  if (html && isPerRequestCreditsPage(new URL(c.req.url))) c.res.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (negotiated) varyOnAccept(c.res.headers);
});

// Browser safety headers (21 Nov 2026, safety audit): pages could be framed by another site and carried no nosniff or
// referrer rule. Adds only what a route did not set itself, and never touches status, body or payment headers
// (lib/response-headers.ts holds the whole rule and the reasons).
app.use(async (c, next) => {
  await next();
  const safe = withSafetyHeaders(c.res, c.req.url);
  if (safe !== c.res) { c.res = undefined as never; c.res = safe; }
});

// The visit beacon on every page for people (21 Nov 2026, lib/page-beacon.ts): the receiver below had been live for
// five days and no page called it, so real visitors were never counted. Added here, to the finished page, so no page
// builder has to carry it. Only a 200 HTML answer to a GET is touched; everything else passes through unchanged.
app.use(async (c, next) => {
  await next();
  if (c.req.method !== "GET") return;
  const page = await beaconed(c.res, c.req.path);
  if (page !== c.res) { c.res = undefined as never; c.res = page; }
});

// Cookieless measurement on Analytics Engine (lib/beacon.ts): the /e beacon, MCP client names, AI-crawler reads, and a
// visitor's utm tag carried into Stripe links. No Durable Object write; a no-op without the ANALYTICS binding.
app.use(measurement(PAID_PATHS));

// lex.funwords.eu (17 Nov 2026 on lex.glyphcall.com, moved 27 Nov 2026): LexGlyph's own address. 21 Nov 2026 (SEO
// audit): it used to answer every path as on the main host and name itself canonical, so search engines saw a second
// copy of the whole site (990 pages). Now only LexGlyph lives there: "/" is the LexGlyph page (canonical
// https://lex.funwords.eu/, languages as ?lang=), its security, version and Word-export paths answer there, and so do
// robots.txt, its own sitemap, the IndexNow key and the icons. Every other path is a redirect to the same path and
// query on the main site (301 for GET and HEAD, 308 for other methods so a POST keeps its body). The page itself calls
// nothing on its own origin but those paths (a GET form to "/", the version form, the export POST); its API and MCP
// lines name the main site.
const LEX_HOST = "lex.funwords.eu";
// LexGlyph's previous address (owner, 27 Nov 2026: the law tools move to the funwords.eu side). Nothing is served
// here any more: every request, of any method, goes on to the same path and query on the new host so links, citations
// and search rankings follow it. It stays attached until Google has dropped the old URLs, then it can be removed.
const LEX_OLD_HOST = "lex.glyphcall.com";
// Tool-catalog pages and the host they live on (lib/tool-page-split.ts); the set is built once per isolate.
let TOOL_LISTED: Set<string> | undefined;
const toolListed = () => (TOOL_LISTED ??= new Set(sitemapPaths()));
const toolHostOf = (env: { TOOL_PAGES_ORIGIN?: string }) => { try { return env.TOOL_PAGES_ORIGIN ? new URL(env.TOOL_PAGES_ORIGIN).hostname : undefined; } catch { return undefined; } };
// IndexNow (Bing, Yandex, Seznam, Naver): the key is public by design; it proves the submitter controls this host.
const INDEXNOW_KEY = "d0d511e1d96310e1565397ebc5e3fe54";
const LEX_OWN_PATHS = new Set([LEXGLYPH_SECURITY_PATH, LEXGLYPH_VERSION_PATH, LEXGLYPH_EXPORT_PATH, "/favicon.ico", "/favicon.svg", "/og.png", "/og-glyphcall.png", `/${INDEXNOW_KEY}.txt`, "/health", "/.well-known/security.txt"]);
// Keep API calls and credentials on the host buyers already use during the storefront move.
app.use(async (c, next) => {
  if (c.env.TOOL_PAGES_ORIGIN !== GLYPHTOOLS_ORIGIN || !["GET", "HEAD"].includes(c.req.method)) return next();
  const url = new URL(c.req.url);
  if (url.hostname !== "tools.funwords.eu") return next();
  if (url.pathname === "/sitemap.xml" || url.pathname === "/robots.txt") return c.redirect(GLYPHTOOLS_ORIGIN + url.pathname, 301);
  if (url.pathname === "/" && c.req.header("accept")?.includes("text/html") &&
      !["authorization", "payment-signature", "x-payment", "x-api-key"].some(name => c.req.header(name))) {
    return c.redirect(`${GLYPHTOOLS_ORIGIN}/tools${url.search}`, 301);
  }
  return next();
});
// tts.glyphcall.com (1.260.0): the speech tools only, so routers that group listings by host see a text-to-speech service.
app.use(async (c, next) => ttsHostAnswer(c.req.url) ?? next());
app.use(async (c, next) => {
  const url = new URL(c.req.url);
  if (url.hostname !== LEX_HOST) return next();
  const read = c.req.method === "GET" || c.req.method === "HEAD";
  if (c.env.TOOL_PAGES_ORIGIN === GLYPHTOOLS_ORIGIN) {
    const target = glyphToolsLexPath(url.pathname);
    if (target && (read || url.pathname === LEXGLYPH_EXPORT_PATH)) {
      return c.redirect(`${GLYPHTOOLS_ORIGIN}${target}${url.search}`, read ? 301 : 308);
    }
    if (read && (url.pathname === "/sitemap.xml" || url.pathname === "/robots.txt")) {
      return c.redirect(GLYPHTOOLS_ORIGIN + url.pathname, 301);
    }
  }
  if (url.pathname === "/" && read) {
    return c.html(await lexglyphHtml(c.env, LEX_ORIGIN, url.searchParams, c.req.header("cf-connecting-ip"), c.req.header("accept-language")));
  }
  // The page's old address on this host: the same query on the root.
  if (url.pathname === LEXGLYPH_PATH && read) return c.redirect(`/${url.search}`, 301);
  if (url.pathname === "/sitemap.xml" && read) return c.body(lexSitemapXml(), 200, { "Content-Type": "application/xml; charset=utf-8" });
  if (url.pathname === "/robots.txt" && read) return c.text(c.env.NOINDEX === "on" ? "User-agent: *\nDisallow: /\n" : robotsTxt(LEX_ORIGIN));
  if (LEX_OWN_PATHS.has(url.pathname)) return next();
  const site = c.env.PUBLIC_SITE_ORIGIN?.trim().replace(/\/+$/, "") || "https://glyphcall.com";
  return new Response(null, { status: read ? 301 : 308, headers: { Location: `${site}${url.pathname}${url.search}`, "Cache-Control": "public, max-age=3600" } });
});
// LexGlyph's previous hostname (27 Nov 2026): nothing is served here any more. LexGlyph's own paths (and its sitemap
// and robots.txt) go straight to the new LexGlyph host, with the page's old address "/lexglyph" landing on the page
// itself; every other path goes straight to the main site, exactly where the new host itself sends it. Method kept
// (308 for anything but a GET or HEAD so a POST keeps its body), so no answer is two hops away.
app.use(async (c, next) => {
  const url = new URL(c.req.url);
  if (url.hostname !== LEX_OLD_HOST) return next();
  const read = c.req.method === "GET" || c.req.method === "HEAD";
  const site = c.env.PUBLIC_SITE_ORIGIN?.trim().replace(/\/+$/, "") || "https://glyphcall.com";
  if (url.pathname === "/" || LEX_OWN_PATHS.has(url.pathname) || url.pathname === LEXGLYPH_PATH || url.pathname === "/robots.txt" || url.pathname === "/sitemap.xml") {
    const target = url.pathname === LEXGLYPH_PATH ? "/" : url.pathname;
    return new Response(null, { status: read ? 301 : 308, headers: { Location: `${LEX_ORIGIN}${target}${url.search}`, "Cache-Control": "public, max-age=3600" } });
  }
  return new Response(null, { status: read ? 301 : 308, headers: { Location: `${site}${url.pathname}${url.search}`, "Cache-Control": "public, max-age=3600" } });
});
// The main site's /lexglyph pages moved to LexGlyph's own host (one address for one page, 21 Nov 2026): a GET or HEAD
// there is a 301 to the same page and query on lex. Only where the main site is glyphcall.com (production), so other
// deployments keep their own copy. The Word export (a POST) answers on every host.
app.use(async (c, next) => {
  if (c.env.PUBLIC_SITE_ORIGIN?.trim().replace(/\/+$/, "") !== "https://glyphcall.com" || (c.req.method !== "GET" && c.req.method !== "HEAD")) return next();
  const url = new URL(c.req.url);
  // The old host never reaches here: the middleware above has already sent it to the new one.
  if (url.hostname === LEX_HOST) return next();
  if (url.origin === GLYPHTOOLS_ORIGIN && c.env.TOOL_PAGES_ORIGIN === GLYPHTOOLS_ORIGIN) {
    const target = glyphToolsLexPath(url.pathname);
    if (target && target !== url.pathname && url.pathname !== "/") return c.redirect(target + url.search, 301);
  }
  if (url.pathname === LEXGLYPH_PATH) return new Response(null, { status: 301, headers: { Location: `${LEX_ORIGIN}/${url.search}`, "Cache-Control": "public, max-age=3600" } });
  if (url.pathname === LEXGLYPH_SECURITY_PATH || url.pathname === LEXGLYPH_VERSION_PATH) return new Response(null, { status: 301, headers: { Location: `${LEX_ORIGIN}${url.pathname}${url.search}`, "Cache-Control": "public, max-age=3600" } });
  return next();
});
// Human pages served from a host other than the public one name the public host's URL as canonical (lib/public-site.ts).
app.use(async (c, next) => {
  await next();
  // A tool page names the tool host as canonical, every other page the public site (lib/tool-page-split.ts).
  const site = c.env.TOOL_PAGES_ORIGIN && isToolPagePath(c.req.path, toolListed()) ? c.env.TOOL_PAGES_ORIGIN : c.env.PUBLIC_SITE_ORIGIN;
  if (!site || c.req.method !== "GET" || c.res.status !== 200) return;
  if (new URL(c.req.url).hostname === LEX_HOST) return;
  // The sitemap moves with the pages: left on a retired host, search engines would keep reading the old addresses from it.
  const isPage = (c.res.headers.get("content-type") ?? "").includes("text/html");
  if (!isPage && c.req.path !== "/sitemap.xml") return;
  const here = origin(c.req.url);
  if (here === site) return;
  // A host that used to be the public home sends people and search engines on to the new one, page for page. Only
  // pages move: tool calls, catalogs and payments on that host answer as before.
  const moved = movedPageUrl(c.req.url, site, c.env.RETIRED_PUBLIC_HOSTS);
  // Vary: on "/" the page (and so the move) depends on Accept; programs asking for JSON are answered here.
  if (moved) { c.res = undefined as never; c.res = new Response(null, { status: 301, headers: { Location: moved, "Cache-Control": "public, max-age=3600", Vary: "Accept" } }); return; }
  if (!isPage) return;
  const html = await c.res.text();
  const headers = new Headers(c.res.headers);
  headers.delete("content-length");
  const rewritten = new Response(withPublicCanonical(html, here, site), { status: 200, headers });
  c.res = undefined as never;
  c.res = rewritten;
});
// On the paid origin (BROWSER_PAGES_MOVED_HOSTS) a browser that asks for a human page is sent to the public site,
// page for page. Tool paths, payments, MCP, /v1, /credits, catalogs, HEAD, POST and clients that do not ask for HTML
// are answered here as before (lib/public-site.ts movedBrowserPageUrl holds the whole rule).
app.use(async (c, next) => {
  await next();
  if (!c.env.BROWSER_PAGES_MOVED_HOSTS) return;
  const moved = movedBrowserPageUrl({ method: c.req.method, url: c.req.url, header: (name) => c.req.header(name) }, { status: c.res.status, contentType: c.res.headers.get("content-type") }, c.env.PUBLIC_SITE_ORIGIN, c.env.BROWSER_PAGES_MOVED_HOSTS, (path) => PAID_PATHS.has(path));
  if (moved) { c.res = undefined as never; c.res = new Response(null, { status: 301, headers: { Location: moved, "Cache-Control": "public, max-age=3600", Vary: "Accept" } }); }
});
// Tool-catalog pages live on the tool host (lib/tool-page-split.ts): a browser's GET of one on any other host is sent there, and a
// browser's GET of a voice-site page on the tool host is sent to the public site. Registered after the two moves above so its
// answer wins for tool pages. Machine routes, payments and clients that do not ask for HTML are answered where they were called.
app.use(async (c, next) => {
  await next();
  if (!c.env.TOOL_PAGES_ORIGIN) return;
  const req = { method: c.req.method, url: c.req.url, header: (name: string) => c.req.header(name) };
  const res = { status: c.res.status, contentType: c.res.headers.get("content-type") };
  const moved = movedToolPageUrl(req, res, c.env.TOOL_PAGES_ORIGIN, toolListed(), LEX_HOST) ?? movedVoicePageUrl(req, res, c.env.TOOL_PAGES_ORIGIN, c.env.PUBLIC_SITE_ORIGIN, toolListed());
  if (moved) { c.res = undefined as never; c.res = new Response(null, { status: 301, headers: { Location: moved, "Cache-Control": "public, max-age=3600", Vary: "Accept" } }); }
});
// The comparison, benchmark and rival-alternative pages were removed on 17 Nov 2026 (lib/removed-pages.ts): each
// old path is a 301 to the product page it was about, with the query kept.
app.use(async (c, next) => {
  const to = removedPageTarget(c.req.path);
  if (!to) return next();
  return c.redirect(`${to}${new URL(c.req.url).search}`, 301);
});
// /weather/today (1.105.0, one day old, never on the Bazaar) became /weather/current in 1.107.0: the few catalogs that
// crawled the old path are sent on with the same query, and a paying client's retry follows the same redirect.
app.use(async (c, next) => {
  if (c.req.path !== "/weather/today") return next();
  return c.redirect(`/weather/current${new URL(c.req.url).search}`, 308);
});
// A POST to a tool with a flat JSON body ({"url": …}, {"address": …}) is the same call as the GET with those fields
// in the query: agents and directories that default to POST get the quote and a paid answer instead of a 405. It is
// forwarded before tracing and metrics, so only the GET is counted. An empty or unreadable body gets the quote.
app.use(async (c, next) => {
  if (c.req.method !== "POST" || !PAID_PATHS.has(c.req.path)) return next();
  const endpoint = ENDPOINTS.find((e) => e.path === c.req.path);
  if (!endpoint) return next();
  const target = new URL(c.req.url);
  // An uploaded file (raw body, multipart `file` part, or base64 in JSON) waits in lib/file-input.ts and travels as a
  // reference: automation tools and upload forms hold a file, not a public URL.
  const fileLimit = FILE_INPUT_PATHS[c.req.path];
  if (fileLimit) {
    const sent = await sentFile(c.req.raw, fileLimit);
    if (sent.kind === "too-large") return c.json({ error: `the file is larger than ${Math.round(sent.limit / 1024 / 1024)} MB (nothing was charged)`, code: "FILE_TOO_LARGE" }, 413);
    if (sent.kind === "file") {
      const ref = await holdFile(sent.bytes);
      for (const [name, value] of Object.entries(sent.fields)) if (name in endpoint.params && name !== "url") target.searchParams.set(name, value);
      target.searchParams.delete("url");
      target.searchParams.set(FILE_INPUT, ref);
      const fileHeaders = new Headers(c.req.raw.headers);
      fileHeaders.delete("content-type");
      fileHeaders.delete("content-length");
      try {
        return await app.fetch(new Request(target.href, { method: "GET", headers: fileHeaders }), c.env, c.executionCtx);
      } finally {
        releaseFile(ref);
      }
    }
  }
  // A flat JSON object, a form-encoded body, or the inputs nested one level down (lib/post-body.ts).
  // 21 Nov 2026 hardening: the body is read through a byte cap (a chunked POST declares no length), before any payment
  // check. The largest input any tool takes is 100,000 characters; 2 MB leaves room for JSON around several of them.
  const capped = c.req.raw.body ? await readUpTo(c.req.raw.clone().body!, POST_BODY_MAX).catch(() => null) : null;
  if (capped?.rest) { await capped.rest.cancel().catch(() => {}); return c.json({ error: `the request body is larger than ${POST_BODY_MAX / 1_048_576} MB; nothing was charged` }, 413); }
  const bodyText = capped?.bytes ? new TextDecoder().decode(capped.bytes) : "";
  const body = unwrapBody(parseBody(bodyText, c.req.header("content-type")), (name) => name in endpoint.params || Boolean(ALIAS_OF[name]?.some((input) => input in endpoint.params)));
  // A whole source file does not fit in a URL that the payment quote repeats (lib/long-input.ts): it travels as a reference.
  const longFields = longFieldsFor(c.req.path, endpoint.params);
  const heldRefs: string[] = [];
  if (body && typeof body === "object" && !Array.isArray(body)) {
    for (const [name, value] of Object.entries(body)) {
      // A long field sent as a JSON object (/einvoice/create takes the invoice that way) is held as its JSON text.
      const longText = typeof value === "string" ? value : longFields && value && typeof value === "object" && longFields.includes(name) ? JSON.stringify(value) : null;
      if (longFields && longText !== null && longText.length >= LONG_INPUT_MIN && (longFields.includes(name) || ALIAS_OF[name]?.some((input) => longFields.includes(input)))) {
        const ref = await holdLongInput(longText);
        heldRefs.push(ref);
        target.searchParams.set(name, ref);
        continue;
      }
      // A field the tool knows under another name (Exa-style `query`, `numResults`, `urls`) is kept; the tool reads it
      // through INPUT_ALIASES. Nested objects (Exa's `contents`) are dropped as before.
      const aliased = ALIAS_OF[name]?.some((input) => input in endpoint.params);
      if (!(name in endpoint.params) && !aliased && !["only", "trial", "sample", "api_key"].includes(name)) continue;
      if (["string", "number", "boolean"].includes(typeof value)) target.searchParams.set(name, String(value));
      // Items that hold a comma or a line break travel as a JSON array, so list inputs (listInput in routes/retrieval.ts) can split them back exactly.
      else if (Array.isArray(value) && value.every((v) => typeof v === "string" || typeof v === "number")) target.searchParams.set(name, value.some((v) => /[,\n]/.test(String(v))) ? JSON.stringify(value) : value.join(","));      // An OpenAI-shaped body (messages, tools, response_format as arrays or objects) travels as JSON text: /ai/chat reads
      // those inputs as JSON, and the other prompt tools read `messages` through INPUT_ALIASES. Until 10 Nov 2026 they were
      // dropped here, so a paid POST of {"messages":[…]} to /llm/chat was refused "prompt is required" three times.
      else if (value && typeof value === "object") { const text = JSON.stringify(value); if (text.length <= 24_000) target.searchParams.set(name, text); }
    }
  }
  const headers = new Headers(c.req.raw.headers);
  headers.delete("content-type");
  headers.delete("content-length");
  try {
    return await app.fetch(new Request(target.href, { method: "GET", headers }), c.env, c.executionCtx);
  } finally {
    for (const ref of heldRefs) releaseLongInput(ref);
  }
});
// An x402 version 2 payment sent under the version 1 header name (X-PAYMENT instead of PAYMENT-SIGNATURE) is the same
// payment: it is forwarded as PAYMENT-SIGNATURE before tracing and metrics, so the v2 path verifies and settles it and
// only the forwarded request is counted. On 14 Nov 2026 such a client was refused 15 times on /weather/forecast
// ("only x402 version 1 'exact' payments are accepted in X-PAYMENT"). The receipt goes back under both header names.
// The same goes for a v2 payment under PAYMENT-SIGNATURE whose envelope lacks `x402Version` (refused by the core library
// with "Unsupported x402 version: undefined"): it is re-encoded with the field set.
app.use(async (c, next) => {
  const legacy = c.req.header("x-payment"), signed = c.req.header("payment-signature");
  const forward = legacy && !signed ? asV2Header(legacy) : signed && !legacy ? (asV2Header(signed) !== signed ? asV2Header(signed) : null) : null;
  // 21 Nov 2026: the USDC credit packs too; a v2 client that buys a pack under X-PAYMENT was looped on 402.
  if (!forward || !(PAID_PATHS.has(c.req.path) || USDC_PACK_PATHS.has(c.req.path))) return next();
  const headers = new Headers(c.req.raw.headers);
  headers.delete("x-payment");
  headers.set("payment-signature", forward);
  const res = await app.fetch(new Request(c.req.raw, { headers }), c.env, c.executionCtx);
  const receipt = res.headers.get("PAYMENT-RESPONSE");
  if (!receipt || res.headers.has("X-PAYMENT-RESPONSE")) return res;
  const answered = new Response(res.body, res);
  answered.headers.set("X-PAYMENT-RESPONSE", receipt);
  return answered;
});

// A v2 payment refused only for its form is sent on once, written our way (lib/accepted-terms.ts retryHeader): its
// `accepted` object spelled differently from our terms, or a stale echo of our listing extensions. Nothing ran on the
// refused attempt: the library refuses both before it verifies or runs anything. The marker header stops a second retry.
// The first pass is left out of the funnel and the counters (see `retryFollows`), so a buyer whose payment went through
// on the retry counts as one attempt and one sale, not as a refusal plus a sale (21 Nov 2026: the doubled count showed
// as "failed after paying" in OPS).
const ALIGNED_HEADER = RETRY_HEADER;
const INTERNAL_PAYMENT_RETRIES = new WeakSet<Request>();
app.use(async (c, next) => {
  const signed = c.req.header("payment-signature");
  if (!signed || c.req.method !== "GET" || !PAID_PATHS.has(c.req.path) || c.req.header(ALIGNED_HEADER)) return next();
  await next();
  if (c.res.status !== 402 || !c.res.headers.get("payment-required")) return;
  const required = c.res.headers.get("payment-required");
  const reason = decodedChallengeError(required);
  const retry = await retryFor(signed, required, reason);
  if (!retry) {
    if (reason === "No matching payment requirements") console.warn(`x402 v2 terms not matched ${c.req.path}${differsNote(alignAccepted(signed, required))}`);
    return;
  }
  console.warn(`x402 v2 retried ${c.req.path}: ${retry.why}`);
  const headers = new Headers(c.req.raw.headers);
  headers.set("payment-signature", retry.header);
  headers.set(ALIGNED_HEADER, "1");
  const request = new Request(c.req.url, { method: "GET", headers });
  INTERNAL_PAYMENT_RETRIES.add(request);
  const retried = await app.fetch(request, c.env, c.executionCtx);
  c.res = undefined;
  c.res = retried;
});

// A payment refused because a smart-contract wallet signed without its deployment data gets the exact fix and the ways
// to pay that need no wallet change (lib/smart-wallet-hint.ts): X-Payment-Hint, and `paymentHint` in a JSON body (its
// general `hint` stays).
app.use(async (c, next) => {
  // A v1 buyer sends X-PAYMENT (not PAYMENT-SIGNATURE); a bad-base64 v1 header is the most common undecodable case.
  if (!(c.req.header("payment-signature") || c.req.header("x-payment")) || !PAID_PATHS.has(c.req.path)) return next();
  await next();
  if (c.res.status !== 402) return;
  let reason = decodedChallengeError(c.res.headers.get("payment-required"));
  if (!reason || reason === "payment refused" || reason === "no PAYMENT-REQUIRED header") {
    // v1 refusals put the reason in the JSON body (src/lib/x402-v1.ts refuse()), not in a PAYMENT-REQUIRED header.
    try {
      const body: unknown = await c.res.clone().json();
      if (body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string")
        reason = String((body as { error: string }).error).slice(0, 160);
    } catch { /* header reason stays */ }
  }
  const hint = paymentHintFor(reason, origin(c.req.url));
  if (!hint) return;
  const type = c.res.headers.get("content-type") ?? "";
  let body: string | null = null;
  if (type.includes("application/json")) {
    try {
      const parsed: unknown = JSON.parse(await c.res.clone().text());
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = JSON.stringify({ ...parsed, paymentHint: hint });
    } catch { /* not JSON after all: header only */ }
  }
  const answered = new Response(body ?? c.res.body, c.res);
  answered.headers.set("X-Payment-Hint", hint);
  if (body !== null) answered.headers.delete("content-length");
  c.res = undefined;
  c.res = answered;
});

app.use(async (c, next) => withRequestTrace(c.env, c.req.path, c.req.header("X402-Source") ?? null,
  p => c.executionCtx.waitUntil(p), async () => {
    const id = activeTrace()!.requestId;
    c.header("X-Request-ID", id);
    // The one retry of a payment refused for its form (RETRY_HEADER) is the same attempt: its first pass counted it.
    if (c.req.method === "GET" && ENDPOINTS.some(e => e.path === c.req.path) && c.req.header("payment-signature") && !c.req.header(RETRY_HEADER)) markStage("attempt");
    await next();
    const trace = activeTrace()!;
    if (trace.storefront && c.req.method === "POST" && c.req.routePath.startsWith("/v1/")) {
      writeEvent(c.env, "compatibility_post", [trace.storefront, c.req.routePath, String(c.res.status), trace.requestId]);
    }
    if (trace.storefront && c.res.status >= 500 && (PAID_PATHS.has(c.req.path) || c.req.routePath.startsWith("/v1/"))) {
      console.warn("tool_response_error", { storefront: trace.storefront, route: c.req.routePath, status: c.res.status,
        requestId: trace.requestId, entryRequestId: trace.entryRequestId, contentType: c.res.headers.get("content-type")?.split(";")[0] });
    }
    if (isDiscoveryVisit(c.req.method, c.req.path, c.res.status)) markStage("visit");
    // Which software reads our catalogs (crawler or agent family only), so a first payment can be traced back to
    // the directory whose crawler found us. The JSON service card at / counts too; the HTML homepage does not.
    if (c.req.method === "GET" && c.res.status === 200 && (isCatalogFile(c.req.path) || (c.req.path === "/" && /json/.test(c.res.headers.get("content-type") ?? "")))) {
      markStage("discovery_read", `/read/${callerFamily(c.req.header("user-agent")).replace(/_/g, "-")}`);
    }
    // People (browsers) reading the pages that lead to a purchase, and the referrer family they came from.
    if (c.req.method === "GET" && c.res.status === 200 && isHumanPage(c.req.path) && isBrowser(c.req.header("accept"), c.req.header("user-agent"))) {
      markStage("page_view");
      markStage("referral", `/from/${referrerFamily(c.req.header("referer"), new URL(c.req.url).hostname)}`);
    }
    if (c.req.method === "GET" && ENDPOINTS.some(e => e.path === c.req.path)) {
      // Three tools to try next (same section first, best sellers first), as RFC 8288 links on every quote and every
      // answer: the bot that just bought /btc-fees found /check/counterparty through our catalog; this is the short path.
      if (c.res.ok || c.res.status === 402) {
        const linked = new Response(c.res.body, c.res);
        linked.headers.append("Link", relatedLinkHeader(origin(c.req.url), c.req.path));
        c.res = undefined as never;
        c.res = linked;
      }
      if (c.res.status === 402 && !c.req.header("payment-signature")) markStage("quote");
      if (c.res.status >= 400 && activeTrace()?.stages.has("verified") && !activeTrace()?.stages.has("settlement_failed")) markStage("execution_failed");
      if (c.res.ok && (c.res.headers.has("PAYMENT-RESPONSE") || c.res.headers.has("X-PAYMENT-RESPONSE") || c.res.headers.has("Payment-Receipt"))) markStage("completed");
    }
  }, new URL(c.req.url).hostname));

// Paused store purchases answer 503 here, before the paywall and before the counters: a crawler retrying
// /buy/* is neither a sale nor a server error worth counting against the tools' reliability.
app.use(buyAssetPreflight());

// Counts requests after their response is decided; telemetry never delays or fails it.
app.use(requestMetricsMiddleware(PAID_PATHS, marketplaceOf));


function buildPaywall(env: Env, only?: (typeof ENDPOINTS)[number]): MiddlewareHandler {
  const routes = Object.fromEntries(
    (only ? [only] : ENDPOINTS).map((e): [string, RouteConfig] => [
      `GET ${e.path}`,
      {
        accepts: paymentOptions(env).map(({ network, payTo }) => ({ scheme: "exact" as const, price: priceOn(network, e.price), network, payTo })),
        description: listingDescription(e),
        mimeType: "application/json",
        serviceName: listingNameFor(e),
        iconUrl: serviceIconUrl(env.PUBLIC_SITE_ORIGIN, SERVICE_ICON_URL),
        tags: listingTags(e.tags, e.path),
        extensions: { ...bazaarExtensionFor(e), ...builderCodeExtension() },
      },
    ]),
  );
  // Store products bought by agents: same paywall, one fixed price each.
  const purchases = Object.fromEntries(
    PRODUCTS.map((p): [string, RouteConfig] => [
      `GET /buy/${p.slug}`,
      {
        accepts: [{ scheme: "exact", price: `$${p.priceUsd}`, network: env.NETWORK, payTo: env.PAY_TO }],
        description: `${p.title}: ${p.tagline} Returns a download link for the product file.`,
        mimeType: "application/json",
        serviceName: SERVICE_BRAND,
        iconUrl: serviceIconUrl(env.PUBLIC_SITE_ORIGIN, SERVICE_ICON_URL),
        tags: ["template", "x402", "starter", "guide"],
        extensions: {
          ...declareDiscoveryExtension({
            input: {},
            inputSchema: { properties: {} },
            output: {
              example: {
                product: p.title,
                orderId: "0123456789abcdef0123456789abcdef",
                downloadUrl: "https://example.com/order/0123456789abcdef0123456789abcdef/download",
                receiptUrl: "https://example.com/order/0123456789abcdef0123456789abcdef",
              },
            },
          }),
          ...builderCodeExtension(),
        },
      },
    ]),
  );
  return paymentMiddleware(only ? routes : { ...routes, ...purchases }, resourceServer(env));
}

/** The x402 library's own failure answer (internalErrorResponse in @x402/hono): a 500 before any tool ran. */
function gatewayFailed(result: unknown): boolean {
  return result instanceof Response && result.status === 500;
}

// Cache only a gateway whose initialization finished in its own request.
// Sharing the SDK's pending startup promise lets one interrupted request stall others.
let paywall: MiddlewareHandler | undefined;
// A fresh isolate answers its first tool requests on a gateway that knows only the tool asked for (14 Nov 2026).
// Why: building all 701 route configurations costs 60-225 ms of CPU, and many isolates (a colo that sees one probe
// an hour) serve one or two requests and are gone; those cold starts were 4% of quotes and 59% of all CPU. The
// route configuration is the same code either way, so the quote and the payment handling are identical. From the
// ninth such request on the isolate builds the full gateway once, as before. Measured locally: first quote 26 ms
// against 100 ms; a one-route quote costs about 3 ms more than one on the built gateway (9 against 6), and the full
// build is 63 ms, so eight is well inside break-even. Quotes from the edge cache never get here and are not counted.
// COLD_SINGLE_ROUTES=0 switches this off.
let gatewayRequests = 0;
const coldSingleRoutes = (env: Env) => { const n = Number(env.COLD_SINGLE_ROUTES ?? 8); return Number.isFinite(n) && n >= 0 ? Math.min(n, 50) : 8; };

app.use(async (c, next) => {
  if (!PAID_PATHS.has(c.req.path) || c.env.PAYWALL === "off") return next();
  const endpoint = ENDPOINTS.find((e) => e.path === c.req.path);
  if (endpoint && (c.req.method === "GET" || c.req.method === "HEAD")) {
    for (const [name, param] of Object.entries(endpoint.params)) {
      const value = c.req.query(name);
      if (value !== undefined && param.enum && !allowedValue(value, param.enum)) {
        return c.json({ error: `${name} must be one of: ${param.enum.join(", ")}` }, 400);
      }
    }
  }
  // Free preview of what a tool returns: its static documented example, never a live run.
  if (endpoint && c.req.method === "GET" && c.req.query("sample") === "1") {
    return c.json({
      sample: true,
      note: `Static example of what ${endpoint.path} returns; not live data and not charged. Call without sample=1 and pay ${endpoint.price} with any x402 client for a live result.`,
      tool: endpoint.path, price: endpoint.price, example: endpoint.outputExample,
    }, 200, { "X-Sample": "1", "Cache-Control": "public, max-age=3600" });
  }
  // Prepaid card credits: a valid-looking API key (header, or api_key= in the URL for fetch-only clients) replaces the
  // x402 payment for this call. It comes before the free calls, so a keyed request never spends one.
  const creditKey = endpoint && c.req.method === "GET" ? apiKeyFrom((name) => c.req.header(name), (name) => c.req.query(name)) : undefined;
  // A free voice test or trial key (lib/voice-keys.ts) never reaches the credit ledger: it runs only what a voice front admitted.
  if (endpoint && creditKey && voiceKeyKind(creditKey)) return (await admitTrialUpload(c, creditKey)) ?? chargeVoiceKey(c, creditKey, next);
  // A client that explicitly carries a payment must not be hijacked by a stale adt_ key still in the headers: chargeCredits
  // would refuse the key before the payment branches below ever run, losing a valid paid call.
  const carriesPayment = Boolean(c.req.header("payment-signature") || c.req.header("x-payment") || /payment/i.test(c.req.header("authorization") ?? ""));
  // frontKeyPrice: what a voice front set for this request when that is less (short audio, speech per 100 characters; lib/voice-billing.ts).
  if (endpoint && creditKey && !carriesPayment) return chargeCredits(c, frontKeyPrice(c.req.raw, keyPrice(endpoint.path, endpoint.price)), creditKey, next, freeEligible(endpoint.path), !freeEligible(endpoint.path));
  // MPP clients pay one call with Authorization: Payment: evm/charge (USDC on our x402 network, lib/mpp-evm.ts,
  // on by default) or tempo/charge (lib/mpp-tempo.ts, only while TEMPO_PAY_TO is set). The credential names its method.
  const mppCredential = endpoint && c.req.method === "GET" && (evmEnabled(c.env) || tempoEnabled(c.env)) ? c.req.header("authorization") : undefined;
  if (endpoint && mppCredential && /(^|,)\s*Payment\s/i.test(mppCredential)) {
    const method = credentialMethod(mppCredential);
    if (method === "evm" && evmEnabled(c.env)) return payEvm(c, endpoint, mppCredential, next);
    if (method === "tempo" && tempoEnabled(c.env)) return payTempo(c, endpoint, mppCredential, next);
    markStage("attempt"); markStage("refused_format");
    console.warn(`mpp refused_format ${c.req.path}: credential method ${method ?? "unreadable"} is not offered`);
  }
  // x402 version 1 clients pay with X-PAYMENT (lib/x402-v1.ts); v2 clients use PAYMENT-SIGNATURE below.
  const v1Payment = endpoint && c.req.method === "GET" && !c.req.header("payment-signature") ? c.req.header("x-payment") : undefined;
  if (endpoint && v1Payment) return payV1(c, endpoint, v1Payment, next);
  // Trials cover the per-call tools only, never store purchases.
  const trialable = !c.req.path.startsWith("/buy/");
  // A capacity-limited tool runs through a marketplace only for Orthogonal, which bills its buyer our full price (lib/capacity.ts).
  const seller = trialable && c.req.method === "GET" ? marketplaceOf(c.env, c.req.header("x-rapidapi-proxy-secret"), c.req.header("x-fluxa-proxy-secret"), orthogonalSecret((n) => c.req.header(n))) : false;
  const market = seller && marketplaceMayRun(seller, c.req.path) ? seller : false;
  // FluxA lists us as one catch-all endpoint at $0.01, so only tools priced at most $0.01 pass its proxy unpaid; the
  // dearer ones (/package-audit, /trade-insight, the risk checks) get the normal 402, which FluxA's proxy returns uncharged.
  // Orthogonal bills its buyer at our listed price before forwarding, so every price passes.
  if (market === "rapidapi" || market === "orthogonal" || (market === "fluxa" && Number(endpoint?.price.slice(1) ?? Infinity) <= 0.01)) return next();
  // Free calls (lib/free-calls.ts): opt-in with trial=1 over HTTP so plain unpaid requests still get the 402.
  // `freePaused` is only for a pause the operator made. A counter that could not be written is a different
  // thing (30 Nov 2026): it used to set the same flag, so one slow write to the METRICS Durable Object - which
  // holds this counter and the money ledger in one instance - told every visitor "free calls are paused until
  // 00:00 UTC" and answered 503, which request-metrics counts as a server error. Now it falls through to the
  // ordinary paywall, which says the same thing honestly and is not an error.
  let freePaused = false;
  // The capped PDF try (lib/pdf-try.ts): off unless PDF_TRY=on; a browser only, inside the day's total.
  const pdfTry = Boolean(endpoint) && trialable && c.req.method === "GET" && c.req.query("trial") === "1" && !c.req.header("payment-signature") && pdfTryFor(c.env, c.req.path, c.req.header("accept"), c.req.header("user-agent"));
  if (endpoint && trialable && (httpFree(c.req.path) || pdfTry) && c.req.method === "GET" && c.req.query("trial") === "1" && !c.req.header("payment-signature")) {
    let free = await useFreeCall(c.env, c.req.header("cf-connecting-ip"), (reason) => { if (reason === "off") freePaused = true; }, FREE_HTTP_CALLS_PER_CALLER, undefined, "http", isBrowserStyle(c.req.header("user-agent")));
    // A PDF try also needs room in the day's total; it is taken only once the visitor's own free call is in hand, so a
    // visitor who is out of tries cannot use up the total for everyone else.
    if (free && pdfTry) {
      if (await takePdfTry(c.env, isFileRef(c.req.query(FILE_INPUT)))) pdfTryRequests.add(c.req.raw);
      else { await free.refund(); free = null; }
    }
    if (activeTrace()?.stages.has("free_exhausted")) markStage("free_exhausted_by", `/caller/${callerFamily(c.req.header("user-agent")).replace(/_/g, "-")}`);
    if (freePaused && isBrowser(c.req.header("accept"), c.req.header("user-agent"))) {
            // 29 Nov 2026: this answered 503, and lib/request-metrics.ts counts every 5xx as `errored`, so a
      // deliberate "today's free calls are used up" page was recorded as a server failure: /status showed
      // "503 non-JSON text/html" on 702 of 782 tools, including /hash and /keccak, which have no upstream and
      // cannot fail any other way. A used-up daily allowance is a rate limit, so 429 is the honest status
      // (Retry-After already says when it clears) and it leaves the reliability number to real failures.
      return c.html(browserTrialPausedPage(endpoint, c.req.url), 429, { "Retry-After": String(hoursToUtcMidnight() * 3600), "Cache-Control": "no-store" });
    }
    if (free) {
      // A tool that throws (a "not found" 404, an upstream 502) never reaches the status check below, so without
      // this catch the caller loses a free call — and a scarce capped PDF slot — for a call that delivered nothing.
      try {
        await next();
      } catch (err) {
        await free.refund().catch(() => {});
        if (pdfTry && pdfTryRequests.has(c.req.raw)) await refundPdfTry(c.env, isFileRef(c.req.query(FILE_INPUT))).catch(() => {});
        throw err;
      }
      if (c.res.status >= 400) await free.refund().catch(() => {});
      else markStage("free_call");
      c.res.headers.set("X-Free-Trial-Remaining", String(c.res.status >= 400 ? free.left + 1 : free.left));
      // Free calls are for people and agents trying a tool, not for search crawlers indexing the result.
      c.res.headers.set("X-Robots-Tag", "noindex, nofollow");
      // A person who clicked "Run it free" sees the result on a page with what to do next; clients keep the JSON.
      if (c.res.status < 400 && isBrowser(c.req.header("accept"), c.req.header("user-agent")) && (c.res.headers.get("content-type") ?? "").includes("application/json")) {
        const { status } = c.res;
        const headers = new Headers(c.res.headers);
        headers.set("content-type", "text/html; charset=utf-8");
        headers.delete("content-length");
        const page = browserTrialResultPage(endpoint, await c.res.text(), free.left, c.req.url);
        c.res = undefined as never; // Hono copies an existing response's headers into the next one
        c.res = new Response(page, { status, headers });
      } else if (c.res.status >= 400 && c.res.status < 500 && isBrowser(c.req.header("accept"), c.req.header("user-agent")) && (c.res.headers.get("content-type") ?? "").includes("application/json")) {
        // Own inputs from the "Try it" form that the tool refused: say why on a page with the form, not raw JSON.
        const { status } = c.res;
        const headers = new Headers(c.res.headers);
        headers.set("content-type", "text/html; charset=utf-8");
        headers.delete("content-length");
        const page = browserTrialErrorPage(endpoint, await c.res.text(), free.left + 1, c.req.url);
        c.res = undefined as never;
        c.res = new Response(page, { status, headers });
      }
      return;
    }
  }
  if (c.req.method !== "GET" && c.req.method !== "HEAD") return c.json({ error: "method not allowed; use GET" }, 405);
  if (c.req.method === "HEAD") {
    return headPaymentProbe(c.req.raw, (probe) => app.fetch(probe, c.env, c.executionCtx));
  }
  // The x402 library answers a bare 500 "Internal Server Error" when it throws before the tool runs (gateway start-up or
  // building the terms on a cold isolate). /status counted 1-2 of these on seven unrelated tools in the week to 7 Nov:
  // each one a quote or a paid attempt lost. Nothing has run or been charged then, so one more try on a fresh gateway is
  // safe; if that fails too the caller gets an uncharged 503 with Retry-After, which clients retry, instead of a 500.
  // An unpaid quote this colo answered in the last half hour comes from the edge cache and never starts the gateway
  // (lib/quote-cache.ts). Anything with a payment, a key, a free-call request or a browser gets no key and goes on below.
  const quoteKey = endpoint ? quoteCacheKey(c.env, MCP_SERVER_VERSION, c.req.method, c.req.url, (name) => c.req.header(name)) : undefined;
  let answer = quoteKey ? await readQuote(quoteKey) : undefined;
  // One signed v2 payment runs one call at a time (lib/v2-claim.ts): claimed here, before the library verifies and the
  // tool runs, and released below whenever nothing was settled.
  // The normalized-term retry is the same logical attempt and is already covered by the outer request's claim.
  // Reclaiming it can turn a valid payment into a second 402 when the first claim release is delayed or unavailable.
  const internalPaymentRetry = INTERNAL_PAYMENT_RETRIES.has(c.req.raw);
  const v2Claim = endpoint && !answer && !internalPaymentRetry ? await claimV2Payment(c.env, c.req.header("payment-signature")) : undefined;
  if (v2Claim?.taken) {
    markStage("verification_failed");
    console.warn(`x402 v2 payment already in use ${c.req.path}`);
    // The ordinary quote for this request, saying why the payment was not taken.
    const headers = new Headers(c.req.raw.headers);
    for (const name of ["payment-signature", "x-payment", ALIGNED_HEADER]) headers.delete(name);
    const quote = await app.fetch(new Request(c.req.url, { method: "GET", headers }), c.env, c.executionCtx);
    const refused = new Response(quote.body, quote);
    try {
      const required = decodePaymentRequiredHeader(quote.headers.get("payment-required") ?? "");
      refused.headers.set("PAYMENT-REQUIRED", encodePaymentRequiredHeader({ ...required, error: PAYMENT_IN_USE } as never));
    } catch { /* the quote is still a valid 402 */ }
    refused.headers.set("Cache-Control", "no-store");
    return refused;
  }
  if (!answer) {
  let ran = false;
  const tool = () => { ran = true; return next(); };
  const single = !paywall && endpoint && !endpoint.path.startsWith("/buy/") && gatewayRequests++ < coldSingleRoutes(c.env);
  let candidate = paywall ?? buildPaywall(c.env, single ? endpoint : undefined);
  let result: Awaited<ReturnType<typeof candidate>>;
  try {
    result = await candidate(c, tool);
  } catch (e) {
    await v2Claim?.release();
    throw e;
  }
  if (!ran && gatewayFailed(result)) {
    console.error(`paywall start-up failed on ${c.req.path}; retrying on a fresh gateway`);
    paywall = undefined;
    candidate = buildPaywall(c.env);
    try {
      result = await candidate(c, tool);
    } catch (e) {
      await v2Claim?.release();
      throw e;
    }
    if (!ran && gatewayFailed(result)) {
      await v2Claim?.release();
      return c.json({ error: "payment terms could not be prepared just now; nothing was charged, retry in a few seconds", code: "PAYWALL_UNAVAILABLE" }, 503, { "Retry-After": "5", "Cache-Control": "no-store" });
    }
  }
  if (!single && c.res.status < 500 && !gatewayFailed(result)) paywall ??= candidate;
  let response = result instanceof Response ? result : c.res;
  if (response.status >= 400) {
    const recovered = recoverSettledDelivery(c.req.raw);
    if (recovered) {
      console.warn(`x402 v2 settlement_delivery_recovered ${c.req.path} request_id=${activeTrace()?.requestId ?? "unknown"}`);
      c.res = undefined;
      c.res = recovered;
      response = recovered;
      result = recovered;
    }
  }
  // Nothing was settled (refused payment, failed tool, failed settlement): the same payment may be sent again.
  if (v2Claim && !(response.status < 400 && response.headers.has("payment-response"))) await v2Claim.release();
  // A signed v2 request answered 402 is a refused payment. The hooks in lib/payments.ts cover facilitator
  // rejections; anything else (no matching terms, unreadable header) is refused by the library before verify.
  if (response.status === 402 && c.req.header("payment-signature")) {
    const trace = activeTrace();
    // A verified payment whose settlement failed is answered 402 too; it is already counted as settlement_failed,
    // so marking it refused_* as well overstates refusals (16 Nov payments diagnosis: 11 payments, 45 → 34).
    if (!trace?.stages.has("verification_failed") && !trace?.stages.has("facilitator_unavailable") && !trace?.stages.has("settlement_failed") && !trace?.stages.has("verified")
      && !(await retryFollows(c.req.raw.headers, response.headers))) {
      const reason = decodedChallengeError(response.headers.get("payment-required"));
      const stage = /network|chain|unsupported/i.test(reason) ? "refused_network" : /amount|price|value/i.test(reason) ? "refused_amount" : "refused_format";
      markStage(stage);
      console.warn(`x402 v2 ${stage} ${c.req.path}: ${reason}`);
    }
  }
  if (!(result instanceof Response)) return result;
  const tracedExhausted = Boolean(activeTrace()?.stages.has("free_exhausted"));
  // 24 Nov 2026: a plain unpaid 402 used to offer "Try it free" even after all three calls were gone, because only a
  // trial=1 request ever read the counter. Read it once here (no write) so the buy path comes first for a spent caller.
  const trialState = !tracedExhausted && endpoint && trialsEnabled(c.env) && (httpFree(c.req.path) || pdfTryFor(c.env, c.req.path, c.req.header("accept"), c.req.header("user-agent")))
    ? await freeCallStatus(c.env, c.req.header("cf-connecting-ip"), FREE_HTTP_CALLS_PER_CALLER, isBrowserStyle(c.req.header("user-agent"))) : "off";
  const usedFreeCalls = tracedExhausted || trialState === "exhausted";
  const globalPause = freePaused || trialState === "unavailable";
  if (globalPause) freePaused = true;
  const mppReady = tempoEnabled(c.env) || evmEnabled(c.env);
  answer = await readable402(result, origin(c.req.url), Boolean(endpoint) && trialsEnabled(c.env) && (httpFree(c.req.path) || pdfTryFor(c.env, c.req.path, c.req.header("accept"), c.req.header("user-agent"))) && !usedFreeCalls && !globalPause, endpoint && wantsV1Body(c.req.query("x402"), c.env) ? v1Requirements(c.env, endpoint, c.req.url) : [], endpoint ? { endpoint, url: c.req.url } : undefined, Boolean(c.env.STRIPE_READ_KEY), usedFreeCalls ? (globalPause ? "global" : true) : false, mppReady);
  // A plain quote that says "you've used your free calls" is true for this caller only. Neither the colo cache below nor
  // the front (which skips any answer with this header) may keep it and hand it to the next caller.
  const spentQuote = trialState === "exhausted";
  if (spentQuote) { answer = new Response(answer.body, answer); answer.headers.set("X-Free-Trial-Unavailable", "this caller has used its free calls"); }
  if (quoteKey && answer.status === 402 && !freePaused && !spentQuote) {
    const copy = answer.clone();
    c.executionCtx.waitUntil(writeQuote(quoteKey, copy));
  }
  }
  // The same call offered over MPP next to the x402 terms: evm/charge (on by default) and tempo/charge (while
  // TEMPO_PAY_TO is set), as separate challenges in one WWW-Authenticate header.
  if (freePaused) { answer = new Response(answer.body, answer); answer.headers.set("X-Free-Trial-Unavailable", freeCallsPausedNote()); }
  if (answer.status !== 402 || !endpoint) return answer;
  const offers: string[] = [];
  // A broken MPP setup must never take the x402 quote down with it: the x402 terms go out alone then.
  // Tempo goes first: AgentCash's client (mppx 0.8) reads only the first Payment challenge and pays only on Tempo, so
  // with evm first its buyers were refused for an "unsupported token". Newer mppx clients pick by method either way.
  if (tempoEnabled(c.env)) offers.push(await tempoChallenge(c, endpoint).catch((e) => { console.error("mpp tempo challenge failed", e); return ""; }));
  if (evmEnabled(c.env)) offers.push(await evmChallenge(c, endpoint).catch((e) => { console.error("mpp evm challenge failed", e); return ""; }));
  const live = offers.filter(Boolean);
  if (!live.length) return answer;
  const withMpp = new Response(answer.body, answer);
  withMpp.headers.delete("WWW-Authenticate");
  for (const offer of live) withMpp.headers.append("WWW-Authenticate", offer);
  return withMpp;
});

/** The `error` the v2 library put in a 402's PAYMENT-REQUIRED header, for logs; never the request's payment data. */
for (const e of ENDPOINTS) {
  // The IP tools answer a call without `ip` for the address the request came from; no other input is read from a header.
  // NO_INPUT tells a tool that the request carried nothing but control parameters (EMPTY_CALL_DEFAULTS in src/tools.ts).
  app.get(e.path, async (c) => c.json(pickFields(await TOOLS[e.path](c.env, (name) => (name === PDF_TRY_INPUT ? (pdfTryRequests.has(c.req.raw) ? "1" : undefined) : name === CALLER_IP_INPUT ? c.req.header("cf-connecting-ip") : name === FILE_REF_INPUT ? (e.path in FILE_INPUT_PATHS ? c.req.query(FILE_INPUT) : undefined) : name === NO_INPUT ? (Object.entries(c.req.query()).every(([k, v]) => CONTROL_PARAMS.has(k) || v.trim() === "") ? "1" : undefined) : name === "url" && !TARGET_URL_AS_SENT.has(e.path) ? rejoinedTargetUrl(new URL(c.req.url).searchParams, (n) => n in e.params || CONTROL_PARAMS.has(n) || Boolean(ALIAS_OF[n]?.some((input) => input in e.params))) : c.req.query(name))), c.req.query("only"))));
}

/**
 * Paused paths with a successor that does the same job answer a 308 to it, query kept (21 Nov 2026). Both model paths
 * were sold until 20 Nov and stay on the Coinbase Bazaar for 30 days after their last settlement, so routers still
 * probe them, and a router counts every non-402 error against the whole service (lib/tool-errors.ts). The redirect is
 * not a silent swap: its body names the model that will answer, the successor's own 402 quote and answer name it again,
 * and nothing is charged for a redirect. Paused paths without a successor keep the honest 503.
 */
const PAUSED_SUCCESSORS: Readonly<Record<string, { to: string; add?: Readonly<Record<string, string>>; note: string }>> = {
  "/ai/model/qwen3-30b": { to: "/ai/chat-large", note: "Qwen3 30B was retired by Workers AI on 20 Nov 2026. /ai/chat-large answers with Llama 3.3 70B (default) or gpt-oss-120b." },
  "/ai/model/deepseek-r1": { to: "/ai/chat-large", add: { model: "gpt-oss-120b" }, note: "DeepSeek R1 distill was retired by Workers AI on 20 Nov 2026. /ai/chat-large answers with gpt-oss-120b, a reasoning model." },
  // 21 Nov 2026: both still answered 503 to every probe although their pause text names the successor, and a router that
  // still lists them counts each 503 against the whole service. Same inputs (`hash` for the transaction lookup).
  "/base/gas": { to: "/base-gas", note: "/base/gas moved to /base-gas: the same Base gas data plus EIP-1559 fee suggestions." },
  "/base/tx": { to: "/base-tx", note: "/base/tx moved to /base-tx: the same Base transaction lookup plus confirmations and method id." },
};
for (const [path, reason] of Object.entries(PAUSED_FAMILY_TOOLS)) {
  const successor = Object.hasOwn(PAUSED_SUCCESSORS, path) ? PAUSED_SUCCESSORS[path] : undefined;
  app.all(path, (c) => {
    if (activeTrace()?.storefront && (path === "/batch/url-safety" || path === "/batch/phishing-check")) {
      const single = path === "/batch/url-safety" ? "/pack/url-safety" : "/phishing/check";
      return c.json({ code: "TOOL_PAUSED", error: reason, singleItemTool: single, charged: false }, 403, { "Cache-Control": "no-store" });
    }
    if (!successor) return c.json({ code: "TOOL_PAUSED", error: reason + " This request was not charged." }, 503);
    const url = new URL(c.req.url);
    for (const [name, value] of Object.entries(successor.add ?? {})) if (!url.searchParams.has(name)) url.searchParams.set(name, value);
    return c.json({ code: "TOOL_MOVED", movedTo: successor.to, error: `${successor.note} This request was not charged.` }, 308, { Location: `${successor.to}${url.search}`, "Cache-Control": "no-store" });
  });
}

for (const path of DEFERRED_PATHS) {
  app.get(path, (c) =>
    c.json(
      { error: `${path} is temporarily unavailable: no verified live data source is configured. This request was not charged.` },
      503,
    ),
  );
}

// The same tools over MCP. Listing tools is free; calling one requires payment.
app.all("/mcp", (c) => handleMcp(c));
// Signed-in MCP (OAuth, lib/oauth.ts): what app directories list. Registered before /mcp/:bundle.
app.all("/mcp/account", async (c) => {
  const grant = await grantFromRequest(c.env, c.req.header("authorization"));
  return grant ? handleMcp(c, "", undefined, grant) : unauthorized(c);
});
// The ChatGPT plugin listing (1.77.0): the signed-in tools without prices, payment methods or checkout links (mcp.ts).
app.all("/mcp/chatgpt", async (c) => {
  const grant = await grantFromRequest(c.env, c.req.header("authorization"));
  return grant ? handleMcp(c, "", undefined, grant, true) : unauthorized(c, "/mcp/chatgpt");
});
app.all("/mcp/account/:bundle", async (c) => {
  const grant = await grantFromRequest(c.env, c.req.header("authorization"));
  return grant ? handleMcp(c, c.req.param("bundle"), undefined, grant) : unauthorized(c);
});
app.all("/mcp/:bundle", (c) => handleMcp(c, c.req.param("bundle")));
// Card-credit key in the connector URL, for MCP clients that cannot send headers (Claude.ai, ChatGPT and others).
app.all("/mcp/k/:key", (c) => handleMcp(c, "", c.req.param("key")));
app.all("/mcp/k/:key/:bundle", (c) => handleMcp(c, c.req.param("bundle"), c.req.param("key")));

// Card payments: prepaid credits and their API keys.
// OpenAI-compatible chat completions (lib/openai-chat.ts): a front for /ai/chat that goes through the same
// middleware, so every payment path and price applies unchanged. POST takes the OpenAI body; GET takes the same
// inputs in the query (directories that index every route as GET send agents that way). GET /v1/models is free.
app.on(["GET", "HEAD", "POST"], OPENAI_CHAT_PATH, (c) => openAiChatCompletions(c, (req) => app.fetch(req, c.env, c.executionCtx)));
// The chat models, then the audio models and names the voice fronts take (lib/openai-voices.ts `audioModels`). Always 200, with or without a key.
app.get(OPENAI_MODELS_PATH, (c) => { if (wantsElevenShape((n) => c.req.header(n))) return c.json(elevenModels(), 200, { ...ELEVEN_LIST_HEADERS, Vary: "xi-api-key" }); if (c.req.header("anthropic-version")) return c.json(anthropicModels(), 200, { "Cache-Control": "public, max-age=3600", Vary: "anthropic-version" }); const list = openAiModels(); const audio = audioModels(origin(c.req.url), voiceTestKeysOn(c.env)); return c.json({ ...list, data: [...list.data, ...audio.data], audio: audio.about }, 200, { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" }); });
app.on(["GET", "HEAD", "POST"], OPENAI_RESPONSES_PATH, (c) => openAiResponses(c, (req) => app.fetch(req, c.env, c.executionCtx)));
app.on(["GET", "HEAD", "POST"], OPENAI_EMBEDDINGS_PATH, (c) => openAiEmbeddings(c, (req) => app.fetch(req, c.env, c.executionCtx)));
app.on(["GET", "HEAD", "POST"], OPENAI_IMAGES_PATH, (c) => openAiImages(c, (req) => app.fetch(req, c.env, c.executionCtx)));
app.on(["GET", "HEAD", "POST"], OPENAI_SPEECH_PATH, (c) => openAiSpeech(c, (req) => app.fetch(req, c.env, c.executionCtx)));
// GET /v1/audio/voices (lib/openai-voices.ts): the voice names the speech front accepts, free; apps such as Home
// Assistant's openai_tts fill their voice picker from it.
app.get(OPENAI_VOICES_PATH, (c) => {
  const list = openAiVoiceList(c.req.query("language") ?? c.req.query("lang"));
  if ("error" in list) return c.json({ error: { message: list.error, type: "invalid_request_error" } }, 400);
  return c.json(list, 200, { "Cache-Control": "public, max-age=3600", "Access-Control-Allow-Origin": "*" });
});
// The ElevenLabs account surface (lib/eleven-account.ts): voice list, one voice, user and subscription. Free to read;
// ElevenLabs apps read these on setup before they speak. GET /v1/models answers ElevenLabs' shape when xi-api-key is sent.
for (const path of ELEVEN_VOICES_PATHS) app.get(path, (c) => elevenVoicesRoute(c));
app.get(ELEVEN_VOICE_PATH, (c) => elevenVoiceRoute(c));
app.get(ELEVEN_USER_PATH, (c) => elevenUserRoute(c, (req) => app.fetch(req, c.env, c.executionCtx)));
app.get(ELEVEN_SUBSCRIPTION_PATH, (c) => elevenSubscriptionRoute(c, (req) => app.fetch(req, c.env, c.executionCtx)));
// Drop-in voice APIs (lib/voice-fronts.ts): ElevenLabs text to speech and speech to text, OpenAI transcription.
app.on(["GET", "HEAD", "POST"], ELEVEN_TTS_TIMESTAMPS_PATH, (c) => elevenSpeechWithTimestamps(c, (req) => app.fetch(req, c.env, c.executionCtx)));
for (const path of [ELEVEN_TTS_PATH, ELEVEN_TTS_STREAM_PATH]) app.on(["GET", "HEAD", "POST"], path, (c) => elevenLabsSpeech(c, (req) => app.fetch(req, c.env, c.executionCtx)));
app.on(["GET", "HEAD", "POST"], ELEVEN_STT_PATH, (c) => transcribeFront(c, (req) => app.fetch(req, c.env, c.executionCtx), "eleven"));
app.on(["GET", "HEAD", "POST"], OPENAI_TRANSCRIPTIONS_PATH, (c) => transcribeFront(c, (req) => app.fetch(req, c.env, c.executionCtx), "openai"));
app.post(ANTHROPIC_MESSAGES_PATH, (c) => anthropicMessages(c, (req) => app.fetch(req, c.env, c.executionCtx)));
// Anthropic SDKs call this during setup; a free local estimate keeps the paid /v1/messages call reachable.
app.on(["GET", "HEAD", "POST"], ANTHROPIC_COUNT_TOKENS_PATH, async (c) => {
  const body = c.req.method === "GET"
    ? { messages: [{ role: "user", content: c.req.query("prompt") ?? "" }] }
    : await c.req.json().catch(() => ({}));
  return c.json(countTokens(body));
});
app.on(["GET", "HEAD", "POST"], OPENAI_MODERATIONS_PATH, (c) => openAiModerations(c, (req) => app.fetch(req, c.env, c.executionCtx)));
app.on(["GET", "HEAD", "POST"], COHERE_RERANK_PATH, (c) => cohereRerank(c, (req) => app.fetch(req, c.env, c.executionCtx)));
// Cohere v2 is the default SDK generation; the same front answers /v2/rerank in the v2 envelope.
app.on(["GET", "HEAD", "POST"], COHERE_RERANK_V2_PATH, (c) => cohereRerank(c, (req) => app.fetch(req, c.env, c.executionCtx)));
// Cohere v2 is the default SDK generation; the same paid /ai/embed front answers /v2/embed.
app.on(["GET", "HEAD", "POST"], COHERE_EMBED_V2_PATH, (c) => cohereEmbed(c, (req) => app.fetch(req, c.env, c.executionCtx)));
for (const path of Object.keys(SEARCH_API_PATHS) as SearchApiPath[]) app.on(["GET", "HEAD", "POST"], path, (c) => searchApi(c, path, (req) => app.fetch(req, c.env, c.executionCtx)));

app.route("/", credits);
app.route("/", account);
app.route("/", freeKeys);
app.route("/", voiceKeys);
app.route("/", voiceClone);
// Privacy policy, terms and support.
app.route("/", legal);
// OAuth sign-in for MCP apps.
app.route("/", oauth);

// Store for people: product pages, orders paid by plain USDC transfer, downloads.
app.route("/", store);

const origin = (url: string) => new URL(url).origin;
app.get("/", async (c) => {
  // Browsers and directory scrapers get a readable page, programs get the JSON service card.
  // With a public brand set (lib/public-brand.ts) people get the product site's front page; the agent catalogue page
  // stays at /agents. Programs always get the JSON service card.
  // The product site's front page also exists in other languages (lib/i18n): a person who chose one earlier (gc_lang
  // cookie) is sent on to it; a person whose browser asks for one sees a one-tap bar; crawlers get the English page.
  if (!prefersHtml(c.req.header("accept"), c.req.header("user-agent")))
    // Programs get the short card (lib/first-call.ts, under 4 KB); the full one moved to SERVICE_CARD_PATH.
    return c.json(rootCard(origin(c.req.url), { ...firstCallFacts(c.env, c.req.url), payTo: c.env.PAY_TO }));
  const storefront = new URL(c.req.url);
  if (["glyphtools.com", "www.glyphtools.com"].includes(storefront.hostname)) {
    const catalog = storefront.hostname === "glyphtools.com" && c.env.TOOL_PAGES_ORIGIN === GLYPHTOOLS_ORIGIN ? GLYPHTOOLS_ORIGIN + "/tools" : "/tools";
    return c.redirect(`${catalog}${storefront.search}`, 302);
  }
  if (!c.env.PUBLIC_BRAND?.trim()) return c.html(homePage(origin(c.req.url), c.env.PAY_TO, trialsEnabled(c.env), await loadReaderDemo(c.env.ASSETS, origin(c.req.url))));
  const country = (c.req.raw as unknown as { cf?: { country?: unknown } }).cf?.country;
  const decision = decideHome({ userAgent: c.req.header("user-agent"), acceptLanguage: c.req.header("accept-language"), cookie: c.req.header("cookie"), country: typeof country === "string" ? country : undefined });
  // The offer also depends on the country the connection comes from (request.cf.country), so a cached copy of
  // this page must not be served to a visitor from another country: name it in Vary, as Cloudflare varies on
  // CF-IPCountry.
  const vary = { Vary: "Accept-Language, Cookie, CF-IPCountry" };
  if ("redirect" in decision) {
    c.header("Vary", vary.Vary);
    c.header("Cache-Control", "private, no-store");
    return c.redirect(homePath(decision.redirect), 302);
  }
  const page = landingPage(publicBrand(c.env, SERVICE_NAME), origin(c.req.url), Boolean(c.env.STRIPE_READ_KEY), { trial: trialsEnabled(c.env), freeKey: freeKeysOn(c.env), voiceTry: voiceTestKeysOn(c.env) });
  return c.html(withLanguages(page, origin(c.req.url), "en", decision.offer), 200, vary);
});
// The front page in other languages (lib/i18n): one URL each, "/es/" with the slash; "/es" is a permanent redirect to it.
// "/de" was a hop to /de/e-rechnung until the German front page existed; the German page links that section.
for (const lang of OTHER_LANGS) {
  app.get(`/${lang}`, (c) => c.redirect(homePath(lang), 301));
  app.get(homePath(lang), (c) => c.env.PUBLIC_BRAND?.trim()
    ? c.html(withLanguages(landingPage(publicBrand(c.env, SERVICE_NAME), origin(c.req.url), Boolean(c.env.STRIPE_READ_KEY), { trial: trialsEnabled(c.env), freeKey: freeKeysOn(c.env), voiceTry: voiceTestKeysOn(c.env), lang }), origin(c.req.url), lang))
    : c.redirect("/", 302));
}
// The full service card: every tool with its inputs, price and example (what "/" answered programs before 16 Nov 2026).
app.get(SERVICE_CARD_PATH, (c) => c.json(serviceCard(origin(c.req.url), c.env.PAY_TO, c.env.NETWORK, paymentRails(c.env))));
/** What the short llms.txt and the short root card say about this deployment. */
function toolBrand(env: Env, url: string): string {
  return origin(url) === GLYPHTOOLS_ORIGIN ? "GlyphTools" : publicBrand(env, SERVICE_NAME);
}
function firstCallFacts(env: Env, url: string): FirstCallFacts {
  return { brand: toolBrand(env, url), trials: trialsEnabled(env), freeKeys: freeKeysOn(env), ...paymentRails(env) };
}
// The agent catalogue page, whatever "/" shows.
app.get("/agents", async (c) => c.html(homePage(origin(c.req.url), c.env.PAY_TO, trialsEnabled(c.env), await loadReaderDemo(c.env.ASSETS, origin(c.req.url)))));
// Quick-start docs for people who call the APIs with a key (lib/site-pages.ts); /pricing is the card page.
app.get("/docs", (c) => c.html(docsPage(toolBrand(c.env, c.req.url), origin(c.req.url), freeKeysOn(c.env))));
// 21 Nov 2026: people who type /pricing want the plans for people (free tools, Transcribe Pro). Since Phase 0 the
// front page no longer carries a #pricing anchor (its Pricing nav link goes to Studio#plans), so an English buyer
// who typed /pricing landed on a dead anchor - and, worse, on the Swedish locale home. 25 Nov fix: send people to
// the real pricing door, Studio's plans, and keep the query. Without a public brand "/" is the agent catalogue, so
// the developer card page stays the answer there.
// The pricing page (lib/pricing-page.ts) on the Glyphcall host; elsewhere /pricing keeps sending people to /credits.
// The competitor comparisons (lib/alternatives-page.ts): Glyphcall host only, a 404 for the developer catalog host.
for (const alt of ALTERNATIVE_PAGES) app.get(alt.path, (c) => c.env.PUBLIC_BRAND?.trim() ? c.html(alt.page(origin(c.req.url), voicePrices())) : c.notFound());
// The start page: the choices and a short tutorial between the front page and Studio. Glyphcall host only.
app.get(START_PATH, (c) => c.env.PUBLIC_BRAND?.trim() ? c.html(startPage(origin(c.req.url)), 200, { "Cache-Control": "public, max-age=300" }) : c.notFound());
app.get(PRICING_PATH, (c) => c.env.PUBLIC_BRAND?.trim()
  ? c.html(pricingPage(origin(c.req.url), voicePrices()))
  : c.redirect(`/credits${new URL(c.req.url).search}`, 301));
// 25 Nov 2026: /studio used to 404 while every other surface says "Open Studio" - the Studio lives on the voice host.
app.get("/studio", (c) => c.redirect(`${VOICE_SITE}/studio`, 301));
/** The cards list what a buyer can really pay with, not just Base: every x402 network, then MPP (Tempo first). */
function paymentRails(env: Env) {
  return {
    networks: paymentOptions(env).map((o) => o.network),
    mpp: [...(tempoEnabled(env) ? ["tempo/charge"] : []), ...(evmEnabled(env) ? ["evm/charge"] : [])],
  };
}
// Every agent that discovers us downloads this; it only changes with a deploy, so build it once per isolate.
const openApiDocs = new Map<string, string>();
app.get("/openapi.json", (c) => {
  const mpp = mppEnabled(c.env);
  const offers = [...(tempoEnabled(c.env) ? [tempoProtocol(c.env)] : []), ...(evmEnabled(c.env) ? [evmProtocol(c.env)] : [])];
  const key = `${origin(c.req.url)}|${trialsEnabled(c.env)}|${mpp}|${offers.map((o) => `${o.mpp.method}:${o.mpp.currency}`).join(",")}`;
  let body = openApiDocs.get(key);
  if (!body) {
    const doc = openApi(origin(c.req.url), trialsEnabled(c.env), offers);
    // A category host (lib/tts-host.ts) describes only its own tools, under its task name, so MPPScan and the x402
    // registries can register it as its own service (Mercator refreshes from them daily).
    const host = categoryHostOf(c.req.url);
    if (host) {
      const paths = Object.fromEntries(Object.entries(doc.paths).filter(([p]) => host.paths.has(p)));
      body = JSON.stringify({ ...doc, info: { ...doc.info, title: host.service, description: host.about }, paths });
    } else {
      // MPP credit packs are listed only while agent card payments are switched on, so a listed route always pays.
      body = JSON.stringify({ ...doc, paths: { ...doc.paths, ...buyOpenApiPaths(), ...usdcCreditOpenApiPaths(), ...(mpp ? mppCreditOpenApiPaths() : {}) } });
    }
    openApiDocs.set(key, body);
  }
  return c.body(body, 200, { "content-type": "application/json; charset=UTF-8" });
});
app.get("/openapi-marketplace.json", (c) => c.json(marketplaceOpenApi(origin(c.req.url), trialsEnabled(c.env))));
// The short file (lib/first-call.ts, under 8 KB); the long one, unchanged, is /llms-full.txt below.
app.get("/llms.txt", (c) => c.text(llmsShortTxt(origin(c.req.url), firstCallFacts(c.env, c.req.url))));
// The public install document for the MCP server (29 Nov 2026): the repository's own llms-install.md is
// private, so the marketplace and the agents were pointed at a 404; this one is served from the service.
app.get("/llms-install.md", (c) => c.text(installMcpMarkdown(origin(c.req.url), firstCallFacts(c.env, c.req.url))));
app.get("/guides/local-mcp", c => c.html(localMcpHtml(origin(c.req.url), READER_VERSION)));
app.get("/guides/local-mcp.md", c => c.text(localMcpMarkdown(origin(c.req.url), READER_VERSION)));
app.get("/guides/ai-sdk", c => c.html(aiSdkHtml(origin(c.req.url))));
app.get("/guides/ai-sdk.md", c => c.text(aiSdkMarkdown(origin(c.req.url))));
app.get("/guides/sitemap", c => c.html(sitemapGuideHtml(origin(c.req.url), trialsEnabled(c.env) && httpFree("/sitemap"))));
app.get("/guides/sitemap.md", c => c.text(sitemapGuideMarkdown(origin(c.req.url), trialsEnabled(c.env) && httpFree("/sitemap"))));
app.get("/guides/dependency-audit", (c) => c.html(auditGuideHtml(origin(c.req.url), c.env.PAY_TO)));
app.get("/guides/dependency-audit.md", (c) => c.text(auditGuideMarkdown(origin(c.req.url), c.env.PAY_TO)));
for (const kind of ["web-reading", "bitcoin-fees"] as const) {
  app.get(`/guides/${kind}`, async c => c.html(toolGuideHtml(kind, origin(c.req.url), c.env.PAY_TO, kind === "web-reading" ? await loadReaderDemo(c.env.ASSETS, origin(c.req.url)) : undefined)));
  app.get(`/guides/${kind}.md`, c => c.text(toolGuideMarkdown(kind, origin(c.req.url), c.env.PAY_TO)));
}
// Task guides (guides/task-guides.ts): one page per job agents search for, after the specific guide routes above.
app.get("/guides", (c) => c.html(guidesIndexHtml(origin(c.req.url), toolBrand(c.env, c.req.url))));
app.get("/guides/:name{[a-z0-9.-]+}", (c) => {
  const name = c.req.param("name");
  const md = name.endsWith(".md");
  const slug = md ? name.slice(0, -3) : name;
  const page = md ? taskGuideMarkdown(slug, origin(c.req.url), trialsEnabled(c.env)) : taskGuideHtml(slug, origin(c.req.url), trialsEnabled(c.env), toolBrand(c.env, c.req.url));
  if (page === undefined) return c.notFound();
  return md ? c.text(page) : c.html(page);
});
// Focused product pages (lib/product-pages.ts): the front door for people who arrive from a search engine.
for (const product of PRODUCT_PAGES) {
  app.get(`/${product.slug}`, (c) => {
    const capped = trialsEnabled(c.env) && pdfTryOn(c.env, product.tool);
    const tryIt = trialsEnabled(c.env) && (httpFree(product.tool) || capped);
    return c.html(productPage(product, origin(c.req.url), tryIt, (slug) => taskGuide(slug)?.phrase, capped ? `Try it free on your PDF (first ${PDF_TRY_PAGES} pages)` : undefined, Boolean(c.env.STRIPE_READ_KEY), toolBrand(c.env, c.req.url), freeKeysOn(c.env) && freeEligible(product.tool)));
  });
}
// Pack product pages: SEO pages for each credit pack denomination ($1/$5/$20/$100 card, $3/$7 USDC).
for (const { slug, pack } of PACK_PAGES) {
  app.get(`/${slug}`, (c) => c.html(packPage(pack, origin(c.req.url)), 200, { "Cache-Control": "public, max-age=300" }));
}
// Per-country VAT check pages (lib/vat-pages.ts), part of the company-check product.
app.get(VAT_BASE, (c) => c.html(vatIndexPage(origin(c.req.url), trialsEnabled(c.env) && httpFree("/vat/validate"), toolBrand(c.env, c.req.url))));
app.get(`${VAT_BASE}/:country{[a-z-]+}`, (c) => {
  const country = vatCountry(c.req.param("country"));
  return country ? c.html(vatCountryPage(country, origin(c.req.url), trialsEnabled(c.env) && httpFree("/vat/validate"), toolBrand(c.env, c.req.url))) : c.notFound();
});
// E-invoice product page and one page per validation rule (lib/einvoice-pages.ts).
app.get(EINVOICE_BASE, (c) => c.html(einvoiceIndexPage(origin(c.req.url), trialsEnabled(c.env) && httpFree("/einvoice/validate"), toolBrand(c.env, c.req.url))));
app.get(EINVOICE_RULES, (c) => c.html(einvoiceRulesIndexPage(origin(c.req.url), toolBrand(c.env, c.req.url))));
// The free e-invoice viewer (lib/einvoice-viewer.ts): reads the file in the browser, so it serves the same static page to everyone.
app.get(EINVOICE_VIEWER, (c) => c.html(einvoiceViewerPage("en", origin(c.req.url), toolBrand(c.env, c.req.url)), 200, { "Cache-Control": "public, max-age=300" }));
app.get(EINVOICE_VIEWER_DE, (c) => c.html(einvoiceViewerPage("de", origin(c.req.url), toolBrand(c.env, c.req.url)), 200, { "Cache-Control": "public, max-age=300" }));
// The e-invoice creator (lib/einvoice-creator.ts): a form over /einvoice/create, free calls first, then the $1 credit pack.
app.get(EINVOICE_CREATOR, (c) => c.html(einvoiceCreatorPage("en", origin(c.req.url), toolBrand(c.env, c.req.url)), 200, { "Cache-Control": "public, max-age=300" }));
app.get(EINVOICE_CREATOR_DE, (c) => c.html(einvoiceCreatorPage("de", origin(c.req.url), toolBrand(c.env, c.req.url)), 200, { "Cache-Control": "public, max-age=300" }));
// The invoice check for people (lib/invoice-check-page.ts): an upload form over the paid /invoice/check.
app.get(INVOICE_CHECK_PAGE, (c) => c.html(invoiceCheckPage("en", origin(c.req.url), toolBrand(c.env, c.req.url)), 200, { "Cache-Control": "public, max-age=300" }));
app.get(INVOICE_CHECK_PAGE_DE, (c) => c.html(invoiceCheckPage("de", origin(c.req.url), toolBrand(c.env, c.req.url)), 200, { "Cache-Control": "public, max-age=300" }));
app.get(`${EINVOICE_RULES}/:rule{[a-z0-9-]+}`, (c) => {
  const rule = einvoiceRule(c.req.param("rule"));
  return rule ? c.html(einvoiceRulePage(rule, origin(c.req.url), trialsEnabled(c.env) && httpFree("/einvoice/validate"), toolBrand(c.env, c.req.url))) : c.notFound();
});
// The same three page kinds in German (lib/einvoice-pages-de.ts).
app.get(EINVOICE_BASE_DE, (c) => c.html(einvoiceIndexPageDe(origin(c.req.url), trialsEnabled(c.env) && httpFree("/einvoice/validate"), toolBrand(c.env, c.req.url))));
app.get(EINVOICE_RULES_DE, (c) => c.html(einvoiceRulesIndexPageDe(origin(c.req.url), toolBrand(c.env, c.req.url))));
app.get(`${EINVOICE_RULES_DE}/:rule{[a-z0-9-]+}`, (c) => {
  const rule = einvoiceRule(c.req.param("rule"));
  return rule ? c.html(einvoiceRulePageDe(rule, origin(c.req.url), trialsEnabled(c.env) && httpFree("/einvoice/validate"), toolBrand(c.env, c.req.url))) : c.notFound();
});
// Per-country company register pages (lib/register-pages.ts), part of the company-check product.
app.get(REGISTER_BASE, (c) => c.html(registerIndexPage(origin(c.req.url), toolBrand(c.env, c.req.url))));
app.get(`${REGISTER_BASE}/:country{[a-z-]+}`, (c) => {
  const country = registerCountry(c.req.param("country"));
  return country ? c.html(registerCountryPage(country, origin(c.req.url), trialsEnabled(c.env) && httpFree(country.tool), toolBrand(c.env, c.req.url))) : c.notFound();
});
// LexGlyph (16 Nov 2026): EU law search for people, free within a daily allowance (lib/lexglyph-page.ts).
app.get(LEXGLYPH_PATH, async (c) => c.html(await lexglyphHtml(c.env, origin(c.req.url), new URL(c.req.url).searchParams, c.req.header("cf-connecting-ip"), c.req.header("accept-language"))));
// LexGlyph's security and confidentiality page (18 Nov 2026): what is kept, where it is processed (lib/lexglyph-security.ts).
app.get(LEXGLYPH_SECURITY_PATH, (c) => c.html(lexglyphSecurityHtml(origin(c.req.url), pickUiLang(c.req.query("lang") ?? null, c.req.header("accept-language")), LEXGLYPH_PATH)));
// Phase B (18 Nov 2026): an article as it read on a date, and the answer as a Word document (lib/lexglyph-extra.ts).
app.get(LEXGLYPH_VERSION_PATH, async (c) => c.html(await lexglyphVersionHtml(c.env, new URL(c.req.url).searchParams, pickUiLang(c.req.query("lang") ?? null, c.req.header("accept-language")), LEXGLYPH_PATH)));
app.get(GLYPHTOOLS_LEX_PATH, async (c) => {
  if (origin(c.req.url) !== GLYPHTOOLS_ORIGIN || c.env.TOOL_PAGES_ORIGIN !== GLYPHTOOLS_ORIGIN) return c.notFound();
  return c.html(await lexglyphHtml(c.env, GLYPHTOOLS_ORIGIN, new URL(c.req.url).searchParams, c.req.header("cf-connecting-ip"), c.req.header("accept-language")));
});
app.get(`${GLYPHTOOLS_LEX_PATH}/security`, (c) => {
  if (origin(c.req.url) !== GLYPHTOOLS_ORIGIN || c.env.TOOL_PAGES_ORIGIN !== GLYPHTOOLS_ORIGIN) return c.notFound();
  return c.html(lexglyphSecurityHtml(GLYPHTOOLS_ORIGIN, pickUiLang(c.req.query("lang") ?? null, c.req.header("accept-language")), GLYPHTOOLS_LEX_PATH));
});
app.get(`${GLYPHTOOLS_LEX_PATH}/version`, async (c) => {
  if (origin(c.req.url) !== GLYPHTOOLS_ORIGIN || c.env.TOOL_PAGES_ORIGIN !== GLYPHTOOLS_ORIGIN) return c.notFound();
  return c.html(await lexglyphVersionHtml(c.env, new URL(c.req.url).searchParams, pickUiLang(c.req.query("lang") ?? null, c.req.header("accept-language")), GLYPHTOOLS_LEX_PATH));
});
app.on("POST", [LEXGLYPH_EXPORT_PATH, `${GLYPHTOOLS_LEX_PATH}/export`], async (c) => {
  if (c.req.path !== LEXGLYPH_EXPORT_PATH && (origin(c.req.url) !== GLYPHTOOLS_ORIGIN || c.env.TOOL_PAGES_ORIGIN !== GLYPHTOOLS_ORIGIN)) return c.notFound();
  const body = await c.req.parseBody().catch(() => ({} as Record<string, unknown>));
  const data = typeof body.data === "string" ? body.data : "";
  try {
    const { bytes, filename } = lexglyphExport(data);
    return new Response(bytes, { headers: { "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "content-disposition": `attachment; filename="${filename}"`, "cache-control": "no-store" } });
  } catch (e) {
    return c.text(e instanceof HttpError ? e.message : "could not build the document", e instanceof HttpError ? (e.status as 400) : 400);
  }
});// Glyphcall Transcribe Pro, the monthly plan for transcription (lib/voice-pro.ts). Prices come from the catalog.
const voicePriceOf = (path: string) => ENDPOINTS.find((e) => e.path === path)?.price ?? "$0.05";
setVoicePrices({ long: voicePriceOf("/transcribe/long"), short: voicePriceOf("/transcribe"), summary: voicePriceOf("/transcribe/summary") });
app.get(VOICE_PRO_PATH, (c) => c.html(voiceProPage(origin(c.req.url), voicePrices())));
app.get("/tools", (c) => c.html(toolIndexPage(origin(c.req.url), byCategory(), toolBrand(c.env, c.req.url), Boolean(c.env.STRIPE_READ_KEY))));
app.get("/tools/:slug", async (c) => {
  const tool = toolBySlug(c.req.param("slug"));
  if (!tool) return c.notFound();
  // Tools whose example has a current answer show it (at most 15 minutes old); the rest keep their static example.
  const live = await liveAnswer(tool, c.env, (p) => c.executionCtx.waitUntil(p));
  // Capacity-limited tools (AI media, rendering, transcription, search) are outside the free calls, so no free button.
  const capped = trialsEnabled(c.env) && pdfTryOn(c.env, tool.path);
  return c.html(toolDocPage(tool, origin(c.req.url), trialsEnabled(c.env) && (httpFree(tool.path) || capped), live, capped ? `Try it free on your PDF (first ${PDF_TRY_PAGES} pages)` : undefined, toolBrand(c.env, c.req.url), Boolean(c.env.STRIPE_READ_KEY)));
});
// IndexNow: INDEXNOW_KEY is defined with the lex host's paths above.
app.get(`/${INDEXNOW_KEY}.txt`, (c) => c.text(INDEXNOW_KEY));
app.get("/sitemap.xml", (c) => {
  // Each host lists only its own pages: the tool host the tool pages, the public site the voice pages; the paid origin keeps both.
  const host = new URL(c.req.url).hostname, toolHost = toolHostOf(c.env);
  const kind = toolHost && host === toolHost ? "tools" : toolHost && (host === "glyphcall.com" || host === "www.glyphcall.com") ? "voice" : "all";
  const xml = sitemapXml(origin(c.req.url), kind);
  return c.body(kind === "voice" ? xml : withEinvoicePages(xml, origin(c.req.url)), 200, { "Content-Type": "application/xml; charset=utf-8" });
});
app.get("/robots.txt", (c) => c.env.NOINDEX === "on" ? c.text("User-agent: *\nDisallow: /\n") : c.text(new URL(c.req.url).hostname === toolHostOf(c.env) ? robotsTxt(origin(c.req.url)) : withPublicSitemap(robotsTxt(origin(c.req.url)), origin(c.req.url), c.env.PUBLIC_SITE_ORIGIN)));
const FAVICON = Uint8Array.from(atob(FAVICON_ICO_BASE64), (ch) => ch.charCodeAt(0));
app.get("/favicon.ico", (c) => c.body(FAVICON, 200, { "Content-Type": "image/x-icon", "Cache-Control": "public, max-age=86400" }));
const LOGO = Uint8Array.from(atob(LOGO_PNG_BASE64), (ch) => ch.charCodeAt(0));
for (const path of ["/logo.png", "/favicon.png", "/apple-touch-icon.png"]) app.get(path, (c) => c.body(LOGO, 200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" }));
// VerifyMCP ownership claim (https://verifymcp.io/docs/build/owners-json): host-wide and for /mcp.
for (const path of ["/.well-known/owners.json", "/mcp/.well-known/owners.json"]) {
  app.get(path, (c) => c.json({ $schema: "https://verifymcp.io/schemas/owners.json", owners: [SUPPORT_EMAIL] }, 200, { "Cache-Control": "public, max-age=3600" }));
}
app.get("/favicon.svg", (c) => c.body(FAVICON_SVG, 200, { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" }));
const OG_IMAGE = Uint8Array.from(atob(OG_IMAGE_PNG_BASE64), (ch) => ch.charCodeAt(0));
app.get("/og.png", (c) => c.body(OG_IMAGE, 200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" }));
const OG_GLYPHCALL = Uint8Array.from(atob(OG_GLYPHCALL_PNG_BASE64), (ch) => ch.charCodeAt(0));
// The installable voice app (lib/voice-app.ts): one page in every language, one URL each (like the front page),
// its manifest and a service worker limited to /app. A visitor who chose a language earlier is sent on to that
// language's page, exactly as the front page does; a crawler or a first-time visitor reads English.
// The installable app was removed (owner, 27 Nov 2026: "we only use our online studio"): every old address of it, in
// every language, is a permanent redirect to the online Studio.
const APP_GONE = new RegExp("^/(?:(?:" + OTHER_LANGS.join("|") + ")/)?app/?$");
app.on(["GET", "HEAD"], "/:a{.+}", async (c, next) => APP_GONE.test(c.req.path) ? c.redirect(VOICE_SITE + "/studio", 301) : next());
app.get("/manifest.webmanifest", (c) => c.body(JSON.stringify(appManifest(publicBrand(c.env, SERVICE_NAME))), 200, { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" }));
app.get("/sw.js", (c) => c.body(appServiceWorker(), 200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "Service-Worker-Allowed": APP_PATH }));
app.get("/og-glyphcall.png", (c) => c.body(OG_GLYPHCALL, 200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" }));
app.get("/health", (c) => c.json({ ok: true }));
// Owned buyer instructions only. No installation, wallet work or paid execution.
app.on(["GET","HEAD"],"/skills/index.json",c=>c.json(readerSkillIndex(origin(c.req.url),READER_VERSION)));
// The catalog skill (guides/catalog-skill.ts): one SKILL.md for every tool, at the path the repository uses and at the
// Agent Skills discovery location, whose index carries the digest of the exact bytes served from this host.
const MARKDOWN = { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" };
for (const path of [`/skills/${CATALOG_SKILL_NAME}/SKILL.md`, `/.well-known/agent-skills/${CATALOG_SKILL_NAME}/SKILL.md`]) {
  app.on(["GET", "HEAD"], path, (c) => c.body(catalogSkillMarkdown(origin(c.req.url)), 200, MARKDOWN));
}
app.on(["GET", "HEAD"], `/.well-known/agent-skills/${READER_SKILL_NAME}/SKILL.md`, (c) => c.body(readerSkillMarkdown(origin(c.req.url), READER_VERSION), 200, MARKDOWN));
app.on(["GET", "HEAD"], "/.well-known/agent-skills/index.json", async (c) => c.json(await agentSkillsIndex(origin(c.req.url), [
  { name: READER_SKILL_NAME, description: READER_SKILL_DESCRIPTION, url: `/.well-known/agent-skills/${READER_SKILL_NAME}/SKILL.md`, text: readerSkillMarkdown(origin(c.req.url), READER_VERSION) },
]), 200, { "Cache-Control": "public, max-age=3600" }));
app.on(["GET","HEAD"],"/skills/spellzcode-x402-reader/SKILL.md",c=>c.body(readerSkillMarkdown(origin(c.req.url),READER_VERSION),200,{"Content-Type":"text/markdown; charset=utf-8"}));

// Static, generated public examples and client artifacts. No arbitrary-URL proxy or paid work.
const readerAssets = new Set([
  "/clients/reader/1.1.1/reader-client.mjs", "/clients/reader/1.1.1/SHA256SUMS",
  "/clients/reader/1.1.2/reader-client.mjs", "/clients/reader/1.1.2/SHA256SUMS", "/clients/reader/1.1.2/command-builder.js",
  "/clients/reader/1.2.0/reader-client.mjs", "/clients/reader/1.2.0/SHA256SUMS", "/clients/reader/1.2.0/command-builder.js",
  "/clients/reader/1.2.1/reader-client.mjs", "/clients/reader/1.2.1/SHA256SUMS", "/clients/reader/1.2.1/command-builder.js", "/clients/reader/1.2.1/reader-mcp.mjs",
  "/clients/reader/1.3.0/reader-client.mjs", "/clients/reader/1.3.0/SHA256SUMS", "/clients/reader/1.3.0/command-builder.js", "/clients/reader/1.3.0/reader-mcp.mjs",
  "/clients/reader/1.3.0/reader-client.mjs.sha256", "/clients/reader/1.3.0/reader-mcp.mjs.sha256",
  ...["reader-client.mjs","reader-mcp.mjs","command-builder.js","SHA256SUMS","reader-client.mjs.sha256","reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.3.1/${file}`),
  ...["reader-client.mjs","reader-mcp.mjs","command-builder.js","SHA256SUMS","reader-client.mjs.sha256","reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.4.0/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.4.1/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.5.0/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.5.1/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.6.0/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.0/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.1/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.2/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.3/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.4/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.5/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.6/${file}`),
  ...["reader-client.mjs", "reader-mcp.mjs", "command-builder.js", "SHA256SUMS", "reader-client.mjs.sha256", "reader-mcp.mjs.sha256"].map(file=>`/clients/reader/1.7.7/${file}`),
  "/examples/extract/section-result.json", "/examples/extract/sources/job-flow.svg",
  "/examples/extract/markdown-guide.json", "/examples/extract/sources/markdown-guide.md",
  ...["source.xml", "index.xml", "result.json", "manifest.json", "index.html"].map(file => `/examples/sitemap/${file}`),
  "/examples/extract/manifest.json", "/examples/extract/index.html", "/examples/extract/benchmark.json",
  ...["technical-guide", "short-article", "long-document"].flatMap(id => [`/examples/extract/${id}.json`, `/examples/extract/sources/${id}.html`]),
]);
app.get("/examples/sitemap", c => c.redirect("/examples/sitemap/", 308));
app.on(["GET", "HEAD"], "/examples/sitemap/", c => c.env.ASSETS.fetch(new Request(new URL("/examples/sitemap/index.html", c.req.url), c.req.raw)));
app.get("/examples/extract", c => c.redirect("/examples/extract/", 308));
app.on(["GET", "HEAD"], "/examples/extract/", c => c.env.ASSETS.fetch(new Request(new URL("/examples/extract/index.html", c.req.url), c.req.raw)));
for (const prefix of ["/examples/extract/*", "/examples/sitemap/*", "/clients/reader/*"]) {
  app.on(["GET", "HEAD"], prefix, async c => readerAssets.has(c.req.path) ? await c.env.ASSETS.fetch(c.req.raw) : c.json({ error: "not found" }, 404));
}
// Product walkthrough: one stable demo link on our own domain (src/lib/demo-page.ts, recording in public/demo.gif).
app.get("/demo", c => c.html(demoPage(origin(c.req.url), TOOL_COUNT)));
app.on(["GET", "HEAD"], "/demo.gif", c => c.env.ASSETS.fetch(c.req.raw));
// ChatGPT plugin review walkthrough (recorded 26 Oct 2026 in ChatGPT with the custom MCP plugin): OpenAI's reviewers open it from the submission.
app.on(["GET", "HEAD"], "/review/chatgpt-demo.gif", c => c.env.ASSETS.fetch(c.req.raw));
/**
 * The report routes read the Metrics object. While it is out of its daily free-plan quota (resets 00:00 UTC) every
 * call to it throws: answer a retryable 503 that says the tools still work, not a bare 500 that a directory health
 * check reads as a dead seller.
 */
async function fromMetrics(read: () => Promise<Response>): Promise<Response> {
  try {
    return await read();
  } catch (err) {
    console.error("metrics report unavailable", err);
    return Response.json(
      { error: "usage figures are unavailable right now (storage quota, resets 00:00 UTC). The tools and x402 payments keep working." },
      { status: 503, headers: { "Retry-After": "600" } },
    );
  }
}
/** True when `header` is "Bearer <token>" for the configured token; digests compared, so no early exit on a prefix. */
async function ownerToken(token: string | undefined, header: string | undefined): Promise<boolean> {
  if (!token || !header?.startsWith("Bearer ")) return false;
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(token), digest(header.slice(7))]);
  return a.every((byte, i) => byte === b[i]);
}
/**
 * The report routes (security scan H1, 21 Nov 2026). Every GET used to send the isolate's pending counters to the
 * Metrics object and then read a report of up to 2.2 MB, so a loop of anonymous GETs ran up Durable Object requests
 * and Worker CPU. With REPORT_CACHE_SECONDS set (wrangler.jsonc: 300), an anonymous answer is built at most once per
 * that many seconds in an isolate and kept in memory (no KV, no cache write, no Durable Object write), and an anonymous
 * read never sends the counters: they reach the object on their own schedule (lib/metrics-batch.ts), so an anonymous
 * report can be a few minutes behind. Without the variable (tests, local runs) every read is fresh, as before.
 * Anonymous answers carry Cache-Control: public, max-age=300; X-Metrics-State and the card figures only go to a caller
 * with the REVENUE_TOKEN bearer, whose report is always fresh (counters sent first) and never cached. Who may read what
 * is otherwise unchanged.
 */
const REPORT_CACHE = { "Cache-Control": "public, max-age=300" };
const reportMemo = new Map<string, { env: unknown; at: number; body: string; type: string; coverage: string | null }>();
type ReportMode = { owner: boolean; flush: boolean };
async function report(c: Context<{ Bindings: Env }>, build: (mode: ReportMode) => Promise<Response>): Promise<Response> {
  const owner = await ownerToken(c.env.REVENUE_TOKEN, c.req.header("authorization"));
  if (owner) {
    const res = await fromMetrics(() => build({ owner: true, flush: true }));
    const fresh = new Response(res.body, res);
    fresh.headers.set("Cache-Control", "private, no-store");
    return fresh;
  }
  const ttlMs = Math.max(0, Math.min(3600, Number(c.env.REPORT_CACHE_SECONDS) || 0)) * 1000;
  const memo = reportMemo.get(c.req.path);
  if (ttlMs && memo && memo.env === c.env && Date.now() - memo.at < ttlMs) {
    return new Response(memo.body, { status: 200, headers: { "Content-Type": memo.type, ...REPORT_CACHE, ...(memo.coverage ? { "X-Metrics-Coverage": memo.coverage } : {}) } });
  }
  const res = await fromMetrics(() => build({ owner: false, flush: !ttlMs }));
  if (res.status !== 200) return res;
  const body = await res.text();
  const type = res.headers.get("content-type") ?? "application/json; charset=UTF-8";
  const coverage = res.headers.get("X-Metrics-Coverage");
  if (ttlMs) reportMemo.set(c.req.path, { env: c.env, at: Date.now(), body, type, coverage });
  return new Response(body, { status: 200, headers: { "Content-Type": type, ...REPORT_CACHE, ...(coverage ? { "X-Metrics-Coverage": coverage } : {}) } });
}
// Daily request counts per paid path. Aggregates only, so it is safe to leave public.
app.get("/metrics", (c) => report(c, async ({ owner, flush }) => {
  if (!c.env.METRICS) return c.json({ error: "metrics storage unavailable" }, 503);
  const metrics = c.env.METRICS.get(c.env.METRICS.idFromName("global"));
  if (flush) await sendBatchNow(metrics);
  // Whether counters are being written (buffer age, last write, last write error): for the owner only.
  if (owner) c.header("X-Metrics-State", JSON.stringify(await metrics.flushState()));
  const days = await metrics.report();
  c.header("X-Metrics-Coverage", JSON.stringify({ windowDays: 30, observedDays: Object.keys(days).length, completeness: "unknown" }));
  return c.json(days);
}));
// Requests per day by calling software family (bots, HTTP libraries, agents) and outcome.
// Only the software name is stored, never the full User-Agent or any caller address.
app.get("/metrics/callers", (c) => report(c, async ({ flush }) => {
  if (!c.env.METRICS) return c.json({ error: "metrics storage unavailable" }, 503);
  const metrics = c.env.METRICS.get(c.env.METRICS.idFromName("global"));
  if (flush) await sendBatchNow(metrics);
  const [http, mcp] = await Promise.all([metrics.callers(), metrics.mcpClients()]);
  return c.json({ http, mcpConnections: mcp });
}));
// Reliability per tool over 7 days: executed calls only (unpaid quotes are not counted).
// A browser gets a human reliability page; a program (Accept: application/json, or any non-HTML client) keeps
// the exact JSON answer it always had, so monitors and the agent docs are untouched. Both are built from the
// same counters. /status is in NEGOTIATED_PATHS, so the answer is cached per Accept.
// A browser gets a human reliability page; a program (Accept: application/json, or any non-HTML client) keeps
// the exact JSON answer it always had, so monitors and the agent docs are untouched. Both are built from the
// same counters. /status is in NEGOTIATED_PATHS, so the answer is cached per Accept, and both branches ride
// the report outage path (a Metrics outage is a retryable 503, never a bare 500).
app.get("/status", async (c) => {
  const wantHtml = wantsHtml(c.req.header("accept"), c.req.header("sec-fetch-mode"));
  const paths = ENDPOINTS.map((e) => e.path);
  const note = "Counts recorded executions including paid, unsettled, credit, marketplace and trial calls. successRate excludes caller errors (4xx, and a target URL that did not answer); `recent` covers the current and preceding 2 UTC days. Missing rows and lost buffered counts are not zero traffic.";
  if (!wantHtml) return report(c, async ({ flush }) => {
    if (!c.env.METRICS) return c.json({ error: "metrics storage unavailable" }, 503);
    const metrics = c.env.METRICS.get(c.env.METRICS.idFromName("global"));
    if (flush) await sendBatchNow(metrics);
    return c.json({ generatedAt: new Date().toISOString(), note, ...await metrics.status(paths) });
  });
  return fromMetrics(async () => {
    if (!c.env.METRICS) {
      const empty = {
        windowDays: 7,
        coverage: { sinceUtc: "", throughUtc: "", observedDays: 0, missingDays: 7, recentObservedDays: 0, recentMissingDays: 3, note: "Metrics storage is unavailable; these values are placeholders." },
        served: 0,
        serverErrors: 0,
        successRate: null,
        recent: { days: 3, served: 0, serverErrors: 0, successRate: null },
        medianDailySuccessRate: null,
        daysAt99: 0,
        byDay: [],
        tools: [],
      };
      const unavailableNote = "Metrics storage unavailable. The placeholder counts below are not live traffic data; tools and x402 payments keep working.";
      return new Response(statusPage(origin(c.req.url), empty, `${unavailableNote} ${note}`, toolBrand(c.env, c.req.url)), {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=UTF-8",
          "Retry-After": "600",
          "Cache-Control": "no-store",
        },
      });
    }
    const metrics = c.env.METRICS.get(c.env.METRICS.idFromName("global"));
    await sendBatchNow(metrics);
    return c.html(statusPage(origin(c.req.url), await metrics.status(paths), note, toolBrand(c.env, c.req.url)), 200, { "Cache-Control": "public, max-age=300" });
  });
});
app.get("/revenue", (c) => report(c, async ({ owner, flush }) => {
  if (!c.env.METRICS) return c.json({ error: "revenue storage unavailable" }, 503);
  const global = c.env.METRICS.get(c.env.METRICS.idFromName("global"));
  if (flush) await sendBatchNow(global);
  const x402 = await global.revenueSummary(owner);
  // Card-credit sales are private business figures: shown only with the owner's REVENUE_TOKEN.
  if (!owner) return c.json(x402);
  const cardCredits = await c.env.METRICS.get(c.env.METRICS.idFromName("credits")).creditSummary();
  return c.json({ ...x402, cardCredits });
}));
// Signed seller evidence (1.251.0): verifiable, self-published settlement totals and reliability, not proof of paid delivery.
// Aggregates facts already public at /revenue and /status and signs them with the payee key published at
// /.well-known/agent-payee-keys.json. No new claim, no spend, no account, no change to prices or routing.
for (const path of ["/.well-known/seller-evidence.json", "/.well-known/seller-evidence"]) {
  app.get(path, (c) => fromMetrics(async () => {
    if (!c.env.METRICS) return c.json({ error: "metrics storage unavailable" }, 503);
    const global = c.env.METRICS.get(c.env.METRICS.idFromName("global"));
    await sendBatchNow(global);
    const [revenue, reliability] = await Promise.all([
      global.revenueSummary(),
      global.status(ENDPOINTS.map((e) => e.path)),
    ]);
    return c.json(await sellerEvidence(c.env, origin(c.req.url), revenue, reliability), 200, { "Cache-Control": "public, max-age=1800" });
  }));
}
// The resource manifest, also at the ".json" spelling some crawlers (gold-402 entries, agent kits) look for.
for (const path of ["/.well-known/x402", "/.well-known/x402.json"]) {
  app.get(path, (c) => {
    const host = categoryHostOf(c.req.url);
    const only = host?.paths;
    const url = origin(c.req.url);
    // 20 Nov 2026: llms.txt promises "every tool with its terms" here, but a v1 URL-only list forced a v2 client to
    // issue one GET per tool to learn price/payTo. Serve the full v2 terms (same source as /discovery/resources) while
    // keeping the v1 `resources` array and `version` field untouched — older crawlers and the parity test rely on both.
    const terms = discoveryResources(c.env, url, DISCOVERY_PAGE_LIMIT, 0, only);
    return c.json({
      version: 1,
      x402Version: 2,
      // Legacy v1 shape, unchanged: the exact URL list in the same order as /discovery/resources.
      resources: salesOrdered(ENDPOINTS).filter((e) => !only || only.has(e.path)).map((e) => url + e.path),
      // v2 shape: each resource with its accepts[] (scheme, network, amount, asset, payTo), description and tags.
      resourcesV2: terms.items.map((i) => ({ resource: i.resource, type: i.type, x402Version: i.x402Version, accepts: i.accepts, lastUpdated: i.lastUpdated, description: i.description, mimeType: i.mimeType, serviceName: i.serviceName, tags: i.tags, extensions: i.extensions, metadata: i.metadata })),
      discovery: `${url}/discovery/resources`,
    });
  });
}
// Bazaar-shaped discovery index of every tool (lib/discovery-index.ts): paged like the facilitator's own.
// Crawlers ask for the same pages all day and the index only changes with a deploy or a payment setting, so each
// isolate builds a page once (14 Nov 2026: it was rebuilt, 701 tools with their terms, on every request).
const discoveryPages = new Map<string, string>();
app.get("/discovery/resources", (c) => {
  const limit = Number(c.req.query("limit"));
  const offset = Number(c.req.query("offset"));
  const key = `${origin(c.req.url)}|${limit}|${offset}|${quoteFingerprint(c.env, MCP_SERVER_VERSION)}`;
  let body = discoveryPages.get(key);
  if (!body) {
    body = JSON.stringify(discoveryResources(c.env, origin(c.req.url), limit, offset, categoryHostOf(c.req.url)?.paths));
    if (discoveryPages.size < 24) discoveryPages.set(key, body);
  }
  return c.body(body, 200, { "content-type": "application/json; charset=UTF-8", "Cache-Control": "public, max-age=300" });
});
// Proves to the 402 Index directory that we run this domain. A hash, not a secret.
app.get("/.well-known/402index-verify.txt", (c) => c.text("97ea469f48e8639eaabd19626b4e62fbecf181f91cbb7554b25413a977f2a427"));
// Glama connector ownership claim (public token bound to our Glama account; keep it published).
// Our payout wallets, declared for the trust checkers that watch sellers for a hijacked wallet (src/lib/payout-wallets.ts).
app.get("/.well-known/paycheck.json", (c) => c.json(paycheckDeclaration(c.env), 200, { "Cache-Control": "public, max-age=3600" }));
app.get("/.well-known/glama.json", (c) => c.json({ $schema: "https://glama.ai/mcp/schemas/connector.json", claim: "glama_claim_n6dyHp-kpVDnsj1SvyWEhoeenwlxpGQj" }));
app.get("/.well-known/mcp/server-card.json", (c) => c.json(mcpServerCard(origin(c.req.url), paymentRails(c.env).networks)));
app.get("/.well-known/api-catalog", (c) =>
  c.body(JSON.stringify(apiCatalog(origin(c.req.url))), 200, { "content-type": "application/linkset+json" }),
);

// Discovery paths other conventions use; each serves an existing description, so nothing new to keep in step.
app.get("/.well-known/mcp.json", (c) => c.json(mcpServerCard(origin(c.req.url), paymentRails(c.env).networks)));
app.get("/.well-known/mcp", (c) => c.json(mcpServerCard(origin(c.req.url), paymentRails(c.env).networks)));
// A2A agent card (1.84.0): the Agent2Agent discovery file A2A registries and FluxA's AgentMarket crawl.
for (const path of ["/.well-known/agent.json", "/.well-known/agent-card.json"]) {
  app.get(path, (c) => c.json(agentCard(origin(c.req.url), paymentRails(c.env).networks, c.env.PUBLIC_SITE_ORIGIN), 200, { "Cache-Control": "public, max-age=3600" }));
}
// Pages published through /page/publish (1.84.0): sanitised HTML from KV, noindex, strict CSP, gone after at most 7 days.
app.get("/p/:id", async (c) => {
  // Other people's pages never appear under the owner's puzzle domain, which only runs the indexing test.
  if (new URL(c.req.url).hostname === INDEXING_TEST_HOST) return c.notFound();
  const page = await readPage(c.env.TRIALS ?? null, c.req.param("id"));
  if (!page) return c.html("<!doctype html><meta charset=utf-8><meta name=robots content=noindex><title>Page not found</title><p>This page does not exist or has expired. Pages published through GlyphTools stay online for at most 7 days.</p>", 404);
  return c.html(pageHtml(page, SUPPORT_EMAIL), 200, {
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy": "default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=60",
  });
});
app.get("/.well-known/ai-plugin.json", (c) => c.json(aiPluginManifest(origin(c.req.url))));
app.get("/llms-full.txt", (c) => c.text(llmsTxt(origin(c.req.url), trialsEnabled(c.env), c.env.PAY_TO)));

// Verified payee records (2027 flagship, Phase 0; routes/payee.ts). The free side: a seller claims a record, people and
// agents read it. Agents' pre-payment check is the paid tool /payee/check (registered with the tools above).
app.get(DECLARATION_PATH, (c) => c.json(ownDeclaration(c.env, origin(c.req.url)), 200, { "Cache-Control": "public, max-age=3600" }));
app.get(KEYS_PATH, async (c) => c.json(await publicKeys(c.env), 200, { "Cache-Control": "public, max-age=3600" }));
app.get("/payee", (c) => c.html(payeeLandingPage(origin(c.req.url)), 200, { "Cache-Control": "public, max-age=3600" }));
app.get("/payee/registry", async (c) => c.json({ records: await registry(c.env), record: `${origin(c.req.url)}/payee/<domain>`, claim: `${origin(c.req.url)}/payee/claim?domain=<domain>` }, 200, { "Cache-Control": "public, max-age=300" }));
app.get("/payee/lookup", (c) => {
  try { return c.redirect(`/payee/${payeeDomain(c.req.query("domain"))}`, 303); } catch { return c.redirect("/payee", 303); }
});
app.get("/payee/claim", async (c) => {
  const o = origin(c.req.url);
  const domain = payeeDomain(c.req.query("domain"));
  const stored = await readRecord(c.env, domain);
  const recent = !!stored && Date.now() - Date.parse(stored.verifiedAt) < CLAIM_COOLDOWN_MIN * 60_000;
  let record = stored;
  if (!recent) {
    await takeDailyBudget(c.env, "payee-claim", c.env.PAYEE_CLAIM_DAILY_CAP, 300, "payee verification");
    record = await verifyPayee(domain, payeeDeps(c.env));
    if (record.status !== "none") await storeRecord(c.env, record);
  }
  const attestation = record && record.status !== "none" ? await attest(record, c.env, ISSUER) : null;
  if (isBrowser(c.req.header("accept"), c.req.header("user-agent"))) return c.html(payeeRecordPage(o, record!, attestation), 200, { "Cache-Control": "no-store" });
  return c.json({ record, attestation, cached: recent, page: `${o}/payee/${domain}`, free: true, note: recent ? `Checked less than ${CLAIM_COOLDOWN_MIN} minutes ago; this is the stored record.` : "Checked now. Records are kept only when the domain serves a declaration." }, 200, { "Cache-Control": "no-store" });
});
app.get("/payee/:domain", async (c) => {
  const raw = c.req.param("domain");
  if (!raw.includes(".")) return c.notFound();
  const o = origin(c.req.url);
  let domain: string;
  try { domain = payeeDomain(raw); } catch { return c.notFound(); }
  const record = await readRecord(c.env, domain);
  const html = isBrowser(c.req.header("accept"), c.req.header("user-agent"));
  if (!record) {
    const claim = `${o}/payee/claim?domain=${encodeURIComponent(domain)}`;
    // The name is escaped where it is printed (21 Nov 2026). It was printed as it came, safe only because payeeDomain
    // lets nothing but a host name through; the page must not depend on a check made somewhere else staying strict.
    const shown = domain.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
    return html
      ? c.html(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content=noindex><title>No payee record for ${shown}</title><body style="font:16px/1.5 system-ui;max-width:640px;margin:40px auto;padding:0 16px"><h1>No record for ${shown} yet</h1><p>The business can publish ${DECLARATION_PATH} and <a href="${claim}">claim its record</a>. <a href="${o}/payee">How it works</a>.</p>`, 404)
      : c.json({ error: `no payee record for ${domain}`, claim, howTo: `${o}/payee` }, 404);
  }
  const attestation = await attest(record, c.env, ISSUER);
  return html ? c.html(payeeRecordPage(o, record, attestation), 200, { "Cache-Control": "public, max-age=300" }) : c.json({ record, attestation }, 200, { "Cache-Control": "public, max-age=300" });
});

// The free tool finder (1.110.0): which of our tools does a job, in plain words. Word matching only (no model), so it
// costs nothing to answer; /recommend is the paid version with a reranker. Before this an agent that had just bought one
// tool had no free way to ask this service what else it sells for its next job.
app.get("/find", async (c) => {
  const text = (c.req.query("need") ?? c.req.query("q") ?? c.req.query("task") ?? c.req.query("query") ?? "").trim().slice(0, 300);
  const o = origin(c.req.url);
  if (!text) return c.json({ error: "describe the job in a few plain words, for example /find?need=current gas price on Base", free: true, catalog: `${o}/discovery/resources` }, 400);
  const count = Math.min(10, Math.max(1, Math.trunc(Number(c.req.query("count") ?? c.req.query("limit") ?? 5)) || 5));
  try {
    const found = await recommend(c.env, text, count, null, o);
    return c.json({ ...found, free: true, note: "This lookup is free. For an eligible HTTP trial, use trial=1 on a pick marked inHttpFreeCalls; inFreeCalls refers to MCP eligibility. Limits apply." }, 200, { "Cache-Control": "public, max-age=300" });
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    return c.json({ error: err.message.replace("; nothing was charged", ""), free: true, picks: [], catalog: `${o}/discovery/resources`, docs: `${o}/llms.txt` }, err.status as 400 | 404);
  }
});

// A2A v1.0: SendMessage finds the paid calls for a job and returns their terms. Free, like /find.
app.post("/a2a", (c) => handleA2a(c.req.raw, c.env, origin(c.req.url)));
// Keep the homepage payment marks reachable when the Worker-first asset config sends requests through Hono.
app.on(["GET", "HEAD"], "/payment-logos/*", (c) => c.env.ASSETS.fetch(c.req.raw));
// A guessed URL gets the closest tools and every catalog instead of a dead end.
app.notFound((c) => {
  // A person following a dead link in a browser gets a Glyphcall page; every other client keeps the JSON below.
  // The page is audience-aware (29 Nov 2026): a guessed tool URL, or any path on the tools host, gets the tool
  // catalogue as its primary action. The voice-brand page is unchanged and carries no developer links.
  if (wantsHtml(c.req.header("accept"), c.req.header("sec-fetch-mode"))) {
    const host = new URL(c.req.url).hostname;
    const toolsHost = host === toolHostOf(c.env) || host === "glyphtools.com" || host === "tools.funwords.eu" || host.endsWith(".tools.funwords.eu");
    const audience = toolsHost || c.req.path.startsWith("/tools/") || /^\/[a-z0-9-]{3,60}-api$/.test(c.req.path) ? "tools" : "voice";
    return c.html(notFoundPage(audience, audience === "tools" ? toolBrand(c.env, c.req.url) : "Glyphcall"), 404, { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  }
  const o = origin(c.req.url);
  const suggestions = suggestTools(c.req.path);
  return c.json({
    error: "not found",
    ...(suggestions.length ? { didYouMean: suggestions.map((p) => `${o}${p}`) } : {}),
    find: `${o}/find?need=<the job in plain words> (free)`,
    docs: `${o}/llms.txt`, catalog: `${o}/discovery/resources`, openapi: `${o}/openapi.json`, mcp: `${o}/mcp`,
  }, 404);
});
app.onError((err, c) => {
  if (err instanceof HttpError) {
    // A tool that refuses its inputs (400) also says which inputs it takes and shows its published example call, so an
    // agent can correct the request from the answer alone instead of giving up (10 Nov 2026: three paid /llm/chat calls
    // in a row got only "prompt is required").
    const tool = err.status === 400 ? ENDPOINTS.find((e) => e.path === c.req.path) : undefined;
    const help = tool ? {
      inputs: Object.fromEntries(Object.entries(tool.params).filter(([name]) => name !== "only").map(([name, p]) => [name, `${p.required ? "required" : "optional"} ${p.type}: ${p.description.slice(0, 140)}`])),
      example: `${origin(c.req.url)}${tool.path}?${exampleQuery(tool)}`,
    } : {};
    // "Nothing found" from a tool is 422 NOT_FOUND over HTTP, never 404: see src/lib/tool-errors.ts.
    const answer = toolErrorAnswer(err, err.status === 404 && ENDPOINTS.some((e) => e.path === c.req.path), help);
    return c.json(answer.body, answer.status as typeof err.status);
  }
  console.error(loggable(err));
  // An outside source that timed out or could not be reached (a tool without its own catch): say so, uncharged.
  if (isUpstreamFailure(err)) return c.json({ error: "an outside data source did not respond in time; not charged, try again" }, 502);
  return c.json({ error: "internal error" }, 500);
});

// Behind the quote front the production secrets live with the front's Worker name: fill them in first
// (lib/front-secrets.ts). Without the FRONT_SECRETS binding this is app.fetch unchanged.
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    let full: Env;
    try {
      full = await withFrontSecrets(env);
    } catch (e) {
      console.error("front secrets unavailable", e);
      return new Response(JSON.stringify({ error: "the service is starting; nothing was charged, retry in a few seconds", code: "STARTING" }), { status: 503, headers: { "content-type": "application/json", "retry-after": "2", "cache-control": "no-store" } });
    }
    return app.fetch(request, full, ctx);
  },
};
export { Metrics, Accounts };
