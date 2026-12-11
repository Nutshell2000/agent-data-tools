import { JOURNEY_LAYOUT } from "./home-layout";
// The Glyphcall pricing page (www /pricing). Every number on it is computed from the plan constants in credits.ts and
// the live transcription price, so a price change in code changes the page; nothing here is typed by hand.
import { HOSTED_LANGUAGES_TEXT, HOSTED_LANGUAGE_COUNT, HOSTED_VOICE_COUNT } from "./hosted-voices";
import { CREDIT_PACKS, PLAN_LADDER, PLAN_PORTAL_URL, SPEECH_CREDITS_PER_100, VOICE_HOURS_PACK_CREDITS, VOICE_HOURS_PACK_URL, pageReferenceForPage, speechCharacters } from "./credits";
import { LOGO, OFFER_CSS, STYLE } from "./site-style";
import { CONSOLE_VOICE_LANGS, CONSOLE_VOICES, STUDIO_SITE, VOICE_SITE } from "./voice-console";
import { LIMITS_SENTENCE, hoursFor, type VoicePrices } from "./voice-pro";

export const PRICING_PATH = "/pricing";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const n = (x: number) => x.toLocaleString("en-US");
const dollars = (cents: number) => `$${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}`;

/** A Stripe link tagged with where on this page it was clicked. The client_reference_id (a page_ reference)
 * lets /credits/claim attribute a purchase back to the marketing page that sold it. */
function checkout(url: string, placement: string): string {
  const link = new URL(url);
  link.searchParams.set("utm_source", "glyphcall");
  link.searchParams.set("utm_medium", "website");
  link.searchParams.set("utm_campaign", "pricing");
  link.searchParams.set("utm_content", placement);
  const reference = pageReferenceForPage(`/pricing/${placement}`);
  if (reference) link.searchParams.set("client_reference_id", reference);
  return esc(link.href);
}

/** What one balance buys: hours of server transcription, or characters of hosted voices (alternatives, not both). */
export const allowance = (credits: number, prices: VoicePrices) => ({ hours: hoursFor(credits, prices.long), characters: speechCharacters(credits) });

const TAGLINE: Record<string, string> = {
  starter: "For occasional jobs",
  creator: "For regular publishing",
  pro: "For steady production",
  scale: "For teams producing every week",
  business: "For studios producing every day",
};

