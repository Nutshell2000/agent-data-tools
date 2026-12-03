// Renders www.glyphtools.com pages from source (TOOL_PAGES_ORIGIN = GlyphTools) and reports brand/copy/privacy defects.
// Usage: node tools/glyphtools-render.cjs [outDir]
const { readFileSync, writeFileSync, mkdirSync } = require("node:fs");
const esbuild = require("esbuild");
const Module = require("node:module");
const { Miniflare, convertV4MiniflareOptions } = require("miniflare");

const W = "https://agent-data-tools.revmesh2074.workers.dev", SITE = "https://glyphcall.com", STAGING = "https://agent-data-tools-staging.revmesh2074.workers.dev";
const recipient = "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5", asset = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", payer = "0x" + "1".repeat(40);
const BROWSER = { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36" };
const CURL = { accept: "*/*", "user-agent": "curl/8.5.0" };
const JSON_CLIENT = { accept: "application/json", "user-agent": "node" };

let S, moved, asBefore, glyphTools;
async function boot() {
  const entry = require.resolve("../src/lib/public-site.ts");
  const lib = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(lib.outputFiles[0].text, entry); S = mod.exports;
  // The facilitator is a fixture (as in tests/payment-delivery-runtime.test.cjs): no network, no signer, no money.
  const b = await esbuild.build({ entryPoints: ["src/index.ts"], bundle: true, format: "esm", platform: "browser", write: false, logLevel: "silent", external: ["cloudflare:workers", "node:*"], alias: { "ajv/dist/2020.js": require("node:path").resolve("src/lib/ajv-unavailable.ts") }, plugins: [{ name: "fixture-facilitator", setup(p) {
    p.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true }));
    p.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: "fixture", namespace: "fixture" }));
    p.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ loader: "js", contents: `export function buildFacilitator(){return {
      getSupported:async()=>({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453',extra:{name:'USD Coin',version:'2',asset:'${asset}',assetTransferMethod:'eip3009'}}],extensions:[]}),
      verify:async p=>({isValid:true,payer:'${payer}'}),
      settle:async p=>({success:true,network:'eip155:8453',transaction:'0x'+'2'.repeat(64),payer:'${payer}',amount:'2000'})
    }}` }));
  } }] });
  const worker = (extra) => new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: "2026-09-01", compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true } }, kvNamespaces: ["TRIALS"],
    bindings: { PAY_TO: recipient, NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "on", MPP_EVM: "off", QUOTE_CACHE: "off", FACILITATOR_URL: "https://fixture.invalid", BASE_RPC_URL: "https://fixture.invalid", STRIPE_READ_KEY: "rk_test_fixture",
      PUBLIC_SITE_ORIGIN: SITE, RETIRED_PUBLIC_HOSTS: "www.glyphcall.com", TOOL_PAGES_ORIGIN: "https://tools.funwords.eu", PUBLIC_BRAND: "Glyphcall", ...extra },
    outboundService: async (r) => {
      const url = new URL(r.url);
      if (url.hostname === "api.stripe.com") return Response.json({ mode: "payment", status: "complete", payment_status: "paid", currency: "usd", amount_total: 500, metadata: { adt_credits: "5000" } });
      return new Response("<html><title>Paid fixture</title><main><h1>Useful result</h1><p>Static page for the paid call on the workers.dev host.</p></main></html>", { headers: { "content-type": "text/html" } });
    } }));
  moved = worker({ BROWSER_PAGES_MOVED_HOSTS: new URL(W).hostname });
  asBefore = worker({ TOOL_PAGES_ORIGIN: "" });
  glyphTools = worker({ TOOL_PAGES_ORIGIN: "https://www.glyphtools.com" });
}

const PAGES = (process.env.PAGES || "/,/tools,/tools/pdf-text,/tools/validate-iban,/credits,/docs,/guides,/status,/terms,/privacy,/lex,/llms.txt,/llms-install.md,/robots.txt,/sitemap.xml,/nope-404,/account,/about").split(",");
// Private words to look for (names, addresses) come from the environment, never from this file: PRIVATE_TERMS="a|b|c".
const NAMES = process.env.PRIVATE_TERMS ? new RegExp(process.env.PRIVATE_TERMS, "i") : /\+46|personnummer|org\.?\s?nr/i;
(async () => {
  await boot();
  const out = process.argv[2] || "glyphtools-render"; mkdirSync(out, { recursive: true });
  const rows = [];
  for (const p of PAGES) {
    const r = await glyphTools.dispatchFetch("https://www.glyphtools.com" + p, { headers: { ...BROWSER, "sec-fetch-mode": "navigate" }, redirect: "manual" });
    const t = (r.status < 300 || r.status >= 400) ? await r.text() : ""; if (r.status >= 300 && r.status < 400) await r.arrayBuffer();
    writeFileSync(out + "/" + (p.replace(/[^a-z0-9]+/gi, "_") || "root") + ".html", t);
    const title = (t.match(/<title>([^<]*)/) || [])[1] || "";
    const canon = (t.match(/rel="canonical" href="([^"]*)/) || [])[1] || "";
    rows.push({ p, s: r.status, loc: r.headers.get("location") || "", title, canon,
      glyphcall: (t.match(/glyphcall/gi) || []).length, glyphtools: (t.match(/glyphtools/gi) || []).length, funwords: (t.match(/funwords/gi) || []).length,
      names: (t.match(NAMES) || [""])[0] });
  }
  console.table(rows);
  await glyphTools.dispose(); await moved.dispose(); await asBefore.dispose();
})();
