// Read-only live check of the monetization surfaces (28 Nov 2026 audit). Verifies that what is LIVE matches the
// plan constants in this tree: one ladder everywhere, every step on a real Stripe link, no retired ladder on any
// page, the unit rate card present on /pricing, the claim path alive, and /transcribe-pro declaring English.
// It never pays, never signs, never writes outside its own --output file.
//   node scripts/check-monetization-live.mjs [--origin https://glyphcall.com] [--output path]
import { buildSync } from "esbuild";
import { writeFileSync, mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const tmp = mkdtempSync(join(tmpdir(), "monetization-live-"));
const load = (entry, name) => {
  const out = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const file = join(tmp, `${name}.cjs`);
  writeFileSync(file, out.outputFiles[0].text);
  delete require.cache[require.resolve(file)];
  return require(file);
};
const credits = load("src/lib/credits.ts", "credits");
const args = process.argv.slice(2);
const origin = (args.includes("--origin") ? args[args.indexOf("--origin") + 1] : "https://glyphcall.com").replace(/\/$/, "");
const outPath = args.includes("--output") ? args[args.indexOf("--output") + 1] : null;
if (outPath && args.filter((a) => a === "--output").length > 1) throw new Error("--output takes one path");

const results = [];
let bad = 0;
const check = (name, ok, detail) => { results.push({ name, ok, detail }); if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); };
/** A box-side connect timeout is not a site failure (measured 28 Nov: the same fetch succeeds seconds later): three tries, 2 s apart. */
const fetchText = async (url, headers = {}) => {
  for (let attempt = 1; ; attempt++) {
    try { const r = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) }); return { status: r.status, text: await r.text() }; }
    catch (e) { if (attempt >= 3) throw e; await new Promise((r) => setTimeout(r, 2_000)); }
  }
};
const get = (path, headers = {}) => fetchText(`${origin}${path}`, headers);

const ladder = credits.PLAN_LADDER;
const retiredRows = credits.CREDIT_PLANS.filter((p) => p.kind === "retired" && p.url !== "");
check("no retired payment link is offered as a live row", retiredRows.length === 0, `${retiredRows.length} retired rows carry a link`);

// /pricing: every ladder step with its own Stripe link, the rate card and the calculator.
{
  const page = await get("/pricing");
  check("/pricing answers 200", page.status === 200, `HTTP ${page.status}`);
  for (const p of ladder) {
    const link = p.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    check(`/pricing sells ${p.name} on its own link`, new RegExp(`href="[^"]*${link}[^"]*"`).test(page.text), p.url);
  }
  check("/pricing carries the unit rate card", /What a unit costs/.test(page.text) && /per 1,000 characters/.test(page.text));
  check("/pricing carries the usage calculator", /id="c-h"/.test(page.text) && /id="plans" type="application\/json"/.test(page.text));
  check("/pricing offers no rung outside the ladder", !/\$19 a month/.test(page.text), "the retired $19 developer plan appears");
}
// /credits (HTML): the one ladder, no second $3 and no $19, the packs intact.
{
  const page = await get("/credits", { accept: "text/html" });
  check("/credits (html) answers 200", page.status === 200, `HTTP ${page.status}`);
  for (const p of ladder) check(`/credits sells ${p.name}`, new RegExp(`href="[^"]*${p.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^"]*"`).test(page.text), p.url);
  const monthlyBlock = /Monthly plan<\/h2>[\s\S]{0,900}/.exec(page.text);
  check("/credits has no second monthly-plan block", !monthlyBlock, monthlyBlock ? "the duplicate block is live" : "one ladder section only");
  check("/credits offers no $19 rung", !/\$19 a month/.test(page.text));
}
// /account: the account picker names the ladder and the checkout routes exist.
{
  const page = await get("/account");
  for (const p of ladder) check(`/account offers ladder-${p.id}`, page.text.includes(`/account/checkout/ladder-${p.id}`));
}
// A tool page on this host and on the tools host: the offers come from the ladder.
for (const host of [origin, "https://tools.funwords.eu"]) {
  const page = await fetchText(`${host}/speech-to-text-api`).then((r) => r.text).catch(() => "");
  check(`${host}: the API page sells the ladder, not $3/$19`, /\$9 a month/.test(page) && !/\$19 a month/.test(page));
}
// /transcribe-pro: English for a crawler, and a localized title still declares English.
{
  const crawler = await get("/transcribe-pro", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" });
  check("/transcribe-pro is English for a crawler", /<html lang="en">/.test(crawler.text) && /hours a month/.test(crawler.text));
  const fromSweden = await get("/transcribe-pro", { "user-agent": "Mozilla/5.0", "accept-language": "sv,en;q=0.8" });
  check("/transcribe-pro keeps lang=en on a localized title", /<html lang="en">/.test(fromSweden.text), "the body is English; only title and description follow the visitor");
}
// The claim path (a paid buyer lands here) answers 200 or its honest 400, never a 500.
{
  const claim = await get("/credits/claim?session_id=cs_live_checkProbeOnly");
  check("/credits/claim answers (200 or 400, never 5xx)", claim.status < 500, `HTTP ${claim.status}`);
}
// The sitemap money pages are alive.
for (const path of ["/", "/pricing", "/start", "/account", "/credits", "/transcribe-pro", "/text-to-speech-api", "/speech-to-text-api", "/faq", "/refunds"]) {
  const page = await get(path);
  check(`${path} is 200`, page.status === 200, `HTTP ${page.status}`);
}
if (outPath) writeFileSync(outPath, JSON.stringify({ origin, at: new Date().toISOString(), results }, null, 2));
console.log(bad ? `check-monetization-live: ${bad} FAILURES` : "check-monetization-live: ALL OK");
if (bad) process.exitCode = 1;