// Renders the pricing page from its own constants (no server) and checks the audit's additions:
// the inline scripts parse, the unit rate card numbers match the plan constants, and the calculator's
// plan data matches PLAN_LADDER. One command: node tools/render-pricing-check.mjs
import { buildSync } from "esbuild";
import { writeFileSync, mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const tmp = mkdtempSync(join(tmpdir(), "pricing-render-"));
const build = (entry, name) => {
  const out = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const file = join(tmp, `${name}.cjs`);
  writeFileSync(file, out.outputFiles[0].text);
  delete require.cache[require.resolve(file)];
  return require(file);
};
const credits = await build("src/lib/credits.ts");
const { pricingPage } = await build("src/lib/pricing-page.ts");
const html = pricingPage("https://glyphcall.com", { long: "$0.05", short: "$0.01", summary: "$0.05" }, "Glyphcall");
writeFileSync(join(tmp, "pricing-rendered.html"), html);

let bad = 0;
const fail = (msg) => { console.log(`FAIL ${msg}`); bad++; };
// Every inline script must parse: a syntax error here silently kills the calculator on the live page.
const scripts = [...html.matchAll(/<script(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)].map((x, i) => ({ i, code: x[1] }));
if (!scripts.length) fail("no inline scripts found");
for (const s of scripts) {
  try { new Function(s.code); console.log(`script ${s.i}: parses (${s.code.length} chars)`); } catch (e) { fail(`script ${s.i}: ${e.message}`); }
}
// The rate card is computed from the constants: one credit is $0.001 and hosted speech is 4 credits per 100 characters,
// so $1 is 25,000 characters ($0.040 per 1,000) and $100 is 3,125,000 ($0.032 per 1,000).
const want = (name, re) => { if (!re.test(html)) fail(`${name} missing`); else console.log(`ok ${name}`); };
want("entry rate", /\$0\.040 to \$0\.040|to \$0\.040 per 1,000 characters/);
want("best pack rate", /\$0\.032/);
want("per-call transcription", /\$0\.05 per file of up to 60 minutes/);
want("credit price", /1 credit = \$0\.001/);
want("calculator inputs", /id="c-h"[\s\S]*id="c-c"[\s\S]*id="c-out"/);
// The calculator's plan data must equal the ladder, not a copy: cheapest plan covering a month of 100 hours
// is Scale (Starter 60 h), and covering 10,000 characters is Starter.
const data = JSON.parse(/<script id="plans" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);
const same = JSON.stringify(data) === JSON.stringify(credits.PLAN_LADDER.map((p) => ({ name: p.name, dollars: p.usdCents / 100, hours: Math.floor(p.credits / 50), characters: Math.floor(p.credits / 4) * 100 })));
if (!same) fail(`calculator data differs from the ladder: ${JSON.stringify(data)}`);
else console.log("ok calculator data equals PLAN_LADDER (hours = credits/50 at $0.05 a call, characters at the key rate)");
console.log(bad ? `render-pricing-check: ${bad} FAILURES` : "render-pricing-check: ALL OK");