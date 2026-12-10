// Prepaid card credits: the second way to pay for tools, for agents and people without a USDC wallet.
// A Stripe payment link sells a pack; /credits/claim checks the Checkout Session with Stripe and issues
// an API key; each tool call then spends credits instead of an x402 payment. 1 credit = $0.001.
// The ledger lives in the Metrics Durable Object under the name "credits", so every spend is atomic.

export const CREDIT_KEY_PREFIX = "adt_";
export const MICROS_PER_CREDIT = 1000;

/**
 * What each pack costs and gives. The Stripe payment links carry metadata adt_credits with the same number.
 * The $1 pack (25 Oct 2026, the owner's decision: a first card step cheaper than $5 for the people who land on a tool page) is
 * sold over MPP at /credits/buy/1; its Stripe payment link ($1.00 USD, metadata adt_credits=1000, success URL
 * /credits/claim?session_id={CHECKOUT_SESSION_ID}, automatic tax off so the total stays $1.00) was created on 25 Oct.
 */
export const CREDIT_PACKS = [
  { usdCents: 100, credits: 1_000, url: "https://buy.stripe.com/fZufZhdSGgq3bFU5MNbII06" },
  { usdCents: 500, credits: 5_000, url: "https://buy.stripe.com/bJe4gz5ma1v99xMa33bII02" },
  { usdCents: 2_000, credits: 22_000, url: "https://buy.stripe.com/eVq3cv01Q3Dh4dsdffbII03" },
  { usdCents: 10_000, credits: 125_000, url: "https://buy.stripe.com/cNi8wP5ma6Pt8tI1wxbII04" },
] as const;

/**
 * The packs a wallet can buy with USDC over x402 (lib/usdc-credits.ts; 10 Nov 2026, the owner's decision: $1, $5 and $20
 * with the same credits as the card packs, so the $20 pack carries the same 10% bonus). The $100 pack stays card-only.
 */
/**
 * USDC-only packs (21 Nov 2026): the same amounts as the $3 and $7 monthly plans, paid once from a wallet, for buyers who
 * cannot pay by card. They give exactly what the price covers (credits = usdCents * 10, the plan pricing rule) and are
 * never offered by card: they are not in CREDIT_PACKS, so not in WEB_PACKS, top-up links, the card buttons or MPP.
 */
export const USDC_ONLY_PACKS = [
  { usdCents: 300, credits: 3_000 },
  { usdCents: 700, credits: 7_000 },
] as const;
export const USDC_PACKS: readonly { readonly usdCents: number; readonly credits: number }[] = [
  ...CREDIT_PACKS.filter((p) => p.usdCents <= 2_000).map(({ usdCents, credits }) => ({ usdCents, credits })),
  ...USDC_ONLY_PACKS,
].sort((a, b) => a.usdCents - b.usdCents);
export const usdcPackPath = (p: { usdCents: number }) => `/credits/usdc/${p.usdCents / 100}`;
/** The packs as data for /credits and catalogs. */
export const usdcPackList = (origin: string) => USDC_PACKS.map((p) => ({ price: `$${p.usdCents / 100}`, credits: p.credits, buy: `${origin}${usdcPackPath(p)}`, pay: "x402 (USDC)" }));
/** One sentence for hints: where a wallet prepays and what it gets. The $5 pack leads; the others are named. */
export const usdcPrepayLine = (origin: string) => {
  const lead = USDC_PACKS.find((p) => p.usdCents === 500) ?? USDC_PACKS[0];
  const others = USDC_PACKS.filter((p) => p !== lead).map((p) => `$${p.usdCents / 100}`).join(" or ");
  return `Calling often with a wallet? Prepay once: GET ${origin}${usdcPackPath(lead)} with your x402 client ($${lead.usdCents / 100} USDC for ${lead.credits.toLocaleString("en-US")} credits; ${others} at ${origin}/credits/usdc/<amount>) returns an API key. Send it as Authorization: Bearer on later calls and they need no payment each.`;
};

/**
 * Top-ups: a pack bought through a link carrying client_reference_id=topup_<key hash> adds its credits
 * to that existing key, so a buyer never has to reconfigure their apps with a new key. Only the
 * SHA-256 of the key travels through Stripe; anyone may pay into a key, nobody can spend from one.
 */
