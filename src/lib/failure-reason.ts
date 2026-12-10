/** Paths queued with this prefix are failure reasons (request-metrics.ts), counted in the day's errors: row (metrics.ts). */
export const FAILURE_PREFIX = "#err ";

/**
 * A failed call's status and error message with whatever the caller sent taken out (URLs, e-mail addresses, domains,
 * hex values, quoted values, numbers), so failures can be counted by kind without storing anyone's input.
 *
 * The one number that survives is the target's own HTTP status, because it is not the caller's input and it is the
 * only thing that tells the kinds apart: a bot wall (401/403/451), a dead URL (404/410) and a source that is
 * failing (5xx) were all reading "HTTP N" on /status, so a buyer-facing failure could not be diagnosed at all
 * (5 Dec 2026: a week of /scrape's 15 failed paid calls sat on the watch list as "the site refused automated
 * access (HTTP N)"). lib/fetch.ts writes `HTTP ${status}` itself, and nothing a caller sends reaches these
 * messages unreplaced - a URL, an e-mail, a hex value, a quoted value and a dotted name are replaced below - so
 * only the status word's three digits are protected through the clean-up.
 */
const HTTP_STATUS = /\bHTTP\s?(\d{3})\b/gi;

export function failureReason(status: number, message: unknown): string {
  const text = typeof message === "string" ? message : "";
  // Park each status behind a private-use character (no digits, so the clean-up below cannot touch it) and put
  // the original text back afterwards.
  const kept = new Map<number, string>();
  const marked = text.replace(HTTP_STATUS, (match) => {
    const code = 0xe000 + kept.size;
    kept.set(code, match);
    return String.fromCodePoint(code);
  });
  const clean = marked
    .replace(/https?:\/\/\S+/gi, "<url>")
    .replace(/[^\s@]+@[^\s@]+/g, "<email>")
    .replace(/0x[0-9a-f]{4,}/gi, "<hex>")
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "<value>")
    .replace(/\b[\w-]+(\.[\w-]+)+\b/g, "<name>")
    .replace(/\d+/g, "N")
    .replace(/[\uE000-\uF8FF]/g, (ch) => kept.get(ch.codePointAt(0)!) ?? ch)
    .replace(/\s+/g, " ").trim().slice(0, 100);
  return `${status} ${clean || "no message"}`;
}

/** Status of a refused payment in a failure reason: /status lists these apart from tool failures, as paymentRefusals. */
export const REFUSED_PAYMENT = 402;

/**
 * Why a payment attempt was refused. Our v1 messages echo unquoted values from the caller's payment (network, version,
 * amount), which must not reach the public /status, so those parts go before the usual clean-up.
 */
export function refusalReason(message: unknown): string {
  const text = typeof message === "string" ? message : "";
  return failureReason(REFUSED_PAYMENT, text.replace(/\s*\(got [^)]*\)/g, "").replace(/^network .*? is not accepted.*$/s, "network is not accepted"));
}
