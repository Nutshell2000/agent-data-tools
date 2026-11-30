// Proves what /account sends a visitor back to and which language parts it carries, through the whole Worker
// (the language parts are added by the middleware in src/index.ts, so a route-only harness cannot see them).
// Builds the Worker the way the repo's own Miniflare tests do.
// Usage: node tools/account-home-qa.mjs
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { build } from "esbuild";

const b = await build({
  entryPoints: ["src/index.ts"], bundle: true, format: "esm", platform: "browser", write: false,
  external: ["cloudflare:workers", "node:*"],
  plugins: [{ name: "fixture-facilitator", setup(bd) {
    bd.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true }));
    bd.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: "fixture", namespace: "fixture" }));
    bd.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ loader: "js", contents: "export function buildFacilitator(){return {getSupported:async()=>({kinds:[]}),verify:async()=>({isValid:false}),settle:async()=>({success:false})}}" }));
  } }],
});
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true, script: b.outputFiles[0].text, compatibilityDate: "2026-09-01",
  compatibilityFlags: ["nodejs_compat"],
  durableObjects: { METRICS: { className: "Metrics", useSQLite: true }, ACCOUNTS: { className: "Accounts", useSQLite: true } },
  kvNamespaces: ["TRIALS"],
  bindings: { PUBLIC_BRAND: "Glyphcall", PUBLIC_SITE_ORIGIN: "https://glyphcall.com", PAY_TO: "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5", NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "on", FACILITATOR_URL: "https://fixture.invalid", BASE_RPC_URL: "https://fixture.invalid" },
  outboundService: async () => new Response("no network here", { status: 500 }),
}));
try {
  const cases = [
    ["no cookie", undefined, "/"],
    ["English", "gc_lang=en", "/"],
    ["Swedish", "gc_lang=sv", "/sv/"],
    ["Spanish", "gc_lang=es", "/es/"],
    ["German", "gc_lang=de", "/de/"],
    ["another cookie beside it", "other=1; gc_lang=fr; x=2", "/fr/"],
    ["a language we do not have", "gc_lang=fi", "/"],
    ["a forged value", "gc_lang=%2e%2e", "/"],
  ];
  let bad = 0;
  for (const [label, cookie, want] of cases) {
    const r = await mf.dispatchFetch("https://glyphcall.com/account", { headers: cookie ? { cookie } : {} });
    const html = await r.text();
    const head = /<header class="bar">([\s\S]*?)<\/header>/.exec(html)?.[1] ?? "";
    // The brand link and "Back to Glyphcall" are the two ways out; the picker's own links are in the same
    // segment now, so this checks the first two only.
    const links = [...head.matchAll(/href="([^"]*)"/g)].map((m) => m[1]).slice(0, 2);
    const ok = links.length === 2 && links.every((h) => h.endsWith(want)) && r.status === 200;
    if (!ok) bad++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${label.padEnd(28)} back to ${links.join(", ") || "(none)"}${ok ? "" : `  wanted ${want}`}`);
  }
  // The language parts, which the Worker's middleware adds to every English page a person reads.
  const r = await mf.dispatchFetch("https://glyphcall.com/account", { headers: { "accept-language": "sv", cookie: "gc_lang=sv" } });
  const html = await r.text();
  const row = /<nav class="gc-langrow"[\s\S]*?<\/nav>/.exec(html);
  console.log(`--- /account now carries: picker ${/class="gc-langpick"/.test(html)}, footer row ${Boolean(row)}, tap remembered ${/data-gc-lang-js/.test(html)}, picker css ${/\.gc-langpick\{/.test(html)}, no hreflang alternates ${!/<link rel="alternate" hreflang=/.test(html)}`);
  if (row) console.log(`    the footer row sits at byte ${row.index} of ${html.length}, followed by ${JSON.stringify(html.slice(row.index + row[0].length, row.index + row[0].length + 60))}`);
  console.log(bad ? `${bad} FAILED` : "all pass");
} finally {
  await mf.dispose();
}