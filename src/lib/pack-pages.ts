// Pack product pages: focused SEO pages for each credit pack denomination.
// One page per pack ($1, $5, $20, $100 card packs; $3 and $7 USDC-only packs).
// What it costs, how many calls it buys at common tool prices, how to use the key.
// Prices and call counts are computed from CREDIT_PACKS / USDC_PACKS, never typed.
import { CREDIT_PACKS, USDC_PACKS, usdcPackPath, callsAt } from "./credits";
import { COMPANY_FOOTER } from "./legal";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

const STYLE = `:root{--bg:#fff;--fg:#16181d;--muted:#5b616b;--card:#f5f6f8;--line:#e2e5ea;--accent:#0b57d0;--accent-fg:#fff;--ok:#0b6e4f}@media (prefers-color-scheme:dark){:root{--bg:#111316;--fg:#e9ebee;--muted:#a2a8b0;--card:#1a1d22;--line:#2b3037;--accent:#8ab4f8;--accent-fg:#0b1a33}}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}main{max-width:820px;margin:0 auto;padding:28px 16px 56px}nav.crumbs{color:var(--muted);font-size:.9rem;margin-bottom:18px}h1{font-size:2.1rem;line-height:1.15;margin:0 0 10px}.tag{font-size:1.15rem;color:var(--muted);margin:0 0 18px}h2{font-size:1.25rem;margin:38px 0 10px}p{margin:8px 0}a{color:var(--accent)}ul.points{list-style:none;padding:0;margin:0 0 8px}ul.points li{padding:5px 0 5px 26px;position:relative}ul.points li::before{content:"\\2713";position:absolute;left:2px;color:var(--ok);font-weight:700}.actions{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 6px}.btn{display:inline-block;padding:11px 18px;border-radius:8px;border:1px solid var(--line);color:var(--fg);text-decoration:none;font-weight:600}.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}pre{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px;overflow:auto;font-size:.85rem;line-height:1.5;margin:6px 0 14px}code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:12px 0}.plan{border:1px solid var(--line);border-radius:10px;padding:14px;background:var(--card)}.plan.lead{border-color:var(--accent)}.plan b{display:block;font-size:1.15rem}.plan span{display:block;color:var(--muted);margin:2px 0 10px}.plan a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--accent);font-weight:650;color:var(--fg);background:var(--card)}.plan.lead a{background:linear-gradient(100deg,#4f46e5,#0f766e);border:0;color:#fff}.small{color:var(--muted);font-size:.9rem}table{border-collapse:collapse;width:100%;font-size:.93rem}td,th{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left}footer{margin-top:40px;color:var(--muted);font-size:.9rem}`;

/** How many calls this pack buys at each tool price tier, for the table. */
function callsTable(credits: number): string {
  const tiers = [
    ["$0.001 (compute tools)", "$0.001"],
    ["$0.002 (page reads, weather, company checks)", "$0.002"],
    ["$0.003 (chain reads)", "$0.003"],
    ["$0.005 (PDF text)", "$0.005"],
    ["$0.01 (most tools)", "$0.01"],
    ["$0.02+ (premium tools)", "$0.02"],
  ];
  return tiers.map(([label, price]) => {
    const micro = Number(price.slice(1)) * 1000;
    const calls = Math.floor((credits * 1000) / micro);
    return `<tr><td>${esc(label)}</td><td>${calls.toLocaleString("en-US")} calls</td></tr>`;
  }).join("");
}

