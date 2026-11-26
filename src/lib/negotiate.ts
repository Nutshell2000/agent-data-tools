/**
 * Whether a route should answer with its HTML page rather than the JSON card.
 *
 * There are two contracts, and mixing them broke real routes on 26 Nov 2026:
 *
 * - `prefersHtmlApi` is the ORIGINAL rule, for the machine-facing routes (voice test keys, free
 *   keys, credits, the reader endpoints). Those callers hand out keys and read JSON, and their
 *   tests (and every program that calls them) depend on the exact behaviour below: an explicit
 *   Accept decides, and anything else is JSON unless the User-Agent starts with Mozilla/.
 * - `prefersHtml` is the front-door rule ("/", and only "/"): the question is not "is this a
 *   browser" but "is this a machine that asked for the JSON card". Only those two get the card:
 *   an explicit `Accept: application/json`, or a plain HTTP library. Everything else — crawlers,
 *   unfurlers, AI answer engines, anything unrecognised — gets the page.
 *
 * 25 Nov 2026 the front door used `prefersHtmlApi`, which guessed "is this a browser" from a
 * `Mozilla/` prefix and quietly sent the tool-call JSON card to every client whose User-Agent
 * does not start with Mozilla/ — including the AI answer engines (GPTBot, ClaudeBot,
 * OpenAI-SearchBot, DuckDuckBot) and every social unfurler (Slackbot, Twitterbot, WhatsApp,
 * LinkedInBot, facebookexternalhit). Search crawlers happened to start with Mozilla/, which is
 * why nobody noticed. A link preview showed the pay-per-call developer product instead of the
 * voice homepage. When the new rule first replaced the shared function, its `no Accept -> page`
 * fallthrough leaked into the API routes and a no-Accept program got an HTML page where a key
 * was issued as JSON — two voice-api tests caught it in CI. Hence the split.
 *
 * `/mcp`, `/openapi.json`, `/llms.txt`, `/tools/*` and `/.well-known/x402` are separate routes
 * that always answer JSON, so router revenue is untouched either way.
 */
export function prefersHtml(accept: string | undefined, userAgent: string | undefined): boolean {
  const a = (accept ?? "").toLowerCase();
  if (a.includes("text/html")) return true;
  if (a.includes("application/json")) return false;
  if (a.includes("text/plain") || a.includes("text/markdown")) return false;
  // Machine clients that know what they want ask for JSON by name; a browser-style Accept with no
  // preference means a reader, so the page is the right answer. The library list below only has to
  // catch the common ones — anything unrecognised now falls through to the page.
  if (isHttpLibrary(userAgent)) return false;
  return true;
}

/** The original rule, for the machine-facing routes. Keep in sync with their tests (tests/voice-api.test.cjs). */
export function prefersHtmlApi(accept: string | undefined, userAgent: string | undefined): boolean {
  const a = (accept ?? "").toLowerCase();
  if (a.includes("text/html")) return true;
  if (a.includes("application/json")) return false;
  return /^mozilla\//i.test(userAgent ?? "");
}

/** Clients that are code, not a reader: HTTP libraries and terminal tools. They ask for JSON
 *  without saying so, and get the card. Crawlers and unfurlers are deliberately NOT in this list. */
function isHttpLibrary(userAgent: string | undefined): boolean {
  const ua = (userAgent ?? "").toLowerCase().trim();
  if (!ua) return true; // no User-Agent at all is a program (curl -H 'User-Agent:' and friends)
  if (ua.startsWith("mozilla/")) return false; // a browser or a browser-shaped crawler
  return (
    ua.startsWith("curl/") ||
    ua.startsWith("wget/") ||
    ua.startsWith("python-requests") ||
    ua.startsWith("python-urllib") ||
    ua.startsWith("httpx") ||
    ua.startsWith("go-http-client") ||
    ua.startsWith("okhttp") ||
    ua.startsWith("java/") ||
    ua.startsWith("axios") ||
    ua.startsWith("node-fetch") ||
    ua.startsWith("got ") ||
    ua.startsWith("postman") ||
    ua.startsWith("insomnia") ||
    ua.startsWith("httpie") ||
    ua.startsWith("powershell") ||
    ua.startsWith("libwww-perl") ||
    ua.startsWith("guzzle") ||
    ua.startsWith("aiohttp") ||
    ua.startsWith("ruby") ||
    ua.startsWith("php/") ||
    ua === "node" || ua.startsWith("node/") || // bare `node` UA (scripts); pinned by tests/listing-quality.test.cjs
    ua.startsWith("deno/") ||
    ua.startsWith("bun/")
  );
}
