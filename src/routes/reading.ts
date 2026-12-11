// Reading tools beyond one page at a time (11 Dec 2026). Agents that read pages mostly want one of two more things
// than the whole text: only the part that answers a question (cheaper to hand a model), or several pages of a site
// without choosing each URL first. Neither calls a model or a paid upstream: /page/find ranks the page's own passages
// with BM25, and /site/crawl follows same-site links with the plain reader.
import { entry, need, num, opt, type Entry } from "../family";
import { HttpError, type Env } from "../lib/env";
import { fetchPublic, parseTarget, refuseOwnHost, capBytes } from "../lib/fetch";
import { clipMarkdown } from "../lib/markdown";
import { extractOrBrowser } from "../lib/extract-browser";
import { extract } from "./extract";
import { robotsVerdict } from "./lookups";

// ---- passages and ranking ----

export type Passage = { heading: string; text: string };
const PASSAGE_CHARS = 600, PASSAGE_MAX = 1500;

/** A long table or one huge line, cut at line breaks (or sentence ends, or spaces) into pieces of passage size. */
function pieces(text: string): string[] {
  if (text.length <= PASSAGE_MAX * 2) return [text];
  const out: string[] = [];
  let piece = "";
  for (let line of text.split("\n")) {
    while (line.length > PASSAGE_MAX) {
      const head = line.slice(0, PASSAGE_MAX);
      const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf("。"));
      const at = sentence >= PASSAGE_CHARS ? sentence + 1 : head.lastIndexOf(" ") >= PASSAGE_CHARS ? head.lastIndexOf(" ") : PASSAGE_MAX;
      if (piece) { out.push(piece); piece = ""; }
      out.push(line.slice(0, at).trim());
      line = line.slice(at).trim();
    }
    if (piece && piece.length + line.length + 1 > PASSAGE_MAX) { out.push(piece); piece = ""; }
    piece = piece ? `${piece}\n${line}` : line;
  }
  if (piece) out.push(piece);
  return out.filter(Boolean);
}

/** Markdown cut into passages of a few paragraphs, each carrying the headings it sits under. Code fences stay whole. */
export function passages(markdown: string): Passage[] {
  const out: Passage[] = [];
  const path: { level: number; text: string }[] = [];
  let buffer: string[] = [], size = 0, fence = "";
  const flush = () => {
    const text = buffer.join("\n").trim();
    buffer = []; size = 0;
    const heading = path.map((h) => h.text).join(" > ");
    if (text) for (const piece of pieces(text)) out.push({ heading, text: piece });
  };
  for (const line of markdown.split("\n")) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && (!fence || (mark[0] === fence[0] && mark.length >= fence.length))) fence = fence ? "" : mark;
    const head = fence ? null : /^(#{1,6})\s+(.*)$/.exec(line);
    if (head) {
      flush();
      const level = head[1].length;
      while (path.length && path[path.length - 1].level >= level) path.pop();
      path.push({ level, text: head[2].replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\\(.)/g, "$1").trim() });
      continue;
    }
    buffer.push(line);
    size += line.length + 1;
    if ((!fence && !line.trim() && size >= PASSAGE_CHARS) || (size >= PASSAGE_MAX && !line.includes("|"))) flush();
  }
  flush();
  return out;
}

const STOP = new Set("a an and are as at be by can do does for from how i in is it its of on or that the this to was what when where which who why will with you your".split(" "));
/** Words of any script, lower-cased, with a plural "s" folded; CJK characters count one by one. */
export function terms(value: string): string[] {
  const words = value.toLowerCase().normalize("NFKC").match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}]+/gu) ?? [];
  return words.map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

/** BM25 over the page's own passages; passages with none of the query's words are left out. */
export function rankPassages(all: Passage[], query: string, top: number) {
  let wanted = [...new Set(terms(query))];
  const meaningful = wanted.filter((w) => !STOP.has(w));
  if (meaningful.length) wanted = meaningful;
  if (!wanted.length) throw new HttpError(400, "query needs at least one word");
  // Headings count with their passage, and link targets do not count at all (a word in a URL is not an answer).
  const docs = all.map((p) => terms(`${p.heading}\n${p.text.replace(/\]\([^)]*\)/g, "]")}`));
  const average = docs.reduce((n, d) => n + d.length, 0) / (docs.length || 1);
  const found = docs.map((d) => {
    const counts = new Map<string, number>();
    for (const w of d) counts.set(w, (counts.get(w) ?? 0) + 1);
    return counts;
  });
  const idf = new Map(wanted.map((w) => {
    const n = found.filter((c) => c.has(w)).length;
    return [w, Math.log(1 + (docs.length - n + 0.5) / (n + 0.5))];
  }));
  return all
    .map((p, i) => {
      let score = 0, matched = 0;
      for (const w of wanted) {
        const f = found[i].get(w) ?? 0;
        if (!f) continue;
        matched++;
        score += idf.get(w)! * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * docs[i].length / (average || 1)));
      }
      return { ...p, order: i, score, matched };
    })
    .filter((p) => p.matched > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, top)
    .map((p) => ({ score: Math.round(p.score * 1000) / 1000, wordsMatched: p.matched, wordsAsked: wanted.length, position: p.order + 1, heading: p.heading, text: p.text }));
}

