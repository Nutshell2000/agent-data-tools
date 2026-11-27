// The product site in the visitor's language (src/lib/i18n): one URL per language with hreflang, a bar instead of a
// redirect, crawlers untouched, the same sections as the English page, and the owner's rules in every language.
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

let L, HOME_STRINGS, EN, landingPage, voiceConsole, CONSOLE_LABELS_EN, sitemapXml, credits;
const ORIGIN = "https://x.test";
before(async () => {
  L = await loadTypeScript(require.resolve("../src/lib/i18n/locales.ts"));
  ({ HOME_STRINGS, EN } = await loadTypeScript(require.resolve("../src/lib/i18n/home-strings.ts")));
  ({ landingPage } = await loadTypeScript(require.resolve("../src/lib/home-page.ts")));
  ({ voiceConsole, CONSOLE_LABELS_EN } = await loadTypeScript(require.resolve("../src/lib/voice-console.ts")));
  ({ sitemapXml } = await loadTypeScript(require.resolve("../src/discovery.ts")));
  credits = await loadTypeScript(require.resolve("../src/lib/credits.ts"));
});

/** A language's front page as the Worker serves it: the one template in that language, plus the language parts. */
const page = (lang, card = true) => L.withLanguages(landingPage("Glyphcall", ORIGIN, card, { lang }), ORIGIN, lang);
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
const sectionIds = (html) => [...html.matchAll(/<section[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);

test("Accept-Language decides; the country alone offers too (owner 26 Nov 2026); crawlers and explicit choices are respected", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  const d = (h) => L.decideHome({ userAgent: chrome, ...h });
  assert.deepEqual(d({ acceptLanguage: "es-ES,es;q=0.9,en;q=0.8" }), { offer: "es" });
  assert.deepEqual(d({ acceptLanguage: "de-AT" }), { offer: "de" });
  assert.deepEqual(d({ acceptLanguage: "fr-BE,fr;q=0.9" }), { offer: "fr" });
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9" }), { offer: undefined }, "English only, no country: nothing");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9", country: "DE" }), { offer: "de" }, "the country the connection comes from offers its language on its own");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9", country: "SE" }), { offer: "sv" }, "Sweden offers Swedish, whatever the browser asks for");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9", country: "BR" }), { offer: "pt" }, "Brazil offers Portuguese");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9", country: "IN" }), { offer: "hi" }, "India offers Hindi");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9", country: "US" }), { offer: undefined }, "a country we have no language for changes nothing");
  assert.deepEqual(d({ acceptLanguage: "fi-FI", country: "PL" }), { offer: undefined }, "a language and a country we do not map: nothing");
  assert.deepEqual(d({ acceptLanguage: "es-ES,es;q=0.9,en;q=0.8", country: "DE" }), { offer: "es" }, "the browser's own choice wins over the country");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,de;q=0.8", country: "DE" }), { offer: "de" }, "English first plus the country's language: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,de;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "it-IT,it;q=0.9,es;q=0.5" }), { offer: "es" }, "first of our languages in the list");
  assert.deepEqual(d({ acceptLanguage: "en;q=0.2,es;q=0.9" }), { offer: "es" }, "q-values order the list");
  assert.deepEqual(d({ acceptLanguage: "es;q=0,en" }), { offer: undefined }, "q=0 means not wanted");
  assert.deepEqual(d({ acceptLanguage: "sv-SE" }), { offer: "sv" }, "Swedish is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,sv;q=0.8", country: "SE" }), { offer: "sv" }, "English first plus the country's Swedish: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,sv;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "nl-NL" }), { offer: "nl" }, "Dutch is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,nl;q=0.8", country: "NL" }), { offer: "nl" }, "English first plus the country's Dutch: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,nl;q=0.8", country: "BE" }), { offer: "nl" }, "Belgium's Dutch: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,nl;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "lt-LT" }), { offer: "lt" }, "Lithuanian is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,lt;q=0.8", country: "LT" }), { offer: "lt" }, "English first plus the country's Lithuanian: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,lt;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "th-TH" }), { offer: "th" }, "Thai is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,th;q=0.8", country: "TH" }), { offer: "th" }, "English first plus the country's Thai: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,th;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "pt-BR" }), { offer: "pt" }, "Portuguese is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,pt;q=0.8", country: "BR" }), { offer: "pt" }, "English first plus Brazil's Portuguese: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,pt;q=0.8", country: "PT" }), { offer: "pt" }, "Portugal's Portuguese: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,pt;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "ru-RU" }), { offer: "ru" }, "Russian is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,ru;q=0.8", country: "RU" }), { offer: "ru" }, "English first plus Russia's Russian: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,ru;q=0.8", country: "BY" }), { offer: "ru" }, "Belarus's Russian: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,ru;q=0.8", country: "KZ" }), { offer: "ru" }, "Kazakhstan's Russian: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,ru;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "zh-CN" }), { offer: "zh" }, "Chinese is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,zh;q=0.8", country: "CN" }), { offer: "zh" }, "English first plus China's Chinese: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,zh;q=0.8", country: "SG" }), { offer: undefined }, "Singapore is not mapped to Chinese: English stays the default");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,zh;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "uk-UA" }), { offer: "uk" }, "Ukrainian is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,uk;q=0.8", country: "UA" }), { offer: "uk" }, "English first plus Ukraine's Ukrainian: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,uk;q=0.8", country: "PL" }), { offer: undefined }, "Poland is not mapped to Ukrainian: English stays the default");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,uk;q=0.8", country: "US" }), { offer: undefined });
  assert.deepEqual(d({ acceptLanguage: "hi-IN" }), { offer: "hi" }, "Hindi is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,hi;q=0.8", country: "IN" }), { offer: "hi" }, "English first plus India's Hindi: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,hi;q=0.8", country: "US" }), { offer: undefined }, "without an Indian hint, English stays the default");
  assert.deepEqual(d({ acceptLanguage: "id-ID" }), { offer: "id" }, "Indonesian is one of ours now");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,id;q=0.8", country: "ID" }), { offer: "id" }, "English first plus Indonesia's Indonesian: offer it");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,id;q=0.8", country: "US" }), { offer: undefined }, "without an Indonesian hint, English stays the default");
  assert.deepEqual(d({ acceptLanguage: "en-US,en;q=0.9,fi;q=0.8", country: "PL" }), { offer: undefined }, "Finnish is not one of ours: nothing");
  assert.deepEqual(d({ acceptLanguage: "fi-FI" }), { offer: undefined }, "a language we do not have yet: nothing");
  assert.deepEqual(d({ acceptLanguage: "es", cookie: "a=1; gc_lang=de" }), { redirect: "de" }, "an explicit choice wins");
  assert.deepEqual(d({ acceptLanguage: "es", cookie: "gc_lang=en" }), {}, "English chosen: no bar");
  assert.deepEqual(d({ acceptLanguage: "es", cookie: "gc_lang=xx" }), { offer: "es" }, "unknown cookie value ignored");
  for (const ua of [undefined, "Googlebot/2.1 (+http://www.google.com/bot.html)", "Mozilla/5.0 (compatible; bingbot/2.0)", "GPTBot/1.1", "curl/8.4.0", "facebookexternalhit/1.1"]) {
    assert.deepEqual(L.decideHome({ userAgent: ua, acceptLanguage: "es", cookie: "gc_lang=es" }), {}, `crawler ${ua}: never a bar or redirect`);
  }
});

