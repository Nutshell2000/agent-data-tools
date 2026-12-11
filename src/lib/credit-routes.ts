// Card credits over HTTP: the /credits pages, the API-key charge used by the paywall, and the MCP charge.
import { PACK_PAGES } from "./pack-pages";
import { markUnpaidCall } from "./unpaid-call";
import { ENDPOINTS, SUPPORT_EMAIL } from "../endpoints";
import { Hono, type Context, type Next } from "hono";
import { trialsEnabled, type Env } from "./env";
import { switchedOff } from "./switches";
import { FREE_CALLS_PER_CALLER, FREE_CALLS_PER_DAY, FREE_HTTP_CALLS_PER_CALLER, FREE_KEY_CALLS_PER_MONTH as FREE_KEY_CALLS, FREE_NOT_FOR, FREE_REST_PAID, FREE_TOOLS_KIND, callerHash, utcDay } from "./free-calls";



import {
CREDIT_PACKS, PLAN_PORTAL_URL, PLAN_SYNC_MS, WEB_PACKS, WEB_PLANS, VOICE_HOURS_PACK_CREDITS, CheckoutError, apiKeyFrom, callsAt, checkoutPurchase, creditsFromMicros, hashCreditKey, newCreditKey, paidPlanInvoices, planLinks, priceMicros, topUpLinks, usdcPackList, usdcPrepayLine, utcMonth, validOperationId, verifyCheckout,
  type PlanRead, type SpendResult, PLAN_LADDER, speechCharacters, paymentLinkForTool, pageReferenceForPage,
  type CheckoutPurchase, type StripeCheckoutSession,
} from "./credits";
import { applyUnsavedCredits, buyCreditsWithUsdc } from "./usdc-credits";
import { usdcCheckoutPage } from "./usdc-checkout";
import { prefersHtmlApi } from "./negotiate";
import { freeKeysOn, normalEmail } from "./free-keys";
import { buyCreditsWithMpp, mppEnabled } from "./mpp-credits";
import { markStage } from "./funnel";
import { accountIdFromReference, accountStore, sealAccountKey } from "./account-routes";
import { voiceKeyJson, voicePrices, voiceProHours, welcomeData, welcomePlan, welcomeProPage } from "./voice-pro";
import { STUDIO_KEY_PATTERN } from "./studio-voices";
import { voiceKeyBalance, voiceKeyKind, voiceTestKeysOn } from "./voice-keys";
import { REVIEW_CALLS_PER_DAY, REVIEW_CALLS_TOTAL_PER_DAY, REVIEW_MAX_PRICE, REVIEW_NOTE, isReviewKey, reviewAllows, reviewCaller } from "./review-keys";
import { readCapped } from "./read-capped";
/** The GlyphTools storefront (same value as lexglyph-page GLYPHTOOLS_ORIGIN; kept here so this route does not load the Lex module). */
const GLYPHTOOLS_ORIGIN = "https://www.glyphtools.com";

type C = Context<{ Bindings: Env }>;
const ledger = (env: Env) => env.METRICS?.get(env.METRICS.idFromName("credits"));
type Ledger = NonNullable<ReturnType<typeof ledger>>;
/**
 * Per-isolate free-call counts, used only while the Durable Object counter cannot be written (30 Nov 2026).
 * One isolate's guests share it, so the per-caller limit still holds for a caller who returns; a caller who
 * hops isolates can exceed it, which is accepted: the alternative was refusing every free trial for hours.
 */
const memoryFreeCalls = new Map<string, number>();
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** A key that is out of credits reads its plan again at most this often, so a failing key cannot make us call Stripe per request. */
const PLAN_RETRY_MS = 60_000;
/** What the pages and answers say about the monthly plan. */
/** The plan beside a pack on the claim page (28 Nov 2026, the first-sale pass): a person who just paid $1 and comes
 *  back is the warmest plan lead there is, and until now this page offered them only more packs. The same ladder
 *  /pricing sells, said in one line from the constants; gated on the cancel page like every plan on sale. */
const packPlanOffer = (): string => {
  const step = WEB_PLANS[0];
  if (!step) return "";
  return `<p><strong>Using it every month?</strong> ${esc(step.name)} is $${step.usdCents / 100} a month: ${step.credits.toLocaleString("en-US")} credits added to this key every month, and what you don't use carries over. <a href="/pricing">See the plans</a> · cancel any time.</p>`;
};
export const PLAN_TERMS = "A plan is a fixed monthly card charge that adds its stated prepaid credits to one API key after each successful payment. Each tool request spends the applicable published API-key credit price. There is no metered overage or automatic usage top-up: paid calls stop when the key's prepaid balance is empty. You can deliberately buy a separate one-time pack or pay individual calls through x402/MPP. Unused credits carry over, so the available balance can include credits from earlier months. Cancel the recurring charge any time.";

/**
 * As a recovery path for the webhook, a key's paid renewals are read from Stripe here and their credits added once each
 * (lib/credits.ts `grantPlanInvoices`). `onlyStale` reads a plan only when its last read is older than PLAN_SYNC_MS.
 * Never throws; a read that fails grants nothing, and a stale read that fails is stamped so the next calls do not repeat it.
 * Returns the balance after the last grant, or undefined when nothing was read.
 */
async function syncPlans(env: Env, store: Ledger, keyHash: string, plans: PlanRead[], onlyStale: boolean): Promise<number | undefined> {
  let balance: number | undefined;
  for (const plan of plans) {
    const age = Date.now() - Date.parse(plan.syncedAt);
    if (age < (onlyStale ? PLAN_SYNC_MS : PLAN_RETRY_MS)) continue;
    try {
      const invoices = await paidPlanInvoices(env.STRIPE_READ_KEY, plan.subscriptionId);
      const granted = await store.grantPlanInvoices(keyHash, plan.subscriptionId, invoices ?? []);
      if (granted) balance = granted.balanceMicros;
      if (granted?.added) console.log(`credits: plan renewal, ${granted.added} credits added to key ${keyHash.slice(0, 12)}`);
    } catch (e) {
      console.error("credits: plan read failed", e);
    }
  }
  return balance;
}

/** Takes the price from a key. A key on the plan that is short gets its paid renewals applied first, then one more try. */
async function spendWithPlans(env: Env, store: Ledger, keyHash: string, micros: number, freeMonth: string | undefined, operationId: string): Promise<SpendResult> {
  let spent: SpendResult = await store.spendCredits(keyHash, micros, freeMonth, operationId);
  if (!spent.plans) return spent;
  if (spent.ok) {
    const balance = await syncPlans(env, store, keyHash, spent.plans, true);
    return balance === undefined ? spent : { ...spent, balanceMicros: balance };
  }
  if (spent.reason === "insufficient" && await syncPlans(env, store, keyHash, spent.plans, false) !== undefined) spent = await store.spendCredits(keyHash, micros, freeMonth, operationId);
  return spent;
}

/**
 * cardReady is false while STRIPE_READ_KEY is unset: /credits/claim cannot issue keys then, so no pack
 * is offered at all rather than taking a card payment we cannot fulfil yet.
 */
export function creditsInfo(origin: string, agentPurchase = false, cardReady = true): Record<string, unknown> & { use: string; what: string; afterPayment: string; charging: string; refunds: string; agentPurchase?: string; packs: { price: string; credits: number; buy: string }[] } {
  return {
    ...(agentPurchase ? { agentPurchase: `Agents with an MPP client and a Link agent wallet can buy a pack themselves, with no checkout page: GET ${origin}/credits/buy/1, /credits/buy/5, /credits/buy/20 or /credits/buy/100 answers 402 with a Stripe card challenge; pay it and the response carries the API key. To top up a key you already have, send it as X-API-Key on the same request.` } : {}),
    what: cardReady
      ? "Prepaid credits, paid by card through Stripe, for agents and people without a USDC wallet. 1 credit = $0.001. A key pays the listed price of a tool or less: PDF reading costs 2 credits, and the tools that only compute (hashes, converters, calculators, validators, generators) cost 1 credit a call."
      : "Card payments are being set up and are not available yet, so no pack can be bought here today. Pay per call with x402 (USDC) in the meantime.",
    cardReady,
    usdc: { what: usdcPrepayLine(origin), packs: usdcPackList(origin), topUp: "Send a key you already hold as X-API-Key on the same request to add the credits to it." },
    // Pack links stay plain here: the measurement middleware tags them with the visitor's campaign reference
    // (utm_…) when there is one, and with a page_ reference (/credits) when there is not.
    packs: cardReady ? WEB_PACKS.map((p) => ({ price: `$${p.usdCents / 100}`, credits: p.credits, buy: p.url })) : [],
    // The monthly plan is offered only once its Stripe links and the cancel page exist (lib/credits.ts WEB_PLANS: the developer plans).
    ...(cardReady && WEB_PLANS.length ? { monthlyPlans: { what: PLAN_TERMS, plans: planLinks(), manageOrCancel: PLAN_PORTAL_URL } } : {}),
    afterPayment: `Stripe returns you to ${origin}/credits/claim, which shows your API key once the payment is confirmed; the $1 pack also switches Pro on for the browser tools. Reopening that page shows the same key.`,
    use: "Send the key with any tool call as `Authorization: Bearer adt_…` or `X-API-Key: adt_…` (HTTP GET or the MCP server at /mcp), or as `?api_key=adt_…` in the tool URL where a client can only fetch a URL. In AI chat apps that take a connector URL, connect to /mcp/account with the key (or use /mcp/k/<key> where an app takes only a URL). No x402 payment is needed then. A key that travels in URLs can end up in logs: rotate it at POST /credits/rotate if it was shared.",
    charging: "The tool's price is taken before it runs and given back if the call fails (any 4xx or 5xx, or an MCP error). Responses carry X-Credits-Charged and X-Credits-Remaining.",
    balance: `${origin}/credits/balance with the same header.`,
    rotate: `Key leaked or shared by mistake? POST ${origin}/credits/rotate with the key: the balance moves to a new key and the old one stops working.`,
    refunds: `Credits do not expire. Purchases are final: the key and credits are delivered at once. A call that fails costs nothing, and a purchase that was not delivered is put right: ${origin}/refunds`,
  };
}

/** What people buy elsewhere, with each tool's price in credits (tests/credit-jobs pins these to the catalog). */
export const CARD_JOBS = [
  { path: "/pdf/text", job: "Read a PDF as text", unit: "PDFs", credits: 2 },
  { path: "/extract", job: "Read a web page as clean text or Markdown", unit: "web pages", credits: 2 },
  { path: "/screenshot", job: "Screenshot a web page", unit: "screenshots", credits: 10 },
  { path: "/transcribe", job: "Transcribe an audio clip", unit: "audio clips", credits: 10 },
  { path: "/pack/website-audit", job: "Audit a website: uptime, SEO, security headers", unit: "website audits", credits: 10 },
  // One credit with a key (lib/key-prices.ts): the tools that only compute. /hash stands for all of them here.
  { path: "/hash", job: "Hash, convert, validate or calculate: about 100 tools that only compute", unit: "small jobs", credits: 1 },
];
const AGENT_JOBS = [
  { path: "/check/counterparty", job: "Vet an address before paying it" },
  { path: "/price/token", job: "Price any token from its Uniswap pool" },
  { path: "/sanctions/check", job: "OFAC sanctions screening" },
];