export const topUpReference = (keyHash: string) => `topup_${keyHash}`;
// Keep the request local to the storefront when the buyer resumes after payment.
function validToolRequest(path: string): boolean {
  const pathname = path.split("?")[0];
  return /^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(pathname)
    && !/[#\\\u0000-\u001f\u007f]/.test(path);
}

export function paymentLinkForTool(link: string, request: string): string {
  if (!validToolRequest(request) || request.length > 300) return link;
  const params = new URL(request, "https://localhost").searchParams;
  if (params.has("api_key") || params.has("access_token")) return link;
  const bytes = new TextEncoder().encode(request);
  const reference = "tool_" + btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  if (reference.length > 200) return link;
  const checkout = new URL(link);
  checkout.searchParams.set("client_reference_id", reference);
  return checkout.href;
}

export const toolPathFromReference = (ref: unknown): string | undefined => {
  if (typeof ref !== "string") return undefined;
  try {
    let path: string;
    if (/^tool_[A-Za-z0-9_-]+$/.test(ref) && ref.length <= 200) {
      const raw = atob(ref.slice(5).replace(/-/g, "+").replace(/_/g, "/"));
      path = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(Uint8Array.from(raw, c => c.charCodeAt(0)));
    } else if (ref.startsWith("tool:")) {
      path = decodeURIComponent(ref.slice(5));
    } else return undefined;
    return path.length <= 300 && validToolRequest(path) ? path : undefined;
  } catch { return undefined; }
};
export const keyHashFromReference = (ref: unknown) => typeof ref === "string" && /^topup_[0-9a-f]{64}$/.test(ref) ? ref.slice(6) : undefined;

/** A marketing page reference ("/pricing/starter", "/start/pack", "/home-pack", "/", "/credits"): a slash path of [A-Za-z0-9_-] segments ("/" alone allowed), at most 140 chars. */
function validPageRef(page: string): boolean {
  return page.length <= 140
    && /^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)?$/.test(page)
    && !/[#?\\\u0000-\u001f\u007f]/.test(page);
}

/**
 * Marketing pages (/pricing, /start, the front page, /credits) tag their Stripe links with
 * client_reference_id=page_<base64url of the page path>, so /credits/claim can attribute a purchase to the page
 * that sold it. Base64url keeps the value inside Stripe's accepted set ([A-Za-z0-9_-], at most 200 chars) — the same
 * encoding paymentLinkForTool uses for tool_ references. Unlike a tool_ reference a page reference is attribution
 * data only: the claim page never offers to "continue" it, so it is stored as pageReference, never toolReference.
 */
export function pageReferenceForPage(page: string): string {
  if (!validPageRef(page)) return "";
  const bytes = new TextEncoder().encode(page);
  const reference = "page_" + btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return reference.length <= 200 ? reference : "";
}

export const pagePathFromReference = (ref: unknown): string | undefined => {
  if (typeof ref !== "string" || !/^page_[A-Za-z0-9_-]+$/.test(ref) || ref.length > 200) return undefined;
  try {
    const raw = atob(ref.slice(5).replace(/-/g, "+").replace(/_/g, "/"));
    const path = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(Uint8Array.from(raw, c => c.charCodeAt(0)));
    return validPageRef(path) ? path : undefined;
  } catch { return undefined; }
};
/** The packs with a Stripe checkout page: what browsers, hints and top-up lists show. MPP sells every pack. */
/** How many calls a pack pays for at a tool's price, for hints (1 credit = $0.001). */
export const callsAt = (credits: number, price: string) => Math.floor(credits / Math.round(Number(price.slice(1)) * 1000)).toLocaleString("en-US");
export const WEB_PACKS = CREDIT_PACKS.filter((p) => (p.url as string) !== "");
export const topUpLinks = (keyHash: string) => WEB_PACKS.map((p) => ({ price: `$${p.usdCents / 100}`, credits: p.credits, buy: `${p.url}?client_reference_id=${topUpReference(keyHash)}` }));

/** "$0.001" -> 1000 (USD micros). Throws on anything that is not a plain dollar price. */
export function priceMicros(price: string): number {
  const m = /^\$(\d+)(?:\.(\d{1,6}))?$/.exec(price);
  if (!m) throw new Error(`not a dollar price: ${price}`);
  return Number(m[1]) * 1_000_000 + Number((m[2] ?? "").padEnd(6, "0"));
}

export const creditsFromMicros = (micros: number) => Math.round(micros / MICROS_PER_CREDIT * 1000) / 1000;

/**
 * The API key from `Authorization: Bearer adt_…` (or a bare `adt_…`) or `X-API-Key: adt_…`, when it has our shape; with
 * `query`, also from `?api_key=adt_…`. The query form exists for clients that can only fetch a URL (31 Oct 2026: Keenable's
 * and Exa's page readers made 1,200 free /pdf/text and /extract calls a day for their agents and then hit the limit with no
 * way to send a header). A key in a URL can land in logs, so /credits says to rotate a key that was shared.
 */
export function apiKeyFrom(header: (name: string) => string | undefined, query?: (name: string) => string | undefined): string | undefined {
  // MCP clients pass the Authorization value as typed, so accept the key with or without "Bearer ".
  const auth = /^(?:Bearer\s+)?(adt_\S+)$/i.exec((header("authorization") ?? "").trim())?.[1];
  const key = auth ?? header("x-api-key")?.trim() ?? query?.("api_key")?.trim();
  return key && isCreditKey(key) ? key : undefined;
}

export const isCreditKey = (key: string) => /^adt_[A-Za-z0-9_-]{32,64}$/.test(key);

export function newCreditKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return CREDIT_KEY_PREFIX + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashCreditKey(key: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The monthly plans. A plan is an automatic monthly top-up of one key: a Stripe subscription whose every paid invoice
 * adds the plan's credits to the same ledger the packs use, so credits never expire and nothing else about a key
 * changes. Each payment link is a recurring monthly price in USD with metadata adt_credits equal to `credits` and
 * automatic tax off.
 *
 * The rule since 21 Nov 2026 (the owner's decision): a plan never gives more credits than its price covers at
 * 1 credit = $0.001, so `credits <= usdCents * 10` on every plan on sale (tests/credit-plans.test.cjs). Before that
 * date the plans gave 15,000 credits for $3 or $9 and 40,000 for $19; the model cost of spending those could exceed
 * the price paid.
 *
 * `verifyCheckout` matches a paid subscription checkout by (amount in USD cents, adt_credits) against EVERY row here,
 * whatever its `kind`:
 *   "voice":     the plans on sale (the ladder below, plus the voice site's own Voice Pro and Voice-and-Transcribe
 *                links). `WEB_PLANS` and `planLinks` list the ladder, entry plan first: 28 Nov 2026 the developer
 *                pages sold a second, competing ladder ($3 and $19), so one page offered the same $3 twice and the
 *                whole plan structure depended on which door a buyer came through. There is now ONE ladder, on every
 *                page; the old developer rows stay only to verify a checkout through their links.
 *   "retired":   pairs no page offers any more (url ""). Their payment links may still be live, and a checkout
 *                through one is granted exactly what that link promised.
 * Transcribe Pro has the entry plan's amount and credits, so it shares that row; only its link differs
 * (VOICE_PRO_URL).
 *
 * `PLAN_PORTAL_URL` is Stripe's customer portal login link, where a subscriber cancels; plans are offered only when it
 * is set. A webhook grants paid renewals; `syncPlans` also reads Stripe as a recovery path and needs Invoice read
 * access on STRIPE_READ_KEY. The portal must not allow switching plans: a renewal grants the
 * credits of the plan the key was bought with.
 */
export type PlanKind = "developer" | "voice" | "retired";
export interface CreditPlan { readonly usdCents: number; readonly credits: number; readonly url: string; readonly kind: PlanKind }
/** Voice Pro: $5 a month for the studio voices. Shown as characters of speech (`speechCharacters`), not as credits. */
export const VOICE_STUDIO_PLAN: CreditPlan = { usdCents: 500, credits: 4_000, url: "https://buy.stripe.com/bJe5kD7ui5Lp8tI8YZbII0f", kind: "voice" };
/** Voice and Transcribe Pro: $7 a month, the two voice plans on one key. */
export const VOICE_BUNDLE_PLAN: CreditPlan = { usdCents: 700, credits: 7_000, url: "https://buy.stripe.com/8x2bJ14i6ehVh0e7UVbII0g", kind: "voice" };
// The five payment links on sale were created on 21 Nov 2026 (four rows: Transcribe Pro shares the entry plan's).
// A $5 subscription (4,000 credits) and the $5 pack (5,000 credits, paid once) cannot be confused: the checkout's mode
// picks the table, and the credits must match the amount within it.
/**
 * The plan ladder (21 Nov 2026, the owner: "aye switch"; "we want to be just like a budget elevenlabs"): one monthly
 * credit balance shared by every tool. Studio speech costs SPEECH_CREDITS_PER_100 credits per 100 characters and a
 * recording hour of /transcribe/long its price in credits, so characters and hours are two ways of spending the same
 * balance ("or", never "and"). Payment links created 21 Nov 2026 with adt_credits metadata equal to `credits`; they
 * return to /credits/claim?for=voice. Worst case (all credits on studio speech at $0.030 per 1,000 characters) stays
 * under the price after card fees on every tier. Starter is the Transcribe Pro link and the entry plan's row.
 *
 * 28 Nov 2026 (the audit, the owner: "fix it"): LINEAR, and a Business rung. Measured defect: the ladder was inverted
 * on value — Creator gave 100,000 characters for $9 ($0.090 per 1,000) while three Starters gave 225,000 for the same
 * $9, and the best rate on the site sat on a different door depending on where a buyer landed. Now every step is the
 * ceiling the cost rule allows — 10 credits per dollar, so no rung is ever worse per dollar than Starter — and a $349
 * Business tier covers the teams that used to have no offer above $129. The payment links carry the new adt_credits
 * metadata (edited in place in Stripe on 28 Nov; a buyer always gets what the link they paid through promised, and a
 * renewal keeps the credits granted at claim time).
 */
export const CREATOR_PLAN: CreditPlan = { usdCents: 900, credits: 9_000, url: "https://buy.stripe.com/aFabJ1g0O4Hl8tIgrrbII0k", kind: "voice" };
export const PRO_PLAN: CreditPlan = { usdCents: 3_900, credits: 39_000, url: "https://buy.stripe.com/8x28wPcOCb5J25k5MNbII0l", kind: "voice" };
export const SCALE_PLAN: CreditPlan = { usdCents: 12_900, credits: 129_000, url: "https://buy.stripe.com/3cIcN5aGu5Lph0e4IJbII0m", kind: "voice" };
/** Business: the teams tier every top seller has above its top plan (ours stopped at $129). $349 = 8,725,000 characters. */
export const BUSINESS_PLAN: CreditPlan = { usdCents: 34_900, credits: 349_000, url: "https://buy.stripe.com/fZuaEXg0O0r59xM8YZbII0o", kind: "voice" };
export interface LadderStep { id: "starter" | "creator" | "pro" | "scale" | "business"; name: string; usdCents: number; credits: number; url: string }
/** The steps people choose between, cheapest first. Pages print characters with speechCharacters(credits) and hours with voiceProHours. */
export const PLAN_LADDER: readonly LadderStep[] = [
  { id: "starter", name: "Starter", usdCents: 300, credits: 3_000, url: "https://buy.stripe.com/5kQ8wP7uiflZcJYejjbII0h" },
  { id: "creator", name: "Creator", ...CREATOR_PLAN },
  { id: "pro", name: "Pro", ...PRO_PLAN },
  { id: "scale", name: "Scale", ...SCALE_PLAN },
  { id: "business", name: "Business", ...BUSINESS_PLAN },
];
export const CREDIT_PLANS: readonly CreditPlan[] = [
  VOICE_STUDIO_PLAN,
  VOICE_BUNDLE_PLAN,
  CREATOR_PLAN,
  PRO_PLAN,
  SCALE_PLAN,
  BUSINESS_PLAN,
  // The pre-28-Nov pairs (the ladder's 4,000/20,000/80,000 credits and the developer pages' own $3/$19 links).
  // They verify so a checkout through one of their links still grants what it paid for; nothing lists them.
  { usdCents: 900, credits: 4_000, url: "", kind: "retired" },
  { usdCents: 3_900, credits: 20_000, url: "", kind: "retired" },
  { usdCents: 12_900, credits: 80_000, url: "", kind: "retired" },
  { usdCents: 300, credits: 3_000, url: "", kind: "retired" },
  { usdCents: 1_900, credits: 19_000, url: "", kind: "retired" },
  // On sale until 21 Nov 2026 ($3 from 19 Nov, $9 and $19 from 11 Nov). Kept so a checkout through an old link still
  // verifies and is granted what it paid for.
  { usdCents: 300, credits: 15_000, url: "", kind: "retired" },
  { usdCents: 900, credits: 15_000, url: "", kind: "retired" },
  { usdCents: 1_900, credits: 40_000, url: "", kind: "retired" },
];
export const PLAN_PORTAL_URL: string = "https://billing.stripe.com/p/login/dRm28r15U4Hl9xMfnnbII00";
/**
 * Transcribe Pro: the entry plan's amount and credits under the transcription name, through its own payment link
 * (created 21 Nov 2026), which returns to the voice site's transcribe page; that page claims the key itself.
 * `verifyCheckout` grants it through the entry plan's row. Hours are computed from the live price of
 * /transcribe/long (lib/voice-pro.ts `voiceProHours`), never typed: 3,000 credits are about 60 hours at $0.05.
 */
// Transcribe Pro, 21 Nov 2026: $3 a month for 3,000 credits (about 60 hours), the owner's rule that a plan never grants
// more credits than its price covers. Payment link plink_1UeDhhDhGrPcm8Scf0yFpKLM (metadata adt_credits=3000, returns
// to the voice transcribe page). The earlier links still verify through the retired rows in CREDIT_PLANS.
export const VOICE_PRO_URL: string = "https://buy.stripe.com/5kQ8wP7uiflZcJYejjbII0h";
export const VOICE_PRO_CREDITS = 3_000;
/** Price of the Transcribe Pro plan in cents; the landing page and its JSON-LD derive their copy from this. */
export const VOICE_PRO_CENTS = 300;
/**
 * Credits a prepaid key pays per started 100 characters on POST /v1/audio/speech (lib/voice-billing.ts explains the
 * rate and re-exports it). It lives here because this file imports nothing, so the plans and the pages can both use it.
 */
export const SPEECH_CREDITS_PER_100 = 4;
/** Characters of studio speech that `credits` buy at the key rate: 4,000 credits are 100,000 characters. */
export const speechCharacters = (credits: number) => Math.floor(credits / SPEECH_CREDITS_PER_100) * 100;
/** The $1 pack sold for transcription (1,000 credits). */
export const VOICE_HOURS_PACK_URL: string = "https://buy.stripe.com/9B6aEX5ma5LpcJYgrrbII0a";
export const VOICE_HOURS_PACK_CREDITS = 1_000;
/** The free browser voice tools, whose Pro card takes the key (glyphcall-voice-tools, public/transcribe.js). */
// 21 Nov 2026: the transcribe page itself (its Pro card is #fast); the pages.dev root only redirected to the voice home page.
export const VOICE_TOOLS_URL = "https://voice.glyphcall.com/transcribe#fast";
/**
 * The plans the developer pages list (28 Nov 2026): the one ladder, entry plan first. Before that date the developer
 * pages carried their own $3/$19 ladder beside the ladder every consumer page sells, so /credits offered the same
 * $3 twice, an API page offered a $19 rung that no other page mentions, and the best rate on the site sat on a
 * different door depending on where a buyer landed (measured 28 Nov: /credits, /speech-to-text-api,
 * /text-to-speech-api, every /*-api page and the agent hints all sold $3/$19 while /pricing sold $3/$9/$39/$129).
 * There is one product, so there is one ladder: the developer rows are retired above and these pages sell the
 * ladder's own links. Gated on the cancel page like every plan on sale.
 */
export const WEB_PLANS: readonly LadderStep[] = PLAN_PORTAL_URL === "" ? [] : PLAN_LADDER.filter((p) => p.url !== "");
export const planLinks = (keyHash?: string) => WEB_PLANS.map((p) => ({ price: `$${p.usdCents / 100} a month`, creditsEachMonth: p.credits, buy: keyHash ? `${p.url}?client_reference_id=${topUpReference(keyHash)}` : p.url }));
/** How long a key's plan may go unread before a call reads Stripe again for a paid renewal. */
export const PLAN_SYNC_MS = 12 * 3_600_000;

interface PlanState { subscriptionId: string; credits: number; since: string; syncedAt: string }
/** A free key's monthly allowance of calls (14 Nov 2026): `used` counts this `month` (UTC, "2026-11") and starts again in the next. */
export interface FreeAllowance { emailHash: string; perMonth: number; month: string; used: number }
type Recipe = "weather-alerts" | "screen-urls";
type Usage = { calls: number; firstDay: string; lastDay: string };
interface Account { externalRecipeUsage?: Partial<Record<Recipe, Usage & { wallet: string }>>; externalBuyer?: string; recipeUsage?: Partial<Record<Recipe, Usage>>; balanceMicros: number; purchasedMicros: number; spentMicros: number; calls: number; createdAt: string; sessions: string[]; plans?: PlanState[]; free?: FreeAllowance; creditIdentity?: string; /** Hashes of the keys this account had before a rotation (newest last, at most MOVED_KEPT). */ movedFrom?: string[] }
/** key is null for a top-up: the buyer already holds it and it is never seen here. */
export interface CheckoutPurchase {
  usdCents: number;
  topUpKeyHash?: string;
  /** Opaque, signed account reference from the account's Stripe Payment Link redirect. */
  accountReference?: string;
  /** The tool path+query the buyer came from (paywall card button); the claim page offers to continue it. */
  toolReference?: string;
  /** The marketing page a purchase was sold from (page_ reference); attribution only, never a continue link. */
  pageReference?: string;
  plan?: { subscriptionId: string; invoiceId: string };
  renewsOn?: string;
}
interface SessionRecord {
  key: string | null;
  keyHash: string;
  credits: number;
  at: string;
  purchase?: CheckoutPurchase;
  recoveryLease?: { email: string; at: string };
  recoverySentAt?: string;
}
interface Txn { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void>; delete(key: string): Promise<boolean> }
export interface CreditStorage { transaction<T>(callback: (txn: Txn) => Promise<T>): Promise<T> }

const accountKey = (hash: string) => `credit:acct:${hash}`;
const sessionKey = (id: string) => `credit:session:${id}`;
const operationKey = (id: string) => `credit:call:${id}`;
const identityKey = (id: string) => `credit:identity:${id}`;
interface CreditCall { jobResult?: string; identity: string; micros: number; status: "pending" | "succeeded" | "refunded"; balanceMicros: number; createdAt: string; resolvedAt?: string; resolvedBy?: "handler" | "operator" }
export const validOperationId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
/**
 * Where a replaced key's account went: the hash of the key that holds it now. Read only by a top-up and a refund that
 * were on their way when the key was replaced; the old key itself pays for nothing.
 */
const movedKey = (oldHash: string) => `credit:moved:${oldHash}`;
const MOVED_KEPT = 20;
/** The hash that holds the account now: the given one while its account exists, else the one a rotation moved it to. */
async function currentHash(txn: Txn, keyHash: string): Promise<string | null> {
  if (await txn.get<Account>(accountKey(keyHash))) return keyHash;
  const moved = await txn.get<string>(movedKey(keyHash));
  return typeof moved === "string" && (await txn.get<Account>(accountKey(moved))) ? moved : null;
}
/** One record per subscription invoice whose credits were granted, so a renewal is never granted twice. */
const invoiceKey = (id: string) => `credit:invoice:${id}`;
const subscriptionKey = (id: string) => `credit:subscription:${id}`;
/** One record per confirmed e-mail address (its hash), so an address gets one free key however often it signs up. */
const freeKey = (emailHash: string) => `credit:free:${emailHash}`;
interface FreeRecord { key: string | null; keyHash: string; at: string }
const isInvoiceId = (id: unknown): id is string => typeof id === "string" && /^in_[A-Za-z0-9]{8,200}$/.test(id);
const isSubscriptionId = (id: unknown): id is string => typeof id === "string" && /^sub_[A-Za-z0-9]{8,200}$/.test(id);

/**
 * Credits a paid Checkout Session exactly once. A repeat claim of the same session returns the
 * key issued the first time, so a buyer who reloads the claim page sees the same key, never a second grant.
 * The raw key is kept with its session record for that reason; storage is private to this Worker.
 *
 * `requireExisting` is a top-up: the credits go to the account `keyHash` names only if it exists, checked in the same
 * transaction as the grant (a check before it could pass while the key was being replaced, and the grant then made a
 * new account under the old key). A key that was replaced meanwhile is followed to its current hash. When there is
 * no such account, or the session was already granted to another key, nothing is written and `missing` is true: the
 * caller issues a new key instead, so a payment is never lost.
 */
export async function issueCredits(storage: CreditStorage, grant: { sessionId: string; credits: number; key: string | null; keyHash: string; plan?: { subscriptionId: string; invoiceId: string }; purchase?: CheckoutPurchase; externalBuyer?: string; requireExisting?: boolean }): Promise<{ key: string | null; credits: number; balanceMicros: number; repeated: boolean; missing?: true }> {
  if (!Number.isSafeInteger(grant.credits) || grant.credits <= 0) throw new Error("invalid credit grant");
  if (grant.plan && !(isSubscriptionId(grant.plan.subscriptionId) && isInvoiceId(grant.plan.invoiceId))) throw new Error("invalid plan grant");
  return storage.transaction(async (txn) => {
    const existing = await txn.get<SessionRecord>(sessionKey(grant.sessionId));
    const target = grant.requireExisting ? await currentHash(txn, grant.keyHash) : grant.keyHash;
    const none = { key: null, credits: 0, balanceMicros: 0, repeated: false, missing: true as const };
    if (existing) {
      if (grant.requireExisting && existing.keyHash !== target) return none;
      const account = await txn.get<Account>(accountKey(existing.keyHash));
      return { key: existing.key, credits: existing.credits, balanceMicros: account?.balanceMicros ?? 0, repeated: true };
    }
    if (target === null) return none;
    const keyHash = target, key = grant.requireExisting ? null : grant.key;
    const at = new Date().toISOString();
    const micros = grant.credits * MICROS_PER_CREDIT;
    const account: Account = (await txn.get<Account>(accountKey(keyHash)))
      ?? { balanceMicros: 0, purchasedMicros: 0, spentMicros: 0, calls: 0, createdAt: at, sessions: [] };
    // Mixed or unidentified funding stays unattributed. Only a settled grant can establish a wallet.
    if (!account.sessions.length || account.externalBuyer !== grant.externalBuyer) {
      account.externalBuyer = account.sessions.length ? undefined : grant.externalBuyer;
    }
    account.balanceMicros += micros;
    account.purchasedMicros += micros;
    account.sessions.push(grant.sessionId);
    if (grant.plan) {
      // The checkout paid the subscription's first invoice: mark it granted, so the first renewal read does not add it again.
      // A key can hold more than one subscription (a second checkout into the same key): each grants its own credits.
      const subscriptionId = grant.plan.subscriptionId;
      account.plans = [...(account.plans ?? []).filter((p) => p.subscriptionId !== subscriptionId), { subscriptionId, credits: grant.credits, since: at, syncedAt: at }];
      await txn.put(invoiceKey(grant.plan.invoiceId), { keyHash, credits: grant.credits, at });
      await txn.put(subscriptionKey(subscriptionId), { keyHash, credits: grant.credits, at });
    }
    await txn.put(accountKey(keyHash), account);
    await txn.put(sessionKey(grant.sessionId), { key, keyHash, credits: grant.credits, at, ...(grant.purchase ? { purchase: grant.purchase } : {}) } satisfies SessionRecord);
    return { key, credits: grant.credits, balanceMicros: account.balanceMicros, repeated: false };
  });
}

/** A fulfilled Checkout Session can be recovered without making the Stripe read that provisioned it a prerequisite. */
export async function creditSession(storage: CreditStorage, sessionId: string) {
  return storage.transaction(async (txn) => {
    const record = await txn.get<SessionRecord>(sessionKey(sessionId));
    if (!record) return null;
    const account = await txn.get<Account>(accountKey(record.keyHash));
    return {
      key: record.key,
      keyHash: record.keyHash,
      credits: record.credits,
      balanceMicros: account?.balanceMicros ?? 0,
      purchase: record.purchase,
      recoverySentAt: record.recoverySentAt,
    };
  });
}

/** One sender at a time may deliver the Stripe-collected e-mail recovery link. */
export async function reserveRecoveryEmail(storage: CreditStorage, sessionId: string, email: string): Promise<boolean> {
  const now = Date.now();
  return storage.transaction(async (txn) => {
    const record = await txn.get<SessionRecord>(sessionKey(sessionId));
    if (!record || record.recoverySentAt) return false;
    if (record.recoveryLease && now - Date.parse(record.recoveryLease.at) < 5 * 60_000) return false;
    await txn.put(sessionKey(sessionId), { ...record, recoveryLease: { email, at: new Date(now).toISOString() } });
    return true;
  });
}

export async function finishRecoveryEmail(storage: CreditStorage, sessionId: string, sent: boolean): Promise<void> {
  await storage.transaction(async (txn) => {
    const record = await txn.get<SessionRecord>(sessionKey(sessionId));
    if (!record) return;
    const { recoveryLease: _lease, ...rest } = record;
    await txn.put(sessionKey(sessionId), sent ? { ...rest, recoverySentAt: new Date().toISOString() } : rest);
  });
}

/** Grants one paid renewal directly from a signed Stripe invoice.paid event, without waiting for a buyer call. */
export async function grantSubscriptionInvoice(storage: CreditStorage, subscriptionId: string, invoiceId: string) {
  if (!isSubscriptionId(subscriptionId) || !isInvoiceId(invoiceId)) return null;
  return storage.transaction(async (txn) => {
    const index = await txn.get<{ keyHash: string; credits: number }>(subscriptionKey(subscriptionId));
    if (!index || await txn.get(invoiceKey(invoiceId))) return null;
    const account = await txn.get<Account>(accountKey(index.keyHash));
    const plan = account?.plans?.find((p) => p.subscriptionId === subscriptionId);
    if (!account || !plan) return null;
    const at = new Date().toISOString();
    const micros = plan.credits * MICROS_PER_CREDIT;
    account.balanceMicros += micros;
    account.purchasedMicros += micros;
    account.sessions.push(invoiceId);
    plan.syncedAt = at;
    await txn.put(invoiceKey(invoiceId), { keyHash: index.keyHash, credits: plan.credits, at });
    await txn.put(sessionKey(invoiceId), { key: null, keyHash: index.keyHash, credits: plan.credits, at } satisfies SessionRecord);
    await txn.put(accountKey(index.keyHash), account);
    return { added: plan.credits, balanceMicros: account.balanceMicros };
  });
}

/**
 * Adds the plan's credits once for each paid invoice of the key's subscription that has not been granted yet, and
 * stamps the read. Returns null when the key has no plan or the subscription is not the key's own.
 */
export async function grantPlanInvoices(storage: CreditStorage, keyHash: string, subscriptionId: string, invoiceIds: string[]) {
  return storage.transaction(async (txn) => {
    const account = await txn.get<Account>(accountKey(keyHash));
    const plan = account?.plans?.find((p) => p.subscriptionId === subscriptionId);
    if (!account || !plan) return null;
    const at = new Date().toISOString();
    const micros = plan.credits * MICROS_PER_CREDIT;
    let added = 0;
    for (const id of [...new Set(invoiceIds)].filter(isInvoiceId).slice(0, 36)) {
      if (await txn.get(invoiceKey(id))) continue;
      account.balanceMicros += micros;
      account.purchasedMicros += micros;
      account.sessions.push(id);
      await txn.put(invoiceKey(id), { keyHash, credits: plan.credits, at });
      // A renewal is a purchase into an existing key: it shows as a top-up in the card-credit summary.
      await txn.put(sessionKey(id), { key: null, keyHash, credits: plan.credits, at } satisfies SessionRecord);
      added += plan.credits;
    }
    plan.syncedAt = at;
    await txn.put(accountKey(keyHash), account);
    return { added, balanceMicros: account.balanceMicros };
  });
}

/** The ids of a subscription's paid invoices, newest first, or null when Stripe could not be read (nothing is granted then). */
/** Longest wait for one Stripe read; a buyer waiting on the claim page and the spend path's plan sync both depend on it. */
export const STRIPE_TIMEOUT_MS = 8_000;

export async function paidPlanInvoices(stripeKey: string | undefined, subscriptionId: string, fetchImpl: typeof fetch = fetch): Promise<string[] | null> {
  if (!stripeKey || !isSubscriptionId(subscriptionId)) return null;
  let res: Response;
  try {
    res = await fetchImpl(`https://api.stripe.com/v1/invoices?subscription=${subscriptionId}&status=paid&limit=36`, { headers: { authorization: `Bearer ${stripeKey}` }, signal: AbortSignal.timeout(STRIPE_TIMEOUT_MS) });
  } catch {
    return null;
  }
  if (!res.ok) { console.warn(`credits: Stripe answered ${res.status} for a plan's invoices (STRIPE_READ_KEY needs read access to Invoices)`); return null; }
  const body = await res.json().catch(() => null) as { data?: { id?: unknown; status?: unknown; amount_paid?: unknown }[] } | null;
  if (!Array.isArray(body?.data)) return null;
  // A zero invoice (a trial, a full discount) pays for nothing.
  return body.data.filter((i) => isInvoiceId(i.id) && i.status === "paid" && typeof i.amount_paid === "number" && i.amount_paid > 0).map((i) => i.id as string);
}

/**
 * Card-credit sales and use, for the revenue scorecard: totals over every key plus purchases per
 * day. Aggregates only; no key, hash or session id leaves this function. Owner test purchases, if
 * any were made, are included and must be subtracted by hand.
 */
export async function creditSummary(storage: { list<T>(options: { prefix: string }): Promise<Map<string, T>> }) {
  const accounts = [...(await storage.list<Account>({ prefix: "credit:acct:" })).values()];
  const sessions = [...(await storage.list<SessionRecord>({ prefix: "credit:session:" })).values()];
  const perDay: Record<string, { purchases: number; credits: number }> = {};
  for (const s of sessions) {
    const day = (perDay[s.at.slice(0, 10)] ??= { purchases: 0, credits: 0 });
    day.purchases++;
    day.credits += s.credits;
  }
  const sum = (pick: (a: Account) => number) => accounts.reduce((n, a) => n + pick(a), 0);
  return {
    recipes: Object.fromEntries((["weather-alerts", "screen-urls"] as const).map(recipe => {
      let paidCalls = 0, externalCalls = 0;
      const buyers = new Map<string, { first: string; last: string }>();
      for (const account of accounts) {
        const usage = account.recipeUsage?.[recipe];
        if (!usage) continue;
        paidCalls += usage.calls;
        const external = account.externalRecipeUsage?.[recipe];
        if (!external) continue;
        externalCalls += external.calls;
        const days = buyers.get(external.wallet) ?? { first: external.firstDay, last: external.lastDay };
        if (external.firstDay < days.first) days.first = external.firstDay;
        if (external.lastDay > days.last) days.last = external.lastDay;
        buyers.set(external.wallet, days);
      }
      return [recipe, { paidCalls, externalCalls, externalFundingWallets: buyers.size,
        returningFundingWallets: [...buyers.values()].filter(d => d.first !== d.last).length }];
    })),
    purchases: sessions.length,
    // Repeat purchases into an existing key (top-up links): the clearest sign buyers keep paying.
    topUps: sessions.filter((s) => s.key === null).length,
    buyers: accounts.filter((a) => a.purchasedMicros > 0).length,
    purchasedUsd: sum((a) => a.purchasedMicros) / 1e6,
    spentUsd: sum((a) => a.spentMicros) / 1e6,
    balanceUsd: sum((a) => a.balanceMicros) / 1e6,
    creditCalls: sum((a) => a.calls),
    activeBuyers: accounts.filter((a) => a.calls > 0).length,
    perDay,
  };
}

/**
 * Replaces a key: the balance and history move to the new key and the old one stops working at once.
 * Purchase records stop showing the old key (a claim page reload then says the key was replaced), so a
 * leaked claim URL does not leak the new key either. Returns null for an unknown key.
 */
export async function rotateKey(storage: CreditStorage, oldHash: string, newKey: string, newHash: string) {
  return storage.transaction(async (txn) => {
    const account = await txn.get<Account>(accountKey(oldHash));
    if (!account || oldHash === newHash) return null;
    // A top-up or a refund that is on its way to the old key finds the account through these (currentHash above).
    // Every earlier hash points straight at the new one; beyond MOVED_KEPT the oldest pointer is removed.
    const before = [...(account.movedFrom ?? []), oldHash];
    for (const gone of before.splice(0, Math.max(0, before.length - MOVED_KEPT))) await txn.delete(movedKey(gone));
    for (const hash of before) await txn.put(movedKey(hash), newHash);
    account.movedFrom = before;
    await txn.put(accountKey(newHash), account);
    if (account.creditIdentity) await txn.put(identityKey(account.creditIdentity), newHash);
    await txn.delete(accountKey(oldHash));
    // A free key's e-mail record follows the account and stops showing the old key.
    if (account.free) await txn.put(freeKey(account.free.emailHash), { key: null, keyHash: newHash, at: new Date().toISOString() } satisfies FreeRecord);
    for (const id of account.sessions) {
      const record = await txn.get<SessionRecord>(sessionKey(id));
      if (record) await txn.put(sessionKey(id), { ...record, key: null, keyHash: newHash });
    }
    for (const plan of account.plans ?? []) {
      const index = await txn.get<{ keyHash: string; credits: number }>(subscriptionKey(plan.subscriptionId));
      if (index?.keyHash === oldHash) await txn.put(subscriptionKey(plan.subscriptionId), { ...index, keyHash: newHash });
    }
    return { key: newKey, balanceMicros: account.balanceMicros };
  });
}

/** `plans` is present for a key on the monthly plan: which subscriptions, and when their invoices were last read. */
export type PlanRead = { subscriptionId: string; syncedAt: string };
export type SpendResult = { ok: true; balanceMicros: number; plans?: PlanRead[]; free?: { left: number; perMonth: number } } | { ok: false; reason: "unknown_key" | "insufficient"; balanceMicros: number; plans?: PlanRead[]; freeKey?: boolean };
const planRead = (a: Account): { plans?: PlanRead[] } => a.plans?.length ? { plans: a.plans.map((p) => ({ subscriptionId: p.subscriptionId, syncedAt: p.syncedAt })) } : {};

/** Takes the price before the tool runs; refundCredits gives it back if the call fails. */
export async function spendCredits(storage: CreditStorage, keyHash: string, micros: number, freeMonth?: string, operationId?: string): Promise<SpendResult> {
  if (!Number.isSafeInteger(micros) || micros <= 0) throw new Error("invalid spend");
  if (operationId && !validOperationId(operationId)) throw new Error("invalid credit operation");
  return storage.transaction(async (txn) => {
    if (operationId && await txn.get<CreditCall>(operationKey(operationId))) throw new Error("credit operation already exists");
    const account = await txn.get<Account>(accountKey(keyHash));
    if (!account) return { ok: false, reason: "unknown_key", balanceMicros: 0 };
    // A free key's monthly calls come first, for a tool they cover (the caller passes the month only then): nothing is spent.
    if (account.free && freeMonth) {
      if (account.free.month !== freeMonth) { account.free.month = freeMonth; account.free.used = 0; }
      if (account.free.used < account.free.perMonth) {
        account.free.used++;
        account.calls++;
        await txn.put(accountKey(keyHash), account);
        return { ok: true, balanceMicros: account.balanceMicros, free: { left: account.free.perMonth - account.free.used, perMonth: account.free.perMonth }, ...planRead(account) };
      }
    }
    if (account.balanceMicros < micros) return { ok: false, reason: "insufficient", balanceMicros: account.balanceMicros, ...(account.free ? { freeKey: true } : {}), ...planRead(account) };
    account.balanceMicros -= micros;
    account.spentMicros += micros;
    account.calls++;
    if (operationId) {
      const identity = account.creditIdentity ?? operationId;
      account.creditIdentity = identity;
      await txn.put(identityKey(identity), keyHash);
      await txn.put(operationKey(operationId), { identity, micros, status: "pending", balanceMicros: account.balanceMicros, createdAt: new Date().toISOString() } satisfies CreditCall);
    }
    await txn.put(accountKey(keyHash), account);
    return { ok: true, balanceMicros: account.balanceMicros, ...planRead(account) };
  });
}

/** A pending operation is indeterminate until its handler outcome is known. */
export async function creditCallStatus(storage: CreditStorage, operationId: string): Promise<CreditCall | null> {
  if (!validOperationId(operationId)) throw new Error("invalid credit operation");
  return storage.transaction(async (txn) => (await txn.get<CreditCall>(operationKey(operationId))) ?? null);
}

/** Page through the private journal so interrupted requests can be found even if no ID reached the caller. */
export async function listPendingCreditCalls(storage: { list<T>(options: { prefix: string; startAfter?: string; limit: number }): Promise<Map<string, T>> }, cursor?: string) {
  if (cursor && !validOperationId(cursor)) throw new Error("invalid credit operation cursor");
  const prefix = "credit:call:";
  const rows = await storage.list<CreditCall>({ prefix, ...(cursor ? { startAfter: operationKey(cursor) } : {}), limit: 100 });
  const entries = [...rows.entries()];
  return {
    pending: entries.filter(([, call]) => call.status === "pending").map(([key, call]) => ({ operationId: key.slice(prefix.length), micros: call.micros, createdAt: call.createdAt })),
    next: entries.length === 100 ? entries[entries.length - 1]![0].slice(prefix.length) : null,
  };
}

/** Keeps settled operation IDs for the reporting window; unresolved calls remain until an operator reconciles them. */
export async function compactCreditCalls(storage: {
  list<T>(options: { prefix: string; start?: string; limit: number }): Promise<Map<string, T>>;
  delete(keys: string[]): Promise<unknown>;
}, before: string): Promise<void> {
  const prefix = "credit:call:";
  let start: string | undefined;
  for (;;) {
    const page = await storage.list<CreditCall>({ prefix, limit: 200, ...(start ? { start } : {}) });
    if (!page.size) return;
    const dead = [...page].filter(([, call]) => call.status !== "pending" && call.resolvedAt !== undefined && call.resolvedAt < before).map(([key]) => key);
    if (dead.length) await storage.delete(dead);
    if (page.size < 200) return;
    start = ([...page.keys()].pop() as string) + "\u0000";
  }
}

/** Record a known outcome and refund a failed debit at most once, even after key rotation. */
export async function finishCreditCall(storage: CreditStorage, operationId: string, outcome: "succeeded" | "failed", source: "handler" | "operator" = "handler", recipe?: Recipe, result?: string): Promise<CreditCall> {
  if (!validOperationId(operationId) || (outcome !== "succeeded" && outcome !== "failed") || (source !== "handler" && source !== "operator")) throw new Error("invalid credit operation");
  return storage.transaction(async (txn) => {
    const call = await txn.get<CreditCall>(operationKey(operationId));
    if (!call) throw new Error("credit operation not found");
    const desired = outcome === "failed" ? "refunded" : "succeeded";
    if (call.status !== "pending") {
      if (call.status !== desired) throw new Error("credit operation outcome conflict");
      return call;
    }
    const hash = await txn.get<string>(identityKey(call.identity));
    const account = hash && await txn.get<Account>(accountKey(hash));
    if (!account || !hash || account.creditIdentity !== call.identity) throw new Error("credit account not found");
    if (outcome === "failed") {
      account.balanceMicros += call.micros;
      account.spentMicros -= call.micros;
      account.calls--;
      await txn.put(accountKey(hash), account);
    }
    if (outcome === "succeeded" && recipe) {
      if (result !== undefined) call.jobResult = result;
      const day = call.createdAt.slice(0, 10);
      const usage = (account.recipeUsage ??= {})[recipe] ?? { firstDay: day, lastDay: day, calls: 0 };
      usage.calls++;
      if (day < usage.firstDay) usage.firstDay = day;
      if (day > usage.lastDay) usage.lastDay = day;
      account.recipeUsage[recipe] = usage;
      if (account.externalBuyer) {
        const ext = (account.externalRecipeUsage ??= {})[recipe] ?? { firstDay: day, lastDay: day, calls: 0, wallet: account.externalBuyer };
        ext.calls++;
        if (day < ext.firstDay) ext.firstDay = day;
        if (day > ext.lastDay) ext.lastDay = day;
        account.externalRecipeUsage[recipe] = ext;
      }
      await txn.put(accountKey(hash), account);
    }
    call.status = desired;
    call.balanceMicros = account.balanceMicros;
    call.resolvedAt = new Date().toISOString();
    call.resolvedBy = source;
    await txn.put(operationKey(operationId), call);
    return call;
  });
}

/**
 * Gives a failed call's price back. A key that was replaced while the call ran is followed to its current hash, so
 * the credits return to the account they were taken from instead of being lost.
 */
export async function refundCredits(storage: CreditStorage, givenHash: string, micros: number, freeCall = false): Promise<number> {
  return storage.transaction(async (txn) => {
    const keyHash = await currentHash(txn, givenHash);
    const account = keyHash === null ? undefined : await txn.get<Account>(accountKey(keyHash));
    if (!account || keyHash === null) return 0;
    if (freeCall) {
      // A failed call that used one of the month's free calls gives it back; no credits moved.
      if (account.free && account.free.used > 0) account.free.used--;
      account.calls--;
      await txn.put(accountKey(keyHash), account);
      return account.balanceMicros;
    }
    account.balanceMicros += micros;
    account.spentMicros -= micros;
    account.calls--;
    await txn.put(accountKey(keyHash), account);
    return account.balanceMicros;
  });
}

/**
 * Gives part of a successful call's price back without undoing the call: the short-audio price of the transcription
 * front (lib/voice-billing.ts) when the length is known only after the model ran. Returns the balance, or null for an
 * unknown key. Never gives back more than the key has spent.
 */
export async function rebateCredits(storage: CreditStorage, keyHash: string, micros: number): Promise<number | null> {
  if (!Number.isSafeInteger(micros) || micros <= 0) throw new Error("invalid rebate");
  return storage.transaction(async (txn) => {
    const account = await txn.get<Account>(accountKey(keyHash));
    if (!account || account.spentMicros < micros) return null;
    account.balanceMicros += micros;
    account.spentMicros -= micros;
    await txn.put(accountKey(keyHash), account);
    return account.balanceMicros;
  });
}

export async function creditBalance(storage: CreditStorage, keyHash: string) {
  return storage.transaction(async (txn) => {
    const a = await txn.get<Account>(accountKey(keyHash));
    return a ? { balanceMicros: a.balanceMicros, purchasedMicros: a.purchasedMicros, spentMicros: a.spentMicros, calls: a.calls, createdAt: a.createdAt, ...(a.plans?.length ? { plans: a.plans.map((p) => ({ ...p })) } : {}), ...(a.free ? { free: { perMonth: a.free.perMonth, month: a.free.month, used: a.free.used } } : {}) } : null;
  });
}

/** Checks a Checkout Session with Stripe and returns the credits it paid for. Throws CheckoutError otherwise. */
export class CheckoutError extends Error {
  constructor(public status: 400 | 402 | 404 | 502 | 503, message: string) { super(message); }
}

export interface StripeCheckoutSession {
  status?: string;
  payment_status?: string;
  currency?: string;
  amount_total?: number;
  amount_subtotal?: number;
  mode?: string;
  metadata?: Record<string, string>;
  client_reference_id?: string | null;
  currency_conversion?: { amount_total?: number; amount_subtotal?: number; source_currency?: string } | null;
  subscription?: unknown;
  invoice?: unknown;
  customer_details?: { email?: unknown } | null;
  payment_intent?: { latest_charge?: { refunded?: boolean; amount_refunded?: number; disputed?: boolean } | string | null } | string | null;
}

/** The one paid-checkout interpretation shared by Stripe reads and signed webhook events. */
export function checkoutPurchase(s: StripeCheckoutSession, renewsOn?: string): CheckoutPurchase & { credits: number; email?: string } {
  if ((s.mode !== "payment" && s.mode !== "subscription") || s.status !== "complete" || s.payment_status !== "paid") throw new CheckoutError(402, "this checkout is not paid yet");
  const charge = s.payment_intent && typeof s.payment_intent === "object" && s.payment_intent.latest_charge && typeof s.payment_intent.latest_charge === "object" ? s.payment_intent.latest_charge : undefined;
  if (charge && (charge.refunded || (charge.amount_refunded ?? 0) > 0 || charge.disputed)) throw new CheckoutError(402, "this payment was refunded or disputed, so it does not grant credits");
  const cc = s.currency_conversion;
  const usdTotal = cc?.source_currency === "usd" && typeof cc.amount_total === "number" ? cc.amount_total : s.currency === "usd" ? s.amount_total : undefined;
  const usdSubtotal = cc?.source_currency === "usd" && typeof cc.amount_subtotal === "number" ? cc.amount_subtotal : s.currency === "usd" ? s.amount_subtotal : undefined;
  const priced = <T extends { usdCents: number; credits: number }>(list: readonly T[]) =>
    list.find((p) => p.usdCents === usdTotal && String(p.credits) === s.metadata?.adt_credits)
    ?? (typeof usdTotal === "number" && typeof usdSubtotal === "number" && usdTotal < usdSubtotal ? list.find((p) => p.usdCents === usdSubtotal && String(p.credits) === s.metadata?.adt_credits) : undefined);
  /** The tool request a buyer came from, carried in client_reference_id by the paywall's card button. */
  const toolReference = toolPathFromReference(s.client_reference_id);
  const pageReference = pagePathFromReference(s.client_reference_id);
  const topUpKeyHash = keyHashFromReference(s.client_reference_id);
  const accountReference = typeof s.client_reference_id === "string" && /^gcacct_[A-Za-z0-9_-]{30,40}_[A-Za-z0-9_-]{40,50}$/.test(s.client_reference_id) ? s.client_reference_id : undefined;
  const email = typeof s.customer_details?.email === "string" ? s.customer_details.email : undefined;
  if (s.mode === "subscription") {
    const plan = priced(CREDIT_PLANS);
    if (usdTotal === undefined || !plan || !isSubscriptionId(s.subscription) || !isInvoiceId(s.invoice)) throw new CheckoutError(400, "this checkout is not a credits plan");
    return {
      usdCents: plan.usdCents, credits: plan.credits,
      topUpKeyHash,
      ...(accountReference ? { accountReference } : {}),
      ...(pageReference ? { pageReference } : {}),
      plan: { subscriptionId: s.subscription, invoiceId: s.invoice },
      ...(renewsOn ? { renewsOn } : {}),
      ...(email ? { email } : {}),
    };
  }
  const pack = priced(CREDIT_PACKS);
  if (usdTotal === undefined || !pack) throw new CheckoutError(400, "this checkout is not a credits purchase");
  return {
    usdCents: pack.usdCents,
    credits: pack.credits,
    topUpKeyHash,
    ...(accountReference ? { accountReference } : {}),
    ...(toolReference ? { toolReference } : {}),
    ...(pageReference ? { pageReference } : {}),
    plan: undefined,
    ...(email ? { email } : {}),
  };
}

/**
 * The end of a subscription's current period as an ISO date (YYYY-MM-DD), or undefined. Newer Stripe API versions keep
 * current_period_end on the subscription's items, older ones on the subscription itself; both are read. Never throws.
 */
async function subscriptionPeriodEnd(read: (url: string) => Promise<Response>, subscriptionId: string): Promise<string | undefined> {
  try {
    const res = await read(`https://api.stripe.com/v1/subscriptions/${subscriptionId}`);
    if (!res.ok) { await res.body?.cancel().catch(() => {}); return undefined; }
    const sub = await res.json() as { current_period_end?: unknown; items?: { data?: { current_period_end?: unknown }[] } };
    const end = typeof sub.current_period_end === "number" ? sub.current_period_end : sub.items?.data?.[0]?.current_period_end;
    if (typeof end !== "number" || !Number.isFinite(end) || end <= 0) return undefined;
    return new Date(end * 1000).toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
}

export async function verifyCheckout(stripeKey: string | undefined, sessionId: string, fetchImpl: typeof fetch = fetch) {
  if (!stripeKey) throw new CheckoutError(503, "card payments are being set up; your payment is safe and this link will work once they are. Keep this page's address.");
  if (!/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(sessionId)) throw new CheckoutError(400, "session_id is not a Stripe Checkout Session id");
  // 21 Nov 2026 hardening: a timeout on every Stripe read (a hanging call held the claim page open without limit), and the
  // payment's charge is read with the session so a refunded or disputed payment no longer grants credits. The read key
  // may lack access to charges: if Stripe refuses the expansion, the session is read as before (no refund check).
  const url = `https://api.stripe.com/v1/checkout/sessions/${sessionId}`;
  const read = (u: string) => fetchImpl(u, { headers: { authorization: `Bearer ${stripeKey}` }, signal: AbortSignal.timeout(STRIPE_TIMEOUT_MS) });
  let res: Response;
  try {
    res = await read(`${url}?expand[]=payment_intent.latest_charge`);
    if (res.status === 400 || res.status === 403) { await res.body?.cancel().catch(() => {}); res = await read(url); }
  } catch {
    throw new CheckoutError(502, "could not reach Stripe; reload this page in a minute");
  }
  if (res.status === 404) throw new CheckoutError(404, "no such checkout session");
  if (!res.ok) throw new CheckoutError(502, `Stripe answered ${res.status}; reload this page in a minute`);
  const s = await res.json() as StripeCheckoutSession;
  const purchase = checkoutPurchase(s);
  if (purchase.plan) {
    const renewsOn = await subscriptionPeriodEnd(read, purchase.plan.subscriptionId);
    return renewsOn ? { ...purchase, renewsOn } : purchase;
  }
  return purchase;
}

// What a prepaid key pays where that is less than the tool's public price (the owner, 10 Nov 2026: "I meant only that low
// price for our regular buyer to entice it into buying"). The one large direct demand we have is a web caller reading
// hundreds of PDFs a day on free calls; a caller cannot be identified, but the way a caller pays can: a prepaid key is
// what a web user buys, and wallets and routers paying per call keep the public price. Entry paths are listed with their tool.
// These are the tools named one by one. lib/key-prices.ts adds the one-credit price of the tools that only compute and is
// where every caller reads a key price (`keyPrice`, `keyPriceFor`, `keyPriceLine`): it needs the catalog, which this
// file must not import (the catalog reaches this file through lib/env.ts and metrics.ts).
// 18 Nov 2026, owner approved: the same offer on the endpoints that actually earn, so a web buyer has a reason to
// prepay for the jobs it uses rather than only for PDF reading. Routers and wallets keep paying the public price.
// A key call settles nothing (no per-call CDP fee), so a lower price still leaves margin. Weather stays at its public
// price: it reads outside data, which the one-credit ($0.001) floor rule forbids, and $0.001 is the only step below
// its $0.002 public price.
export const KEY_PRICES: Readonly<Record<string, string>> = {
  "/pdf/text": "$0.002",
  "/pdf/extract": "$0.002",
  "/pack/url-safety": "$0.008",
  "/hyperliquid/indicators": "$0.008",
  "/news": "$0.008",
  "/pack/news-sentiment": "$0.008",
  "/pack/web-research": "$0.008",
};

/** Calls a free key may make each calendar month (UTC). The owner, 14 Nov 2026: "Yes, 100 a month". */
export const FREE_KEY_CALLS = 100;
export const utcMonth = (now = new Date()) => now.toISOString().slice(0, 7);

/**
 * The free key of one confirmed e-mail address, made on first use. A repeat for the same address returns the same key
 * (or `key: null` once it was rotated), never a second one. It is an ordinary key in the same ledger with a monthly
 * allowance of calls and no credits: credits bought later go to it like to any key. Not a purchase: no session record,
 * so the card-sales summary does not count it.
 */
export async function issueFreeKey(storage: CreditStorage, grant: { emailHash: string; key: string; keyHash: string; perMonth: number; month: string }) {
  if (!/^[0-9a-f]{64}$/.test(grant.emailHash) || !Number.isSafeInteger(grant.perMonth) || grant.perMonth <= 0) throw new Error("invalid free key grant");
  return storage.transaction(async (txn) => {
    const existing = await txn.get<FreeRecord>(freeKey(grant.emailHash));
    if (existing) {
      const account = await txn.get<Account>(accountKey(existing.keyHash));
      return { key: existing.key, repeated: true, perMonth: account?.free?.perMonth ?? grant.perMonth };
    }
    const at = new Date().toISOString();
    const account: Account = { balanceMicros: 0, purchasedMicros: 0, spentMicros: 0, calls: 0, createdAt: at, sessions: [], free: { emailHash: grant.emailHash, perMonth: grant.perMonth, month: grant.month, used: 0 } };
    await txn.put(accountKey(grant.keyHash), account);
    await txn.put(freeKey(grant.emailHash), { key: grant.key, keyHash: grant.keyHash, at } satisfies FreeRecord);
    return { key: grant.key, repeated: false, perMonth: grant.perMonth };
  });
}
