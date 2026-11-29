// Renders /start to a file for a visual review of the bigger-job line (read-only).
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const r = buildSync({ entryPoints: ["src/lib/start-page.ts"], bundle: true, platform: "node", format: "cjs", write: false });
const m = { exports: {} };
new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
const html = m.exports.startPage("https://glyphcall.com");
const out = path.join(os.tmpdir(), "firstsale-shots", "start-new.html");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out} — ${html.length} bytes`);