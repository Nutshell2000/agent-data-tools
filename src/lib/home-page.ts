// The front page of the product site (glyphcall.com), for people. Served at "/" only when the owner has set a public
// brand (PUBLIC_BRAND, lib/public-brand.ts); until then "/" stays the agent catalogue, which is always at /agents.
//
// Owner, 15 Nov 2026: "make our great homepage that beats ElevenLabs, Exa, everybody's homepages ... must draw in a lot
// of customers", and "no personal information, only market Glyphcall".
// Owner, 17 Nov 2026: "more like elevenlabs in layout (we still use our own cool dark graphics) ... way more user
// friendly and accessible to beginners, too much reading and instructions in people's faces in the beginning; we want
// to market to the masses as well". So the page is built for someone who has never heard of an API:
// - The top of the page is one short headline, one short line and the free tool. Nothing else to read.
// - Then "What do you want to make?": big tiles, one line each, every tile opens a free tool.
// - Then three steps, then a plain pricing block that says the browser tools are free.
// - Everything for developers (APIs, code, price comparisons, plans) sits below, under "For developers", folded where
//   it is long. No developer word (API, key, call, curl) above that section except the nav link to it.
//
// Rules for this page:
// - Every number is computed from the catalog, the plans or the console's voice list. Never type a number.
// - No rival names, prices or benchmarks (owner, 17 Nov 2026: "we are gonna just have the better products, people will
//   compare themselves"; the /compare and /benchmarks pages were removed in 1.216.2). Only the factual request-format
//   line ("OpenAI- and ElevenLabs-shaped requests work") stays: it says what the API accepts.
// - No payment protocol, wallet or crypto word before the "For AI agents" section (tests/site-pages.test.cjs).
// - The only script is the free voice console in the hero (lib/voice-console.ts). Everything else stays script-free:
//   the code tabs are radio inputs, the phone menu and the folded parts are <details>, the motion is CSS and stops under
//   prefers-reduced-motion.
import { ENDPOINTS, exampleParams, type Endpoint } from "../endpoints";
import { TOOL_COUNT } from "../endpoints";
import { CONSOLE_LANGUAGES, CONSOLE_VOICES, STUDIO_SITE, VOICE_CONSOLE_CSS, VOICE_SITE, voiceConsole, voiceConsoleScript } from "./voice-console";
import { PLAN_LADDER, PLAN_PORTAL_URL, VOICE_PRO_CENTS, VOICE_PRO_CREDITS, VOICE_PRO_URL, VOICE_STUDIO_PLAN, speechCharacters } from "./credits";
import { firstCall } from "./first-call";
import { FREE_CALLS_PER_CALLER, FREE_HTTP_CALLS_PER_CALLER } from "./free-calls";
import { COMPANY_FOOTER } from "./legal";
import { PRODUCTS, productOffers, type Product } from "./product-pages";
import { ourVoice } from "./voice-prices";
import { webApplicationScript } from "./app-jsonld";
import { LOGO, OFFER_CSS, STYLE } from "./site-style";
import { STUDIO_VOICES_CSS, studioVoices, studioVoicesScript } from "./studio-voices";
import { SPEECH_VOICES } from "../routes/ai-text";
import { SPEECH_INPUT_LIMIT } from "./openai-speech";
import { SPEECH_CREDITS_PER_100 } from "./voice-billing";
import { VOICE_TEST_SPEECH_CHARS } from "./voice-keys";
import { offerCompare, offerLadder, tryLink, voicePrices, voiceProHours } from "./voice-pro";
import { HOME_STRINGS, type HomeStrings } from "./i18n/home-strings";
import { VOICE_PAGES, consoleLanguageNames, homePath, type Lang, type OtherLang } from "./i18n/locales";
import { localLadder } from "./i18n/ladder";
// The free monthly allowance per device (owner, 21 Nov 2026), counted in the browser by voice.glyphcall.com/free-allowance.js.
const FREE_MONTH_CHARS = 10_000;
const FREE_MONTH_MINUTES = 30;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
const BY_PATH = new Map(ENDPOINTS.map((e) => [e.path, e as Endpoint]));
const queryOf = (e: Endpoint) => exampleParams(e).map(([k, p]) => `${k}=${encodeURIComponent(String(p.example ?? ""))}`).join("&");
/** $0.05, $0.20, $0.258, $1.50: two decimals, a third only when it carries a digit. */
const money = (n: number) => `$${n.toFixed(3).replace(/(\.\d\d)0$/, "$1")}`;

export { VOICE_SITE, STUDIO_SITE };

/** Which group of the developer section each product sits in. A product not named here lands in the last group. */
const SHELVES: readonly { id: "voice" | "documents" | "search"; kicker: string; title: string; slugs: readonly string[] }[] = [
  { id: "voice", kicker: "Voice", title: "Voice", slugs: ["speech-to-text-api", "text-to-speech-api"] },
  { id: "documents", kicker: "Documents", title: "Documents", slugs: ["pdf-to-text-api", "document-to-text-api", "invoice-data-extraction-api", "web-page-to-markdown-api", "bulk-web-reader-api"] },
  { id: "search", kicker: "Search and checks", title: "Search and checks", slugs: ["eu-law-search-api", "company-check-api", "eu-sanctions-screening-api"] },
];

