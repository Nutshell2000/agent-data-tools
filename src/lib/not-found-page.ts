import { LOGO, STYLE } from "./site-style";
import { VOICE_SITE } from "./voice-console";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c] ?? c);

/**
 * True when a person opened the URL in a browser tab. Agents and HTTP clients (default `Accept: *\/*` or JSON)
 * keep getting the JSON not-found answer with catalog links, so nothing changes for tool callers.
 */
export function wantsHtml(accept: string | undefined | null, fetchMode?: string | null): boolean {
  const a = (accept ?? "").toLowerCase();
  if (!a.includes("text/html")) return false;
  if (a.includes("application/json")) return false;
  return fetchMode == null || fetchMode === "" || fetchMode === "navigate";
}

/**
 * A Glyphcall-branded page for people who follow a dead link.
 *
 * The voice page is the one that has always shipped: Studio first, and no developer or tool links in it. The
 * tools page is for a dead tool link (a guessed `/tools/<slug>`, an `*-api` page that moved, or any path on the
 * tools host): the same layout with the tool catalogue as the primary action, because that is the audience such
 * a link brings and it had no way forward before (29 Nov 2026).
 */
export function notFoundPage(audience: "voice" | "tools" = "voice", brand = "Glyphcall"): string {
  const studio = `${VOICE_SITE}/studio`;
  const tools = audience === "tools";
  // On a tool storefront with its own name (GlyphTools, 3 Dec 2026) the page carries that name and no voice Studio
  // button: a buyer who followed a dead tool link there came for the catalogue, not for another brand's product.
  const ownStore = tools && brand !== "Glyphcall";
  const head = ownStore
    ? `<p>The link may be old or mistyped. Every tool an agent can call is in the catalogue, with its price and an example result.</p>`
    : tools
    ? `<p>The link may be old or mistyped. Every data tool an agent can call is in the catalogue, and everything you can make with voice is in Studio.</p>`
    : `<p>The link may be old or mistyped. Everything you can make with Glyphcall is in Studio.</p>`;
  const ctas = ownStore
    ? `<div class="ctas"><a class="btn primary" href="/tools">Browse the tool catalogue</a><a class="btn" href="/docs">Read the docs</a></div>`
    : tools
    ? `<div class="ctas"><a class="btn primary" href="/tools">Browse the tool catalogue</a><a class="btn" href="${studio}">Open Studio</a><a class="btn" href="/">Go to the homepage</a></div>`
    : `<div class="ctas"><a class="btn primary" href="${studio}">Open Studio</a><a class="btn" href="/">Go to the homepage</a></div>`;
  const links = tools
    ? `<ul><li><a href="/credits">Pricing from $1</a></li><li><a href="/docs">API docs</a></li><li><a href="/guides">How-to guides</a></li><li><a href="/llms.txt">Docs for agents</a></li><li><a href="/contact">Contact</a></li></ul>`
    : `<ul><li><a href="${studio}#plans">Pricing</a></li><li><a href="${VOICE_SITE}/how-to/">How-to guides</a></li><li><a href="/contact">Contact</a></li></ul>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found | ${esc(brand)}</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${STYLE}.nf{max-width:${tools ? "640" : "560"}px;margin:0 auto;padding:96px 0 72px;text-align:center}.nf h1{font-size:clamp(1.8rem,4vw,2.4rem);margin:0 0 12px}.nf p{color:var(--muted);margin:0 0 28px}.nf .ctas{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}.nf ul{list-style:none;padding:0;margin:32px 0 0;display:flex;gap:18px;justify-content:center;flex-wrap:wrap}.nf ul a{display:inline-block;min-height:44px;line-height:44px}</style></head><body>
<header class="nav"><div class="wrap"><a class="home brand" href="/">${LOGO}${esc(brand)}</a></div></header>
<main class="wrap"><section class="nf">
<h1>This page doesn${tools ? String.fromCharCode(8217) : String.fromCharCode(39)}t exist</h1>
${head}
${ctas}
${links}
</section></main></body></html>`;
}