/** Refuse incomplete directory responses before the sync applies any updates. */
export function servicePage(body) {
  if (!Array.isArray(body?.services)) throw new Error("Directory response has no services array");
  return body.services;
}

/** Our own listings on a page: entries whose url sits under our origin. A foreign entry is not ours to patch. */
export const ownListings = (page, origin) =>
  page.filter((s) => typeof s?.url === "string" && s.url.startsWith(origin + "/"));

/** The walk stops at the last page (shorter than the page size) or at a page that carried no list. */
export const walkEnds = (page, pageSize) => page.length < pageSize;