/**
 * Whether "/" should get the HTML page rather than the JSON service card. Browsers ask for
 * text/html, but directory scrapers (x402scan's metadata scraper, link unfurlers) send a
 * browser-style User-Agent with no Accept header and read <title>, meta and OpenGraph tags.
 * Programs that want JSON say so, or send a non-browser User-Agent, and keep getting the card.
 *
 * 25 Nov 2026: the old rule guessed "is this a browser?" from a `Mozilla/` prefix, which quietly
 * sent the tool-call JSON card to every client whose User-Agent does not start with Mozilla/ —
 * including the AI answer engines (GPTBot, ClaudeBot, OpenAI-SearchBot, DuckDuckBot) and every
 * social unfurler (Slackbot, Twitterbot, WhatsApp, LinkedInBot, facebookexternalhit). Search
 * crawlers happened to start with Mozilla/, which is why nobody noticed. A link preview showed
 * the pay-per-call developer product instead of the voice homepage.
 *
 * The question that matters is not "is this a browser" but "is this a machine that asked for the
 * JSON card". Only those two get it: an explicit `Accept: application/json`, or a plain HTTP
 * library. Everything else — crawlers, unfurlers, AI agents, anything recognisable — gets the
 * page. `/mcp`, `/openapi.json`, `/llms.txt`, `/tools/*` and `/​.well-known/x402` are unchanged:
 * they are separate routes that always answer JSON, so router revenue is untouched.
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
  if (a.includes("*/*") || a === "" || a.includes("application/xml") || a.includes("text/xml")) return true;
  return true;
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
    ua.startsWith("php/")
  );
}
