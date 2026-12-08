// Glyphcall Transcribe Pro: a monthly plan for people who transcribe. It is the entry credits plan under a voice name
// (lib/credits.ts VOICE_PRO_URL, VOICE_PRO_CENTS, VOICE_PRO_CREDITS), so billing, renewals and cancelling are the plan's. This file holds what is voice-specific: the landing page
// at /transcribe-pro and the "how to use your key for transcription" part of /credits/claim when the checkout came from Voice Pro.
// Hours are always computed from the live price of /transcribe/long, never written by hand.
import { HOSTED_LANGUAGES_TEXT, HOSTED_LANGUAGE_COUNT, HOSTED_VOICE_COUNT } from "./hosted-voices";
import { PLAN_LADDER, PLAN_PORTAL_URL, VOICE_BUNDLE_PLAN, VOICE_HOURS_PACK_CREDITS, VOICE_HOURS_PACK_URL, VOICE_PRO_CENTS, VOICE_PRO_CREDITS, VOICE_PRO_URL, VOICE_STUDIO_PLAN, VOICE_TOOLS_URL, WEB_PLANS, speechCharacters } from "./credits";
import { LOGO, OFFER_CSS, STYLE } from "./site-style";
import { BROWSER_TRANSCRIBE_LANGUAGES, CONSOLE_VOICES, STUDIO_SITE, VOICE_SITE } from "./voice-console";
import qrcode from "qrcode-generator";
import { SUPPORT_EMAIL } from "../endpoints";

export const VOICE_PRO_PATH = "/transcribe-pro";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
/** Credits one call costs at a catalog price ("$0.05" is 50 credits). */
const creditsAt = (price: string) => Math.max(1, Math.round(Number(price.replace("$", "")) * 1000));
/** Hours of audio a month of Transcribe Pro buys through /transcribe/long (one call reads up to 60 minutes). */
export const voiceProHours = (longPrice: string, credits: number = VOICE_PRO_CREDITS) => Math.floor(credits / creditsAt(longPrice));

export interface VoicePrices { long: string; short: string; summary: string }
/**
 * The live prices of /transcribe/long, /transcribe and /transcribe/summary. src/index.ts sets them from the catalog at load
 * (`setVoicePrices`), because lib/credit-routes.ts, which renders the claim page, must not import the catalog.
 * tests/voice-pro.test.cjs checks they equal the catalog's.
 */
let current: VoicePrices = { long: "$0.05", short: "$0.01", summary: "$0.05" };
export const setVoicePrices = (p: VoicePrices) => { current = { ...p }; };
export const voicePrices = (): VoicePrices => ({ ...current });

/**
 * The JSON a Transcribe Pro buyer gets next to the key on /credits/claim. `credits` is what the checkout granted, so a
 * plan bought through an older link is told its own hours, not today's.
 */
export function voiceKeyJson(origin: string, key: string, prices: VoicePrices, credits: number = VOICE_PRO_CREDITS) {
  return {
    voicePro: {
      hoursEachMonth: voiceProHours(prices.long, credits),
      browser: `Open ${VOICE_TOOLS_URL}, paste the key under "Already have an access key?" in the Pro section, then use "Transcribe with Pro".`,
      transcribe: `curl -H "Authorization: Bearer ${key}" "${origin}/transcribe/long?url=<public audio URL>&subtitles=srt"`,
      openaiSdk: `OpenAI SDK: base_url="${origin}/v1", api_key="${key}", then audio.transcriptions.create(model="whisper-1", file=...)`,
    },
  };
}

/**
 * The name of the voice plan a checkout of this monthly amount bought. Voice Pro and the bundle return to the claim page
 * with for=voice like Transcribe Pro does, and the buyer must read the name of what they paid for.
 */
export function voicePlanName(usdCents: number): string {
  if (usdCents === VOICE_STUDIO_PLAN.usdCents) return "Voice Pro";
  if (usdCents === VOICE_BUNDLE_PLAN.usdCents) return "Voice and Transcribe Pro";
  // The ladder (21 Nov 2026): one balance for every tool.
  const step = PLAN_LADDER.find((p) => p.id !== "starter" && p.usdCents === usdCents);
  if (step) return step.name;
  return "Transcribe Pro";
}

/** What a month's credits buy, said for the plan that was bought. One balance pays for both, so it is "or", never "and". */
export function voiceAllowance(usdCents: number, credits: number, prices: VoicePrices): string {
  const hours = voiceProHours(prices.long, credits);
  const characters = speechCharacters(credits).toLocaleString("en-US");
  if (usdCents === VOICE_STUDIO_PLAN.usdCents) return `about ${characters} characters of studio voices`;
  if (usdCents === VOICE_BUNDLE_PLAN.usdCents) return `about ${characters} characters of studio voices, or about ${hours} hours of audio at ${prices.long} an hour, or any mix of the two`;
  return `about ${hours} hours of audio at ${prices.long} an hour`;
}

