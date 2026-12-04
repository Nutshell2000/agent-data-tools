export interface Env {
  PAY_TO: string;
  NETWORK: `${string}:${string}`;
  /** Further networks where tools accept payment, comma-separated (see lib/networks.ts). */
  EXTRA_NETWORKS?: string;
  /** Solana address that receives USDC on Solana; when unset, Solana is not offered. */
  SOLANA_PAY_TO?: string;
  FACILITATOR_URL: string;
  PAYWALL: string;
  TRIALS_ENABLED?: string;
  /** "on" opens the capped free try for PDF reading to browsers (lib/pdf-try.ts); unset means PDF reading is paid only. The owner's switch. */
  PDF_TRY?: string;
  /** Free PDF tries per UTC day in total (default 150). */
  PDF_TRY_DAILY_CAP?: string;
  /** Total free tries a day on uploaded files (lib/pdf-try.ts); default 150. */
  PDF_TRY_UPLOAD_DAILY_CAP?: string;
  /** "v1" puts the x402 v1 terms back in every tool's 402 body (the behaviour before 1.117.0); unset means the body mirrors the v2 header. */
  QUOTE_BODY?: string;
  /** "off" sends every unpaid quote through the gateway again (lib/quote-cache.ts); unset means repeat quotes come from the edge cache. */
  QUOTE_CACHE?: string;
  /** How many first tool requests a fresh isolate answers on a one-route gateway before building the full one (default 8; "0" off). */
  COLD_SINGLE_ROUTES?: string;
  BASE_RPC_URL: string;
  CDP_API_KEY_ID?: string;
  CDP_API_KEY_SECRET?: string;
  // Set once the API is listed on RapidAPI: the secret its proxy sends with every call.
  RAPIDAPI_PROXY_SECRET?: string;
  // Secret FluxA's proxy sends as X-FluxA-Proxy-Secret (a static parameter in FluxA's Monetize Studio): lib/marketplace.ts.
  FLUXA_PROXY_SECRET?: string;
  // Credential Orthogonal's proxy sends for its own paying buyers (set in its seller dashboard; one or more, comma
  // separated, at least 16 characters each): lib/marketplace.ts `orthogonalSecret`.
  ORTHOGONAL_PROXY_SECRET?: string;
  // Comma-separated SHA-256 hex hashes of review keys (lib/review-keys.ts): adt_ keys for marketplace reviewers and demos.
  REVIEW_KEY_HASHES?: string;
  // Brave Search API key for /search (secret, set 22 Oct 2026), and the most upstream searches per UTC day (default 500;
  // wrangler.jsonc sets 120 to stay inside Brave's free monthly credits).
  /** Hosts that used to be the public site, comma-separated: their pages answer 301 to PUBLIC_SITE_ORIGIN (lib/public-site.ts). */
  RETIRED_PUBLIC_HOSTS?: string;
  /** Hosts whose human pages moved to PUBLIC_SITE_ORIGIN for browsers only, comma-separated (the paid workers.dev origin):
   *  a GET that asks for text/html and would answer a 200 page gets a 301; every API, MCP, payment and tool path stays
   *  (lib/public-site.ts movedBrowserPageUrl). */
  BROWSER_PAGES_MOVED_HOSTS?: string;
  /** Origin of the tool-catalog pages (guides, docs, /tools, API landing pages), e.g. https://tools.funwords.eu: browsers asking for them on any other host are sent there (lib/tool-page-split.ts). Unset = no split. */
  TOOL_PAGES_ORIGIN?: string;
  /** Origin of the public site for people (canonical URLs), e.g. https://tools.funwords.eu; unset = each host names itself. */
  PUBLIC_SITE_ORIGIN?: string;
  /** The name shown on the pages written for people (lib/public-brand.ts); unset = the service name. */
  PUBLIC_BRAND?: string;
  SEARCH_API_KEY?: string;
  /** Deepgram API key (Worker secret): switches on the hosted de, fr, nl, it and ja voices (lib/deepgram-tts.ts). Unset = those languages answer 503, uncharged. */
  DEEPGRAM_API_KEY?: string;
  /** Private key of the resale hot wallet (src/lib/resale.ts); a small float, never the owner's or the income wallet's key. */
  RESALE_WALLET_KEY?: string;
  /** Upstream purchases a UTC day for resold tools (default 150). */
  RESALE_DAILY_CAP?: string;
  /** Read-only GitHub token (fine-grained, no permissions) for /github/* (5,000 requests an hour; keyless reads are refused on shared egress). */
  GITHUB_TOKEN?: string;
  /** OpenAlex API key (free, $1 a day; 14 Nov 2026). Without it OpenAlex shares $0.10 a day per IP, and Cloudflare's egress shares it. */
  OPENALEX_API_KEY?: string;
  /** Companies House API key (UK register in /company/search; 15 Nov 2026). */
  COMPANIES_HOUSE_API_KEY?: string;
  /** Danish CVR system-to-system access (Erhvervsstyrelsen Elasticsearch; 15 Nov 2026). */
  CVR_USER?: string;
  CVR_PASSWORD?: string;
  /** Optional free LI.FI API key for /swap/quote and /bridge/quote (keyless quotes are rate-limited on shared egress). */
  LIFI_API_KEY?: string;
  SEARCH_DAILY_CAP?: string;
  /** Origin in the URL /page/publish answers with; staging sets its own, production uses the public origin. */
  PAGE_ORIGIN?: string;
  /** Workers AI calls per UTC day (default 1000) and hosted-browser launches per UTC day (default 60): the spend caps on Workers Paid. */
  AI_DAILY_CAP?: string;
  BROWSER_DAILY_CAP?: string;
  /** Browser launches a UTC day for the page reader's own escalated read (default 25; routes/extract.ts), on top of the browser routes' cap. */
  EXTRACT_BROWSER_DAILY_CAP?: string;
  // Restricted Stripe key that can only read Checkout Sessions; /credits/claim uses it to confirm card payments.
  STRIPE_READ_KEY?: string;
  /** Stripe webhook signing secret for checkout fulfillment and paid-invoice renewals. */
  STRIPE_WEBHOOK_SECRET?: string;
  /** Owner-only bearer token for private sales figures on /revenue (card-credit totals). Optional secret. */
  REVENUE_TOKEN?: string;
  /** Separate operator-only bearer token for credit-call reconciliation. */
  CREDIT_RECONCILIATION_TOKEN?: string;
  /** Seconds an anonymous /metrics, /metrics/callers, /status or /revenue answer is kept per isolate (src/index.ts report()). */
  REPORT_CACHE_SECONDS?: string;
  // MPP (agent card payments for credit packs): restricted key with PaymentIntents write, and the Stripe profile id.
  STRIPE_MPP_KEY?: string;
  STRIPE_PROFILE_ID?: string;
  /**
   * Per-call MPP on the tools (lib/mpp-tempo.ts): the Tempo address that receives USDC.e. While unset,
   * no tool offers MPP. TEMPO_NETWORK=testnet uses Moderato and pathUSD (staging only); TEMPO_RPC_URL
   * overrides the public RPC; MPP_SECRET_KEY signs challenges (default: derived from CDP_API_KEY_SECRET).
   */
  /** "off" switches off per-call MPP with USDC on NETWORK (lib/mpp-evm.ts), which is otherwise on. */
  MPP_EVM?: string;
  TEMPO_PAY_TO?: string;
  TEMPO_NETWORK?: string;
  TEMPO_RPC_URL?: string;
  MPP_SECRET_KEY?: string;
  AI: Ai;
  BROWSER: Fetcher;
  // Holds trial counters and store orders.
  TRIALS?: KVNamespace;
  /** ChatGPT plugin domain-verification token (public); the KV key openai-apps-challenge also works. */
  OPENAI_APPS_CHALLENGE?: string;
  // Product files under public/. The Worker runs first, so they are never served directly.
  ASSETS: Fetcher;
  // This same Worker, for requests to its own public URL (a Worker cannot fetch its workers.dev host).
  SELF?: Fetcher;
  /**
   * Free keys by e-mail (lib/free-keys.ts): "on" offers them, and only when EMAIL (a Cloudflare Email Service
   * send_email binding) and FREE_KEY_FROM (a sender on a domain onboarded there) are both set.
   */
  FREE_KEYS?: string;
  /** "on" makes /robots.txt answer `Disallow: /` (staging: a test copy must not be indexed). */
  NOINDEX?: string;
  /**
   * Free voice keys (lib/voice-keys.ts), each off unless "on": VOICE_TEST_KEYS offers POST /keys/voice-test (25 short calls
   * on the voice fronts; VOICE_TEST_KEYS_PER_DAY keys a day, default 100), CREDITS_TRIAL offers POST /credits/trial (one
   * file a day per address for the voice site; CREDITS_TRIAL_MINUTES audio minutes a day, default 200).
   */
  VOICE_TEST_KEYS?: string;
  /** Voice cloning (lib/voice-clone.ts): off unless "on" AND the https upstream URL and the HMAC secret below are set. */
  VOICE_CLONE?: string;
  VOICE_CLONE_UPSTREAM?: string;
  VOICE_CLONE_SECRET?: string;
  VOICE_TEST_KEYS_PER_DAY?: string;
  CREDITS_TRIAL?: string;
  CREDITS_TRIAL_MINUTES?: string;
  FREE_KEY_FROM?: string;
  /** Payee records (routes/payee.ts): Ed25519 private JWK that signs attestations (secret; unset = unsigned). */
  PAYEE_SIGNING_KEY?: string;
  /** Free payee claims per UTC day (default 300); each reads four outside sources. */
  PAYEE_CLAIM_DAILY_CAP?: string;
  EMAIL?: { send(message: { to: string; from: string; subject: string; text: string; html?: string }): Promise<{ messageId: string }> };
  /** Durable storage for Glyphcall customer accounts (passkeys, e-mail challenges, sessions and credit links). */
  ACCOUNTS?: DurableObjectNamespace<import("../accounts").Accounts>;
  /** Secret used to hash account identifiers, seal e-mail addresses, and bind account checkout links. */
  ACCOUNT_AUTH_SECRET?: string;
  /** Sender address on a Cloudflare Email Service domain enabled for outbound mail. */
  ACCOUNT_EMAIL_FROM?: string;
  // EU law search index (routes/law-search.ts): passages and their full-text index in D1 (EU jurisdiction), their
  // bge-m3 vectors in Vectorize. Built by scripts/law-index/build.mjs. Optional: without them /law/search answers 503.
  LAW_DB?: D1Database;
  /** LexGlyph's free keyword searches a day in total (src/lib/lexglyph-page.ts; default 500). */
  LEXGLYPH_DAILY_CAP?: string;
  LAW_VECTORS?: VectorizeIndex;
  /** Swedish statutes, section by section (18 Nov 2026; Vectorize se-law, scripts/law-index/build-se.mjs). */
  SE_VECTORS?: VectorizeIndex;
  // Request counters. Optional so local runs without the binding still work.
  METRICS?: DurableObjectNamespace<import("../metrics").Metrics>;
}

export const trialsEnabled = (env: Pick<Env, "TRIALS_ENABLED">): boolean => env.TRIALS_ENABLED === "on";

/** Error whose message is safe to show to the caller. Not charged (status >= 400). */
export class HttpError extends Error {
  constructor(
    public status: 400 | 404 | 415 | 422 | 429 | 502 | 503 | 504,
    message: string,
    public code?: string,
    /** Machine-readable parts of the refusal (for example the section ids a page does offer), sent beside `error`. */
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const isAddress = (v: string): v is `0x${string}` => /^0x[0-9a-fA-F]{40}$/.test(v);

/** A timed-out or unreachable outside fetch (AbortSignal.timeout, network failure), as opposed to a bug of ours. */
export const isUpstreamFailure = (err: unknown) =>
  err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError" || (err instanceof TypeError && /fetch|network/i.test(err.message)));
