// Prints the homepage's sample-voice picks (the first voice of each language group), read-only.
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const result = buildSync({
  entryPoints: ["src/lib/voice-console.ts"], bundle: true, platform: "node", format: "cjs", write: false,
});
const m = { exports: {} };
new Function("module", "exports", "require", result.outputFiles[0].text)(m, m.exports, require);
const { CONSOLE_VOICE_LANGS, CONSOLE_VOICES } = m.exports;
for (const g of CONSOLE_VOICE_LANGS) {
  const v = CONSOLE_VOICES.find((x) => x.lang === g.lang);
  console.log(String(g.lang).padEnd(7), String(g.label).padEnd(22), "->", v ? `${v.name} (${v.accent}, ${v.gender}, ${v.id})` : "NO VOICE");
}
const groups = {};
for (const v of CONSOLE_VOICES) (groups[v.lang] ||= []).push(v.name);
console.log("\ncounts:", JSON.stringify(Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length]))));
const names = CONSOLE_VOICES.map((v) => v.name);
console.log("duplicate voice names:", names.filter((n, i) => names.indexOf(n) !== i).join(", ") || "none");