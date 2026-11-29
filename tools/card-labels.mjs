// Prints the offer-card labels of a rendered home page, for a quick per-language check.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
for (const lang of process.argv.slice(2)) {
  const file = path.join(os.tmpdir(), "firstsale-shots", `home-${lang}.html`);
  const t = fs.readFileSync(file, "utf8");
  const i = t.indexOf("offer-title");
  const seg = t.slice(i, i + 1600);
  const buttons = [...seg.matchAll(/<a class="btn[^"]*"[^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);
  const line = /<p>([^<]*)<\/p><a class="btn primary card-btn" href="https:\/\/buy\.stripe\.com\/9B/.exec(seg);
  console.log(`${lang}: ${JSON.stringify(buttons)} | pack line: ${line ? line[1] : "?"}`);
}