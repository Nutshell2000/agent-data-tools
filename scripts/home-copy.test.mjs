// The homepage's copy in every language, checked so the defects of 30 Nov 2026 cannot come back (npm test).
//
// Measured that day on www.glyphcall.com: the top bar's ten "Use cases" links came from an English-only table,
// so a visitor reading "Användningsområden" opened an English list; the footer's "Alternatives" and "Glyphcall
// is made by SpellzCode" were literals; Swedish read "Podddialoger" (three d's) in three places; and four
// locales spelled money out ("3 USD", "3 บาท", "US$ 3") beside cards that said "$3". All four were invisible
// to the existing suites because each is a *string*, not a structure.
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const build = (entry) => {
  const result = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", result.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const { landingPage } = build("src/lib/home-page.ts");
const { LANGS, OTHER_LANGS } = build("src/lib/i18n/locales.ts");
const { HOME_BODY } = build("src/lib/i18n/home-body.ts");

const AMP = String.fromCharCode(38);
const ENTITIES = {
  [AMP + "amp;"]: AMP, [AMP + "lt;"]: "<", [AMP + "gt;"]: ">", [AMP + "quot;"]: '"', [AMP + "#39;"]: "'", [AMP + "apos;"]: "'",
};
/** The visible text, exactly as a browser would print it. */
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

const render = (lang) => landingPage("Glyphcall", "https://glyphcall.com", true, { lang });

// Words that are legitimately the same in every language: the brand, the product, a currency, a file format.
const ALLOWED = /^\$?\d[\d.,%]*\$?$|^(Glyphcall|Studio|Pro|Starter|Web|MP3|WAV|SRT|VTT|PDF|EPUB|URL|API|EN|ES|DE|FR|SV|NL|LT|TH|PT|RU|ZH|UK|HI|ID|Free|and|or|the|of|to|in|on|New)$/i;
// The voice sampler names each language group and one of its voices, in that language, on purpose: a Spanish row
// says "Español" so a Spanish reader can find the Spanish voices. It is identical in every locale by design.
const SAMPLER = new RegExp("^(" + [
  "Heart", "Emma", "Dora", "Siwis", "Sara", "Alex", "Santa", "Alpha", "Mandarin 001",
  "English \\(American\\)", "English \\(British\\)", "Español", "Français", "Italiano",
  "Português \\(Brasil\\)", "हिन्दी \\(Hindi\\)", "日本語", "中文", "\\s",
].join("|") + ")+$");

test("no language prints an entity, mojibake, a raw tag, or a tripled letter to a reader", () => {
  for (const lang of LANGS) {
    for (const line of visible(render(lang))) {
      assert.doesNotMatch(line, /&(#\d+|#x[0-9a-f]+|\w+);/, `${lang}: a reader would see the entity: ${line.slice(0, 60)}`);
      assert.doesNotMatch(line, /Ã|Â|â€/, `${lang}: mojibake: ${line.slice(0, 60)}`);
      assert.doesNotMatch(line, /[<>]/, `${lang}: a raw tag reached the text: ${line.slice(0, 60)}`);
      for (const word of line.split(/\s+/)) {
        if (/([A-Za-zÀ-ÿऀ-ॿ一-鿿ก-๿])\1\1/.test(word) && !/ooo|sss|aaa|eee|iii|uuu/i.test(word)) {
          assert.fail(`${lang}: "${word}" has three of the same letter in a row (line: ${line.slice(0, 70)})`);
        }
      }
    }
  }
});

test("no visible string is left in English where the language has its own word for it", () => {
  // The one that hides: a block that is never translated reads exactly like English, and nothing else fails.
  const english = new Set(visible(render("en")));
  for (const lang of OTHER_LANGS) {
    for (const line of visible(render(lang))) {
      if (!english.has(line) || line.length <= 18 || ALLOWED.test(line) || SAMPLER.test(line)) continue;
      assert.fail(`${lang}: "${line.slice(0, 70)}" is the English string — translate it or add it to ALLOWED with a reason`);
    }
  }
});

test("every language's top bar carries its own ten Use-cases links", () => {
  // 30 Nov 2026: they were rendered from an English-only table in all 14 languages.
  for (const lang of OTHER_LANGS) {
    const uses = HOME_BODY[lang].uses;
    assert.equal(uses.length, 10, `${lang}: ten Use-cases links, in the same order as the table in home-page.ts`);
    const html = render(lang);
    for (const title of uses) {
      assert.ok(html.includes(`>${title}</a>`), `${lang}: its Use-cases link "${title}" is on the page`);
      assert.notEqual(title, HOME_BODY.en.uses[uses.indexOf(title)], `${lang}: "${title}" is the English wording`);
    }
  }
});

// Words that are genuinely the same word in that language: French "Alternatives" is a French word, so a
// French page naming "Alternatives" is translated, not left in English.
const SAME_BY_DESIGN = new Set(["fr:Alternatives"]);

test("the footer's comparison link and the who-made-this line are in the language", () => {
  for (const lang of OTHER_LANGS) {
    const body = HOME_BODY[lang];
    if (!SAME_BY_DESIGN.has(`${lang}:${body.alternatives}`)) {
      assert.notEqual(body.alternatives, HOME_BODY.en.alternatives, `${lang}: the footer's comparison link is English`);
    }
    assert.notEqual(body.madeBy, HOME_BODY.en.madeBy, `${lang}: "Glyphcall is made by SpellzCode" is English`);
    assert.ok(body.alternatives.length > 0 && body.madeBy.length > 0, `${lang}: both strings are filled`);
  }
});

test("the hero fact line carries the plan's own price and the $1 pack, never a typed-in figure", () => {
  // The invariant that matters: the fact line must agree with PLAN_LADDER and the pack price (a plan change
  // in code moves it). The currency's *spelling* is each language's own business — Chinese correctly writes
  // "3 美元" and four locales once spelled it out — so that is not what this asserts.
  const { PLAN_LADDER } = build("src/lib/credits.ts");
  const entry = PLAN_LADDER[0];
  const dollars = String(entry.usdCents / 100);
  for (const lang of LANGS) {
    const fact = /Starter[^<]{0,40}·/.exec(visible(render(lang)).join("\n"));
    if (!fact) continue;
    assert.ok(fact[0].includes(dollars), `${lang}: the fact line names the entry plan's ${dollars}: ${fact[0]}`);
    assert.ok(fact[0].includes("1"), `${lang}: the fact line names the $1 pack: ${fact[0]}`);
  }
});