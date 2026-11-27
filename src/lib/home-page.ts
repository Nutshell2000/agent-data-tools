import { webApplicationScript } from "./app-jsonld";
import { HOME_STRINGS } from "./i18n/home-strings";
import { homePath, type Lang } from "./i18n/locales";
import { LOGO, STYLE } from "./site-style";
import { BROWSER_TRANSCRIBE_LANGUAGES, CONSOLE_VOICES, CONSOLE_VOICE_LANGS, VOICE_SITE, STUDIO_SITE } from "./voice-console";
import { PLAN_LADDER } from "./credits";
import { PAYMENT_LOGOS } from "./payment-methods";

export { VOICE_SITE, STUDIO_SITE };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

const studio = VOICE_SITE + "/studio";

/** One sample voice per language, the first of each group in the console catalog (the files are on the voice host). */
const SAMPLE_VOICES = CONSOLE_VOICE_LANGS.map((g) => ({ lang: g, voice: CONSOLE_VOICES.find((v) => v.lang === g.lang) })).filter((x) => x.voice);
/** The homepage questions, written once: the visible list and the FAQPage markup are both built from this (26 Nov 2026). */
const HOME_FAQ: readonly [question: string, answerHtml: string][] = [
  ["Can I explore Studio without making an account?", "Yes. Open Studio and explore the available tools. Some hosted voice and Pro features are paid; Studio shows the relevant price before a paid action."],
  ["What can I make in Studio?", "Create voiceovers, prepare audiobook chapters, draft multi-speaker podcast dialogue, transcribe recordings, edit subtitles and clean audio. Workflows and availability vary by feature."],
  ["What does it cost?", `The tools that run on your device are free, with no monthly cap and no account. Work on our servers costs $1 once, or a monthly plan from $${PLAN_LADDER[0]!.usdCents / 100}. See <a href="/pricing">Pricing</a>.`],
  ["Which languages does it support?", `Text to speech has ${CONSOLE_VOICES.length} voices in ${CONSOLE_VOICE_LANGS.length} languages: English (US and UK), Spanish, French, Italian, Brazilian Portuguese, Hindi, Japanese and Mandarin Chinese. Transcription in your browser covers ${BROWSER_TRANSCRIBE_LANGUAGES} languages, and our servers transcribe more than 90 with a paid plan.`],
  ["Is my text or audio uploaded?", "Not in the free tools. They run on your own device, so your text and recordings are not uploaded. Server jobs send the file to us only for that job, and we do not keep it."],
  ["Where do I find setup help?", `Browse the <a href="${VOICE_SITE}/how-to/">voice and audio how-to guides</a> for practical walkthroughs, or <a href="/contact">contact support</a> if you get stuck.`],
];
/** The visible answer without its markup, for the FAQPage structured data. */
const plainText = (html: string) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const faqJsonLd = () => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: HOME_FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: plainText(a) } })) }).replace(/</g, "\\u003c")}</script>`;

/** The searches people actually make, each answered by an existing page that names itself canonical (checked 26 Nov 2026). */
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
const hearSection = () => `<section class="hear wrap" id="hear" aria-labelledby="hear-title">
<h2 id="hear-title">Hear the voices</h2>
<p>${CONSOLE_VOICES.length} voices in ${CONSOLE_VOICE_LANGS.length} languages, made in the browser. Press one to listen.</p>
<ul class="voices">${SAMPLE_VOICES.map(({ lang, voice }) => `<li><button type="button" aria-pressed="false" data-voice="${escapeHtml(voice!.id)}" data-ev="sample_play" aria-label="Play ${escapeHtml(voice!.name)}, ${escapeHtml(lang.label)}" title="${escapeHtml(voice!.hello)}"><span class="ic" aria-hidden="true"></span>${escapeHtml(voice!.name)} <small>${escapeHtml(lang.label)}</small></button></li>`).join("")}</ul>
</section>`;
// One player for the whole row: a press stops whatever is playing; the file name comes from the voice host's sample
// index on the first press, so nothing is downloaded until someone asks to listen.
const HEAR_SCRIPT = `<script>(()=>{const row=document.querySelector(".hear .voices");if(!row)return;let idx,au,cur;const S="${VOICE_SITE}/samples/";const off=()=>{if(cur)cur.setAttribute("aria-pressed","false");cur=null};row.addEventListener("click",async e=>{const b=e.target.closest("button[data-voice]");if(!b)return;if(au){au.pause();au.onended=null}if(cur===b){off();return}off();cur=b;b.setAttribute("aria-pressed","true");try{idx=idx||await (await fetch(S+"index.json")).json();const f=(idx.previews||{})[b.dataset.voice];if(!f||cur!==b){off();return}au=new Audio(S+f);au.onended=off;au.onerror=off;await au.play()}catch{off()}})})();</script>`;

// The homepage sells Glyphcall Studio only. Its footer points at the voice product's own
// pages (terms, privacy, refunds on the voice site) and never at the developer tool catalog.
const STUDIO_FOOTER = (pricing: string, guides: string) => [
  `<a href="/pricing">${escapeHtml(pricing)}</a>`,
  `<a href="/alternatives/elevenlabs">Alternatives</a>`,
  `<a href="${VOICE_SITE}/how-to/">${escapeHtml(guides)}</a>`,
  `<a href="/contact">Contact</a>`,
  `<a href="${VOICE_SITE}/terms">Terms</a>`,
  `<a href="${VOICE_SITE}/privacy">Privacy</a>`,
  `<a href="${VOICE_SITE}/refunds">Refunds</a>`,
  `Glyphcall is made by SpellzCode`,
].join(" · ");
const PRODUCT_LINKS = (studio: string) => [["Text to speech", "tts"], ["Audiobooks", "audiobook"], ["Podcast dialogue", "podcast"], ["Transcripts and subtitles", "stt"], ["Clean audio", "clean"]].map(([n, h]) => `<a href="${studio}#${h}" data-ev="nav_studio">${n}</a>`).join("");
const USE_LINKS = USES.map(([href, title]) => `<a href="${href}" data-ev="home_use_click">${escapeHtml(title)}</a>`).join("");
/** What the product looks like: a drawn picture of Studio's text-to-speech view, labelled as an illustration. */
const productShot = () => `<figure class="shot" aria-label="Illustration of the Studio text to speech view">
<div class="shot-bar"><i></i><i></i><i></i><span>Studio · Text to speech</span></div>
<div class="shot-body"><p class="shot-text">Welcome back. Your audiobook, voiced and ready to export.</p>
<div class="shot-row"><span class="chip">${CONSOLE_VOICES.length} voices</span><span class="chip">${CONSOLE_VOICE_LANGS.length} languages</span><span class="chip">Runs on your device</span></div>
<div class="wave" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<b style="height:${14 + Math.round(Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.23)) * 34)}px"></b>`).join("")}</div>
<a class="btn primary shot-play" href="#hear">Hear the voices</a></div>
<figcaption>Illustration of Studio. The real one opens free, no account.</figcaption></figure>`;
/** The offer in three cards, from the same plan list as /pricing. */
const offerSection = () => `<section class="offer wrap" id="offer" aria-labelledby="offer-title"><h2 id="offer-title">Free to start. Pay only for our servers.</h2>
<div class="cards3"><div class="card3"><h3>Free</h3><p class="price">$0</p><p>Text to speech, transcription and audio clean-up that run on your device. No monthly cap, no account, nothing uploaded.</p></div>
<div class="card3 hot"><h3>${PLAN_LADDER[0]!.name}</h3><p class="price">$${PLAN_LADDER[0]!.usdCents / 100}<small> a month</small></p><p>Server-side voices and transcription for occasional jobs. Bigger plans up to ${PLAN_LADDER[PLAN_LADDER.length - 1]!.name}.</p></div>
<div class="card3"><h3>Pay once</h3><p class="price">$1</p><p>A one-time pack for a single job. No subscription.</p></div></div>
<p class="offer-link"><a href="/pricing">Compare every plan</a></p></section>`;
const styles = `
.studio-home .dd{position:relative}.studio-home .dd summary{list-style:none;cursor:pointer;color:var(--muted);padding:8px 12px;border-radius:999px;font-size:.95rem}.studio-home .dd summary::-webkit-details-marker{display:none}.studio-home .dd summary:hover,.studio-home .dd[open] summary{color:var(--fg);background:var(--card2)}.studio-home .dd>div{position:absolute;top:100%;left:0;z-index:50;min-width:230px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:8px;box-shadow:0 12px 30px rgba(0,0,0,.12);display:flex;flex-direction:column}.studio-home .dd>div a{padding:9px 12px;border-radius:8px;color:var(--fg);white-space:nowrap}.studio-home .dd>div a:hover{background:var(--card2)}
.studio-home .shot{max-width:620px;margin:34px auto 0;background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.10);text-align:left;overflow:hidden}.studio-home .shot-bar{display:flex;align-items:center;gap:6px;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--card2);font-size:.85rem;color:var(--muted)}.studio-home .shot-bar i{width:10px;height:10px;border-radius:50%;background:var(--line)}.studio-home .shot-bar span{margin-left:8px}.studio-home .shot-body{padding:20px}.studio-home .shot-text{font-size:1.1rem;margin:0 0 14px}.studio-home .shot-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}.studio-home .chip{border:1px solid var(--line);border-radius:999px;padding:4px 12px;font-size:.85rem;color:var(--muted)}.studio-home .wave{display:flex;align-items:center;gap:3px;height:56px;margin-bottom:16px}.studio-home .wave b{flex:1;background:var(--fg);opacity:.75;border-radius:2px;min-width:2px}.studio-home .shot figcaption{padding:8px 14px;border-top:1px solid var(--line);font-size:.8rem;color:var(--muted)}
.studio-home .offer{padding:24px 0 8px;text-align:center}.studio-home .cards3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:20px;text-align:left}.studio-home .card3{border:1px solid var(--line);border-radius:16px;padding:20px;background:var(--card)}.studio-home .card3.hot{border-color:var(--fg);box-shadow:0 8px 24px rgba(0,0,0,.08)}.studio-home .card3 h3{margin:0 0 4px}.studio-home .price{font-size:2rem;font-weight:700;margin:0 0 8px}.studio-home .price small{font-size:.9rem;font-weight:500;color:var(--muted)}.studio-home .offer-link{margin-top:16px}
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
.studio-home .uses .tile h3{font-size:1.02rem;margin:0 0 6px}
@media(max-width:620px){.studio-home .studio-work.uses .tiles{grid-template-columns:1fr 1fr;gap:10px}.studio-home .uses .tile{padding:14px}.studio-home .uses .tile p{display:none}.studio-home .uses .tile .go{margin-top:8px}}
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
.studio-home .hear{padding-bottom:56px;text-align:center}
.studio-home .hear h2{margin-bottom:8px}
.studio-home .hear>p{margin:0 auto 20px;color:var(--muted)}
.studio-home .voices{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:0;padding:0;list-style:none}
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
  const name = escapeHtml(brand);
  // 26 Nov 2026: the title names what people search for (free text to speech, audiobooks, transcription), at most 60 characters.
  // The page body is English in every locale until lib/i18n translates it (26 Nov 2026), so <main> says lang="en";
  // only the navigation and menu labels follow the locale.
  const title = "Free text to speech, audiobooks and transcripts | " + name;
  const description = `Free text to speech with ${CONSOLE_VOICES.length} voices in ${CONSOLE_VOICE_LANGS.length} languages, audiobooks, podcasts, transcription and subtitles in one studio. Runs in your browser, no account.`;
  const self = escapeHtml(origin + homePath(lang));
  const open = `<a class="btn primary" href="${studio}" data-ev="nav_studio">${escapeHtml(labels.nav.studio)}</a>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${description}">