function page(title: string, body: string, indexable = false, description = `${title}: one API key for all tools, no account, failed calls free.`, seo?: { origin: string; path: string }, store = false) {
  // 20 Nov 2026: /credits is the conversion page (indexable) but had no canonical or og tags, unlike every product
  // page. Only pass `seo` for indexable pages; claim pages keep their noindex and get nothing here.
  const seoTags = seo
    ? `<link rel="canonical" href="${esc(seo.origin + seo.path)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(seo.origin + seo.path)}"><meta property="og:image" content="${esc(seo.origin)}/og-glyphcall.png"><meta name="twitter:card" content="summary_large_image">`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}">${indexable ? "" : `<meta name="robots" content="noindex">`}${seoTags}<style>.crumbs{margin:0 0 .6rem;font-size:.95rem}.crumbs a{margin-right:.2rem}.paycard{font-size:1.05rem;margin:.2rem 0 1rem}.tiers{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin:.4rem 0}.tiers .buy{display:block;min-height:48px}.beginner{border:1px solid #c9d8cf;border-radius:10px;padding:.7rem .9rem;margin:.4rem 0 1rem;background:rgba(31,122,77,.07)}body{font:16px/1.5 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 16px;color:#1b1b1b;background:#fff}a{color:#0645ad}header a{min-height:44px;display:inline-flex}main a:not(.buy){min-height:44px;display:inline-flex}code,pre{background:#f2f2f2;padding:.1rem .3rem;border-radius:4px;overflow-wrap:anywhere}pre{padding:.75rem;white-space:pre-wrap}a.buy{display:inline-block;margin:.25rem .5rem .25rem 0;padding:.5rem .9rem;border:1px solid #1b1b1b;border-radius:6px;text-decoration:none;color:inherit}@media (prefers-color-scheme:dark){body{background:#151515;color:#eee}a{color:#8ecbff}code,pre{background:#262626}a.buy{border-color:#eee}}</style></head><body><header style="display:flex;justify-content:space-between;align-items:center;max-width:44rem;margin:0 auto;padding:12px 16px">${store ? `<a href="/tools" style="color:inherit;font-weight:700">GlyphTools</a><span><a href="/tools">All tools</a> · <a href="/docs">Docs</a></span>` : `<a href="/" style="color:inherit;font-weight:700">Glyphcall</a><a href="/account">Sign in / Register</a>`}</header><main>${body}</main></body></html>`;
}

export const credits = new Hono<{ Bindings: Env }>();

const checkoutRecord = (pack: CheckoutPurchase & { credits: number }): CheckoutPurchase => ({
  usdCents: pack.usdCents,
  ...(pack.topUpKeyHash ? { topUpKeyHash: pack.topUpKeyHash } : {}),
  ...(pack.accountReference ? { accountReference: pack.accountReference } : {}),
  ...(pack.toolReference ? { toolReference: pack.toolReference } : {}),
  ...(pack.pageReference ? { pageReference: pack.pageReference } : {}),
  ...(pack.plan ? { plan: pack.plan } : {}),
  ...(pack.renewsOn ? { renewsOn: pack.renewsOn } : {}),
});

async function fulfillStripeCheckout(store: Ledger, sessionId: string, pack: CheckoutPurchase & { credits: number }) {
  const purchase = checkoutRecord(pack);
  const plan = pack.plan ? { plan: pack.plan } : {};
  if (pack.topUpKeyHash) {
    const toppedUp = await store.issueCredits({
      sessionId, credits: pack.credits, key: null, keyHash: pack.topUpKeyHash,
      requireExisting: true, purchase, ...plan,
    });
    if (!toppedUp.missing) return { ...toppedUp, toppedUp: true };
  }
  const key = newCreditKey();
  const issued = await store.issueCredits({
    sessionId, credits: pack.credits, key, keyHash: await hashCreditKey(key), purchase, ...plan,
  });
  return { ...issued, toppedUp: false };
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const constantTimeEqual = (left: string, right: string) => {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
};

async function reconciliationAuthorized(c: C): Promise<boolean> {
  const token = c.env.CREDIT_RECONCILIATION_TOKEN;
  const authorization = c.req.header("authorization");
  if (!token || token.length < 32 || !authorization?.startsWith("Bearer ")) return false;
  const digest = async (value: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return constantTimeEqual(await digest(token), await digest(authorization.slice(7)));
}

credits.get("/credits/reconcile", async (c) => {
  c.header("Cache-Control", "no-store");
  if (!await reconciliationAuthorized(c)) return c.json({ error: "unauthorized" }, 401);
  const cursor = c.req.query("cursor");
  if (cursor && !validOperationId(cursor)) return c.json({ error: "invalid cursor" }, 400);
  const store = ledger(c.env);
  if (!store) return c.json({ error: "credit ledger unavailable" }, 503);
  try { return c.json(await store.listPendingCreditCalls(cursor)); }
  catch (error) {
    console.error("credits: reconciliation list unavailable", error);
    return c.json({ error: "reconciliation unavailable; retry" }, 503);
  }
});

credits.on(["GET", "POST"], "/credits/reconcile/:operationId", async (c) => {
  c.header("Cache-Control", "no-store");
  if (!await reconciliationAuthorized(c)) return c.json({ error: "unauthorized" }, 401);
  const operationId = c.req.param("operationId");
  if (!validOperationId(operationId)) return c.json({ error: "invalid operation ID" }, 400);
  const store = ledger(c.env);
  if (!store) return c.json({ error: "credit ledger unavailable" }, 503);
  try {
    let call = await store.creditCallStatus(operationId);
    if (!call) return c.json({ error: "operation not found" }, 404);
    if (c.req.method === "POST") {
      const body = await readCapped(c.req.raw.body, 1024);
      if (body.over) return c.json({ error: "request too large" }, 413);
      let input: unknown;
      try { input = JSON.parse(new TextDecoder().decode(body.bytes)); }
      catch { return c.json({ error: "invalid JSON" }, 400); }
      if (!input || typeof input !== "object" || !("outcome" in input) || !("confirmed" in input) ||
          (input.outcome !== "failed" && input.outcome !== "succeeded") || input.confirmed !== true) {
        return c.json({ error: "provide a verified outcome and confirmed: true" }, 400);
      }
      call = await store.finishCreditCall(operationId, input.outcome, "operator");
      console.log("credits: operator reconciled operation", operationId, input.outcome);
    }
    return c.json({ operationId, status: call.status, micros: call.micros, balanceMicros: call.balanceMicros, createdAt: call.createdAt, resolvedAt: call.resolvedAt, resolvedBy: call.resolvedBy, note: "A pending operation does not prove whether the tool succeeded. Verify evidence before resolving it." });
  } catch (error) {
    if (error instanceof Error && error.message === "credit operation outcome conflict") return c.json({ error: "operation already resolved with a different outcome" }, 409);
    console.error("credits: reconciliation unavailable", operationId, error);
    return c.json({ error: "reconciliation unavailable; retry with the same operation ID" }, 503);
  }
});

export async function stripeSignatureValid(secret: string, header: string, body: Uint8Array, now = Date.now()): Promise<boolean> {
  const pieces = header.split(",").map((part) => part.trim());
  const timestamp = pieces.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = pieces.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!timestamp || !/^\d+$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300 || !signatures.length) return false;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const signed = new Uint8Array([...new TextEncoder().encode(`${timestamp}.`), ...body]);
    const expected = hex(await crypto.subtle.sign("HMAC", key, signed));
    return signatures.some((signature) => /^[0-9a-f]{64}$/i.test(signature) && constantTimeEqual(expected, signature.toLowerCase()));
  } catch {
    return false;
  }
}

async function sendRecoveryLink(c: C, store: Ledger, sessionId: string, suppliedEmail: string | undefined) {
  const email = normalEmail(suppliedEmail);
  if (!email) return;
  if (!c.env.EMAIL || !c.env.FREE_KEY_FROM) {
    console.error("credits: Stripe fulfillment completed but recovery email is unavailable; configure EMAIL and FREE_KEY_FROM");
    return;
  }
  if (!await store.reserveRecoveryEmail(sessionId, email)) return;
  const link = `${new URL(c.req.url).origin}/credits/claim?session_id=${encodeURIComponent(sessionId)}`;
  try {
    await c.env.EMAIL.send({
      to: email,
      from: c.env.FREE_KEY_FROM,
      subject: "Your Glyphcall Pro code is ready",
      text: `Your payment was received and your balance is ready.\n\nOpen this private link to see your Pro code and switch Pro on in your browser:\n\n${link}\n\nKeep the link private: anyone with it can spend your balance. If you did not make this purchase, contact ${SUPPORT_EMAIL}.`,
    });
    await store.finishRecoveryEmail(sessionId, true);
  } catch (error) {
    await store.finishRecoveryEmail(sessionId, false).catch(() => {});
    throw error;
  }
}

