import { webApplicationScript } from "./app-jsonld";
import { HOME_STRINGS } from "./i18n/home-strings";
import { homePath, type Lang } from "./i18n/locales";
import { LOGO, STYLE } from "./site-style";
import { VOICE_SITE, STUDIO_SITE } from "./voice-console";
import { PAYMENT_LOGOS } from "./payment-methods";

export { VOICE_SITE, STUDIO_SITE };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

const studio = VOICE_SITE + "/studio";

// The homepage sells Glyphcall Studio only. Its footer points at the voice product's own
// pages (terms, privacy, refunds on the voice site) and never at the developer tool catalog.
const STUDIO_FOOTER = (pricing: string, guides: string) => [
  `<a href="${studio}#plans">${escapeHtml(pricing)}</a>`,
  `<a href="${VOICE_SITE}/how-to/">${escapeHtml(guides)}</a>`,
  `<a href="/contact">Contact</a>`,
  `<a href="${VOICE_SITE}/terms">Terms</a>`,
  `<a href="${VOICE_SITE}/privacy">Privacy</a>`,
  `<a href="${VOICE_SITE}/refunds">Refunds</a>`,
  `Glyphcall is made by SpellzCode`,
].join(" · ");
const styles = `
.studio-home .skip{position:absolute;left:-9999px;top:0;z-index:100;background:var(--card);color:var(--fg);padding:10px 16px;border-radius:8px}
.studio-home .skip:focus{left:12px;top:12px}
.studio-home [id]{scroll-margin-top:84px}
.studio-home .hero{padding-bottom:48px}
.studio-home .hero .sub{max-width:62ch;margin:0 auto 28px;text-align:center}
.studio-home .hero .ctas{justify-content:center}
.studio-home .hero .after{margin-top:18px}
.studio-home .studio-work{padding:0 0 64px}
.studio-home .studio-work .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}
.studio-home .studio-work .tile{min-height:0;color:var(--fg);text-decoration:none}
.studio-home .studio-work .tile:hover{text-decoration:none}
.studio-home .studio-work .tile:focus-visible{outline:3px solid var(--c);outline-offset:3px}
.studio-home .studio-work .tile .go{display:block;margin-top:14px;color:var(--c);font-weight:650;font-size:.95rem}
.studio-home .studio-work h2{margin-bottom:22px}
.studio-home .studio-note{padding:0 0 60px;text-align:center}
.studio-home .studio-note h2{max-width:760px;margin:0 auto 14px;font-size:clamp(1.7rem,3vw,2.35rem)}
.studio-home .studio-note p{max-width:720px;margin:0 auto 22px;color:var(--muted);font-size:1.05rem;line-height:1.75}
.studio-home .studio-work-cta{justify-content:center;margin-top:28px}
.studio-home .director-promo{display:flex;align-items:center;justify-content:space-between;gap:18px;margin:28px auto 0;padding:20px 22px;border:1px solid var(--line);border-radius:16px;background:var(--card)}
.studio-home .director-promo h3{margin:0 0 6px}
.studio-home .director-promo p{margin:0;color:var(--muted)}
.studio-home .director-promo .btn{flex:0 0 auto}
.studio-home .studio-guides{margin:16px 0 0;text-align:center;color:var(--muted)}
.studio-home .home-faq{padding:0 0 64px}
.studio-home .home-faq details{max-width:760px;margin:10px auto;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--card)}
.studio-home .home-faq summary{font-weight:700;cursor:pointer}
.studio-home .home-faq details p{margin:10px 0 0;color:var(--muted)}
.studio-home .payment-methods{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}
.studio-home .payment-methods li{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:5px 11px;font-weight:650}
.studio-home .payment-marks{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:18px;margin:26px auto 0;padding:0;list-style:none;opacity:.72}
.studio-home .payment-marks img{display:block;width:64px;height:22px;object-fit:contain}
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
  const title = name + " Studio: Create voice online | Glyphcall";
  const description = "Create voiceovers and audiobooks, make multi-voice podcasts, transcribe recordings, edit subtitles and clean audio in Glyphcall Studio. Start free.";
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
<style>${STYLE}${styles}</style>
</head>
<body class="studio-home">
<a class="skip" href="#studio-intro">Skip to content</a>
<header class="nav"><div class="wrap">
<a class="home brand" href="${homePath(lang)}">${LOGO}${name}</a>
<nav aria-label="Main"><a href="${studio}#plans">${escapeHtml(labels.nav.pricing)}</a><a href="${VOICE_SITE}/how-to/">${escapeHtml(labels.nav.guides)}</a></nav>
<div class="nav-cta"><a class="account-link" href="/account">Sign in</a>${open}<details class="menu"><summary>${escapeHtml(labels.menu.label)}</summary><div><a href="${studio}#plans">${escapeHtml(labels.nav.pricing)}</a><a href="${VOICE_SITE}/how-to/">${escapeHtml(labels.nav.guides)}</a><a href="/account">Sign in</a></div></details></div>
</div></header>
<main lang="${lang}">
<section class="hero" id="studio-intro"><div class="glow"></div><div class="grid-bg"></div><div class="wrap">
<h1>Turn words into sound.<br><span class="gt">Make it in Studio.</span></h1>
<p class="sub">Create voiceovers, build chaptered audiobooks, give podcast speakers their own voices, transcribe recordings, edit subtitles and clean audio—all in one Studio.</p>
<div class="ctas"><a class="btn primary" href="${studio}" data-ev="nav_studio">Open Studio free</a></div>
<p class="after">Start without an account. Free browser tools run on your device.</p>
</div></section>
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
<aside class="director-promo"><div><h3>Making something from scratch?</h3><p>Studio Director helps turn a creative brief into a production plan and script. Save drafts, refine them and restore earlier versions. Pro feature.</p></div><a class="btn" href="${studio}#director" data-ev="nav_studio">Explore Studio Director</a></aside>
<div class="ctas studio-work-cta"><a class="btn primary" href="${studio}" data-ev="nav_studio">Open Studio free</a></div>
<p class="studio-guides">Need a walkthrough? <a href="${VOICE_SITE}/how-to/">Browse the voice and audio how-to guides</a>.</p>
</section>
<section class="studio-note wrap" aria-labelledby="studio-note-title">
<h2 id="studio-note-title">A creative workspace for everything you want to say.</h2>
<p>Turn a book into chaptered audio, shape a script into a multi-voice conversation, or add subtitles to a recording. Create, listen and export in one focused Studio, with free processing right in your browser.</p>
<a class="btn primary" href="${studio}" data-ev="nav_studio">Create in Studio</a>
</section>
<section class="home-faq wrap" aria-labelledby="home-faq-title">
<h2 id="home-faq-title">Getting started</h2>
<details><summary>Can I explore Studio without making an account?</summary><p>Yes. Open Studio and explore the available tools. Some hosted voice and Pro features are paid; Studio shows the relevant price before a paid action.</p></details>
<details><summary>What can I make in Studio?</summary><p>Create voiceovers, prepare audiobook chapters, draft multi-speaker podcast dialogue, transcribe recordings, edit subtitles and clean audio. Workflows and availability vary by feature.</p></details>
<details><summary>Where do I find setup help?</summary><p>Browse the <a href="${VOICE_SITE}/how-to/">voice and audio how-to guides</a> for practical walkthroughs, or <a href="/contact">contact support</a> if you get stuck.</p></details>
<div class="ctas studio-work-cta"><a class="btn primary" href="${studio}" data-ev="nav_studio">Open Studio free</a></div>
</section>
</main>
<footer><div class="wrap">
<p class="legal">${STUDIO_FOOTER(labels.nav.pricing, labels.nav.guides)}</p>
${cardReady ? `<ul class="payment-marks" aria-label="Payment methods available at checkout">${PAYMENT_LOGOS.map(([alt, file]) => `<li><img src="/payment-logos/${file}" alt="${alt}" width="64" height="22" loading="lazy" decoding="async"></li>`).join("")}</ul>` : ""}
</div></footer>
<script>(()=>{document.addEventListener("click",e=>{const a=e.target.closest('a[data-ev="nav_studio"]');if(!a)return;try{navigator.sendBeacon("/e?"+new URLSearchParams({ev:"studio_home_click",p:location.pathname,src:a.closest(".tile")?"home_tool_card":a.closest(".nav")?"home_nav":"home_cta"}))}catch{}})})();</script>
</body></html>`;
}
