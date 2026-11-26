// The product site in the visitor's language (owner, 21 Nov 2026: "we need to have our site display in the language in
// the country the user connects from"). Plan and the data behind the language choice: the operator's notes, i18n plan.
//
// Rules this module keeps:
// - One URL per language: "/" is English (and x-default), "/es/", "/de/", "/fr/", "/sv/", "/nl/", "/lt/", "/th/", "/pt/", "/ru/", "/zh/", "/uk/", "/hi/", "/id/" are the others. Every version names all
//   the others with hreflang links, so search engines show each person the right one.
// - Nobody is redirected on a guess. A person whose browser asks for Spanish first, or whose connection comes from a
//   Spanish-speaking country (Cloudflare's request.cf.country, read from the visitor's IP), sees a one-tap bar on "/"
//   ("¿Ver esta página en español?"); only an explicit choice (a tap in the bar or the switcher, kept in the gc_lang
//   cookie) sends "/" on to that language next time. Crawlers keep no cookies and never see the bar.
// - Owner, 26 Nov 2026: "ip from the country you log in from gives you a option to autotranslate". The country the
//   request comes from now offers its language on its own: a visitor in Sweden whose browser is set to English is
//   offered Swedish, and one tap switches the site. It stays an offer, never a redirect: a shared or wrong IP, a
//   traveller or a VPN still reads English until they choose. The browser's own list wins when it names one of ours.
// - Prices stay in US dollars in every language.
import { aiCrawlerName } from "../ai-crawlers";
import { CONSOLE_LANGUAGES } from "../voice-console";

export const LANGS = ["en", "es", "de", "fr", "sv", "nl", "lt", "th", "pt", "ru", "zh", "uk", "hi", "id"] as const;
export type Lang = (typeof LANGS)[number];
export type OtherLang = Exclude<Lang, "en">;
export const OTHER_LANGS: readonly OtherLang[] = ["es", "de", "fr", "sv", "nl", "lt", "th", "pt", "ru", "zh", "uk", "hi", "id"];
export const LANG_COOKIE = "gc_lang";

const isLang = (x: string | undefined): x is Lang => (LANGS as readonly string[]).includes(x ?? "");
export const isOtherLang = (x: string | undefined): x is OtherLang => (OTHER_LANGS as readonly string[]).includes(x ?? "");