credits.post("/credits/webhook/stripe", async (c) => {
  c.header("Cache-Control", "no-store");
  if (!c.env.STRIPE_WEBHOOK_SECRET) return c.json({ error: "Stripe webhook is not configured" }, 503);
  const body = await readCapped(c.req.raw.body, 256 * 1024);
  if (body.over) return c.json({ error: "webhook body is too large" }, 413);
  const valid = await stripeSignatureValid(c.env.STRIPE_WEBHOOK_SECRET, c.req.header("stripe-signature") ?? "", body.bytes);
  if (!valid) return c.json({ error: "invalid Stripe signature" }, 400);
  let event: { id?: unknown; type?: unknown; data?: { object?: unknown } };
  try { event = JSON.parse(new TextDecoder().decode(body.bytes)); } catch { return c.json({ error: "invalid webhook JSON" }, 400); }
  const type = typeof event.type === "string" ? event.type : "";
  const object = event.data?.object;
  if (!object || typeof object !== "object") return c.json({ received: true, ignored: "missing object" });
  const store = ledger(c.env);
  if (!store) return c.json({ error: "credit ledger unavailable" }, 503);
  try {
    if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
      const session = object as StripeCheckoutSession & { id?: unknown };
      if (typeof session.id !== "string") return c.json({ error: "checkout event has no session id" }, 400);
      let purchase: CheckoutPurchase & { credits: number; email?: string };
      try { purchase = checkoutPurchase(session); }
      catch (error) {
        if (error instanceof CheckoutError && error.status === 402) return c.json({ received: true, ignored: "payment pending" });
        throw error;
      }
      const issued = await fulfillStripeCheckout(store, session.id, purchase);
      const accountId = await accountIdFromReference(c.env, purchase.accountReference);
      if (accountId && issued.key) {
        const accounts = accountStore(c.env);
        if (accounts) await accounts.linkCredit(accountId, await hashCreditKey(issued.key), await sealAccountKey(c.env.ACCOUNT_AUTH_SECRET!, issued.key)).catch((e: unknown) => console.error("account: purchase link failed", e instanceof Error ? e.name : "unknown"));
      }
      if (!issued.repeated) markStage("credits_bought");
      await sendRecoveryLink(c, store, session.id, purchase.email);
      return c.json({ received: true, fulfilled: true, repeated: issued.repeated });
    }
    if (type === "invoice.paid") {
      const invoice = object as { id?: unknown; subscription?: unknown; parent?: { subscription_details?: { subscription?: unknown } | null } | null; paid?: unknown; status?: unknown; amount_paid?: unknown };
      const subscription = invoice.parent?.subscription_details?.subscription ?? invoice.subscription;
      if (typeof subscription === "string" && typeof invoice.id === "string" && invoice.status === "paid" && invoice.amount_paid === 0) return c.json({ received: true, ignored: "zero invoice" });
      if (typeof subscription !== "string" || typeof invoice.id !== "string") return c.json({ received: true, ignored: "not a subscription invoice" });
      if (invoice.status !== "paid" || invoice.paid !== true || typeof invoice.amount_paid !== "number" || !Number.isSafeInteger(invoice.amount_paid) || invoice.amount_paid <= 0) return c.json({ error: "invoice payment could not be confirmed" }, 400);
      const granted = await store.grantSubscriptionInvoice(subscription, invoice.id);
      if (granted) console.log(`credits: Stripe renewal webhook added ${granted.added} credits for ${subscription}`);
      return c.json({ received: true, renewed: Boolean(granted) });
    }
    if (type === "invoice.payment_failed") console.warn("credits: Stripe renewal payment failed; existing purchased credits are unchanged");
    else if (type === "customer.subscription.deleted" || type === "customer.subscription.updated") console.log(`credits: Stripe subscription lifecycle ${type}; existing purchased credits are unchanged`);
    return c.json({ received: true });
  } catch (error) {
    console.error("credits: Stripe webhook fulfillment failed", error);
    return c.json({ error: "fulfillment retry required" }, 503);
  }
});

credits.get("/credits", (c) => {
  const origin = new URL(c.req.url).origin;
  // On the GlyphTools storefront (3 Dec 2026) the page names that store and links its catalogue and docs, not the
  // voice product: a buyer sent here from a tool page came to buy tool calls.
  const store = origin === GLYPHTOOLS_ORIGIN;
  const info = creditsInfo(origin, mppEnabled(c.env), Boolean(c.env.STRIPE_READ_KEY));
  if (!prefersHtmlApi(c.req.header("accept"), c.req.header("user-agent"))) return c.json(info);
  // 28 Nov 2026 (the first-sale pass): a visitor sent here by a paywall carries ?back=<the tool request>; every pack
  // button then names that request in its client_reference_id, so the claim page can offer to finish it. An invalid
  // or foreign back value is dropped: the page sells the same packs either way.
  const back = new URL(c.req.url).searchParams.get("back");
  // A key pays the lower key price on most tools (lib/key-prices.ts), so one credit buys up to one call there, not
  // one call per $0.01. Quote the honest range: ~100 calls on a $0.01 tool, up to ~credits on a $0.001 tool.
  const calls = (credits: number) => `${callsAt(credits, "$0.01")}–${callsAt(credits, "$0.001")}`;
  // 10 Dec 2026: the bigger packs carry extra credits ($20: 10%, $100: 25%) that no button named. Computed, never typed.
  const extra = (p: { price: string; credits: number }) => {
    const pct = Math.round((p.credits / (Number(p.price.slice(1)) * 1_000) - 1) * 100);
    return pct > 0 ? ` (${pct}% extra)` : "";
  };
  const packs = info.packs.map((p) => `<a class="buy" href="${esc(back ? paymentLinkForTool(p.buy, back) : p.buy)}">${p.price}: ${p.credits.toLocaleString("en-US")} credits${extra(p)}<br><small>about ${calls(p.credits)} calls depending on the tool</small></a>`).join("");
  const previews = [...CARD_JOBS, ...AGENT_JOBS].map(({ path, job }) => `<li><a href="${path}?sample=1">${esc(job)}</a> <code>${path}</code></li>`).join("");
  const dollarBuys = CARD_JOBS.map(({ job, credits: cost, unit }) => `<li><strong>${Math.floor(1000 / cost).toLocaleString("en-US")} ${esc(unit)}</strong>: ${esc(job)}</li>`).join("");
  // The plans this page sells are the ladder itself (the "Plans for voices and transcription" block below, built from
  // PLAN_LADDER). Until 28 Nov 2026 the page ALSO rendered planLinks() as a second "Monthly plan" block, which listed
  // the developer pages' own $3/$19 rows: the same $3 twice on one page and a $19 rung no other page mentions.
  // The voice tiers (PLAN_LADDER): one balance for studio voices and transcription, so characters OR hours.
  const longPrice = voicePrices().long;
// The /credits block keeps the shipped reorder (30 Nov, #724: "voice, transcription and every data tool", with the
  // per-tier PDF/small-tool equivalents) and adds the payment promise sentence the frontpage branch wrote.
  const tiers = info.cardReady ? `<h2>Monthly plans: one balance for voice, transcription and every data tool</h2><p class="paycard">Secure checkout with Stripe. No account needed.</p><div class="tiers">${PLAN_LADDER.map((p) => `<a class="buy tier-${p.id}" href="${esc(back ? paymentLinkForTool(p.url, back) : p.url)}" data-ev="credits_tier_${p.id}"><b>${esc(p.name)}: $${p.usdCents / 100} a month</b><br><small>about ${speechCharacters(p.credits).toLocaleString("en-US")} characters of studio voices, or about ${voiceProHours(longPrice, p.credits).toLocaleString("en-US")} hours of transcription, or about ${callsAt(p.credits, "$0.005")} PDF reads and ${callsAt(p.credits, "$0.001")} small tool calls, or any mix</small></a>`).join("")}</div><p><small>One balance pays for every tool; unused credits carry over. Calls spend prepaid credits at each tool’s published rate; failed calls cost nothing. There is no metered overage or automatic usage top-up: calls stop when the balance is empty. Carryover can make available spend exceed this month’s grant, so this caps recurring card charges, not usage in a calendar month. <a href="/api-budget">B2B API budget details</a>. <a href="${esc(PLAN_PORTAL_URL)}">Manage or cancel</a> any time.</small></p><p class="paycard">Pay by card, Apple Pay, Google Pay or Link through Stripe - we never see your card number. Your key appears on the page right after payment, works on every tool, and needs no account. Nothing renews unless you choose a plan, and you can cancel any time.</p>` : "";
  // The plan terms sentence now rides with the ladder block above, where the buyer chooses.
  // 20 Nov 2026: the page has shown monthly plans since 1.298 ($3/mo entry), so the old "no subscription" title lied.
  const planTitle = WEB_PLANS.length ? `, or $${WEB_PLANS[0].usdCents / 100} a month` : "";
  return c.html(page(`API credits by card: from $1${planTitle}${store ? " | GlyphTools" : ""}`, `${store ? `<p class="crumbs"><a href="/tools">GlyphTools</a> · <a href="/tools">All tools</a> · <a href="/docs">Docs</a> · <a href="/status">Reliability</a></p>` : `<p class="crumbs"><a href="/">Glyphcall</a> · <a href="/transcribe-pro">Transcribe Pro</a> · <a href="https://voice.glyphcall.com/studio">Free voice tools</a></p><div class="beginner"><b>Building voices or transcripts instead?</b> Those run in <a href="/transcribe-pro">Transcribe Pro</a> and on <a href="/pricing">the Studio plans page</a>. This page sells API credits for the data tools below, and the same key works for both.</div>`}<h1>One API key: a monthly plan, or pay once from $1. No account, and credits never expire.</h1><p class="paycard">Secure checkout with Stripe. Your key appears right after payment, with no account.</p><p>What $1 buys:</p><ul>${dollarBuys}</ul><p>Failed calls are never charged. Try the ${FREE_TOOLS_KIND} free first, with no card: ${FREE_HTTP_CALLS_PER_CALLER} calls from a browser or plain HTTP, ${FREE_CALLS_PER_CALLER} through an AI app (MCP); ${FREE_NOT_FOR}. ${FREE_REST_PAID} ${freeKeysOn(c.env) ? `Or <a href="/keys/free">get a free API key</a>: ${FREE_KEY_CALLS} calls a month, by e-mail. ` : ""}${esc(info.what)}</p>${tiers}<h2>Or pay once</h2><p>${packs}</p><p>What each pack buys: ${PACK_PAGES.map((p) => `<a href="/${p.slug}">$${p.pack.usdCents / 100} ${p.pack.kind === "card" ? "by card" : "in USDC"}</a>`).join(" · ")}</p>
<h2>Use it in your AI app</h2><ul>
<li><b>AI chat apps that take a connector URL:</b> add a custom connector with the URL <code>${esc(origin)}/mcp/account</code> and enter your key when the app asks.</li>
<li><b>Code editors and other MCP clients:</b> connect to <code>${esc(origin)}/mcp</code> with the header <code>Authorization: Bearer adt_…</code>, or use <code>${esc(origin)}/mcp/k/&lt;key&gt;</code> where only a URL fits.</li>
<li><b>HTTP:</b> <code>curl -H "Authorization: Bearer adt_…" "${esc(origin)}/eth/balance?address=0x…"</code></li>
<li><b>Fetch-only clients</b> (an agent's URL reader that cannot set headers): <code>${esc(origin)}/eth/balance?address=0x…&amp;api_key=adt_…</code>. A key in a URL can end up in logs; rotate it at <code>POST /credits/rotate</code> if it was shared.</li></ul>
<h2>See what you get (free previews)</h2><ul>${previews}</ul><p>All tools and prices: <a href="/tools">catalog</a>.</p>
<h2>Agents with a USDC wallet: prepay once</h2><p style="overflow-wrap:anywhere">${esc(usdcPrepayLine(origin))} Packs: ${usdcPackList(origin).map((p) => `<code>${esc(p.buy.replace(origin, ""))}</code> ${p.price} = ${p.credits.toLocaleString("en-US")} credits`).join(", ")}. To top up a key, send it as <code>X-API-Key</code> on the same request.</p>
${info.agentPurchase ? `<h2>Agents: buy without a checkout page</h2><p>${esc(info.agentPurchase)}</p>` : ""}<h2>After paying</h2><p>${esc(info.afterPayment)}</p><h2>Charging and refunds</h2><p>${esc(info.charging)}</p><p>Unused credits do not expire. <a href="/refunds">Refunds</a></p><p>Prefer USDC? Every tool also takes x402 payments: see <a href="/llms.txt">llms.txt</a>. <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/support">Support</a></p>`, true, undefined, { origin, path: "/credits" }, store));
});

