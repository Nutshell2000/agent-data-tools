// Renders the front page in every language from source and prints the visible text, so the copy can be read
// without paging the live site (read-only). Usage: node tools/dump-page-text.mjs [lang...]
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const wanted = process.argv.slice(2);
const result = buildSync({
  entryPoints: ["src/lib/home-page.ts"], bundle: true, platform: "node", format: "cjs", write: false,
});
const m = { exports: {} };
new Function("module", "exports", "require", result.outputFiles[0].text)(m, m.exports, require);
const { landingPage } = m.exports;
const LANGS = (() => {
  const r = buildSync({ entryPoints: ["src/lib/i18n/locales.ts"], bundle: true, platform: "node", format: "cjs", write: false });
  const lm = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(lm, lm.exports, require);
  return lm.exports.LANGS;
})();
const langs = wanted.length ? wanted : LANGS;

// Built from codes so this file cannot itself carry an entity: a browser un-escapes these on the way out,
// so the dump has to. A line that still shows "amp-<digits>-semicolon" here is a literal entity a reader sees.
const AMP = String.fromCharCode(38);
const ENTITIES = {
  [AMP + "amp;"]: AMP,
  [AMP + "lt;"]: "<",
  [AMP + "gt;"]: ">",
  [AMP + "quot;"]: '"',
  [AMP + "#39;"]: "'",
  [AMP + "apos;"]: "'",
};

const visible = (html) => html
  .replace(/<style[\s\S]*?<\/style>/g, "")
  .replace(/<script[\s\S]*?<\/script>/g, "")
  .replace(/<head[\s\S]*?<\/head>/g, "")
  .split("\n")
  .map((l) => l.replace(/<[^>]*>/g, ""))
  .join("\n")
  .split("\n")
  .map((l) => l.replace(/&(#?\w+);/g, (e) => ENTITIES[e] ?? e).trim())
  .filter(Boolean);

for (const lang of langs) {
  const html = landingPage("Glyphcall", "https://glyphcall.com", true, { lang });
  console.log(`\n===== ${lang} =====`);
  console.log(visible(html).join("\n"));
}