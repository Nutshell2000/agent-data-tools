// One indexable page per tool at /tools/<slug>. The tool URLs themselves answer 402, which search engines do
// not index, so before these pages Google saw only the homepage. Each page says what the tool does, its inputs,
// a request and an example result, and the ways in (free calls, card credits, MCP, x402/MPP).
import { freeEligible } from "./capacity";
import { FREE_NOT_FOR, FREE_REST_PAID, FREE_TOOLS_KIND } from "./free-calls";
import { ENDPOINTS, SERVICE_NAME, toolSlug, type Endpoint } from "../endpoints";
import { TOOL_COUNT } from "../endpoints";
import { categoryOf, exampleQuery } from "../discovery";
import { FREE_CALLS_PER_CALLER, FREE_HTTP_CALLS_PER_CALLER } from "./free-calls";
import { CAPACITY_LIMITED } from "./capacity";
import { TOOL_SEO } from "./tool-seo";
import { keyOfferNumbers } from "./key-prices";
import { WEB_PACKS, WEB_PLANS, callsAt, pageReferenceForPage, paymentLinkForTool } from "./credits";
// 10 Dec 2026: nearly every checkout click became a sale while few reached checkout, so the main button goes straight
// to the $1 pack with this request attached (as the browser 402 page does); /credits stays one click away for the rest.
const FIRST_PACK = WEB_PACKS[0];
import { TRY_FORM_CSS, tryForm } from "./try-form";
import { GUIDE_FOR_TOOL } from "../guides/task-guides";
import { COMPANY_FOOTER } from "./legal";
import { lastmodOf } from "./page-lastmod";
import { PRODUCT_FOR_TOOL } from "./product-pages";
import { ENTRY_OF } from "../routes/entry-paths";
import { REGISTER_BASE, REGISTER_FOR_TOOL } from "./register-pages";
import { breadcrumbs, metaDescription, seoTitle } from "./seo-text";
import { chainCloneOf } from "./tool-clones";
// Orthogonal (4 Dec 2026): the API host the OpenAPI document names, which every tool page origin also serves.
const API_ORIGIN = "https://api.glyphcall.com";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const BY_SLUG = new Map(ENDPOINTS.map((e) => [toolSlug(e.path), e as Endpoint]));
export const toolBySlug = (slug: string) => BY_SLUG.get(slug);

/** Inline JSON for a <script type="application/ld+json"> block: "<" escaped so the data cannot close the tag. */
const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/**
 * Tool pages a person may land on from a search for the job, with the free page for people that does it by hand
 * (21 Nov 2026: Search Console shows /tools/vat-validate for "vies vat validation"). Shown at the top, above the API.
 */
const PEOPLE_PAGE: Record<string, readonly [path: string, label: string]> = {
  "/vat/validate": ["/vat-number-check", "Check a VAT number by hand: free VIES checker"],
};

/** The paid way in, one line right under the heading of every tool page while card payments can issue keys. */
// 10 Dec 2026: the tool page is where buyers land from search; it sold only the $1 pack and never named a monthly plan.
const FIRST_PLAN = WEB_PLANS[0];
const PLAN_WORDS = FIRST_PLAN ? `$${FIRST_PLAN.usdCents / 100} a month for ${FIRST_PLAN.credits.toLocaleString("en-US")} credits that carry over` : "";
export const TOOL_PAGE_PAID_LINE = FIRST_PLAN
  ? `No account. Pay by card from $1, or ${PLAN_WORDS}. Your key appears right after payment.`
  : "No account. Pay by card from $1 and your key appears right after payment.";

/**
 * `brand` is the public brand (lib/public-brand.ts) on the people's pages; the service name elsewhere. `cardReady`: card
 * packs can be bought and their keys issued (STRIPE_READ_KEY is set, as for the homepage and /credits); only then does
 * the page show the paid line above the fold. Every /tools/<slug> page is a paid API tool: the free tools that run in
 * the browser have their own pages and never come through here.
 */
