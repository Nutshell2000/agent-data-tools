// Brings our 402 Index listings' prices and descriptions in line with the live /openapi.json, using the
// verified-domain PATCH. Reads the domain token from .402index-token (git-ignored) and never prints it.
//   node scripts/update-402index-prices.mjs [--dry]
import { readFile } from "node:fs/promises";
import { ownListings, readDirectoryPage } from "./402index-listings.mjs";

const ORIGIN = "https://agent-data-tools.revmesh2074.workers.dev";
const DOMAIN = new URL(ORIGIN).host;
const PAGE = 200;
const DRY = process.argv.includes("--dry");
const token = DRY ? undefined : (await readFile(new URL("../.402index-token", import.meta.url), "utf8")).trim();
const specResponse = await fetch(`${ORIGIN}/openapi.json`, { signal: AbortSignal.timeout(20_000) });
if (!specResponse.ok) throw new Error(`OpenAPI HTTP ${specResponse.status}`);
const spec = await specResponse.json();
if (!spec?.paths || !Object.keys(spec.paths).length) throw new Error("OpenAPI response has no paths");

const ours = [];
const seen = new Set();
let total;
for (let offset = 0; total === undefined || offset < total; offset += PAGE) {
  const url = new URL("https://402index.io/api/v1/services");
  url.search = new URLSearchParams({ q: "agent-data-tools.revmesh2074", sort: "name", order: "asc", limit: String(PAGE), offset: String(offset) }).toString();
  let page;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`directory HTTP ${res.status}`);
      if (res.headers.has("X-402index-Search-Degraded")) throw new Error("Directory search degraded");
      page = readDirectoryPage(await res.json(), offset, PAGE, total, seen);
      break;
    } catch (error) {
      if (attempt === 2) throw new Error(`Incomplete directory at offset ${offset}`, { cause: error });
      await new Promise(resolve => setTimeout(resolve, 5000 * (attempt + 1)));
    }
  }
  total = page.total;
  for (const id of page.ids) seen.add(id);
  ours.push(...ownListings(page.rows, ORIGIN));
}

if (!ours.length) throw new Error(`Directory returned no listings for ${DOMAIN}`);
console.log(`Read ${seen.size}/${total} directory rows, including ${ours.length} listings for ${DOMAIN}`);

let changed = 0, failed = 0;
for (const s of ours) {
  const op = spec.paths[new URL(s.url).pathname]?.[String(s.http_method ?? "GET").toLowerCase()];
  if (!op) continue;
  const price = Number(op["x-payment-info"]?.price?.amount);
  const description = op.description?.slice(0, 480);
  const patch = {};
  if (price && Math.abs(Number(s.price_usd) - price) > 1e-9) patch.price_usd = price;
  if (description && s.description !== description) patch.description = description;
  if (!Object.keys(patch).length) continue;
  if (DRY) { console.log(`${new URL(s.url).pathname}: ${JSON.stringify(patch).slice(0, 120)}`); changed++; continue; }
  const res = await fetch(`https://402index.io/api/v1/services/${s.id}`, {
    method: "PATCH", signal: AbortSignal.timeout(20_000), headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: DOMAIN, verification_token: token, ...patch }),
  });
  if (res.ok) changed++; else { failed++; console.log(`${new URL(s.url).pathname} -> ${res.status} ${(await res.text()).slice(0, 160)}`); }
  if (res.status === 429) await new Promise((r) => setTimeout(r, 60_000));
  await new Promise((r) => setTimeout(r, 1_500));
}
console.log(`${ours.length} listings, ${changed} ${DRY ? "would change" : "updated"}, ${failed} failed`);
if (failed) process.exitCode = 1;