/** A B2B-focused explanation of the existing prepaid monthly API budget. It reuses the established plan products and
 *  credit ledger; it does not promise team pooling, seats, or per-calendar-month reset semantics. */
credits.get("/api-budget", (c) => {
  const origin = new URL(c.req.url).origin;
  const cardReady = Boolean(c.env.STRIPE_READ_KEY);
  const description = "A predictable monthly API budget: fixed card charge, published per-call credit prices, no automatic usage overage, and calls stop when prepaid credits run out.";
  if (!prefersHtmlApi(c.req.header("accept"), c.req.header("user-agent"))) {
    return c.json({
      product: "Glyphcall monthly API budget",
      billing: PLAN_TERMS,
      plans: cardReady ? planLinks() : [],
      manageOrCancel: cardReady ? PLAN_PORTAL_URL : undefined,
      limits: {
      scope: "credits attach to one API key; no separate seats or pooled organization balance",
        usage: "calls consume their published credit price; no automatic usage overage",
        rollover: "unused prepaid credits carry over, so usage in a month can exceed that month's new credit grant",
        exhaustion: "paid API calls stop when the prepaid balance is empty; a separately purchased pack or x402/MPP payment is optional",
      },
    });
  }
  const plans = cardReady ? WEB_PLANS.map((p) => `<a class="buy" href="${esc(p.url)}" data-ev="api_budget_${p.id}"><b>${esc(p.name)} · $${p.usdCents / 100}/month</b><br><small>${p.credits.toLocaleString("en-US")} prepaid credits each successful billing period · about ${callsAt(p.credits, "$0.003")} calls at $0.003 or ${callsAt(p.credits, "$0.01")} calls at $0.01</small></a>`).join("") : "";
  return c.html(page("Monthly API budgets for businesses", `<p class="crumbs"><a href="/">Glyphcall</a> · <a href="/credits">Credits and pricing</a> · <a href="/tools">API catalog</a></p><h1>A predictable monthly budget for API calls</h1><p>${esc(description)}</p><ul><li>Pick a fixed monthly plan; its credit amount is the prepaid API budget added to one key after successful billing.</li><li>Each API call spends the applicable published API-key credit price. Failed calls are refunded.</li><li>No metered overage and no silent top-up. When the total prepaid balance reaches zero, paid calls stop.</li><li>You may separately buy a one-time pack or use a funded x402/MPP wallet. Those are deliberate, separate payments.</li><li>Unused credits carry over. This is a cap on recurring card charges, not a monthly reset of accumulated credits.</li><li>Credits attach to one key. The self-serve plan does not include separate seats, pooled balances across keys, or organization administration.</li></ul>${cardReady ? `<h2>Choose a monthly credit budget</h2><p>Stripe hosts checkout. The price shown is the recurring amount; the credit balance is usable across the published APIs.</p><div class="tiers">${plans}</div><p><a href="${esc(PLAN_PORTAL_URL)}">Manage or cancel a plan</a> · cancel any time.</p>` : `<p>Card subscription checkout is temporarily unavailable. <a href="/credits">See available payment options</a>.</p>`}<h2>Need more control for an organization?</h2><p>These plans are per key. Contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with your project, monthly call estimate, required endpoints, and procurement needs. Organization pooling or a service level is not included in the self-serve plan.</p><p><a href="/credits">Compare all API credit options</a> · <a href="/tools">Browse tools and prices</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>`, true, description, { origin, path: "/api-budget" }));
});

credits.get("/credits/claim", async (c) => {
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  const html = prefersHtmlApi(c.req.header("accept"), c.req.header("user-agent"));
  const origin = new URL(c.req.url).origin;
  const store = ledger(c.env);
  try {
    if (!store) throw new CheckoutError(503, "credits are unavailable right now");
    const sessionId = c.req.query("session_id") ?? "";
    const provisioned = await (store as Ledger & { creditSession?: (id: string) => ReturnType<Ledger["creditSession"]> }).creditSession?.(sessionId);
    const pack = provisioned?.purchase
      ? { ...provisioned.purchase, credits: provisioned.credits }
      : await verifyCheckout(c.env.STRIPE_READ_KEY, sessionId);
    const purchase = checkoutRecord(pack);
    // A top-up link names an existing key by its hash; credits go to it and no new key is issued.
    // An unknown hash (mistyped link) falls back to a new key, so a payment is never lost. Whether the key exists is
    // decided inside the grant's own transaction (issueCredits, requireExisting), not by a read before it: a key that
    // is replaced in between is followed to its new hash instead of getting an account nobody holds.
    // A monthly plan: the same grant, plus the subscription on the key so its renewals are found (lib/credits.ts).
    const plan = pack.plan ? { plan: pack.plan } : {};
    const planNote = pack.plan ? { monthlyPlan: `${pack.credits.toLocaleString("en-US")} credits are added to this key each month when the payment renews. ${PLAN_TERMS}`, managePlan: PLAN_PORTAL_URL } : {};
    const planHtml = pack.plan ? `<h2>Your monthly plan</h2><p>${pack.credits.toLocaleString("en-US")} credits are added to this key each month when the payment renews. ${esc(PLAN_TERMS)} <a href="${esc(PLAN_PORTAL_URL)}">Manage or cancel the plan</a> (Stripe asks for the e-mail you paid with).</p>` : "";
    // "Welcome to Pro" (lib/voice-pro.ts): a checkout that returned with for=voice gets the welcome page, and every claim
    // answer carries the same plan, hours, characters, renewal date and one-off flag.
    // 29 Nov 2026: the one-off $1 pack gets that page too, whatever its payment link's confirmation URL says. Each Stripe
    // link keeps its own success URL and only some of them were set with for=voice, so the page a first buyer lands on
    // cannot depend on a query string we do not control: the $1 pack is sold only for the voice tools, so the buyer is a
    // person who wants Pro switched on, not a curl example. The key, the sign-in file, the QR and the account link are
    // all on that page, and its from-code fold carries the same curl and connector details the key page gives.
    const packClaim = !pack.plan && pack.usdCents === CREDIT_PACKS[0]!.usdCents && pack.credits === VOICE_HOURS_PACK_CREDITS;
    const forVoice = c.req.query("for") === "voice" || packClaim;
    const kind = welcomePlan(pack.usdCents, pack.credits, !!pack.plan, forVoice);
    const welcome = (balanceMicros: number) => welcomeData(kind, creditsFromMicros(balanceMicros), voicePrices(), "renewsOn" in pack ? pack.renewsOn : null);
    const added = pack.topUpKeyHash ? await store.issueCredits({ sessionId, credits: pack.credits, key: null, keyHash: pack.topUpKeyHash, requireExisting: true, purchase, ...plan }) : undefined;
    if (added && !added.missing) {
      // 19 Nov 2026: the card purchase is the main conversion this funnel measures. issueCredits is idempotent, so only
      // a genuine first grant counts — re-opening the claim page must not inflate it. (The USDC path already marks it.)
      if (!added.repeated) markStage("credits_bought");
      const result = { toppedUp: true, creditsAdded: added.credits, balanceCredits: creditsFromMicros(added.balanceMicros), note: "Added to your existing key; keep using it as before.", ...planNote, ...welcome(added.balanceMicros) };
      if (!html) return c.json(result);
      if (forVoice) return c.html(welcomeProPage({ origin, data: welcome(added.balanceMicros), planCredits: pack.credits, prices: voicePrices(), topUp: true, usdCents: pack.usdCents }));
      return c.html(page("Credits added", `<h1>Payment received</h1><p>${added.credits.toLocaleString("en-US")} credits were added to your existing key. Balance: ${result.balanceCredits.toLocaleString("en-US")} credits.</p><p>Nothing to change: keep using the same key in your apps.</p>${planHtml}`));
    }
    const fresh = newCreditKey();
    const issued = await store.issueCredits({ sessionId, credits: pack.credits, key: fresh, keyHash: await hashCreditKey(fresh), purchase, ...plan });
    if (!issued.repeated) markStage("credits_bought");
    // 11 Dec 2026: the recovery e-mail normally goes out from the Stripe webhook; sending it from the first claim
    // too covers a missing or delayed webhook (a buyer who closes the tab keeps a link to this page in their inbox).
    // reserveRecoveryEmail keeps it to one message per purchase, and a provisioned session carries no e-mail on its
    // stored record, so this only ever fires on the Stripe-read path. Never fail the claim page over mail.
    if (!issued.repeated && c.env.EMAIL && c.env.FREE_KEY_FROM) {
      const address = (pack as { email?: unknown }).email;
      if (typeof address === "string") await sendRecoveryLink(c, store, sessionId, address).catch((e) => console.error("credits: recovery e-mail from claim failed", e instanceof Error ? e.name : "unknown"));
    }
    // A repeat claim returns the key stored for this session. Only a top-up session stores none,
    // and those are answered above, so this cannot show a key that was never issued.
    const key = issued.key;
    if (!key) throw new CheckoutError(400, "the key from this purchase was replaced, or the purchase topped up an existing key: use your current key (check it at /credits/balance)");
    const accountId = await accountIdFromReference(c.env, pack.accountReference);
    if (accountId) {
      const accounts = accountStore(c.env);
      if (accounts) await accounts.linkCredit(accountId, await hashCreditKey(key), await sealAccountKey(c.env.ACCOUNT_AUTH_SECRET!, key)).catch((e: unknown) => console.error("account: purchase link failed", e instanceof Error ? e.name : "unknown"));
    }
    const refill = topUpLinks(await hashCreditKey(key)).map((l) => `<a class="buy" href="${esc(l.buy)}">${l.price}: ${l.credits.toLocaleString("en-US")} credits</a>`).join("");
    // Glyphcall voice plans (lib/voice-pro.ts): a checkout that returns with for=voice. The voicePro JSON block stays for
    // the monthly plans as before; a $1 pack bought from the voice site gets the welcome page too.
    const voice = forVoice && !!pack.plan;
    const result = { apiKey: key, mcpUrl: `${origin}/mcp/k/${key}`, creditsAdded: issued.credits, balanceCredits: creditsFromMicros(issued.balanceMicros), use: creditsInfo(origin).use, ...planNote, ...(voice ? voiceKeyJson(origin, key, voicePrices(), issued.credits) : {}), ...welcome(issued.balanceMicros) };
    if (!html) return c.json(result);
    // The voice plans and the $1 pack bought from the voice site: the welcome page, with the code folded away.
    if (forVoice) return c.html(welcomeProPage({ origin, key, data: welcome(issued.balanceMicros), planCredits: pack.credits, prices: voicePrices(), keyPattern: STUDIO_KEY_PATTERN, usdCents: pack.usdCents }));
    return c.html(page("Your API key", `<h1>Payment received</h1><p>${issued.credits.toLocaleString("en-US")} credits added. Your API key:</p><pre id="gc-key">${esc(key)}</pre><p><button type="button" id="gc-copy" data-ev="key_copy">Copy key</button> <button type="button" id="gc-save" data-ev="key_download">Download key</button></p><script data-gc-key>(function(){var k=document.getElementById("gc-key").textContent;document.getElementById("gc-copy").onclick=function(){if(navigator.clipboard)navigator.clipboard.writeText(k).then(function(){document.getElementById("gc-copy").textContent="Copied"})};document.getElementById("gc-save").onclick=function(){var a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["Glyphcall key\\n"+k+"\\n\\nKeep it private: anyone with the key can spend its credits.\\nReopen your claim page from the same address to see it again.\\n"],{type:"text/plain"}));a.download="glyphcall-key.txt";document.body.appendChild(a);a.click();a.remove()}})()</script><p><strong>Save it now.</strong> Anyone with the key can spend its credits. Reopening this page shows the same key.</p><p><strong>These credits are yours.</strong> They never expire, and nothing renews.</p>${packPlanOffer()}${pack.toolReference ? `<p class="paycard"><b>Continue where you left off:</b> <a class="buy" href="${esc(pack.toolReference + (pack.toolReference.includes("?") ? "&" : "?") + "api_key=" + encodeURIComponent(key))}">${esc(pack.toolReference.split("?")[0])}</a> — your new key is already in the link, so one click gives you the result you came for.</p>` : ""}<h2>Use it</h2><pre>curl -H "Authorization: Bearer ${esc(key)}" "${esc(origin)}/eth/balance?address=0x4200000000000000000000000000000000000006"</pre><h2>Use your own words with this key</h2><pre id="reuse">If you tried the free voice console before buying, your text is still in this browser. Come back here and this command speaks it with your new key.</pre><script>(function(){var t;try{t=localStorage.getItem("gc-vc-text")}catch(e){}if(!t||!t.trim())return;var el=document.getElementById("reuse");if(!el)return;el.textContent="curl ${esc(origin)}/v1/audio/speech -H \\"Authorization: Bearer ${esc(key)}\\" -H \\"Content-Type: application/json\\" -d "+JSON.stringify(JSON.stringify({model:"tts-1",input:t.trim().slice(0,200),voice:"alloy"}));})();</script><h2>Use it in your AI apps</h2><p>Best: add a custom connector with <code>${esc(origin)}/mcp/account</code> and sign in with the key when the app asks. Or add this URL, which carries your key (keep it private):</p><pre>${esc(origin)}/mcp/k/${esc(key)}</pre><p>Clients that support headers can instead use <code>${esc(origin)}/mcp</code> with the header above. Balance: <code>${esc(origin)}/credits/balance</code>.</p>${planHtml}<h2>Add credits to this key later</h2><p>These links top up this same key, so nothing in your apps changes. Bookmark this page; it keeps working.</p><p>${refill}</p>`));
  } catch (err) {
    if (!(err instanceof CheckoutError)) throw err;
    if (!html) return c.json({ error: err.message }, err.status);
    // 21 Nov 2026: someone who just paid must never meet a dead end here (a refresh, a bookmark, another device).
    // The reason goes to the log only (with the start of the session id), never onto the page.
    console.error(`credits: claim not shown (${err.status}: ${err.message}) for ${(c.req.query("session_id") ?? "").slice(0, 12)}…`);
    const retry = esc(new URL(c.req.url).pathname + new URL(c.req.url).search);
    if (c.req.query("for") === "voice") {
      const why = err.status === 402 ? "We can't see your payment yet. If you just paid, wait a minute and press Try again." : "We couldn't find a payment for this link. If you just paid, wait a minute and press Try again.";
      return c.html(page("Your purchase", `<h1>Getting Pro ready for you</h1><p>${why}</p><p><a class="buy" href="${retry}">Try again</a> <a class="buy" href="/">Back to Glyphcall</a></p><p>Questions? <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>`), err.status);
    }
    return c.html(page("Your purchase", `<h1>We can't show your key on this page yet</h1>
<p>${err.status === 503 ? "Our key service is busy for a moment." : "This address does not carry a finished purchase we can find."} If you have just paid, wait a minute and press <b>Try again</b>: the key appears here as soon as the payment is confirmed, and reopening this same address later shows the same key.</p>
<p><a class="buy" href="${retry}">Try again</a> <a class="buy" href="/credits">Plans and prices</a> <a class="buy" href="/">Back to Glyphcall</a></p>
<p>Paid but no key? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with the e-mail you paid with, and we will deliver it.</p>`), err.status);
  }
});

