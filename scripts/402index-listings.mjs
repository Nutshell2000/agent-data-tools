/** Refuse incomplete directory responses before the sync applies any updates. */
export function servicePage(body) {
  if (!Array.isArray(body?.services)) throw new Error("Directory response has no services array");
  return body.services;
}

/** The directory's own count for the query, when it reports one. */
export const serviceTotal = (body) => (Number.isFinite(body?.total) ? body.total : null);

/** Our own listings on a page: entries whose url sits under our origin. A foreign entry is not ours to patch. */
export const ownListings = (page, origin) =>
  page.filter((s) => typeof s?.url === "string" && s.url.startsWith(origin + "/"));

/**
 * The walk stops at the last page (shorter than the page size), at a page that carried no list, and at a
 * repeated page once two in a row bring nothing new. 6 Dec 2026: the directory reported total 2100 while
 * serving 1582 unique entries, and its offset 1400 returned offset 1200's rows exactly - the sync read that
 * one overlapping window as an infinite loop and died on it for four runs in a row. A repeated page is how
 * this directory ends a walk that has already collected everything it will serve, not a loop; two in a row
 * (one glitch window is tolerated) ends it, and the walk stops as soon as it holds the reported total.
 */
export const walkEnds = (page, pageSize, context = {}) => {
  const repeats = context.repeats ?? 0;
  const reportedTotal = context.reportedTotal ?? null;
  const unique = context.unique ?? null;
  if (page.length < pageSize) return true;
  if (repeats >= 2) return true;
  if (reportedTotal !== null && unique !== null && unique >= reportedTotal) return true;
  return false;
};