/** Each language's own name, its Open Graph locale, and the bar that offers it on the English page. */
export const LANG_INFO: Record<Lang, { name: string; label: string; ogLocale: string; ask: string; yes: string; stay: string; askSite: string; yesSite: string }> = {
  en: { name: "English", label: "Language", ogLocale: "en_US", ask: "", yes: "", stay: "", askSite: "", yesSite: "" },
  es: { name: "Español", label: "Idioma", ogLocale: "es_ES", ask: "¿Prefieres ver esta página en español?", yes: "Ver en español", stay: "Seguir en inglés", askSite: "¿Quieres ver el sitio en español?", yesSite: "Ver el sitio en español" },
  de: { name: "Deutsch", label: "Sprache", ogLocale: "de_DE", ask: "Diese Seite lieber auf Deutsch lesen?", yes: "Auf Deutsch ansehen", stay: "Auf Englisch bleiben", askSite: "Möchten Sie die Website auf Deutsch sehen?", yesSite: "Website auf Deutsch ansehen" },
  fr: { name: "Français", label: "Langue", ogLocale: "fr_FR", ask: "Voulez-vous voir cette page en français ?", yes: "Voir en français", stay: "Rester en anglais", askSite: "Voulez-vous voir le site en français ?", yesSite: "Voir le site en français" },
  sv: { name: "Svenska", label: "Språk", ogLocale: "sv_SE", ask: "Vill du se den här sidan på svenska?", yes: "Visa på svenska", stay: "Stanna på engelska", askSite: "Vill du se sajten på svenska?", yesSite: "Visa sajten på svenska" },
  nl: { name: "Nederlands", label: "Taal", ogLocale: "nl_NL", ask: "Wil je deze pagina in het Nederlands bekijken?", yes: "Bekijken in het Nederlands", stay: "Blijven in het Engels", askSite: "Wil je de site in het Nederlands bekijken?", yesSite: "Bekijk de site in het Nederlands" },
  lt: { name: "Lietuvių", label: "Kalba", ogLocale: "lt_LT", ask: "Ar norėtumėte matyti šį puslapį lietuvių kalba?", yes: "Žiūrėti lietuvių kalba", stay: "Likti anglų kalba", askSite: "Ar norėtumėte matyti svetainę lietuvių kalba?", yesSite: "Žiūrėti svetainę lietuvių kalba" },
  th: { name: "ไทย", label: "ภาษา", ogLocale: "th_TH", ask: "ต้องการดูหน้านี้เป็นภาษาไทยหรือไม่?", yes: "ดูเป็นภาษาไทย", stay: "อยู่เป็นภาษาอังกฤษ", askSite: "ต้องการดูเว็บไซต์นี้เป็นภาษาไทยหรือไม่?", yesSite: "ดูเว็บไซต์เป็นภาษาไทย" },
  pt: { name: "Português", label: "Idioma", ogLocale: "pt_BR", ask: "Prefere ver esta página em português?", yes: "Ver em português", stay: "Continuar em inglês", askSite: "Quer ver o site em português?", yesSite: "Ver o site em português" },
  ru: { name: "Русский", label: "Язык", ogLocale: "ru_RU", ask: "Хотите посмотреть эту страницу на русском?", yes: "Посмотреть на русском", stay: "Остаться на английском", askSite: "Хотите посмотреть сайт на русском?", yesSite: "Посмотреть сайт на русском" },
  zh: { name: "中文", label: "语言", ogLocale: "zh_CN", ask: "您希望用中文查看这个页面吗？", yes: "用中文查看", stay: "继续查看英文", askSite: "您想用中文浏览本网站吗？", yesSite: "用中文浏览网站" },
  uk: { name: "Українська", label: "Мова", ogLocale: "uk_UA", ask: "Хочете побачити цю сторінку українською?", yes: "Переглянути українською", stay: "Залишитися англійською", askSite: "Хочете побачити сайт українською?", yesSite: "Переглянути сайт українською" },
  hi: { name: "हिन्दी", label: "भाषा", ogLocale: "hi_IN", ask: "क्या आप यह पेज हिन्दी में देखना चाहेंगे?", yes: "हिन्दी में देखें", stay: "अंग्रेज़ी में रहें", askSite: "क्या आप यह वेबसाइट हिन्दी में देखना चाहेंगे?", yesSite: "हिन्दी में वेबसाइट देखें" },
  id: { name: "Bahasa Indonesia", label: "Bahasa", ogLocale: "id_ID", ask: "Apakah Anda ingin melihat halaman ini dalam bahasa Indonesia?", yes: "Lihat dalam bahasa Indonesia", stay: "Tetap dalam bahasa Inggris", askSite: "Ingin melihat situs ini dalam bahasa Indonesia?", yesSite: "Lihat situs dalam bahasa Indonesia" },
};

/** Where the front page lives in each language. */
export const homePath = (lang: Lang) => (lang === "en" ? "/" : `/${lang}/`);

/** Countries whose main language is one of ours; used only as a tie-breaker (see the header of this file). */
const COUNTRY_LANG: Readonly<Record<string, OtherLang>> = {
  DE: "de", AT: "de", CH: "de", LI: "de",
  ES: "es", MX: "es", AR: "es", CO: "es", CL: "es", PE: "es", VE: "es", EC: "es", GT: "es", CU: "es", BO: "es", DO: "es",
  HN: "es", PY: "es", SV: "es", NI: "es", CR: "es", PA: "es", UY: "es", PR: "es",
  FR: "fr", MC: "fr", LU: "fr", SN: "fr", CI: "fr",
  SE: "sv", FI: "sv",
  NL: "nl", BE: "nl",
  LT: "lt",
  TH: "th",
  BR: "pt", PT: "pt",
  RU: "ru", BY: "ru", KZ: "ru",
  CN: "zh",
  UA: "uk",
  IN: "hi",
  ID: "id",
};

/** Accept-Language as a list of base languages, most wanted first (q=0 dropped, order kept between equal weights). */
export function acceptedLanguages(header: string | undefined): string[] {
  if (!header) return [];
  const items = header.split(",").slice(0, 20).map((part, i) => {
    const [tag, ...params] = part.trim().split(";");
    const q = params.map((p) => /^\s*q=([0-9.]+)\s*$/i.exec(p)?.[1]).find(Boolean);
    return { base: tag.trim().toLowerCase().split("-")[0], q: q === undefined ? 1 : Number(q), i };
  }).filter((x) => /^[a-z]{2,3}$/.test(x.base) && x.q > 0);
  items.sort((a, b) => b.q - a.q || a.i - b.i);
  return [...new Set(items.map((x) => x.base))];
}