<link rel="canonical" href="${self}"><link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml"><link rel="alternate icon" href="/favicon.ico?v=2"><link rel="apple-touch-icon" href="/favicon.png?v=2">
<meta name="theme-color" content="#fbfaf7">
<link rel="preconnect" href="${VOICE_SITE}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${escapeHtml(origin)}/og-glyphcall.png">
<meta property="og:site_name" content="${name}">
<meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${description}"><meta property="og:url" content="${self}">
<meta property="og:image" content="${escapeHtml(origin)}/og-glyphcall.png">
${webApplicationScript({ name: brand, url: origin + homePath(lang), description, brand, offers: [], category: "MultimediaApplication", free: true })}
${faqJsonLd()}
<style>${STYLE}${styles}</style>
</head>
<body class="studio-home">
<a class="skip" href="#studio-intro">Skip to content</a>
<header class="nav"><div class="wrap">
<a class="home brand" href="${homePath(lang)}">${LOGO}${name}</a>
<nav aria-label="Main"><details class="dd"><summary>Products</summary><div>${PRODUCT_LINKS(studio)}</div></details><details class="dd"><summary>Use cases</summary><div>${USE_LINKS}</div></details><a href="/pricing">${escapeHtml(labels.nav.pricing)}</a><a href="${VOICE_SITE}/how-to/">${escapeHtml(labels.nav.guides)}</a></nav>
<div class="nav-cta"><a class="account-link" href="/account">Sign in</a>${open}<details class="menu"><summary>${escapeHtml(labels.menu.label)}</summary><div><a href="/pricing">${escapeHtml(labels.nav.pricing)}</a><a href="${VOICE_SITE}/how-to/">${escapeHtml(labels.nav.guides)}</a><a href="/account">Sign in</a></div></details></div>
</div></header>
<main lang="en">
<section class="hero" id="studio-intro"><div class="glow"></div><div class="grid-bg"></div><div class="wrap">
<h1>Voiceovers, audiobooks and transcripts.<br><span class="gt">Free, on your device.</span></h1>
<p class="sub">Create voiceovers, build chaptered audiobooks, give podcast speakers their own voices, transcribe recordings, edit subtitles and clean audio—all in one Studio.</p>
<div class="ctas"><a class="btn primary" href="${studio}" data-ev="nav_studio">Open Studio free</a></div>
<p class="after">Start without an account. Free browser tools run on your device.</p>
${productShot()}
<ul class="facts"><li>${CONSOLE_VOICES.length} voices in ${CONSOLE_VOICE_LANGS.length} languages</li><li>Free on your device</li><li>No account needed</li><li>Paid plans from $1 · <a href="/pricing">See pricing</a></li></ul>
</div></section>
${hearSection()}
${offerSection()}
<section class="studio-work wrap" id="studio-work" aria-labelledby="studio-work-title">
<h2 id="studio-work-title">One Studio for the whole audio job.</h2>
<div class="tiles">
<a class="tile" href="${studio}#tts" data-ev="nav_studio"><h3>Text to speech</h3><p>Browse the voice library, try favorites, shape your narration and export audio.</p><span class="go">Open in Studio <span aria-hidden="true">→</span></span></a>
<a class="tile" href="${studio}#audiobook" data-ev="nav_studio"><h3>Audiobooks</h3><p>Shape narration chapter by chapter, adjust pronunciations and export your audiobook.</p><span class="go">Open in Studio <span aria-hidden="true">→</span></span></a>
<a class="tile" href="${studio}#podcast" data-ev="nav_studio"><h3>Podcast dialogue</h3><p>Write each speaker’s lines, give each a voice and shape the episode.</p><span class="go">Open in Studio <span aria-hidden="true">→</span></span></a>
<a class="tile" href="${studio}#stt" data-ev="nav_studio"><h3>Transcripts and subtitles</h3><p>Transcribe recordings, edit captions and export text or subtitles. Pro adds long-recording summaries and to-do lists.</p><span class="go">Open in Studio <span aria-hidden="true">→</span></span></a>
<a class="tile" href="${studio}#clean" data-ev="nav_studio"><h3>Clean audio</h3><p>Reduce background noise, compare the result and export a cleaner recording.</p><span class="go">Open in Studio <span aria-hidden="true">→</span></span></a>
<a class="tile" href="${studio}#projects" data-ev="nav_studio"><h3>Projects and files</h3><p>Reopen an audiobook or podcast project, and keep saved work on your device.</p><span class="go">Open in Studio <span aria-hidden="true">→</span></span></a>
</div>
<div class="director-promo"><div><h3>Making something from scratch?</h3><p>Studio Director helps turn a creative brief into a production plan and script. Save drafts, refine them and restore earlier versions. Pro feature.</p></div><a class="btn" href="${studio}#director" data-ev="nav_studio">Explore Studio Director</a></div>
<div class="ctas studio-work-cta"><a class="btn primary" href="${studio}" data-ev="nav_studio">Open Studio free</a></div>
<p class="studio-guides">Need a walkthrough? <a href="${VOICE_SITE}/how-to/">Browse the voice and audio how-to guides</a>.</p>
</section>
${usesSection()}
<section class="studio-note wrap" aria-labelledby="studio-note-title">
<h2 id="studio-note-title">A creative workspace for everything you want to say.</h2>
<p>Turn a book into chaptered audio, shape a script into a multi-voice conversation, or add subtitles to a recording. Create, listen and export in one focused Studio, with free processing right in your browser.</p>
<a class="btn primary" href="${studio}" data-ev="nav_studio">Create in Studio</a>
</section>
<section class="home-faq wrap" aria-labelledby="home-faq-title">
<h2 id="home-faq-title">Getting started</h2>
${HOME_FAQ.map(([q, a]) => `<details><summary>${escapeHtml(q)}</summary><p>${a}</p></details>`).join("\n")}
<div class="ctas studio-work-cta"><a class="btn primary" href="${studio}" data-ev="nav_studio">Open Studio free</a></div>
</section>
</main>
<footer><div class="wrap">
<p class="legal">${STUDIO_FOOTER(labels.nav.pricing, labels.nav.guides)}</p>
${cardReady ? `<ul class="payment-marks" aria-label="Payment methods available at checkout">${PAYMENT_LOGOS.map(([alt, file]) => `<li><img src="/payment-logos/${file}" alt="${alt}" width="64" height="22" loading="lazy" decoding="async"></li>`).join("")}</ul>` : ""}
</div></footer>
<script>(()=>{document.addEventListener("click",e=>{const a=e.target.closest('a[data-ev="nav_studio"]');if(!a)return;try{navigator.sendBeacon("/e?"+new URLSearchParams({ev:"studio_home_click",p:location.pathname,src:a.closest(".tile")?"home_tool_card":a.closest(".nav")?"home_nav":"home_cta"}))}catch{}})})();</script>
${HEAR_SCRIPT}
</body></html>`;
}
