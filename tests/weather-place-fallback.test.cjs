// /weather's place lookup (src/routes/weather.ts): when Wikidata times out or finds nothing, the city's main scheduled
// airport (OurAirports, bundled) stands in and the answer says so in `note`, instead of a 502 or a 404 on a paid call.
// 11 Dec 2026: a place nothing can locate at all now answers the documented default city with a `note` saying so,
// instead of refusing a paid call with 404 "no place with coordinates found".
const assert = require("node:assert/strict");
const { before, test, afterEach } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");

async function loadTypeScript(entry) {
  const built = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, external: ["cloudflare:workers"] });
  const mod = new Module(entry, null);
  mod.filename = entry;
  mod.paths = Module._nodeModulePaths(process.cwd());
  mod._compile(built.outputFiles[0].text, entry);
  return mod.exports;
}

let W, P;
const realFetch = globalThis.fetch;
before(async () => {
  W = await loadTypeScript(require.resolve("../src/routes/weather.ts"));
  P = await loadTypeScript(require.resolve("../src/lib/place-names.ts"));
});
afterEach(() => { globalThis.fetch = realFetch; });

const met = { geometry: { coordinates: [0, 0, 10] }, properties: { meta: { updated_at: "2026-12-10T00:00:00Z" }, timeseries: [
  { time: "2026-12-10T00:00:00Z", data: { instant: { details: { air_temperature: 4 } }, next_1_hours: { summary: { symbol_code: "rain" }, details: {} } } },
] } };
/** Wikidata behaves as given; MET Norway answers. */
const stub = (wikidata) => { globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes("wikidata")) { if (wikidata === "timeout") throw new Error("The operation was aborted due to timeout"); return new Response(JSON.stringify({ search: [] }), { status: 200 }); }
  if (u.includes("api.met.no")) return new Response(JSON.stringify(met), { status: 200, headers: { "content-type": "application/json" } });
  throw new Error(`unexpected fetch ${u}`);
}; };

test("the airport table finds a city by its plain or accented name, large airports first, narrowed by country", () => {
  const gbg = P.airportCityPoint("Goteborg");
  assert.ok(gbg, "Göteborg has a scheduled airport (accent-insensitive)");
  assert.ok(Math.abs(gbg.lat - 57.7) < 0.5 && Math.abs(gbg.lon - 12.0) < 1, JSON.stringify(gbg));
  assert.ok(gbg.airport.length > 3);
  assert.equal(P.airportCityPoint("no such city zzq"), null);
  const sp = P.airportCityPoint("Sao Paulo");
  assert.ok(sp && Math.abs(sp.lat + 23.5) < 1, "accent-insensitive");
});

test("a Wikidata timeout no longer fails a paid call: the airport stands in and the answer says so", async () => {
  stub("timeout");
  const out = await W.weather(undefined, undefined, "2", "Goteborg");
  assert.ok(Math.abs(out.latitude - 57.7) < 0.5, JSON.stringify(out));
  assert.match(out.note, /airport/i);
  assert.ok(out.current && out.current.temperatureC === 4);
});

test("a place Wikidata does not find, but that has an airport, is answered; a place nothing locates answers the default city with a note (11 Dec 2026)", async () => {
  stub("empty");
  const out = await W.weather(undefined, undefined, "2", "Goteborg");
  assert.match(out.note, /airport/i);
  stub("empty");
  const unknown = await W.weather(undefined, undefined, "2", "no such city zzq");
  assert.equal(unknown.place, "London"); // the documented default city
  assert.match(unknown.note, /No place called "no such city zzq" was found/);
  assert.ok(unknown.current, "the paid call still gets a real forecast");
  stub("timeout"); // a lookup source that is itself down still throws (502), only "not found" falls back
  await assert.rejects(W.weather(undefined, undefined, "2", "no such city zzq"), (e) => e.status === 502);
});

test("a city in the built-in table never asks Wikidata or the airport table", async () => {
  stub("timeout");
  const out = await W.weather(undefined, undefined, "2", "London");
  assert.equal(out.place, "London");
  assert.equal(out.note, undefined);
});


test("qualified cities never resolve to a different region or country", async () => {
  stub("empty");
  /* 11 Dec 2026: an unlocatable qualified city no longer 404s a paid call — it answers the documented
     default city with a note saying the place was not found, and never the wrong city itself
     (Paris, TX must not become Paris, France). */
  const tx = await W.weather(undefined, undefined, "2", "Paris, TX");
  assert.equal(tx.place, "London");
  assert.match(tx.note, /No place called "Paris, TX" was found/);
  assert.ok(Math.abs(tx.latitude - 48.8566) > 1, "must not be Paris, France: " + tx.latitude);
  const jp = await W.weather(undefined, undefined, "2", "London, Japan");
  assert.equal(jp.place, "London");
  assert.match(jp.note, /No place called "London, Japan" was found/);
  stub("timeout");
  await assert.rejects(W.weather(undefined, undefined, "2", "Paris, TX"), (e) => e.status === 502);
  const london = await W.weather(undefined, undefined, "2", "London, UK");
  assert.equal(london.place, "London");
  assert.equal(london.note, undefined);
  const canada = await W.weather(undefined, undefined, "2", "London, Canada");
  assert.ok(canada.longitude < -70 && canada.latitude < 50, JSON.stringify(canada));
  assert.match(canada.note, /airport/i);
});
