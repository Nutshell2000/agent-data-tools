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
  assert.match(html, /data-ev="start_open_studio">Studio<\/a>/, "the header Studio button is counted as a start-page action");
  assert.doesNotMatch(html, /navigator\.sendBeacon/, "page-beacon is injected once by the shared middleware");
  const cards = [...html.matchAll(/<article class="choice" id="([a-z]+)">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 5);
  for (const [, id, body] of cards) {
    assert.equal((body.match(/<li>/g) || []).length, 3, `${id}: three steps`);
    assert.match(body, new RegExp(`href="https://voice\.glyphcall\.com/studio#${id}"`), `${id}: the button opens that part of Studio`);
    assert.match(body, new RegExp(`data-ev="start_choice_${id}"`), `${id}: the selected task is measured`);
    assert.match(body, /<svg class="art"/, `${id}: a picture`);
  }
  assert.ok(!/ElevenLabs|server|API|x402|USDC/i.test(html), "plain words only, no rival and no technical terms");
});

test("the start page distinguishes free voiceover/text transcription from paid workflows and subtitle exports", () => {
  const html = load("src/lib/start-page.ts").startPage("https://glyphcall.com");
  const { PLAN_LADDER, VOICE_HOURS_PACK_USD_CENTS } = load("src/lib/credits.ts");
  const paidOptions = `a $${VOICE_HOURS_PACK_USD_CENTS / 100} one-time pack or a plan from $${PLAN_LADDER[0].usdCents / 100}/month`;
  const costs = Object.fromEntries([...html.matchAll(/<article class="choice" id="([a-z]+)">[\s\S]*?<p class="cost">([^<]+)<\/p>[\s\S]*?<\/article>/g)]
    .map(([, id, cost]) => [id, cost]));
  assert.deepEqual(costs, {
    tts: "Free, on your device",
    audiobook: paidOptions,
    podcast: paidOptions,
    stt: `Free text transcript up to 5 minutes; subtitles or longer recordings need ${paidOptions}`,
    clean: paidOptions,
  });
  assert.match(html, /No account needed\. Short voiceovers and text transcripts up to 5 minutes are free; other tools and subtitles need/);
  assert.doesNotMatch(html, /Free, no account/);
  assert.match(html, /<meta name="description" content="Short voiceovers and text transcripts up to 5 minutes are free\. Audiobooks, podcasts, subtitles and clean audio need/);
});

test("the homepage opens the editor directly and sends each illustrated choice to its tool", () => {
  const html = load("src/lib/home-page.ts").landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  assert.match(html, /<a class="btn primary" href="https:\/\/voice\.glyphcall\.com\/studio#tts" data-ev="nav_studio">Open Studio free<\/a>/);
  const picks = [...html.matchAll(/<a class="tile" href="https:\/\/voice\.glyphcall\.com\/studio#([a-z]+)" data-ev="nav_studio"><svg class="art"/g)].map((m) => m[1]);
  assert.deepEqual(picks, ["tts", "audiobook", "podcast", "stt", "clean"]);
  assert.ok(!/Studio Director|A creative workspace/.test(html), "the long sections are gone");
});

test("the front page carries the Bing Webmaster verification tag (27 Nov 2026)", () => {
  const html = load("src/lib/home-page.ts").landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  assert.match(html, /<meta name="msvalidate\.01" content="EB06615EA246079E760F3552B12F9667">/);
});

test("the front page's three offer cards each carry an action: free Studio, the entry plan, the $1 pack (28 Nov 2026)", () => {
  // Measured before: the cards showed a price and one sentence with no button, so a visitor ready to buy had to
  // find Pricing first. Each card now acts: free opens Studio, the other two go straight to the same Stripe
  // links /pricing sells (one ladder, one link per rung), tagged for the home door and counted by the beacon.
  const html = load("src/lib/home-page.ts").landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  const cards = /<div class="cards3">([\s\S]*?)<\/div>\s*<p class="offer-link">/.exec(html)[1];
  const buttons = [...cards.matchAll(/<a class="btn[^"]*" href="([^"]+)" data-ev="([^"]+)">([^<]*)<\/a>/g)];
  assert.equal(buttons.length, 3, "one action per card");
  const [free, starter, pack] = buttons;
  // The hrefs are HTML-escaped, as the page requires.
  const href = (m) => m[1].split("&" + "amp;").join("&");
  assert.equal(href(free), "https://voice.glyphcall.com/studio#tts");
  assert.equal(free[2], "free_start");
  assert.equal(href(starter), "https://buy.stripe.com/5kQ8wP7uiflZcJYejjbII0h?utm_source=glyphcall&utm_medium=website&utm_campaign=home&utm_content=home-starter");
  assert.equal(starter[2], "plan_click");
  assert.equal(starter[3], "Start Starter");
  assert.equal(href(pack), "https://buy.stripe.com/9B6aEX5ma5LpcJYgrrbII0a?utm_source=glyphcall&utm_medium=website&utm_campaign=home&utm_content=home-pack");
  assert.equal(pack[2], "pack_click");
  assert.equal(pack[3], "Get the $1 pack");
  // The $1 card no longer undersells: it never says the pack is for a single job, and it says the balance keeps.
  assert.doesNotMatch(html, /A one-time pack for a single job/);
  assert.match(html, /One payment, no subscription\. The balance never expires\./);
});

test("the start page tells a visitor with a bigger job what it costs, from the plan constants (29 Nov 2026)", () => {
  // Measured: /start was entirely free-only, so a visitor who wanted a whole chapter or an hour-long meeting had
  // to leave the page to learn that was even possible. One honest line now names both doors, with the figures
  // computed from the ladder and the utm tag the rest of the site uses.
  const html = load("src/lib/start-page.ts").startPage("https://glyphcall.com");
  const { PLAN_LADDER, VOICE_HOURS_PACK_URL, VOICE_HOURS_PACK_USD_CENTS } = load("src/lib/credits.ts");
  const monthly = PLAN_LADDER[0];
  assert.match(html, /Something bigger than a short clip\? The free tools cover short jobs on your own device\./);
  assert.match(html, new RegExp(`<a href="${VOICE_HOURS_PACK_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\?utm_source=glyphcall(&|&#38;)utm_medium=website(&|&#38;)utm_campaign=start(&|&#38;)utm_content=start-pack" data-ev="pack_click">\\$${VOICE_HOURS_PACK_USD_CENTS / 100} once<\\/a>`));
  assert.match(html, new RegExp(`<a href="\\/pricing" data-ev="credits_click">\\$${monthly.usdCents / 100} a month<\\/a>`));
  // The page stays plain: no rival, no technical terms (the test above this one pins that rule for the whole page).
  for (const word of ["ElevenLabs", "server", "API", "x402", "USDC"]) assert.ok(!html.includes(word), word);
  // Visible copy: scripts and styles stripped first (29 Nov 2026: a CSS comment was read as page copy).
  const visibleCopy = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ");
  assert.ok(!visibleCopy.includes("credit"), "no credit jargon in the visible copy either");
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
