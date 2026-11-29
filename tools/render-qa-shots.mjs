// Render the pages the mobile check cares about to files, so their phone layout can be reviewed locally.
import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const out = path.join(os.tmpdir(), "firstsale-shots");
fs.mkdirSync(out, { recursive: true });
const render = async (entry, fn, args, name) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  const html = m.exports[fn](...args);
  const file = path.join(out, `${name}.html`);
  fs.writeFileSync(file, html);
  console.log(`${file} — ${html.length} bytes`);
};
await render("src/lib/start-page.ts", "startPage", ["https://glyphcall.com"], "start-new");
await render("src/lib/voice-pro.ts", "voiceProPage", ["https://glyphcall.com", { long: "$0.05", short: "$0.01", summary: "$0.05" }], "transcribe-pro-new");
await render("src/lib/pricing-page.ts", "pricingPage", ["https://glyphcall.com", { long: "$0.05", short: "$0.01", summary: "$0.05" }], "pricing-new");