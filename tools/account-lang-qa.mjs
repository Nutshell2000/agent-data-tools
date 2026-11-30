// Shows exactly where the language parts land on /account (read-only), rendered through the real middleware
// call. Usage: node tools/account-lang-qa.mjs
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, external: ["cloudflare:workers"] });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const L = load("src/lib/i18n/locales.ts");
const A = load("src/lib/account-routes.ts");
const html = L.withLanguages(A.accountPageForTest ? A.accountPageForTest() : "", "https://glyphcall.com", "sv");
console.log("accountPage exported for tests: " + Boolean(A.accountPageForTest));
const page = html || "(accountPage is not exported; run tools/account-home-qa.mjs for the full route)";
console.log("picker: " + /gc-langpick/.test(page), "| footer row: " + /<nav class="gc-langrow"/.test(page), "| bar: " + /gc-langbar/.test(page));
const row = /<nav class="gc-langrow"[\s\S]*?<\/nav>/.exec(page);
if (row) {
  console.log("the row sits at index " + row.index + " of " + page.length + " bytes, right before: " + JSON.stringify(page.slice(row.index + row[0].length, row.index + row[0].length + 60)));
}