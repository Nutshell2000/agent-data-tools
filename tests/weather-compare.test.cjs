// /weather/compare (src/routes/weather-compare.ts): per-city summaries and the warmest / coldest / driest / windiest picks.
const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");
let W;
before(async () => {
  const entry = require.resolve("../src/routes/weather-compare.ts");
  const built = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, external: ["cloudflare:workers", "node:*"] });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(built.outputFiles[0].text, entry); W = mod.exports;
});
const step = (t, c, p, w) => ({ temperatureC: t, conditions: c, precipitationMm: p, windSpeedMs: w });
test("summarize reads range, rain, wind and wet hours from the window", () => {
  const s = W.summarize("Paris", { latitude: 48.86, longitude: 2.35, current: step(8, "cloudy", null, 2), forecast: [step(9, "rain", 0.4, 5.25), step(6, "lightrain", 0.2, 3), step(7, "clearsky_day", 0, 1)] });
  assert.equal(s.minC, 6); assert.equal(s.maxC, 9); assert.equal(s.precipitationMm, 0.6); assert.equal(s.maxWindMs, 5.3); assert.equal(s.wetHours, 2);
});
test("rankings name one city per measure and skip cities without data", () => {
  const a = { place: "A", minC: 2, maxC: 5, precipitationMm: 3, maxWindMs: 9 }, b = { place: "B", minC: 8, maxC: 15, precipitationMm: 0, maxWindMs: 4 }, c = { place: "C", minC: null, maxC: null, precipitationMm: 1, maxWindMs: 4 };
  assert.deepEqual(W.rankings([a, b, c]), { warmest: "B", coldest: "A", driest: "B", windiest: "A" });
  assert.equal(W.rankings([c]).warmest, null);
});
test("the tool is priced and takes semicolon lists", () => {
  const e = W.WEATHER_COMPARE[0].endpoint;
  assert.equal(e.price, "$0.01"); assert.equal(e.params.cities.required, true);
  return assert.rejects(() => W.WEATHER_COMPARE[0].run({}, (n) => (n === "cities" ? "Paris" : undefined)), /two to five places/);
});
