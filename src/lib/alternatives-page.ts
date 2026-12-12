// /alternatives/<name>: honest comparisons for people searching "<name> alternative".
// Rules: no logos or screenshots of the other company, no disparagement, nothing about a competitor that a visitor
// cannot read on its own pricing page the same day it was checked (the `checked` date in each spec), and nothing
// about us that is not in the code. Our numbers come from the catalog and plan constants; their figures are dated
// in the page text and must be re-checked when a spec changes. Added 11 Dec 2026: Speechify, NaturalReader,
// TTSMaker and Otter specs (pricing read that day); the ElevenLabs column still rests on its 26 Nov 2026 read,
// so its date is unchanged. Our own cells are derived from constants so they cannot drift (the language list is
// built from CONSOLE_VOICE_LANGS; hours from hoursFor).
import { PLAN_LADDER, VOICE_HOURS_PACK_CREDITS, VOICE_HOURS_PACK_URL } from "./credits";
import { LOGO, OFFER_CSS, STYLE } from "./site-style";
import { CONSOLE_VOICE_LANGS, CONSOLE_VOICES, STUDIO_SITE, VOICE_SITE } from "./voice-console";
import { hoursFor, type VoicePrices } from "./voice-pro";

export const ALTERNATIVES_ELEVENLABS_PATH = "/alternatives/elevenlabs";
export const ALTERNATIVES_SPEECHIFY_PATH = "/alternatives/speechify";
export const ALTERNATIVES_NATURALREADER_PATH = "/alternatives/naturalreader";
export const ALTERNATIVES_TTSMAKER_PATH = "/alternatives/ttsmaker";
export const ALTERNATIVES_OTTER_PATH = "/alternatives/otter";
/** The date their public pricing page was read for the "what they list" column. */
export const ELEVENLABS_CHECKED = "26 November 2026";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const usd = (cents: number) => `$${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}`;

/** English names for the console language groups, so the page reads in one language while the list itself is
 * derived from CONSOLE_VOICE_LANGS (adding a group updates the sentence, never silently stale). */
const LANG_EN: Record<string, string> = {
  "en-us": "English (US)", "en-gb": "English (UK)", es: "Spanish", fr: "French", it: "Italian",
  "pt-br": "Portuguese (Brazil)", hi: "Hindi", ja: "Japanese", zh: "Mandarin",
};

interface AltCtx { voices: number; languages: number; langList: string; packHours: number; starterUsd: string; starterHours: number }
interface AltSpec {
  path: string;
  competitor: string;
  domain: string;
  checked: string;
  title: string;
  description: string;
  short: (c: AltCtx) => [string, string][];
  rows: (c: AltCtx) => [string, string, string][];
  faq: (c: AltCtx) => [string, string][];
}

const priceStartUs = "$0 for the basics: short text to speech and short transcripts, in your browser.";
const whereUs = "On your own device. Nothing you type or record is uploaded.";
const cloningUs = "Not offered.";
const commercialUs = "Yes. What you make with the free tools is yours to use commercially, with no attribution and no watermark. The free voices and the browser tools have no licence gate.";
const teamsUs = "Not our focus. An API exists for developers.";
const transcriptionUs = (c: AltCtx) => `Free in your browser for short recordings (text up to 5 minutes). Subtitle files (SRT/VTT) and long recordings are part of a plan or the $1 pack: about ${c.packHours} hours.`;
const voicesUs = (c: AltCtx) => `${c.voices} free voices in ${c.languages} languages (${c.langList}).`;
const audiobooksUs = "Chaptered audiobooks, multi-voice podcasts, per-sentence retakes, pronunciation notes. Part of every plan and the $1 pack.";
const summariesUs = "Long-recording summaries and to-do lists are part of a plan or the $1 pack.";
const faqFree = (c: AltCtx): [string, string][] => [
  ["Is Glyphcall really free?", `Yes, for the basics: short text to speech (${c.voices} voices in ${c.languages} languages) and short transcripts run on your device with no account. Audiobooks, podcasts, subtitle files, clean audio and longer jobs are part of a plan or the $1 pack.`],
  ["Do I need an account?", "No, not to use the free tools and not to buy. After a purchase you get a Pro code; a free account is optional."],
  ["Is my audio uploaded?", "Not in the free tools: the voice and transcription models run in your browser. Server jobs send the file to us only for the job, and we do not keep it."],
];
const faqCost = (c: AltCtx): [string, string] => ["How much do the paid parts cost?", `${usd(100)} once buys about ${c.packHours} hours of server transcription, or ${c.starterUsd} a month for about ${c.starterHours} hours. See Pricing.`];

