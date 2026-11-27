// /demand/radar (src/routes/demand-radar.ts): nearest tasks by shared words, contest bands, the biggest tasks without a phrase.
const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");
let R;
before(async () => {
  const entry = require.resolve("../src/routes/demand-radar.ts");
  const built = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, external: ["cloudflare:workers"] });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(built.outputFiles[0].text, entry); R = mod.exports;
});
test("contest bands follow the leader's payers", () => {
  assert.equal(R.contest(0), "open"); assert.equal(R.contest(5), "open"); assert.equal(R.contest(6), "moderate"); assert.equal(R.contest(30), "moderate"); assert.equal(R.contest(31), "crowded");
});
test("a phrase finds its task first; plurals and filler words do not matter", () => {
  const a = R.radar("keyword ideas", 3);
  assert.equal(a[0].task, "keyword ideas");
  const b = R.radar("the keyword idea", 3);
  assert.equal(b[0].task, "keyword ideas");
  assert.ok(a[0].leaders.length >= 1 && a[0].leaders.every((l) => typeof l.payers30 === "number" && !("description" in l)));
});
test("no phrase: biggest tasks first; an unknown phrase finds nothing", () => {
  const top = R.radar(undefined, 5);
  assert.equal(top.length, 5);
  assert.ok(top[0].leaderPayers30 >= top[4].leaderPayers30);
  assert.deepEqual(R.radar("zzzqqq", 5), []);
  assert.equal(R.DEMAND_RADAR_TOOLS[0].endpoint.price, "$0.01");
});
