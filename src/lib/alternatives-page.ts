// /alternatives/elevenlabs: an honest comparison for people searching "elevenlabs alternative" (26 Nov 2026).
// Rules: no logos or screenshots of the other company, no disparagement, nothing about it that a visitor cannot read on its
// own pricing page the same day (checked 26 Nov 2026), and nothing about us that is not in the code. Our numbers come from
// the catalog and plan constants; their figures are dated in the page text and must be re-checked when this page changes.
import { PLAN_LADDER, VOICE_HOURS_PACK_CREDITS, VOICE_HOURS_PACK_URL } from "./credits";
import { LOGO, OFFER_CSS, STYLE } from "./site-style";
import { CONSOLE_VOICE_LANGS, CONSOLE_VOICES, STUDIO_SITE, VOICE_SITE } from "./voice-console";
import { hoursFor, type VoicePrices } from "./voice-pro";

export const ALTERNATIVES_ELEVENLABS_PATH = "/alternatives/elevenlabs";
/** The date their public pricing page was read for the "what they list" column. */
export const ELEVENLABS_CHECKED = "26 November 2026";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const usd = (cents: number) => `$${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}`;

export function alternativesElevenLabsPage(origin: string, prices: VoicePrices, brand = "Glyphcall"): string {
  const voices = CONSOLE_VOICES.length;
  const languages = CONSOLE_VOICE_LANGS.length;
  const packHours = hoursFor(VOICE_HOURS_PACK_CREDITS, prices.long);
  const starter = PLAN_LADDER[0]!;
  const url = `${origin}${ALTERNATIVES_ELEVENLABS_PATH}`;
  const title = `Looking for an ElevenLabs alternative? | ${brand}`;
  const description = `An honest comparison: ElevenLabs for cloned voices and production teams, ${brand} for free, private voice work in your browser. No account, no upload.`;

  // [what, us, them]. The right-hand column is read from their pricing page (see ELEVENLABS_CHECKED).
  const rows: [string, string, string][] = [
    ["Price to start", "$0 for the basics: short text to speech and short transcripts, in your browser.", "Free plan: $0, 10,000 credits a month, 3 Studio projects. Paid plans from $6 a month on the regular price, billed yearly."],
    ["Where the work runs", "On your own device. Nothing you type or record is uploaded.", "On their servers (a cloud service)."],
    ["Voices", `${voices} free voices in ${languages} languages (English US and UK, Spanish, French, Italian, Portuguese, Hindi, Japanese, Mandarin).`, "Their own voice library, plus voice cloning: instant cloning from the Starter plan, professional cloning from Creator."],
    ["Voice cloning", "Not offered.", "Yes, on paid plans."],
    ["Commercial use", "Yes. What you make with the free tools is yours to use commercially, with no attribution and no watermark. The free voices and the browser tools have no licence gate.", "A commercial license is listed from the Starter plan up; the free plan does not list one."],
    ["Transcription", "Free in your browser, with subtitles in SRT and VTT. Long recordings on our servers: $1 once, about " + packHours + " hours.", "Speech to text is part of their platform, paid from credits."],
    ["Audiobooks and podcasts", "Chaptered audiobooks, multi-voice podcasts, per-sentence retakes, pronunciation notes. Part of every plan and the $1 pack.", "Studio projects: 3 on the free plan, 20 on Starter."],
    ["Teams and API", "Not our focus. An API exists for developers.", "Workspace seats, collaboration, SSO and SLAs on higher plans; a full API."],
    ["Best for", "Writers, students, podcasters, readers and anyone who wants private, free voice work.", "Commercial productions, teams, developers and anyone who needs cloned voices."],
  ];
  const faq: [string, string][] = [
    ["Is Glyphcall really free?", `Yes, for the basics: short text to speech (${voices} voices in ${languages} languages) and short transcripts run on your device with no account. Audiobooks, podcasts, subtitle files, clean audio and longer jobs are part of a plan or the $1 pack.`],
    ["Do I need an account?", "No, not to use the free tools and not to buy. After a purchase you get a Pro code; a free account is optional."],
    ["Is my audio uploaded?", "Not in the free tools: the voice and transcription models run in your browser. Server jobs send the file to us only for the job, and we do not keep it."],
    ["Which has better voices?", "ElevenLabs is known for expressive, studio-grade voices and for cloning. Ours are made to be good enough to work with, free and private. That is a different trade, and for broadcast-quality acting or cloned voices they are the better fit."],
    ["Can I clone a voice with Glyphcall?", "No. We do not offer voice cloning."],
    ["How much do the paid parts cost?", `${usd(100)} once buys about ${packHours} hours of server transcription, or ${usd(starter.usdCents)} a month for about ${hoursFor(starter.credits, prices.long)} hours. See Pricing.`],
  ];
  const ld = { "@context": "https://schema.org", "@type": "WebPage", name: title, description, url, isPartOf: { "@type": "WebSite", name: brand, url: origin } };
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const faqHtml = (a: string) => esc(a).replace("See Pricing.", `See <a href="/pricing">Pricing</a>.`);
  const nav = `<a href="${VOICE_SITE}/studio#tts">Text to speech</a><a href="${VOICE_SITE}/transcribe">Transcribe</a><a href="${STUDIO_SITE}/audiobook">Audiobooks</a><a href="/pricing">Pricing</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="theme-color" content="#ffffff"><link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(brand)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(origin)}/og-glyphcall.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="alternate icon" href="/favicon.ico">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script><script type="application/ld+json">${JSON.stringify(faqLd).replace(/</g, "\\u003c")}</script>
<style>${STYLE}${OFFER_CSS}.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}.alt-short{max-width:760px;margin:0 auto;padding:0;list-style:none}.alt-short li{margin:0 0 14px;padding:16px 18px;border:1px solid var(--line);border-radius:14px;background:var(--card)}.alt-note{max-width:760px;margin:18px auto 0;color:var(--muted);font-size:.92rem}@media (max-width:720px){header.nav .wrap{flex-wrap:wrap;row-gap:8px;height:auto;padding-block:6px}header.nav .nav-cta{margin-left:auto}header.nav nav{display:none}header.nav .btn.sm{min-height:44px;display:inline-flex;align-items:center}}</style></head><body>
<header class="nav"><div class="wrap"><div class="home"><a href="/" aria-hidden="true" tabindex="-1">${LOGO}</a><a class="brand" href="/">${esc(brand)}</a></div>
<nav aria-label="Main">${nav}</nav>
<div class="nav-cta"><a class="account-link" href="/account">Sign in</a><a class="btn sm primary" href="${VOICE_SITE}/studio" data-ev="free_start">Open Studio free</a><details class="menu"><summary aria-label="Menu">Menu</summary><div>${nav}<a href="/account">Sign in / Register</a></div></details></div></div></header>
<main>
<section class="hero"><div class="glow"></div><div class="grid-bg"></div><div class="wrap">
<span class="kicker">Comparison</span>
<h1>Looking for an ElevenLabs alternative?</h1>
<p class="lede">What each one does best, in plain words, so you can pick the one that fits your job.</p>
<div class="ctas" style="justify-content:center"><a class="btn primary" href="${VOICE_SITE}/studio" data-ev="free_start">Try ${esc(brand)} free</a><a class="btn" href="#compare">See the comparison</a></div>
</div></section>

<section class="sec" id="short"><div class="wrap">
<div class="center"><h2>The honest short version</h2></div>
<ul class="alt-short">
<li><b>ElevenLabs is built for production work.</b> It offers voice cloning, a commercial license on paid plans, team workspaces and an API. If you need cloned voices or studio-grade acting, it is the better fit.</li>
<li><b>${esc(brand)} is free and private.</b> ${voices} voices in ${languages} languages, transcription, subtitles, audiobooks and podcasts run in your browser, with no account and nothing uploaded.</li>
<li><b>Different trade.</b> They meter a cloud service with credits. We give the basics away on your own device and charge for everything bigger.</li>
</ul>
</div></section>

<section class="sec" id="compare"><div class="wrap">
<div class="center"><h2>What each is best at</h2></div>
<div class="scroll" tabindex="0" role="region" aria-label="Comparison table"><table class="cmp"><tr><th scope="col"><span class="sr">Feature</span></th><th>${esc(brand)}</th><th>ElevenLabs</th></tr>${rows.map(([w, a, b]) => `<tr><td>${esc(w)}</td><td class="yes">${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table></div>
<p class="alt-note">The ElevenLabs column reflects what their public pricing page listed on ${ELEVENLABS_CHECKED}. Plans and prices change; check elevenlabs.io for the current ones. ElevenLabs is a trademark of its owner; ${esc(brand)} is not affiliated with it.</p>
</div></section>

<section class="sec" id="private"><div class="wrap">
<div class="center"><h2>What we mean by private</h2></div>
<p class="alt-note" style="font-size:1.02rem;color:inherit">In the free tools, the text you type and the audio you transcribe are processed by models running in your browser. There is no upload step. That also means they work offline after the first load. If you use our servers for a long recording, the file is sent for that job only and is not kept.</p>
</div></section>

<section class="sec" id="cost"><div class="wrap">
<div class="center"><h2>What it costs with us</h2></div>
<p class="alt-note" style="font-size:1.02rem;color:inherit">The basics are free in your browser. The rest: ${usd(100)} once for about ${packHours} hours of transcription, or plans from ${usd(starter.usdCents)} a month. <a href="/pricing">See pricing</a>.</p>
<div class="ctas" style="justify-content:center;margin-top:18px"><a class="btn primary" href="${VOICE_SITE}/studio" data-ev="free_start">Open Studio free</a><a class="btn" href="${esc(VOICE_HOURS_PACK_URL)}" data-ev="pack_click">Get the $1 pack</a></div>
</div></section>

<section class="sec" id="faq"><div class="wrap">
<div class="center"><h2>Questions</h2></div>
<div class="faq" style="margin-top:28px">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><div>${faqHtml(a)}</div></details>`).join("")}</div>
</div></section>
</main>
<footer><div class="wrap"><p class="legal"><a href="/">Home</a> · <a href="/pricing">Pricing</a> · <a href="${ALTERNATIVES_ELEVENLABS_PATH}" aria-current="page">ElevenLabs alternative</a> · <a href="${VOICE_SITE}/how-to/">How-to guides</a> · <a href="/contact">Contact</a> · <a href="${VOICE_SITE}/terms">Terms</a> · <a href="${VOICE_SITE}/privacy">Privacy</a> · <a href="${VOICE_SITE}/refunds">Refunds</a></p></div></footer></body></html>`;
}