const ELEVENLABS: AltSpec = {
  path: ALTERNATIVES_ELEVENLABS_PATH, competitor: "ElevenLabs", domain: "elevenlabs.io", checked: ELEVENLABS_CHECKED,
  title: "Looking for an ElevenLabs alternative?",
  description: "An honest comparison: ElevenLabs for cloned voices and production teams, Glyphcall for free, private voice work in your browser. No account, no upload.",
  short: (c) => [
    ["ElevenLabs is built for production work.", "It offers voice cloning, a commercial license on paid plans, team workspaces and an API. If you need cloned voices or studio-grade acting, it is the better fit."],
    ["Glyphcall is free and private.", `${c.voices} voices in ${c.languages} languages, transcription, subtitles, audiobooks and podcasts run in your browser, with no account and nothing uploaded.`],
    ["Different trade.", "They meter a cloud service with credits. We give the basics away on your device and charge for everything bigger."],
  ],
  rows: (c) => [
    ["Price to start", priceStartUs, "Free plan: $0, 10,000 credits a month, 3 Studio projects. Paid plans from $6 a month on the regular price, billed yearly."],
    ["Where the work runs", whereUs, "On their servers (a cloud service)."],
    ["Voices", voicesUs(c), "Their own voice library, plus voice cloning: instant cloning from the Starter plan, professional cloning from Creator."],
    ["Voice cloning", cloningUs, "Yes, on paid plans."],
    ["Commercial use", commercialUs, "A commercial license is listed from the Starter plan up; the free plan does not list one."],
    ["Transcription", transcriptionUs(c), "Speech to text is part of their platform, paid from credits."],
    ["Audiobooks and podcasts", audiobooksUs, "Studio projects: 3 on the free plan, 20 on Starter."],
    ["Teams and API", teamsUs, "Workspace seats, collaboration, SSO and SLAs on higher plans; a full API."],
    ["Best for", "Writers, students, podcasters, readers and anyone who wants private, free voice work.", "Commercial productions, teams, developers and anyone who needs cloned voices."],
  ],
  faq: (c) => [
    ...faqFree(c),
    ["Which has better voices?", "ElevenLabs is known for expressive, studio-grade voices and for cloning. Ours are made to be good enough to work with, free and private. That is a different trade, and for broadcast-quality acting or cloned voices they are the better fit."],
    ["Can I clone a voice with Glyphcall?", "No. We do not offer voice cloning."],
    faqCost(c),
  ],
};

