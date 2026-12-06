// Brings our 402 Index listings' prices and descriptions in line with the live /openapi.json, using the
// verified-domain PATCH. Reads the domain token from .402index-token (git-ignored) and never prints it.
//   node scripts/update-402index-prices.mjs [--dry]
import { readFile } from "node:fs/promises";
import { ownListings, servicePage, serviceTotal, walkEnds } from "./402index-listings.mjs";

const ORIGIN = "https://agent-data-tools.revmesh2074.workers.dev";
const DOMAIN = new URL(ORIGIN).host;
const PAGE = 200;
const DRY = process.argv.includes("--dry");
const token = (await readFile(new URL("../.402index-token", import.meta.url), "utf8")).trim();
const spec = await (await fetch(`${ORIGIN}/openapi.json`)).json();

const ours = [];
const seen = new Set();
let reportedTotal = null;
let repeats = 0;
for (let offset = 0; ; offset += PAGE) {
  const url = new URL("https://402index.io/api/v1/services");
  url.search = new URLSearchParams({ q: "agent-data-tools.revmesh2074", limit: String(PAGE), offset: String(offset) }).toString();
  let page;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`directory HTTP ${res.status}`);
      const body = await res.json();
      page = servicePage(body);
      reportedTotal = serviceTotal(body) ?? reportedTotal;
      break;
    } catch (error) {
      if (attempt === 2) throw new Error(`Incomplete directory at offset ${offset}`, { cause: error });
      await new Promise(resolve => setTimeout(resolve, 5000 * (attempt + 1)));
    }
  }
  const fresh = page.filter(row => typeof row?.id === "string" && !seen.has(row.id));
  // A page that repeats an earlier window: the directory's way of ending a walk it has already served
  // (6 Dec 2026: it reported 2100 entries and served 1582, repeating offset 1200 at offset 1400).
  repeats = page.length && !fresh.length ? repeats + 1 : 0;
  for (const row of fresh) seen.add(row.id);
  ours.push(...ownListings(fresh, ORIGIN));
  if (walkEnds(page, PAGE, { repeats, reportedTotal, unique: seen.size })) {
    if (repeats) console.log(`402Index repeated a page at offset ${offset}; the walk ends with ${seen.size} unique listings`);
    break;
  }
  if (offset >= 20 * PAGE) {
    console.log(`402Index kept serving new pages past ${offset}; stopping the walk with ${seen.size} unique listings`);
    break;
  }
}
if (reportedTotal !== null && seen.size < reportedTotal) {
  console.log(`402Index reported ${reportedTotal} entries for this query and served ${seen.size} unique ones`);
}

let changed = 0, failed = 0;
for (const s of ours) {
  const op = spec.paths[new URL(s.url).pathname]?.get;
  if (!op) continue;
  const price = Number(op["x-payment-info"]?.price?.amount);
  const description = op.description?.slice(0, 480);
  const patch = {};
  if (price && Math.abs(Number(s.price_usd) - price) > 1e-9) patch.price_usd = price;
  if (description && s.description !== description) patch.description = description;
  if (!Object.keys(patch).length) continue;
  if (DRY) { console.log(`${new URL(s.url).pathname}: ${JSON.stringify(patch).slice(0, 120)}`); changed++; continue; }
  const res = await fetch(`https://402index.io/api/v1/services/${s.id}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain: DOMAIN, verification_token: token, ...patch }),
  });
  if (res.ok) changed++; else { failed++; console.log(`${new URL(s.url).pathname} -> ${res.status} ${(await res.text()).slice(0, 160)}`); }
  if (res.status === 429) await new Promise((r) => setTimeout(r, 60_000));
  await new Promise((r) => setTimeout(r, 1_500));
}
console.log(`${ours.length} listings, ${changed} ${DRY ? "would change" : "updated"}, ${failed} failed`);
if (failed) process.exitCode = 1;
