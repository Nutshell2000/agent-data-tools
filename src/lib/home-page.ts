import { webApplicationScript } from "./app-jsonld";
import { HOME_STRINGS } from "./i18n/home-strings";
import { HOME_BODY, type HomeBody } from "./i18n/home-body";
import { homePath, type Lang } from "./i18n/locales";
import { LOGO, STYLE } from "./site-style";
import { BROWSER_TRANSCRIBE_LANGUAGES, CONSOLE_VOICES, CONSOLE_VOICE_LANGS, VOICE_SITE, STUDIO_SITE } from "./voice-console";
import { PLAN_LADDER, VOICE_HOURS_PACK_CREDITS, VOICE_HOURS_PACK_URL, pageReferenceForPage, speechCharacters } from "./credits";
import { voiceProHours, voicePrices, type VoicePrices } from "./voice-pro";
import { art } from "./home-art";
import { HOME_EXTRA, type HomeExtra } from "./i18n/home-extra";
import { PAYMENT_LOGOS } from "./payment-methods";
import { HOME_LAYOUT, TRANSCRIPT_COST } from "./home-layout";

export { VOICE_SITE, STUDIO_SITE };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

const studio = VOICE_SITE + "/studio";

/** One sample voice per language, the first of each group in the console catalog (the files are on the voice host). */
const SAMPLE_VOICES = CONSOLE_VOICE_LANGS.map((g) => ({ lang: g, voice: CONSOLE_VOICES.find((v) => v.lang === g.lang) })).filter((x) => x.voice);
/**
 * The searches people actually make, each answered by an existing page that names itself canonical (checked 26 Nov 2026).
 * `title` is the English wording; the top bar prints the language's own from `body.uses` (HomeBody) in the same order,
 * so a visitor reading Spanish does not open an English list. The English pair is the source both come from.
 */