const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|mediapartners|bingpreview|facebookexternalhit|embedly|preview|lighthouse|headless|curl\/|wget|python|node-fetch|go-http|java\//i;
/** Search and AI crawlers, link previews and scripts: they get each language at its own URL and nothing else. */
export const isCrawler = (userAgent: string | undefined) => !userAgent || BOT_UA.test(userAgent) || Boolean(aiCrawlerName(userAgent));

/** The gc_lang cookie, if it holds one of our languages. */
export function chosenLanguage(cookieHeader: string | undefined): Lang | undefined {
  const m = new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([a-z]{2})(?:;|$)`).exec(cookieHeader ?? "");
  return isLang(m?.[1]) ? m![1] as Lang : undefined;
}

/**
 * Which language to offer a visitor of the English page, or undefined for none. The first of our languages in
 * Accept-Language wins; after that the country the request comes from (its IP, through Cloudflare's
 * request.cf.country) offers its own language even when the browser asks for English only. Nobody moves without a tap.
 */
export function suggestedLanguage(acceptLanguage: string | undefined, country: string | undefined): OtherLang | undefined {
  const wanted = acceptedLanguages(acceptLanguage);
  const first = wanted.find((l) => isLang(l));
  if (isOtherLang(first)) return first;
  return country ? COUNTRY_LANG[country.toUpperCase()] : undefined;
}

export type HomeDecision = { redirect: OtherLang } | { offer?: OtherLang };
/** What "/" does for this request: send an explicit choice on to its page, offer a language, or nothing. */
export function decideHome(h: { userAgent?: string; acceptLanguage?: string; cookie?: string; country?: string }): HomeDecision {
  if (isCrawler(h.userAgent)) return {};
  const chosen = chosenLanguage(h.cookie);
  if (isOtherLang(chosen)) return { redirect: chosen };
  if (chosen === "en") return {};
  return { offer: suggestedLanguage(h.acceptLanguage, h.country) };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** hreflang links for every language (and x-default to the English page) plus the Open Graph locales. */
export function languageHeadLinks(origin: string, current: Lang, pathOf: (lang: Lang) => string = homePath): string {
  return LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(origin + pathOf(l))}">`).join("")
    + `<link rel="alternate" hreflang="x-default" href="${esc(origin + pathOf("en"))}">`
    + `<meta property="og:locale" content="${LANG_INFO[current].ogLocale}">`
    + LANGS.filter((l) => l !== current).map((l) => `<meta property="og:locale:alternate" content="${LANG_INFO[l].ogLocale}">`).join("");
}

/** The language links (header picker and footer row). Plain links that work without script; a tap is remembered. */
export function languageLinks(current: Lang, pathOf: (lang: Lang) => string = homePath): string {
  return LANGS.map((l) => `<a href="${esc(pathOf(l))}" hreflang="${l}" lang="${l}" data-gc-lang="${l}"${l === current ? ' aria-current="true"' : ""}>${esc(LANG_INFO[l].name)}</a>`).join("");
}

/** The compact picker for the header: a <details> menu, no script needed to open it. */
export function languagePicker(current: Lang, label: string, pathOf: (lang: Lang) => string = homePath): string {
  return `<details class="gc-langpick"><summary aria-label="${esc(label)}">${current.toUpperCase()}</summary><div>${languageLinks(current, pathOf)}</div></details>`;
}

/** The footer row. */
export function languageRow(current: Lang, label: string, pathOf: (lang: Lang) => string = homePath): string {
  return `<nav class="gc-langrow" aria-label="${esc(label)}">${languageLinks(current, pathOf)}</nav>`;
}

/** The one-tap bar on the English page, written in the offered language. */
export function languageBar(lang: OtherLang, pathOf: (lang: Lang) => string = homePath, site = false): string {
  const i = LANG_INFO[lang];
  const ask = site ? i.askSite : i.ask;
  const yes = site ? i.yesSite : i.yes;
  return `<div class="gc-langbar" lang="${lang}" role="region" aria-label="${esc(i.name)}"><span>${esc(ask)}</span><a class="btn sm primary" href="${esc(pathOf(lang))}" hreflang="${lang}" data-gc-lang="${lang}">${esc(yes)}</a><button type="button" class="gc-stay-en" data-gc-lang="en" aria-label="${esc(i.stay)}" title="${esc(i.stay)}">&#127468;&#127463;</button></div>`;
}

