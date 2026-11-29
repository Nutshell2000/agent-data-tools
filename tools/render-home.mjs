// Renders the front page to a file for a visual check of the offer cards (read-only).
import { buildSync } from "esbuild";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const lang = process.argv[2] || "en";
const result = buildSync({ entryPoints: ["src/lib/home-page.ts"], bundle: true, platform: "node", format: "cjs", write: false });
const m = { exports: {} };
new Function("module", "exports", "require", result.outputFiles[0].text)(m, m.exports, require);
const html = m.exports.landingPage("Glyphcall", "https://glyphcall.com", true, { lang });
const out = path.join(os.tmpdir(), "firstsale-shots", `home-${lang}.html`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
const cards = (html.match(/class="card3/g) || []).length;
const buttons = (html.match(/card-btn/g) || []).length;
console.log(`${out} — ${html.length} bytes, ${cards} cards, ${buttons} card buttons`);