const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

async function options(t) {
  const directory = await fs.mkdtemp(join(tmpdir(), "adt-recipes-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return { directory, origin: "https://api.test", id: "saved-job" };
}

test("a human funds a paused weather job and concurrent resume only executes one call", async t => {
  const { runJob } = await import("../clients/agent-data-tools/jobs.mjs");
  const opts = await options(t);
  const hits = [];
  let started;
  const waiting = new Promise(resolve => { started = resolve; });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const fetch = async (url, { headers }) => {
    const city = new URL(url).searchParams.get("city");
    if (city === "Tokyo" && !headers.authorization) return Response.json({ payByCard: { smallestPack: { buy: "https://checkout.test/" } } }, { status: 402 });
    hits.push(city);
    if (headers.authorization) { started(); await gate; }
    return Response.json({ forecast: [{ temperatureC: 20 }, { temperatureC: 25 }] },
      { headers: headers.authorization ? { "X-Credits-Charged": "2" } : {} });
  };
  const partial = await runJob({ ...opts, fetch, spec: { recipe: "weather-alerts", items: ["Oslo", "Tokyo"], thresholdC: 24 } });
  assert.equal(partial.status, "funding_required");
  assert.equal(partial.checkout, "https://checkout.test/");
  assert.ok(partial.message.includes("https://checkout.test/") && partial.message.includes("ADT_API_KEY"));
  assert.deepEqual(partial.results[0].matches, [{ temperatureC: 25 }]);
  const resume = () => runJob({ ...opts, fetch, apiKey: "fixture" });
  const first = resume();
  await waiting;
  await assert.rejects(resume(), { code: "EADDRINUSE" });
  release();
  const result = await first;
  assert.equal(result.chargedUsd, 0.002);
  assert.deepEqual(await resume(), result);
  assert.deepEqual(hits, ["Oslo", "Tokyo"]);
});

test("screen and extract only the cleared final link", async t => {
  const { runJob } = await import("../clients/agent-data-tools/jobs.mjs");
  const opts = await options(t);
  const paths = [];
  const result = await runJob({ ...opts, apiKey: "fixture",
    spec: { recipe: "screen-urls", items: ["https://a.test", "https://b.test"] },
    fetch: async (url, { headers }) => {
      paths.push(url.pathname);
      assert.equal(headers["X-Agent-Recipe"], "screen-urls");
      if (url.pathname === "/web/read") {
        assert.equal(url.searchParams.get("url"), "https://cleared.test");
        return Response.json({ text: "readable" });
      }
      return Response.json(url.searchParams.get("url").includes("a.test")
        ? { verdict: "clear", finalUrl: "https://cleared.test" } : { verdict: "unverified" });
    } });
  assert.deepEqual(paths, ["/pack/url-safety", "/web/read", "/pack/url-safety"]);
  assert.equal(result.results[0].page.text, "readable");
  assert.equal(result.results[1].screening.verdict, "unverified");
});

test("a refused pack purchase says why and is never signed twice", async t => {
  const { runJob } = await import("../clients/agent-data-tools/jobs.mjs");
  const opts = await options(t);
  const pack = "https://api.test/credits/usdc/1";
  const terms = { x402Version: 2, resource: { url: pack }, accepts: [{ scheme: "exact", network: "eip155:8453",
    asset: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", amount: "1000000" }] };
  let signed = 0;
  const fetch = async (url, { headers = {} } = {}) => {
    if (new URL(url).pathname === "/credits/balance") return Response.json({ error: "unknown key" }, { status: 401 });
    if (String(url) !== pack) return Response.json({}, { status: 402 });
    if (headers["PAYMENT-SIGNATURE"]) return Response.json({ error: "insufficient_funds" }, { status: 402 });
    return Response.json({ supportsReservedKey: true },
      { status: 402, headers: { "payment-required": Buffer.from(JSON.stringify(terms)).toString("base64") } });
  };
  const run = () => runJob({ ...opts, fetch, signPack: async () => ({ signed: ++signed }),
    spec: { recipe: "weather-alerts", items: ["Oslo"], thresholdC: 24 } });
  const first = await run();
  assert.equal(first.status, "purchase_pending");
  assert.equal(first.reason, "insufficient_funds");
  assert.match(first.message, /new job ID/);
  assert.equal((await run()).status, "purchase_pending");
  assert.equal(signed, 1);
});

test("an exhausted key offers its account-specific top-up and resumes with that key", async t => {
  const { runJob } = await import("../clients/agent-data-tools/jobs.mjs");
  const opts = await options(t);
  let funded = false;
  const fetch = async (url, { headers }) => {
    assert.equal(headers.authorization, "Bearer existing-key");
    if (!funded) return Response.json({ code: "insufficient_credits", topUp: [{ buy: "https://checkout.test/topup" }] }, { status: 402 });
    return Response.json({ forecast: [{ temperatureC: 25 }] }, { headers: { "X-Credits-Charged": "2" } });
  };
  const args = { ...opts, fetch, apiKey: "existing-key", signPack: () => { throw Error("must not buy a second key"); }, spec: { recipe: "weather-alerts", items: ["Tokyo"], thresholdC: 20 } };
  const stopped = await runJob(args);
  assert.equal(stopped.checkout, "https://checkout.test/topup");
  assert.match(stopped.message, /same key/);
  assert.doesNotMatch(stopped.message, /save the key/);
  funded = true;
  assert.equal((await runJob(args)).status, "complete");
});