/**
 * A page that exists in English only (the install, API and legal pages) still carries the switcher, and the bar on
 * it offers the site's front page in the visitor's language, which is the page that really is translated. `site`
 * picks that wording: "Ver el sitio en español" instead of "Ver esta página en español".
 */
export function siteLanguageBar(lang: OtherLang, pathOf: (lang: Lang) => string = homePath): string {
  return languageBar(lang, pathOf, true);
}

/** Remembers a tap on any [data-gc-lang] link or button for a year; the close button also hides the bar. */
export const LANGUAGE_SCRIPT = `<script data-gc-lang-js>document.addEventListener("click",(e)=>{const a=e.target&&e.target.closest&&e.target.closest("[data-gc-lang]");if(!a)return;try{document.cookie="${LANG_COOKIE}="+a.getAttribute("data-gc-lang")+";path=/;max-age=31536000;samesite=lax"+(location.protocol==="https:"?";secure":"");}catch(_){}if(a.tagName==="BUTTON"){const b=a.closest(".gc-langbar");if(b)b.remove();}});</script>`;

export const LANGUAGE_CSS = `.gc-langbar{position:relative;z-index:22;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:center;padding:8px 44px 8px 16px;background:#16161d;color:#fff;font-size:.93rem;text-align:center}
.gc-langbar .btn{background:#fff;color:#16161d;border-color:#fff}.gc-langbar button{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:44px;height:44px;border:0;background:none;color:#fff;font-size:1.4rem;line-height:1;cursor:pointer}
.gc-langbar .gc-stay-en{font-size:1.15rem}
.gc-langpick{position:relative}.gc-langpick>summary{list-style:none;cursor:pointer;display:inline-flex;align-items:center;min-height:44px;padding:0 10px;border-radius:999px;border:1px solid var(--line);font-size:.85rem;font-weight:700;color:var(--fg)}
.gc-langpick>summary::-webkit-details-marker{display:none}.gc-langpick>div{position:absolute;right:0;top:calc(100% + 6px);z-index:40;display:grid;min-width:150px;padding:6px;border-radius:14px;border:1px solid var(--line);background:#fff;box-shadow:0 18px 40px -18px rgba(22,22,29,.3)}
.gc-langpick>div a{padding:10px 12px;border-radius:10px;color:var(--fg)}.gc-langpick>div a[aria-current]{font-weight:700;background:rgba(22,22,29,.05)}
.gc-langpick>summary::after{content:none}
.gc-langrow{display:flex;flex-wrap:wrap;gap:6px 14px;margin:14px 0 0}.gc-langrow a{color:var(--muted);display:inline-flex;align-items:center;min-height:28px}.gc-langrow a[aria-current]{color:var(--fg);font-weight:700}
.gc-menulangs{display:flex;flex-wrap:wrap;gap:4px 12px;padding-top:8px;margin-top:4px;border-top:1px solid var(--line)}.gc-menulangs a[aria-current]{font-weight:700}
@media (max-width:720px){.gc-langpick{display:none}}
@media (max-width:560px){.gc-langbar{padding:4px 48px 4px 12px;font-size:.85rem}.gc-langbar span{display:none}.gc-langbar .btn{min-height:40px;padding:6px 16px}}`;

/** The languages inside the phone menu (the header picker is hidden on phones to keep Play and the menu in view). */
export const menuLanguages = (current: Lang, pathOf: (lang: Lang) => string = homePath) => `<span class="gc-menulangs">${languageLinks(current, pathOf)}</span>`;

/**
 * Adds the language parts to a page without changing its copy: the alternate links and the picker's CSS in the head,
 * the bar (when one is offered) at the top of the body, the picker in the header, the language row in the footer and
 * the small script that remembers a tap. Each insertion point is checked by tests/i18n.test.cjs, so a redesign that
 * moves them fails a test instead of silently losing the switcher.
 *
 * `alternates: false` is for a page that exists in English only (the API and legal pages): the
 * switcher is still offered so a visitor can reach this language's front page, but no hreflang alternate is
 * published, because hreflang must point at a page that really is in that language. Only pages with a real
 * translation pass them. `offerSite: true` words the bar for those pages: it leads to the front page in the offered
 * language ("Ver el sitio en español"), which is the page that really is translated. `pathOf` points the switcher,
 * the alternates and the bar at a page that exists in every language - the install page ("/es/app") - instead of the
 * front page, which is what the English-only pages keep.
 */
