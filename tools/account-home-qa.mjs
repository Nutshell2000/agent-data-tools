// Proves what /account sends a visitor back to, per the language cookie, through the real route (read-only).
// Builds only the account route and its dependencies into a Worker, as the repo's own Miniflare tests do.
// Usage: node tools/account-home-qa.mjs
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { build } from "esbuild";

const bundle = await build({
  stdin: {
    contents: `import { account } from './src/lib/account-routes'; export default { fetch: (r, e, c) => account.fetch(r, e, c) };`,
    resolveDir: process.cwd(),
  },
  bundle: true, format: "esm", platform: "browser", write: false,
  external: ["cloudflare:workers"], logLevel: "silent",
});
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true, script: bundle.outputFiles[0].text, compatibilityDate: "2026-09-01",
  compatibilityFlags: ["nodejs_compat"],
  bindings: { PUBLIC_SITE_ORIGIN: "https://glyphcall.com" },
  durableObjects: { ACCOUNTS: { className: "Accounts", useSQLite: true } },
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
    const links = [...head.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    const ok = links.length > 0 && links.every((h) => h.endsWith(want)) && r.status === 200;
    if (!ok) bad++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${label.padEnd(28)} back to ${links.join(", ") || "(none)"}${ok ? "" : `  wanted ${want}`}`);
  }
  console.log(bad ? `${bad} FAILED` : "all pass");
} finally {
  await mf.dispose();
}