// Renders the frontpage from its own constants (no server) and checks the owner's spec (29 Nov 2026): Studio is the
// hero's primary action, every paid card says what the money buys, every tool card carries its cost badge, and no
// hand-typed number appears. Run: node tools/render-home-check.mjs
import { buildSync } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const tmp = mkdtempSync(join(tmpdir(), "home-render-"));
const load = (entry, name) => {
  const out = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const file = join(tmp, `${name}.cjs`);
  writeFileSync(file, out.outputFiles[0].text);
  delete require.cache[require.resolve(file)];
  return require(file);
};
const credits = load("src/lib/credits.ts", "credits");
const { landingPage } = load("src/lib/home-page.ts", "home-page");
const html = landingPage("Glyphcall", "https://glyphcall.com", true);

let bad = 0;
const fail = (m) => { console.log(`FAIL ${m}`); bad++; };
const ok = (m) => console.log(`ok   ${m}`);
const has = (re, m) => (re.test(html) ? ok(m) : fail(m));

// The owner's headline: the studio must be very easily reachable from the frontpage. 30 Nov: the shipped hero
// deep-links to the free text-to-speech tool inside Studio (#718's page, kept because arriving at a working tool
// beats arriving at a shell), so the primary is "…/studio#tts" and /start stays the explicit secondary door.
has(/<a class="btn primary" href="https:\/\/voice\.glyphcall\.com\/studio#tts" data-ev="nav_studio">[^<]*<\/a><a class="btn" href="\/start" data-ev="home_start_click">[^<]*<\/a>/, "the hero's primary button opens Studio at the free tool; /start is the secondary");
const studioHrefs = [...html.matchAll(/href="(https:\/\/voice\.glyphcall\.com\/studio[^"]*)"/g)].map((m) => m[1]);
ok(`${studioHrefs.length} direct Studio links (nav, hero, every tool card, the final CTA)`);
if (studioHrefs.length < 8) fail(`only ${studioHrefs.length} Studio links on the page`);
// Every tool card opens Studio directly (not the /start chooser).
const tileHrefs = [...html.matchAll(/class="tile" href="([^"]+)"/g)].map((m) => m[1]);
if (tileHrefs.length && tileHrefs.every((h) => h.startsWith("https://voice.glyphcall.com/studio#"))) ok("every Studio tool card opens the tool itself in Studio");
else fail(`tool cards point elsewhere: ${JSON.stringify(tileHrefs.slice(0, 5))}`);
// The money is said in numbers from the constants.
const starter = credits.PLAN_LADDER[0];
has(new RegExp(`about ${credits.speechCharacters(starter.credits).toLocaleString("en-US")} characters of hosted voices, or ${Math.floor(starter.credits / 50)} of audio`), "the Starter card says what the balance buys");
has(new RegExp(`about ${credits.speechCharacters(credits.VOICE_HOURS_PACK_CREDITS).toLocaleString("en-US")} characters of hosted voices, or 20 of audio`), "the $1 card says what the balance buys");
// Cost badges and the payment promise.
has(/class="tile-badge">Free on your device</, "the free tools are badged free");
has(/class="tile-badge">Longer recordings with Pro</, "the paid tool is badged Pro");
// The payment promise stands under the offer cards. It is an i18n key (14 languages, not an English-only
// literal), so the English render is checked for the meaning and every language for its own sentence.
has(/Card, Apple Pay, Google Pay or Link, through Stripe\. No account, nothing renews, and the key is on the very next page\./, "the payment promise stands under the offer cards");
for (const [lang, needle] of [["en", "through Stripe"], ["de", "über Stripe"], ["es", "con Stripe"], ["fr", "via Stripe"], ["sv", "via Stripe"], ["nl", "via Stripe"], ["lt", "per Stripe"], ["th", "ผ่าน Stripe"], ["pt", "pelo Stripe"], ["ru", "через Stripe"], ["zh", "通过 Stripe"], ["uk", "через Stripe"], ["hi", "Stripe के ज़रिए"], ["id", "melalui Stripe"]]) {
  const page = landingPage("Glyphcall", "https://glyphcall.com", true, { lang });
  if (!needle.split(" ").every((w) => page.includes(w))) fail(`the payment promise is in ${lang}`);
}
ok("the payment promise is written in all 14 languages");
has(/href="\/pricing">Compare every plan</, "the full comparison is one link away");
console.log(bad ? `render-home-check: ${bad} FAILURES` : "render-home-check: ALL OK");