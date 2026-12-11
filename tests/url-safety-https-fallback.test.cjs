// 11 Dec 2026: a plain-HTTP link to a site that no longer listens on port 80 timed out after 9 seconds (ApyHub review,
// 7 Dec). /pack/url-safety now walks the HTTPS address at the same time and uses it when the plain walk does not land.
const assert = require("node:assert/strict");
const { test, before } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");

let followLink;
before(async () => {
  const entry = require.resolve("../src/routes/packs-research.ts");
  const out = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, logLevel: "silent" });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(out.outputFiles[0].text, entry);
  followLink = mod.exports.followLink;
});

const landed = (url) => ({ finalUrl: url, finalStatus: 200, error: null, redirects: 0, hops: [{ url, status: 200 }] });
const later = (ms, value) => new Promise((resolve, reject) => setTimeout(() => (value instanceof Error ? reject(value) : resolve(value)), ms));

test("an HTTPS link is walked once, as sent", async () => {
  const seen = [];
  const r = await followLink((u) => { seen.push(u); return later(5, landed(u)); }, new URL("https://example.com/"));
  assert.deepEqual(seen, ["https://example.com/"]);
  assert.equal(r.viaHttps, false);
});

test("a plain-HTTP link that lands is preferred, even when HTTPS answers first", async () => {
  const r = await followLink((u) => (u.startsWith("http:") ? later(30, landed("https://example.com/")) : later(5, landed(u))), new URL("http://example.com/"), 200);
  assert.equal(r.viaHttps, false);
});

test("a plain-HTTP link that hangs is answered from HTTPS after the grace period, not after the timeout", async () => {
  const t0 = Date.now();
  const r = await followLink((u) => (u.startsWith("http:") ? later(5_000, new Error("timeout")) : later(5, landed(u))), new URL("http://example.com/"), 50);
  assert.equal(r.viaHttps, true);
  assert.equal(r.walk.finalUrl, "https://example.com/");
  assert.ok(Date.now() - t0 < 1_000, "must not wait for the plain walk's timeout");
});

test("a plain-HTTP link that fails fast falls back to HTTPS", async () => {
  const r = await followLink((u) => (u.startsWith("http:") ? later(5, new Error("unreachable")) : later(20, landed(u))), new URL("http://example.com/"));
  assert.equal(r.viaHttps, true);
});

test("when neither lands, the plain walk's answer is kept", async () => {
  const failed = { finalUrl: "http://example.com/", finalStatus: 503, error: null, redirects: 0, hops: [{ url: "http://example.com/", status: 503 }] };
  const r = await followLink((u) => (u.startsWith("http:") ? later(5, failed) : later(10, new Error("unreachable"))), new URL("http://example.com/"));
  assert.equal(r.viaHttps, false);
  assert.equal(r.walk.finalStatus, 503);
});

test("when both walks throw, the answer is null and nothing hangs", async () => {
  const r = await followLink(() => later(5, new Error("unreachable")), new URL("http://example.com/"));
  assert.equal(r.walk, null);
});