const USES: readonly [href: string, title: string, blurb: string][] = [
  [`${STUDIO_SITE}/pdf-to-audio`, "PDF to audio", "Turn a PDF into spoken audio, chapter by chapter."],
  [`${STUDIO_SITE}/epub-to-audiobook`, "EPUB to audiobook", "Convert an EPUB into an audiobook you can download."],
  [`${STUDIO_SITE}/read-pdf-aloud`, "Read a PDF aloud", "Listen to any PDF in a natural voice."],
  [`${STUDIO_SITE}/podcast-generator`, "Podcast from a script", "Write who says what; each speaker gets a voice."],
  [`${VOICE_SITE}/text-to-mp3`, "Text to MP3", "Paste text, get an audio file. Free and private."],
  [`${VOICE_SITE}/voiceover-for-videos`, "Voice-over for videos", "A narration track for your video, no sign-up."],
  [`${VOICE_SITE}/voice-generator`, "Free voice generator", "Pick a voice, type, download WAV."],
  [`${VOICE_SITE}/read-aloud`, "Read text aloud", "Any text in a natural voice, in your browser."],
  [`${VOICE_SITE}/subtitle-generator`, "Subtitles for a video", "Captions as SRT or VTT, edit before you export."],
  [`${VOICE_SITE}/speech-to-text`, "Speech to text", "Recordings to text, free in your browser."],
];
const usesSection = () => `<section class="studio-work wrap uses" id="uses" aria-labelledby="uses-title">
<h2 id="uses-title">Popular things to make</h2>
<div class="tiles">
${USES.map(([href, title, blurb]) => `<a class="tile" href="${escapeHtml(href)}" data-ev="home_use_click"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(blurb)}</p><span class="go">Open <span aria-hidden="true">→</span></span></a>`).join("\n")}
</div>
</section>`;
/** The questions on the page: the language's own list, then the language and privacy answers (27 Nov 2026). */
const faqOf = (body: HomeBody, x: HomeExtra): readonly (readonly [string, string])[] => [
  ...body.faq.slice(0, 3),
  [x.faqLangQ, x.faqLangA(CONSOLE_VOICES.length, CONSOLE_VOICE_LANGS.length, BROWSER_TRANSCRIBE_LANGUAGES)],
  [x.faqUploadQ, x.faqUploadA],
  ...body.faq.slice(3),
];
/** The visible answer without its markup, for the FAQPage structured data. */
const plainText = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const faqJsonLd = (faq: readonly (readonly [string, string])[]) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: plainText(a) } })) }).replace(/</g, "\\u003c")}</script>`;
const PICK_IDS = ["tts", "audiobook", "podcast", "stt", "clean"] as const;
const hearSection = (body: HomeBody) => `<section class="hear" id="hear" aria-labelledby="hear-title">
<div class="sample-stage"><span>Glyphcall Studio</span>
<h2 id="hear-title">${escapeHtml(body.hearTitle)}</h2>
<div class="sample-wave" aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<i style="height:${12 + Math.round(Math.abs(Math.sin(i * .61) * Math.cos(i * .17)) * 56)}px"></i>`).join("")}</div></div>
<div class="sample-content">
<p>${escapeHtml(body.hearSub(CONSOLE_VOICES.length, CONSOLE_VOICE_LANGS.length))}</p>
<p class="sample-error" role="status" aria-live="polite" hidden></p><ul class="voices">${SAMPLE_VOICES.map(({ lang, voice }) => `<li><button type="button" aria-pressed="false" data-voice="${escapeHtml(voice!.id)}" data-ev="sample_play" aria-label="Play ${escapeHtml(voice!.name)}, ${escapeHtml(lang.label)}" title="${escapeHtml(voice!.hello)}"><span class="ic" aria-hidden="true"></span>${escapeHtml(voice!.name)} <small>${escapeHtml(lang.label)}</small></button></li>`).join("")}</ul>
<a class="sample-studio" href="${studio}#tts" data-ev="nav_studio">${escapeHtml(body.heroCta)}</a></div>
</section>`;
// One player for the whole row: a press stops whatever is playing; the file name comes from the voice host's sample
// index on the first press, so nothing is downloaded until someone asks to listen.
const HEAR_SCRIPT = `<script>(() => {
  const row = document.querySelector(".hear .voices");
  if (!row) return;
  const base = "${VOICE_SITE}/samples/";
  let index, selected, player, generation = 0;
  const message = document.querySelector(".sample-error");
  function stop() {
    generation++;
    if (selected) selected.setAttribute("aria-pressed", "false");
    selected = null;
    if (player) {
      player.onended = player.onerror = null;
      player.pause();
      player = null;
    }
  }
  row.addEventListener("click", async event => {
    const button = event.target.closest("button[data-voice]");
    if (!button) return;
    const toggleOff = selected === button;
    message.hidden = true;
    message.textContent = "";
    stop();
    if (toggleOff) return;
    const current = generation;
    selected = button;
    button.setAttribute("aria-pressed", "true");
    try {
      if (!index) index = fetch(base + "index.json").then(response => {
        if (!response.ok) throw new Error("Voice samples unavailable");
        return response.json();
      }).catch(error => { index = null; throw error; });
      const manifest = await index;
      if (generation !== current) return;
      const file = manifest.previews?.[button.dataset.voice];
      if (!file) { stop(); showError(button); return; }
      player = new Audio(base + file);
      player.onended = () => { if (generation === current) stop(); };
      player.onerror = () => { if (generation === current) { stop(); showError(button); } };
      await player.play();
    } catch {
      // The manifest fetch failed (no connection, a blocked request), not the audio. Measured 1 Dec 2026 with
      // the sample host blocked: this branch ran and said nothing, so a visitor pressed again and again.
      if (generation === current) { stop(); showError(button); }
    }
  });
  function showError(button) {
    message.textContent = "This sample could not play. Check your connection and try again.";
    message.hidden = false;\n    button.focus();\n  }\n  window.addEventListener("pagehide", stop);
})();</script>`;