/** The voice section of /credits/claim for a voice plan checkout (`usdCents` is the monthly amount that was paid). */
export function voiceKeyHtml(origin: string, key: string, prices: VoicePrices, credits: number = VOICE_PRO_CREDITS, usdCents: number = VOICE_PRO_CENTS) {
  const speech = usdCents === VOICE_STUDIO_PLAN.usdCents || usdCents === VOICE_BUNDLE_PLAN.usdCents;
  return `<h2>Use it for ${usdCents === VOICE_STUDIO_PLAN.usdCents ? "studio voices" : speech ? "voices and transcription" : "transcription"}</h2>
<p>Your plan adds ${credits.toLocaleString("en-US")} credits each month: ${esc(voiceAllowance(usdCents, credits, prices))}.</p>${speech ? `
<p><b>Studio voices:</b> open <a href="${VOICE_SITE}/studio#tts">Glyphcall Studio</a>, paste the key above under the studio voices and press Play. From code: <code>POST ${esc(origin)}/v1/audio/speech</code> with the key as the Bearer token.</p>` : ""}
<ol><li><b>In your browser:</b> open <a href="${esc(VOICE_TOOLS_URL)}">Glyphcall Voice Transcribe</a>, paste the key above under <b>Already have an access key?</b> in the Pro section, then press <b>Transcribe with Pro</b>. Your files are then transcribed on our servers, with SRT or VTT subtitles.</li>
<li><b>From code:</b> <pre>curl -H "Authorization: Bearer ${esc(key)}" "${esc(origin)}/transcribe/long?url=https://example.com/episode.mp3&amp;subtitles=srt"</pre></li>
<li><b>With the OpenAI SDK:</b> set the base URL to <code>${esc(origin)}/v1</code> and the API key to your key; <code>audio.transcriptions.create</code> works as before.</li></ol>
<details class="lostkey"><summary>Lost your key?</summary><p>Open the page you came back to after paying (it shows the same key every time), or the key file you downloaded. Still stuck? E-mail support with the e-mail you paid with.</p></details>`;
}

// ---------- "Welcome to Pro": the page a voice plan buyer lands on after paying (21 Nov 2026) ----------
// One page for the $3, $5 and $7 plans and the $1 pack, rendered from the same data the claim JSON carries
// ({plan, hoursLeft, charsLeft, renewsOn, oneOff}). It celebrates, says what the buyer can do now, and folds the code
// away under "Use Pro on another phone or computer". No credits, no "key", no "Details:" outside that fold. The code
// travels to the voice and studio pages only in a URL fragment (#k=), which browsers never send to a server.

export type WelcomePlan = "transcribe" | "voice" | "bundle" | "developer" | "pack";
export interface WelcomeData { plan: WelcomePlan; hoursLeft: number; charsLeft: number; renewsOn: string | null; oneOff: boolean }

/** Which plan a checkout bought. `monthly` is a subscription; `forVoice` is a checkout that returned with for=voice. */
export function welcomePlan(usdCents: number, credits: number, monthly: boolean, forVoice: boolean): WelcomePlan {
  if (!monthly) return "pack";
  if (usdCents === VOICE_STUDIO_PLAN.usdCents && credits === VOICE_STUDIO_PLAN.credits) return "voice";
  if (usdCents === VOICE_BUNDLE_PLAN.usdCents && credits === VOICE_BUNDLE_PLAN.credits) return "bundle";
  // Creator, Pro and Scale share one balance for voices and transcription, like the bundle.
  if (PLAN_LADDER.some((p) => p.id !== "starter" && p.usdCents === usdCents && p.credits === credits)) return "bundle";
  return forVoice ? "transcribe" : "developer";
}

/** The claim JSON's welcome fields: hours and characters computed from the key's balance and the live prices. */
export function welcomeData(plan: WelcomePlan, balanceCredits: number, prices: VoicePrices, renewsOn?: string | null): WelcomeData {
  const credits = Math.max(0, Math.floor(balanceCredits));
  return { plan, hoursLeft: voiceProHours(prices.long, credits), charsLeft: speechCharacters(credits), renewsOn: plan === "pack" ? null : renewsOn ?? null, oneOff: plan === "pack" };
}

