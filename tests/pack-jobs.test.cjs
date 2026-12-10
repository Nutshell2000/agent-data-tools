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
