// The installable voice app (src/lib/voice-app.ts): /app, its manifest and a service worker that is limited to /app.
const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");

async function loadTypeScript(entry) {
  const built = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, external: ["cloudflare:workers"] });
  const mod = new Module(entry, null);
  mod.filename = entry;
  mod.paths = Module._nodeModulePaths(process.cwd());
  mod._compile(built.outputFiles[0].text, entry);
  return mod.exports;
}

let A, landingPage;
// The page escapes every string it prints (lib/voice-app.ts esc), so a copy with an apostrophe or an ampersand
// appears escaped in the markup.
const esc = (s) => s.replace(/[&<>"']/g, (c) => { const e = {}; e[38] = "&amp;"; e[60] = "&lt;"; e[62] = "&gt;"; e[34] = "&quot;"; e[39] = "&#39;"; return e[c.charCodeAt(0)] || c; });
before(async () => {
  A = await loadTypeScript(require.resolve("../src/lib/voice-app.ts"));
  ({ landingPage } = await loadTypeScript(require.resolve("../src/lib/site-pages.ts")));
});

test("the app page holds the console, links the manifest and registers the worker for /app only", () => {
  const html = A.appPage("Glyphcall", "https://x.test");
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  assert.match(html, /id="app-vc"/);
  assert.match(html, /serviceWorker\.register\("\/sw\.js",\{scope:"\/app"\}\)/);
  assert.match(html, /beforeinstallprompt/);
  assert.match(html, /Add to Home Screen/);
  assert.match(html, /Want this in your own app\? Our <a href="\/text-to-speech-api">text to speech API<\/a> speaks your text on our servers\./, "the console points a delighted visitor at the paid TTS API");
  assert.match(html, /Need transcription in your app\? See the <a href="\/speech-to-text-api">speech to text API<\/a>/, "the STT tab points at the paid STT API");
  assert.match(html, /Voice generation and transcription run on our servers through an API, priced per call with a key\./, "the developer card states what the API actually is");
  assert.doesNotMatch(html, /The same voices|price per hour|x402|MPP|USDC|Tempo|wallet/i, "no misleading or payment-protocol words on a human page");
});

test("the app page publishes WebApplication structured data so search engines can list the free app", () => {
  const html = A.appPage("Glyphcall", "https://x.test");
  assert.match(html, /<script type="application\/ld\+json" data-ld="app">/);
  const ld = JSON.parse(/<script type="application\/ld\+json" data-ld="app">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(ld["@type"], "WebApplication");
  assert.equal(ld.name, "Glyphcall Voice");
  assert.equal(ld.url, "https://x.test/app");
  assert.match(ld.description, /Install Glyphcall Voice on Windows|natural voices and speech to text/i);
  assert.ok(!ld.aggregateRating && !ld.review, "no unverified rating or review is published");
});

test("the app page shows a FAQPage matching its visible questions and declares a twitter card", () => {
  const html = A.appPage("Glyphcall", "https://x.test");
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  const faq = JSON.parse(/<script type="application\/ld\+json" data-ld="faq">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(faq["@type"], "FAQPage");
  assert.ok(faq.mainEntity.length >= 3, "three questions");
  for (const q of faq.mainEntity) {
    assert.equal(q["@type"], "Question");
    assert.ok(html.includes(q.name) && html.includes(q.acceptedAnswer.text), `visible: ${q.name}`);
  }
});

// The install page exists in every language (src/lib/i18n/app-strings.ts), at "/app" and "/<lang>/app".
test("the app page is written in every language it exists in, and names its own URL", async () => {
  const { LANGS } = await loadTypeScript(require.resolve("../src/lib/i18n/locales.ts"));
  const { APP_STRINGS } = await loadTypeScript(require.resolve("../src/lib/i18n/app-strings.ts"));
  for (const lang of LANGS) {
    const path = lang === "en" ? "/app" : `/${lang}/app`;
    const html = A.appPage("Glyphcall", "https://x.test", lang, path);
    const s = APP_STRINGS[lang];
    assert.match(html, new RegExp(`<html lang="${lang}">`), `${path}: the page names its language`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://x\\.test${path}">`), `${path}: its own canonical`);
    assert.ok(html.includes(esc(s.h1)), `${path}: its own heading`);
    assert.ok(html.includes(esc(s.faqH2)), `${path}: its own questions heading`);
    assert.ok(html.includes(esc(s.offline)), `${path}: its own offline note`);
    // The console is the page's own: its labels come with the language, and the page's API links keep their labels.
    assert.ok(html.includes(s.upsellTts(s.apiTts)), `${path}: its own TTS upsell`);
    assert.ok(html.includes(s.upsellStt(s.apiStt)), `${path}: its own STT upsell`);
    assert.ok(html.includes(`aria-selected="true">${esc(s.console.tts)}</button>`), `${path}: its own console tab`);
    // The questions the page answers are the ones in its structured data, in the same words.
    const faq = JSON.parse(/<script type="application\/ld\+json" data-ld="faq">([\s\S]*?)<\/script>/.exec(html)[1]);
    assert.equal(faq.mainEntity.length, s.faq.length);
    for (const [i, q] of faq.mainEntity.entries()) {
      assert.equal(q.name, s.faq[i][0], `${path}: question ${i}`);
      assert.equal(q.acceptedAnswer.text, s.faq[i][1], `${path}: answer ${i}`);
      assert.ok(html.includes(q.name) && html.includes(q.acceptedAnswer.text), `${path}: visible: ${q.name}`);
    }
    // Every page carries a console whose own labels match the page (the English one is the console's default copy).
    assert.ok(html.includes(esc(s.console.drop)), `${path}: its own console drop label`);
    // No page still states a monthly allowance: the free tier has no monthly cap (owner, 26 Nov 2026). The
    // console's at-limit copy is unreachable dead text while it is free, so this reads the visible page only.
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ");
    assert.doesNotMatch(visible, /monthly free allowance|10,?000 (characters|speech)/i, `${path}: no stale allowance`);
  }
});

test("a page in another language opens on that language's own voice and transcription language", async () => {
  const { OTHER_LANGS } = await loadTypeScript(require.resolve("../src/lib/i18n/locales.ts"));
  // The voice Kokoro has in that language, and the transcription language Whisper opens on.
  const cases = {
    es: ["ef_dora", "spanish"], de: ["af_heart", "german"], fr: ["ff_siwis", "french"], sv: ["af_heart", "swedish"],
    nl: ["af_heart", "dutch"], lt: ["af_heart", "lithuanian"], th: ["af_heart", "thai"], pt: ["pf_dora", "portuguese"],
    ru: ["af_heart", "russian"], zh: ["zf_001", "chinese"], uk: ["af_heart", "ukrainian"], hi: ["hf_alpha", "hindi"],
    id: ["af_heart", "indonesian"],
  };
  for (const lang of OTHER_LANGS) {
    const [voice, stt] = cases[lang];
    const html = A.appPage("Glyphcall", "https://x.test", lang, `/${lang}/app`);
    assert.ok(html.includes(`"${voice}"`), `/${lang}/app: starts on its own voice (${voice})`);
    assert.ok(html.includes(`value="${stt}" selected`), `/${lang}/app: transcription opens on ${stt}`);
  }
});

test("the manifest is installable: name, standalone, start inside the scope, a 512 px icon", () => {
  const m = A.appManifest("Glyphcall");
  assert.equal(m.display, "standalone");
  assert.equal(m.scope, "/app");
  assert.ok(String(m.start_url).startsWith("/app"));
  assert.ok(m.icons.some((i) => i.sizes === "512x512" && i.type === "image/png"));
  assert.ok(m.name && m.short_name);
  assert.match(m.description, /no monthly cap/i, "the manifest names no allowance the site no longer has");
});

test("the service worker caches the shell and the model runtime and never touches other paths or methods", () => {
  const sw = A.appServiceWorker();
  assert.match(sw, /addEventListener\("fetch"/);
  assert.match(sw, /r\.method!=="GET"/);
  assert.match(sw, /cdn\\\.jsdelivr\\\.net/);
  assert.doesNotThrow(() => new Function(sw));
});