const SPEECHIFY: AltSpec = {
  path: ALTERNATIVES_SPEECHIFY_PATH, competitor: "Speechify", domain: "speechify.com", checked: "11 December 2026",
  title: "Looking for a Speechify alternative?",
  description: "An honest comparison: Speechify for listening anywhere, Glyphcall for free, private voice work in your browser. No account, no upload.",
  short: (c) => [
    ["Speechify is built for listening everywhere.", "Its apps and extension read PDFs, docs and web pages aloud with 400+ voices, sync across devices and add summaries, quizzes and podcasts. If you listen on the move, it is the better fit."],
    ["Glyphcall is free and private.", `${c.voices} voices in ${c.languages} languages, transcription, subtitles, audiobooks and podcasts run in your browser, with no account and nothing uploaded.`],
    ["Different trade.", "They meter a cloud subscription. We give the basics away on your device and charge for everything bigger."],
  ],
  rows: (c) => [
    ["Price to start", priceStartUs, "Free: $0, 10 standard voices, up to 1.5x speed and up to 5 uploads. Premium $29 a month, or $139 billed yearly."],
    ["Where the work runs", whereUs, "On their servers and apps: iPhone, Android, Mac, Windows, web and browser extension, synced across devices."],
    ["Voices", voicesUs(c), "400+ natural AI voices in 60+ languages on Premium; 10 standard voices on the free plan."],
    ["Voice cloning and custom voices", cloningUs, "An AI voice generator for creators sits beside the listening app."],
    ["Commercial use", commercialUs, "Premium features sit behind the subscription; generated-audio rights follow their plan terms."],
    ["Transcription", transcriptionUs(c), "Voice typing and dictation in the app; not a transcription tool with subtitle exports."],
    ["Summaries and study helpers", summariesUs, "AI summaries, quizzes, podcasts and a voice companion from anything you read (Premium)."],
    ["Subscriptions", "Monthly plans from $3 (Starter) or $1 once; cancel anytime, and what you do not use carries over.", "Premium is a subscription you can cancel anytime; access runs to the end of the paid period."],
    ["Best for", "Writers, students, podcasters, readers and anyone who wants private, free voice work.", "Commuters and students who listen to documents anywhere, with everything synced."],
  ],
  faq: (c) => [
    ...faqFree(c),
    ["Which has better voices?", "Speechify's Premium library is much larger and tuned for listening. Ours are made to be good enough to work with, free and private, and they run on your device."],
    ["Can Speechify replace it for voiceovers?", "Speechify is built for listening. For making audiobooks, podcasts and voiceovers with exports, that is our Studio's job."],
    faqCost(c),
  ],
};

const NATURALREADER: AltSpec = {
  path: ALTERNATIVES_NATURALREADER_PATH, competitor: "NaturalReader", domain: "naturalreaders.com", checked: "11 December 2026",
  title: "Looking for a NaturalReader alternative?",
  description: "An honest comparison: NaturalReader for listening anywhere at scale, Glyphcall for free, private voice work in your browser. No account, no upload.",
  short: (c) => [
    ["NaturalReader is built for listening at scale.", "Its apps and extension read documents aloud with AI voices in 90+ languages, add podcasts, recaps, chat and quizzes, and sell commercial voiceover plans. If you listen all day or produce voiceovers for a business, it is the better fit."],
    ["Glyphcall is free and private.", `${c.voices} voices in ${c.languages} languages, transcription, subtitles, audiobooks and podcasts run in your browser, with no account and nothing uploaded.`],
    ["Different trade.", "They meter a cloud service with credits. We give the basics away on your device and charge for everything bigger."],
  ],
  rows: (c) => [
    ["Price to start", priceStartUs, "Free plan to start, no credit card. Commercial voiceover plans from $16.50 a month billed yearly (500,000 credits a month)."],
    ["Where the work runs", whereUs, "On their servers, across web, mobile and Chrome extension apps."],
    ["Voices", voicesUs(c), "AI voices in 90+ languages, including models from Gemini, OpenAI, Azure and ElevenLabs."],
    ["Voice cloning", cloningUs, "Yes: create your own multilingual AI voice."],
    ["Commercial use", commercialUs, "Commercial plans include a commercial licence for the audio."],
    ["Transcription", transcriptionUs(c), "Speech to text is a separate NaturalReader tool; the reader itself is about listening."],
    ["Reading helpers", summariesUs, "AI podcast, recap, chat and quizzes from your documents."],
    ["Teams and education", teamsUs, "Team plans and discounted EDU group and site licences."],
    ["Best for", "Writers, students, podcasters, readers and anyone who wants private, free voice work.", "Reading anything anywhere, and commercial voiceover production with a large voice library."],
  ],
  faq: (c) => [
    ...faqFree(c),
    ["Which has better voices?", "NaturalReader offers a far larger, cloud-rendered voice library, including third-party models. Ours are made to be good enough to work with, free and private, and they run on your device."],
    ["Can I clone a voice with Glyphcall?", "No. We do not offer voice cloning."],
    faqCost(c),
  ],
};

