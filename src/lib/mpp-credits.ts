// Credit packs bought by the agent itself with MPP (Machine Payments Protocol, Stripe and Tempo): an agent
// holding a Shared Payment Token from a Link agent wallet pays a pack by card with no checkout page and gets
// the API key in the response. Card charges have a $0.50 minimum, so MPP sells packs, never single calls.
// Off until the owner sets STRIPE_MPP_KEY (restricted: PaymentIntents write) and STRIPE_PROFILE_ID.
import type { Context } from "hono";
import { Mppx, stripe } from "mppx/server";
import { Receipt } from "mppx";
import type { Env } from "./env";
import { CREDIT_PACKS, apiKeyFrom, creditsFromMicros, hashCreditKey, newCreditKey } from "./credits";
import { paymentInfo } from "./payment-info";
import { declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { builderCodeExtension } from "./bazaar-extension";

type C = Context<{ Bindings: Env }>;

/** The challenge-binding secret, derived from the Stripe key as Stripe's MPP guide does. */
async function challengeSecret(stripeKey: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(stripeKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("mpp-challenge-signing")));
  return [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const mppEnabled = (env: Env) => Boolean(env.STRIPE_MPP_KEY && env.STRIPE_PROFILE_ID);

/**
 * OpenAPI entries for the MPP credit packs, so MPP directories (MPPScan, mpp.dev) can list them: each GET answers
 * 402 with a WWW-Authenticate Payment challenge (Stripe card, charge intent). Only x402-free MPP routes are added
 * here; x402 tooling (402 Index, x402scan) reads x-payment-info.protocols and skips entries without x402.
 */
export function mppCreditOpenApiPaths() {
  return Object.fromEntries(CREDIT_PACKS.map((p) => {
    const usd = p.usdCents / 100;
    return [`/credits/buy/${usd}`, {
      get: {
        operationId: `buy-credits-${usd}`,
        summary: `Buy ${p.credits.toLocaleString("en-US")} prepaid tool credits for $${usd} (card, MPP)`,
        description: `An agent pays $${usd} by card through MPP (Stripe, Link agent wallet) and gets an API key worth ${p.credits.toLocaleString("en-US")} credits (1 credit = $0.001) in the response, with no checkout page. The key pays any of the service's tools over HTTP (Authorization: Bearer <key>) or MCP (/mcp/k/<key>); most tools cost 10 credits ($0.01) per call, everyday lookups 2, and failed calls cost nothing. To add credits to a key you already hold, send it as X-API-Key.`,
        tags: ["credits"],
        "x-payment-info": paymentInfo({ amount: usd.toFixed(2) }, [{ mpp: { method: "stripe", intent: "charge", currency: "usd" } }], false),
        parameters: [{ name: "X-API-Key", in: "header", required: false, description: "Optional existing adt_ key to top up instead of creating a new one", schema: { type: "string", pattern: "^adt_[A-Za-z0-9_-]{20,}$" } }],
        extensions: {
          ...declareDiscoveryExtension({ input: {}, inputSchema: { properties: {} }, output: { example: { apiKey: "adt_...", creditsAdded: p.credits, balanceCredits: p.credits, toppedUp: false, use: "Send the key as Authorization: Bearer <key>" } } }),
          ...builderCodeExtension(),
        },
        responses: {
          "200": {
            description: "Credits issued; the new key is shown only in this response",
            content: { "application/json": { schema: { type: "object", properties: {
              apiKey: { type: "string", description: "New adt_ key (absent on a top-up)" },
              mcpUrl: { type: "string", description: "MCP connector URL with the key embedded" },
              creditsAdded: { type: "integer" }, balanceCredits: { type: "integer" },
              toppedUp: { type: "boolean" }, use: { type: "string" },
            } } } },
          },
          "402": { description: "Payment Required (MPP: WWW-Authenticate: Payment, method stripe, intent charge)" },
        },
      },
    }];
  }));
}

export async function buyCreditsWithMpp(c: C) {
  c.header("Cache-Control", "no-store");
  const usd = Number(c.req.param("usd"));
  const pack = CREDIT_PACKS.find((p) => p.usdCents === usd * 100);
  if (!pack) return c.json({ error: `unknown pack; use one of: ${CREDIT_PACKS.map((p) => `/credits/buy/${p.usdCents / 100}`).join(", ")}` }, 404);
  const store = c.env.METRICS?.get(c.env.METRICS.idFromName("credits"));
  if (!mppEnabled(c.env) || !store) {
    return c.json({ error: `Agent card payments (MPP) are not switched on yet. Buy this pack by card at ${new URL(c.req.url).origin}/credits instead. Not charged.` }, 503);
  }
  // An agent that already holds a key names it in X-API-Key (Authorization carries the MPP credential):
  // the pack then tops up that key, so its connections keep working. Unknown keys are refused before
  // any charge rather than silently creating a second key.
  const existing = apiKeyFrom((n) => c.req.header(n));
  const topUpHash = existing ? await hashCreditKey(existing) : undefined;
  // The card is charged before the credits are written, so a credential is only taken while the credit store answers
  // (it can be out of its daily Durable Object quota). Asking for the challenge needs no store.
  const paying = /^Payment\s/i.test(c.req.header("authorization") ?? "");
  let known: unknown;
  try {
    known = topUpHash || paying ? await store.creditBalance(topUpHash ?? "health-check") : null;
  } catch (e) {
    console.error("mpp credits: credit store unavailable before charge", e);
    return c.json({ error: "Credit storage is unavailable right now. Not charged; try again in a few minutes." }, 503, { "Retry-After": "300" });
  }
  if (topUpHash && !known) return c.json({ error: "unknown API key in X-API-Key; remove it to buy a new key. Not charged." }, 401);
  const secretKey = c.env.STRIPE_MPP_KEY!;
  const mppx = Mppx.create({
    methods: [stripe.charge({ secretKey, networkId: c.env.STRIPE_PROFILE_ID!, currency: "usd", decimals: 2, paymentMethodTypes: ["card"] })],
    secretKey: await challengeSecret(secretKey),
    realm: new URL(c.req.url).host,
  });
  const result = await mppx.stripe.charge({
    // The Stripe profile that receives the card payment; MPP directories expect a recipient in every challenge.
    recipient: c.env.STRIPE_PROFILE_ID!,
    amount: (pack.usdCents / 100).toFixed(2),
    description: `${pack.credits.toLocaleString("en-US")} GlyphTools credits (1 credit = $0.001)`,
    metadata: { adt_credits: String(pack.credits) },
  })(c.req.raw);
  if (result.status === 402) return result.challenge as Response;
  // The PaymentIntent id makes the grant idempotent: a replayed credential returns the same key.
  const reference = Receipt.fromResponse(result.withReceipt(new Response(null)) as Response).reference;
  // Charged but not yet written: the grant is idempotent on the PaymentIntent, and mppx charges Stripe with an
  // idempotency key of challenge and token, so repeating the same request with the same credential gets the credits
  // without a second charge.
  const unsaved = (e: unknown) => {
    console.error(`mpp credits: charged ${reference} but the grant could not be written; the buyer was told to retry`, e);
    return c.json({ error: `Your card payment (${reference}) went through but the credits could not be saved yet. Repeat this exact request with the same payment credential within a few minutes to receive them; you will not be charged again. If that fails, write to the support address on /credits with this reference.` }, 503, { "Retry-After": "30" });
  };
  if (topUpHash) {
    let added;
    try { added = await store.issueCredits({ sessionId: `mpp:${reference}`, credits: pack.credits, key: null, keyHash: topUpHash }); } catch (e) { return unsaved(e); }
    return result.withReceipt(Response.json({
      toppedUp: true, creditsAdded: added.credits, balanceCredits: creditsFromMicros(added.balanceMicros),
      use: "Added to the key you sent in X-API-Key; keep using it.",
    }, { headers: { "Cache-Control": "no-store" } })) as Response;
  }
  const key = newCreditKey();
  let issued;
  try { issued = await store.issueCredits({ sessionId: `mpp:${reference}`, credits: pack.credits, key, keyHash: await hashCreditKey(key) }); } catch (e) { return unsaved(e); }
  return result.withReceipt(Response.json({
    apiKey: issued.key,
    mcpUrl: `${new URL(c.req.url).origin}/mcp/k/${issued.key}`,
    creditsAdded: issued.credits,
    balanceCredits: creditsFromMicros(issued.balanceMicros),
    use: "Send the key as Authorization: Bearer <key> (or X-API-Key) on any tool call or MCP connection. Save it: it is shown in this response only.",
  }, { headers: { "Cache-Control": "no-store" } })) as Response;
}
