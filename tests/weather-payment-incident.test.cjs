const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { after, before, test } = require("node:test");
const { build } = require("esbuild");
const { Miniflare, convertV4MiniflareOptions } = require("miniflare");

const recipient = "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5";
const asset = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";
const payer = "0x" + "1".repeat(40);
const transaction = "0x" + "2".repeat(64);
let mf;
let verifies = 0;
let settlements = 0;

before(async () => {
  const plugin = {
    name: "weather-payment-incident",
    setup(b) {
      b.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true }));
      b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: "facilitator", namespace: "fixture" }));
      b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]v2-claim\.ts$/ }, async ({ path }) => {
        const source = await readFile(path, "utf8");
        const needle = "  const release = () => ledger.mppDelete(claim.key).catch((e: unknown) => { console.error(\"x402 v2: releasing the payment claim failed\", e); });";
        assert.ok(source.includes(needle), "the v2 claim release branch is present");
        return {
          loader: "ts",
          contents: source.replace(needle, "  const release = async () => {};"),
        };
      });
      b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
        loader: "js",
        contents: `export function buildFacilitator() {
          return {
            getSupported: async () => ({
              kinds: [{ x402Version: 2, scheme: "exact", network: "eip155:8453", extra: {
                name: "USD Coin", version: "2", asset: "${asset}", assetTransferMethod: "eip3009"
              } }],
              extensions: []
            }),
            verify: async () => {
              await fetch("https://fixture.invalid/count/verify");
              return { isValid: true, payer: "${payer}" };
            },
            settle: async () => {
              await fetch("https://fixture.invalid/count/settle");
              return {
                success: true, network: "eip155:8453", transaction: "${transaction}",
                payer: "${payer}", amount: "2000"
              };
            }
          };
        }`,
      }));
      b.onLoad({ filter: /@x402[\\/]hono[\\/]dist[\\/]esm[\\/]index\.mjs$/ }, async ({ path }) => {
        const source = await readFile(path, "utf8");
        const needle = "          if (!settleResult.success) {";
        assert.ok(source.includes(needle), "the x402 post-settlement branch is present");
        return {
          loader: "js",
          contents: source.replace(
            needle,
            '          if (context.path === "/weather/current") throw new Error("fixture post-settlement response assembly failed");\n' + needle,
          ),
        };
      });
    },
  };
  const bundle = await build({
    entryPoints: ["src/index.ts"],
    bundle: true,
    format: "esm",
    platform: "browser",
    write: false,
    external: ["cloudflare:workers", "node:*"],
    plugins: [plugin],
  });
  mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: "2026-09-01",
    compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true } },
    bindings: {
      PAY_TO: recipient,
      NETWORK: "eip155:8453",
      PAYWALL: "on",
      TRIALS_ENABLED: "off",
      FACILITATOR_URL: "https://fixture.invalid",
    },
    outboundService: async (request) => {
      const url = new URL(request.url);
      if (url.hostname === "fixture.invalid") {
        if (url.pathname === "/count/verify") verifies++;
        if (url.pathname === "/count/settle") settlements++;
        return Response.json({ ok: true });
      }
      if (url.hostname === "www.wikidata.org" && url.searchParams.get("action") === "wbsearchentities") {
        return url.searchParams.get("search") === "Accra"
          ? Response.json({ search: [{ id: "Q3761" }] })
          : Response.json({ search: [] });
      }
      if (url.hostname === "www.wikidata.org" && url.searchParams.get("action") === "wbgetentities") {
        return Response.json({
          entities: {
            Q3761: {
              id: "Q3761",
              labels: { en: { value: "Accra" } },
              claims: {
                P625: [{
                  rank: "normal",
                  mainsnak: { datavalue: { value: { latitude: 5.6037, longitude: -0.187 } } },
                }],
              },
            },
          },
        });
      }
      if (url.hostname === "api.met.no") {
        return Response.json({
          geometry: { coordinates: [-0.187, 5.6037, 68] },
          properties: {
            meta: { updated_at: "2026-11-22T12:00:00Z" },
            timeseries: [{
              time: "2026-11-22T12:00:00Z",
              data: {
                instant: { details: {
                  air_temperature: 29.5, wind_speed: 3.1, wind_from_direction: 210,
                  relative_humidity: 71, cloud_area_fraction: 35, air_pressure_at_sea_level: 1011,
                } },
                next_1_hours: { summary: { symbol_code: "partlycloudy_day" }, details: { precipitation_amount: 0 } },
              },
            }],
          },
        });
      }
      return new Response("unexpected fixture request", { status: 599 });
    },
  }));
});