const TTSMAKER: AltSpec = {
  path: ALTERNATIVES_TTSMAKER_PATH, competitor: "TTSMaker", domain: "ttsmaker.com", checked: "11 December 2026",
  title: "Looking for a TTSMaker alternative?",
  description: "An honest comparison: TTSMaker for quick conversions in many languages, Glyphcall for free, private voice work in your browser. No account, no upload.",
  short: (c) => [
    ["TTSMaker is built for quick conversions.", "It turns text into speech on its servers in 600+ voices and 100+ languages, with a free weekly character quota and downloads for commercial use. If you need a one-off conversion, it is the better fit."],
    ["Glyphcall is free and private.", `${c.voices} voices in ${c.languages} languages, transcription, subtitles, audiobooks and podcasts run in your browser, with no account and nothing uploaded.`],
    ["Different trade.", "They meter server conversions by characters. We give the basics away on your device and charge for everything bigger."],
  ],
  rows: (c) => [
    ["Price to start", priceStartUs, "Free: 20,000 characters a week, 500 characters per conversion, some voices unlimited. Paid from $13.99 a month (300,000 characters)."],
    ["Where the work runs", whereUs, "On their servers; busy conversions can wait in a queue."],
    ["Voices", voicesUs(c), "600+ AI voices in 100+ languages."],
    ["Voice cloning", cloningUs, "Not the focus: a large ready-made voice library."],
    ["Commercial use", commercialUs, "Free for commercial use, with no attribution required."],
    ["Transcription", transcriptionUs(c), "Text to speech only; no transcription tool."],
    ["Exports", "Export audio files from Studio: audiobooks, podcasts and voiceovers.", "MP3, OGG, AAC, Opus and WAV downloads."],
    ["Audiobooks and podcasts", audiobooksUs, "Audiobook reading is one of its listed uses."],
    ["Best for", "Writers, students, podcasters, readers and anyone who wants private, free voice work.", "Quick one-off conversions in many languages, without an account."],
  ],
  faq: (c) => [
    ...faqFree(c),
    ["Is the free tier really free?", "Yes for both: TTSMaker gives a weekly character quota on its servers; our free browser tools run on your device with no quota to spend and nothing uploaded."],
    ["Which has better voices?", "TTSMaker's library is far larger. Ours are made to be good enough to work with, free and private, and they run on your device."],
    faqCost(c),
  ],
};

const OTTER: AltSpec = {
  path: ALTERNATIVES_OTTER_PATH, competitor: "Otter", domain: "otter.ai", checked: "11 December 2026",
  title: "Looking for an Otter alternative?",
  description: "An honest comparison: Otter for searchable meeting notes, Glyphcall for free, private transcription in your browser. No account, no upload.",
  short: (c) => [
    ["Otter is built for meetings.", "It joins Zoom, Teams and Google Meet, transcribes live with speaker identification, and turns conversations into searchable notes, summaries and CRM sync. If your day is meetings, it is the better fit."],
    ["Glyphcall is free and private.", `${c.voices} voices in ${c.languages} languages, transcription, subtitles, audiobooks and podcasts run in your browser, with no account and nothing uploaded.`],
    ["Different trade.", "They meter cloud transcription minutes per user. We give short transcripts away on your device and charge for everything bigger."],
  ],
  rows: (c) => [
    ["Price to start", priceStartUs, "Free: 300 transcription minutes a month. Pro $16.99 a user a month ($8.33 billed yearly), 1,200 recording minutes."],
    ["Where the work runs", whereUs, "On their servers; Otter joins Zoom, Teams and Google Meet as a notetaker."],
    ["Transcription", transcriptionUs(c), "Live meeting transcription with speaker identification, summaries, search and action items."],
    ["Free allowance", "Free short transcripts in your browser (up to 5 minutes), nothing uploaded.", "300 minutes a month on the free plan, in their cloud, with 3 lifetime file imports."],
    ["Subtitle files and exports", "SRT and VTT subtitle files are part of a plan or the $1 pack.", "Exports and integrations (Salesforce, HubSpot, Zapier, Notion, Gmail, Drive, Jira) on Pro."],
    ["Text to speech", voicesUs(c), "Not their focus: Otter transcribes speech and plays recordings back; it is not a voice studio."],
    ["Voice cloning", cloningUs, "Not offered; Otter is a transcriber, not a voice maker."],
    ["Teams and API", teamsUs, "Team workspaces, admin controls, SSO and an API on higher plans."],
    ["Best for", "Anyone who wants private, free voice work and short transcripts on their own device.", "Meeting-heavy teams that want searchable notes, summaries and CRM sync."],
  ],
  faq: (c) => [
    ...faqFree(c),
    ["Which transcribes better?", "Otter is built for live meetings and recognising who said what across a call. Our free transcription runs on your device for short recordings, with speaker labels and subtitles on a plan; for meetings, Otter is the better fit."],
    ["Is the free allowance bigger with Otter?", "Yes: 300 minutes a month in their cloud beats our free 5 minutes. Ours is free because it never leaves your device; longer work is a plan or the $1 pack."],
    faqCost(c),
  ],
};

