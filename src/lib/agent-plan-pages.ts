// Agent monthly plan product pages: one page per vertical, written for an agent developer
// deciding in ten seconds. What it does, the monthly plans and calls-per-month, code samples,
// and how to buy. Prices and call counts are computed from the plan constants, never typed,
// so a price change cannot leave a wrong number on a page.
import { AGENT_PLANS, findAgentPlan, MONTHLY_PLANS, callsPerMonth, planUrl } from "./agent-plans";
import { PLAN_LADDER } from "./credits";
import { COMPANY_FOOTER } from "./legal";

const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

const STYLE = `:root{--bg:#fff;--fg:#16181d;--muted:#5b616b;--card:#f5f6f8;--line:#e2e5ea;--accent:#0b57d0;--accent-fg:#fff;--ok:#0b6e4f;--grad:linear-gradient(100deg,#4f46e5,#0f766e)}@media (prefers-color-scheme:dark){:root{--bg:#111316;--fg:#e9ebee;--muted:#a2a8b0;--card:#1a1d22;--line:#2b3037;--accent:#8ab4f8;--accent-fg:#0b1a33;--ok:#5fd0a5}}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}main{max-width:820px;margin:0 auto;padding:28px 16px 56px}nav.crumbs{color:var(--muted);font-size:.9rem;margin-bottom:18px}h1{font-size:2.1rem;line-height:1.15;margin:0 0 10px;letter-spacing:-.01em}.tag{font-size:1.15rem;color:var(--muted);margin:0 0 18px}h2{font-size:1.25rem;margin:38px 0 10px}h3{font-size:1rem;margin:18px 0 4px}p{margin:8px 0}a{color:var(--accent)}ul.points{list-style:none;padding:0;margin:0 0 8px}ul.points li{padding:5px 0 5px 26px;position:relative}ul.points li::before{content:"\\2713";position:absolute;left:2px;color:var(--ok);font-weight:700}.actions{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 6px}.btn{display:inline-block;padding:11px 18px;border-radius:8px;border:1px solid var(--line);color:var(--fg);text-decoration:none;font-weight:600}.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}pre{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px;overflow:auto;font-size:.85rem;line-height:1.5;margin:6px 0 14px}code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:12px 0}.plan{border:1px solid var(--line);border-radius:10px;padding:14px;background:var(--card)}.plan.lead{border-color:var(--accent)}.plan b{display:block;font-size:1.15rem}.plan span{display:block;color:var(--muted);margin:2px 0 10px}.plan a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--accent);font-weight:650;color:var(--fg);background:var(--card)}.plan.lead a{background:var(--grad);border:0;color:#fff}.small{color:var(--muted);font-size:.9rem}table{border-collapse:collapse;width:100%;font-size:.93rem}td,th{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left}footer{margin-top:40px;color:var(--muted);font-size:.9rem}`;

const starter = MONTHLY_PLANS[0]!;