/** The HTML page for one credit pack. */
export function packPage(pack: { usdCents: number; credits: number; buy: string; kind: "card" | "usdc" }, origin: string): string {
  const dollars = pack.usdCents / 100;
  const slug = pack.kind === "card" ? `pack-credits-${dollars}` : `pack-credits-usdc-${dollars}`;
  const url = `${origin}/${slug}`;
  const title = `${pack.credits.toLocaleString("en-US")} Credits for $${dollars}`;
  const description = `Prepaid API credits for $${dollars}. One key pays every Glyphcall tool — failed calls are never charged, credits never expire. ${pack.kind === "card" ? "Buy by card through Stripe." : "Pay with USDC on Base through your wallet."}`;
  const calls = callsAt(pack.credits, "$0.002");
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: title, description, url,
    provider: { "@type": "Organization", name: "Glyphcall", url: origin },
    offers: { "@type": "Offer", price: dollars.toFixed(2), priceCurrency: "USD", url },
  };
  const buyLabel = pack.kind === "card" ? "Buy by card" : "Pay with USDC";
  const buyNote = pack.kind === "card"
    ? "Secure checkout with Stripe. Your key appears right after payment."
    : "Pay from your USDC wallet on Base. Your key appears right after payment.";
  const sampleKey = "adt_" + "a".repeat(44);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} | Glyphcall</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(url)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><link rel="icon" href="/favicon.ico"><script type="application/ld+json">${jsonLd(ld)}</script><style>${STYLE}</style></head><body><main><nav class="crumbs"><a href="/">Glyphcall</a> · <a href="/credits">Credits and plans</a></nav><h1>${esc(title)}</h1><p class="tag">${esc(description)}</p><ul class="points"><li>One API key pays every tool in the catalog — chain reads, page reads, company checks, weather, voice, transcription and more</li><li>Failed calls are never charged; you only pay for successful results</li><li>Credits never expire; unused balance stays on your key</li><li>No account needed: pay and use the key immediately</li><li>The same key works over HTTP (Authorization: Bearer) and MCP (/mcp/k/&lt;key&gt;)</li></ul><div class="actions"><a class="btn primary" href="${esc(pack.buy)}">${esc(buyLabel)}</a><a class="btn" href="${esc(`/eth/balance?address=0x4200000000000000000000000000000000000006&sample=1`)}">Sample tool answer (JSON)</a></div><h2>What this pack buys</h2><p>${pack.credits.toLocaleString("en-US")} credits at 1 credit = $0.001. How far that goes depends on the tool you call:</p><table><tr><th>Tool price</th><th>Calls from this pack</th></tr>${callsTable(pack.credits)}</table><h2>How to use your key</h2><pre><code># With curl
curl -H "Authorization: Bearer ${sampleKey}" \\
  "${origin}/eth/balance?address=0x4200000000000000000000000000000000000006"

# With Python
import os, requests
r = requests.get("${origin}/eth/balance",
  params={"address": "0x4200000000000000000000000000000000000006"},
  headers={"Authorization": f"Bearer {os.environ['API_KEY']}"})
print(r.json())

# With Node.js
const r = await fetch("${origin}/eth/balance?address=0x4200000000000000000000000000000000000006",
  { headers: { Authorization: \`Bearer \${process.env.API_KEY}\` } });
console.log(await r.json());
</code></pre><h2>Questions</h2><dl><dt>Where do I buy this pack?</dt><dd>${pack.kind === "card" ? `<a href="${esc(pack.buy)}">Buy by card through Stripe</a>. Your key appears right after payment.` : `<a href="${esc(pack.buy)}">Pay with USDC on Base</a>. Your key appears right after payment.`}</dd><dt>Can I top up an existing key?</dt><dd>Yes. Send your current key as <code>X-API-Key</code> (or <code>Authorization: Bearer</code>) on the same purchase request and the credits are added to it instead of issuing a new key.</dd><dt>Do credits expire?</dt><dd>No. Credits never expire and nothing renews.</dd><dt>What if a call fails?</dt><dd>Failed calls are never charged. The price is taken before the call runs and refunded if the call fails.</dd><dt>Can I use one key for every tool?</dt><dd>Yes. One key pays every tool in the catalog, so you can mix chain reads, page reads, company checks, weather calls and more from the same balance.</dd></dl><h2>For AI agents</h2><p>The same pack is on the MCP server <code>${esc(origin)}/mcp</code> (the first 3 successful calls are free), and an agent with a wallet can pay per call in USDC: the tool URL answers <code>402 Payment Required</code> with x402 and MPP terms. Reference: <a href="${esc(origin)}/openapi.json">OpenAPI</a> · <a href="${esc(origin)}/llms.txt">docs for agents</a>.</p><footer>${COMPANY_FOOTER} · <a href="${esc("/credits")}">All packs and plans</a> · <a href="${esc("/tools")}">All tools</a></footer></main></body></html>`;
}

/** All pack product pages as slug → pack definition, for registration in index.ts. */
export const PACK_PAGES: readonly { slug: string; pack: { usdCents: number; credits: number; buy: string; kind: "card" | "usdc" } }[] = [
  ...CREDIT_PACKS.map((p) => ({ slug: `pack-credits-${p.usdCents / 100}`, pack: { usdCents: p.usdCents, credits: p.credits, buy: p.url!, kind: "card" as const } })),
  ...USDC_PACKS.filter((p) => p.usdCents <= 2_000).map((p) => ({ slug: `pack-credits-usdc-${p.usdCents / 100}`, pack: { usdCents: p.usdCents, credits: p.credits, buy: usdcPackPath(p), kind: "usdc" as const } })),
];

export const packPageBySlug = (slug: string) => PACK_PAGES.find((p) => p.slug === slug)?.pack;