export const ALTERNATIVE_SPECS: readonly AltSpec[] = [ELEVENLABS, SPEECHIFY, NATURALREADER, TTSMAKER, OTTER];

function alternativesPage(origin: string, prices: VoicePrices, brand: string, spec: AltSpec): string {
  const voices = CONSOLE_VOICES.length;
  const languages = CONSOLE_VOICE_LANGS.length;
  const ctx: AltCtx = {
    voices, languages,
    langList: CONSOLE_VOICE_LANGS.map((l) => LANG_EN[l.lang] ?? l.label).join(", "),
    packHours: hoursFor(VOICE_HOURS_PACK_CREDITS, prices.long),
    starterUsd: usd(PLAN_LADDER[0]!.usdCents),
    starterHours: hoursFor(PLAN_LADDER[0]!.credits, prices.long),
  };
  const starter = PLAN_LADDER[0]!;
  const url = `${origin}${spec.path}`;
  const title = `${spec.title} | ${brand}`;
  const description = spec.description.replace("Glyphcall", brand);
  const rows = spec.rows(ctx);
  const faq = spec.faq(ctx);
  const ld = { "@context": "https://schema.org", "@type": "WebPage", name: title, description, url, isPartOf: { "@type": "WebSite", name: brand, url: origin } };
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const faqHtml = (a: string) => esc(a).replace("See Pricing.", `See <a href="/pricing">Pricing</a>.`);
  const nav = `<a href="${VOICE_SITE}/studio#tts">Text to speech</a><a href="${VOICE_SITE}/transcribe">Transcribe</a><a href="${STUDIO_SITE}/audiobook">Audiobooks</a><a href="/pricing">Pricing</a>`;
  const altLinks = ALTERNATIVE_SPECS.map((s) => s.path === spec.path
    ? `<a href="${esc(s.path)}" aria-current="page">${esc(s.competitor)} alternative</a>`
    : `<a href="${esc(s.path)}">${esc(s.competitor)} alternative</a>`).join(" · ");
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
<h1>${esc(spec.title)}</h1>
<p class="lede">What each one does best, in plain words, so you can pick the one that fits your job.</p>
<div class="ctas" style="justify-content:center"><a class="btn primary" href="${VOICE_SITE}/studio" data-ev="free_start">Try ${esc(brand)} free</a><a class="btn" href="#compare">See the comparison</a></div>
</div></section>

<section class="sec" id="short"><div class="wrap">
<div class="center"><h2>The honest short version</h2></div>
<ul class="alt-short">
${spec.short(ctx).map(([lead, text]) => `<li><b>${esc(lead)}</b> ${esc(text)}</li>`).join("")}
</ul>
</div></section>

<section class="sec" id="compare"><div class="wrap">
<div class="center"><h2>What each is best at</h2></div>
<div class="scroll" tabindex="0" role="region" aria-label="Comparison table"><table class="cmp"><tr><th scope="col"><span class="sr">Feature</span></th><th>${esc(brand)}</th><th>${esc(spec.competitor)}</th></tr>${rows.map(([w, a, b]) => `<tr><td>${esc(w)}</td><td class="yes">${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table></div>
<p class="alt-note">The ${esc(spec.competitor)} column reflects what their public pricing page listed on ${esc(spec.checked)}. Plans and prices change; check ${esc(spec.domain)} for the current ones. ${esc(spec.competitor)} is a trademark of its owner; ${esc(brand)} is not affiliated with it.</p>
</div></section>

<section class="sec" id="private"><div class="wrap">
<div class="center"><h2>What we mean by private</h2></div>
<p class="alt-note" style="font-size:1.02rem;color:inherit">In the free tools, the text you type and the audio you transcribe are processed by models running in your browser. There is no upload step. That also means they work offline after the first load. If you use our servers for a long recording, the file is sent for that job only and is not kept.</p>
</div></section>

<section class="sec" id="cost"><div class="wrap">
<div class="center"><h2>What it costs with us</h2></div>
<p class="alt-note" style="font-size:1.02rem;color:inherit">The basics are free in your browser. The rest: ${usd(100)} once for about ${ctx.packHours} hours of transcription, or plans from ${usd(starter.usdCents)} a month. <a href="/pricing">See pricing</a>.</p>
<div class="ctas" style="justify-content:center;margin-top:18px"><a class="btn primary" href="${VOICE_SITE}/studio" data-ev="free_start">Open Studio free</a><a class="btn" href="${esc(VOICE_HOURS_PACK_URL)}" data-ev="pack_click">Get the $1 pack</a></div>
</div></section>

<section class="sec" id="faq"><div class="wrap">
<div class="center"><h2>Questions</h2></div>
<div class="faq" style="margin-top:28px">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><div>${faqHtml(a)}</div></details>`).join("")}</div>
</div></section>
</main>
<footer><div class="wrap"><p class="legal"><a href="/">Home</a> · <a href="/pricing">Pricing</a> · ${altLinks} · <a href="${VOICE_SITE}/how-to/">How-to guides</a> · <a href="/contact">Contact</a> · <a href="${VOICE_SITE}/terms">Terms</a> · <a href="${VOICE_SITE}/privacy">Privacy</a> · <a href="${VOICE_SITE}/refunds">Refunds</a></p></div></footer></body></html>`;
}

export function alternativesElevenLabsPage(origin: string, prices: VoicePrices, brand = "Glyphcall"): string {
  return alternativesPage(origin, prices, brand, ELEVENLABS);
}

/** Every comparison page, in footer order: path plus its renderer (index.ts registers each on the Glyphcall host). */
export const ALTERNATIVE_PAGES: readonly { path: string; page: (origin: string, prices: VoicePrices, brand?: string) => string }[] = [
  { path: ALTERNATIVES_ELEVENLABS_PATH, page: (o, p, b) => alternativesPage(o, p, b ?? "Glyphcall", ELEVENLABS) },
  { path: ALTERNATIVES_SPEECHIFY_PATH, page: (o, p, b) => alternativesPage(o, p, b ?? "Glyphcall", SPEECHIFY) },
  { path: ALTERNATIVES_NATURALREADER_PATH, page: (o, p, b) => alternativesPage(o, p, b ?? "Glyphcall", NATURALREADER) },
  { path: ALTERNATIVES_TTSMAKER_PATH, page: (o, p, b) => alternativesPage(o, p, b ?? "Glyphcall", TTSMAKER) },
  { path: ALTERNATIVES_OTTER_PATH, page: (o, p, b) => alternativesPage(o, p, b ?? "Glyphcall", OTTER) },
];