// The homepage sells Glyphcall Studio only. Its footer points at the voice product's own
// pages (terms, privacy, refunds on the voice site) and never at the developer tool catalog.
const STUDIO_FOOTER = (body: HomeBody) => [
  `<a href="/pricing">${escapeHtml(body.footer.pricing)}</a>`,
  `<a href="/alternatives/elevenlabs">${escapeHtml(body.alternatives)}</a>`,
  `<a href="${VOICE_SITE}/how-to/">${escapeHtml(body.footer.guides)}</a>`,
  `<a href="/contact">${escapeHtml(body.footer.contact)}</a>`,
  `<a href="${VOICE_SITE}/terms">${escapeHtml(body.footer.terms)}</a>`,
  `<a href="${VOICE_SITE}/privacy">${escapeHtml(body.footer.privacy)}</a>`,
  `<a href="${VOICE_SITE}/refunds">${escapeHtml(body.footer.refunds)}</a>`,
  escapeHtml(body.madeBy),
].join(" · ");
const PRODUCT_LINKS = (studio: string, body: HomeBody) => body.tiles.slice(0, 5).map((tile, i) => `<a href="${studio}#${["tts", "audiobook", "podcast", "stt", "clean"][i]}" data-ev="nav_studio">${escapeHtml(tile.h3)}</a>`).join("");
const USE_LINKS = (body: HomeBody) => USES.map(([href], i) => `<a href="${href}" data-ev="home_use_click">${escapeHtml(body.uses[i])}</a>`).join("");
/** What the product looks like: a drawn picture of Studio's text-to-speech view, labelled as an illustration. */
const productShot = (body: HomeBody, x: HomeExtra) => `<figure class="shot" aria-label="${escapeHtml(x.shotAlt)}">
<div class="shot-bar"><i></i><i></i><i></i><span>Studio</span></div>
<div class="shot-body"><p class="shot-text">${escapeHtml(x.shotText)}</p>
<div class="shot-row"><span class="chip">${escapeHtml(body.factVoices(CONSOLE_VOICES.length, CONSOLE_VOICE_LANGS.length))}</span><span class="chip">${escapeHtml(x.chipDevice)}</span></div>
<div class="wave" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<b style="height:${14 + Math.round(Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23)) * 34)}px"></b>`).join("")}</div>
<a class="btn primary shot-play" href="#hear">${escapeHtml(body.hearTitle)}</a></div>
<figcaption>${escapeHtml(x.shotCaption)}</figcaption></figure>`;
/** The offer in three cards, from the same plan list as /pricing. 29 Nov 2026: each card carries its own action
 * (open the free Studio, start the plan, buy the $1 pack), so a visitor who is ready to buy does not have to find
 * the Pricing page first. The links and the utm tags are the ones /pricing itself uses (one ladder, one Stripe link
 * per rung), and every click is counted by the page beacon like a /pricing click. */
const checkoutLink = (url: string, placement: string) => {
  const link = new URL(url);
  link.searchParams.set("utm_source", "glyphcall");
  link.searchParams.set("utm_medium", "website");
  link.searchParams.set("utm_campaign", "home");
  link.searchParams.set("utm_content", placement);
  const reference = pageReferenceForPage(`/${placement}`);
  if (reference) link.searchParams.set("client_reference_id", reference);
  return escapeHtml(link.href);
};
const offerSection = (x: HomeExtra, prices: VoicePrices) => `<section class="offer wrap" id="offer" aria-labelledby="offer-title"><h2 id="offer-title">${escapeHtml(x.offerTitle)}</h2>
<div class="cards3"><div class="card3"><h3>${escapeHtml(x.freeH)}</h3><p class="price">$0</p><p>${escapeHtml(x.freeP)}</p><a class="btn card-btn" href="${studio}#tts" data-ev="free_start">${escapeHtml(x.start)}</a></div>
<div class="card3 hot"><h3>${escapeHtml(x.payOnceH)}</h3><p class="price">$1</p><p>${escapeHtml(x.payOnceP)}</p><p class="allowance">${escapeHtml(x.allowance(speechCharacters(VOICE_HOURS_PACK_CREDITS).toLocaleString("en-US"), voiceProHours(prices.long, VOICE_HOURS_PACK_CREDITS).toLocaleString("en-US")))}</p><a class="btn primary card-btn" href="${checkoutLink(VOICE_HOURS_PACK_URL, "home-pack")}" data-ev="pack_click">${escapeHtml(x.packCta)}</a></div>
<div class="card3"><h3>${escapeHtml(PLAN_LADDER[0]!.name)}</h3><p class="price">$${PLAN_LADDER[0]!.usdCents / 100}<small>${escapeHtml(x.perMonth)}</small></p><p>${escapeHtml(x.starterP(PLAN_LADDER[PLAN_LADDER.length - 1]!.name))}</p><p class="allowance">${escapeHtml(x.allowance(speechCharacters(PLAN_LADDER[0]!.credits).toLocaleString("en-US"), voiceProHours(prices.long, PLAN_LADDER[0]!.credits).toLocaleString("en-US")))}</p><a class="btn card-btn" href="${checkoutLink(PLAN_LADDER[0]!.url, "home-starter")}" data-ev="plan_click">${escapeHtml(x.starterCta(PLAN_LADDER[0]!.name))}</a></div></div>
<p class="offer-link"><a href="/pricing">${escapeHtml(x.compare)}</a></p></section>`;
const styles = `
.studio-home .dd{position:relative}.studio-home .dd summary{list-style:none;cursor:pointer;color:var(--muted);padding:8px 12px;border-radius:999px;font-size:.95rem}.studio-home .dd summary::-webkit-details-marker{display:none}.studio-home .dd summary:hover,.studio-home .dd[open] summary{color:var(--fg);background:var(--card2)}.studio-home .dd>div{position:absolute;top:100%;left:0;z-index:50;min-width:230px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:8px;box-shadow:0 12px 30px rgba(0,0,0,.12);display:flex;flex-direction:column}.studio-home .dd>div a{padding:9px 12px;border-radius:8px;color:var(--fg);white-space:nowrap}.studio-home .dd>div a:hover{background:var(--card2)}