after(async () => {
  await mf?.dispose();
});

const decode = (value) => JSON.parse(Buffer.from(value, "base64").toString("utf8"));

function vapiPayment(quote, nonce) {
  const accepted = quote.accepts.find((entry) => entry.network === "eip155:8453");
  const extensions = structuredClone(quote.extensions);
  if (extensions?.["builder-code"]?.info) extensions["builder-code"].info.s = ["vapi-network", ...(extensions["builder-code"].info.s ?? [])];
  const authorization = {
    from: payer,
    to: accepted.payTo,
    value: accepted.amount,
    validAfter: "0",
    validBefore: String(Math.floor(Date.now() / 1000) + accepted.maxTimeoutSeconds),
    nonce: "0x" + nonce,
  };
  const payload = { x402Version: 2, resource: quote.resource, accepted, payload: {
    signature: "0x" + "a".repeat(130),
    authorization,
  }, extensions };
  return {
    "PAYMENT-SIGNATURE": Buffer.from(JSON.stringify(payload)).toString("base64"),
    // vAPI Network CLI 0.14.0 sends the compatible flat v2 envelope too.
    "X-PAYMENT": JSON.stringify({ x402Version: 2, scheme: accepted.scheme, network: accepted.network, payload: payload.payload, extensions }),
  };
}

test("vAPI-shaped weather payment returns the settled result, never the SDK's post-settlement 402", async () => {
  const url = "https://api.test/weather/current?city=Accra";
  const challenge = await mf.dispatchFetch(url, { headers: { accept: "application/json", "user-agent": "vapi-network/0.14.0" } });
  assert.equal(challenge.status, 402);
  const quote = decode(challenge.headers.get("PAYMENT-REQUIRED"));
  assert.deepEqual(quote.accepts.map((entry) => entry.network), ["eip155:8453"]);

  const paid = await mf.dispatchFetch(url, {
    headers: { accept: "application/json", "user-agent": "vapi-network/0.14.0", ...vapiPayment(quote, "a".repeat(64)) },
  });
  assert.equal(paid.status, 200, await paid.clone().text());
  assert.equal(paid.headers.has("PAYMENT-REQUIRED"), false);
  const receipt = decode(paid.headers.get("PAYMENT-RESPONSE"));
  assert.equal(receipt.success, true);
  assert.equal(receipt.transaction, transaction);
  assert.match(paid.headers.get("X-Request-ID"), /^[0-9a-f-]{36}$/);
  assert.equal((await paid.json()).place, "Accra");
  assert.equal(settlements, 1, "the recovery never settles again");

  await new Promise((resolve) => setTimeout(resolve, 100));
  const revenue = await (await mf.dispatchFetch("https://api.test/revenue")).json();
  assert.equal(revenue.settlements, 1);
  assert.equal(revenue.grossAtomic, "2000");
});

test("an unresolvable place falls back to the default city and the payment settles", async () => {
  const url = "https://api.test/weather/current?city=NotAPlace";
  const challenge = await mf.dispatchFetch(url);
  const quote = decode(challenge.headers.get("PAYMENT-REQUIRED"));
  const beforeSettlements = settlements;

  const failed = await mf.dispatchFetch(url, {
    headers: { accept: "application/json", ...vapiPayment(quote, "b".repeat(64)) },
  });
  assert.equal(failed.status, 200);
  assert.equal(failed.headers.has("PAYMENT-RESPONSE"), true);
  assert.ok(settlements > beforeSettlements, "the fallback answer is a successful paid call and settles");
  assert.ok(verifies >= 2);
});
