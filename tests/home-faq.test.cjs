// The homepage FAQ and its FAQPage structured data come from one list (src/lib/home-page.ts HOME_FAQ), so they cannot drift apart.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const esbuild = require("esbuild");

function render(lang) {
  const result = esbuild.buildSync({ entryPoints: ["src/lib/home-page.ts"], bundle: true, platform: "node", format: "cjs", write: false });
  const mod = { exports: {} };
  new Function("module", "exports", "require", result.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports.landingPage("Glyphcall", "https://glyphcall.com", true, { lang });
}

test("the homepage carries FAQPage markup that matches its visible questions (26 Nov 2026)", () => {
  for (const lang of ["en", "sv"]) {
    const html = render(lang);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const faq = blocks.find((b) => b["@type"] === "FAQPage");
    assert.ok(faq, `${lang}: FAQPage markup present`);
    const visible = [...html.matchAll(/<details><summary>([^<]*)<\/summary>/g)].map((m) => m[1].replace(/&#39;/g, "'"));
    const marked = faq.mainEntity.map((q) => q.name);
    assert.deepEqual(marked, visible, `${lang}: the same questions in the same order`);
    assert.ok(marked.length >= 6);
    for (const q of faq.mainEntity) {
      assert.equal(q["@type"], "Question");
      assert.ok(q.acceptedAnswer.text.length > 30, q.name);
      assert.ok(!/[<>]/.test(q.acceptedAnswer.text), `${q.name}: the answer in the markup has no tags`);
    }
  }
});

test("the homepage answers the language and privacy questions with the real numbers (26 Nov 2026)", () => {
  const html = render("en");
  const faq = JSON.parse(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[\s\S]*?)<\/script>/.exec(html)[1]);
  const answer = (needle) => faq.mainEntity.find((q) => q.name.includes(needle)).acceptedAnswer.text;
  const lang = answer("languages");
  assert.match(lang, /54 voices in 9 languages/);
  assert.match(lang, /19 languages/, "browser transcription languages, counted from the tool's own list");
  assert.match(lang, /more than 90/);
  assert.match(answer("uploaded"), /not uploaded/);
  assert.ok(!/ElevenLabs/.test(html), "the home page names no rival (owner rule, 17 Nov 2026)");
});