// Agents with a Link wallet buy a pack themselves over MPP (lib/mpp-credits.ts). GET only, as OpenAPI declares it:
// directory probes (MPPScan) flag a paid POST or HEAD answer that has no input schema of its own.
const getOnly = (c: C) => c.json({ error: "use GET to buy a pack; not charged" }, 405, { Allow: "GET" });
credits.get("/credits/buy/:usd", async (c) => c.req.method === "HEAD" ? getOnly(c) : buyCreditsWithMpp(c));
credits.on(["POST", "PUT", "PATCH", "DELETE"], "/credits/buy/:usd", (c) => getOnly(c));

// Wallets prepay with USDC over x402 (lib/usdc-credits.ts): one payment, a key from the same ledger as the card packs.
// The page a person pays a pack from with their own browser wallet (lib/usdc-checkout.ts); it calls the route below.
credits.get("/credits/usdc", (c) => c.html(usdcCheckoutPage(new URL(c.req.url).origin), 200, { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }));
credits.get("/credits/usdc/:usd", async (c) => c.req.method === "HEAD" ? getOnly(c) : buyCreditsWithUsdc(c));
credits.on(["POST", "PUT", "PATCH", "DELETE"], "/credits/usdc/:usd", (c) => getOnly(c));

// Replace a leaked key: POST with the current key; the balance moves to a new key and the old one stops working.
credits.post("/credits/rotate", async (c) => {
  c.header("Cache-Control", "no-store");
  const key = apiKeyFrom((n) => c.req.header(n));
  if (!key) return c.json({ error: "send the key to replace as Authorization: Bearer adt_… or X-API-Key" }, 401);
  const store = ledger(c.env);
  if (!store) return c.json({ error: "credits are unavailable right now; try again later" }, 503);
  const fresh = newCreditKey();
  const rotated = await store.rotateKey(await hashCreditKey(key), fresh, await hashCreditKey(fresh));
  const origin = new URL(c.req.url).origin;
  if (!rotated) return c.json(unknownKey(c.env, origin, key), 401);
  return c.json({
    apiKey: rotated.key, mcpUrl: `${origin}/mcp/k/${rotated.key}`, balanceCredits: creditsFromMicros(rotated.balanceMicros),
    note: "The old key no longer works. Update your apps: sign in again on /mcp/account connectors, and replace the header or /mcp/k/ URL elsewhere. Save this key now; it is shown only here.",
  });
});

/**
 * One call of the day for a review key (lib/review-keys.ts), or why not: "metered" (the tool is one no free path runs:
 * lib/capacity.ts FREE_EXCLUDED_METERED; a review key pays nothing, so it is a free path), "price" (the tool is above the review ceiling),
 * "used" (the day is used up), "unavailable" (the counter cannot be reached). Nothing is written to the credit ledger.
 */
async function takeReviewCall(env: Env, keyHash: string, price: string, excluded: boolean): Promise<{ left: number; refund: () => Promise<void> } | "metered" | "price" | "used" | "unavailable"> {
  if (excluded) return "metered";
  if (!reviewAllows(price)) return "price";
  const store = ledger(env);
  if (!store) return "unavailable";
  const caller = reviewCaller(keyHash);
  const day = utcDay();
  const left = await store.takeDailyCall(caller, day, REVIEW_CALLS_PER_DAY, REVIEW_CALLS_TOTAL_PER_DAY).catch((e: unknown) => { console.error("review key: counter unavailable", e); return undefined; });
  if (left === undefined) return "unavailable";
  if (left === null) return "used";
  return { left, refund: () => store.refundDailyCall(caller, day).catch((e: unknown) => { console.error("review key: refund failed", e); }) };
}
const reviewRefusal = (why: "metered" | "price" | "used" | "unavailable") => why === "metered"
  ? `a review key runs ${FREE_TOOLS_KIND}; this tool needs a key with credits. Not charged.`
  : why === "price" ? `a review key runs tools priced up to ${REVIEW_MAX_PRICE}; this one costs more. Not charged.`
  : why === "used" ? `this review key has used its ${REVIEW_CALLS_PER_DAY} calls for today (UTC). Not charged.`
  : "the review key's counter cannot be read right now. Not charged; try again in a few minutes.";

credits.get("/credits/balance", async (c) => {
  const key = apiKeyFrom((n) => c.req.header(n));
  if (!key) return c.json({ error: "send your key as Authorization: Bearer adt_… or X-API-Key" }, 401);
  const store = ledger(c.env);
  if (!store) return c.json({ error: "credits are unavailable right now" }, 503);
  const keyHash = await hashCreditKey(key);
  if (isReviewKey(c.env, keyHash)) return c.json({ reviewKey: true, callsPerDay: REVIEW_CALLS_PER_DAY, maxPrice: REVIEW_MAX_PRICE, note: REVIEW_NOTE });
  const origin = new URL(c.req.url).origin;
  // A free voice test key or trial key (lib/voice-keys.ts) has no ledger record: say what it is and what it allows.
  const voiceKey = voiceKeyKind(key) ? await voiceKeyBalance(c.env, key, origin) : null;
  if (voiceKey) return c.json(voiceKey);
  // A USDC purchase whose credits could not be written when it settled is applied here (lib/usdc-credits.ts).
  await applyUnsavedCredits(c.env, keyHash).catch((e: unknown) => { console.error("credits: applying parked credits failed", e); });
  let account = await store.creditBalance(keyHash);
  if (!account) return c.json(unknownKey(c.env, origin, key), 401);
  // A key on the monthly plan: apply any renewal Stripe has been paid for since the last read, then answer.
  if (account.plans && await syncPlans(c.env, store, keyHash, account.plans, false) !== undefined) account = await store.creditBalance(keyHash) ?? account;
  const monthly = account.plans?.length
    ? { monthlyPlan: { creditsEachMonth: account.plans.reduce((n, p) => n + p.credits, 0), since: account.plans[0].since, what: PLAN_TERMS, manageOrCancel: PLAN_PORTAL_URL } }
    : WEB_PLANS.length ? { monthlyPlans: planLinks(keyHash) } : {};
  return c.json({ balanceCredits: creditsFromMicros(account.balanceMicros), purchasedCredits: creditsFromMicros(account.purchasedMicros), spentCredits: creditsFromMicros(account.spentMicros), calls: account.calls, since: account.createdAt, ...(account.free ? { freeCalls: freeCallsView(account.free) } : {}), topUp: topUpLinks(keyHash), ...monthly });
});

