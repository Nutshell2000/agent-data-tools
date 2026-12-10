// Agent monthly plan routes: GET /plan/chain, /plan/read, /plan/kyb, /plan/weather, /plan/memory.
// Each answers 402 with a monthly subscription offer (Stripe checkout). Paying through Stripe grants
// credits to a key via the existing credit ledger (lib/credits.ts issueCredits with plan info, and the
// Stripe webhook at POST /credits/webhook/stripe grants renewals). One key pays every tool.
// These are catalog doors: x402 directories and Bazaar crawlers can list them as subscription doors.
// No USDC is charged here — the payment goes to Stripe by card; the credits pay per-call tools.
// Disabled when STRIPE_READ_KEY is unset (no way to verify or grant a subscription).

import type { Context } from "hono";
import { Hono, type MiddlewareHandler } from "hono";
import { type Env } from "../lib/env";
import { AGENT_PLANS, MONTHLY_PLANS, callsPerMonth, planUrl } from "../lib/agent-plans";
import { WEB_PLANS } from "../lib/credits";

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

type C = Context<{ Bindings: Env }>;

const cardReady = (env: Env) => Boolean(env.STRIPE_READ_KEY);

/** The 402 body an agent reads when it asks for a monthly plan without paying. */
function planRefusal(origin: string, plan: (typeof AGENT_PLANS)[number], stepIndex: number): Record<string, unknown> {
  const step = MONTHLY_PLANS[stepIndex]!;
  const calls = callsPerMonth(step.credits, plan.pricePerCall);
  const buyUrl = planUrl(step, `agent-plan-${plan.id}`);
  return {
    error: "payment required",
    what: `Subscribe to ${plan.name}: $${step.usdCents / 100} a month, ${step.credits.toLocaleString("en-US")} credits added to your API key every month, ${calls.toLocaleString("en-US")} ${plan.unit} at ${plan.pricePerCall} each.`,
    plan: {
      name: plan.name,
      vertical: plan.vertical,
      pricePerMonth: `$${step.usdCents / 100}`,
      creditsPerMonth: step.credits,
      callsPerMonth: calls,
      unit: plan.unit,
      pricePerCall: plan.pricePerCall,
      cover: plan.cover(step.credits),
    },
    buy: buyUrl,
    pay: "Stripe card checkout (monthly subscription). Open the buy URL in a browser; Stripe returns you to /credits/claim where your API key is shown. The same key works on every tool. Cancel any time at the Stripe customer portal link on the claim page.",
    tools: plan.tools,
    description: plan.description,
    limits: plan.limits,
    otherPlans: MONTHLY_PLANS.map((p) => ({ name: p.name, price: `$${p.usdCents / 100} a month`, credits: p.credits, buy: planUrl(p, `agent-plan-${plan.id}`) })),
    freeExample: `Add sample=1 to any tool URL for a free static example of its output; ${WEB_PLANS.length ? `or pay $${WEB_PLANS[0].usdCents / 100} a month for a plan that covers every tool` : ""}`,
  };
}

/** A 402 JSON response with the monthly subscription offer. */
function refusal(c: C, plan: (typeof AGENT_PLANS)[number], stepIndex: number) {
  const origin = new URL(c.req.url).origin;
  const body = planRefusal(origin, plan, stepIndex);
  const step = MONTHLY_PLANS[stepIndex]!;
  const priceStr = step.usdCents / 100 === 1 ? "$1.00" : `$${step.usdCents / 100}.00`;
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "payment-required": `scheme="exact", name="${esc(plan.name)}", description="${esc(plan.tagline)}", price="${priceStr}", currency="USD", payTo="stripe:subscription", network="stripe", maxAmountRequired="${priceStr}", resource="${c.req.path}"`,
    "www-authenticate": `Payment scheme="stripe:subscription", name="${esc(plan.name)}", description="${esc(plan.tagline)}", price="${priceStr}", currency="USD"`,
  });
  return new Response(JSON.stringify(body), { status: 402, headers });
}

export const agentPlans = new Hono<{ Bindings: Env }>();

for (const plan of AGENT_PLANS) {
  const stepIndex = 0; // Starter plan is the entry point for every vertical
  agentPlans.get(`/plan/${plan.vertical}`, (c) => {
    if (!cardReady(c.env)) {
      return c.json({ error: "Monthly plans are being set up; pay per call with x402 meanwhile, or buy credits by card at /credits. Not charged." }, 503);
    }
    return refusal(c, plan, stepIndex);
  });
}
