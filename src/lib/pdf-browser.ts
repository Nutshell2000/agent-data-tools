// A PDF that the plain fetch could not take, read in the hosted browser (9 Dec 2026).
//
// /status showed 4 of 12 paid /pdf/text calls in seven days ending "the site refused automated access (HTTP 403)", after
// the Internet Archive had no copy either. The page readers already re-read such pages in Cloudflare Browser Rendering
// (lib/extract-browser.ts); this does the same for a PDF. A real browser opens the site's own address, then asks for the
// PDF from inside that page, so the request carries whatever the site gave the browser on its own page. Nothing is
// spoofed and nothing is solved: a site that shows an interactive challenge still refuses, and the caller's own error
// stands. The bytes come back in slices so no single message is large.
//
// It spends the same per-day escalation budget as the page readers (EXTRACT_BROWSER_DAILY_CAP), never the browser
// routes' budget, and every guard of withBrowserPage applies (each request, including the PDF's, passes parseTarget).
import type { Env } from "./env";
import { HttpError } from "./env";
import { withBrowserPage } from "./browser";
import { takeDailyBudget } from "./daily-cap";
import { EXTRACT_BROWSER_FALLBACK_DAILY_CAP } from "./extract-browser";
import { usePdfBrowser } from "../routes/pdf";

const SLICE = 384 * 1024;

/** The in-page script that fetches the PDF and keeps its bytes on the page; answers status, size and content type. */
export const fetchScript = (url: string, maxBytes: number) => `(async () => {
  try {
    const r = await fetch(${JSON.stringify(url)}, { credentials: "include", redirect: "follow" });
    const type = r.headers.get("content-type") || "";
    if (!r.ok) return JSON.stringify({ status: r.status, size: 0, type });
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length > ${maxBytes}) return JSON.stringify({ status: 413, size: b.length, type });
    globalThis.__adtPdf = b;
    return JSON.stringify({ status: r.status, size: b.length, type });
  } catch (e) { return JSON.stringify({ status: 0, size: 0, type: "", error: String(e).slice(0, 120) }); }
})()`;

/** The in-page script that answers one slice of the kept bytes as base64. */
export const sliceScript = (offset: number, length: number) => `(() => {
  const b = globalThis.__adtPdf.subarray(${offset}, ${offset + length});
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, Array.from(b.subarray(i, i + 8192)));
  return btoa(s);
})()`;

export const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** The PDF's bytes as the hosted browser reads them, or an HttpError; never returns a non-PDF. */
export async function pdfInBrowser(env: Env, target: URL, maxBytes: number): Promise<{ bytes: Uint8Array; url: string }> {
  if (!env.BROWSER) throw new HttpError(503, "the hosted browser is not available in this environment");
  await takeDailyBudget(env, "browser-extract", env.EXTRACT_BROWSER_DAILY_CAP, EXTRACT_BROWSER_FALLBACK_DAILY_CAP, "browser read of a PDF the plain fetch could not");
  const home = new URL("/", target);
  return withBrowserPage(env, home, { width: 1280, height: 800 }, async (page) => {
    const info = JSON.parse(String(await page.evaluate(fetchScript(target.href, maxBytes)))) as { status: number; size: number; type: string };
    if (info.status === 413) throw new HttpError(422, `the PDF is larger than ${Math.round(maxBytes / 1_000_000)} MB (nothing was charged)`);
    if (info.status < 200 || info.status >= 300 || !info.size) throw new HttpError(422, `the browser could not read the PDF either (HTTP ${info.status || "error"})`);
    const bytes = new Uint8Array(info.size);
    for (let at = 0; at < info.size; at += SLICE) bytes.set(fromBase64(String(await page.evaluate(sliceScript(at, Math.min(SLICE, info.size - at))))), at);
    // A site can answer the browser 200 with a web page (a login or challenge); only real PDF bytes count as recovered.
    if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) throw new HttpError(422, "the browser was answered a web page, not the PDF");
    console.info(`pdf read recovered in a browser: ${target.host}${target.pathname}`.slice(0, 200));
    return { bytes, url: target.href };
  });
}

usePdfBrowser(pdfInBrowser);
