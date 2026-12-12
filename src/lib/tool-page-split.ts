/**
 * Pages for the pay-per-call tools live on their own host (owner's order, 26 Nov 2026: "move our tool calls ... it is
 * conflicting with our glyphcall for search engines"). glyphcall.com is the voice product; the tool catalog pages,
 * guides, docs and API landing pages answer on TOOL_PAGES_ORIGIN (tools.funwords.eu). Only human HTML pages move, and
 * only for browsers: every machine route (/mcp, /openapi.json, /.well-known, /discovery, /credits, /v1, paid and free
 * calls, quotes) is answered on every host as before, so listings and wallets keep working.
 */
import { NEVER_MOVED_PREFIXES } from "./public-site";

const VALID_ORIGIN = /^https:\/\/[a-z0-9.-]+$/i;
const PAYING_HEADERS = ["payment-signature", "x-payment", "authorization", "x-api-key"] as const;

/** Pages that stay on the voice site, whatever the sitemap lists. A new human page must be added here when it is
 * created, or sitemapFor("voice") classifies it as a tool page (out of the glyphcall.com sitemap, and browsers
 * redirected to the tool host). The alternatives family was added 12 Dec 2026 after the four new comparison
 * pages shipped missing from the live sitemap. */
const VOICE_KEEP = new Set(["/", "/app", "/start", "/pricing", "/transcribe-pro", "/text-to-speech-api", "/speech-to-text-api", "/about", "/faq", "/contact", "/terms", "/privacy", "/refunds", "/credits", "/account", "/support", "/studio", "/alternatives/elevenlabs", "/alternatives/speechify", "/alternatives/naturalreader", "/alternatives/ttsmaker", "/alternatives/otter"]);
const VOICE_LOCALE = /^\/(es|de|fr|sv|nl|lt|th|pt|ru|zh|uk|hi|id)(\/|$)/;
/** Always tool pages: the catalog, its guides and docs, and the e-invoice pages (English and the /de/ pair). */
const TOOL_PREFIXES = ["/tools", "/lex", "/guides", "/docs", "/e-invoice", "/de/e-rechnung"] as const;

const clean = (origin: string | undefined) => { const t = origin?.trim().replace(/\/+$/, ""); return t && VALID_ORIGIN.test(t) ? t : undefined; };
const norm = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

/** True when `path` is a tool page: a prefix above, or a listed sitemap page that is not a voice page. */
export function isToolPagePath(path: string, listed: ReadonlySet<string>): boolean {
  const p = norm(path);
  if (TOOL_PREFIXES.some((x) => p === x || p.startsWith(`${x}/`))) return true;
  if (VOICE_KEEP.has(p) || VOICE_LOCALE.test(p)) return false;
  if (NEVER_MOVED_PREFIXES.some((x) => p === x || p.startsWith(`${x}/`))) return false;
  return listed.has(p) || listed.has(`${p}/`);
}

/** Sitemap paths that belong to one site: "tools" = tool pages, "voice" = the rest, "all" = everything. */
export function sitemapFor(kind: "tools" | "voice" | "all", paths: readonly string[]): string[] {
  if (kind === "all") return [...paths];
  const listed = new Set(paths);
  // A listed page under a never-moved machine prefix (the reader's /examples/extract/ demo page) is served on every
  // host, but it is tool material: it belongs in the tool host's sitemap, not in the voice site's 25 people pages.
  const machine = (p: string) => !VOICE_KEEP.has(norm(p)) && NEVER_MOVED_PREFIXES.some((x) => norm(p) === x || norm(p).startsWith(`${x}/`));
  return paths.filter((p) => (isToolPagePath(p, listed) || machine(p)) === (kind === "tools"));
}

/**
 * Legal and product pages that describe the pay-per-call API, not the voice product (owner, 27 Nov 2026: "brand bleed").
 * On the voice site a browser is sent to the voice host's own terms, privacy and refunds, support goes to the contact
 * page, and the API's agents page and changelog go to the tool host. On the tool host they are served as they are.
 */
const LEGAL_TO_VOICE = new Set(["/terms", "/privacy", "/refunds"]);
const API_ONLY = new Set(["/agents", "/changelog"]);
const VOICE_HOST_ORIGIN = "https://voice.glyphcall.com";

type Req = { method: string; url: string; header: (name: string) => string | undefined };
type Res = { status: number; contentType: string | null };
const isBrowserPage = (req: Req, res: Res) =>
  req.method === "GET" && res.status === 200 && /text\/html/i.test(res.contentType ?? "") && /text\/html/i.test(req.header("accept") ?? "") && !PAYING_HEADERS.some((n) => req.header(n));

/**
 * Where a browser's GET of a tool page goes when it was asked on any host but the tool host: the same path and query
 * there. Null for everything else (other hosts' machine routes, non-browser clients, payments, voice pages).
 */
export function movedToolPageUrl(req: Req, res: Res, toolOrigin: string | undefined, listed: ReadonlySet<string>, lexHost: string): string | null {
  const target = clean(toolOrigin);
  if (!target || !isBrowserPage(req, res)) return null;
  const url = new URL(req.url);
  const host = url.hostname.toLowerCase();
  if (host === lexHost || `https://${host}` === target.toLowerCase()) return null;
  const p = norm(url.pathname);
  if (LEGAL_TO_VOICE.has(p)) return `${VOICE_HOST_ORIGIN}${p}`;
  if (p === "/support") return "https://glyphcall.com/contact";
  if (API_ONLY.has(p)) return `${target}${p}${url.search}`;
  return isToolPagePath(url.pathname, listed) ? `${target}${url.pathname}${url.search}` : null;
}

/**
 * Where a browser's GET of a non-tool page goes when it was asked on the tool host: the voice site's page, and the
 * catalog (/tools) for the tool host's own front page. Null for tool pages and everything under NEVER_MOVED_PREFIXES.
 */
export function movedVoicePageUrl(req: Req, res: Res, toolOrigin: string | undefined, siteOrigin: string | undefined, listed: ReadonlySet<string>): string | null {
  const target = clean(toolOrigin), site = clean(siteOrigin);
  if (!target || !site || !isBrowserPage(req, res)) return null;
  const url = new URL(req.url);
  if (`https://${url.hostname.toLowerCase()}` !== target.toLowerCase()) return null;
  const p = norm(url.pathname);
  if (p === "/") return `${target}/tools`;
  if (LEGAL_TO_VOICE.has(p) || API_ONLY.has(p) || p === "/support") return null;
  if (isToolPagePath(p, listed) || NEVER_MOVED_PREFIXES.some((x) => p === x || p.startsWith(`${x}/`))) return null;
  return `${site}${url.pathname}${url.search}`;
}