export function toolDocPage(e: Endpoint, origin: string, freeCalls: boolean, live?: { result: unknown; at: string }, cappedTry?: string, brand: string = SERVICE_NAME, cardReady = false): string {
  const slug = toolSlug(e.path);
  const url = `${origin}/tools/${slug}`;
  // An entry path is a second name for a tool: its page tells search engines the tool's own page is the original.
  const canonical = Object.hasOwn(ENTRY_OF, e.path) ? `${origin}/tools/${toolSlug(ENTRY_OF[e.path])}` : url;
  // A per-chain copy of another network's page (lib/tool-clones.ts) stays reachable but out of the index.
  const cloneOf = Object.hasOwn(ENTRY_OF, e.path) ? undefined : chainCloneOf(e.path);
  const keyOffer = keyOfferNumbers(e.path, e.price);
  const query = exampleQuery(e);
  const buyCredits = `/credits?back=${encodeURIComponent(`${e.path}?${query}`)}`;
  const request = `${origin}${e.path}?${query}`;
  const mcpName = e.path.slice(1).replace(/[/-]/g, "_");
  // The day this page's content last changed (git-derived, the same value the sitemap carries). A buyer reads it as
  // a freshness signal on a data catalogue; it is never guessed, so a page with no entry shows nothing.
  const updated = lastmodOf(`/tools/${slug}`);
  // A live answer (lib/live-pages.ts) replaces the static example for tools whose example has a current answer.
  const example = JSON.stringify(live ? live.result : e.outputExample, null, 2);
  const liveAt = live ? `${live.at.slice(0, 10)} ${live.at.slice(11, 16)} UTC` : "";
  const shown = example.length > 4000 ? `${example.slice(0, 4000)}\n…` : example;
  const seo = TOOL_SEO[e.path];
  const heading = seo?.title ?? e.summary;
  // 21 Nov 2026 (SEO audit): at most 60 characters with the public brand; the price is on the page, not in the title.
  const title = seoTitle(seo ? [seo.title] : [`${e.summary} API`, e.summary], brand);
  // An entry path shares its tool's description: its page says it is the other address, so the two do not repeat.
  const description = seo?.description && !Object.hasOwn(ENTRY_OF, e.path) ? metaDescription(seo.description) : metaDescription(Object.hasOwn(ENTRY_OF, e.path) ? `${e.summary}, also at /tools/${toolSlug(ENTRY_OF[e.path])}. ${e.description}` : e.description);
  const payAnswer = `Each successful call costs ${e.price}; failed calls are not charged. ${cappedTry ? `A browser can try it free on this page (at most 2 pages a read, ${FREE_HTTP_CALLS_PER_CALLER} tries); through an MCP client the first ${FREE_CALLS_PER_CALLER} calls are free. Then` : freeCalls ? `The first ${FREE_HTTP_CALLS_PER_CALLER} calls are free (${FREE_CALLS_PER_CALLER} through an MCP client). Then` : freeEligible(e.path) ? `Over HTTP this tool is paid from the first call; through an MCP client the first ${FREE_CALLS_PER_CALLER} calls are free. Then` : `This tool is not in the free calls (they run ${FREE_TOOLS_KIND}); from the first call`} pay with card credits (from $1${FIRST_PLAN ? `, or ${PLAN_WORDS}` : ""}; the key goes in an Authorization header or, for clients that can only fetch a URL, as api_key= in the URL) or per call in USDC over x402 or MPP. No account is needed.`;
  const faq: [string, string][] = seo ? [...seo.faq, ["How do I pay?", payAnswer]] : [];
  const category = categoryOf(e.path);
  const related = ENDPOINTS.filter((o) => o.path !== e.path && categoryOf(o.path) === category).slice(0, 12);
  const params = Object.entries(e.params).filter(([name]) => name !== "only");
  const amount = e.price.replace(/^\$/, "");
  const ld = {
    "@context": "https://schema.org",
    "@type": "WebAPI",
    name: `${e.summary} (${brand})`,
    description: e.description,
    url,
    documentation: url,
    provider: { "@type": "Organization", name: brand, url: origin },
    offers: { "@type": "Offer", price: amount, priceCurrency: "USD", description: `${e.price} per successful call; failed calls are not charged` },
    ...(updated ? { dateModified: updated } : {}),
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">${cloneOf ? `
<meta name="robots" content="noindex, follow">` : ""}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(origin)}/og.png">
<link rel="icon" href="/favicon.ico">
<script type="application/ld+json">${jsonLd(ld)}</script>
<script type="application/ld+json">${jsonLd(breadcrumbs(origin, brand, [[category, "/tools"], [heading, `/tools/${slug}`]]))}</script>
${faq.length ? `<script type="application/ld+json">${jsonLd({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) })}</script>` : ""}
<style>
:root{--bg:#fff;--fg:#1a1a1a;--muted:#5f6368;--card:#f6f7f9;--line:#e3e5e8;--accent:#0b57d0;--accent-fg:#fff;--free:#0b6e4f;--grad:linear-gradient(100deg,#4f46e5,#0f766e)}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--fg:#e8eaed;--muted:#a3a8ae;--card:#1c1f24;--line:#2c3036;--accent:#8ab4f8;--accent-fg:#0b1a33;--free:#5fd0a5}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:820px;margin:0 auto;padding:0 16px 48px}h1{font-size:1.6rem;line-height:1.25;margin:0 0 8px}
.bar{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--line);margin-bottom:20px}
.mark{width:28px;height:28px;border-radius:8px;background:var(--grad);display:grid;place-items:center;flex:none}
.mark svg{width:17px;height:17px}.brand{font-weight:700;color:var(--fg);text-decoration:none}
.bar nav{margin-left:auto;display:flex;gap:6px 14px;flex-wrap:wrap;font-size:.92rem}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}
.chip{font-size:.78rem;padding:3px 10px;border-radius:999px;border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.chip.free{color:var(--free);border-color:var(--free)}
nav.crumbs{color:var(--muted);font-size:.9rem;margin-bottom:12px}
p.people{font-size:1.05rem;margin:4px 0 14px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
p.paid{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:4px 0 14px;font-weight:600}
.meta{color:var(--muted);margin:0 0 20px}.price{font-weight:600;color:var(--fg)}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0 28px}
.btn{display:inline-block;padding:10px 16px;border-radius:8px;border:1px solid var(--line);color:var(--fg);text-decoration:none;font-weight:600}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
h2{font-size:1.1rem;margin:30px 0 8px}pre{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px;overflow:auto;font-size:.85rem;line-height:1.45}
code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}p{margin:8px 0}a{color:var(--accent)}
table{border-collapse:collapse;width:100%;font-size:.92rem}td,th{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left;vertical-align:top}
.wrap{overflow-x:auto}ul.related{padding-left:20px}footer{margin-top:36px;padding-top:14px;border-top:1px solid var(--line);color:var(--muted);font-size:.9rem;display:flex;gap:6px 14px;flex-wrap:wrap}
${freeCalls ? TRY_FORM_CSS : ""}
</style></head><body><main>
<div class="bar"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#fff"><rect x="4" y="9" width="3" height="6" rx="1.5"/><rect x="10" y="5" width="3" height="14" rx="1.5"/><rect x="16" y="8" width="3" height="8" rx="1.5"/></svg></span>
<a class="brand" href="/">${esc(brand)}</a>
<nav><a href="/tools">All ${TOOL_COUNT} tools</a><a href="/credits">Pricing</a><a href="/docs">Docs</a><a href="/guides">Guides</a><a href="/account">Sign in</a></nav></div>
<div class="chips"><span class="chip">${esc(category)}</span>${freeEligible(e.path) ? `<span class="chip free">${FREE_HTTP_CALLS_PER_CALLER} free calls over HTTP</span>` : ""}${updated ? `<span class="chip">Updated ${updated.slice(8, 10)} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(updated.slice(5, 7)) - 1]} ${updated.slice(0, 4)}</span>` : ""}<span class="chip">From ${esc(keyOffer ? keyOffer.price : e.price)} per call · failed calls are never charged</span></div>
<nav class="crumbs"><a href="/">${esc(brand)}</a> › <a href="/tools">${esc(category)}</a></nav>${cloneOf ? `
<p class="meta">The same method on other networks: <a href="/tools/${esc(toolSlug(cloneOf))}">${esc(cloneOf)}</a> and its related tools.</p>` : ""}
<h1>${esc(heading)}</h1>${Object.hasOwn(PEOPLE_PAGE, e.path) ? `
<p class="people"><strong><a href="${esc(PEOPLE_PAGE[e.path][0])}">${esc(PEOPLE_PAGE[e.path][1])}</a></strong></p>` : ""}${cardReady ? `
<p class="paid"><span>${esc(TOOL_PAGE_PAID_LINE)}</span> <a class="btn primary" href="${esc(FIRST_PACK ? paymentLinkForTool(FIRST_PACK.url, `${e.path}?${query}`) : buyCredits)}" data-ev="toolpage_buy">${FIRST_PACK ? `Get a key by card: $${FIRST_PACK.usdCents / 100} = ${callsAt(FIRST_PACK.credits, keyOffer ? keyOffer.price : e.price)} calls` : "Get a key by card"}</a>${FIRST_PLAN ? ` <a class="btn" href="${esc(paymentLinkForTool(FIRST_PLAN.url, `${e.path}?${query}`))}" data-ev="plan_click">$${FIRST_PLAN.usdCents / 100} a month plan</a>` : ""}</p>` : ""}
<p class="meta"><span class="price">${keyOffer ? `${esc(keyOffer.price)} per call with a key` : `${esc(e.price)} per call`}</span>${keyOffer ? ` (${esc(e.price)} paid per call from a wallet)` : ""} · failed calls are never charged · no account needed: a card key or USDC</p>${PRODUCT_FOR_TOOL.has(e.path) ? `\n<p><strong><a href="/${esc(PRODUCT_FOR_TOOL.get(e.path)!.slug)}">${esc(PRODUCT_FOR_TOOL.get(e.path)!.name)}</a>:</strong> code samples in curl, Python and Node, and monthly plans.</p>` : ""}
<p>${esc(e.description)}</p>
${seo ? `<h2>When to use it</h2><ul>${seo.uses.map((u) => `<li>${esc(u)}</li>`).join("")}</ul>` : ""}
${REGISTER_FOR_TOOL.has(e.path) ? `<p><strong><a href="${REGISTER_BASE}/${esc(REGISTER_FOR_TOOL.get(e.path)!.slug)}">${esc(REGISTER_FOR_TOOL.get(e.path)!.adjective)} company register</a>:</strong> the company number's format and check digit, its VAT number, and a lookup. Part of the <a href="/company-check-api">Company check API</a>.</p>` : ""}
${GUIDE_FOR_TOOL.has(e.path) ? `<p>Guide: <a href="/guides/${esc(GUIDE_FOR_TOOL.get(e.path)!.slug)}">${esc(GUIDE_FOR_TOOL.get(e.path)!.phrase)}</a></p>` : ""}
<div class="actions">
${freeCalls ? `<a class="btn primary" rel="nofollow" href="${esc(`${e.path}?${query}&trial=1`)}">${cappedTry ? esc(cappedTry) : `Run it free (${FREE_HTTP_CALLS_PER_CALLER} free calls)`}</a>` : ""}
<a class="btn${freeCalls ? "" : " primary"}" href="${esc(buyCredits)}">Buy credits by card (from $1)</a>
<a class="btn" href="${esc(`${e.path}?${query}&sample=1`)}">Example result (JSON)</a>
</div>
${keyOffer ? `<p><strong>${esc(keyOffer.price)} per call with prepaid credits:</strong> $1 by card pays for ${keyOffer.callsPerDollar} calls, with no account and no subscription.</p>` : ""}
${freeCalls ? tryForm(e) : ""}
${params.length ? `<h2>Inputs</h2><div class="wrap"><table><tr><th>Name</th><th>Type</th><th>Description</th></tr>${params.map(([name, p]) => `<tr><td><code>${esc(name)}</code>${p.required ? " (required)" : ""}</td><td>${esc(p.type)}</td><td>${esc(p.description)}${p.enum ? `${/[.!?]$/.test(p.description) ? "" : "."}` : ""}${p.enum ? ` One of: ${p.enum.map((v) => `<code>${esc(v)}</code>`).join(", ")}.` : ""}</td></tr>`).join("")}</table></div>` : ""}
<h2>Request</h2>
<p>Over HTTP, with a card key from <a href="/credits">/credits</a>:</p>
<pre><code>curl -H "Authorization: Bearer adt_…" "${esc(request)}"</code></pre>
<h3>Node.js</h3><pre><code>const r = await fetch("${esc(request)}", {
  headers: { Authorization: "Bearer adt_…" },
});
const data = await r.json(); // 402 until the key is in the header</code></pre>
<h3>Python</h3><pre><code>import requests