export function withLanguages(html: string, origin: string, current: Lang = "en", offer?: OtherLang, opts: { alternates?: boolean; offerSite?: boolean; pathOf?: (lang: Lang) => string } = {}): string {
  const pathOf = opts.pathOf ?? homePath;
  const label = LANG_INFO[current].label;
  const head = opts.alternates === false ? ogLocaleLinks(current) : languageHeadLinks(origin, current, pathOf);
  const picker = languagePicker(current, label, pathOf);
  const row = languageRow(current, label, pathOf);
  const bar = offer ? languageBar(offer, pathOf, opts.offerSite) : "";
  const MENU = /<details class="menu">(<summary[^>]*>[\s\S]*?<\/summary><div>)/;
  let out = html
    .replace("</head>", `${head}<style>${LANGUAGE_CSS}</style></head>`)
    .replace(/<body[^>]*>/, (body) => `${body}${bar}`);
  // The picker: inside the phone menu where the page has one, otherwise in the page's own header - its navigation,
  // the end of its header, or its main element, in that order, and as a last resort directly under the bar. A page
  // with none of those still gets the footer row, so the languages are always reachable.
  out = MENU.test(out)
    ? out.replace(MENU, (_m, open) => `${picker}<details class="menu">${open}${menuLanguages(current)}`)
    : out.replace(/<nav[^>]*>/, (nav) => `${picker}${nav}`);
  if (!out.includes(picker)) out = out.includes("</header>")
    ? out.replace("</header>", `${picker}</header>`)
    : out.replace(/<main[^>]*>/, (main) => `${picker}${main}`);
  if (!out.includes(picker)) out = out.replace(bar, `${bar}${picker}`);
  // The footer row: above the legal line where the page has one, otherwise at the top of the footer, and as a last
  // resort at the end of the body, so every page names every language.
  if (out.includes(`<p class="legal">`)) out = out.replace(`<p class="legal">`, `${row}<p class="legal">`);
  else if (/<footer[^>]*>/.test(out)) out = out.replace(/<footer[^>]*>/, (footer) => `${row}${footer}`);
  else out = out.replace("</body>", `${row}</body>`);
  return out.replace("</body>", `${LANGUAGE_SCRIPT}</body>`);
}

/** The Open Graph locale of this page and of the others, without any hreflang alternate (English-only pages). */
function ogLocaleLinks(current: Lang): string {
  return `<meta property="og:locale" content="${LANG_INFO[current].ogLocale}">`
    + LANGS.filter((l) => l !== current).map((l) => `<meta property="og:locale:alternate" content="${LANG_INFO[l].ogLocale}">`).join("");
}

/** The language versions of a sitemap path, as xhtml:link alternates (with x-default), or "" for a path that has none. */
export function sitemapAlternates(origin: string, path: string, pathOf: (lang: Lang) => string = homePath): string {
  if (!LANGS.some((l) => pathOf(l) === path)) return "";
  return LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(origin + pathOf(l))}"/>`).join("")
    + `<xhtml:link rel="alternate" hreflang="x-default" href="${esc(origin + pathOf("en"))}"/>`;
}
export const SITEMAP_XHTML_NS = ` xmlns:xhtml="http://www.w3.org/1999/xhtml"`;

/** The voice site's own page in each language, where one exists (Cloudflare Pages project glyphcall-voice), and the
 * name the transcription model uses for the language. German has no voices yet, so its text to speech link is English. */