.studio-home .tiles.picks .art{width:100%;height:auto;border-radius:12px;margin-bottom:12px;display:block}.studio-home .offer{padding:24px 0 8px;text-align:center}.studio-home .cards3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:20px;text-align:left}.studio-home .card3{border:1px solid var(--line);border-radius:16px;padding:20px;background:var(--card)}.studio-home .card3.hot{border-color:var(--fg);box-shadow:0 8px 24px rgba(0,0,0,.08)}.studio-home .card3 h3{margin:0 0 4px}.studio-home .price{font-size:2rem;font-weight:700;margin:0 0 8px}.studio-home .price small{font-size:.9rem;font-weight:500;color:var(--muted)}.studio-home .card3 .card-btn{margin-top:14px;width:100%}.studio-home .card3 .allowance{margin:2px 0 0;color:var(--muted);font-size:.95rem}.studio-home .tile-badge{margin:2px 0 0;color:var(--c);font-size:.85rem;font-weight:650}.studio-home .pay-promise{margin:16px auto 0;max-width:52ch;color:var(--muted);font-size:.95rem}.studio-home .offer-link{margin-top:16px}
@media(max-width:760px){.studio-home .cards3{grid-template-columns:1fr}.studio-home header.nav nav .dd{display:none}}

.studio-home .skip{position:absolute;left:-9999px;top:0;z-index:100;background:var(--card);color:var(--fg);padding:10px 16px;border-radius:8px}
.studio-home .skip:focus{left:12px;top:12px}
.studio-home [id]{scroll-margin-top:84px}
.studio-home .hero{padding-bottom:48px}
.studio-home .hero .sub{max-width:62ch;margin:0 auto 28px;text-align:center}
.studio-home .hero .ctas{justify-content:center}
.studio-home .hero .after{margin-top:18px}
.studio-home .studio-work{padding-bottom:64px}
.studio-home .studio-work .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}
.studio-home .studio-work .tile{min-height:0;color:var(--fg);text-decoration:none}
.studio-home .studio-work .tile:hover{text-decoration:none}
.studio-home .studio-work .tile:focus-visible{outline:3px solid var(--c);outline-offset:3px}
.studio-home .studio-work .tile .go{display:block;margin-top:14px;color:var(--c);font-weight:650;font-size:.95rem}
.studio-home .studio-work h2{margin-bottom:22px}
.studio-home .studio-note{padding-bottom:60px;text-align:center}
.studio-home .studio-note h2{max-width:760px;margin:0 auto 14px;font-size:clamp(1.7rem,3vw,2.35rem)}
.studio-home .studio-note p{max-width:720px;margin:0 auto 22px;color:var(--muted);font-size:1.05rem;line-height:1.75}
.studio-home .studio-work-cta{justify-content:center;margin-top:28px}
.studio-home .director-promo{display:flex;align-items:center;justify-content:space-between;gap:18px;margin:28px auto 0;padding:20px 22px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.studio-home .director-promo h3{margin:0 0 6px}
.studio-home .director-promo p{margin:0;color:var(--muted)}
.studio-home .director-promo .btn{flex:0 0 auto}
.studio-home .studio-guides{margin:16px 0 0;text-align:center;color:var(--muted)}
.studio-home .home-faq{padding-bottom:64px}
.studio-home .home-faq details{max-width:760px;margin:10px auto;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.studio-home .home-faq summary{font-weight:700;cursor:pointer}
.studio-home .home-faq details p{margin:10px 0 0;color:var(--muted)}
.studio-home .payment-methods{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}
.studio-home .payment-methods li{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:5px 11px;font-weight:650}
.studio-home .payment-marks{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:18px;margin:26px auto 0;padding:0;list-style:none;opacity:.72}
.studio-home .payment-marks img{display:block;width:64px;height:22px;object-fit:contain}
.studio-home .facts{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;margin:14px auto 0;padding:0;list-style:none;color:var(--muted);font-size:.95rem}
.studio-home .facts li::before{content:"✓ ";color:var(--c);font-weight:700}
.studio-home .hero-grid{position:relative;display:grid;align-items:center;gap:clamp(24px,4vw,60px)}
.studio-home .hero-copy{min-width:0}
.studio-home .hear{padding:clamp(18px,3vw,32px);border:1px solid var(--line);border-radius:22px;background:var(--card);box-shadow:0 12px 32px rgba(22,22,29,.06);text-align:left;min-width:0}
.studio-home .hear h2{font-size:clamp(1.55rem,3vw,2.2rem)}
.studio-home .hear .voices{justify-content:flex-start}
.studio-home .sample-studio{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:12px;font-weight:650}
.studio-home .offer{padding:20px 16px 48px}
.studio-home .card3{display:flex;flex-direction:column;align-items:flex-start}
.studio-home .card3 .card-btn{margin-top:auto;white-space:normal;text-align:center}
.studio-home .hero h1,.studio-home .tile h3{overflow-wrap:anywhere}
@media(min-width:900px){
  .studio-home .hero-grid{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
  .studio-home .hero{padding-top:40px}
  .studio-home .hero h1{font-size:clamp(2.45rem,3.85vw,3.45rem);max-width:none;text-wrap:balance}
  .studio-home .hero-copy,.studio-home .hero-copy .sub,.studio-home .hero-copy .after{text-align:left}
  .studio-home .hero-copy h1,.studio-home .hero-copy .sub{margin-left:0}
  .studio-home .hero-copy .ctas,.studio-home .hero-copy .facts{justify-content:flex-start}
}
@media(max-width:620px){
  .studio-home .tiles.picks .tile{display:grid;grid-template-columns:3.5rem minmax(0,1fr);column-gap:14px;align-content:center;padding:16px}
  .studio-home .tiles.picks .art{grid-row:1 / span 3;align-self:center;margin:0}
  .studio-home .tiles.picks .tile h3,.studio-home .tiles.picks .tile p,.studio-home .tiles.picks .tile .go{grid-column:2;margin:0}
  .studio-home .tiles.picks .tile .go{margin-top:4px}
  .studio-home header.nav .wrap{gap:6px}
  .studio-home .nav-cta{gap:4px}
  .studio-home .nav-cta>.btn,.studio-home .menu summary{padding:9px 12px}
  .studio-home .menu>div{max-height:calc(100dvh - 70px);overflow-y:auto}
}
.studio-home .hear h2{margin-bottom:8px}
.studio-home .hear>p{margin:0 auto 20px;color:var(--muted)}
.studio-home .voices{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:0;padding:0;list-style:none}
/* When a sample cannot play, the row says so (1 Dec 2026): a press that did nothing left a visitor pressing
   again and again. It is a live region, so the message is announced, and it is only ever added to the DOM. */
.studio-home .sample-error{margin:0 0 12px;color:#a43c34;font-size:.95rem;font-weight:600}
.studio-home .sample-error[hidden]{display:none}
.studio-home .voices button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 16px;border:1px solid var(--line);border-radius:999px;background:var(--card);color:var(--fg);font:inherit;font-weight:600;cursor:pointer}
.studio-home .voices button:hover{border-color:var(--c)}
.studio-home .voices button:focus-visible{outline:3px solid var(--c);outline-offset:2px}
.studio-home .voices button[aria-pressed="true"]{background:var(--fg);color:var(--bg,#fff);border-color:var(--fg)}
.studio-home .voices .ic{width:0;height:0;border-left:9px solid currentColor;border-top:6px solid transparent;border-bottom:6px solid transparent}
.studio-home .voices button[aria-pressed="true"] .ic{width:9px;height:11px;border:0;border-left:3px solid currentColor;border-right:3px solid currentColor}
.studio-home .voices small{font-weight:500;color:inherit;opacity:.75}
.studio-home footer .legal{margin-top:24px}
@media(max-width:960px){.studio-home .nav .account-link{display:none}}
@media(max-width:620px){.studio-home .studio-work{padding-bottom:48px}.studio-home .studio-work-cta{margin-top:22px}.studio-home .director-promo{align-items:flex-start;flex-direction:column}.studio-home header.nav nav a,.studio-home .nav-cta a{min-height:44px;display:inline-flex;align-items:center}.studio-home .studio-work .tiles{grid-template-columns:1fr}}
`;

export function landingPage(brand: string, origin: string, cardReady: boolean, opts: {
  trial?: boolean; freeKey?: boolean; voiceTry?: boolean; creditsTrial?: boolean; lang?: Lang
} = {}): string {
  const lang = opts.lang ?? "en";
  const labels = HOME_STRINGS[lang];
  // The page body is written in every language (lib/i18n/home-body.ts): the words, the SEO title and the
  // description follow the locale, and <main> names that locale. A language without a body block yet keeps
  // the English body and <main lang="en">, which is honest markup.
  const body = HOME_BODY[lang] ?? HOME_BODY.en;
  const x = HOME_EXTRA[lang] ?? HOME_EXTRA.en;
  const faq = faqOf(body, x);
  const name = escapeHtml(brand);
  // 26 Nov 2026: the title names what people search for (free text to speech, audiobooks, transcription), at most 60 characters.
  const title = body.title(brand);
  const description = body.description(CONSOLE_VOICES.length, CONSOLE_VOICE_LANGS.length);
  const self = escapeHtml(origin + homePath(lang));
  const open = `<a class="btn primary" href="${studio}" data-ev="nav_studio">${escapeHtml(labels.nav.studio)}</a>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${description}">
<link rel="canonical" href="${self}"><meta name="msvalidate.01" content="EB06615EA246079E760F3552B12F9667"><link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml"><link rel="alternate icon" href="/favicon.ico?v=2"><link rel="apple-touch-icon" href="/favicon.png?v=2">
<meta name="theme-color" content="#fbfaf7">
<link rel="preconnect" href="${VOICE_SITE}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${escapeHtml(origin)}/og-glyphcall.png">
<meta property="og:site_name" content="${name}">
<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${description}"><meta property="og:url" content="${self}">
<meta property="og:image" content="${escapeHtml(origin)}/og-glyphcall.png">
${webApplicationScript({ name: brand, url: origin + homePath(lang), description, brand, offers: [], category: "MultimediaApplication", free: true })}
${faqJsonLd(faq)}
<style>${STYLE}${styles}${HOME_LAYOUT}</style>
</head>
<body class="studio-home">
<a class="skip" href="#studio-intro">${escapeHtml(body.skip)}</a>
<header class="nav"><div class="wrap">
<a class="home brand" href="${homePath(lang)}">${LOGO}${name}</a>
<nav aria-label="Main"><details class="dd"><summary>${escapeHtml(x.products)}</summary><div>${PRODUCT_LINKS(studio, body)}</div></details><details class="dd"><summary>${escapeHtml(x.useCases)}</summary><div>${USE_LINKS(body)}</div></details><a href="/pricing">${escapeHtml(labels.nav.pricing)}</a><a href="${VOICE_SITE}/how-to/">${escapeHtml(labels.nav.guides)}</a></nav>
<div class="nav-cta"><a class="account-link" href="/account">${escapeHtml(body.signIn)}</a>${open}<details class="menu"><summary>${escapeHtml(labels.menu.label)}</summary><div><a href="/pricing">${escapeHtml(labels.nav.pricing)}</a><a href="${VOICE_SITE}/how-to/">${escapeHtml(labels.nav.guides)}</a><a href="/account">${escapeHtml(body.signIn)}</a></div></details></div>
</div></header>
<main lang="${body === HOME_BODY.en ? "en" : lang}">
<section class="hero" id="studio-intro"><div class="glow"></div><div class="grid-bg"></div><div class="wrap hero-grid"><div class="hero-copy">
<p class="hero-kicker">Glyphcall Studio · ${escapeHtml(body.factNoAccount)}</p>
<h1>${escapeHtml(x.heroH1)}<br><span class="gt">${escapeHtml(x.heroAccent)}</span></h1>
<p class="sub">${escapeHtml(body.heroSub)}</p>
<div class="ctas"><a class="btn primary" href="${studio}#tts" data-ev="nav_studio">${escapeHtml(body.heroCta)}</a><a class="btn" href="/start" data-ev="home_start_click">${escapeHtml(x.startQ)}</a></div>
<p class="after">${escapeHtml(body.heroAfter)}</p>
<ul class="facts"><li>${escapeHtml(body.factVoices(CONSOLE_VOICES.length, CONSOLE_VOICE_LANGS.length))}</li><li>${escapeHtml(body.factFree)}</li><li>${escapeHtml(body.factNoAccount)}</li><li>${escapeHtml(x.factPlans(PLAN_LADDER[0]!.name, PLAN_LADDER[0]!.usdCents / 100))}<a href="/pricing">${escapeHtml(body.factPlansLink)}</a></li></ul>
</div>
${hearSection(body)}
</div></section>
<section class="studio-work wrap" id="studio-work" aria-labelledby="studio-work-title">
<div class="section-heading"><h2 id="studio-work-title">${escapeHtml(body.workTitle)}</h2><a href="/start" data-ev="home_start_click">${escapeHtml(x.startQ)}</a></div>
<div class="tiles picks">
${[0, 3, 1, 2, 4].map((i) => { const tile = body.tiles[i]!; const paid = i !== 0 && i !== 3; return `<a class="tile" href="${studio}#${PICK_IDS[i]}" data-ev="nav_studio" data-paid="${paid}">${art(PICK_IDS[i]!, i)}<h3>${escapeHtml(tile.h3)}</h3><p>${escapeHtml(tile.p)}</p><p class="tile-badge">${escapeHtml(paid ? x.payOnceH + " · $1" : i === 3 ? TRANSCRIPT_COST[lang] : x.freeH)}</p><span class="go">${escapeHtml(x.start)}</span></a>`; }).join("\n")}
</div>
</section>
${offerSection(x, voicePrices())}
<section class="home-faq wrap" aria-labelledby="home-faq-title">
<h2 id="home-faq-title">${escapeHtml(body.faqTitle)}</h2>
${faq.map(([q, a]) => `<details><summary>${escapeHtml(q)}</summary><p>${a}</p></details>`).join("\n")}
<div class="ctas studio-work-cta"><a class="btn primary" href="${studio}#tts" data-ev="nav_studio">${escapeHtml(body.heroCta)}</a></div>
</section>
</main>
<footer><div class="wrap">
<p class="legal">${STUDIO_FOOTER(body)}</p>
${cardReady ? `<ul class="payment-marks" aria-label="Payment methods available at checkout">${PAYMENT_LOGOS.map(([alt, file]) => `<li><img src="/payment-logos/${file}" alt="${alt}" width="64" height="22" loading="lazy" decoding="async"></li>`).join("")}</ul>` : ""}
</div></footer>
<script>(()=>{document.addEventListener("click",e=>{const a=e.target.closest('a[data-ev="nav_studio"]');if(!a)return;try{navigator.sendBeacon("/e?"+new URLSearchParams({ev:"studio_home_click",p:location.pathname,src:a.closest(".tile")?"home_tool_card":a.closest(".hear")?"home_samples":a.closest(".nav")?"home_nav":"home_cta"}))}catch{}})})();</script>
${HEAR_SCRIPT}
</body></html>`;
}
