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
import { TRY_FORM_CSS, tryForm } from "./try-form";
import { GUIDE_FOR_TOOL } from "../guides/task-guides";
import { COMPANY_FOOTER } from "./legal";
import { PRODUCT_FOR_TOOL } from "./product-pages";
import { ENTRY_OF } from "../routes/entry-paths";
import { REGISTER_BASE, REGISTER_FOR_TOOL } from "./register-pages";
import { breadcrumbs, metaDescription, seoTitle } from "./seo-text";
import { chainCloneOf } from "./tool-clones";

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
export const TOOL_PAGE_PAID_LINE = "No account. Pay by card from $1 and your key appears right after payment.";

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
  const request = `${origin}${e.path}?${query}`;
  const mcpName = e.path.slice(1).replace(/[/-]/g, "_");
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
  const payAnswer = `Each successful call costs ${e.price}; failed calls are not charged. ${cappedTry ? `A browser can try it free on this page (at most 2 pages a read, ${FREE_HTTP_CALLS_PER_CALLER} tries); through an MCP client the first ${FREE_CALLS_PER_CALLER} calls are free. Then` : freeCalls ? `The first ${FREE_HTTP_CALLS_PER_CALLER} calls are free (${FREE_CALLS_PER_CALLER} through an MCP client). Then` : freeEligible(e.path) ? `Over HTTP this tool is paid from the first call; through an MCP client the first ${FREE_CALLS_PER_CALLER} calls are free. Then` : `This tool is not in the free calls (they run ${FREE_TOOLS_KIND}); from the first call`} pay with card credits (from $1; the key goes in an Authorization header or, for clients that can only fetch a URL, as api_key= in the URL) or per call in USDC over x402 or MPP. No account is needed.`;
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
:root{--bg:#fff;--fg:#1a1a1a;--muted:#5f6368;--card:#f6f7f9;--line:#e3e5e8;--accent:#0b57d0;--accent-fg:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--fg:#e8eaed;--muted:#a3a8ae;--card:#1c1f24;--line:#2c3036;--accent:#8ab4f8;--accent-fg:#0b1a33}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 16px 48px}h1{font-size:1.6rem;line-height:1.25;margin:0 0 8px}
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
.wrap{overflow-x:auto}ul.related{padding-left:20px}footer{margin-top:36px;color:var(--muted);font-size:.9rem}
${freeCalls ? TRY_FORM_CSS : ""}
</style></head><body><main>
<nav class="crumbs"><a href="/">${esc(brand)}</a> › <a href="/tools">${esc(category)}</a></nav>${cloneOf ? `
<p class="meta">The same method on other networks: <a href="/tools/${esc(toolSlug(cloneOf))}">${esc(cloneOf)}</a> and its related tools.</p>` : ""}
<h1>${esc(heading)}</h1>${Object.hasOwn(PEOPLE_PAGE, e.path) ? `
<p class="people"><strong><a href="${esc(PEOPLE_PAGE[e.path][0])}">${esc(PEOPLE_PAGE[e.path][1])}</a></strong></p>` : ""}${cardReady ? `
<p class="paid"><span>${esc(TOOL_PAGE_PAID_LINE)}</span> <a class="btn primary" href="/credits" data-ev="toolpage_buy">Get a key by card</a></p>` : ""}
<p class="meta"><span class="price">${keyOffer ? `${esc(keyOffer.price)} per call with a key` : `${esc(e.price)} per call`}</span>${keyOffer ? ` (${esc(e.price)} paid per call from a wallet)` : ""} · failed calls are never charged · no account needed: a card key or USDC</p>${PRODUCT_FOR_TOOL.has(e.path) ? `\n<p><strong><a href="/${esc(PRODUCT_FOR_TOOL.get(e.path)!.slug)}">${esc(PRODUCT_FOR_TOOL.get(e.path)!.name)}</a>:</strong> code samples in curl, Python and Node, and monthly plans.</p>` : ""}
<p>${esc(e.description)}</p>
${seo ? `<h2>When to use it</h2><ul>${seo.uses.map((u) => `<li>${esc(u)}</li>`).join("")}</ul>` : ""}
${REGISTER_FOR_TOOL.has(e.path) ? `<p><strong><a href="${REGISTER_BASE}/${esc(REGISTER_FOR_TOOL.get(e.path)!.slug)}">${esc(REGISTER_FOR_TOOL.get(e.path)!.adjective)} company register</a>:</strong> the company number's format and check digit, its VAT number, and a lookup. Part of the <a href="/company-check-api">Company check API</a>.</p>` : ""}
${GUIDE_FOR_TOOL.has(e.path) ? `<p>Guide: <a href="/guides/${esc(GUIDE_FOR_TOOL.get(e.path)!.slug)}">${esc(GUIDE_FOR_TOOL.get(e.path)!.phrase)}</a></p>` : ""}
<div class="actions">
${freeCalls ? `<a class="btn primary" rel="nofollow" href="${esc(`${e.path}?${query}&trial=1`)}">${cappedTry ? esc(cappedTry) : `Run it free (${FREE_HTTP_CALLS_PER_CALLER} free calls)`}</a>` : ""}
<a class="btn${freeCalls ? "" : " primary"}" href="/credits?back=${esc(encodeURIComponent(`${e.path}?${query}`))}">Buy credits by card (from $1)</a>
<a class="btn" href="${esc(`${e.path}?${query}&sample=1`)}">Example result (JSON)</a>
</div>
${keyOffer ? `<p><strong>${esc(keyOffer.price)} per call with prepaid credits:</strong> $1 by card pays for ${keyOffer.callsPerDollar} calls, with no account and no subscription.</p>` : ""}
${freeCalls ? tryForm(e) : ""}
${params.length ? `<h2>Inputs</h2><div class="wrap"><table><tr><th>Name</th><th>Type</th><th>Description</th></tr>${params.map(([name, p]) => `<tr><td><code>${esc(name)}</code>${p.required ? " (required)" : ""}</td><td>${esc(p.type)}</td><td>${esc(p.description)}${p.enum ? `${/[.!?]$/.test(p.description) ? "" : "."}` : ""}${p.enum ? ` One of: ${p.enum.map((v) => `<code>${esc(v)}</code>`).join(", ")}.` : ""}</td></tr>`).join("")}</table></div>` : ""}
<h2>Request</h2>
<p>Over HTTP, with a card key from <a href="/credits">/credits</a>:</p>
<pre><code>curl -H "Authorization: Bearer adt_…" "${esc(request)}"</code></pre>
${freeCalls && !cappedTry ? `<p>Or one of your ${FREE_HTTP_CALLS_PER_CALLER} free calls, no key:</p>\n<pre><code>curl "${esc(request)}&amp;trial=1"</code></pre>` : ""}
<p>Without a key, the same URL answers <code>402 Payment Required</code> with x402 and MPP terms, so an agent with a wallet pays per call in USDC (Base, Polygon, Arbitrum or Solana over x402; Base or Tempo over MPP) and retries.</p>
<h2>${live ? "Live result" : "Example result"}</h2>
${live ? `<p class="muted">The real answer to the request above, read ${esc(liveAt)} and refreshed every 15 minutes.</p>` : ""}
<pre><code>${esc(shown)}</code></pre>
<h2>From an AI agent (MCP)</h2>
<p>Add the MCP server to Claude, Cursor or any MCP client. This tool is <code>${esc(mcpName)}</code>${freeEligible(e.path) ? `, and the first ${FREE_CALLS_PER_CALLER} successful calls are free` : ", paid from the first call"}:</p>
<pre><code>${esc(origin)}/mcp</code></pre>
${(e as Endpoint).details ? `<h2>Details and limits</h2>\n<p>${esc((e as Endpoint).details!)}</p>` : ""}
${faq.length ? `<h2>Questions</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}` : ""}
${related.length ? `<h2>Related tools</h2><ul class="related">${related.map((o) => `<li><a href="/tools/${esc(toolSlug(o.path))}">${esc(o.summary)}</a> · ${esc(o.price)}</li>`).join("")}</ul>` : ""}
<footer><a href="/tools">All ${TOOL_COUNT} tools</a> · <a href="/llms.txt">Docs for agents</a> · <a href="/openapi.json">OpenAPI</a> · ${COMPANY_FOOTER}</footer>
</main></body></html>`;
}

/** /tools: every tool page, grouped like the homepage catalog. */
export function toolIndexPage(origin: string, groups: { name: string; tools: readonly Endpoint[] }[], brand: string = SERVICE_NAME): string {
  // Entry paths are second names for tools: the index and the sitemap list each tool once, under its own name.
  groups = groups.map((g) => ({ name: g.name, tools: g.tools.filter((e) => !Object.hasOwn(ENTRY_OF, e.path)) })).filter((g) => g.tools.length > 0);
  const heading = `All ${TOOL_COUNT} tools`;
  const title = seoTitle(`All ${TOOL_COUNT} data tools for AI agents`, brand);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="Pay-per-call data tools for AI agents: web and PDF reading, OFAC sanctions checks, token prices, chain reads, FX, weather. No signup; free calls to start.">
<link rel="canonical" href="${esc(origin)}/tools"><link rel="icon" href="/favicon.ico">
<style>
:root{--bg:#fff;--fg:#1a1a1a;--muted:#5f6368;--line:#e3e5e8;--accent:#0b57d0}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--fg:#e8eaed;--muted:#a3a8ae;--line:#2c3036;--accent:#8ab4f8}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 16px 48px}h1{font-size:1.6rem;margin:0 0 8px}h2{font-size:1.1rem;margin:28px 0 8px}
ul{padding-left:20px}li{margin:3px 0}a{color:var(--accent)}.muted{color:var(--muted)}
</style></head><body><main>
<p class="muted"><a href="/">${esc(brand)}</a></p>
<h1>${esc(heading)}</h1>
<p class="muted">Each tool is one GET request that returns JSON, or an MCP tool at <code>${esc(origin)}/mcp</code>. ${FREE_CALLS_PER_CALLER} free calls through MCP (${FREE_HTTP_CALLS_PER_CALLER} over HTTP) on ${FREE_TOOLS_KIND}: ${FREE_NOT_FOR}. ${FREE_REST_PAID} After the free calls, pay per call by card credits, x402 or MPP.</p>
${groups.map((g) => `<h2>${esc(g.name)} (${g.tools.length})</h2><ul>${g.tools.map((e) => `<li><a href="/tools/${esc(toolSlug(e.path))}">${esc(e.summary)}</a> <span class="muted">· ${esc(e.price)}</span></li>`).join("")}</ul>`).join("\n")}
</main></body></html>`;
}
