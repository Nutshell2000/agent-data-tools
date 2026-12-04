// Stripe checkout links are not for crawlers (4 Dec 2026). Opening a Stripe payment link creates a checkout session, so a
// crawler that follows our buy buttons opens real sessions: one day it opened about 280 of them in two bursts, all of
// them carrying a tool's example request taken from the /credits?back=… page each tool page links to. Every link to a
// Stripe checkout or the plan portal is marked rel="nofollow" (a rel the anchor already has is kept), and the
// per-request /credits?back=… copies of the credits page are kept out of search indexes. People see no difference.

const CHECKOUT = /^https:\/\/(buy|billing|checkout)\.stripe\.com\//i;

/** Adds rel="nofollow" to every anchor whose href is a Stripe checkout or portal link. */
export function withNofollowCheckout(html: string): string {
  if (!/stripe\.com\//i.test(html)) return html;
  return html.replace(/<a\b[^>]*>/gi, (tag) => {
    const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    const url = href ? (href[1] ?? href[2] ?? "").replace(/&amp;/g, "&") : "";
    if (!CHECKOUT.test(url)) return tag;
    const rel = /\srel\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (!rel) return tag.replace(/^<a\b/i, '<a rel="nofollow"');
    const values = (rel[1] ?? rel[2] ?? "").split(/\s+/).filter(Boolean);
    if (values.some((v) => v.toLowerCase() === "nofollow")) return tag;
    return tag.replace(rel[0], ` rel="${[...values, "nofollow"].join(" ")}"`);
  });
}

/** A credits page built for one tool request (?back=…) is a copy of /credits: never indexed, its links never followed. */
export const isPerRequestCreditsPage = (url: URL): boolean => url.pathname === "/credits" && url.searchParams.has("back");