type Read = { url: string; finalUrl: string; title: string | null; markdown?: string; textLength: number; truncated: boolean; warnings: string[]; links: { href: string; text: string }[] };

export async function findInPage(env: Env | undefined, url: string, query: string, top: number) {
  const page = await extractOrBrowser(env, url, "100000", "markdown") as unknown as Read;
  const all = passages(page.markdown ?? "");
  const results = rankPassages(all, query, top);
  if (!results.length) throw new HttpError(422, `no passage on this page mentions the query words (${all.length} passages searched); try other words, or read the page with /extract (nothing was charged)`, "NO_MATCH");
  return { url: page.url, finalUrl: page.finalUrl, title: page.title, query, passages: results, passagesSearched: all.length, pageChars: page.textLength, returnedChars: results.reduce((n, r) => n + r.text.length, 0), pageTruncated: page.truncated, warnings: page.warnings };
}

// ---- crawl ----

const CRAWL_MS = 22_000, PAGE_MS = 8_000, PARALLEL = 4;
/** Our own product token in robots.txt, as sent in the User-Agent. */
const ROBOTS_AGENT = "agent-data-tools";
const NOT_PAGES = /\.(?:png|jpe?g|gif|webp|svg|ico|css|js|mjs|json|xml|zip|gz|tgz|rar|7z|exe|dmg|apk|mp[34]|webm|mov|woff2?|ttf|eot|wasm)$/i;

const siteOf = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, "");

async function robotsFor(start: URL): Promise<string> {
  try {
    const res = await fetchPublic(new URL("/robots.txt", start), "text/plain", [], { budgetMs: 4000, cacheSeconds: 600, maxBytes: 200_000 });
    if (!/^text\/plain/i.test(res.headers.get("content-type") ?? "")) { await res.body?.cancel(); return ""; }
    return await new Response(capBytes(res.body!, 200_000, () => {})).text();
  } catch {
    return ""; // no robots.txt, or it cannot be read: nothing is disallowed
  }
}

