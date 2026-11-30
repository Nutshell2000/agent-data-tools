// Checks what withLanguages adds to /start, the same way the Worker's middleware does (read-only).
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
const S = load("src/lib/start-page.ts");
for (const lang of ["sv", "en"]) {
  const page = S.startPage("https://glyphcall.com");
  const out = L.withLanguages(page, "https://glyphcall.com", lang, lang === "en" ? "sv" : undefined, { offerSite: true });
  const header = out.slice(out.indexOf("<header"), out.indexOf("</header>") + 8);
  console.log(`===== ${lang} =====`);
  console.log("picker in header: " + /gc-langpick/.test(header));
  console.log("menu languages in header: " + /gc-menulangs/.test(header));
  console.log("footer language row: " + /<nav class="gc-langrow"/.test(out));
  console.log("bar present: " + /class="gc-langbar"/.test(out));
  const hrefs = [...header.matchAll(/href="([^"]+)"/g)].map((m2) => m2[1]);
  console.log("header links: " + JSON.stringify(hrefs));
  console.log("language links point at: " + (hrefs.filter((h) => /^\/([a-z]{2}\/)?$/.test(h)).slice(0, 3).join(", ")));
}