r = requests.get("${esc(request)}", headers={"Authorization": "Bearer adt_…"}, timeout=60)
data = r.json()</code></pre>
${freeCalls && !cappedTry ? `<p>Or one of your ${FREE_HTTP_CALLS_PER_CALLER} free calls, no key — the same request with <code>&amp;trial=1</code> on the end:</p>\n<pre><code>curl "${esc(request)}&amp;trial=1"</code></pre>` : ""}
${origin === API_ORIGIN ? "" : `<p>The same tool answers at <code>${esc(API_ORIGIN + e.path)}</code>: one key, the same price and the same payment terms on both hosts.</p>
`}<p>Without a key, the same URL answers <code>402 Payment Required</code> with x402 and MPP terms, so an agent with a wallet pays per call in USDC (Base, Polygon, Arbitrum or Solana over x402; Base or Tempo over MPP) and retries.</p>
<h2>${live ? "Live result" : "Example result"}</h2>
${live ? `<p class="muted">The real answer to the request above, read ${esc(liveAt)} and refreshed every 15 minutes.</p>` : ""}
<pre><code>${esc(shown)}</code></pre>
<h2>From an AI agent (MCP)</h2>
<p>Add the MCP server to Claude, Cursor or any MCP client. This tool is <code>${esc(mcpName)}</code>${freeEligible(e.path) ? `, and the first ${FREE_CALLS_PER_CALLER} successful calls are free` : ", paid from the first call"}:</p>
<pre><code>${esc(origin)}/mcp</code></pre>
${(e as Endpoint).details ? `<h2>Details and limits</h2>\n<p>${esc((e as Endpoint).details!)}</p>` : ""}
${faq.length ? `<h2>Questions</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}` : ""}
${related.length ? `<h2>Related tools</h2><ul class="related">${related.map((o) => `<li><a href="/tools/${esc(toolSlug(o.path))}">${esc(o.summary)}</a> · ${esc(o.price)}</li>`).join("")}</ul>` : ""}
<footer><a href="/credits">Pricing</a><a href="/docs">Docs</a><a href="/guides">Guides</a><a href="/tools">All ${TOOL_COUNT} tools</a><a href="/llms.txt">Docs for agents</a><a href="/openapi.json">OpenAPI</a><a href="/status">Status</a><a href="/refunds">Refunds</a> · ${COMPANY_FOOTER}</footer>
</main></body></html>`;
}

/** The tools the measured buyers pay for first: what a new buyer should try (29 Nov 2026, /revenue and Bazaar demand). */
const START_HERE: [string, string][] = [
  ["/pack/url-safety", "Is a link safe to open or pay? Phishing and scam signals."],
  ["/extract", "Read any public web page as clean text or Markdown for an LLM."],
  ["/pdf/text", "Read a PDF by URL page by page, with title, author and page count."],
  ["/weather/forecast", "Current weather and a short forecast for a city or coordinates."],
  ["/sanctions/check", "Screen a wallet address or a name against the OFAC SDN list."],
  ["/ai/chat", "One question, one JSON answer, from an OpenAI-compatible endpoint."],
];

/** One inline SVG icon per catalogue category: no image requests, sharp at every size, themed by currentColor. */
const CATEGORY_ICONS: Record<string, string> = {
  "Prices and DeFi": "M3 17l5-6 4 3 5-7 4 4v6H3z",
  "Chain data": "M12 2a10 10 0 100 20 10 10 0 000-20zm0 3a7 7 0 017 7h-3l2-2-1.5-1.5L13 12h-3l-2.5-2.5L10 8l2 2V5z",
  "Web, documents and search": "M4 4h16v3H4zm0 5h10v3H4zm0 5h16v6H4z",
  "Company, compliance and checks": "M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z",
  AI: "M12 2l2.2 5.6L20 10l-5.8 2.4L12 18l-2.2-5.6L4 10l5.8-2.4z",
  "Everyday data": "M6 10a6 6 0 1112 0c0 4-3 5-3 8H9c0-3-3-4-3-8z",
  Utilities: "M14 3l-1 4h4l-1 4 6 10-4-2-2 4-3-6-3 6-2-4-4 2 6-10-1-4h4z",
};

/** /tools: the catalogue a buyer searches. Every tool page stays one plain link, so crawlers and no-JS buyers see all of it. */
export function toolIndexPage(origin: string, groups: { name: string; tools: readonly Endpoint[] }[], brand: string = SERVICE_NAME, cardReady = false): string {
  // 10 Dec 2026: the store's front door said "Get a key from $1" and sent buyers to /credits, one page before Stripe.
  // With card payments ready it opens the $1 pack's checkout and offers the first monthly plan, tagged page_/tools.
  const ref = pageReferenceForPage("/tools");
  const tagged = (link: string) => ref ? `${link}?client_reference_id=${ref}` : link;
  const keyButton = cardReady && FIRST_PACK
    ? `<a class="btn primary" href="${esc(tagged(FIRST_PACK.url))}" data-ev="pack_click">Get a key: $${FIRST_PACK.usdCents / 100} by card</a>${FIRST_PLAN ? `<a class="btn" href="${esc(tagged(FIRST_PLAN.url))}" data-ev="plan_click">$${FIRST_PLAN.usdCents / 100} a month plan</a>` : ""}`
    : `<a class="btn primary" href="/credits">Get a key from $1</a>`;
  // Entry paths are second names for tools: the index and the sitemap list each tool once, under its own name.
  groups = groups.map((g) => ({ name: g.name, tools: g.tools.filter((e) => !Object.hasOwn(ENTRY_OF, e.path)) })).filter((g) => g.tools.length > 0);
  const total = groups.reduce((n, g) => n + g.tools.length, 0);
  // GlyphTools (3 Dec 2026) is the storefront's own name: its catalogue is the home page, so the heading says what the
  // store sells and the lead says how a call is bought, in that order. Other hosts keep the plain catalogue heading.
  const store = brand === "GlyphTools";
  const heading = store ? `${TOOL_COUNT} tools your AI agent can call` : `All ${TOOL_COUNT} tools`;
  const title = seoTitle(`All ${TOOL_COUNT} data tools for AI agents`, brand);
  // The shelf shows only the pages the catalogue links: an entry path is a second name, so it resolves to its own tool.
  const listed = new Map(groups.flatMap((g) => g.tools).map((e) => [e.path, e as Endpoint]));
  const startHere = START_HERE.flatMap(([path, line]) => {
    const own = Object.hasOwn(ENTRY_OF, path) ? ENTRY_OF[path] : path;
    const e = listed.get(own);
    return e ? [{ path: own, line, summary: e.summary, price: e.price, free: freeEligible(e.path) }] : [];
  });
  const chips = groups.map((g) => g.name);
  const row = (e: Endpoint, cat: string) =>
    `<li class="row" data-cat="${esc(cat)}" data-path="${esc(e.path)}"><a class="name" href="/tools/${esc(toolSlug(e.path))}">${esc(e.summary)}</a>` +
    `${freeEligible(e.path) ? '<span class="tag free" title="Free calls first: no key, no card">free</span>' : ""}` +
    `<span class="tag price">${esc(e.price)}</span></li>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="Pay-per-call data tools for AI agents: web and PDF reading, OFAC sanctions checks, token prices, chain reads, FX, weather. No signup; free calls to start.">