export const VOICE_PAGES: Record<OtherLang, { tts: string; stt: string; srt: string; whisper: string; voice?: string }> = {
  es: { tts: "/texto-a-voz", stt: "/transcribir-audio", srt: "/generador-de-subtitulos", whisper: "spanish", voice: "ef_dora" },
  de: { tts: "/text-to-speech", stt: "/transkribieren", srt: "/untertitel-generator", whisper: "german" },
  fr: { tts: "/synthese-vocale", stt: "/transcrire-audio", srt: "/generateur-sous-titres", whisper: "french", voice: "ff_siwis" },
  // Kokoro has no Swedish voice: TTS points at the English voice page; transcription and subtitles are Swedish.
  sv: { tts: "/text-to-speech", stt: "/transkribera", srt: "/undertitel-generator", whisper: "swedish" },
  // Kokoro has no Dutch voice: TTS points at the English voice page; transcription and subtitles are Dutch.
  nl: { tts: "/text-to-speech", stt: "/audio-naar-tekst", srt: "/srt-generator", whisper: "dutch" },
  // Kokoro has no Lithuanian voice: TTS points at the English voice page; transcription and subtitles are Lithuanian.
  lt: { tts: "/text-to-speech", stt: "/transcribe", srt: "/srt-generator", whisper: "lithuanian" },
  // Kokoro has no Thai voice: TTS points at the English voice page; transcription and subtitles are Thai.
  // The console language dropdown is deferred (CONSOLE_LANGUAGES in lib/voice-console.ts), so stt uses the English path for now.
  th: { tts: "/text-to-speech", stt: "/transcribe", srt: "/srt-generator", whisper: "thai" },
  // Brazil's request found trained Kokoro voices (pf_dora, pm_alex, pm_santa) and native voice-site pages, so the
  // Portuguese page offers full text to speech as well as transcription and subtitles.
  pt: { tts: "/texto-para-fala", stt: "/transcrever-audio", srt: "/gerador-de-legendas", whisper: "portuguese", voice: "pf_dora" },
  // Kokoro has no Russian voice: TTS points at the English voice page; transcription and subtitles are Russian.
  // Russian is already in the console's STT language dropdown, so the page opens on transcription with Russian selected.
  ru: { tts: "/text-to-speech", stt: "/transcribe", srt: "/srt-generator", whisper: "russian" },
  // Kokoro has Mandarin voices upstream but they are not wired into our runtime: no voice field here. TTS points at the
  // English voice page; transcription and subtitles work in Chinese, and the console opens on Chinese in its STT dropdown.
  zh: { tts: "/text-to-speech", stt: "/transcribe", srt: "/srt-generator", whisper: "chinese" },
  // Kokoro has no Ukrainian voice: TTS points at the English voice page; transcription and subtitles are Ukrainian.
  // Ukrainian is already in the console's STT language dropdown, so the page opens on transcription with Ukrainian selected.
  uk: { tts: "/text-to-speech", stt: "/transcribe", srt: "/srt-generator", whisper: "ukrainian" },
  // Kokoro reads Hindi (hf_alpha, hf_beta, hm_omega, hm_psi) and the voice site has a native Hindi TTS page, so the
  // Hindi page offers full text to speech as well as transcription and subtitles; it opens on transcription.
  hi: { tts: "/hindi-text-to-speech", stt: "/transcribe", srt: "/srt-generator", whisper: "hindi", voice: "hf_alpha" },
  // Kokoro has no Indonesian voice: TTS points at the English voice page; transcription and subtitles are Indonesian.
  // Indonesian is added to the console's STT language dropdown in the same wave, so the page opens on transcription.
  id: { tts: "/text-to-speech", stt: "/transcribe", srt: "/srt-generator", whisper: "indonesian" },
};

const WHISPER_ISO: Readonly<Record<string, string>> = {
  english: "en", spanish: "es", french: "fr", german: "de", italian: "it", portuguese: "pt", dutch: "nl", swedish: "sv", lithuanian: "lt", thai: "th", norwegian: "nb", danish: "da",
  finnish: "fi", polish: "pl", turkish: "tr", russian: "ru", ukrainian: "uk", arabic: "ar", hindi: "hi", indonesian: "id", japanese: "ja", korean: "ko", chinese: "zh",
};
/** The console's spoken-language names in `lang` ("Inglés", "Englisch" …), from the runtime's own data; English as fallback. */
export function consoleLanguageNames(lang: OtherLang): Record<string, string> {
  let names: Intl.DisplayNames | undefined;
  try { names = new Intl.DisplayNames([lang], { type: "language" }); } catch { names = undefined; }
  const out: Record<string, string> = {};
  for (const [value, label] of CONSOLE_LANGUAGES) {
    const iso = Object.hasOwn(WHISPER_ISO, value) ? WHISPER_ISO[value] : "";
    const n = (iso && names?.of(iso)) || label;
    out[value] = n.charAt(0).toLocaleUpperCase(lang) + n.slice(1);
  }
  return out;
}
