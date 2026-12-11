import { JOURNEY_LAYOUT } from "./home-layout";
// The start page (www /start): the middle step of the flow front page -> choices and a short tutorial -> Studio
// (owner, 27 Nov 2026: "we want everybody to click into our studio ... like elevenlabs flow"). Plain words, one
// picture and three steps per choice, and one button into the matching part of Studio.
// 29 Nov 2026 (the owner's frontpage spec applied here too): every choice says what it costs before it is opened,
// and the page closes with the offer, so a visitor sent here by the front door's "Not sure where to start?" can
// buy without hunting for /pricing. The money comes from the same constants as /pricing.
import { art, type ArtKind } from "./home-art";
import { LOGO, STYLE } from "./site-style";
import { VOICE_SITE } from "./voice-console";
import { PLAN_LADDER, VOICE_HOURS_PACK_URL, pageReferenceForPage } from "./credits";

export const START_PATH = "/start";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const studio = `${VOICE_SITE}/studio`;

const studioAccess = "Included with the $1 pack or a monthly plan";

interface Choice { id: ArtKind; title: string; line: string; steps: [string, string, string]; cta: string; to: string; cost: string }
export const START_CHOICES: readonly Choice[] = [
  { id: "tts", title: "A voiceover", line: "Turn any text into a natural voice for a video, a lesson or a message.", steps: ["Paste or type your text.", "Pick a voice and listen.", "Download the audio."], cta: "Make a voiceover", to: `${studio}#tts`, cost: "Free up to 1,000 characters at a time on your device" },
  { id: "audiobook", title: "An audiobook", line: "Turn a book or a long document into chapters you can listen to.", steps: ["Add your book or document.", "Choose a narrator and check the chapters.", "Download your audiobook."], cta: "Make an audiobook", to: `${studio}#audiobook`, cost: studioAccess },
  { id: "podcast", title: "A podcast with several voices", line: "Write who says what. Every speaker gets their own voice.", steps: ["Write the conversation.", "Give each speaker a voice.", "Listen, adjust and download."], cta: "Make a podcast", to: `${studio}#podcast`, cost: studioAccess },
  { id: "stt", title: "A transcript or subtitles", line: "Turn a recording into text, or add captions to a video.", steps: ["Add your recording.", "Check and edit the text.", "Download text or subtitles."], cta: "Transcribe a recording", to: `${studio}#stt`, cost: "Text transcripts up to 5 minutes are free. Longer recordings and subtitle files need the $1 pack or a plan." },
  { id: "clean", title: "Cleaner audio", line: "Take the background noise out of a recording.", steps: ["Add your recording.", "Compare before and after.", "Download the cleaner file."], cta: "Clean up audio", to: `${studio}#clean`, cost: studioAccess },
];

const CSS = `
.start-page .hero-s{padding:56px 0 8px;text-align:center}.start-page .hero-s h1{font-size:clamp(2rem,5vw,3.2rem);margin:0 0 10px}.start-page .hero-s p{color:var(--muted);max-width:52ch;margin:0 auto}
.start-page .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:22px;margin:34px 0 20px}
.start-page .choice{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:10px;scroll-margin-top:84px}
.start-page .choice h2{font-size:1.25rem;margin:6px 0 0}.start-page .choice p{margin:0;color:var(--muted)}
.start-page .art{width:100%;height:auto;border-radius:14px;display:block}
.start-page ol{margin:4px 0 8px;padding-left:20px;color:var(--fg)}.start-page ol li{margin:3px 0}
.start-page .choice .btn{margin-top:auto;align-self:flex-start}
.start-page .tip{text-align:center;color:var(--muted);margin:10px 0 40px}
.start-page .tip.bigger{margin:0 0 44px;font-size:1.02rem}
/* The two doors in that line are the page's only buy actions, so they are touch-sized on a phone (29 Nov 2026:
   measured 57x22 px in a real phone viewport - too small to hit with a thumb). */
.start-page .tip.bigger a{display:inline-flex;align-items:center;min-height:44px;padding:0 8px;margin:0 -8px}`;

/** Where a visitor with a bigger job goes (29 Nov 2026). Until now this page was entirely free-only: a visitor who
 * wanted a whole chapter or an hour-long meeting had to leave the page to learn that was even possible. One line,
 * from the same plan constants as /pricing (never a typed figure), plain words only. */