export async function crawl(env: Env | undefined, url: string, maxPages: number, maxChars: number, include: string | undefined) {
  const start = parseTarget(url);
  refuseOwnHost(start);
  const deadline = Date.now() + CRAWL_MS;
  let site = siteOf(start);
  const robots = await robotsFor(start);
  const key = (u: URL) => `${siteOf(u)}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  const queue: { url: URL; depth: number }[] = [{ url: start, depth: 0 }];
  const seen = new Set([key(start)]), done = new Set<string>();
  const pages: Record<string, unknown>[] = [], failed: { url: string; error: string }[] = [];
  let disallowed = 0, attempts = 0, first: unknown;

  const visit = async (item: { url: URL; depth: number }) => {
    try {
      // Only the start page may use the hosted browser (one render a call): a bot wall or a JavaScript-built front
      // page would otherwise end the whole crawl. Pages found from it use the plain reader.
      const plain = { budgetMs: PAGE_MS, archiveFallback: false };
      const r = (item.depth === 0
        ? await extractOrBrowser(env, item.url.href, "100000", "markdown", plain)
        : await extract(item.url.href, "100000", "markdown", undefined, plain)) as unknown as Read;
      const final = new URL(r.finalUrl);
      // The start page may redirect to the site's real host (example.com to docs.example.com); links then stay there.
      if (item.depth === 0) site = siteOf(final);
      else if (siteOf(final) !== site) return;
      if (done.has(key(final))) return;
      done.add(key(final));
      seen.add(key(final));
      const markdown = clipMarkdown(r.markdown ?? "", maxChars);
      pages.push({ url: r.finalUrl, title: r.title, depth: item.depth, markdown, textLength: r.textLength, truncated: r.truncated || markdown.length < (r.markdown ?? "").length });
      for (const link of r.links) {
        let next: URL;
        try { next = parseTarget(link.href); } catch { continue; }
        next.hash = "";
        if (siteOf(next) !== site || NOT_PAGES.test(next.pathname) || seen.has(key(next))) continue;
        if (include && !next.pathname.includes(include)) continue;
        seen.add(key(next));
        if (!robotsVerdict(robots, ROBOTS_AGENT, next.pathname + next.search).allowed) { disallowed++; continue; }
        queue.push({ url: next, depth: item.depth + 1 });
      }
    } catch (e) {
      if (item.depth === 0) first = e;
      failed.push({ url: item.url.href, error: e instanceof HttpError ? e.message : "the page could not be read" });
    }
  };

  // Breadth first, a few at a time. Attempts are bounded too, so a site of dead links cannot run the call long.
  while (queue.length && pages.length < maxPages && attempts < maxPages * 2 && Date.now() < deadline) {
    const batch = queue.splice(0, attempts === 0 ? 1 : Math.min(PARALLEL, maxPages - pages.length, maxPages * 2 - attempts));
    attempts += batch.length;
    await Promise.all(batch.map(visit));
  }
  if (!pages.length) {
    if (first instanceof HttpError) throw first;
    throw new HttpError(422, "no page could be read; nothing was charged");
  }
  return { start: start.href, pagesRead: pages.length, pages, failed: failed.slice(0, 20), skippedByRobots: disallowed, moreLinksFound: queue.length, stopped: pages.length >= maxPages ? "page_limit" : Date.now() >= deadline ? "time_limit" : queue.length ? "attempt_limit" : "no_more_links" };
}

export const READING: Entry[] = [
  entry("/page/find", "Search inside a web page: only the passages that answer your query",
    "Get just the parts of a long page or PDF that match a question: send url and query, receive the best passages with their section headings and a score, instead of the whole text. Ranked by word relevance (BM25), no model, nothing rewritten. A bot wall or empty JavaScript page is re-read in a hosted browser at the same price. No match is not charged. Use to answer from docs, long articles or reports without filling your context.",
    ["find-in-page", "page-search", "passage-retrieval", "rag", "web-reading"], {
      url: { type: "string", description: "Absolute public http(s) URL of a page or PDF", required: true, example: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/402" },
      query: { type: "string", description: "What you are looking for, in a few words", required: true, example: "when is 402 used" },
      top: { type: "integer", description: "Passages to return, 1 to 10 (default 3)", example: 3 },
    },
    { url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/402", finalUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/402", title: "402 Payment Required - HTTP | MDN", query: "when is 402 used", passages: [{ score: 2.41, wordsMatched: 2, wordsAsked: 2, position: 1, heading: "402 Payment Required", text: "The HTTP 402 Payment Required client error response status code is a nonstandard response status code reserved for future use." }], passagesSearched: 6, pageChars: 2307, returnedChars: 124, pageTruncated: false, warnings: [] },
    (env, q) => findInPage(env, need(q, "url", 4096), need(q, "query", 300), num(q, "top", { min: 1, max: 10, fallback: 3, integer: true })),
    "$0.002"),

  entry("/site/crawl", "Website crawler: read up to 10 pages of a site as Markdown",
    "Crawl a site from one URL: follows same-site links and returns up to 10 pages as clean Markdown with title and depth. Keep to a folder with include (such as /docs/). Follows robots.txt, skips files and other sites, lists failed pages. A blocked or JavaScript-built start page is read in a hosted browser, other pages by the plain reader. Use to load documentation or a small site into an agent without listing URLs.",
    ["crawler", "web-crawl", "site-to-markdown", "documentation", "rag"], {
      url: { type: "string", description: "Page to start from", required: true, example: "https://www.iana.org/help/example-domains" },
      maxPages: { type: "integer", description: "Most pages to read, 1 to 10 (default 5)", example: 3 },
      maxChars: { type: "integer", description: "Characters of Markdown per page, 500 to 20000 (default 4000)", example: 2000 },
      include: { type: "string", description: "Follow only links whose path contains this, such as /docs/", example: "/help/" },
    },
    { start: "https://www.iana.org/help/example-domains", pagesRead: 1, pages: [{ url: "https://www.iana.org/help/example-domains", title: "Example Domains", depth: 0, markdown: "# Example Domains\n\nAs described in RFC 2606 and RFC 6761, a number of domains are maintained for documentation purposes.", textLength: 104, truncated: false }], failed: [], skippedByRobots: 0, moreLinksFound: 0, stopped: "no_more_links" },
    (env, q) => crawl(env, need(q, "url", 4096), num(q, "maxPages", { min: 1, max: 10, fallback: 5, integer: true }), num(q, "maxChars", { min: 500, max: 20_000, fallback: 4000, integer: true }), opt(q, "include", 200)),
    "$0.01"),
];
