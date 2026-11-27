// The start page sits between the front page and Studio (27 Nov 2026): choices, three steps each, one button into Studio.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const esbuild = require("esbuild");

function load(file) {
  const r = esbuild.buildSync({ entryPoints: [file], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}

test("the start page offers five choices, each with three steps and a button into the matching part of Studio", () => {
  const html = load("src/lib/start-page.ts").startPage("https://glyphcall.com");
  const title = /<title>([^<]*)<\/title>/.exec(html)[1];
  assert.ok(title.length <= 60, title);
  assert.match(html, /<link rel="canonical" href="https:\/\/glyphcall\.com\/start">/);
  const cards = [...html.matchAll(/<article class="choice" id="([a-z]+)">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 5);
  for (const [, id, body] of cards) {
    assert.equal((body.match(/<li>/g) || []).length, 3, `${id}: three steps`);
    assert.match(body, new RegExp(`href="https://voice\.glyphcall\.com/studio#${id}"`), `${id}: the button opens that part of Studio`);
    assert.match(body, /<svg class="art"/, `${id}: a picture`);
  }
  assert.ok(!/ElevenLabs|server|API|x402|USDC/i.test(html), "plain words only, no rival and no technical terms");
});

test("the front page leads to the start page, with a picture on every choice", () => {
  const html = load("src/lib/home-page.ts").landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  assert.match(html, /<a class="btn primary" href="\/start" data-ev="home_start_click">Get started<\/a>/);
  const picks = [...html.matchAll(/<a class="tile" href="\/start#([a-z]+)" data-ev="home_pick_click"><svg class="art"/g)].map((m) => m[1]);
  assert.deepEqual(picks, ["tts", "audiobook", "podcast", "stt", "clean"]);
  assert.ok(!/Studio Director|A creative workspace/.test(html), "the long sections are gone");
});

test("the front page carries the Bing Webmaster verification tag (27 Nov 2026)", () => {
  const html = load("src/lib/home-page.ts").landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  assert.match(html, /<meta name="msvalidate\.01" content="EB06615EA246079E760F3552B12F9667">/);
});

test("/pricing compares our plans with ElevenLabs, dated, from the plan constants (27 Nov 2026)", () => {
  const esbuild2 = require("esbuild");
  const r = esbuild2.buildSync({ entryPoints: ["src/lib/pricing-page.ts"], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  const html = m.exports.pricingPage("https://glyphcall.com", { long: "$0.0045", short: "$0.0100", summary: "$0.02" }, "Glyphcall");
  assert.match(html, /Compared with ElevenLabs/);
  assert.match(html, /27 November 2026/);
  for (const plan of ["Starter", "Creator", "Pro", "Scale"]) assert.ok(new RegExp(`<th scope="row">${plan}</th>`).test(html), plan);
});