/** ElevenLabs plans as read from elevenlabs.io/pricing on 27 Nov 2026 (regular price, billed yearly; their credits are about one character each). Exported so a test can refuse to ship a stale dated claim about a competitor. */
export const RIVAL_READ = "27 November 2026";
const RIVAL_TIERS: readonly { name: string; usd: number; credits: number }[] = [
  { name: "Starter", usd: 6, credits: 30_000 }, { name: "Creator", usd: 22, credits: 121_000 }, { name: "Pro", usd: 99, credits: 600_000 }, { name: "Scale", usd: 299, credits: 1_800_000 },
];
export function pricingPage(origin: string, prices: VoicePrices, brand = "Glyphcall"): string {
  const voices = CONSOLE_VOICES.length;
  const languages = CONSOLE_VOICE_LANGS.length;
  const pack = allowance(VOICE_HOURS_PACK_CREDITS, prices);
  const starter = PLAN_LADDER[0]!;
  const title = `${brand} pricing: free, $1 once, or from ${dollars(starter.usdCents)} a month`;
  const description = `Text to speech and transcription free in your browser, ${voices} voices in ${languages} languages. Pay for our servers: $1 once, or plans from ${dollars(starter.usdCents)} a month.`;

  const free = `<div class="tier"><h3>Free</h3><p class="for">The basics, on your own device. No account.</p><div class="p">$0<small> forever</small></div>
<ul><li>Text to speech: <b>${voices} voices in ${languages} languages</b>, up to 1,000 characters at a time</li><li>Transcripts up to 5 minutes, as text</li><li>MP3 and WAV downloads, no watermark</li><li>Your files never leave your device</li></ul>
<a class="btn" href="${VOICE_SITE}/studio" data-ev="free_start">Open Studio free</a></div>`;
  const once = `<div class="tier"><h3>One-time pack</h3><p class="for">Try the server tools once, with no subscription.</p><div class="p">$1<small> once</small></div>
<ul><li>About <b>${pack.hours} hours</b> of transcription, or about ${n(pack.characters)} characters of hosted voices</li><li>${esc(LIMITS_SENTENCE)}</li><li>Subtitles with word timings, in more than 90 languages</li><li>No renewal; the balance never expires</li></ul>
<a class="btn primary" href="${checkout(VOICE_HOURS_PACK_URL, "pricing-pack")}" data-ev="pack_click">Get the $1 pack</a><p class="fine">One payment by card through Stripe, or <a href="/credits/usdc" data-ev="usdc_click">pay with USDC on Base</a> from your own wallet.</p></div>`;
  const monthly = PLAN_LADDER.map((p, i) => {
    const a = allowance(p.credits, prices);

    return `<div class="tier"><h3>${esc(p.name)}</h3><p class="for">${esc(TAGLINE[p.id] ?? "")}</p><div class="p">${dollars(p.usdCents)}<small> / month</small></div>
<ul><li>About <b>${n(a.hours)} hours</b> of transcription a month</li><li><i>or</i> about <b>${n(a.characters)} characters</b> of hosted voices</li><li>Hosted voices in ${HOSTED_LANGUAGES_TEXT}: they start instantly, with no download</li><li>Summaries with action items</li><li>Unused balance carries over. Cancel any time.</li></ul>
<a class="btn${i === 0 ? " primary" : ""}" href="${checkout(p.url, `pricing-${p.id}`)}" data-ev="plan_click">Start ${esc(p.name)}</a></div>`;
  }).join("");

  const rows: [string, string, string][] = [
    ["Where the work is done", "On your own device", "Hosted voices and server transcription run on our servers; some Studio tools run on your device"],
    ["Account", "None", "None; you get a Pro code (an account is optional)"],
    ["Speed", "Depends on your device", "Hosted processing does not depend on your device; on-device tools do"],
    ["Longest text and recording", "1,000 characters of text, 5 minutes of audio", LIMITS_SENTENCE],
    ["Audiobooks, podcasts, clean audio", "Plans and the $1 pack", "Included"],
    ["Voices", `${voices} voices in ${languages} languages`, `The free voices, plus hosted voices in ${HOSTED_LANGUAGES_TEXT}`],
    ["Transcription languages", "Chosen in the tool", "More than 90, detected or chosen"],
    ["Subtitles", "Plans and the $1 pack", "SRT and VTT, with word timings"],
    ["Summaries with action items", "No", "Yes"],
    ["Your files", "Never leave your device", "Server jobs are sent for processing, not kept; on-device tools stay on your device"],
  ];
  // What a unit costs (28 Nov 2026). Every top seller publishes its per-unit price beside the plan allowances — a
  // buyer cannot compare 100,000 characters with 121,000 credits without it. Computed from the constants: one credit
  // is $0.001, hosted speech is SPEECH_CREDITS_PER_100 credits per 100 characters, and one /transcribe/long call reads
  // up to 60 minutes at its catalog price. The packs get cheaper per character the more you buy, so the range is
  // published honestly instead of a single flattering number.
  const packRates = [...CREDIT_PACKS].sort((a, b) => a.usdCents - b.usdCents).map((p) => ({ dollars: p.usdCents / 100, per1k: (p.usdCents / 100) / (speechCharacters(p.credits) / 1000) }));
  const bestPack = packRates[packRates.length - 1]!;
  const entryPack = packRates[0]!;
  const perCall = Number(prices.long.replace("$", ""));
  const planData = PLAN_LADDER.map((p) => ({ name: p.name, dollars: p.usdCents / 100, hours: allowance(p.credits, prices).hours, characters: allowance(p.credits, prices).characters }));
  const faq: [string, string][] = [
    ["What does one call cost?", `Hosted voices are about $${bestPack.per1k.toFixed(3)} per 1,000 characters on the $${bestPack.dollars} pack and $${entryPack.per1k.toFixed(3)} on the $1 pack and Starter. Transcription is ${prices.long} for one file of up to 60 minutes, whatever its length. Everything an agent or a script calls is listed per tool: 1 credit = $0.001, so $${entryPack.dollars} is 1,000 calls on a $0.001 tool.`],
    ["Is the free tier really free?", `Yes, for the basics: short text to speech and short transcripts run on your own device, with no account and no watermark. Audiobooks, podcasts, subtitle files, clean audio and longer jobs are part of a plan or the $1 pack.`],
    ["What does the $1 pack cover?", `About ${pack.hours} hours of server transcription when used for full-hour jobs, or about ${n(pack.characters)} characters of hosted voices. Both come from one balance, so using one leaves less of the other. The balance never expires and nothing renews.`],
    ["How do the monthly allowances work?", "Each plan adds a balance every month. You can spend it on transcription, on hosted voices or on both; the hours and characters shown are what the whole balance buys for one of them. Unused balance carries over to the next month."],
    ["Do I need an account?", "No. Pay by card and you come back with Pro switched on and a Pro code. Save the code, or connect it to a free Glyphcall account to use it on your other devices."],
    ["Can I cancel?", "Yes, any time, in Stripe's customer portal with the e-mail you paid with. Balance already added stays yours."],
    ["Which payment methods work?", "Card, Apple Pay, Google Pay and Link, through Stripe. We never see your card number. You can also pay with USDC on Base from your own wallet at glyphcall.com/credits/usdc: that buys a prepaid balance (from $1, it never expires), not a monthly plan, and the Pro code it gives works in Studio."],
    ["What happens to my recordings?", "Free work never leaves your device. Server jobs send the file to our servers for the job only; we do not keep it."],
  ];
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: `${brand} Studio`, description,
    offers: [
      { "@type": "Offer", name: "Free", price: "0.00", priceCurrency: "USD", url: `${VOICE_SITE}/studio` },
      { "@type": "Offer", name: "One-time pack", price: "1.00", priceCurrency: "USD", url: VOICE_HOURS_PACK_URL },
      ...PLAN_LADDER.map((p) => ({ "@type": "Offer", name: p.name, price: (p.usdCents / 100).toFixed(2), priceCurrency: "USD", url: p.url })),
    ],
  };
  const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const nav = `<a href="${VOICE_SITE}/studio#tts">Text to speech</a><a href="${VOICE_SITE}/transcribe">Transcribe</a><a href="${STUDIO_SITE}/audiobook">Audiobooks</a><a href="${PRICING_PATH}" aria-current="page">Pricing</a>`;
  const url = `${origin}${PRICING_PATH}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="theme-color" content="#ffffff"><link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(brand)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(origin)}/og-glyphcall.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="alternate icon" href="/favicon.ico">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script><script type="application/ld+json">${JSON.stringify(faqLd).replace(/</g, "\\u003c")}</script>
<style>${STYLE}${OFFER_CSS}${JOURNEY_LAYOUT}.scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}.ladder.five{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}.ladder.two{grid-template-columns:repeat(auto-fit,minmax(260px,1fr));max-width:760px;margin-inline:auto}.trust{display:flex;flex-wrap:wrap;gap:10px 22px;justify-content:center;list-style:none;padding:0;margin:26px 0 0;color:var(--muted);font-size:.95rem}.pricing-check-in{max-width:760px;margin:0 auto;padding:32px;border:1px solid var(--line);border-radius:24px;background:var(--card);text-align:center}.pricing-check-in h2{margin:4px 0 8px}.pricing-check-in>p:not(.small){color:var(--muted);max-width:52ch;margin:0 auto 18px}.pricing-check-in .ctas,.pricing-next{justify-content:center}.pricing-check-in #pricing-feedback-buttons[hidden],.pricing-next[hidden]{display:none}.pricing-next{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.pricing-check-in .small{min-height:1.5em;margin:12px 0 0}@media(max-width:620px){.pricing-check-in{padding:22px}}@media (max-width:720px){header.nav .wrap{flex-wrap:wrap;row-gap:8px;height:auto;padding-block:6px}header.nav .nav-cta{margin-left:auto}header.nav nav{display:none}header.nav .btn.sm{min-height:44px;display:inline-flex;align-items:center}}</style></head><body class="pricing-page">
<header class="nav"><div class="wrap"><div class="home"><a href="/" aria-hidden="true" tabindex="-1">${LOGO}</a><a class="brand" href="/">${esc(brand)}</a></div>
<nav aria-label="Main">${nav}</nav>
<div class="nav-cta"><a class="account-link" href="/account">Sign in</a><a class="btn sm primary" href="${VOICE_SITE}/studio" data-ev="free_start">Open Studio free</a><details class="menu"><summary aria-label="Menu">Menu</summary><div>${nav}<a href="/account">Sign in / Register</a></div></details></div></div></header>
<main>
<section class="hero"><div class="glow"></div><div class="grid-bg"></div><div class="wrap">
<span class="kicker">Pricing</span>
<h1>Start free on your device.<br><span class="gt">Upgrade when you need more.</span></h1>
<p class="lede">Short text to speech and transcripts run free on your device, with no account. For subtitle files, longer recordings, hosted voices or summaries, pay $1 once or pick a monthly plan.</p>
<div class="ctas" style="justify-content:center"><a class="btn primary" href="${VOICE_SITE}/studio" data-ev="free_start">Open Studio free</a><a class="btn" href="#monthly">Compare monthly plans</a></div>
</div></section>

<section class="sec center" id="start"><div class="wrap">
<h2>Free, or $1 to try the servers</h2>
<p class="sub">No subscription needed for either.</p>
<div class="ladder two">${free}${once}</div>
</div></section>

<section class="sec center" id="monthly"><div class="wrap">
<h2>Monthly plans</h2>
<p class="sub">One balance for transcription and hosted voices. The free tools stay free on every plan.</p>
<div class="ladder five">${monthly}</div>
<ul class="trust"><li>Secure checkout by Stripe</li><li>No account required</li><li>Cancel any time</li><li>Unused balance carries over</li></ul>
<p class="fine" style="text-align:center;margin-top:14px">Already paid? <a href="/account">Sign in</a> or <a href="${esc(PLAN_PORTAL_URL)}">manage your plan</a>.</p>
</div></section>

<section class="sec" id="rates"><div class="wrap">
<div class="center"><h2>What a unit costs</h2><p class="sub">One balance pays for every tool, and each thing has its own unit price — so you can compare us with anyone before you pick a plan.</p></div>
<div class="scroll" tabindex="0" role="region" aria-label="Unit prices"><table class="cmp"><tr><th scope="col">What</th><th scope="col">Unit price</th><th scope="col">In practice</th></tr>
<tr><td>Hosted voices (${HOSTED_VOICE_COUNT} voices, ${HOSTED_LANGUAGE_COUNT} languages)</td><td>$${bestPack.per1k.toFixed(3)} to $${entryPack.per1k.toFixed(3)} per 1,000 characters</td><td>the bigger the pack, the cheaper the character</td></tr>
<tr><td>Transcription</td><td>${esc(prices.long)} per file of up to 60 minutes</td><td>a 3-minute clip and an hour-long meeting cost the same one call</td></tr>
<tr><td>Every other tool, from code</td><td>1 credit = $0.001</td><td>$${entryPack.dollars} is 1,000 calls on a $0.001 tool</td></tr>
<tr><td>Free tools on your device</td><td>$0</td><td>no account, nothing uploaded</td></tr>
</table></div>
<div class="center" style="margin-top:34px"><h2>Which plan covers your month?</h2><p class="sub">Estimate your monthly use. Both tools share one balance; short files and request rounding can use more than this estimate.</p></div>
<form class="calc" onsubmit="return false"><label>Hours of audio to transcribe a month<input id="c-h" type="number" min="0" inputmode="numeric" placeholder="0" aria-label="Hours of audio a month"></label><label>Characters of hosted voices a month<input id="c-c" type="number" min="0" inputmode="numeric" placeholder="0" aria-label="Characters a month"></label></form>
<p id="c-out" class="sub" role="status" aria-live="polite">Free covers 1,000 characters of text and 5 minutes of audio on your own device. Anything longer is a server job.</p>
<p class="fine" style="text-align:center">Runs in this page; nothing is sent anywhere. Every plan carries its unused balance into the next month.</p>
</div></section>
<script id="plans" type="application/json">${JSON.stringify(planData)}</script>
<script>
(function(){var P=JSON.parse(document.getElementById('plans').textContent),h=document.getElementById('c-h'),c=document.getElementById('c-c'),o=document.getElementById('c-out');function pick(){var H=Math.max(0,+h.value||0),C=Math.max(0,+c.value||0);if(!H&&!C){o.textContent='Free covers 1,000 characters of text and 5 minutes of audio on your own device. Anything longer is a server job.';return;}var s=null;for(var i=0;i<P.length;i++)if(H/P[i].hours+C/P[i].characters<=1){s=P[i];break;}if(s)o.textContent=s.name+' may cover this mix for $'+s.dollars+' a month. Short files and request rounding can cost more.';else o.textContent='That is more than any monthly plan covers. Pay once with the packs above (they never expire), or write to us and we will size one.';}h.addEventListener('input',pick);c.addEventListener('input',pick);})();
</script>

<section class="sec" id="pricing-check-in"><div class="wrap"><aside class="pricing-check-in" aria-labelledby="pricing-check-in-title">
<span class="kicker">Quick check-in</span><h2 id="pricing-check-in-title">Did you find a plan that fits?</h2>
<p>One tap helps us make the choice clearer. We do not collect a comment or contact details here.</p>
<div class="ctas" id="pricing-feedback-buttons" role="group" aria-label="Pricing feedback"><button class="btn primary" id="pricing-fit-yes" type="button" data-ev="pricing_fit_yes">Yes, I found one</button><button class="btn" id="pricing-fit-no" type="button" data-ev="pricing_fit_no">Not yet</button></div>
<p class="small" id="pricing-check-in-response" role="status" aria-live="polite"></p>
<div class="pricing-next" id="pricing-fit-next" hidden><a class="btn primary" href="${VOICE_SITE}/studio" data-ev="pricing_try_free">Try Studio free</a></div>
<div class="pricing-next" id="pricing-fit-help" hidden><a class="btn" href="#rates" data-ev="pricing_calculator">Use the plan calculator</a><a class="btn" href="/contact" data-ev="pricing_contact">Ask us a question</a></div>
</aside></div></section>
<script id="pricing-check-in-script">(function(){var yes=document.getElementById('pricing-fit-yes'),no=document.getElementById('pricing-fit-no'),buttons=document.getElementById('pricing-feedback-buttons'),out=document.getElementById('pricing-check-in-response'),next=document.getElementById('pricing-fit-next'),help=document.getElementById('pricing-fit-help'),answered=false;function respond(found){if(answered)return;answered=true;yes.disabled=true;no.disabled=true;buttons.hidden=true;if(found){out.textContent='Thanks—that helps us make pricing clearer.';next.hidden=false;help.hidden=true;}else{out.textContent='Thanks. Let’s find a clearer fit.';help.hidden=false;next.hidden=true;}}yes.addEventListener('click',function(){respond(true);});no.addEventListener('click',function(){respond(false);});})();</script>

<section class="sec" id="rival"><div class="wrap">
<div class="center"><h2>Compared with ElevenLabs</h2><p class="sub">Their plans as we read them on ${RIVAL_READ}, billed yearly at the regular price. Allowances are hosted text to speech in characters (their credits are about one character each).</p></div>
<div class="scroll" tabindex="0" role="region" aria-label="Price comparison"><table class="cmp"><tr><th scope="col">Plan</th><th scope="col">ElevenLabs</th><th scope="col">${esc(brand)}</th></tr>${RIVAL_TIERS.map((r) => { const o = PLAN_LADDER.find((p) => p.name === r.name); return o ? `<tr><th scope="row">${esc(r.name)}</th><td>${dollars(r.usd * 100)} a month<br><small>${n(r.credits)} characters</small></td><td><b>${dollars(o.usdCents)} a month</b><br><small>${n(speechCharacters(o.credits))} characters</small></td></tr>` : ""; }).join("")}</table></div>
<p class="fine" style="text-align:center;margin-top:12px">We do not offer voice cloning, dubbing in all their languages, sound effects or music today. Check their pricing page for the current figures.</p>
</div></section>

<section class="sec" id="compare"><div class="wrap">
<div class="center"><h2>Free and paid, side by side</h2></div>
<div class="scroll" tabindex="0" role="region" aria-label="Comparison table"><table class="cmp"><tr><th scope="col"><span class="sr">Feature</span></th><th>Free</th><th>$1 pack or a plan</th></tr>${rows.map(([w, a, b]) => `<tr><td>${esc(w)}</td><td>${esc(a)}</td><td class="yes">${esc(b)}</td></tr>`).join("")}</table></div>
</div></section>

<section class="sec" id="faq"><div class="wrap">
<div class="center"><h2>Questions</h2></div>
<div class="faq" style="margin-top:28px">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><div>${esc(a)}</div></details>`).join("")}</div>
<p class="small" style="margin-top:22px">Building an app? <a href="/credits">See API pricing</a>.</p>
</div></section>

<section class="final"><h2>Make your first recording. <span class="gt">It's free.</span></h2><p>No account, no card. Upgrade when you need more tools or hosted processing.</p><div class="ctas"><a class="btn primary" href="${VOICE_SITE}/studio" data-ev="free_start">Open Studio free</a><a class="btn" href="${checkout(VOICE_HOURS_PACK_URL, "pricing-final-pack")}" data-ev="pack_click">Get the $1 pack</a></div></section>
</main>
<footer><div class="wrap"><p class="legal"><a href="/">Home</a> · <a href="${PRICING_PATH}">Pricing</a> · <a href="/alternatives/elevenlabs">ElevenLabs alternative</a> · <a href="${VOICE_SITE}/how-to/">How-to guides</a> · <a href="/contact">Contact</a> · <a href="${VOICE_SITE}/terms">Terms</a> · <a href="${VOICE_SITE}/privacy">Privacy</a> · <a href="${VOICE_SITE}/refunds">Refunds</a></p></div></footer></body></html>`;
}
