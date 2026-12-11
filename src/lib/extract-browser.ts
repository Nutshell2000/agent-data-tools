// Browser escalation for the page readers (3 Dec 2026). /extract, /scrape, /page/markdown, /web/fetch and /web/read are
// one $0.002 reader: it fetches a page as a plain HTTP client, which is fast and free. The targets that refuse that
// reader — a bot wall (401/403/451), a target that answered 5xx or timed out, and a page whose content is built by
// JavaScript — cost the buyer a paid call that answered an error. On 3 Dec that was 11 of /scrape's 28 payment attempts
// and 1 of /web/fetch's 5, every one a call the buyer paid for and got a refusal; nothing was charged, so the money was
// safe, but the buyer's job was not done and the sale was lost. The one thing that reads those pages is a real browser,
// which the $0.01 /extract/rendered route already opens. This module opens the same browser for the reader's own call,
// so the buyer is not sent to pay twice for one page.
//
// The rules that keep it safe for the account's money:
//   - it only runs when the plain read FAILED (a call that would otherwise have been a refusal), and only for a failure
//     a browser can plausibly cure (browserWorthy). A missing page, a PDF, a bad URL and a bad input are answered
//     exactly as before.
//   - it never makes an answer worse: if the browser is unavailable, out of its own daily budget, or also fails, the
//     caller's original error stands, so a buyer hears the same honest refusal they would have heard without it.
//   - it takes its own per-UTC-day budget, separate from the browser routes' (BROWSER_DAILY_CAP), so a busy scraping
//     day cannot take /extract/rendered or /screenshot down with it. Past the budget a call degrades to the plain
//     refusal above rather than answering 503.
//   - the answer says what happened: `rendered: true`, a `browser_fallback` warning and the browser named, never passed
//     off as a static read.
// Because the reader can now spend hosted-browser time, those five paths are no longer free-tier tools
// (src/lib/capacity.ts); tests/free-metered.test.cjs reads this module and fails if that is ever forgotten.
// 7 Dec 2026: the tools that read a page as one step of a larger job also escalate, through extractOrBrowser below
// (/summarize, /contents, /pack/web-research, /answers/page-evidence). They were measured losing the same paid calls
// the readers did — 2 of /describe's 9 attempts and 2 of /web/read's 6 on 6 Dec were a target refusing our reader —
// and each of them already runs a model or is metered, so none of them can go back to the free tier for it.
// The search readers keep the plain reader: Brave's terms forbid the browser detour for the resold results.
import { HttpError, type Env } from "./env";
import { takeDailyBudget } from "./daily-cap";
import { withBrowserPage } from "./browser";
import { buildExtraction, browserWorthy, extract, extractOptions } from "../routes/extract";

/** Rendered source is capped at the same 2 MiB a static read holds, so the extractor sees the same input either way. */
const MAX_RENDERED_CHARS = 2 * 1024 * 1024;

/**
 * Browser launches a UTC day for the escalation, and the env setting that overrides them. Its own budget, separate from
 * the browser routes' (BROWSER_DAILY_CAP): a busy scraping day cannot take those routes down with it, and past it the
 * call degrades to the plain refusal instead of answering 503 (lib/daily-cap.ts).
 */
export const EXTRACT_BROWSER_FALLBACK_DAILY_CAP = 25;

/**
 * The page reader as a buyer meets it: the plain read first, and a real browser for the page that read could not take.
 * Same inputs, same output, same price, one call.
 */
export async function extractInBrowser(
  rawUrl: string | undefined,
  maxCharsParam?: string,
  formatParam = "text",
  sectionParam?: string,
  { env, budgetMs, archiveFallback }: { env?: Env; budgetMs?: number; archiveFallback?: boolean } = {},
) {
  const options = extractOptions(rawUrl, maxCharsParam, formatParam, sectionParam);
  const plain = { ...(budgetMs === undefined ? {} : { budgetMs }), ...(archiveFallback === undefined ? {} : { archiveFallback }) };
  try {
    return await extract(rawUrl, maxCharsParam, formatParam, sectionParam, plain);
  } catch (e) {
    // Without the Worker env there is no hosted browser to escalate to, and a failure a browser cannot cure is the
    // caller's own input: in both cases the plain read's error stands, never a 503 about our own capacity.
    if (!env || !browserWorthy(e)) throw e;
    try {
      return await readInBrowser(env, options, e instanceof HttpError ? (e.code ?? e.message.slice(0, 60)) : "unreadable page");
    } catch {
      // The browser is busy, out of its day's budget, or could not render the page either: the caller's own error
      // stands, exactly as it would have without this module.
      throw e;
    }
  }
}

/**
 * extract() with the browser escalation, for the tools that read a page as one step of a larger job: /summarize,
 * /contents, /pack/web-research and /answers/page-evidence. Same Page output and same price as extract(), so the
 * caller's own error handling stays exactly as it was; the only difference is that a page the plain reader could not
 * take (a bot wall, a target answering 5xx, an empty JavaScript shell) is read in a browser instead of failing.
 *
 * The caller passes the Worker env; without one (a local test, or a caller that never had a browser) the plain
 * read's error stands, so nothing changes for them.
 */
export async function extractOrBrowser(
  env: Env | undefined,
  rawUrl: string,
  maxChars = "20000",
  format = "text",
  opts: { budgetMs?: number; archiveFallback?: boolean } = {},
) {
  return extractInBrowser(rawUrl, maxChars, format, undefined, {
    env, ...(opts.budgetMs === undefined ? {} : { budgetMs: opts.budgetMs }), ...(opts.archiveFallback === undefined ? {} : { archiveFallback: opts.archiveFallback }),
  });
}

async function readInBrowser(env: Env, options: ReturnType<typeof extractOptions>, why: string) {
  const { target, maxChars, formatParam, sectionParam } = options;
  await takeDailyBudget(env, "browser-extract", env.EXTRACT_BROWSER_DAILY_CAP, EXTRACT_BROWSER_FALLBACK_DAILY_CAP, "browser read of a page the plain reader could not");
  const page = await withBrowserPage(env, target, { width: 1280, height: 800 }, async (p, status) => ({
    source: await p.content(), finalUrl: p.url(), status,
  }), { readAfterNavigationTimeout: true });
  const result = await buildExtraction({
    target, finalUrl: page.finalUrl, status: page.status ?? 200, contentType: "text/html; rendered",
    source: page.source.slice(0, MAX_RENDERED_CHARS), html: true, markdownSource: false, markdownPath: false,
    inputTruncated: page.source.length > MAX_RENDERED_CHARS, maxChars, formatParam, sectionParam,
  });
  // An operator must be able to see the recovery working (3 Dec 2026: 11 of /scrape's 28 paid attempts were invisible to
  // every panel, because /status counts buyer errors out of its success rate). One line per recovered call, so
  // `wrangler tail` and the funnel's execution_failed together give the recovery rate.
  console.info(`page reader recovered in a browser (${why}): ${target.host}${target.pathname}${target.search}`.slice(0, 200));
  return { ...result, rendered: true,
    warnings: [...result.warnings, "browser_fallback"],
    browser: { source: "Cloudflare Browser Rendering", reason: "the page could not be read as a plain document, so it was read in a browser" } };
}