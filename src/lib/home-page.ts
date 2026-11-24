import { COMPANY_FOOTER } from "./legal";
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
const styles = `
.studio-home .hero{padding-bottom:56px}
.studio-home .hero .ctas{justify-content:center}
.studio-home .hero .after{margin-top:18px}
.studio-home .studio-work{padding:0 0 72px}
.studio-home .studio-work .tile{min-height:0}
.studio-home .studio-work h2{margin-bottom:22px}
.studio-home .studio-note{padding:0 0 72px;text-align:center}
.studio-home .studio-note h2{margin:0 auto 14px;max-width:760px;font-size:clamp(1.7rem,3vw,2.35rem)}
.studio-home .studio-note p{max-width:720px;margin:0 auto 22px;color:var(--muted);font-size:1.05rem;line-height:1.75}
.studio-home footer .legal{margin-top:0}
.studio-home .payment-marks{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:18px;margin:26px auto 0;padding:0;list-style:none;opacity:.62}
.studio-home .payment-marks img{display:block;width:auto;max-width:64px;height:22px;object-fit:contain}
@media(max-width:960px){.studio-home .nav .account-link{display:none}}
@media(max-width:620px){.studio-home .studio-work{padding-bottom:48px}}
`;

export function landingPage(brand: string, origin: string, cardReady: boolean, opts: {
  trial?: boolean; freeKey?: boolean; voiceTry?: boolean; creditsTrial?: boolean; lang?: Lang
} = {}): string {
  const lang = opts.lang ?? "en";
  const labels = HOME_STRINGS[lang];
  const name = escapeHtml(brand);
  const title = "Create with voice in Studio | " + name;
  const description = "Create voiceovers, audiobooks, podcasts and captions in Glyphcall Studio. Start free in your browser.";
  const self = escapeHtml(origin + homePath(lang));
  const open = `<a class="btn primary" href="${studio}" data-ev="nav_studio">${escapeHtml(labels.nav.studio)}</a>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<link rel="canonical" href="${self}"><link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml"><link rel="alternate icon" href="/favicon.ico?v=2"><link rel="apple-touch-icon" href="/favicon.png?v=2">
<meta name="theme-color" content="#fbfaf7">
<meta property="og:type" content="website"><meta property="og:title" content="${title}">
<meta property="og:description" content="${description}"><meta property="og:url" content="${self}">
<meta property="og:image" content="${escapeHtml(origin)}/og-glyphcall.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${escapeHtml(origin)}/og-glyphcall.png">
${webApplicationScript({ name: brand, url: origin + homePath(lang), description, brand, offers: [], category: "MultimediaApplication", free: true })}
<style>${STYLE}${styles}</style>
</head>
<body class="studio-home">
<header class="nav"><div class="wrap">
<a class="home brand" href="${homePath(lang)}">${LOGO}${name}</a>
<nav aria-label="Main"><a href="${studio}#plans">${escapeHtml(labels.nav.pricing)}</a><a href="/developers">${escapeHtml(labels.nav.developers)}</a></nav>
<div class="nav-cta"><a class="account-link" href="/account">Sign in</a>${open}<details class="menu"><summary>${escapeHtml(labels.menu.label)}</summary><div><a href="${studio}#plans">${escapeHtml(labels.nav.pricing)}</a><a href="/account">Sign in</a><a href="/developers">${escapeHtml(labels.nav.developers)}</a></div></details></div>
</div></header>
<main lang="en">
<section class="hero" id="studio-intro"><div class="glow"></div><div class="grid-bg"></div><div class="wrap">
<h1>Make it heard.<br><span class="gt">Create in ${name} Studio.</span></h1>
<p class="sub">Make a voiceover, narrate a book, produce a podcast or caption a recording in one browser workspace.</p>
<div class="ctas"><a class="btn primary" href="${studio}" data-ev="nav_studio">Open Studio free</a></div>
<p class="after">Start without an account. Free processing runs on your device.</p>
</div></section>
<section class="studio-work wrap" id="studio-work" aria-labelledby="studio-work-title">
<h2 id="studio-work-title">What are you making?</h2>
<div class="tiles">
<article class="tile"><h3>Voiceovers</h3><p>Try voices and pace, then export audio for your project.</p></article>
<article class="tile"><h3>Audiobooks</h3><p>Assign voices by chapter and set pronunciations for your book.</p></article>
<article class="tile"><h3>Podcasts and captions</h3><p>Give each speaker a voice or turn an existing recording into subtitles.</p></article>
</div>
</section>
<section class="studio-note wrap" aria-labelledby="studio-note-title">
<h2 id="studio-note-title">A creative workspace for everything you want to say.</h2>
<p>Turn a book into chaptered audio, shape a script into a multi-voice conversation, or add subtitles to a recording. Create, listen and export in one focused Studio, with free processing right in your browser.</p>
<a class="btn primary" href="${studio}" data-ev="nav_studio">Create in Studio</a>
</section>
</main>
<footer><div class="wrap">
<p class="legal"><a href="${studio}#plans">${escapeHtml(labels.nav.pricing)}</a> · <a href="/docs">${escapeHtml(labels.footer.docs)}</a> · ${COMPANY_FOOTER}</p>
${cardReady ? `<ul class="payment-marks" aria-label="Payment methods available at checkout">${PAYMENT_LOGOS.map(([alt, file]) => `<li><img src="/payment-logos/${file}" alt="${alt}" loading="lazy" decoding="async"></li>`).join("")}</ul>` : ""}
</div></footer>
</body></html>`;
}
