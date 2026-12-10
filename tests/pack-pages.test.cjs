// The pack pages must sell something a person can click, at prices the code really charges.
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const path = require("node:path");

const out = buildSync({ entryPoints: [path.join(__dirname, "../src/lib/pack-pages.ts")], bundle: true, write: false, format: "cjs", platform: "node", external: ["cloudflare:workers"] }).outputFiles[0].text;
const mod = { exports: {} };
new Function("module", "exports", "require", out)(mod, mod.exports, require);
const { PACK_PAGES, packPage } = mod.exports;

test("every pack page has a buy link a browser can use", () => {
  for (const { slug, pack } of PACK_PAGES) {
    assert.ok(pack.kind === "card" ? pack.buy.startsWith("https://buy.stripe.com/") : pack.buy === "/credits/usdc", slug);
    assert.ok(packPage(pack, "https://example.com").includes(`href="${pack.buy}"`), slug);
  }
});

test("the table quotes PDF text at its key price", () => {
  assert.match(packPage(PACK_PAGES[0].pack, "https://example.com"), /\$0\.002 \(page reads, PDF text/);
});
