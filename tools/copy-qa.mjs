// Copy QA across all 14 languages, rendered from source (so it can be run before a fix ships).
// Reports, per locale:
//   1. a literal HTML entity printed in the visible text (a reader would see "l'audio")
//   2. mojibake (Ã, Â, â€) — an encoding accident
//   3. three identical letters in a row inside a word (a typo: "Podddialoger")
//   4. a raw "<" or ">" in the visible text
//   5. a visible string that is byte-identical to the English one and long enough to be copy rather than a
//      brand name, price or unit — the "never translated" detector that found the English Use-cases list
// Usage: node tools/copy-qa.mjs [lang...]
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const AMP = String.fromCharCode(38);
const ENTITIES = {
  [AMP + "amp;"]: AMP, [AMP + "lt;"]: "<", [AMP + "gt;"]: ">", [AMP + "quot;"]: '"', [AMP + "#39;"]: "'", [AMP + "apos;"]: "'",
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

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const home = load("src/lib/home-page.ts");
const L = load("src/lib/i18n/locales.ts");
const langs = wanted.length ? wanted : [...L.LANGS];

// Words that are legitimately the same everywhere: the brand, the product, currencies, file formats,
// a code name. Anything else that is identical to English and longer than this is probably not translated.
const ALLOWED = /^\$?\d[\d.,%]*\$?$|^(Glyphcall|Studio|Pro|Starter|Web|MP3|WAV|SRT|VTT|PDF|EPUB|URL|API|EN|ES|DE|FR|SV|NL|LT|TH|PT|RU|ZH|UK|HI|ID|Free|and|or|the|of|to|in|on|New)$/i;
// The voice sampler: each row names a language group and one of its voices, in that language, on purpose
// (a Spanish row says "Español" so a Spanish reader can find the Spanish voices). It is identical in every
// locale by design, so the "same as English" detector skips it — otherwise the tool cries wolf.
const SAMPLER = new RegExp("^(" + [
  "Heart", "Emma", "Dora", "Siwis", "Sara", "Alex", "Santa", "Alpha", "Mandarin 001",
  "English \\(American\\)", "English \\(British\\)", "Español", "Français", "Italiano",
  "Português \\(Brasil\\)", "हिन्दी \\(Hindi\\)", "日本語", "中文", "\\s",
].join("|") + ")+$");
const rendered = {};
for (const lang of langs) rendered[lang] = visible(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang }));
const enSet = new Set(rendered.en);

let total = 0;
for (const lang of langs) {
  if (lang === "en") continue;
  const hits = [];
  for (const line of rendered[lang]) {
    if (/&(#\d+|#x[0-9a-f]+|\w+);/.test(line)) hits.push({ kind: "literal-entity", text: line.slice(0, 90) });
    if (/Ã|Â|â€/.test(line)) hits.push({ kind: "mojibake", text: line.slice(0, 90) });
    if (/[<>]/.test(line)) hits.push({ kind: "raw-tag", text: line.slice(0, 90) });
    for (const w of line.split(/\s+/)) {
      if (/([A-Za-zÀ-ÿऀ-ॿ一-鿿ก-๿])\1\1/.test(w) && !/ooo|sss|aaa|eee|iii|uuu|©|É/i.test(w)) { hits.push({ kind: "doubled-letter", text: w.slice(0, 50), line: line.slice(0, 80) }); break; }
    }
    if (enSet.has(line) && line.length > 18 && !ALLOWED.test(line) && !SAMPLER.test(line)) hits.push({ kind: "same-as-english", text: line.slice(0, 90) });
  }
  total += hits.length;
  if (hits.length) {
    console.log(`=== ${lang} (${hits.length}) ===`);
    for (const h of hits) console.log(`  ${h.kind}: ${h.text}${h.line ? `  [${h.line}]` : ""}`);
  }
}
console.log(langs.length - 1 + " languages, " + total + " copy findings");