test("every language has every key of the English strings, with the same shape", () => {
  const shape = (v) => (typeof v === "function" ? "fn" : Array.isArray(v) ? `array${v.length}` : v && typeof v === "object" ? "object" : typeof v);
  const walk = (en, other, at) => {
    for (const k of Object.keys(en)) {
      if (k === "banned") continue;
      assert.ok(Object.hasOwn(other, k), `missing ${at}${k}`);
      const a = shape(en[k]), b = shape(other[k]);
      if (!(at === "" && (k === "console" || k === "ladder"))) assert.equal(b, a, `${at}${k}: ${b} where English has ${a}`);
      if (a === "object" && !Array.isArray(en[k])) walk(en[k], other[k], `${at}${k}.`);
    }
  };
  for (const lang of L.OTHER_LANGS) {
    walk(EN, HOME_STRINGS[lang], `${lang}: `);
    assert.ok(HOME_STRINGS[lang].console && HOME_STRINGS[lang].ladder, `${lang}: console labels and pricing cards`);
    for (const k of Object.keys(HOME_STRINGS[lang].console)) assert.ok(HOME_STRINGS[lang].console[k], `${lang}: console.${k}`);
  }
  for (const lang of L.LANGS) {
    const S = HOME_STRINGS[lang];
    assert.ok(S.title("Glyphcall").length <= 60, `${lang} title ${S.title("Glyphcall").length}`);
    assert.ok(S.description.length <= 160, `${lang} description ${S.description.length}`);
  }
});

