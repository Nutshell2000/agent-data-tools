import { LOGO, STYLE } from "./site-style";
import { VOICE_SITE } from "./voice-console";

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

/** A Glyphcall-branded page for people who follow a dead link. It points at Studio, never the tool catalog. */
export function notFoundPage(): string {
  const studio = `${VOICE_SITE}/studio`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found | Glyphcall</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>${STYLE}.nf{max-width:560px;margin:0 auto;padding:96px 0 72px;text-align:center}.nf h1{font-size:clamp(1.8rem,4vw,2.4rem);margin:0 0 12px}.nf p{color:var(--muted);margin:0 0 28px}.nf .ctas{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}.nf ul{list-style:none;padding:0;margin:32px 0 0;display:flex;gap:18px;justify-content:center;flex-wrap:wrap}.nf ul a{display:inline-block;min-height:44px;line-height:44px}</style></head><body>
<header class="nav"><div class="wrap"><a class="home brand" href="/">${LOGO}Glyphcall</a></div></header>
<main class="wrap"><section class="nf">
<h1>This page doesn’t exist</h1>
<p>The link may be old or mistyped. Everything you can make with Glyphcall is in Studio.</p>
<div class="ctas"><a class="btn primary" href="${studio}">Open Studio</a><a class="btn" href="/">Go to the homepage</a></div>
<ul><li><a href="${studio}#plans">Pricing</a></li><li><a href="${VOICE_SITE}/how-to/">How-to guides</a></li><li><a href="/contact">Contact</a></li></ul>
</section></main></body></html>`;
}