<link rel="canonical" href="${esc(origin)}/tools"><link rel="icon" href="/favicon.ico">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="Search every pay-per-call tool: what it does, what it costs, and a request you can copy."><meta property="og:url" content="${esc(origin)}/tools"><meta property="og:image" content="${esc(origin)}/og.png"><meta name="twitter:card" content="summary_large_image">
<style>
:root{--bg:#fff;--fg:#1a1a1a;--muted:#5f6368;--card:#f6f7f9;--line:#e3e5e8;--accent:#0b57d0;--free:#0b6e4f;--grad:linear-gradient(135deg,#2f4bd6,#0f8a8a)}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--fg:#e8eaed;--muted:#a3a8ae;--card:#1c1f24;--line:#2c3036;--accent:#8ab4f8;--free:#5fd0a5}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
a{color:var(--accent)}.wrap{max-width:1040px;margin:0 auto;padding:0 16px 56px}
.bar{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--line);margin-bottom:22px}
.mark{width:30px;height:30px;border-radius:8px;background:var(--grad);display:grid;place-items:center;flex:none}
.mark svg{width:18px;height:18px}.brand{font-weight:700;font-size:1.05rem;color:var(--fg);text-decoration:none}
.bar nav{margin-left:auto;display:flex;gap:6px 14px;flex-wrap:wrap;font-size:.95rem}
h1{font-size:1.9rem;line-height:1.15;margin:0 0 8px;letter-spacing:-.01em}
.lead{color:var(--muted);max-width:64ch;margin:0 0 18px}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 22px}.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);text-decoration:none;font-weight:600;color:var(--fg);background:var(--card)}.btn.primary{background:var(--grad,#4f46e5);color:#fff;border-color:transparent}
.lead code{background:var(--card);border:1px solid var(--line);border-radius:5px;padding:.05em .35em;font-size:.9em}
.find{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px}
.find input{flex:1 1 320px;min-width:240px;font:inherit;padding:11px 14px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--fg)}
.find input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.count{color:var(--muted);font-size:.92rem;white-space:nowrap}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 22px}
.chip{font:inherit;font-size:.92rem;padding:7px 13px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--fg);cursor:pointer}
.chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:#fff}
h2{font-size:1.15rem;margin:26px 0 10px;display:flex;align-items:center;gap:9px}
h2 .n{color:var(--muted);font-size:.85rem;font-weight:500}
h2 svg{width:19px;height:19px;color:var(--accent);flex:none}
ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;grid-template-columns:1fr}
@media (min-width:760px){ul{grid-template-columns:1fr 1fr}}
.row{display:flex;gap:8px;align-items:baseline;padding:9px 11px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
.row:hover{border-color:var(--accent)}
.row .name{flex:1 1 auto;text-decoration:none;color:var(--fg);font-weight:500}
.tag{font-size:.75rem;padding:2px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.tag.free{color:var(--free);border-color:var(--free)}
.tag.price{font-variant-numeric:tabular-nums}
.band{border:1px solid var(--line);border-radius:14px;background:var(--card);padding:18px;margin:0 0 26px}
.band h2{margin:0 0 4px}
.band .why{color:var(--muted);font-size:.95rem;margin:0 0 14px}
.band ul{gap:10px;grid-template-columns:1fr}
@media (min-width:760px){.band ul{grid-template-columns:1fr 1fr}}
.card{display:block;padding:13px 15px;border:1px solid var(--line);border-radius:11px;background:var(--bg);text-decoration:none;color:var(--fg)}
.card:hover{border-color:var(--accent)}
.card b{display:block;margin-bottom:3px}
.card span{color:var(--muted);font-size:.92rem;display:block}
.card .k{margin-top:8px;display:flex;gap:6px;flex-wrap:wrap}
footer{margin-top:34px;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:.9rem;display:flex;gap:6px 16px;flex-wrap:wrap}
[hidden]{display:none!important}
</style></head><body><div class="wrap">
<div class="bar"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#fff"><rect x="4" y="9" width="3" height="6" rx="1.5"/><rect x="10" y="5" width="3" height="14" rx="1.5"/><rect x="16" y="8" width="3" height="8" rx="1.5"/></svg></span>
<a class="brand" href="/">${esc(brand)}</a>
<nav>${brand === "GlyphTools" ? '<a href="/lex">LexGlyph</a><a href="#glyphbid">GlyphBid</a><a href="#supplier-catalog">Supplier CSV checker</a>' : ""}<a href="/docs">Docs</a><a href="/credits">Pricing</a><a href="/guides">Guides</a><a href="/llms.txt">For agents</a><a href="/account">Sign in</a></nav></div>
<h1>${esc(heading)}</h1>
${store ? `<p class="lead">One GET request, JSON back, a fixed price per call. Failed calls are never charged. Pay by card from $1 with no account, or per call in USDC over x402 or MPP. Try ${FREE_HTTP_CALLS_PER_CALLER} free calls over HTTP or ${FREE_CALLS_PER_CALLER} through MCP on ${FREE_TOOLS_KIND}.</p><p class="cta">${keyButton}<a class="btn" href="/docs">Read the docs</a><a class="btn" href="/llms-install.md">Add the MCP server</a></p>` : `<p class="lead">Each tool is one GET request that returns JSON, or an MCP tool at <code>${esc(origin)}/mcp</code>. ${FREE_CALLS_PER_CALLER} free calls through MCP (${FREE_HTTP_CALLS_PER_CALLER} over HTTP) on ${FREE_TOOLS_KIND}: ${FREE_NOT_FOR}. ${FREE_REST_PAID} After the free calls, pay per call by card credits, x402 or MPP.</p>`}
${store ? `<section class="band" id="glyphbid" aria-labelledby="glyphbid-title">
<h2 id="glyphbid-title">GlyphBid</h2>
<p class="why">Compare tender PDFs in your browser and export a review checklist. The US$49/month Watchlist checks up to five public TED tenders for amendments and emails you when they change.</p>
<p class="cta"><a class="btn" href="https://bid.glyphtools.com/?from=glyphtools#compare">Compare PDFs for free</a><a class="btn" href="https://bid.glyphtools.com/pilot?from=glyphtools">View the US$49/month plan</a></p>
</section>` : ""}
${store ? `<section class="band" id="supplier-catalog" aria-labelledby="supplier-catalog-title">
<h2 id="supplier-catalog-title">Supplier CSV checker for Shopify</h2>
<p class="why">Compare two supplier exports by SKU before importing changes. The 499 SEK/month plan checks one approved feed daily and sends alerts when items or fields change.</p>
<p class="cta"><a class="btn" href="https://revenue-mesh-catalog-checker.revmesh2074.workers.dev/?from=glyphtools">Compare catalogs for free</a><a class="btn" href="https://revenue-mesh-catalog-checker.revmesh2074.workers.dev/monitor?from=glyphtools">View the 499 SEK/month plan</a></p>
</section>` : ""}
${startHere.length ? `<div class="band"><h2><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 5.6L20 10l-5.8 2.4L12 18l-2.2-5.6L4 10l5.8-2.4z"/></svg>Start here</h2><p class="why">The tools buyers pay for most. Every one answers <code>402</code> without a key, so an agent can pay per call in USDC, or you can read a page and buy credits by card.</p><ul>${startHere.map((t) => `<a class="card" href="/tools/${esc(toolSlug(t.path))}"><b>${esc(t.summary)}</b><span>${esc(t.line)}</span><span class="k">${t.free ? '<span class="tag free">free calls first</span>' : ""}<span class="tag price">${esc(t.price)} per call</span></span></a>`).join("")}</ul></div>` : ""}
<div class="find"><label class="count" for="q" hidden>Search tools</label><input id="q" type="search" placeholder="Search ${total} tools: pdf, markdown, wallet, weather, sanctions…" autocomplete="off" spellcheck="false"><span class="count" id="count" role="status" aria-live="polite">${total} tools</span></div>
<div class="chips" id="chips">${["All", ...chips].map((c, i) => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${i === 0 ? "true" : "false"}">${esc(c === "All" ? "Everything" : c)}</button>`).join("")}</div>
${groups.map((g) => `<section data-cat="${esc(g.name)}"><h2><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${CATEGORY_ICONS[g.name] ?? CATEGORY_ICONS.Utilities}"/></svg>${esc(g.name)} <span class="n">${g.tools.length}</span></h2><ul>${g.tools.map((e) => row(e, g.name)).join("")}</ul></section>`).join("\n")}
<footer><a href="/credits">Pricing</a><a href="/docs">Docs</a><a href="/guides">Guides</a><a href="/openapi.json">OpenAPI</a><a href="/llms.txt">Docs for agents</a><a href="/status">Status</a><a href="/refunds">Refunds</a> · ${COMPANY_FOOTER}</footer>
</div>
<script>
(function(){var q=document.getElementById('q'),c=document.getElementById('count'),rows=[].slice.call(document.querySelectorAll('.row')),secs=[].slice.call(document.querySelectorAll('section[data-cat]')),chips=[].slice.call(document.querySelectorAll('.chip')),cat='All';
function show(){var t=(q.value||'').trim().toLowerCase(),n=0;rows.forEach(function(r){var ok=(cat==='All'||r.dataset.cat===cat)&&(!t||(r.textContent+" "+r.dataset.path).toLowerCase().indexOf(t)>-1);r.hidden=!ok;if(ok)n++});
secs.forEach(function(s){var any=s.querySelectorAll('.row:not([hidden])').length>0;s.hidden=!any});chips.forEach(function(b){b.setAttribute('aria-pressed',b.dataset.cat===cat?'true':'false')});
c.textContent=n+(n===1?' tool':' tools')+(cat==='All'?'':' in '+cat)+(t?' matching "'+q.value.trim()+'"':'')}
q.addEventListener('input',show);chips.forEach(function(b){b.addEventListener('click',function(){cat=b.dataset.cat;show()})});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){q.value='';cat='All';show()}});show()})();
</script>
</body></html>`;
}