test("every language home: own URL, canonical, hreflang for all plus x-default, html lang, title <= 60, description <= 160", () => {
  for (const lang of L.OTHER_LANGS) {
    const html = page(lang);
    assert.match(html, new RegExp(`<html lang="${lang}">`));
    assert.match(html, new RegExp(`<link rel="canonical" href="${ORIGIN}/${lang}/">`));
    for (const l of L.LANGS) assert.match(html, new RegExp(`<link rel="alternate" hreflang="${l}" href="${ORIGIN}${l === "en" ? "/" : `/${l}/`}">`), `${lang}: hreflang ${l}`);
    assert.match(html, new RegExp(`<link rel="alternate" hreflang="x-default" href="${ORIGIN}/">`));
    const title = /<title>([^<]+)<\/title>/.exec(html)[1];
    const desc = /<meta name="description" content="([^"]+)">/.exec(html)[1].replace(/&#39;/g, "'");
    assert.ok(title.length <= 60, `${lang} title ${title.length}: ${title}`);
    assert.ok(desc.length <= 160 && desc.length >= 90, `${lang} description ${desc.length}: ${desc}`);
    assert.match(title, /\| Glyphcall$/);
  }
});

test("the English page names every language and keeps its own copy; the bar appears only when offered", () => {
  const en = landingPage("Glyphcall", ORIGIN, true);
  const plain = L.withLanguages(en, ORIGIN, "en");
  for (const l of L.LANGS) assert.match(plain, new RegExp(`hreflang="${l}" href="${ORIGIN}${l === "en" ? "/" : `/${l}/`}"`));
  assert.match(plain, /hreflang="x-default" href="https:\/\/x.test\/"/);
  assert.match(plain, /<details class="gc-langpick">[\s\S]*?<details class="menu">/, "the picker sits in the header, before the phone menu");
  assert.match(plain, /<nav class="gc-langrow"[^>]*>[\s\S]*?<\/nav><p class="legal">/, "the language row sits in the footer");
  assert.match(plain, /data-gc-lang-js/);
  assert.doesNotMatch(plain, /class="gc-langbar"/);
  const back = plain.replace(`${L.languageHeadLinks(ORIGIN, "en")}<style>${L.LANGUAGE_CSS}</style>`, "").replace(L.languagePicker("en", "Language"), "").replace(L.menuLanguages("en"), "")
    .replace(L.languageRow("en", "Language"), "").replace(L.LANGUAGE_SCRIPT, "");
  assert.equal(back, en, "the English page is unchanged apart from the language parts");
  const offered = L.withLanguages(en, ORIGIN, "en", "de");
  assert.match(offered, /<body[^>]*><div class="gc-langbar" lang="de"[^>]*><span>Diese Seite lieber auf Deutsch lesen\?<\/span><a [^>]*href="\/de\/"[^>]*data-gc-lang="de"/);
  assert.match(offered, /<button type="button" class="gc-stay-en" data-gc-lang="en" aria-label="Auf Englisch bleiben"/);
  assert.match(offered, /&#127468;&#127463;<\/button>/, "the UK flag stay button sets gc_lang=en");
});

test("an English-only page carries the switcher and the site bar, and no alternate it does not have", () => {
  // The install, API, pricing and legal pages exist in English only. They get the picker, the footer row and the
  // remembering script, and the bar offers the front page in the visitor's language (worded for the site, because
  // that is the page that is translated). No hreflang: an alternate must point at a page that really is in it.
  const page = `<!doctype html><html lang="en"><head><title>Install</title></head><body><nav><a href="/">Home</a></nav><main><p>English only.</p></main><footer><p class="legal">A SpellzCode service</p></footer></body></html>`;
  const html = L.withLanguages(page, ORIGIN, "en", "sv", { alternates: false, offerSite: true });
  assert.match(html, /<details class="gc-langpick">/, "the picker sits in the header");
  assert.match(html, /<nav class="gc-langrow"[^>]*>[\s\S]*?<\/nav><p class="legal">/, "the language row sits in the footer");
  assert.match(html, /data-gc-lang-js/);
  assert.match(html, /<div class="gc-langbar" lang="sv"[^>]*><span>Vill du se sajten på svenska\?<\/span><a [^>]*href="\/sv\/"[^>]*data-gc-lang="sv"[^>]*>Visa sajten på svenska<\/a>/);
  assert.doesNotMatch(html, /<link rel="alternate" hreflang=/, "no alternate for a page that exists in English only");
  assert.match(html, /og:locale" content="en_US"/, "the Open Graph locale still names the page's language");
  // Without an offer the page keeps its own copy and only gains the named parts.
  const plain = L.withLanguages(page, ORIGIN, "en", undefined, { alternates: false });
  assert.doesNotMatch(plain, /class="gc-langbar"/);
  assert.ok(plain.includes("English only.") && plain.includes("A SpellzCode service"), "the page's own copy is untouched");
  assert.ok(plain.includes(`<style>${L.LANGUAGE_CSS}</style></head>`), "the picker's CSS is the only style added");
  assert.equal((plain.match(/<details class="gc-langpick">/g) ?? []).length, 1, "one picker");
  assert.equal((plain.match(/<nav class="gc-langrow"/g) ?? []).length, 1, "one footer row");
  // Every language can offer the site, not just the page.
  for (const l of L.OTHER_LANGS) {
    assert.ok(L.LANG_INFO[l].askSite.length > 0 && L.LANG_INFO[l].yesSite.length > 0, `${l}: the site wording exists`);
    assert.ok(!L.LANG_INFO[l].askSite.includes("página") || l === "es", `${l}: the site wording does not speak about a page`);
  }
});

test("the language pages carry every section of the English page", () => {
  const en = sectionIds(landingPage("Glyphcall", ORIGIN, true)).filter((id) => id !== undefined);
  assert.deepEqual(en, ["studio-intro", "hear", "offer", "studio-work", "uses"]);
  for (const lang of L.OTHER_LANGS) {
    const ids = sectionIds(page(lang));
    for (const id of en) assert.ok(ids.includes(id), `${lang} is missing section #${id} (the English page changed; add it to lib/i18n/home-localized.ts)`);
  }
});

test("the sitemap lists each language home", () => {
  const xml = sitemapXml(ORIGIN);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/);
  for (const home of ["/", "/es/", "/de/", "/fr/", "/sv/", "/nl/", "/lt/", "/th/", "/pt/", "/ru/", "/zh/", "/uk/", "/hi/", "/id/"]) {
    const entry = new RegExp(`<url><loc>${ORIGIN}${home}</loc>[^]*?</url>`).exec(xml)?.[0] ?? "";
    for (const l of L.LANGS) assert.ok(entry.includes(`<xhtml:link rel="alternate" hreflang="${l}" href="${ORIGIN}${l === "en" ? "/" : `/${l}/`}"/>`), `${home}: alternate ${l}`);
    assert.ok(entry.includes(`hreflang="x-default" href="${ORIGIN}/"`), `${home}: x-default`);
  }
  assert.doesNotMatch(new RegExp(`<url><loc>${ORIGIN}/docs</loc>[^]*?</url>`).exec(xml)?.[0] ?? "", /xhtml:link/, "pages without languages get no alternates");
});

test("the Worker: / offers a bar or follows a choice, crawlers get English, /es redirects to /es/", async () => {
  const { Miniflare, convertV4MiniflareOptions } = require("miniflare");
  const bundle = await esbuild.build({ entryPoints: ["src/index.ts"], bundle: true, format: "esm", platform: "browser", write: false,
    external: ["cloudflare:workers", "node:*"], plugins: [{ name: "url", setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true })); } }] });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.outputFiles[0].text,
    compatibilityDate: "2026-09-01", compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true } },
    bindings: { PAY_TO: "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5", NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "off", COLD_SINGLE_ROUTES: "0", PUBLIC_BRAND: "Glyphcall", STRIPE_READ_KEY: "x" },
    outboundService: async () => new Response("unexpected", { status: 500 }),
  }));
  const browser = { accept: "text/html", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" };
  const get = (path, headers) => mf.dispatchFetch(`https://glyphcall.com${path}`, { headers, redirect: "manual" });
  try {
    let r = await get("/", { ...browser, "accept-language": "es-ES,es;q=0.9" });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("vary") ?? "", /Accept-Language/);
    assert.match(await r.text(), /class="gc-langbar" lang="es"/);

    r = await get("/", { ...browser, "accept-language": "es-ES", cookie: "gc_lang=fr" });
    assert.equal(r.status, 302);
    assert.equal(new URL(r.headers.get("location"), "https://glyphcall.com").pathname, "/fr/");
    assert.match(r.headers.get("cache-control") ?? "", /private/);
    await r.text();

    r = await get("/", { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "accept-language": "es", cookie: "gc_lang=es" });
    assert.equal(r.status, 200, "crawlers are never redirected");
    assert.doesNotMatch(await r.text(), /class="gc-langbar"/);

    r = await get("/es", browser);
    assert.equal(r.status, 301);
    assert.equal(new URL(r.headers.get("location"), "https://glyphcall.com").pathname, "/es/");
    await r.text();

    for (const l of L.OTHER_LANGS) {
      r = await get(`/${l}/`, browser);
      assert.equal(r.status, 200, `/${l}/`);
      assert.match(await r.text(), new RegExp(`<html lang="${l}">`));
    }
  } finally {
    await mf.dispose();
  }
});

