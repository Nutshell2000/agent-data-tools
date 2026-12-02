const assert = require("node:assert/strict");
const { test } = require("node:test");
const esbuild = require("esbuild");

test("the public homepage sends creators to Studio and keeps checkout logos discreet", () => {
  const result = esbuild.buildSync({
    entryPoints: ["src/lib/home-page.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  const homepage = { exports: {} };
  new Function("module", "exports", "require", result.outputFiles[0].text)(homepage, homepage.exports, require);
  const render = homepage.exports.landingPage;
  // Every language prints its own copy; these assertions check the shared structure and targets.
  const en = render("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  // 30 Nov 2026: the hero CTA deep-links into Studio's free text-to-speech tool instead of the app shell's
  // tool dashboard, because the day rows showed 37 engaged visits with 0 jobs when it opened the dashboard
  // (the shell's first screen is SECTIONS[0] = home). The header nav still points at the Studio address for
  // someone who wants the workspace, and every tile already deep-links to its own tool.
  assert.match(en, /href="https:\/\/voice\.glyphcall\.com\/studio#tts"[^>]*>Open Studio free/);
  assert.match(en, /href="https:\/\/voice\.glyphcall\.com\/studio"[^>]*>Studio</);
  assert.doesNotMatch(en, /href="[^"]*(?:transcrib|text-to-speech|lex\.glyphcall)|<(?:textarea|audio|iframe)\b/i);
  assert.match(en, /<footer>[\s\S]*payment-marks[\s\S]*visa\.svg[\s\S]*apple-pay\.svg/);
  assert.doesNotMatch(en, /Payment options|Local payment methods|USDC|<h2>.*Pay/);
  assert.match(en, /rel="icon" href="\/favicon\.svg\?v=2"/);
  assert.match(en, /rel="apple-touch-icon" href="\/favicon\.png\?v=2"/);
  for (const lang of ["en", "sv"]) {
    const html = render("Glyphcall", "https://glyphcall.com", true, { lang });
    assert.match(html, new RegExp(`<html lang="${lang}">`));
    assert.match(html, new RegExp(`<main lang="${lang}">`));
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/studio"/, `${lang}: the Studio door`);
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/how-to\/"/, `${lang}: the how-to guides`);
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/terms"/, `${lang}: terms on the voice host`);
    assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/privacy"/, `${lang}: privacy on the voice host`);
    assert.match(html, /href="\/pricing"/, `${lang}: pricing stays on this host`);
    assert.doesNotMatch(html, /href="[^"]*(?:transcrib|text-to-speech|lex\.glyphcall)|<(?:textarea|audio|iframe)\b/i);
    assert.match(html, /<footer>[\s\S]*payment-marks[\s\S]*visa\.svg[\s\S]*apple-pay\.svg/);
    assert.doesNotMatch(html, /Payment options|Local payment methods|USDC|<h2>.*Pay/);
    assert.match(html, /rel="icon" href="\/favicon\.svg\?v=2"/);
    assert.match(html, /rel="apple-touch-icon" href="\/favicon\.png\?v=2"/);
  }
  const noCheckout = render("Glyphcall", "https://glyphcall.com", false);
  assert.doesNotMatch(noCheckout, /<ul class="payment-marks"|src="\/payment-logos\//);
  const logoResult = esbuild.buildSync({ entryPoints: ["src/lib/logo.ts"], bundle: true, platform: "node", format: "cjs", write: false });
  const logoModule = { exports: {} };
  new Function("module", "exports", logoResult.outputFiles[0].text)(logoModule, logoModule.exports);
  const logo = logoModule.exports;
  assert.match(logo.FAVICON_SVG, /#4f46e5/);
  assert.doesNotMatch(logo.FAVICON_SVG, /#1f7a4d|\{ \}/i);
  const png = Buffer.from(logo.LOGO_PNG_BASE64, "base64");
  assert.equal(png.subarray(1, 4).toString("latin1"), "PNG");
  assert.equal(png.readUInt32BE(16), 512);
});


const loadTs = (entry) => {
  const out = esbuild.buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports;
};

test("the homepage distinguishes free on-device tools from paid workflows in every language", () => {
  const { HOME_BODY } = loadTs("src/lib/i18n/home-body.ts");
  const { HOME_EXTRA } = loadTs("src/lib/i18n/home-extra.ts");
  const { landingPage } = loadTs("src/lib/home-page.ts");
  const langs = Object.keys(HOME_BODY);

  for (const lang of langs) {
    const html = landingPage("Glyphcall", "https://glyphcall.com", true, { lang });
    const badges = [...html.matchAll(/<p class="tile-badge">([^<]+)<\/p>/g)].map((match) => match[1]);
    assert.deepEqual(
      badges,
      [HOME_EXTRA[lang].freeBadge, HOME_EXTRA[lang].paidBadge, HOME_EXTRA[lang].paidBadge, HOME_EXTRA[lang].proBadge, HOME_EXTRA[lang].paidBadge],
      `${lang}: TTS is free; audiobook, podcast and cleanup tiles are paid`,
    );
    assert.ok(html.includes(HOME_BODY[lang].factFree), `${lang}: free fact is present`);
  }

  const en = landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" });
  assert.match(en, /Create voiceovers and short transcripts free on your device\. Audiobooks, podcasts and audio cleanup are available with a monthly plan or the \$1 pack\./);
  assert.match(en, /about \d[\d,]* characters of hosted voices, or about \d[\d,]* hours of transcription/);
  assert.doesNotMatch(en, /Studio Pro adds audiobook, podcast and audio cleanup tools/);
  assert.equal(HOME_EXTRA.en.allowance("75,000", "60"), "about 75,000 characters of hosted voices, or about 60 hours of transcription");
});

test("the Studio homepage never links people to the developer tool catalog", () => {
  const { landingPage } = loadTs("src/lib/home-page.ts");
  for (const lang of ["en", "sv", "de", "es"]) {
    const html = landingPage("Glyphcall", "https://glyphcall.com", true, { lang });
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    for (const banned of ["/agents", "/tools", "/docs", "/guides", "/about", "/faq", "/terms", "/privacy", "/refunds", "/changelog", "/status", "/credits", "/llms.txt", "/openapi.json"]) {
      assert.ok(!hrefs.includes(banned), `${lang}: ${banned} is a developer/tool-call page`);
    }
    assert.doesNotMatch(html, />(?:Developers|Utvecklare|Entwickler|Desarrolladores)</, `${lang}: no developer nav item`);
    // The English page keeps its exact English link text; every language names those links in its own words.
    if (lang === "en") {
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/terms">Terms</);
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/privacy">Privacy</);
    } else {
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/terms">[^<]+</);
      assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/privacy">[^<]+</);
      assert.doesNotMatch(html, /<a[^>]*>Terms<\/a>|<a[^>]*>Privacy<\/a>/, `${lang}: the footer labels are translated`);
    }
  }
});

test("a dead link opened in a browser gets a Glyphcall page; agents keep the JSON answer", () => {
  const { wantsHtml, notFoundPage } = loadTs("src/lib/not-found-page.ts");
  const chrome = "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8";
  assert.equal(wantsHtml(chrome, "navigate"), true);
  assert.equal(wantsHtml(chrome, null), true);
  assert.equal(wantsHtml("*/*", null), false, "fetch/curl default stays JSON");
  assert.equal(wantsHtml("application/json", null), false);
  assert.equal(wantsHtml("application/json, text/html", null), false);
  assert.equal(wantsHtml(chrome, "cors"), false, "a script fetch is not a page visit");
  assert.equal(wantsHtml(undefined, undefined), false);
  const html = notFoundPage();
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /href="https:\/\/voice\.glyphcall\.com\/studio"/);
  assert.doesNotMatch(html, /\/agents|\/tools|x402|USDC|llms\.txt|openapi/);
});

test("switching voice previews during loading plays only the latest selection", async () => {
  const { landingPage } = loadTs("src/lib/home-page.ts");
  const html = landingPage("Glyphcall", "https://glyphcall.com", true);
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).find(source => source.includes(".hear .voices"));
  const handlers = {};
  const players = [];
  const responses = [];
  const listen = (name, fn) => { handlers[name] = fn; };
  require("node:vm").runInNewContext(script, {
    document: { querySelector: () => ({ addEventListener: listen }) },
    window: { addEventListener: listen },
    fetch: () => new Promise(resolve => responses.push(resolve)),
    Audio: class {
      constructor(url) { this.url = url; players.push(this); }
      play() { return new Promise((_, reject) => { this.reject = reject; }); }
      pause() { this.paused = true; }
    },
  });
  const button = voice => ({
    dataset: { voice }, closest() { return this; },
    setAttribute(_, value) { this.pressed = value; },
  });
  const a = button("first"), b = button("second");
  const press = target => handlers.click({ target });
  const first = press(a), second = press(b);
  assert.equal(responses.length, 1);
  responses[0]({ ok: true, json: () => ({ previews: { first: "a.wav", second: "b.wav" } }) });
  await first;
  assert.equal(players.length, 1);
  assert.match(players[0].url, /\/b\.wav$/);
  const third = press(a);
  players[0].reject(new Error("Playback interrupted"));
  await second;
  assert.equal(a.pressed, "true");
  assert.equal(players[0].paused, true);
  assert.equal(players.length, 2);
  assert.match(players[1].url, /\/a\.wav$/);
  await press(a);
  assert.equal(a.pressed, "false");
  assert.equal(players[1].paused, true);
  players[1].reject(new Error("Playback interrupted"));
  await third;
});
