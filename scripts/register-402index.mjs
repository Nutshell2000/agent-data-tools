// Registers our endpoints that are not yet on 402 Index (free; the index probes each URL for a valid
// x402 challenge). Its limit is 10 registrations per hour per IP, so calls are spaced 6.5 minutes apart.
//   node scripts/register-402index.mjs [--dry]
const ORIGIN = "https://agent-data-tools.revmesh2074.workers.dev";
const DRY = process.argv.includes("--dry");
const GAP_MS = 6.5 * 60 * 1000;

const listed = new Set();
for (let offset = 0; offset < 2000; offset += 200) {
  // The index answers a search page with no `services` list from time to time (upstream error, rate limit).
  // Read the page defensively: a page we cannot read ends the walk rather than crashing before any registration.
  const r = await (await fetch(`https://402index.io/api/v1/services?q=agent-data-tools.revmesh2074&limit=200&offset=${offset}`)).json();
  const page = Array.isArray(r?.services) ? r.services : null;
  if (!page) {
    console.log(`402index answered no services list at offset ${offset}; stopping the walk`);
    break;
  }
  for (const s of page) if (s?.url?.startsWith(ORIGIN)) listed.add(new URL(s.url).pathname);
  if (page.length < 200) break;
}

const spec = await (await fetch(`${ORIGIN}/openapi.json`)).json();
const category = (path) =>
  /^\/(base|eth|arb|op|polygon)\//.test(path) ? "blockchain/onchain-data"
  : /^\/(holidays|wikipedia|dictionary|earthquakes|air-quality|uv|geocode|elevation|sun|moon|country|crypto|npm|pypi|hackernews|iss)/.test(path) ? "data/public-data"
  : /^\/(coin|dice|random|magic-8-ball|yes-no)/.test(path) ? "entertainment/random"
  : "developer-tools/utilities";

// --skip=/a,/b leaves out paths that are about to be paused.
const skip = new Set((process.argv.find((a) => a.startsWith("--skip="))?.slice(7) ?? "").split(",").filter(Boolean));
// Only x402 routes: 402 Index probes for an x402 challenge, and the MPP credit packs answer MPP instead.
// Only priced GET operations: 402 Index probes with GET, so the POST-only OpenAI route and free routes (/v1/models) are skipped.
const isX402 = (item) => Boolean(item.get?.["x-payment-info"]?.price) && (item.get["x-payment-info"].protocols ?? [{ x402: {} }]).some((p) => "x402" in p);
const todo = Object.entries(spec.paths).filter(([path, item]) => !listed.has(path) && !path.startsWith("/buy/") && !skip.has(path) && isX402(item));
console.log(`${listed.size} paths already listed, ${todo.length} to register${DRY ? " (dry run)" : ""}`);

for (const [i, [path, item]] of todo.entries()) {
  const op = item.get;
  const query = new URLSearchParams();
  // Same rule as exampleParams() in src/endpoints.ts: required inputs, or the first documented one for "X or Y" tools.
  const params = (op.parameters ?? []).filter((p) => p.in !== "header");
  const chosen = params.some((p) => p.required) ? params.filter((p) => p.required) : params.filter((p) => p.example !== undefined).slice(0, 1);
  for (const p of chosen) if (p.example !== undefined) query.set(p.name, String(p.example));
  // A dynamic price (the /v1 chat fronts: the default model's price up to the large model's) is listed at its minimum,
  // which is what a call without a model choice costs; the live 402 states the exact amount.
  const priceInfo = op["x-payment-info"]?.price ?? {};
  const price = Number(priceInfo.amount ?? priceInfo.min);
  if (!price) { console.log(`${path}: no price in OpenAPI, skipped`); continue; }
  const body = {
    url: `${ORIGIN}${path}${query.size ? `?${query}` : ""}`,
    name: `SpellzCode — ${op.summary}`,
    protocol: "x402",
    description: op.description?.slice(0, 480),
    category: category(path),
    http_method: "GET",
    price_usd: price,
    payment_asset: "USDC",
    payment_network: "Base",
    provider: "Agent Data Tools",
  };
  if (DRY) { console.log(JSON.stringify(body)); continue; }
  for (;;) {
    let res;
    try {
      res = await fetch("https://402index.io/api/v1/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
    } catch (e) {
      console.log(`${new Date().toISOString()} ${path} network error (${e.message}), retrying later`);
      await new Promise((r) => setTimeout(r, GAP_MS));
      continue;
    }
    const text = await res.text();
    if (res.status === 429) { console.log(`${new Date().toISOString()} rate limited, waiting`); await new Promise((r) => setTimeout(r, GAP_MS)); continue; }
    console.log(`${new Date().toISOString()} ${i + 1}/${todo.length} ${path} -> ${res.status} ${res.ok ? "" : text.slice(0, 200)}`);
    break;
  }
  if (i < todo.length - 1) await new Promise((r) => setTimeout(r, GAP_MS));
}