test("the Worker: a country alone offers its language on a page that is not translated (owner 26 Nov 2026)", async () => {
  const { Miniflare, convertV4MiniflareOptions } = require("miniflare");
  const bundle = await esbuild.build({ entryPoints: ["src/index.ts"], bundle: true, format: "esm", platform: "browser", write: false,
    external: ["cloudflare:workers", "node:*"], plugins: [{ name: "url", setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true })); } }] });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.outputFiles[0].text,
    compatibilityDate: "2026-09-01", compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true } },
    bindings: { PAY_TO: "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5", NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "off", COLD_SINGLE_ROUTES: "0", PUBLIC_BRAND: "Glyphcall", STRIPE_READ_KEY: "x" },
    outboundService: async () => new Response("unexpected", { status: 500 }),
  }));
  // A browser set to English, on a connection that comes from Sweden: Cloudflare sets cf.country from the IP.
  const englishBrowser = { accept: "text/html", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "accept-language": "en-US,en;q=0.9" };
  // Miniflare has no Cloudflare edge: the Worker reads request.cf, which dispatchFetch sets from cf in its init.
  const fromCountry = async (path, country) => (await mf.dispatchFetch(`https://glyphcall.com${path}`, { headers: englishBrowser, cf: { country } })).text();
  try {
    // The country alone (the IP) offers the language: an English browser in Sweden is offered Swedish, and on the
    // install page - which really exists in every language - the bar is worded for this page and leads to it.
    const bar = await fromCountry("/app", "SE");
    assert.match(bar, /<div class="gc-langbar" lang="sv"[^>]*><span>Vill du se den här sidan på svenska\?<\/span><a [^>]*href="\/sv\/app"[^>]*data-gc-lang="sv"[^>]*>Visa på svenska<\/a>/);
    // A country we have no language for: no bar, and the page is otherwise unchanged.
    assert.doesNotMatch(await fromCountry("/app", "US"), /class="gc-langbar"/);
    // Transcribe Pro has its search title and description written in every language already: a visitor from
    // Sweden reads that page's own title in Swedish, and the page's lang attribute follows.
    const pro = await fromCountry("/transcribe-pro", "SE");
    const proTitle = /<title>([^<]*)<\/title>/.exec(pro);
    assert.match(proTitle[1], /^Transcribe Pro: \d+ timmar i månaden för \$\d+ \| Glyphcall$/, `the Swedish title, got: ${proTitle[1]}`);
    assert.match(/<meta name="description" content="([^"]*)">/.exec(pro)[1], /över 90 språk|90\+ språk/, "the Swedish description");
    assert.match(pro, /<html lang="sv">/, "the page's own language follows");
    assert.doesNotMatch(/<title>([^<]*)<\/title>/.exec(await fromCountry("/transcribe-pro", "US"))[1], /timmar/, "English stays for a country we have no language for");
    // The offer never touches the machine routes and the paid pages keep their own copy.
    // The switch itself works: the pages the bar leads to exist and name their own language.
    for (const path of ["/transcribe-pro", "/terms", "/privacy", "/contact", "/text-to-speech-api", "/docs"]) {
      const body = await fromCountry(path, "SE");
      assert.match(body, /<details class="gc-langpick">/, `${path}: the switcher is on the page`);
      assert.match(body, /<nav class="gc-langrow"/, `${path}: the footer row names every language`);
      assert.match(body, /data-gc-lang-js/, `${path}: a tap is remembered`);
      assert.doesNotMatch(body, /<link rel="alternate" hreflang=/, `${path}: no alternate for a page that has no translation`);
    }
    for (const l of L.OTHER_LANGS) {
      const home = await (await mf.dispatchFetch(`https://glyphcall.com/${l}/`, { headers: englishBrowser })).text();
      assert.match(home, new RegExp(`<html lang="${l}">`), `/${l}/: the bar leads to a page that really is in ${l}`);
    }
    // A crawl sees no bar, whatever the country or the cookie. The picker itself stays (it is plain markup, and it
    // is how a crawler discovers the language pages); on the front page it is there for crawlers too.
    const bot = await (await mf.dispatchFetch("https://glyphcall.com/app", { headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "accept-language": "sv", cookie: "gc_lang=sv" } })).text();
    assert.doesNotMatch(bot, /<div class="gc-langbar"/, "no bar for a crawler");
    assert.match(bot, /<details class="gc-langpick"/, "the picker stays, so the language pages stay discoverable");
    // The page's own copy is still there, unchanged.
    const app = await (await mf.dispatchFetch("https://glyphcall.com/app", { headers: englishBrowser })).text();
    assert.match(app, /<title>[^<]*<\/title>/);
  } finally {
    await mf.dispose();
  }
});