/** Pages of text a number of studio voice characters reads (a page is about 1,800 characters). */
export const welcomePages = (chars: number) => Math.floor(chars / 1800);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "renews on 21 December" when the date is known, otherwise "renews every month". */
export function renewsText(renewsOn: string | null): string {
  const m = renewsOn ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(renewsOn) : null;
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `renews on ${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : "renews every month";
}

/** The page H1 for each plan, from the spec. `ladderName` is the name of the ladder rung that was bought
 * (Creator, Pro, Scale, Business), because a buyer must be welcomed to the plan they chose and can name:
 * until 29 Nov 2026 a $9 Creator checkout was greeted with the retired "Voice and Transcribe Pro" name, which
 * no page sells any more. The entry rung keeps its own name: its one link is sold under both "Starter" and
 * "Transcribe Pro", so no single rung name is true for it. */
export function welcomeHeading(plan: WelcomePlan, topUp = false, ladderName: string | null = null): string {
  if (topUp) return "More Pro time added";
  if (ladderName) return `Welcome to ${ladderName}`;
  if (plan === "voice") return "Welcome to Voice Pro";
  if (plan === "bundle") return "Welcome to Voice and Transcribe Pro";
  if (plan === "pack") return "Welcome to Pro";
  return "Welcome to Transcribe Pro";
}

const ICON: Record<string, string> = {
  transcribe: `<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2"/>`,
  subtitles: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15h10"/>`,
  summary: `<path d="M10 6h10M10 12h10M10 18h10M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11"/>`,
  phone: `<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>`,
  studio: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>`,
  audiobook: `<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>`,
  podcast: `<circle cx="8" cy="12" r="5"/><circle cx="16" cy="12" r="5"/>`,
};
const icon = (name: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="url(#gcw-g)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[name] ?? ""}</svg>`;

interface Card { name: string; title: string; line: string; button: string; href?: string }

/** The CSS of the welcome page: phone first, cards in a 2×2 grid from 340 px, no animation with reduced motion. */
const WELCOME_CSS = `:root{--bg:#ffffff;--fg:#16161d;--muted:#55555f;--line:#e4e2dc;--card:#ffffff;--soft:#f6f5f2;--grad:linear-gradient(135deg,#0f766e 0%,#2563eb 55%,#7c3aed 100%);--link:#1d4ed8}
@media (prefers-color-scheme:dark){:root{--bg:#121216;--fg:#f1f1f4;--muted:#b4b4bf;--line:#2c2c35;--card:#1a1a20;--soft:#202028;--link:#93c5fd}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;overflow-x:hidden}
a{color:var(--link)}.gcw{max-width:760px;margin:0 auto;padding:20px 16px 32px}
.hero{text-align:center;padding:12px 0 18px}.orb{position:relative;width:96px;height:96px;margin:0 auto 14px;border-radius:50%;background:var(--grad);overflow:hidden;box-shadow:0 10px 30px rgba(37,99,235,.25)}
.orb svg{position:absolute;inset:0;margin:auto;width:46px;height:46px}.orb::after{content:"";position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-20deg);animation:gcw-shine 1s ease-out .2s 1 both}
@keyframes gcw-shine{from{left:-60%}to{left:130%}}@media (prefers-reduced-motion:reduce){.orb::after{animation:none;display:none}}
h1{font-size:28px;line-height:1.2;margin:0 0 6px;outline:none}.hero p{margin:2px 0;font-size:17px}.hero .l1{font-weight:650}.hero .l2{color:var(--muted)}
h2{font-size:18px;margin:0 0 10px}section{margin:0 0 22px}
.meter{border:1px solid var(--line);border-radius:16px;padding:14px 16px;background:var(--soft)}.meter p{margin:6px 0 0;font-size:15px}.meter .lbl{margin:8px 0 4px;font-size:15px;font-weight:600}
.bar{height:12px;border-radius:999px;background:var(--line);overflow:hidden}.bar span{display:block;height:100%;border-radius:999px;background:var(--grad)}
.cards{display:grid;grid-template-columns:1fr;gap:12px}@media (min-width:340px){.cards{grid-template-columns:1fr 1fr;gap:12px}}
.card{display:flex;flex-direction:column;min-height:150px;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--card);font-size:15px;min-width:0}
.card h3{font-size:16px;line-height:1.25;margin:8px 0 4px}.card p{margin:0 0 10px;color:var(--muted);flex:1}.ic{width:30px;height:30px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:10px 14px;border:0;border-radius:999px;background:var(--grad);color:#ffffff;font:inherit;font-weight:650;text-align:center;text-decoration:none;cursor:pointer;width:100%}
.more{font-size:15px;margin:12px 0 0}.linkish{font:inherit;color:var(--link);background:none;border:0;padding:0;text-decoration:underline;cursor:pointer}
details.device{border:1px solid var(--line);border-radius:16px;padding:0 16px;margin:0 0 22px}details.device summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-size:15px;font-weight:600}
details.device[open]{padding-bottom:14px}.opt{margin:12px 0}.opt .btn{width:auto;min-width:220px;max-width:100%}.help{margin:6px 0 0;font-size:14px;color:var(--muted)}details.device pre{margin:8px 0 0;padding:10px 12px;background:var(--soft);border-radius:10px;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}details.device .dev-line{margin:8px 0 0;font-size:14px;color:var(--muted)}
.qr{margin:10px 0 0;padding:12px;background:#ffffff;border-radius:12px;width:220px;max-width:100%}.qr svg{display:block;width:100%;height:auto}
.code{font-size:14px;color:var(--muted);overflow-wrap:anywhere}.code code{background:var(--soft);padding:2px 6px;border-radius:6px}.lost{font-size:14px;color:var(--muted)}
.welcome-footer{font-size:15px;color:var(--muted);border-top:1px solid var(--line);padding-top:10px}.welcome-footer a{display:inline-flex;min-height:44px;align-items:center}`;

/** The hand-off link the sign-in file and the QR code open: the code only in the fragment. */
export function welcomeHandOff(origin: string, plan: WelcomePlan, key: string): string {
  const k = encodeURIComponent(key);
  return plan === "voice" ? `${VOICE_SITE}/studio#k=${k}&go=studio-voices` : `${VOICE_SITE}/transcribe#k=${k}`;
}

/** A QR code of `text` as inline SVG, made here (qrcode-generator, MIT): nothing is sent to a QR service. */
function qrSvg(text: string): string {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

export interface WelcomeOptions {
  origin: string;
  /** The buyer's code; absent on a top-up, where the device already has it and nothing is shown. */
  key?: string;
  data: WelcomeData;
  /** Credits one month of the plan (or the pack) gives: the meter's full mark. */
  planCredits: number;
  prices: VoicePrices;
  topUp?: boolean;
  /** The monthly amount that was paid, so the heading can name the ladder rung that was bought. */
  usdCents?: number;
  /** The pattern a code must match before the page stores it for the studio voices on this site. */
  keyPattern?: string;
}

/** The whole "Welcome to Pro" page for a voice plan or the $1 pack. */
export function welcomeProPage(o: WelcomeOptions): string {
  const { data, key, origin, topUp } = o;
  const plan = data.plan;
  const voiceHref = key ? `${VOICE_SITE}/transcribe#k=${encodeURIComponent(key)}` : VOICE_TOOLS_URL;
  const studioHref = key ? `${VOICE_SITE}/studio#k=${encodeURIComponent(key)}&go=studio-voices` : `${VOICE_SITE}/studio#studiovoices`;
  const C: Record<string, Card> = {
    transcribe: { name: "transcribe", title: "Transcribe a long recording", line: "Interviews, lectures and meetings. Up to an hour each, and we split longer ones for you.", button: "Choose a recording", href: voiceHref },
    subtitles: { name: "subtitles", title: "Get subtitles for a video", line: "Drop a video and get subtitles for YouTube and other video apps.", button: "Choose a video", href: voiceHref },
    summary: { name: "summary", title: "Summary and action items", line: "Get a short summary and a to-do list from any recording.", button: "Make a summary", href: voiceHref },
    phone: { name: "phone", title: "Use it on your phone", line: "Scan this with your phone's camera to turn Pro on there too.", button: "Show the code to scan" },
    studio: { name: "studio", title: `Try the ${HOSTED_VOICE_COUNT} studio voices`, line: `Clear voices for videos, ads and lessons, in ${HOSTED_LANGUAGE_COUNT} languages: ${HOSTED_LANGUAGES_TEXT}.`, button: "Pick a studio voice", href: studioHref },
    audiobook: { name: "audiobook", title: "Make an audiobook", line: "Turn a book or a long document into audio, chapter by chapter.", button: "Open the audiobook maker", href: `${STUDIO_SITE}/audiobook` },
    podcast: { name: "podcast", title: "Make a podcast", line: "Write who says what, and each person gets a voice.", button: "Open the podcast maker", href: `${STUDIO_SITE}/dialogue` },
  };
  const phone = key ? ["phone"] : [];
  const order = plan === "voice" ? ["studio", "audiobook", "podcast", ...phone]
    : plan === "bundle" ? ["transcribe", "subtitles", "studio", "audiobook"]
    // The one-off pack pays for hosted studio voices from the same balance, so it shows that card too.
    : plan === "pack" ? ["transcribe", "subtitles", "studio", ...phone]
    : ["transcribe", "subtitles", "summary", ...phone];
  const card = (c: Card) => `<div class="card">${icon(c.name)}<h3>${esc(c.title)}</h3><p>${esc(c.line)}</p>${c.href
    ? `<a class="btn" href="${esc(c.href)}" data-ev="welcome_card_${c.name}">${esc(c.button)}</a>`
    : `<button type="button" class="btn" data-gcw-phone data-ev="welcome_card_${c.name}">${esc(c.button)}</button>`}</div>`;
  const more = plan === "bundle" ? `<p class="more">More: <a href="${esc(C.summary.href!)}" data-ev="welcome_card_summary">Summary and action items</a> · <a href="${esc(C.podcast.href!)}" data-ev="welcome_card_podcast">Make a podcast</a>${key ? ` · <button type="button" class="linkish" data-gcw-phone data-ev="welcome_card_phone">Use it on your phone</button>` : ""}</p>` : "";

  // The meter: hours for transcription, pages for studio voices, both for the bundle. Full mark = one month of the plan.
  const fullHours = Math.max(1, voiceProHours(o.prices.long, o.planCredits));
  const fullPages = Math.max(1, welcomePages(speechCharacters(o.planCredits)));
  const pages = welcomePages(data.charsLeft);
  const bar = (left: number, full: number, label: string) => { const pct = Math.max(0, Math.min(100, Math.round(left / full * 100))); return `<div class="bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(label)}"><span style="width:${pct}%"></span></div>`; };
  const renews = renewsText(data.renewsOn);
  let meter: string;
  if (plan === "pack") meter = `<h2>Your Pro time</h2>${bar(data.hoursLeft, fullHours, "Pro time left")}<p>About ${data.hoursLeft} hours left · yours to keep</p>`;
  else if (plan === "voice") meter = `<h2>Your studio voice time</h2>${bar(pages, fullPages, "Studio voice time left")}<p>About ${pages} pages of text this month · ${renews}</p>`;
  else if (plan === "bundle") meter = `<h2>Your Pro time</h2><p class="lbl">Recordings to text: about ${data.hoursLeft} hours</p>${bar(data.hoursLeft, fullHours, "Recordings to text left")}<p class="lbl">Studio voices: about ${pages} pages</p>${bar(pages, fullPages, "Studio voices left")}<p>One balance pays for both · ${renews}</p>`;
  else meter = `<h2>Your Pro time</h2>${bar(data.hoursLeft, fullHours, "Pro time left")}<p>About ${data.hoursLeft} hours this month · ${renews}</p>`;

  // The one-off pack's own next sale (29 Nov 2026): a $1 buyer who runs out has one honest next step, on the page
  // they are already on, before they go looking for it. Nothing is promised that the product does not do: the
  // balance keeps, so what is left stays theirs. Plans and top-ups do not show it.
  const packMore = plan === "pack" && !topUp ? `<p class="more">Out of hours? <a href="${esc(VOICE_HOURS_PACK_URL)}" data-ev="welcome_card_pack">Get another pack</a> &mdash; what is left of this one is still yours.</p>` : "";
  // The rung's own name for the heading: the ladder a buyer chose between on /pricing and in Studio. The entry rung
  // is left out (one link, two selling names), and the retired $5/$7 pairs keep the names their buyers chose.
  const ladderName = o.usdCents === undefined ? null
    : PLAN_LADDER.find((p) => p.id !== "starter" && p.usdCents === o.usdCents && p.credits === o.planCredits)?.name ?? null;
  const h1 = welcomeHeading(plan, topUp, ladderName);
  const line2 = topUp ? "" : plan === "voice" ? `The ${HOSTED_VOICE_COUNT} studio voices are on for this phone or computer.`
    : plan === "bundle" ? "Both are on for this phone or computer."
    : plan === "pack" ? `You have about ${data.hoursLeft} hours of recordings to turn into text. They never run out.`
    : "Pro is on for this phone or computer.";

  const link = key ? welcomeHandOff(origin, plan, key) : "";
  const fold = key ? `<details class="device" id="gcw-device"><summary>Use Pro on another phone or computer</summary>
<p>Pro is saved on this device. To use it somewhere else, pick one:</p>
<div class="opt"><button type="button" class="btn" id="gc-save" data-ev="welcome_device_file" data-link="${esc(link)}">Download a sign-in file</button><p class="help">Open the file on your other device and Pro turns on.</p></div>
<div class="opt"><button type="button" class="btn" id="gc-copy" data-ev="welcome_device_copy">Copy my Pro code</button><p class="help" id="gc-copied" aria-live="polite">Paste it on the other device under "Already have a Pro code?".</p></div>
<div class="opt"><button type="button" class="btn" id="gc-qr-show" data-ev="welcome_device_qr">Show the code to scan</button><p class="help">Point your phone's camera at it.</p><div class="qr" id="gc-qr" hidden>${qrSvg(link)}</div></div>
<div class="opt"><button type="button" class="btn" id="gc-account" data-ev="welcome_account">Save this Pro code to an account</button><p class="help">Sign in or create an account to retrieve it on your other devices.</p></div>
<p class="code">Your Pro code: <code id="gc-key">${esc(key)}</code></p>
<p class="lost">Lost this page? Open it again from your browser history, or e-mail <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with the e-mail you paid with.</p>
</details>` : "";
  // The same balance from code or an AI chat app (29 Nov 2026): the one-off pack is also sold on the API-credit
  // pages, so a buyer who writes code must not lose the curl and the connector URL on the welcome page. It is a
  // fold, so nobody sees a curl command until they want one, and it carries the code like the device fold does.
  const fromCode = key ? `<details class="device"><summary>Use it from code</summary>
<p class="dev-line">The same balance pays for calls from code or from an AI chat app:</p>
<pre>curl -H "Authorization: Bearer ${esc(key)}" "${esc(origin)}/transcribe/long?url=https://example.com/episode.mp3&subtitles=srt"</pre>
<p class="dev-line">In an AI chat app that takes a connector, add <code>${esc(origin)}/mcp/account</code> and sign in with the same code. Text to speech from code: <code>POST ${esc(origin)}/v1/audio/speech</code>. A call that fails costs nothing.</p>
</details>` : "";
  const footer = data.oneOff
    ? `<footer class="welcome-footer">Questions? <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></footer>`
    : `<footer class="welcome-footer"><a href="${esc(PLAN_PORTAL_URL)}" data-ev="welcome_manage">Manage or cancel any time</a> · Questions?&nbsp;<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></footer>`;
  const pattern = o.keyPattern ?? "^adt_[A-Za-z0-9_-]{32,64}$";
  // The welcome_shown event is sent the way the page beacon sends its events (GET /e with the path only, never the
  // query, which holds the checkout session). The copy, file and QR buttons read the code from the fold.
  const script = `<script data-gc-key>(function(){var d=document,n=navigator;try{var h=d.getElementById("gcw-h");if(h)h.focus({preventScroll:true})}catch(e){}
try{var u="/e?ev=welcome_shown&p="+encodeURIComponent(location.pathname);if(n.sendBeacon)n.sendBeacon(u);else(new Image).src=u}catch(e){}
var ke=d.getElementById("gc-key"),k=ke?ke.textContent:"",f=d.getElementById("gcw-device");if(!k)return;
try{if(new RegExp(${JSON.stringify(pattern)}).test(k))localStorage.setItem("gc-studio-key",k)}catch(e){}
var qr=d.getElementById("gc-qr");function showQr(){if(f)f.open=true;if(qr){qr.hidden=false;if(qr.scrollIntoView)qr.scrollIntoView({block:"center"})}}
var c=d.getElementById("gc-copy");if(c)c.onclick=function(){if(n.clipboard)n.clipboard.writeText(k).then(function(){var m=d.getElementById("gc-copied");if(m)m.textContent="Copied. Keep it private, like a password."})};
var s=d.getElementById("gc-save");if(s)s.onclick=function(){var l=s.getAttribute("data-link")||"",e=l.replace(/[&<>"']/g,function(x){return"&#"+x.charCodeAt(0)+";"}),j=JSON.stringify(l).replace(/</g,"\\\\u003c"),t="Glyphcall Pro sign-in. Open this file in your web browser. Keep it private, like a password.",sc="scr"+"ipt",html="<!doctype html>\\n<!"+"-- "+t+" --"+">\\n<html lang='en'><head><meta charset='utf-8'><title>Glyphcall Pro sign-in</title><meta http-equiv='refresh' content='0;url="+e+"'></head><body><p>"+t+"</p><p><a href='"+e+"'>Turn Pro on</a></p><"+sc+">location.replace("+j+")</"+sc+"></body></html>\\n";var a=d.createElement("a");a.href=URL.createObjectURL(new Blob([html],{type:"text/html"}));a.download="glyphcall-pro-sign-in.html";d.body.appendChild(a);a.click();a.remove()};
var a=d.getElementById("gc-account");if(a)a.onclick=function(){try{sessionStorage.setItem("gc-account-code",k);location.href="/account"}catch(e){var m=d.getElementById("gc-copied");if(m)m.textContent="Could not open account sign-in. Copy your Pro code and connect it from /account."}};var q=d.getElementById("gc-qr-show");if(q)q.onclick=showQr;var p=d.querySelectorAll("[data-gcw-phone]");for(var i=0;i<p.length;i++)p[i].onclick=showQr})()</script>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(h1)}</title><meta name="robots" content="noindex"><meta name="description" content="${esc(h1)}"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><style>${WELCOME_CSS}</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs><linearGradient id="gcw-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f766e"/><stop offset=".55" stop-color="#2563eb"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs></svg>
<main class="gcw">
<section class="hero" role="status"><div class="orb" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
<h1 id="gcw-h" tabindex="-1">${esc(h1)}</h1><p class="l1">You're all set.</p>${line2 ? `<p class="l2">${esc(line2)}</p>` : ""}</section>
<section class="meter" aria-label="${plan === "voice" ? "Your studio voice time" : "Your Pro time"}">${meter}</section>${packMore}
<section><h2>What you can do now</h2><div class="cards">${order.map((n) => card(C[n])).join("")}</div>${more}</section>
${fold}${fromCode}${footer}
</main>${script}</body></html>`;
}

/** Hours of audio that `credits` buy through /transcribe/long. */
export const hoursFor = (credits: number, longPrice: string) => Math.floor(credits / creditsAt(longPrice));
/** The larger monthly plan, when the card checkout offers one beside the entry plan (WEB_PLANS holds the one ladder). */
export const largerPlan = () => WEB_PLANS.find((p) => p.usdCents > VOICE_PRO_CENTS);

/**
 * The steps people choose between, as cards (21 Nov 2026): Free on your device, one job paid once, and the monthly
 * plan. One ladder with these three names on every page: the same $3 key had been sold under several names, and a
 * visitor could not tell them apart. The larger monthly plan is one line under the cards, without a name of its own.
 * Every line states what the plan really does; the hours come from the live price of /transcribe/long and the plans
 * from lib/credits.ts, never typed by hand. `freeHref` is where "start free" leads (the console on the front page).
 */
/**
 * 21 Nov 2026 (owner: free things must cost us nothing): the free server trial (CREDITS_TRIAL) is being switched off,
 * because every trial file runs Whisper on Workers AI. The pages no longer offer it: `trial` false (the default on the
 * pages) shows the $1 one-off pack instead. `true` brings the trial link back if the trial is ever offered again.
 */
export function tryLink(prices: VoicePrices, trial: boolean | undefined, label = "Try Pro free on one file", cls = "") {
  const c = cls ? ` class="${cls}"` : "";
  return trial === false
    ? `<a${c} href="${esc(VOICE_HOURS_PACK_URL)}" data-ev="pack_click">${hoursFor(VOICE_HOURS_PACK_CREDITS, prices.long)} hours for $1, once</a>`
    : `<a${c} href="${VOICE_SITE}/transcribe#fast" data-ev="trial_click">${label}</a>`;
}

function transcriptionCheckout(url: string, placement: string): string {
  const link = new URL(url);
  link.searchParams.set("utm_source", "glyphcall");
  link.searchParams.set("utm_medium", "website");
  link.searchParams.set("utm_campaign", "transcription");
  link.searchParams.set("utm_content", placement);
  link.searchParams.set("client_reference_id", `tool:/transcribe-pro/${placement}`);
  return esc(link.href);
}

export function offerLadder(prices: VoicePrices, opts: { brand?: string; browserVoices: number; freeHref: string; trial?: boolean }): string {
  const brand = opts.brand ?? "Glyphcall";
  const price = `$${VOICE_PRO_CENTS / 100}`;
  const hours = voiceProHours(prices.long);
  const pack = hoursFor(VOICE_HOURS_PACK_CREDITS, prices.long);
  const free = `<div class="tier"><h3>${esc(brand)} Free</h3><p class="for">The basics, on your own device.</p><div class="p">$0<small> forever</small></div>
<ul><li>Text to speech: <b>54 voices in 9 languages</b>, up to 1,000 characters at a time</li><li>Transcripts up to 5 minutes, as text</li><li>MP3 and WAV downloads</li><li>No account required; nothing uploaded</li></ul>
<a class="btn" href="${esc(opts.freeHref)}" data-ev="free_start">Start free</a></div>`;
  const once = `<div class="tier"><h3>One-time pack</h3><p class="for">Transcribe a recording now and use any remaining balance later.</p><div class="p">$1<small> once</small></div>
<ul><li>About <b>${pack} hours</b> when used for full-hour jobs</li><li>${LIMITS_SENTENCE}</li><li>Subtitles for YouTube and video apps, in <b>90+ languages</b></li><li>The hours never expire</li></ul>
<a class="btn primary" href="${transcriptionCheckout(VOICE_HOURS_PACK_URL, "plan-pack")}" data-ev="pack_click">Get ${hoursFor(VOICE_HOURS_PACK_CREDITS, prices.long)} hours: $1 once</a><p class="fine">Secure checkout with Stripe. One payment, no renewal. Also usable for studio voices from the same balance.</p></div>`;
  const pro = `<div class="tier hot"><span class="tag">For regulars</span><h3>Transcribe Pro</h3><p class="for">Long recordings every week, done for you on our servers.</p><div class="p">${price}<small> / month</small></div>
<ul><li><b>About ${hours} hours</b> of transcription a month, about ${Math.round(VOICE_PRO_CENTS / Math.max(1, hours))} cents an hour</li><li>The same transcript and subtitle exports</li><li>Works the same on a slow phone or laptop</li><li>Also unlocks hosted voices in ${HOSTED_LANGUAGES_TEXT}</li><li>Hours you don't use carry over. Cancel any time.</li></ul>
<a class="btn primary" href="${transcriptionCheckout(VOICE_PRO_URL, "plan-monthly")}">Start Pro: ${price} a month</a><p class="fine">Secure checkout with Stripe. Your key appears right after payment, with no account. ${opts.trial ? ` ${tryLink(prices, true)} first.` : ""}</p></div>`;
  return `<div class="ladder">${free}${once}${pro}</div><p class="fine" style="text-align:center">Already paid? <a href="/account">Sign in to connect or retrieve your Pro code</a>. Prefer no account? Save your Pro code after checkout: it is how you access your balance. All paid balances work with voices and transcription; using one reduces what remains for the other.</p>
<p class="packs" style="justify-content:center"><a href="/credits">Building an app? See API pricing</a></p>`;
}

/** How long a recording may be, said once and the same on every page (checked against the browser tool's code, 21 Nov 2026). */
export const LIMITS_SENTENCE = "Any length. We split long files for you.";

/** Free beside Transcribe Pro, row by row. Each cell is something the code or the tools' descriptions state. */
export function offerCompare(prices: VoicePrices, browserLanguages: number): string {
  const price = `$${VOICE_PRO_CENTS / 100}`;
  const rows: [string, string, string][] = [
    ["Where the work is done", "On your own device", "On our servers"],
    ["Speed", "Depends on your device", "Does not depend on your device"],
    ["Longest recording", "What your device can handle", LIMITS_SENTENCE],
    ["Accuracy", "Good", "Best"],
    ["Languages", `${browserLanguages} to choose from`, "More than 90, detected by itself or chosen by you"],
    ["Subtitles", "SRT and VTT", "SRT and VTT, with word timings"],
    ["Your files", "Never leave your device", "Sent to our servers for the job"],
    ["Use from your own code", "No", "Yes, for developers"],
    ["Price", "$0", `${price} a month for about ${voiceProHours(prices.long)} hours, or $1 once for ${hoursFor(VOICE_HOURS_PACK_CREDITS, prices.long)} hours`],
  ];
  return `<div class="scroll" tabindex="0" role="region" aria-label="Comparison table"><table class="cmp"><tr><th scope="col"><span class="sr">Feature</span></th><th>Free</th><th>Transcribe Pro</th></tr>${rows.map(([what, a, b]) => `<tr><td>${esc(what)}</td><td>${esc(a)}</td><td class="yes">${esc(b)}</td></tr>`).join("")}</table></div>`;
}

/** The Transcribe Pro landing page, in the product site's own design (it was plain text until 21 Nov 2026). */
export function voiceProPage(origin: string, prices: VoicePrices, brand = "Glyphcall", trial = false) {
  const hours = voiceProHours(prices.long);
  const hoursPack = hoursFor(VOICE_HOURS_PACK_CREDITS, prices.long);
  const price = `$${VOICE_PRO_CENTS / 100}`;
  const title = `${brand} Transcribe Pro: ${hours} hours a month for ${price}`;
  const description = `Audio and video to text on our servers, with SRT and VTT subtitles in 90+ languages. ${price} a month is about ${hours} hours. No account, cancel any time.`;
  const faq: Array<[string, string]> = [
    ["How many hours do I get?", `About ${hours}. Each month adds ${VOICE_PRO_CREDITS.toLocaleString("en-US")} credits, and a recording of up to 60 minutes costs ${prices.long} (${creditsAt(prices.long)} credits). Short clips cost ${prices.short} each. Unused credits stay on your key.`],
    ["How do I use it?", `Pay by card and you come straight back with Pro switched on. Drop your file. Developers can use the same key from code.`],
    ["Which files work?", "MP3 or WAV up to 25 MB and 60 minutes in one call; OGG, M4A, MP4 and other common formats up to 5 MB. A public link to the file works too. The browser tool splits longer recordings for you."],
    ["Which languages?", "More than 90, detected by itself or set by you (Whisper large-v3-turbo). Swedish, Norwegian, Danish, Finnish and German work as well as English."],
    ["Do I need an account?", "No. You pay with a card through Stripe and get a key. Keep the key private: anyone with it can use your credits."],
    ["Can I try it first?", `Yes, for the basics on your own device: short text to speech and transcripts up to 5 minutes, and the file never leaves your device. For hosted processing, the $1 pack covers about ${hoursPack} hours when used for full-hour jobs. Shorter clips use different rates.`],
    ["Can I cancel?", "Yes, any time, in Stripe's customer portal with the e-mail you paid with. Credits already added stay."],
    ["What else can the credits pay for?", `Summaries of a recording (${prices.summary}), text to speech, and every other tool in the catalog.`],
  ];
  const ld = { "@context": "https://schema.org", "@type": "Product", name: `${brand} Transcribe Pro`, description, offers: { "@type": "Offer", price: (VOICE_PRO_CENTS / 100).toFixed(2), priceCurrency: "USD", url: VOICE_PRO_URL } };
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const nav = `<a href="${VOICE_SITE}/studio#tts">Text to speech</a><a href="${VOICE_SITE}/transcribe">Transcribe</a><a href="${STUDIO_SITE}/audiobook">Audiobooks</a><a href="/pricing">Pricing</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="theme-color" content="#ffffff"><link rel="canonical" href="${esc(origin)}${VOICE_PRO_PATH}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin)}${VOICE_PRO_PATH}"><meta property="og:image" content="${esc(origin)}/og-glyphcall.png"><meta property="og:price:amount" content="${(VOICE_PRO_CENTS / 100).toFixed(2)}"><meta property="og:price:currency" content="USD"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="alternate icon" href="/favicon.ico">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script><script type="application/ld+json">${JSON.stringify(faqLd).replace(/</g, "\\u003c")}</script>
<style>${STYLE}${OFFER_CSS}.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}pre{max-width:100%;overflow-x:auto}pre code{white-space:pre}@media (max-width:720px){header.nav .wrap{flex-wrap:wrap;row-gap:8px;height:auto;padding-block:6px}header.nav .nav-cta{margin-left:auto}header.nav nav{display:none}header.nav .btn.sm{min-height:44px;display:inline-flex;align-items:center}}@media (max-width:520px){header.nav .nav-cta>a.btn.sm:not(.primary){display:none}}</style></head><body>
<header class="nav"><div class="wrap"><div class="home"><a href="/" aria-hidden="true" tabindex="-1">${LOGO}</a><a class="brand" href="/">${esc(brand)}</a></div>
<nav aria-label="Main">${nav}</nav>
<div class="nav-cta"><a class="account-link" href="/account">Sign in</a><a class="btn sm" href="${VOICE_SITE}/studio#tts">Try it free</a><a class="btn sm primary" href="${transcriptionCheckout(VOICE_HOURS_PACK_URL, "navigation-pack")}" data-ev="pack_click">Get the $1 pack</a><details class="menu"><summary aria-label="Menu">Menu</summary><div>${nav}<a href="/account">Sign in / Register</a></div></details></div></div></header>
<main>
<section class="hero"><div class="glow"></div><div class="grid-bg"></div><div class="wrap">
<span class="kicker">${esc(brand)} Transcribe Pro</span>
<h1>Any recording, turned into text.<br><span class="gt">Done for you.</span></h1>
<p class="lede"><strong>About ${hours} hours of transcription a month for ${price}.</strong> Audio and video to text on our servers, with SRT and VTT subtitles and word timings, in more than 90 languages.</p>
<div class="ctas" style="justify-content:center">
<a class="btn primary" href="${transcriptionCheckout(VOICE_HOURS_PACK_URL, "hero-pack")}" data-ev="pack_click">Get the $1 one-time pack</a>
<a class="btn" href="#pricing">Compare monthly plans</a>
</div>
<p class="after">One payment with no renewal. About ${hoursPack} hours when used for full-hour jobs. Unused balance never expires.</p>
<p class="after">After Stripe confirms the payment, save your Pro code or connect it to a Glyphcall account.</p>
</div></section>

<section class="sec" id="output"><div class="wrap">
<h2>What you can export</h2>
<p>Download plain text for notes or an SRT or VTT file for captions. Here is an example of the subtitle format.</p>
<pre tabindex="0" aria-label="Example SRT subtitle"><code>1
00:00:00,000 --> 00:00:03,200
Thanks for joining. Let's start with the release schedule.</code></pre>
</div></section>

<section class="sec center" id="how"><div class="wrap">
<h2>Three steps, no account</h2>
<ol class="steps">
<li><strong>Pay by card</strong><span>Nothing to sign up for. Your payment is taken in one step.</span></li>
<li><strong>Come straight back</strong><span>You return to <a href="${VOICE_SITE}/transcribe">${esc(brand)} Voice</a> with Pro already switched on.</span></li>
<li><strong>Drop your file</strong><span>Get the transcript and subtitles back. Long recordings are split for you.</span></li>
</ol>
</div></section>

<section class="sec center" id="pricing"><div class="wrap">
<h2>Pick what fits</h2>
<p class="sub">Free stays free. Pay only when you want the work done for you.</p>
${offerLadder(prices, { brand, browserVoices: CONSOLE_VOICES.length, freeHref: `${VOICE_SITE}/studio#tts` })}
</div></section>

<section class="sec" id="compare"><div class="wrap">
<div class="center"><h2>Free and Transcribe Pro, side by side</h2></div>
${offerCompare(prices, BROWSER_TRANSCRIBE_LANGUAGES)}
</div></section>

<section class="sec" id="faq"><div class="wrap">
<div class="center"><h2>Questions</h2></div>
<div class="faq" style="margin-top:28px">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><div>${esc(a)}</div></details>`).join("")}</div>
<p class="small" style="margin-top:22px">For developers: the same account works from code. See the developer pages. <a href="/speech-to-text-api">Speech to text API</a> · <a href="/credits">all credit packs and plans</a> · <a href="${esc(PLAN_PORTAL_URL)}">manage or cancel a plan</a></p>
</div></section>

<section class="final"><h2>Drop a recording. <span class="gt">Get every word back.</span></h2><p>Get text and subtitles from your recording. The $1 pack has no renewal.</p><div class="ctas"><a class="btn primary" href="${transcriptionCheckout(VOICE_HOURS_PACK_URL, "final-pack")}" data-ev="pack_click">Get the $1 one-time pack</a><a class="btn" href="#pricing">Compare monthly plans</a></div></section>
</main>
<footer><div class="wrap"><p class="legal"><a href="/">Home</a> · <a href="/docs">Docs</a> · <a href="/pricing">Pricing</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/refunds">Refunds</a></p></div></footer></body></html>`;
}