export function biggerJobLine(origin: string): string {
  const entry = PLAN_LADDER[0]!;
  const pack = new URL(VOICE_HOURS_PACK_URL);
  pack.searchParams.set("utm_source", "glyphcall");
  pack.searchParams.set("utm_medium", "website");
  pack.searchParams.set("utm_campaign", "start");
  pack.searchParams.set("utm_content", "start-pack");
  const packRef = pageReferenceForPage("/start/pack");
  if (packRef) pack.searchParams.set("client_reference_id", packRef);
  return `<p class="tip bigger">Something bigger than a short clip? The free tools cover short jobs on your own device. Unlock audiobook tools or transcribe longer recordings with <a href="${esc(pack.href)}" data-ev="pack_click">$1 once</a>, or from <a href="/pricing" data-ev="credits_click">$${entry.usdCents / 100} a month</a>.</p>`;
}

export function startPage(origin: string, brand = "Glyphcall"): string {
  const title = `What do you want to make? | ${brand}`;
  const description = "Pick what you want to make: a voiceover, an audiobook, a podcast, a transcript or cleaner audio. Compare free and paid tools, then open Studio.";
  const cards = [START_CHOICES[0]!, START_CHOICES[3]!, START_CHOICES[1]!, START_CHOICES[2]!, START_CHOICES[4]!].map((c, i) => `<article class="choice" id="${c.id}">${art(c.id, i + 10)}<h2>${esc(c.title)}</h2><p>${esc(c.line)}</p><p class="cost">${esc(c.cost)}</p><ol>${c.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><a class="btn primary" href="${esc(c.to)}" data-ev="start_choice_${c.id}">${esc(c.cta)}</a></article>`).join("\n");
  const starter = PLAN_LADDER[0]!;
  const packLink = new URL(VOICE_HOURS_PACK_URL);
  packLink.searchParams.set("utm_source", "glyphcall");
  packLink.searchParams.set("utm_medium", "website");
  packLink.searchParams.set("utm_campaign", "start");
  packLink.searchParams.set("utm_content", "start-pack");
  const packRef = pageReferenceForPage("/start/pack");
  if (packRef) packLink.searchParams.set("client_reference_id", packRef);
  const planLink = new URL(starter.url);
  planLink.searchParams.set("utm_source", "glyphcall");
  planLink.searchParams.set("utm_medium", "website");
  planLink.searchParams.set("utm_campaign", "start");
  planLink.searchParams.set("utm_content", "start-starter");
  const planRef = pageReferenceForPage("/start/starter");
  if (planRef) planLink.searchParams.set("client_reference_id", planRef);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(origin)}${START_PATH}"><link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(brand)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin)}${START_PATH}"><meta property="og:image" content="${esc(origin)}/og-glyphcall.png">
<style>${STYLE}${CSS}${JOURNEY_LAYOUT}</style></head>
<body class="start-page">
<header class="nav"><div class="wrap"><a class="home brand" href="/">${LOGO}${esc(brand)}</a>
<nav aria-label="Main"><a href="/pricing">Pricing</a><a href="${VOICE_SITE}/how-to/">Guides</a></nav>
<div class="nav-cta"><a class="btn primary" href="${studio}" data-ev="nav_studio">Studio</a></div></div></header>
<main>
<section class="hero-s wrap"><h1>What do you want to make?</h1><p>Choose a project to see what you need, what it costs and how to get started.</p></section>
<section class="wrap"><div class="grid">
${cards}
</div><p class="tip">Not sure yet? <a href="${studio}" data-ev="start_open_studio">Open Studio</a> and look around.</p>
${biggerJobLine(origin)}</section>
</main>
<footer><div class="wrap"><p class="legal"><a href="/">Home</a> · <a href="/pricing">Pricing</a> · <a href="${VOICE_SITE}/how-to/">Guides</a> · <a href="/contact">Contact</a> · <a href="${VOICE_SITE}/terms">Terms</a> · <a href="${VOICE_SITE}/privacy">Privacy</a></p></div></footer>
<script>(()=>{document.addEventListener("click",e=>{const a=e.target.closest("a[data-ev]");if(!a)return;try{navigator.sendBeacon("/e?"+new URLSearchParams({ev:a.dataset.ev,p:location.pathname}))}catch(_){}})})()</script>
</body></html>`;
}