test("the installable app exists in every language, at its own URL, and the switcher stays inside it", async () => {
  const { Miniflare, convertV4MiniflareOptions } = require("miniflare");
  const { appPath } = await loadTypeScript(require.resolve("../src/lib/voice-app.ts"));
  const bundle = await esbuild.build({ entryPoints: ["src/index.ts"], bundle: true, format: "esm", platform: "browser", write: false,
    external: ["cloudflare:workers", "node:*"], plugins: [{ name: "url", setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: "node:url", external: true })); } }] });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.outputFiles[0].text,
    compatibilityDate: "2026-09-01", compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true } },
    bindings: { PAY_TO: "0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5", NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "off", COLD_SINGLE_ROUTES: "0", PUBLIC_BRAND: "Glyphcall", STRIPE_READ_KEY: "x" },
    outboundService: async () => new Response("unexpected", { status: 500 }),
  }));
  const { OTHER_LANGS } = L;
  try {
    // Every language has its own URL, and every one of them is really in that language.
    for (const l of OTHER_LANGS) {
      const body = await (await mf.dispatchFetch(`https://glyphcall.com${appPath(l)}`)).text();
      assert.match(body, new RegExp(`<html lang="${l}">`), `${appPath(l)}: its own language`);
      assert.match(body, new RegExp(`<link rel="canonical" href="https://glyphcall\\.com${appPath(l).replace(/\//g, "\\/")}">`), `${appPath(l)}: its own canonical`);
      assert.match(body, /<details class="gc-langpick">/, `${appPath(l)}: the switcher`);
      assert.match(body, /<nav class="gc-langrow"/, `${appPath(l)}: the footer row`);
      assert.match(body, /data-gc-lang="en"/, `${appPath(l)}: English is reachable from it`);
      assert.match(body, /data-gc-lang="es"/, `${appPath(l)}: so is Spanish`);
      // The page really exists in every language, so it publishes the alternates of its own cluster.
      for (const m of OTHER_LANGS) assert.match(body, new RegExp(`hreflang="${m}" href="https://glyphcall\\.com${appPath(m).replace(/\//g, "\\/")}"`), `${appPath(l)}: the alternate for ${m}`);
      assert.match(body, /hreflang="en" href="https:\/\/glyphcall\.com\/app"/, `${appPath(l)}: the English alternate`);
      assert.match(body, /hreflang="x-default"/, `${appPath(l)}: the x-default alternate`);
    }
    // The English page: the same cluster, no bar for a country we have no language for.
    const en = await (await mf.dispatchFetch("https://glyphcall.com/app", { headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131", "accept-language": "en-US,en;q=0.9" }, cf: { country: "US" } })).text();
    assert.match(en, /hreflang="sv" href="https:\/\/glyphcall\.com\/sv\/app"/, "/app: the Swedish alternate points at the Swedish page");
    assert.match(en, /<link rel="canonical" href="https:\/\/glyphcall\.com\/app">/, "/app: its own canonical");
    // A visitor who chose a language earlier is sent on to that language's page, exactly as the front page does.
    const moved = await mf.dispatchFetch("https://glyphcall.com/app", { redirect: "manual", headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131", cookie: "gc_lang=sv" } });
    assert.equal(new URL(moved.headers.get("location"), "https://glyphcall.com").pathname, "/sv/app", "a remembered choice sends /app on to it");
    assert.match(moved.headers.get("cache-control") ?? "", /private/, "the answer never caches");
    await moved.text();
    // /es/app is its own cacheable page, so a public cache can serve it to anyone: it depends on no cookie.
    const es = await mf.dispatchFetch("https://glyphcall.com/es/app", { headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131", cookie: "gc_lang=de" } });
    assert.match(await es.text(), /<html lang="es">/, "the language of the page, not of the cookie");
    assert.doesNotMatch(await (await mf.dispatchFetch("https://glyphcall.com/es/app", { headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131" } })).text(), /<div class="gc-langbar"/, "no bar on a page that is already in the visitor's language");
  } finally {
    await mf.dispose();
  }
});

test("the sitemap lists the install page in every language, each with its own alternates", async () => {
  const { appPath } = await loadTypeScript(require.resolve("../src/lib/voice-app.ts"));
  const xml = sitemapXml("https://glyphcall.com");
  const paths = [...xml.matchAll(/<loc>https:\/\/glyphcall\.com([^<]*)<\/loc>/g)].map((m) => m[1]);
  for (const l of ["/app", ...L.OTHER_LANGS.map(appPath)]) assert.ok(paths.includes(l), `${l} is listed`);
  const B = String.fromCharCode(92);
  const urlOf = (p) => {
    const escP = p.split(B).join(B + B);
    const re = new RegExp("<url><loc>https://glyphcall\\.com" + escP + "</loc>[\\s\\S]*?</url>");
    const m = re.exec(xml);
    return m ? m[0] : "";
  };
  // Every app URL names the whole app cluster, and nothing from the front page cluster.
  for (const l of L.LANGS) {
    const u = urlOf(appPath(l));
    for (const m of L.LANGS) assert.ok(u.includes(`hreflang="${m}" href="https://glyphcall.com${appPath(m)}"`), `${appPath(l)}: the ${m} alternate`);
    assert.ok(u.includes(`hreflang="x-default" href="https://glyphcall.com/app"`), `${appPath(l)}: the x-default alternate`);
    assert.ok(!u.includes(`"https://glyphcall.com/es/"`), `${appPath(l)}: never the front page URLs`);
  }
  // The front page keeps its own cluster.
  const home = urlOf("/");
  assert.ok(home.includes(`hreflang="es" href="https://glyphcall.com/es/"`), "/ keeps the front-page alternates");
  assert.ok(!home.includes("/sv/app"), "/ never points at the app pages");
});

test("/transcribe-pro search titles and descriptions fit in every language (step B drafts)", async () => {
  const { TRANSCRIBE_PRO_META } = await loadTypeScript(require.resolve("../src/lib/i18n/transcribe-pro-strings.ts"));
  for (const lang of L.LANGS) {
    const m = TRANSCRIBE_PRO_META[lang];
    for (const [h, p] of [[60, "$3"], [999, "$19"]]) {
      const t = m.title("Glyphcall", h, p), d = m.description(h, p);
      assert.ok(t.length <= 60, `${lang} title ${t.length}: ${t}`);
      assert.ok(d.length <= 160, `${lang} description ${d.length}: ${d}`);
      if (lang !== "en") for (const re of HOME_STRINGS[lang].banned) assert.doesNotMatch(`${t} ${d}`, re, `${lang}: banned ${re}`);
    }
  }
});

test("the language cookie is a preference only and the privacy page says so", async () => {
  const { PRIVACY_HTML } = await loadTypeScript(require.resolve("../src/lib/legal.ts"));
  assert.match(PRIVACY_HTML, /<code>gc_lang<\/code>/, "the privacy page names the cookie");
  assert.match(PRIVACY_HTML, /for one year/, "and how long it lasts");
  assert.match(PRIVACY_HTML, /preference only/);
  assert.doesNotMatch(PRIVACY_HTML, /The pages set no cookies\./, "no longer claims there are no cookies at all");
  // The script sets exactly gc_lang with the same lifetime the page states, and only on a tap (a click handler).
  assert.match(L.LANGUAGE_SCRIPT, /addEventListener\("click"/);
  assert.match(L.LANGUAGE_SCRIPT, /document\.cookie="gc_lang="\+a\.getAttribute\("data-gc-lang"\)\+";path=\/;max-age=31536000;samesite=lax"/);
  assert.equal((L.LANGUAGE_SCRIPT.match(/document\.cookie/g) ?? []).length, 1, "no other cookie");
  // Crawlers: the English page stays whole and reachable; no bar, no redirect, whatever the cookie or language.
  const en = landingPage("Glyphcall", ORIGIN, true);
  for (const ua of ["Googlebot/2.1 (+http://www.google.com/bot.html)", "Mozilla/5.0 (compatible; bingbot/2.0)"]) {
    assert.deepEqual(L.decideHome({ userAgent: ua, acceptLanguage: "de-DE", cookie: "gc_lang=de", country: "DE" }), {});
  }
  const offered = L.withLanguages(en, ORIGIN, "en", "es");
  assert.ok(offered.includes(en.slice(en.indexOf("<main "), en.indexOf("</main>"))), "the bar adds a strip; the English page under it is unchanged");
});