export const FREE_KEY_NOTE = `A free key makes this many successful calls each calendar month (UTC); failed calls do not count. It runs ${FREE_TOOLS_KIND}, ${FREE_NOT_FOR}: those need credits on the key.`;
/** What a free key's allowance looks like to its holder: the month is UTC and a new one starts the count again. */
const freeCallsView = (free: { perMonth: number; month: string; used: number }) => {
  const used = free.month === utcMonth() ? free.used : 0;
  return { eachMonth: free.perMonth, usedThisMonth: used, leftThisMonth: Math.max(0, free.perMonth - used), note: FREE_KEY_NOTE };
};

/** Below this many credits (about 20 calls at $0.01) a key is "low"; the call that crosses it says so once. */
export const LOW_BALANCE_MICROS = 200_000;
/** True for the one successful call that takes the balance from at or above the threshold to below it. */
export const crossedLow = (before: number, after: number) => before >= LOW_BALANCE_MICROS && after < LOW_BALANCE_MICROS;

/**
 * What a caller is told about a key the ledger does not know (HTTP 401). The sentence comes first, because SDKs and
 * people read the first thing in the body: what is wrong, that nothing was charged, and where a key comes from.
 */
export function unknownKey(env: Env, origin: string, key: string) {
  const expired = voiceKeyKind(key) ? " If this was a free test or trial key, it has expired." : "";
  const testKey = voiceTestKeysOn(env) ? { freeVoiceTestKey: `POST ${origin}/keys/voice-test` } : {};
  return {
    error: `This API key is not recognised, so nothing was charged.${expired} Check it for missing characters, or buy a key from $1 at ${origin}/credits (no account)${voiceTestKeysOn(env) ? `; for the voice endpoints a free test key comes from POST ${origin}/keys/voice-test` : ""}.`,
    code: "invalid_api_key", buy: `${origin}/credits`, ...testKey,
  };
}

/**
 * Paywall branch for a request that carries an API key: spend, run, refund on failure.
 * freeEligible: a free key's monthly calls may run this tool. freeExcluded: no free path runs it, so a review key is refused.
 */