const ICON: Record<string, string> = {
  voice: `<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>`,
  documents: `<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>`,
  search: `<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>`,
  speaker: `<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>`,
  text: `<path d="M4 6h16M4 10h16M4 14h10M4 18h7"/>`,
  captions: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 10.5a2 2 0 1 0 0 3M16 10.5a2 2 0 1 0 0 3"/>`,
  book: `<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>`,
  podcast: `<circle cx="12" cy="11" r="3"/><path d="M12 14v7M7.5 15.5a6 6 0 1 1 9 0"/>`,
  phone: `<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>`,
  check: `<path d="m5 12 5 5 9-10"/>`,
  lock: `<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`,
  user: `<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>`,
  download: `<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>`,
  redo: `<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>`,
  coin: `<circle cx="12" cy="12" r="9"/><path d="M9 9.5c0-1 1.3-1.8 3-1.8s3 .8 3 1.8-1.3 1.6-3 2-3 1-3 2 1.3 1.8 3 1.8 3-.8 3-1.8M12 6v12"/>`,
  clock: `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
  exit: `<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>`,
};
const icon = (id: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[id] ?? ICON.search}</svg>`;



const shelfOf = (p: Product) => SHELVES.find((s) => s.slugs.includes(p.slug)) ?? SHELVES[SHELVES.length - 1];

function productCard(p: Product, cardReady: boolean, S: HomeStrings): string {
  const tool = BY_PATH.get(p.tool);
  const lead = productOffers(p, cardReady).find((o) => o.monthly);
  return `<article class="card"><h4><a href="/${esc(p.slug)}">${esc(p.name)}</a></h4><p>${esc(p.tagline)}</p>`
    + `<div class="price"><span>${esc(S.card.payg)}</span><b>${tool ? esc(S.card.aCall(tool.price)) : esc(S.card.seePricing)}</b></div>`
    + `${lead ? `<p class="from">${esc(planLabel(lead, S))}: ${esc(lead.calls)} ${esc(p.unit)}</p>` : ""}`
    + `<a class="cover" href="/${esc(p.slug)}" aria-label="${esc(S.card.cover(p.name))}"></a></article>`;
}

/** A plan's label ("$3 a month", "$5 once") in the page's language; the price itself is the plan's own. */
function planLabel(o: { label: string; monthly?: boolean }, S: HomeStrings): string {
  const m = /^(\$[\d.,]+) (a month|once)$/.exec(o.label);
  if (!m) return o.label;
  return m[2] === "a month" ? S.devPricing.monthLabel(m[1]) : S.devPricing.onceLabel(m[1]);
}

// 21 Nov 2026 (front-page layout pass): on a phone the Play button sat under the sticky bar (y≈790 of 812) and the
// developer block was 37% of the page. The hero is tighter on phones, the sample-script chips scroll in one row, the
// keyboard hint is hidden on touch screens, and the long API catalogue folds into one panel (opened by a link into it).
const HOME_LAYOUT_CSS = `.devmore{margin:26px 0 0;border:1px solid var(--line);border-radius:18px;background:rgba(22,22,29,0.014)}
.devmore>summary{cursor:pointer;padding:16px 20px;font-weight:700;color:var(--fg);list-style:none}
.devmore>summary::-webkit-details-marker{display:none}.devmore>summary::after{content:" +";color:var(--c)}.devmore[open]>summary::after{content:" \\2212"}
.devmore>:not(summary){padding:0 20px}.devmore>:last-child{padding-bottom:20px}
@media (hover:none) and (pointer:coarse){.vc-meta span:last-child{display:none}}
@media (max-width:720px){.hero{padding:14px 0 18px}.hero h1{font-size:1.85rem;line-height:1.08;margin-bottom:8px}.hero .lede{font-size:1rem;margin:0 auto 14px}
.hero .vc textarea{min-height:0;height:5.4em}.hero .vc-pane{padding:12px}.hero .vc-meta{margin:4px 2px 8px}
.hero .vc-presets{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-bottom:10px}.hero .vc-presets::-webkit-scrollbar{display:none}.hero .vc-presets button{flex:none;min-height:44px}}`;
// 21 Nov 2026 redesign (owner: "more like elevenlabs ... the first thing hitting you should be the text thing", and "win
// where elevenlabs looses and beat them where they win as well"). Internal research: business/voice-plan-2026-11-14/
// internal-bench/homepage-research-2026-11-21.md. What it changed:
// - a one-line news bar, a product row above the console (the big studio-style text box stays the first thing seen),
//   and a promise row under it that names what visitors elsewhere pay for or sign up for: downloads, retries, accounts;
// - the six tiles became a product tour: one wide row per product, each with a drawn preview of the real tool and one
//   button into it (the market leader wins on showing breadth; this shows ours without a word of jargon);
// - a "Fair by design" block: the billing and privacy complaints people have about voice tools, answered as promises
//   the code keeps (free retries, failed calls cost nothing, packs never expire, cancel from the portal, no account).
// Still: no rival named, no speed claim, no AI label, every number computed.
const REDESIGN_CSS = `html{scroll-padding-top:76px}
@media (max-width:720px){html{scroll-padding-bottom:calc(80px + env(safe-area-inset-bottom))}}
header.nav .menu>div{max-height:calc(100vh - 76px);max-height:calc(100dvh - 76px);overflow-y:auto;overscroll-behavior:contain}
@media (max-width:480px){header.nav .wrap{gap:8px}header.nav .nav-cta>a.btn.primary[href="#try"]{display:none}}
@media (max-width:720px){.vcard{min-height:72px}.vcard .vn b{font-size:16px}.vcard .vn small{font-size:14px}.stickbar{padding-bottom:calc(10px + env(safe-area-inset-bottom))}body:has(textarea:focus,input[type=text]:focus) .stickbar{display:none}}
@media (max-width:720px){.hero .vc-more>summary{min-height:44px;display:flex;align-items:center}.hero .vc-presets button{font-size:15px;min-height:44px}.hero .vc-speed input{height:32px}.hero .vc-gpu{min-height:44px;display:flex;align-items:center;gap:8px}.hero .vc-gpu input{width:22px;height:22px}.hero .vc-long a{display:inline-block;padding:10px 0}.vcard .vn small{font-size:13px}header.nav a.brand{padding:10px 0}.tabs label{padding:12px 14px}.cards h4 a,.small a,.devmore p a{display:inline-block;padding:10px 0}}
.vplan-row.ladder{grid-template-columns:repeat(5,minmax(0,1fr))}.vplan.top{border-color:var(--c);box-shadow:0 0 0 3px rgba(15,118,110,.12);position:relative}.vplan .tag{position:absolute;top:-11px;left:16px;background:var(--c);color:#fff;font-size:12px;font-weight:600;padding:2px 10px;border-radius:999px}@media (max-width:1000px){.vplan-row.ladder{grid-template-columns:1fr 1fr}}@media (max-width:560px){.vplan-row.ladder{grid-template-columns:1fr}}.vplans{margin:26px auto 0;max-width:1100px;text-align:left}.vplans h3{text-align:center;margin:0 0 12px}.vplan-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}.vplan{padding:22px;border-radius:20px;border:1px solid var(--line);background:var(--card)}.vplan .p{font-size:2rem;font-weight:850;letter-spacing:-.03em}.vplan .p small{font-size:.95rem;color:var(--muted);font-weight:500}.vplan p{color:var(--muted);margin:6px 0 14px}.vplan .btn{width:100%}@media (max-width:720px){.vplan-row{grid-template-columns:1fr}}
.show{margin:6px auto 34px;max-width:900px}.show-cta{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:0 0 22px}.btn.big{padding:16px 28px;font-size:1.05rem}
.vwall{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.vcard{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:16px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:inherit;text-align:left;cursor:pointer;transition:border-color .15s,box-shadow .15s,transform .15s;min-height:56px}
.vcard:hover{border-color:#cfc9bf;transform:translateY(-2px);box-shadow:0 10px 24px -16px rgba(22,22,29,.35)}.vcard .av{flex:none;width:40px;height:40px;border-radius:50%;background:radial-gradient(circle at 30% 30%,#fff 0,hsla(var(--h1),90%,70%,.95) 22%,transparent 60%),radial-gradient(circle at 70% 75%,hsla(var(--h2),85%,55%,.95) 0,transparent 65%),conic-gradient(from 0deg,hsl(var(--h1),80%,60%),hsl(var(--h2),80%,55%),hsl(var(--h1),80%,60%));box-shadow:inset 0 -6px 12px rgba(22,22,29,.18),0 4px 12px -4px hsla(var(--h2),70%,45%,.55)}.vcard.on .av{animation:orb 2.4s linear infinite}@keyframes orb{to{filter:hue-rotate(360deg)}}
.vcard .vn{display:flex;flex-direction:column;line-height:1.2;min-width:0}.vcard .vn small{color:var(--muted);font-size:.8rem}.vcard .vw{margin-left:auto;display:flex;gap:2px;align-items:center;height:18px}.vcard .vw i{width:3px;height:30%;border-radius:2px;background:#cfc9bf}
.vcard.on{border-color:var(--c);box-shadow:0 0 0 3px rgba(15,118,110,.12)}.vcard.on .vw i{background:var(--c);animation:vb .9s ease-in-out infinite}.vcard.on .vw i:nth-child(2){animation-delay:-.2s}.vcard.on .vw i:nth-child(3){animation-delay:-.4s}.vcard.on .vw i:nth-child(4){animation-delay:-.6s}.vcard.on .vw i:nth-child(5){animation-delay:-.8s}
@keyframes vb{0%,100%{height:25%}50%{height:100%}}@media (prefers-reduced-motion:reduce){.vcard.on .vw i{animation:none;height:70%}}
.show-note{margin:12px 0 0;color:var(--dim);font-size:.92rem}.own{font-size:clamp(1.3rem,2.4vw,1.7rem);margin:0 0 14px;scroll-margin-top:80px}
@media (max-width:720px){.vwall{grid-template-columns:repeat(2,minmax(0,1fr))}.show{margin-bottom:24px}.btn.big{width:100%}}
.vc{--vc-card:#ffffff;--vc-card2:#f7f6f3;--vc-line:#e7e3dc;--vc-fg:#16161d;--vc-muted:#55555f;--vc-accent:#0f766e;--vc-btn:#16161d;--vc-btn-fg:#ffffff;--vc-ok:#0b7a54;--vc-err:#b42318}
.hero .vc{box-shadow:0 30px 70px -30px rgba(22,22,29,.22),0 0 0 1px rgba(22,22,29,.03)}
.annc{position:relative;z-index:21;background:linear-gradient(90deg,rgba(79,70,229,0.099),rgba(15,118,110,0.099));border-bottom:1px solid rgba(22,22,29,0.049);font-size:.9rem;text-align:center;padding:8px 16px;color:var(--fg)}
.annc a{color:var(--fg);font-weight:650}.annc .short{display:none}.annc b{color:#ffffff;background:var(--grad);border-radius:999px;padding:1px 8px;margin-right:8px;font-size:.75rem;letter-spacing:.06em;text-transform:uppercase}
.hero{padding-top:40px}.hero h1{font-size:clamp(2rem,4.6vw,3.5rem);max-width:20ch;margin-bottom:10px}.hero .lede{margin-bottom:20px}.hero .pill{display:inline-flex;gap:8px;align-items:center;margin:0 0 18px;padding:6px 14px;border-radius:999px;border:1px solid var(--line);background:rgba(22,22,29,0.028);color:var(--muted);font-size:.9rem}.hero .pill i{width:8px;height:8px;border-radius:50%;background:var(--g);box-shadow:0 0 10px var(--g)}
.prow{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:0 auto 14px;max-width:900px}
.prow a{display:inline-flex;align-items:center;gap:7px;padding:8px 15px;border-radius:999px;border:1px solid var(--line);background:rgba(22,22,29,0.021);color:var(--muted);font-size:.93rem;font-weight:600}.prow a .ico{width:17px;height:17px}
.prow a:hover,.prow a[aria-current]{color:var(--fg);border-color:#cfc9bf;background:rgba(22,22,29,0.056);text-decoration:none}.prow a[aria-current]{border-color:var(--c)}
.promise{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 10px;margin:16px 0 0;padding:0;list-style:none}.promise li{display:flex;align-items:center;gap:7px;font-size:.9rem;color:var(--muted);padding:6px 12px;border-radius:999px;background:rgba(15,138,95,0.07);border:1px solid rgba(15,138,95,0.22)}.promise .ico{width:16px;height:16px;color:var(--g)}
.tour{display:grid;gap:18px;margin-top:8px;text-align:left}
.trow{display:grid;grid-template-columns:1fr 1.1fr;gap:28px;align-items:center;padding:28px;border-radius:26px;border:1px solid var(--line);background:radial-gradient(520px 220px at 0 0,rgba(79,70,229,0.045),transparent 65%),var(--card)}
.trow:nth-child(even){background:radial-gradient(520px 220px at 100% 0,rgba(15,118,110,0.050),transparent 65%),var(--card)}.trow:nth-child(even) .tcopy{order:2}
.tcopy h3{font-size:clamp(1.4rem,2.6vw,1.9rem);line-height:1.12;letter-spacing:-.02em;margin:6px 0 10px}.tcopy p{color:var(--muted);margin:0 0 18px}.tcopy .free{font-size:.72rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--g);background:rgba(15,138,95,0.1);border:1px solid rgba(15,138,95,0.3);padding:3px 9px;border-radius:999px;margin-left:8px}
.mock{border-radius:18px;border:1px solid var(--line);background:linear-gradient(180deg,#faf9f6,#f4f2ee);padding:18px;font-size:.9rem;color:var(--muted);min-height:190px}
.mock .row{display:flex;gap:10px;align-items:center;padding:9px 12px;border-radius:12px;background:rgba(22,22,29,0.021);margin:0 0 8px}.mock .row.on{background:rgba(15,118,110,0.055);border:1px solid rgba(15,118,110,0.193);color:var(--fg)}
.mock .t{font-family:ui-monospace,Menlo,Consolas,monospace;color:var(--c);font-size:.8rem;flex:none}.mock .tag{margin-left:auto;font-size:.75rem;font-weight:700;color:#ffffff;background:var(--grad);border-radius:999px;padding:2px 9px;flex:none}
.mock .bar{height:6px;border-radius:6px;background:#e7e3dc;overflow:hidden;flex:1}.mock .bar i{display:block;height:100%;background:var(--grad)}
.mock .bub{max-width:82%;padding:9px 13px;border-radius:14px;margin:0 0 8px;background:rgba(79,70,229,0.063);color:var(--fg)}.mock .bub.b{margin-left:auto;background:rgba(15,118,110,0.066)}.mock .bub small{display:block;color:var(--c);font-weight:700;font-size:.74rem}
.mock .mwave{display:flex;gap:3px;align-items:center;height:44px;margin:4px 0 12px}.mock .mwave i{flex:1;border-radius:3px;background:var(--grad);opacity:.85}
.fair{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;text-align:left;margin-top:8px}
.fair div{padding:24px;border-radius:20px;border:1px solid var(--line);background:var(--card)}.fair b{display:flex;gap:10px;align-items:center;font-size:1.1rem;color:var(--fg);margin-bottom:6px}.fair b .ico{color:var(--g);width:22px;height:22px;flex:none}.fair span{color:var(--muted);font-size:.97rem}
.steps.compact li{padding:22px}
.svwrap{margin-top:18px}.hero .after a{display:inline-block;padding:12px 4px}.paywith{margin:12px 0 0;color:var(--dim);font-size:.9rem}
@media (max-width:860px){.trow{grid-template-columns:1fr;padding:20px}.trow:nth-child(even) .tcopy{order:0}.fair{grid-template-columns:1fr}.mock{min-height:0}}
@media (max-width:720px){main{display:flex;flex-direction:column}main>*{order:2}main>.hero{order:0}main>#pro,main>#pricing{order:1}.promise,.prow,.annc,.trow .mock,.tcopy p,.tcopy .kicker{display:none}.tour{gap:10px}.trow{padding:16px 18px;border-radius:18px}.tcopy h3{font-size:1.15rem;margin:4px 0 10px}.tcopy .free{margin-left:0}.tcopy .btn{padding:10px 16px;font-size:.92rem}#make .sub{margin-bottom:18px}.annc .short{display:inline}.annc{font-size:.82rem;padding:6px 12px}.hero .pill{display:none}.prow{flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;scrollbar-width:none;margin-bottom:10px}.prow::-webkit-scrollbar{display:none}.prow a{flex:none;padding:7px 12px}}`;

// Plays the ready-made voice samples (static files on the voice site, no model download): the first sound is instant.
// Front-page voices, best first by the headless judge that tracks the owner's ears (quality session, 21 Nov 2026).
// Voices it rates low (Nicole, Emma, Bella, Nova, Aoede, River) stay in the full list only.
const SHOWCASE_IDS = ["af_sarah", "bm_daniel", "am_michael", "bm_fable", "bf_alice", "bf_isabella", "bm_george", "am_adam"];
const SHOWCASE_VOICES = SHOWCASE_IDS.map((id) => CONSOLE_VOICES.find((v) => v.id === id)).filter((v): v is (typeof CONSOLE_VOICES)[number] => Boolean(v));
// `stopHtml`, `ready` ("{name} is ready below. …"), `hearHtml` and `ownHtml` come from the page's language
// (lib/i18n/home-strings.ts); the sticky bar's first tap plays the same sample as the hero's "Hear it now" button.
const showcaseScript = (stopHtml: string, ready: string, hearHtml: string, ownHtml: string) => {
  const [pre, post] = ready.split("{name}");
  const note = `${pre ? `${JSON.stringify(pre)}+` : ""}b.dataset.voiceName${post ? `+${JSON.stringify(post)}` : ""}`;
  return `<script data-gc-showcase>(()=>{const sm=document.getElementById("stick-main");let heard=false;
const played=()=>{if(heard||!sm)return;heard=true;sm.innerHTML=${JSON.stringify(ownHtml)};sm.setAttribute("href","#make-own")};
if(sm){sm.innerHTML=${JSON.stringify(hearHtml)};sm.addEventListener("click",e=>{if(heard)return;const h=document.querySelector(".show-cta [data-sample]");if(h){e.preventDefault();h.click()}})}
let a=null,cur=null,ctx=null,an=null,raf=0;const note=document.getElementById("show-note"),hear=document.querySelector(".show-cta [data-sample]");const label=hear?hear.innerHTML:"";
const glow=()=>{if(!an||!cur)return;const d=new Uint8Array(an.frequencyBinCount);an.getByteFrequencyData(d);let m=0;for(const v of d)m+=v;m=m/d.length/255;const o=cur.querySelector(".av");if(o)o.style.transform="scale("+(1+m*0.5).toFixed(3)+")";raf=requestAnimationFrame(glow)};
const stop=()=>{cancelAnimationFrame(raf);if(a){a.pause();a=null}if(cur){cur.classList.remove("on");cur.setAttribute("aria-pressed","false");const o=cur.querySelector(".av");if(o)o.style.transform=""}if(hear)hear.innerHTML=label;cur=null};
document.addEventListener("gc-console-audio",stop);
document.querySelectorAll("[data-sample]").forEach(b=>b.addEventListener("click",()=>{const same=cur===b;stop();if(same)return;document.dispatchEvent(new Event("gc-showcase-start"));a=new Audio();a.crossOrigin="anonymous";a.src=b.dataset.sample;cur=b;b.classList.add("on");b.setAttribute("aria-pressed","true");if(b===hear)b.innerHTML=${JSON.stringify(stopHtml)};
try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches){ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();const src=ctx.createMediaElementSource(a);an=ctx.createAnalyser();an.fftSize=64;src.connect(an);an.connect(ctx.destination);ctx.resume&&ctx.resume();raf=requestAnimationFrame(glow)}}catch(e){}
const clip=a;
const finish=()=>{if(a===clip)stop()};
clip.onended=finish;clip.onerror=finish;
clip.play().then(()=>{if(a===clip)played()},finish);
const id=b.dataset.voicePick;if(id){const pick=document.querySelector('#hero-vc [data-voice="'+id+'"]');if(pick)pick.dispatchEvent(new Event("gc-select-voice"));if(note)note.textContent=${note}}}))})();</script>`;
};
const CLOSE_NAV_MENU = `<script data-gc-menu>(() => {
  const menu = document.querySelector("header.nav details.menu");
  if (!menu) return;
  menu.addEventListener("click", (event) => {
    if (event.target.closest("a[href]")) menu.open = false;
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;
    menu.open = false;
    menu.querySelector("summary").focus();
  });
})();</script>`;

const OPEN_FOLDED_TARGET = `<script data-gc-fold>(()=>{const open=()=>{const t=location.hash&&document.getElementById(decodeURIComponent(location.hash.slice(1)));const d=t&&t.closest&&t.closest("details.devmore");if(d&&!d.open){d.open=true;t.scrollIntoView();}};addEventListener("hashchange",open);open();})();</script>`;

/** The plan ladder under the pricing cards: Free plus the four steps of credits.ts PLAN_LADDER, in the page's language. */
function voicePlans(S: HomeStrings, freeChars: string): string {
  // Every figure comes from PLAN_LADDER, the live price and the page's number locale; none is typed by hand.
  const usd = (c: number) => `$${c / 100}`;
  const long = voicePrices().long;
  const V = S.voicePlans;
  const free = `<div class="vplan"><b>${esc(V.freeName)}</b><div class="p">$0<small>${esc(S.devPricing.perMonth)}</small></div><p>${esc(V.freeText(freeChars, FREE_MONTH_MINUTES))}</p><a class="btn" href="#make-own" data-ev="plan_free">${esc(V.freeGo)}</a></div>`;
  const steps = PLAN_LADDER.map((p) => {
    const top = p.id === "creator";
    const chars = speechCharacters(p.credits).toLocaleString(S.numberLocale);
    const hours = voiceProHours(long, p.credits).toLocaleString(S.numberLocale);
    return `<div class="vplan${top ? " top" : ""}">${top ? `<span class="tag">${esc(V.popular)}</span>` : ""}<b>${esc(p.name)}</b><div class="p">${usd(p.usdCents)}<small>${esc(S.devPricing.perMonth)}</small></div><p>${esc(V.stepText(chars, hours))}</p><a class="btn${top ? " primary" : ""}" href="${esc(p.url)}" data-ev="plan_${esc(p.id)}">${esc(V.stepGo(p.name, usd(p.usdCents)))}</a></div>`;
  }).join("");
  return `<div class="vplans"><h3>${esc(V.h3)}</h3><div class="vplan-row ladder">${free}${steps}</div><p class="small">${V.smallHtml}</p></div>`;
}

/**
 * The front page of the product site. `cardReady`: card plans and packs can be bought (lib/credit-routes.ts).
 * `opts.trial`: free calls are on, so the developer tabs open with a request that needs no key (lib/first-call.ts);
 * `opts.freeKey`: free keys by e-mail are offered (lib/free-keys.ts `freeKeysOn`), so the page links /keys/free.
 * `opts.lang`: the page's language (lib/i18n). Every visible word comes from lib/i18n/home-strings.ts, English being
 * the default and the source. Another language is served at /es/, /de/, /fr/ with the same layout; there the console
 * opens on speech to text in that language and "text to speech" links to the voice site's page in that language.
 */
export function landingPage(brand: string, origin: string, cardReady: boolean, opts: { trial?: boolean; freeKey?: boolean; voiceTry?: boolean; creditsTrial?: boolean; lang?: Lang } = {}): string {
  const lang: Lang = opts.lang ?? "en";
  const S = HOME_STRINGS[lang];
  const native = lang === "en" ? undefined : VOICE_PAGES[lang];
  const self = `${origin}${homePath(lang)}`;
  const ttsHref = native ? `${VOICE_SITE}${native.tts}` : "#try";
  const sttHref = native ? "#try" : `${VOICE_SITE}/transcribe`;
  const us = ourVoice();
  const hasLite = BY_PATH.has("/text-to-speech/lite");
  const longTool = BY_PATH.get("/transcribe/long");
  const ninetyPlus = Boolean(longTool && /90\+ languages/.test(longTool.description));
  const languages = S.languages(ninetyPlus);
  const voices = CONSOLE_VOICES.length;
  const proPrice = `$${VOICE_PRO_CENTS / 100}`;
  const proHours = voiceProHours(voicePrices().long);
  // The free monthly allowance is one pair of numbers in the page's locale, never typed into a string table.
  const freeChars = FREE_MONTH_CHARS.toLocaleString(S.numberLocale);
  const fill = (s: string) => s.replace(/\{brand\}/g, esc(brand)).replace(/\{languages\}/g, esc(languages));

  // Search titles lead with what people type (Search Console, 21 Nov: "text reader", "read aloud"); <=60 and <=160 characters.
  const title = S.title(brand).slice(0, 60);
  const description = S.description.slice(0, 160);

  // Developer code tabs: each runs a tool's own published example, so the request shown is one that works.
  const sample = (path: string) => {
    const e = BY_PATH.get(path);
    if (!e) return "";
    // ":" and "/" are legal in a query string; leaving them readable makes the example URL legible.
    const q = queryOf(e).replace(/%3A/gi, ":").replace(/%2F/gi, "/");
    return `<span class="k">curl</span> -H <span class="s">"Authorization: Bearer $GLYPHCALL_KEY"</span> \\\n  <span class="s">"${esc(origin)}${esc(e.path)}${q ? `?${esc(q)}` : ""}"</span>`;
  };
  // The first tab needs no key: the request is a tool's published example with trial=1 and the answer under it is that
  // tool's published example answer (tests/first-call.test.cjs runs the printed URL and compares the two).
  const keyless = opts.trial ? firstCall(origin) : null;
  const tabs: [label: string, code: string, out: string][] = [
    ...(keyless ? [[S.tryNow, `<pre><code><span class="k">curl</span> <span class="s">"${esc(keyless.url)}"</span></code></pre><pre class="res"><code>${esc(keyless.output)}</code></pre>`, S.tryNowOut(FREE_HTTP_CALLS_PER_CALLER)] as [string, string, string]] : []),
    ...([
      [S.tabs.transcribe, "/transcribe/long", S.tabTranscribeOut(us.long)],
      [S.tabs.pdf, "/pdf/text", S.tabPdfOut(BY_PATH.get("/pdf/text")?.price ?? "")],
      [S.tabs.law, "/law/search", S.tabs.lawOut],
    ].filter(([, p]) => BY_PATH.has(p)).map(([label, path, out]) => [label, `<pre><code>${sample(path)}</code></pre>`, out] as [string, string, string])),
  ];
  const bars = Array.from({ length: 34 }, (_, i) => `<i style="animation-delay:-${((i * 137) % 1400) / 1000}s"></i>`).join("");

  // The API prices in three numbers, for developers.
  const stats: [n: string, l: string, s: string][] = [
    [us.long, ...S.stats.hour],
    ...(hasLite ? [[money(us.lite1k), ...S.stats.perK] as [string, string, string]] : []),
    ["$0", ...S.stats.fail],
  ];

  // Products, group by group.
  const shelves = SHELVES.map((s) => {
    const rank = (p: Product) => (s.slugs.indexOf(p.slug) + 1) || 99;
    const items = PRODUCTS.filter((p) => shelfOf(p) === s).sort((a, b) => rank(a) - rank(b));
    if (!items.length) return "";
    return `<div class="shelf" id="${s.id}"><h3>${icon(s.id)}${esc(S.shelves[s.id])}</h3><div class="cards">${items.map((p) => productCard(p, cardReady, S)).join("")}</div></div>`;
  }).join("");

  // Pricing: the free tools first, then the monthly plans as cards, the packs as chips, the full table folded.
  const D = S.devPricing;
  const offers = productOffers(PRODUCTS[0], cardReady);
  const highlight = ["speech-to-text-api", "pdf-to-text-api", "web-page-to-markdown-api", "company-check-api"].map((slug) => PRODUCTS.find((p) => p.slug === slug)).filter(Boolean) as Product[];
  const planCards = offers.map((o, i) => ({ o, i })).filter(({ o }) => o.monthly).map(({ o, i }, k, all) => {
    const price = o.label.replace(/ a month$/, "");
    return `<div class="plan"><div class="p">${esc(price)}<small>${esc(D.perMonth)}</small></div><ul>${highlight.map((p) => `<li><b>${esc(productOffers(p, cardReady)[i]?.calls ?? "")}</b> ${esc(p.unit)}</li>`).join("")}<li>${esc(D.oneKey)}</li></ul><a class="btn${k === all.length - 1 ? " primary" : ""}" href="${esc(o.url)}">${esc(D.start(price))}</a></div>`;
  }).join("");
  const packs = offers.filter((o) => !o.monthly);
  const pricing = offers.length ? `<div class="devhead"><h3>${esc(D.h3)}</h3><p>${esc(D.p)}</p></div><div class="plans">${planCards}</div>
${packs.length ? `<p class="packs"><span>${esc(D.packsLead)}</span>${packs.map((o) => `<a href="${esc(o.url)}">${esc(o.label.replace(/ once$/, ""))}</a>`).join("")}</p>` : ""}
<details><summary>${esc(D.table)}</summary><div><div class="scroll"><table><tr><th>${esc(D.plan)}</th>${PRODUCTS.map((p) => `<th>${esc(p.unit.charAt(0).toUpperCase() + p.unit.slice(1))}</th>`).join("")}</tr>
${offers.map((o, i) => `<tr><td><a href="${esc(o.url)}">${esc(planLabel(o, S))}</a></td>${PRODUCTS.map((p) => `<td>${esc(productOffers(p, cardReady)[i]?.calls ?? "")}</td>`).join("")}</tr>`).join("\n")}
</table></div><p class="small">${D.footHtml(PLAN_PORTAL_URL)}</p></div></details>`
    : `<p><a href="/credits">${esc(D.fallback)}</a></p>`;

  const ttsTagline = PRODUCTS.find((p) => p.slug === "text-to-speech-api")?.tagline ?? "";
  const apiVoices = Number(/(\d+) natural voices/.exec(ttsTagline)?.[1] ?? CONSOLE_VOICES.length);
  const faq = S.faq({ brand, voices, apiVoices, proPrice, proHours, ninetyPlus, freeChars, freeMinutes: FREE_MONTH_MINUTES }, languages);
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${origin}/#org`, name: brand, url: `${origin}/`, logo: `${origin}/logo.png`, description },
      { "@type": "WebSite", "@id": `${origin}/#site`, name: brand, url: `${origin}/`, publisher: { "@id": `${origin}/#org` } },
      { "@type": "FAQPage", ...(native ? { inLanguage: lang } : {}), mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ],
  };

  // The product row above the console: the same jobs as the tour below, one tap each.
  const prowIcons = ["speaker", "text", "book", "captions", "speaker", "book", "podcast", "phone"];
  const prowHrefs = [ttsHref, sttHref, `${VOICE_SITE}/text-reader`, `${VOICE_SITE}${native ? native.srt : "/srt-generator"}`, `${VOICE_SITE}/remove-background-noise`, `${STUDIO_SITE}/audiobook`, `${STUDIO_SITE}/dialogue`, "/app"];
  const here = native ? 1 : 0;
  const v = (i: number) => esc(CONSOLE_VOICES[i % voices]?.name ?? "");
  const waveBars = Array.from({ length: 40 }, (_, i) => `<i style="height:${18 + ((i * 53) % 78)}%"></i>`).join("");
  // The product tour: one wide row per job, a drawn preview of the real tool, one button into it. Every claim is a thing
  // the linked free tool does today.
  const M = S.mocks;
  const mocks = [
    `<div class="mock" aria-hidden="true"><div class="mwave">${waveBars}</div><div class="row"><span class="t">01</span>${M.voice[0]}</div><div class="row on"><span class="t">02</span>${M.voice[1]}<span class="tag">${M.redo}</span></div><div class="row"><span class="t">03</span>${M.voice[2]}</div></div>`,
    `<div class="mock" aria-hidden="true"><div class="row"><span class="t">00:00:01</span>${M.transcript[0]}</div><div class="row on"><span class="t">00:00:04</span>${M.transcript[1]}</div><div class="row"><span class="t">00:00:09</span>${M.transcript[2]}</div><div class="row"><span class="t">SRT</span>${M.subtitles}<span class="tag">${M.download}</span></div></div>`,
    `<div class="mock" aria-hidden="true"><div class="row"><span class="t">${M.before}</span><div class="mwave">${waveBars}</div></div><div class="row on"><span class="t">${M.after}</span>${M.clean}<span class="tag">${M.download}</span></div></div>`,
    `<div class="mock" aria-hidden="true"><div class="row"><span class="t">${M.chapter} 1</span>${M.chapters[0]}<div class="bar"><i style="width:100%"></i></div></div><div class="row on"><span class="t">${M.chapter} 2</span>${M.chapters[1]}<div class="bar"><i style="width:64%"></i></div></div><div class="row"><span class="t">${M.chapter} 3</span>${M.chapters[2]}<div class="bar"><i style="width:0"></i></div></div><div class="row"><span class="t">${M.voiceTag}</span>${v(2)}<span class="tag">${M.narrator}</span></div></div>`,
    `<div class="mock" aria-hidden="true"><div class="bub"><small>${v(0)}</small>${M.dialogue[0]}</div><div class="bub b"><small>${v(3)}</small>${M.dialogue[1]}</div><div class="bub"><small>${v(0)}</small>${M.dialogue[2]}</div></div>`,
    `<div class="mock" aria-hidden="true"><div class="row on"><span class="t">${icon("phone")}</span>${esc(brand)} Voice<span class="tag">${M.app[0]}</span></div><div class="row"><span class="t">${icon("check")}</span>${M.app[1]}</div><div class="row"><span class="t">${icon("lock")}</span>${M.app[2]}</div><div class="row"><span class="t">${icon("download")}</span>${M.app[3]}</div></div>`,
  ];
  const tourHrefs = [ttsHref, `${VOICE_SITE}${native ? native.stt : "/transcribe"}`, `${VOICE_SITE}/remove-background-noise`, `${STUDIO_SITE}/audiobook`, `${STUDIO_SITE}/dialogue`, "/app"];
  // Fair by design: the complaints people have about voice tools, answered as promises this service keeps.
  const fairIcons = ["user", "redo", "download", "coin", "clock", "exit"];

  const N = S.nav;
  const navLinks = `<a href="${VOICE_SITE}/studio" data-ev="nav_studio">${esc(N.studio)}</a><a href="${esc(ttsHref)}">${esc(N.tts)}</a><a href="${esc(sttHref)}">${esc(N.transcribe)}</a><a href="${STUDIO_SITE}/audiobook">${esc(N.audiobooks)}</a><a href="/transcribe-pro">${esc(N.pro)}</a><a href="#pricing">${esc(N.pricing)}</a><a href="${VOICE_SITE}/guides/">${esc(N.guides)}</a><a href="#developers">${esc(N.developers)}</a>`;
  const proHref = cardReady ? esc(VOICE_PRO_URL) : "/transcribe-pro";
  // German, Swedish, Dutch, Lithuanian, Thai, Russian, Chinese, Ukrainian and Indonesian have no wired-up Kokoro voices:
  // the news strip leads with transcription, so it links there, not to TTS. (Chinese has Mandarin voices upstream but
  // they are not in our runtime.)
  const anncHref = `${VOICE_SITE}${native ? (lang === "de" || lang === "sv" || lang === "nl" || lang === "lt" || lang === "th" || lang === "ru" || lang === "zh" || lang === "uk" || lang === "id" ? native.stt : native.tts) : "/text-to-speech"}`;
  const consoleLang = native ? { first: "stt" as const, labels: S.console, language: native.whisper, languageNames: consoleLanguageNames(lang as OtherLang) } : {};
  const ladder = native && S.ladder ? localLadder(S.ladder, brand, voices) : offerLadder(voicePrices(), { brand, browserVoices: voices, freeHref: "#try", trial: opts.creditsTrial });

  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#fbfaf7">
<link rel="canonical" href="${esc(self)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(brand)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(self)}"><meta property="og:image" content="${esc(origin)}/og-glyphcall.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="alternate icon" href="/favicon.ico">
<script type="application/ld+json">${jsonLd(ld)}</script>
${webApplicationScript({ name: brand, url: self, description, brand, offers: offers.map((o) => ({ label: o.label })) })}
<style>${STYLE}${OFFER_CSS}${STUDIO_VOICES_CSS}${HOME_LAYOUT_CSS}${REDESIGN_CSS}</style></head><body class="has-stickbar">
<p class="annc"><b>${esc(S.annc.badge)}</b><span class="long">${esc(S.annc.long)}</span><span class="short">${esc(S.annc.short)}</span><a href="${esc(anncHref)}">${S.annc.linkHtml}</a></p>
<header class="nav"><div class="wrap"><div class="home"><a href="${homePath(lang)}" aria-hidden="true" tabindex="-1">${LOGO}</a><a class="brand" href="${homePath(lang)}">${esc(brand)}</a></div>
<nav aria-label="Main">${navLinks}</nav>
<div class="nav-cta"><a class="account-link" href="/account">Sign in</a><a class="btn sm" href="${proHref}" data-ev="nav_pro">${esc(S.getPro(proPrice))}</a><a class="btn sm primary" href="#try">${esc(S.tryFree)}</a><details class="menu"><summary aria-label="${esc(S.menu.label)}">${esc(S.menu.label)}</summary><div>${navLinks}<a href="/app">${esc(S.menu.app)}</a><a href="/docs">${esc(S.menu.docs)}</a><a href="/account">Sign in / Register</a>${opts.freeKey ? `<a href="/keys/free">${esc(S.menu.freeKey)}</a>` : ""}<a href="/credits">${esc(S.menu.apiKey)}</a></div></details></div></div></header>
<main>
<section class="hero" id="try"><div class="glow"></div><div class="grid-bg"></div><div class="wrap">
<p class="pill"><i></i>${S.hero.pillHtml}</p>
<h1>${esc(S.hero.h1)} <span class="gt">${esc(S.hero.h1Accent)}</span></h1>
<p class="lede">${esc(S.hero.lede)}</p>
<div class="show" aria-label="${esc(S.show.label)}">
<div class="show-cta"><a class="btn primary big" href="${VOICE_SITE}/studio#tts" data-ev="studio_voiceover_click">${esc(lang === "en" ? "Make a voiceover" : N.tts)}</a><a class="btn big" href="${VOICE_SITE}/studio#stt" data-ev="studio_captions_click">${esc(lang === "en" ? "Caption a video" : N.transcribe)}</a><button type="button" class="btn big" data-sample="${esc(VOICE_SITE)}/samples/af_sarah.mp3" data-ev="hear_now">${S.show.hearHtml}</button><a class="btn big" href="#make-own" data-ev="hero_try">${esc(S.show.makeOwn)}</a></div>
<div class="vwall">${SHOWCASE_VOICES.map((v, i) => `<button type="button" class="vcard" data-ev="sample_play" aria-pressed="false" data-voice-pick="${esc(v.id)}" data-voice-name="${esc(v.name)}" data-sample="${esc(VOICE_SITE)}/samples/${esc(v.id)}.mp3" aria-label="${esc(S.show.play(v.name, S.show.tag(v.accent, v.gender)))}"><span class="av" style="--h1:${[262, 190, 330, 25, 290, 160, 210, 45][i]};--h2:${[190, 262, 25, 330, 160, 290, 45, 210][i]}" aria-hidden="true"></span><span class="vn"><b>${esc(v.name)}</b><small>${esc(S.show.tag(v.accent, v.gender))}</small></span><span class="vw" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></button>`).join("")}</div>
<p class="show-note" id="show-note" aria-live="polite">${esc(S.show.note)}</p>
</div>
<h2 class="own" id="make-own">${esc(S.show.own)}</h2>
<nav class="prow" aria-label="${esc(S.prowLabel)}">${S.prow.map((label, i) => `<a href="${esc(prowHrefs[i])}"${i === here ? ' aria-current="page"' : ""}>${icon(prowIcons[i])}${esc(label)}</a>`).join("")}</nav>
<div class="stage">${voiceConsole({ id: "hero-vc", voiceSite: VOICE_SITE, upsellTts: S.hero.upsellTtsHtml(brand), upsellStt: S.hero.upsellSttHtml, ...consoleLang })}
<ul class="promise"><li>${icon("download")}${esc(S.hero.promise[0])}</li><li>${icon("redo")}${esc(S.hero.promise[1])}</li><li>${icon("check")}${esc(S.hero.promise[2])}</li></ul>
<p class="after">${S.hero.afterHtml(brand, ttsHref)}</p>
</div>
</div></section>

<section class="stats" aria-label="${esc(S.trustLabel)}"><div class="wrap"><ul class="trust">
${S.trust(voices).map((t, i) => `<li>${icon(["check", "user", "lock", "download", "speaker"][i])}${esc(t)}</li>`).join("")}
</ul></div></section>

<section class="sec center" id="make"><div class="wrap">
<h2>${esc(S.make.h2)}</h2>
<p class="sub">${esc(S.make.sub)}</p>
<div class="tour">${S.tour.map(([k, t, line, go], i) => `<article class="trow"><div class="tcopy"><span class="kicker">${esc(k)}</span><span class="free">${esc(S.make.free)}</span><h3>${esc(t)}</h3><p>${fill(line)}</p><a class="btn primary" href="${esc(tourHrefs[i])}">${fill(go)} &rarr;</a></div>${mocks[i]}</article>`).join("")}</div>
</div></section>

<section class="sec" id="pro"><div class="wrap"><div class="proband">
<div><span class="kicker">${esc(S.pro.kicker)}</span><h2>${esc(S.pro.h2)} <span class="gt">${esc(S.pro.h2Accent)}</span></h2>
<p class="sub">${esc(S.pro.sub(proHours, proPrice))} ${S.pro.centsHtml(Math.max(1, Math.round(VOICE_PRO_CENTS / proHours)))}</p>
<div class="ctas"><a class="btn primary" href="${proHref}">${esc(S.pro.cta(proPrice))}</a>${cardReady ? tryLink(voicePrices(), opts.creditsTrial ?? false, S.pro.trial, "btn") : `<a class="btn" href="/credits">${esc(S.pro.packs)}</a>`}</div>
<p class="paywith">${S.pro.payWithHtml}</p></div>
<ul>${S.pro.points.map(([b, s]) => `<li><b>${esc(b)}</b><span>${esc(s)}</span></li>`).join("")}</ul>
</div><div class="svwrap">${cardReady ? studioVoices({ textId: "hero-vc-text", voices: SPEECH_VOICES, planUrl: PLAN_LADDER[0].url, planName: PLAN_LADDER[0].name, planPrice: `$${PLAN_LADDER[0].usdCents / 100}`, planCharacters: speechCharacters(PLAN_LADDER[0].credits), maxCharacters: SPEECH_INPUT_LIMIT, testCharacters: VOICE_TEST_SPEECH_CHARS, freeTry: false }) : ""}</div></div></section>

<section class="sec center" id="pricing"><div class="wrap">
<h2>${esc(S.pricing.h2)} <span class="gt">${esc(S.pricing.h2Accent)}</span></h2>
<p class="sub">${esc(S.pricing.sub)}</p>
${cardReady ? ladder : `<div class="freebox"><div><h3>${esc(S.pricing.freeName(brand))}</h3><div class="p">$0<small>${esc(S.pricing.forever)}</small></div><ul>${S.pricing.freeItems(voices, freeChars).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div><a class="btn white" href="#try">${esc(S.pricing.freeGo)}</a></div>`}
${cardReady ? voicePlans(S, freeChars) : ""}
${cardReady && !native ? `<details class="cmpbox"><summary>${esc(S.pricing.compare)}</summary><div>${offerCompare(voicePrices(), CONSOLE_LANGUAGES.length)}</div></details>` : ""}
</div></section>

<section class="sec center" id="fair"><div class="wrap">
<h2>${esc(S.fairHead.h2)} <span class="gt">${esc(S.fairHead.h2Accent)}</span></h2>
<p class="sub">${esc(S.fairHead.sub)}</p>
<div class="fair">${S.fair.map(([t, line], i) => `<div><b>${icon(fairIcons[i])}${esc(t)}</b><span>${esc(line)}</span></div>`).join("")}</div>
</div></section>

<section class="sec center" id="how"><div class="wrap">
<h2>${esc(S.how.h2)}</h2>
<p class="sub">${esc(S.how.sub(brand))}</p>
<ol class="steps compact">
${S.how.steps(voices).map(([s, t]) => `<li><strong>${esc(s)}</strong><span>${esc(t)}</span></li>`).join("\n")}
</ol>
<div class="ctas" style="justify-content:center;margin-top:30px"><a class="btn primary" href="#try">${S.how.goHtml}</a></div>
</div></section>

<section class="sec" id="faq"><div class="wrap">
<div class="center"><h2>${esc(S.faqTitle)}</h2></div>
<div class="faq" style="margin-top:28px">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><div>${esc(a)}</div></details>`).join("")}</div>
</div></section>

<section class="sec" id="developers"><div class="wrap"><div class="devbox">
<span class="kicker">${esc(S.dev.kicker)}</span><h2>${esc(S.dev.h2)}</h2>
<p class="sub">${esc(S.dev.sub(Boolean(opts.trial)))}</p>
<div class="ctas"><a class="btn primary" href="/credits">${esc(S.dev.key)}</a>${opts.freeKey ? `<a class="btn" href="/keys/free">${esc(S.dev.freeKey)}</a>` : ""}<a class="btn" href="/docs">${esc(S.dev.docs)}</a></div>
<details class="devmore" id="apis"><summary>${esc(S.dev.more)}</summary>
<div class="dev"><div><ol>
${S.dev.stepsHtml(Boolean(opts.trial)).map((x) => `<li>${x}</li>`).join("\n")}
</ol></div>
<div class="term" aria-label="${esc(S.dev.examples)}"><div class="wave" aria-hidden="true">${bars}</div>
<div class="tabs">${tabs.map(([label], i) => `<input type="radio" name="hero-tab" id="t${i + 1}"${i === 0 ? " checked" : ""}><label for="t${i + 1}">${esc(label)}</label>`).join("")}
<div class="panes" style="width:100%">${tabs.map(([, code, out], i) => `<div class="pane p${i + 1}">${code}<p class="out">${esc(out)}</p></div>`).join("")}</div></div></div></div>
<div class="nums">${stats.map(([n, l, s]) => `<div class="num"><div class="n gt">${esc(n)}</div><div class="l">${esc(l)}</div><div class="s">${esc(s)}</div></div>`).join("")}</div>
<div class="devpricing" id="api-pricing">${pricing}</div>
<div id="products">${shelves}</div>
<div class="agents">
<h2>${esc(S.dev.agents)}</h2>
<p>${S.dev.agentsHtml(TOOL_COUNT, `${origin}/mcp`, opts.trial ? FREE_CALLS_PER_CALLER : 0)}</p>
</div>
</details>
</div></div></section>

<section class="final"><h2>${esc(S.final.h2)} <span class="gt">${esc(S.final.h2Accent)}</span></h2><p>${esc(S.final.sub)}</p><div class="ctas"><a class="btn primary" href="#try">${esc(S.final.go)}</a><a class="btn" href="/app">${esc(S.final.app)}</a></div></section>
</main><div class="stickbar"><a class="btn primary" id="stick-main" href="#try" data-ev="sticky_try">${esc(S.sticky.tryFree)}</a><a class="btn" href="${proHref}" data-ev="sticky_pro">${esc(S.sticky.pro(proPrice))}</a></div>${voiceConsoleScript(cardReady ? VOICE_PRO_URL : "/credits", native?.voice, S.console)}${cardReady ? studioVoicesScript() : ""}${CLOSE_NAV_MENU}${OPEN_FOLDED_TARGET}${showcaseScript(S.show.stopHtml, S.show.ready, S.show.hearHtml, `${esc(S.show.own)} &darr;`)}
<footer><div class="wrap"><div class="cols">
<div><div class="home" style="margin-bottom:10px">${LOGO.replace(/gc-logo/g, "gc-logo-f")}<strong style="color:var(--fg)">${esc(brand)}</strong></div><p>${esc(S.footer.blurb)}</p><p><a href="${esc(`${VOICE_SITE}${native ? native.tts : "/text-to-speech"}`)}">${esc(S.footer.tts)}</a> · <a href="${esc(`${VOICE_SITE}${native ? native.stt : "/transcribe"}`)}">${esc(S.footer.transcribe)}</a> · <a href="${STUDIO_SITE}/audiobook">${esc(S.footer.studio)}</a> · <a href="/app">${esc(S.footer.app)}</a>${S.footerExtraHtml ? ` · ${S.footerExtraHtml}` : ""}</p></div>
${SHELVES.map((s) => `<div><h3>${esc(S.apis(S.shelves[s.id]))}</h3><ul>${PRODUCTS.filter((p) => shelfOf(p) === s).map((p) => `<li><a href="/${esc(p.slug)}">${esc(p.name.replace(/ API( for .*)?$/, ""))}</a></li>`).join("")}</ul></div>`).join("")}
</div>
<p class="legal"><a href="/docs">${esc(S.footer.docs)}</a> · <a href="/credits">${esc(S.footer.pricing)}</a> · <a href="/transcribe-pro">Transcribe Pro</a> · <a href="/agents">${esc(S.footer.agents)}</a> · ${COMPANY_FOOTER}</p>
</div></footer></body></html>`;
}
