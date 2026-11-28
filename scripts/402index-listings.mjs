// 402 Index listing pages: the /api/v1/services walk that update-402index-prices.mjs pages through.
//
// The directory answers JSON, and a rate-limited or failed answer is a body with no `services` list.
// Measured 28 Nov 2026 03:00 UTC: the scheduled price sync died after six minutes of paging with
// "Cannot read properties of undefined (reading 'filter')" on exactly such a page, and e-mailed a failure.
// A page that carries no list ends the walk instead: the job keeps the listings it already holds and
// still reports what it did.

/** The services on one page. A page with no list (or with a non-array one) reads as no services at all. */
export const servicePage = (body) => (Array.isArray(body?.services) ? body.services : []);

/** Our own listings on a page: entries whose url sits under our origin. A foreign entry is not ours to patch. */
export const ownListings = (page, origin) =>
  page.filter((s) => typeof s?.url === "string" && s.url.startsWith(origin));

/** The walk stops at the last page (shorter than the page size) or at a page that carried no list. */
export const walkEnds = (page, pageSize) => page.length < pageSize;