/** The HTML page for one agent vertical's monthly plan. */
export function agentPlanPage(plan: (typeof AGENT_PLANS)[number], origin: string): string {
  const calls = callsPerMonth(starter.credits, plan.pricePerCall);
  const buyUrl = planUrl(starter, `agent-page-${plan.id}`);
  const url = `${origin}/plan/${plan.vertical}`;
  const title = `${plan.name}: Monthly API plan for agents`;
  const description = `${plan.tagline} ${calls.toLocaleString("en-US")} ${plan.unit} a month on the $${starter.usdCents / 100} Starter plan at ${plan.pricePerCall} per ${plan.unit.slice(0, -1)}. Failed calls are never charged.`.slice(0, 300);
  const samples = [
    [`curl`, `curl -H "Authorization: Bearer $API_KEY" "${origin}${plan.tools[0]}?${sampleParam(plan)}"`],
    [`Python`, `import os, requests\nr = requests.get("${origin}${plan.tools[0]}", params={${sampleParam(plan).replace(/=.*?$/, "...")}}, headers={"Authorization": f"Bearer {os.environ['API_KEY']}"})\nprint(r.json())`],
    [`Node.js`, `const r = await fetch("${origin}${plan.tools[0]}?${sampleParam(plan)}", {headers: {Authorization: \`Bearer \${process.env.API_KEY}\`}});\nconsole.log(await r.json());`],
  ];
  const ld = {
    "@context": "https://schema.org", "@type": "WebAPI", name: plan.name, description: plan.tagline, url,
    provider: { "@type": "Organization", name: "Glyphcall", url: origin },
    offers: MONTHLY_PLANS.map((p) => ({ "@type": "Offer", name: p.name, price: (p.usdCents / 100).toFixed(2), priceCurrency: "USD", url: planUrl(p, `agent-page-${plan.id}`) })),
  };
  const toolsHtml = plan.tools.map((t) => `<li><code>${esc(t)}</code> · ${esc(plan.pricePerCall)} a call</li>`).join("");
  const plansHtml = MONTHLY_PLANS.map((p, i) => {
    const c = callsPerMonth(p.credits, plan.pricePerCall);
    const lead = i === 0;
    return `<div class="plan${lead ? " lead" : ""}"><b>${esc(p.name)}</b><span>$${p.usdCents / 100} a month · ${c.toLocaleString("en-US")} ${esc(plan.unit)} at ${esc(plan.pricePerCall)} each<span style="font-weight:normal">, unused credits carry over</span></span><a href="${esc(planUrl(p, `agent-page-${plan.id}`))}">${lead ? "Start plan" : "Buy"}</a></div>`;
  }).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(url)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(origin)}/og.png"><link rel="icon" href="/favicon.ico"><script type="application/ld+json">${jsonLd(ld)}</script><style>${STYLE}</style></head><body><main><nav class="crumbs"><a href="/">Glyphcall</a> · <a href="/credits">Credits and plans</a></nav><h1>${esc(plan.name)}</h1><p class="tag">${esc(plan.tagline)}</p><ul class="points">${plan.description.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><div class="actions"><a class="btn primary" href="#pricing">Plans from $${esc(starter.usdCents / 100)} a month</a><a class="btn" href="${esc(`${plan.tools[0]}?sample=1`)}">Sample answer (JSON)</a></div><h2 id="pricing">Monthly plans</h2><p>One API key, paid by card through Stripe. ${esc(plan.pricePerCall)} per successful ${plan.unit.slice(0, -1)} with a key; failed calls cost nothing. A plan adds its credits each month when the payment succeeds; unused credits carry over, and you can cancel any time.</p><div class="plans">${plansHtml}</div><p class="small">Pay by card, Apple Pay, Google Pay or Link through Stripe - we never see your card number. Your key appears on the page right after payment, works on every tool, and needs no account. Manage or cancel your plan in Stripe's customer portal.</p><h2>One request</h2><pre><code>${esc(samples[0][1])}</code></pre><h3>Python</h3><pre><code>${esc(samples[1][1])}</code></pre><h3>Node.js</h3><pre><code>${esc(samples[2][1])}</code></pre><h2>Tools on this plan</h2><ul>${toolsHtml}</ul><h2>What it does not do</h2><ul>${plan.limits.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><h2>Questions</h2><dl><dt>Do I need an account?</dt><dd>No. Pay by card and you come back with an API key. Save the key, or connect it to a free Glyphcall account to use it on your other devices.</dd><dt>Can I cancel?</dt><dd>Yes, any time, in Stripe's customer portal with the e-mail you paid with. Balance already added stays yours.</dd><dt>What happens to unused credits?</dt><dd>They carry over to the next month. Nothing is lost.</dd><dt>Can I mix tools?</dt><dd>Yes. One key pays every tool in the catalog, so chain reads, page reads, company checks and weather calls all draw from the same balance.</dd></dl><h2>For AI agents</h2><p>The same tool is on the MCP server <code>${esc(origin)}/mcp</code> (the first 3 successful calls are free), and an agent with a wallet can pay per call in USDC: the tool URL answers <code>402 Payment Required</code> with x402 and MPP terms. Reference: <a href="${esc(`/plan/${plan.vertical}`)}">plan page</a> · <a href="${esc(origin)}/openapi.json">OpenAPI</a> · <a href="${esc(origin)}/llms.txt">docs for agents</a>.</p><footer>${COMPANY_FOOTER} · <a href="${esc("/credits")}">All plans</a> · <a href="${esc("/tools")}">All tools</a></footer></main></body></html>`;
}

/** A query string for a sample call on one of this plan's tools. */
function sampleParam(plan: (typeof AGENT_PLANS)[number]): string {
  switch (plan.vertical) {
    case "chain": return "address=0x4200000000000000000000000000000000000006";
    case "read": return "url=https://www.iana.org/help/example-domains";
    case "kyb": return "vat=SE556667448501";
    case "weather": return "city=Stockholm";
    case "memory": return "namespace=default&q=invoice";
    default: return "";
  }
}

/** All agent plan pages as slug → page function, for registration in index.ts. */
export const AGENT_PLAN_PAGES: readonly { slug: string; plan: (typeof AGENT_PLANS)[number] }[] = AGENT_PLANS.map((p) => ({ slug: `plan-${p.vertical}`, plan: p }));

export const agentPlanSlugs = () => AGENT_PLAN_PAGES.map((p) => `/${p.slug}`);

export const agentPlanBySlug = (slug: string) => AGENT_PLAN_PAGES.find((p) => p.slug === slug)?.plan;
