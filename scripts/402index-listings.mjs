/** Refuse incomplete directory responses before the sync applies any updates. */
export function servicePage(body) {
  if (!Array.isArray(body?.services)) throw new Error("Directory response has no services array");
  return body.services;
}

/** Our own listings on a page: entries whose url sits under our origin. A foreign entry is not ours to patch. */
export const ownListings = (page, origin) =>
  page.filter((s) => typeof s?.url === "string" && s.url.startsWith(origin + "/"));

/** Validate the entire page before counting any of its rows. */
export function readDirectoryPage(body, offset, limit, total, seen) {
  const rows = servicePage(body);
  if (!Number.isSafeInteger(body.total) || body.total < offset ||
      (total !== undefined && body.total !== total) ||
      body.offset !== offset || body.limit !== limit ||
      rows.length !== Math.min(limit, body.total - offset)) {
    throw new Error("Directory pagination metadata changed or the page is incomplete");
  }
  const ids = new Set();
  for (const row of rows) {
    const id = row?.id;
    if ((!Number.isSafeInteger(id) && (typeof id !== "string" || !id.trim())) ||
        ids.has(String(id)) || seen.has(String(id))) {
      throw new Error("Directory returned a missing or repeated listing ID");
    }
    ids.add(String(id));
  }
  return { rows, ids, total: body.total };
}