export async function chargeCredits(c: C, price: string, key: string, next: Next, freeEligible = false, freeExcluded = false) {
  const store = ledger(c.env);
  if (!store) return c.json({ error: "credits are unavailable right now; pay with x402 instead. Not charged." }, 503);
  const keyHash = await hashCreditKey(key);
  if (isReviewKey(c.env, keyHash)) {
    const call = await takeReviewCall(c.env, keyHash, price, freeExcluded);
    if (typeof call === "string") return c.json({ error: reviewRefusal(call), code: call === "unavailable" ? "unavailable" : "review_key_limit" }, call === "unavailable" ? 503 : call === "price" || call === "metered" ? 402 : 429, call === "unavailable" ? { "Retry-After": "300" } : undefined);
    markUnpaidCall();
    try { await next(); } catch (err) { await call.refund(); throw err; }
    if (c.res.status >= 400) await call.refund();
    c.res.headers.set("X-Credits-Charged", "0");
    c.res.headers.set("X-Review-Calls-Left", String(c.res.status >= 400 ? call.left + 1 : call.left));
    return;
  }
  const micros = priceMicros(price);
  const cap = c.req.header("X-Max-Credit-Micros");
  if (cap !== undefined && (!/^\d+$/.test(cap) || micros > Number(cap))) {
    return c.json({ error: "Tool price exceeds the caller's credit budget." }, 412);
  }
  const tag = c.req.header("X-Agent-Recipe");
  const recipe = tag === "weather-alerts" && c.req.path === "/weather/forecast" ? tag
    : tag === "screen-urls" && ["/web/read", "/pack/url-safety"].includes(c.req.path) ? tag : undefined;
  let operationId: string = crypto.randomUUID();
  const step = c.req.header("X-Recipe-Step");
  if (step && recipe) {
    // Limit replay to one day, inside the credit journal's retention period.
    const ms = Number(step.split(".")[0]);
    if (c.req.method !== "GET" || !/^\d{13}\.[a-f0-9-]{36}$/.test(step) || ms > Date.now() + 60000 || Date.now() - ms > 86400000)
      return c.json({ error: "Job step expired or malformed. Check its outcome before retrying." }, 409);
    const digest = await hashCreditKey(JSON.stringify([keyHash, step, c.req.url, recipe]));
    operationId = [digest.slice(0,8), digest.slice(8,12), digest.slice(12,16), digest.slice(16,20), digest.slice(20,32)].join("-");
    const prior = await store.creditCallStatus(operationId);
    if (prior) {
      if (prior.status === "succeeded" && prior.jobResult !== undefined)
        return new Response(prior.jobResult, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Credits-Remaining": String(creditsFromMicros(prior.balanceMicros)), "X-Credits-Charged": String(creditsFromMicros(prior.micros)) } });
      if (prior.status === "refunded") return c.json({ error: "This job step was refunded." }, 422, { "X-Credits-Charged": "0" });
      return c.json({ error: "Credit operation needs reconciliation.", operationId }, 409);
    }
  }
  const spent = await spendWithPlans(c.env, store, keyHash, micros, freeEligible ? utcMonth() : undefined, operationId).catch((e: unknown) => { console.error("credits: spend outcome unknown", operationId, e); return null; });
  if (!spent) return c.json({ error: `Credit charge status is unknown; contact ${SUPPORT_EMAIL} with this operation ID before retrying.`, operationId }, 503, { "Retry-After": "300", "X-Credits-Charged": "unknown", "X-Credit-Operation-Id": operationId });
  if (spent.ok && spent.free) {
    // One of a free key's monthly calls: nothing is spent, and a failed call gives it back.
    const giveBack = () => store.refundCredits(keyHash, 0, true).catch((e: unknown) => console.error("free key: giving a call back failed", keyHash.slice(0, 12), e));
    markUnpaidCall();
    try { await next(); } catch (err) { await giveBack(); throw err; }
    const failed = c.res.status >= 400;
    if (failed) await giveBack(); else markStage("free_key_call");
    c.res.headers.set("X-Credits-Charged", "0");
    c.res.headers.set("X-Free-Calls-Left", String(failed ? spent.free.left + 1 : spent.free.left));
    return;
  }
  if (!spent.ok) {
    const origin = new URL(c.req.url).origin;
    return spent.reason === "unknown_key"
      ? c.json(unknownKey(c.env, origin, key), 401)
      : c.json({ error: `This key does not have enough credits for this call: it costs ${creditsFromMicros(micros)} credits and the key has ${creditsFromMicros(spent.balanceMicros)}. Nothing was charged. Top up this key by card (no new key needed) with one of the links in topUp, or from a wallet with topUpWithWallet.`, code: "insufficient_credits", ...(spent.freeKey ? { freeKey: freeEligible ? "this free key has used its calls for this month (UTC); they start again next month, or add credits to keep going" : "a free key's monthly calls do not cover this tool; add credits to use it" } : {}), topUp: topUpLinks(keyHash), topUpWithWallet: selfTopUp(origin, mppEnabled(c.env)), ...(WEB_PLANS.length ? { monthlyPlan: { ...planLinks(keyHash)[0], what: "adds the credits to this same key every month; unused credits carry over" } } : {}) }, 402);
  }
  let remaining = spent.balanceMicros;
  try {
    await next();
  } catch (err) {
    try { await store.finishCreditCall(operationId, "failed"); }
    catch (e) {
      console.error("credits: refund outcome unknown", operationId, e);
      c.res = c.json({ error: `Tool failed; refund status is unknown. Contact ${SUPPORT_EMAIL} with this operation ID.`, operationId }, 503, { "X-Credits-Charged": "unknown", "X-Credit-Operation-Id": operationId });
      return;
    }
    throw err;
  }
  if (c.res.status >= 400) {
    try {
      remaining = (await store.finishCreditCall(operationId, "failed")).balanceMicros;
      c.res.headers.set("X-Credits-Charged", "0");
    } catch (e) {
      console.error("credits: refund outcome unknown", operationId, e);
      c.res = c.json({ error: `Tool failed; refund status is unknown. Contact ${SUPPORT_EMAIL} with this operation ID.`, operationId }, 503, { "X-Credits-Charged": "unknown", "X-Credit-Operation-Id": operationId, "X-Credits-Refund-Status": "unknown" });
      return;
    }
  } else {
    try {
      let result: string | undefined;
      if (recipe && step) {
        const text = await c.res.clone().text();
        if (new TextEncoder().encode(text).length <= 64_000) result = text;
      }
      await store.finishCreditCall(operationId, "succeeded", undefined, recipe, result);
    }
    catch (e) { console.error("credits: successful call needs reconciliation", operationId, e); }
    c.res.headers.set("X-Credits-Charged", String(creditsFromMicros(micros)));
    markStage("credits_call");
    if (crossedLow(remaining + micros, remaining)) c.res.headers.set("X-Credits-Low", `${creditsFromMicros(remaining)} credits left; top up this key: ${topUpLinks(keyHash)[0].buy}`);
  }
  c.res.headers.set("X-Credits-Remaining", String(creditsFromMicros(remaining)));
}

/** Read-only view of the HTTP free-trial allowance, for a 402 that must not spend a call. */
export type FreeCallStatus = "available" | "exhausted" | "unavailable" | "off";
export async function freeCallStatus(env: Env, ip: string | undefined, limit = FREE_HTTP_CALLS_PER_CALLER, browser = false): Promise<FreeCallStatus> {
  if (!trialsEnabled(env)) return "off";
  if (await switchedOff(env, "free")) return "unavailable";
  const store = ledger(env);
  if (!store) return "off";
  const address = `http:${await callerHash(ip ?? "unknown")}`;
  try {
    const state = await store.freeTrialStatus(address, utcDay(), limit, browser);
    return state === "global" ? "unavailable" : state;
  } catch (e) {
    // A read-only status failure is not proof of a capacity pause: the trial path itself sets freePaused when it
    // cannot count the call. Do not add an "unavailable" claim to an ordinary 402 we know nothing about.
    console.error(`free calls: status unreadable (${e instanceof Error ? e.message : e})`);
    return "off";
  }
}

/** One free call for this caller, or null. The returned refund gives it back when the tool fails. */
/**
 * Why a free call could not be given: the operator switched the offer off (`off`, a real pause), or the
 * counter could not be written (`unavailable`). 30 Nov 2026: both used to call one callback, so a transient
 * failure of the METRICS Durable Object - which holds this counter and the money ledger in one instance -
 * told every visitor "free calls are paused until 00:00 UTC": a false statement about capacity, served as a
 * 503 that request-metrics counts as a server error. A caller is only told about a pause the operator made.
 */
export type FreeCallUnavailable = "off" | "unavailable";
export async function useFreeCall(env: Env, ip: string | undefined, onUnavailable?: (reason: FreeCallUnavailable) => void, limit: number = FREE_CALLS_PER_CALLER, session?: string, surface?: string, browser = false) {
  const store = ledger(env);
  if (!store || !trialsEnabled(env)) return null;
  // The operator's off-switch (lib/switches.ts): the caller gets the payment request, with the "unavailable" note.
  if (await switchedOff(env, "free")) { onUnavailable?.("off"); return null; }
  // HTTP (3 calls) and MCP (10; 25 until 21 Nov 2026) must not share one counter: a shared-IP MCP user spending 25 used to lock out every
  // HTTP trial=1 caller at that address (25 >= 3), and an HTTP trial user got only 22 MCP calls. Namespace the hash.
  const address = (surface ? `${surface}:` : "") + await callerHash(ip ?? "unknown");
  const day = utcDay();
  // If the allowance cannot be counted (storage over its daily write limit), the caller gets the payment
  // request like any unpaid call instead of a 500, and onUnavailable lets the caller say why.
  // session: the id of an MCP connection's verified token (lib/free-sessions.ts). Its calls are counted on the token
  // while this address may still admit one today, otherwise on the address; `caller` is the counter that was used.
  const taken = await (session ? store.takeSessionFreeCall(session, address, day, limit) : store.takeFreeCall(address, day, limit, undefined, browser).then((left) => ({ left, caller: address })))
    .catch((err: unknown) => { console.error(`free calls: unavailable (${err instanceof Error ? err.message : err})`); return undefined; });
  if (taken === undefined) {
    onUnavailable?.("unavailable");
    // 30 Nov 2026: the METRICS Durable Object holds this counter AND the money ledger in one instance, and a
    // free-tier daily row-write limit ("Exceeded allowed rows written in Durable Objects free tier") stopped
    // every free call for hours on 26 Nov - which also stalled the paid path - and each refused trial was
    // answered with a capacity page that then counted as a server error. A free call runs only the
    // unmetered tools (lib/capacity.ts httpFree), so an uncounted call costs requests: give it from a
    // per-isolate counter with the same per-caller limit, and let the day's total be approximate.
    const key = `${day}:${address}`;
    const used = memoryFreeCalls.get(key) ?? 0;
    if (used >= limit) return null;
    memoryFreeCalls.set(key, used + 1);
    const left = limit - used - 1;
    return { left, refund: async () => { const now = memoryFreeCalls.get(key) ?? 0; if (now > 0) memoryFreeCalls.set(key, now - 1); } };
  }
  const { left, caller } = taken;
  if (left === null) {
    // The single null return covers two very different cases (free-calls.ts:57): this caller spent its allowance,
    // or everybody hit the shared 500/day ceiling. Tell the caller which, so a capacity pause is not sold back as
    // "you used your 3 free calls" (the audit of 24 Nov 2026).
    const why = await store.freeTrialStatus(caller, day, limit, browser).catch(() => "exhausted" as const);
    if (why === "global") onUnavailable?.("off"); else markStage("free_exhausted");
    return null;
  }
  markUnpaidCall();
  // The refund must never reject: a KV write failure during a refund must not turn the caller's failed call into a
  // 500, and every caller of refund() should be able to await it without its own catch.
  return left === null ? null : { left, refund: () => store.refundFreeCall(caller, day, undefined, browser).catch((e: unknown) => console.error("free call: refund failed; reconcile", e)) };
}

/**
 * One call of the day for a signed-in ChatGPT user (lib/free-calls.ts takeDailyCall), or null when the user or the day
 * is used up. Not tied to TRIALS_ENABLED: inside ChatGPT this allowance is the whole product.
 */
export async function useDailyCall(env: Env, caller: string, perCaller: number, total: number, onUnavailable?: (reason: FreeCallUnavailable) => void) {
  const store = ledger(env);
  if (!store) { onUnavailable?.("off"); return null; }
  const hash = await callerHash(caller);
  const day = utcDay();
  const left = await store.takeDailyCall(hash, day, perCaller, total).catch((err: unknown) => { console.error(`daily calls: unavailable (${err instanceof Error ? err.message : err})`); return undefined; });
  if (left === undefined) { onUnavailable?.("unavailable"); return null; }
  if (left === null) markStage("free_exhausted"); else markUnpaidCall();
  return left === null ? null : { left, refund: () => store.refundDailyCall(hash, day).catch((e: unknown) => console.error("daily call: refund failed; reconcile", e)) };
}

/**
 * "Most cost X or less": the lowest price at least 60% of tools charge or undercut, so the sentence is true by
 * construction (10 Dec 2026: every MCP connection was told "Most cost $0.01" while 607 of 798 tools cost $0.002-0.003).
 */
const MOST_COST = (() => {
  const prices = ENDPOINTS.map((e) => Number(e.price.slice(1))).sort((a, b) => a - b);
  const at = prices[Math.ceil(prices.length * 0.6) - 1];
  return ENDPOINTS.find((e) => Number(e.price.slice(1)) === at)!.price;
})();
const MOST_COST_LINE = `Most cost ${MOST_COST} or less per successful call.`;
/** The card offer every MCP connection hears at initialize: direct checkout links tagged page_/mcp (see paymentHint). */
const MCP_CARD_OFFER = (() => {
  const ref = pageReferenceForPage("/mcp");
  const tag = (link: string) => ref ? `${link}?client_reference_id=${ref}` : link;
  const [pack] = WEB_PACKS;
  const [plan] = WEB_PLANS;
  if (!pack) return "from $1 (1,000 credits";
  return `$${pack.usdCents / 100} for ${pack.credits.toLocaleString("en-US")} credits at ${tag(pack.url)} (about ${callsAt(pack.credits, MOST_COST)} calls at ${MOST_COST}; the key is shown right after payment`
    + (plan ? `; or $${plan.usdCents / 100} a month for ${plan.credits.toLocaleString("en-US")} credits that carry over at ${tag(plan.url)}` : "");
})();

/**
 * 10 Dec 2026: a key that ran out (or ran low) was offered card links only, which an agent cannot pay by itself. Name the
 * two refills an agent can do on its own (x402 USDC, MPP) and the monthly plan that keeps this same key topped up.
 */
const selfTopUp = (origin: string, mpp: boolean) => ({
  x402: `${origin}/credits/usdc/5`,
  ...(mpp ? { mpp: `${origin}/credits/buy/5` } : {}),
  how: "GET either with this key as X-API-Key and pay the 402: the credits are added to this same key, nothing to reconfigure.",
});
const selfTopUpLine = (origin: string, mpp: boolean) => ` An agent with an x402 wallet (USDC) can top up this key itself: GET ${origin}/credits/usdc/5 with this key as X-API-Key and pay the 402${mpp ? ` (MPP clients with a Link agent wallet: ${origin}/credits/buy/5, same header)` : ""}.`;
const planForKeyLine = (keyHash: string) => {
  const [plan] = planLinks(keyHash);
  return plan ? ` To keep this key topped up automatically: ${plan.price} adds ${plan.creditsEachMonth.toLocaleString("en-US")} credits to it every month (unused credits carry over): ${plan.buy}` : "";
};

/** MCP initialize instructions: how calls are paid, so the model can plan and tell its user what to do. */
/** Where a newly bought key goes: signed-in connectors sign in again; others add a header or use the key URL. */
const keyPlacement = (origin: string, signedIn: boolean) => signedIn
  ? "then reconnect this connector and sign in with the key"
  : `and add the header "Authorization: Bearer <key>" to this server's connection settings (or, in apps that only take a URL, connect to ${origin}/mcp/k/<key>)`;

/** The tool for the common jobs, so a model does not have to read all tool descriptions to pick one. */
const PICK_BY_TASK = "Pick by task: an LLM answer, draft or chat turn → ai_chat (stronger model: ai_chat_large; OpenAI-compatible at /v1/chat/completions); embeddings → ai_embed; speech to text → transcribe; text to speech → ai_speech (up to 2,000 characters: text_to_speech); an image from a prompt → image; what is in an image → describe; current information from the web → search, news; is it safe to pay an address → check_counterparty; OFAC only → sanctions_check; token price by ticker or address → price_token (many: price_tokens); a wallet's holdings in USD → wallet_portfolio (5 chains: wallet_balances); chain state on base, eth, arb, op or polygon → <chain>_balance, _token_balance (tickers work), _tx, _receipt, _logs, _gas, _block; read a web page → extract (JavaScript sites: extract_rendered); PDF → pdf_text; company → company; FX → fx; weather by city → weather; several checks on one input in one call → pack_website_audit, pack_token_analysis, pack_wallet_profile, pack_coin_research, pack_domain_intel. Smaller servers per section: /mcp/prices, /mcp/chain, /mcp/web, /mcp/compliance, /mcp/ai, /mcp/everyday, /mcp/utilities. Three tools for the whole catalog (find a tool, read its inputs, call it): /mcp/compact.";

/** A focused MCP server (FOCUSED_SERVERS in discovery.ts) names only its own job, prices and tools. */
type FocusWording = { kinds: string; pick: string; prices?: string };

export function mcpInstructions(origin: string, hasKey: boolean, toolCount: number, agentPurchase = false, signedIn = false, focus?: FocusWording) {
  const pay = signedIn
    ? (hasKey
      ? "You are signed in with a card-credit key: each successful call spends the tool's price from its credits (1 credit = $0.001); failed calls cost nothing."
      : `You are signed in without credits: ${FREE_CALLS_PER_CALLER} free successful calls are included, on ${FREE_TOOLS_KIND} (${FREE_NOT_FOR}); failed calls never count. ${FREE_REST_PAID} After the free calls, every tool needs credits, which the user can get at ${origin}/credits before reconnecting and signing in with the key.`)
    : hasKey
    ?"This connection carries a card-credit API key: each successful call spends the tool's price from it (1 credit = $0.001); failed calls cost nothing. Balance: GET " + origin + "/credits/balance with the same header."
    : `Each caller gets ${FREE_CALLS_PER_CALLER} free successful calls, used automatically, on ${FREE_TOOLS_KIND} (${FREE_NOT_FOR}); failed calls never count. ${FREE_REST_PAID} Where the server issues a session id at initialize, keeping it counts calls per connection; otherwise calls are counted per network address, which cloud apps such as Claude and ChatGPT share between users: there, ${origin}/mcp/account gives each person their own. `
      + `After that a call returns an x402 payment request. If your client pays x402 (USDC on Base, Polygon, Arbitrum or Solana) it can pay it, or prepay once: GET ${origin}/credits/usdc/5 with x402 returns a key worth 5,000 credits for later calls. Otherwise tell your user they can buy a prepaid key by card: ${MCP_CARD_OFFER}; other packs at ${origin}/credits) ${keyPlacement(origin, signedIn)}.${agentPurchase ? ` If your client supports MPP with a Link agent wallet, it can buy a pack itself over HTTP: GET ${origin}/credits/buy/5 (or /20, /100) and pay the 402; the response carries the key (send an existing key as X-API-Key to top it up instead).` : ""}`;
  // The signed-in server has the directory tool set (mcp.ts): no generative media, no web search or news.
  if (focus) return `GlyphTools, ${toolCount} pay-per-call tools for ${focus.kinds}. ${focus.prices ?? MOST_COST_LINE} ${pay} Every tool's result shape is in its output schema. ${focus.pick}`;
  const kinds = signedIn ? DIRECTORY_KINDS : "LLM chat and embeddings, speech to text and text to speech, image generation and description, web search and news, blockchain reads, token prices, sanctions and company checks, web and PDF text, weather, time, utilities";
  return `GlyphTools: ${toolCount} pay-per-call tools: ${kinds}. ${MOST_COST_LINE} ${pay} Every tool's result shape is in its output schema. ${signedIn ? DIRECTORY_PICK : PICK_BY_TASK}`;
}

/** Server instructions for the ChatGPT plugin server: no prices, payment methods or links (ChatGPT plugin rules). */
export function directoryInstructions(toolCount: number, callsPerDay: number) {
  return `GlyphTools: ${toolCount} read-only lookups of public data: sanctions screening and company records (OFAC, LEI, SEC filings), domains, DNS and website checks, text of PDFs and feeds, software packages and repositories, public blockchain balances, transactions and token prices, currency rates, economic statistics, weather, time and public holidays. Every tool only reads or computes: nothing is bought, sent, signed or changed. Each signed-in user can make ${callsPerDay} calls a day; failed calls do not count. Every tool's result shape is in its output schema. Pick by task: is an address or a name on the OFAC list → sanctions_check; a company → company, lei_lookup, sec_filings; a domain → domain, dns_lookup; is a site up, where it redirects, its headers or its SEO → url_uptime, url_redirects, http_security_headers, seo_audit; an RSS or Atom feed → feed; a software package → package, package_audit; a repository → github_repo; a wallet's balances → wallet_balances, wallet_portfolio; a token price → price_token; a transaction → eth_tx, base_tx; currency conversion → fx; weather by city → weather; the time in a zone → time.`;
}// What the signed-in directory servers offer (mcp.ts leaves out generative media and the Brave search tools there).
const DIRECTORY_KINDS = "LLM chat and embeddings, speech to text, image description, blockchain reads, token prices, sanctions and company checks, web and PDF text, weather, time and utilities";
// The task guide without the tools the signed-in servers leave out and without other server addresses.
const DIRECTORY_PICK = PICK_BY_TASK.replace(" (stronger model: ai_chat_large; OpenAI-compatible at /v1/chat/completions)", " (stronger model: ai_chat_large)")
  .replace("; text to speech → ai_speech (up to 2,000 characters: text_to_speech)", "").replace("; an image from a prompt → image", "").replace("; current information from the web → search, news", "").replace(/ Smaller servers per section:.*$/, "");

/** What an agent should relay to its user when its MCP client cannot pay with x402. */
export function paymentHint(origin: string, price: string, signedIn = false, cardReady = false, keyPerCall = price, inFreeCalls = true) {
  // People reach this through an assistant (Claude, ChatGPT) with no USDC wallet: 12 of them ran out of free
  // MCP calls on 22 Oct and none bought, so the card checkout is offered as one link the assistant can show.
  // A key may pay LESS than the public price (many tools cost 1 credit with a key): quote the pack's value at the
  // price the key actually pays, or an agent understates a $1 pack by up to 10x to the human who must approve it.
  const [starter] = WEB_PACKS;
  // 10 Dec 2026: MCP is where most callers run out of free calls (about 30 a day). Its checkout links carry
  // page_/mcp so /credits/claim can attribute the sale, and the reply names the monthly plan too.
  const mcpRef = pageReferenceForPage("/mcp");
  const tagged = (link: string) => mcpRef ? `${link}?client_reference_id=${mcpRef}` : link;
  const [plan] = WEB_PLANS;
  const planWords = plan ? `, or $${plan.usdCents / 100} a month for ${plan.credits.toLocaleString("en-US")} credits that carry over at ${tagged(plan.url)}` : "";
  const card = cardReady
    ? `pay $${starter.usdCents / 100} by card in one step at ${tagged(starter.url)} (Stripe; ${starter.credits.toLocaleString("en-US")} credits, about ${callsAt(starter.credits, keyPerCall)} calls at ${keyPerCall} with a key; the key is shown right after payment${planWords}; other packs at ${origin}/credits) ${keyPlacement(origin, signedIn)}`
    : `buy a prepaid key by card at ${origin}/credits (from $1 = 1,000 credits, about ${callsAt(1000, keyPerCall)} calls at ${keyPerCall} with a key) ${keyPlacement(origin, signedIn)}`;
  return `PAYMENT NEEDED (${price} per successful call; failed calls are free). If your client cannot pay with x402 (USDC), tell your user: `
    + `${card}, and retry. A client with an x402 wallet can instead settle each MCP call directly, or prepay a key in one paid HTTP request (no checkout page: x402 wallets at ${origin}/credits/usdc/1, MPP wallets at ${origin}/credits/buy/1) and retry with that key. The key works for every tool on this server; a client that can only fetch a URL adds it as &api_key=adt_… to the tool URL.`
    // Cloud apps (Claude, ChatGPT) reach /mcp from shared addresses, so the per-address free calls may
    // already be used by someone else; signing in gives this person their own allowance.
    + (!inFreeCalls ? ` This tool is not in the free calls: they run ${FREE_TOOLS_KIND}, ${FREE_NOT_FOR}.`
      : signedIn ? "" : ` In Claude, ChatGPT or another app that connects from the cloud, the free calls are shared with everyone behind the same address; connect to ${origin}/mcp/account instead and continue without a key to get your own ${FREE_CALLS_PER_CALLER} free calls (they run ${FREE_TOOLS_KIND}).`);
}

/** MCP: wraps a tool handler so a call with an API key spends credits; isError results are refunded. */
export function creditCharger(env: Env, key: string, price: string, origin: string, directory = false, freeEligible = false, freeExcluded = false) {
  return async <R extends { isError?: boolean; content?: unknown[] }>(run: () => Promise<R>): Promise<R | { isError: true; content: { type: "text"; text: string }[] }> => {
    const store = ledger(env);
    const fail = (text: string) => ({ isError: true as const, content: [{ type: "text" as const, text }] });
    if (!store) return fail("credits are unavailable right now; not charged");
    const keyHash = await hashCreditKey(key);
    if (isReviewKey(env, keyHash)) {
      const call = await takeReviewCall(env, keyHash, price, freeExcluded);
      if (typeof call === "string") return fail(reviewRefusal(call));
      let reviewed: R;
      markUnpaidCall();
      try { reviewed = await run(); } catch (err) { await call.refund(); throw err; }
      if (reviewed.isError) await call.refund();
      return reviewed;
    }
    const micros = priceMicros(price);
    const operationId = crypto.randomUUID();
    const spent = await spendWithPlans(env, store, keyHash, micros, freeEligible ? utcMonth() : undefined, operationId).catch((e: unknown) => { console.error("credits: spend outcome unknown", operationId, e); return null; });
    if (!spent) return fail(`Credit charge status is unknown; contact ${SUPPORT_EMAIL} with operation ID ${operationId} before retrying.`);
    if (spent.ok && spent.free) {
      // One of a free key's monthly calls: nothing is spent, and a failed call gives it back.
      const giveBack = () => store.refundCredits(keyHash, 0, true).catch((e: unknown) => console.error("free key: giving a call back failed", keyHash.slice(0, 12), e));
      let free: R;
      markUnpaidCall();
      try { free = await run(); } catch (err) { await giveBack(); throw err; }
      if (free.isError) await giveBack();
      return free;
    }
    // The ChatGPT plugin server may not link to checkout: say the tool is not available on the current balance.
    if (!spent.ok && directory) return fail(spent.reason === "unknown_key"
      ? "this account's credits could not be found; sign in again. Nothing was charged."
      : `not enough credits on this account (${creditsFromMicros(spent.balanceMicros)} left, this call needs ${creditsFromMicros(micros)}), so this tool is not available on the current balance. Nothing was charged.`);
    if (!spent.ok) return fail(spent.reason === "unknown_key"
      ? `unknown API key; not charged. Buy credits at ${origin}/credits`
      : `not enough credits (${creditsFromMicros(spent.balanceMicros)} left, this call costs ${creditsFromMicros(micros)}); not charged. Tell your user to top up this same key by card, with nothing to reconfigure: ${topUpLinks(keyHash).map((l) => `${l.price} (${l.credits.toLocaleString("en-US")} credits): ${l.buy}`).join(" · ")}.${selfTopUpLine(origin, mppEnabled(env))}${planForKeyLine(keyHash)}`);
    let result: R;
    const refund = async () => {
      try { await store.finishCreditCall(operationId, "failed"); return true; }
      catch (e) { console.error("credits: refund outcome unknown", operationId, e); return false; }
    };
    const uncertain = `Refund status is unknown; contact ${SUPPORT_EMAIL} with operation ID ${operationId}.`;
    try { result = await run(); } catch (err) { if (!await refund()) return fail(`Tool failed. ${uncertain}`); throw err; }
    if (result.isError) {
      if (!await refund()) return { ...result, content: [...(result.content ?? []), { type: "text", text: uncertain }] };
    }
    else {
      try { await store.finishCreditCall(operationId, "succeeded"); }
      catch (e) { console.error("credits: successful call needs reconciliation", operationId, e); }
    }
    if (!result.isError && crossedLow(spent.balanceMicros + micros, spent.balanceMicros)) {
      // Said once, on the call that crosses the line, so the agent can warn its user before calls stop.
      const links = topUpLinks(keyHash).map((l) => `${l.price}: ${l.buy}`).join(" · ");
      return { ...result, content: [...(result.content ?? []), { type: "text", text: `Credits running low: ${creditsFromMicros(spent.balanceMicros)} left on this key. Tell your user they can top up the same key by card (nothing to reconfigure): ${links}.${selfTopUpLine(origin, mppEnabled(env))}${planForKeyLine(keyHash)}` }] };
    }
    return result;
  };
}
