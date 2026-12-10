// Privacy policy, terms and support pages. Plain statements of what the service actually stores and does;
// update them whenever logging, storage or payment handling changes.
import { HOSTED_LANGUAGES_TEXT, HOSTED_LANGUAGE_COUNT, HOSTED_VOICE_COUNT } from "./hosted-voices";
import { FREE_CALLS_PER_CALLER, FREE_NOT_FOR, FREE_REST_PAID, FREE_TOOLS_KIND } from "./free-calls";
import { Hono } from "hono";
import type { Env } from "./env";
import { SERVICE_NAME, SUPPORT_EMAIL } from "../endpoints";
import { PLAN_LADDER, PLAN_PORTAL_URL, VOICE_HOURS_PACK_CREDITS, WEB_PLANS } from "./credits";
import { CONSOLE_VOICE_LANGS, CONSOLE_VOICES, VOICE_SITE } from "./voice-console";
import { hoursFor, voicePrices } from "./voice-pro";
import { FREE_KEY_LINK_HOURS } from "./free-keys";
import { FREE_HTTP_CALLS_PER_CALLER } from "./free-calls";
import { CHANGELOG } from "../data/changelog.generated";
import { publicBrand } from "./public-brand";
import { seoTitle } from "./seo-text";

const UPDATED = "23 November 2026";
/** The Glyphcall About, FAQ and Contact pages were rewritten on this day (the tool-catalog legal pages keep UPDATED). */
const GLYPHCALL_UPDATED = "26 November 2026";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

// Each legal page names its one address on the product host, so search engines index one copy (21 Nov 2026).
const LEGAL_PATHS: Record<string, string> = { "Privacy policy": "/privacy", "Terms of service": "/terms", Support: "/support", Contact: "/contact", Refunds: "/refunds", "Frequently asked questions": "/faq", About: "/about", Changelog: "/changelog" };
const LEGAL_DESCRIPTIONS: Record<string, string> = { "Privacy policy": "What Glyphcall stores, for how long and why: hashed addresses, payment receipts and optional accounts.", "Terms of service": "The terms for Glyphcall tools, keys and credits: prepaid, delivered at once, failed calls cost nothing.", Refunds: "Glyphcall purchases are delivered at once and are final; a purchase that was not delivered is put right.", "Frequently asked questions": "Answers about Glyphcall: what is free, plans and pricing, privacy, cancelling and refunds, and the API.", Contact: "Contact Glyphcall support for payment help, failed calls, security reports, bugs and feature requests.", Support: "Get help with Glyphcall: failed paid calls, card credits, bugs and feature requests, answered within two working days.", About: "What Glyphcall is: free voice and transcription tools in your browser, paid server tools, and the API behind them.", Changelog: "Every Glyphcall release, dated: new tools, price changes, fixes and deploys, newest first." };
function page(title: string, body: string, glyphcallPage = false, ownDescription?: string) {
  const path = Object.hasOwn(LEGAL_PATHS, title) ? LEGAL_PATHS[title] : "";
  const description = ownDescription ?? (Object.hasOwn(LEGAL_DESCRIPTIONS, title) ? LEGAL_DESCRIPTIONS[title] : `Glyphcall: ${title}.`);
  const contact = title === "Contact";
  const consumer = contact || glyphcallPage;
  const footerBrand = consumer ? "Glyphcall is a SpellzCode service" : "GlyphTools is a SpellzCode service";
  const styles = contact ? `
    :root{color-scheme:light;--ink:#16161d;--muted:#55555f;--line:#e7e3dc;--paper:#fbfaf7;--teal:#0f766e;--indigo:#4f46e5;--grad:linear-gradient(100deg,var(--indigo),var(--teal))}
    *{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
    a{color:var(--teal);text-underline-offset:3px}header.site{height:76px;padding:0 max(24px,calc((100vw - 1240px)/2));display:flex;align-items:center;gap:32px;border-bottom:1px solid var(--line);background:rgba(251,250,247,.96)}
    .brand{display:inline-flex;align-items:center;gap:10px;color:var(--ink);font-size:20px;font-weight:750;text-decoration:none;white-space:nowrap}.brand-mark{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:var(--grad);color:white;font-size:18px}
    header.site nav{display:flex;align-items:center;gap:24px;margin-left:auto}header.site nav a{color:#55555f;text-decoration:none;font-weight:550;white-space:nowrap}.header-cta{display:inline-flex;padding:12px 22px;border-radius:999px;background:var(--ink);color:white!important;font-weight:700!important;box-shadow:0 7px 18px #16161d20}
    main.contact{max-width:1060px;margin:0 auto;padding:72px 24px 64px}.eyebrow{margin:0 0 12px;color:var(--indigo);font-size:13px;font-weight:750;letter-spacing:.08em;text-transform:uppercase}
    h1{max-width:760px;margin:0;font-size:clamp(38px,6vw,64px);line-height:1.04;letter-spacing:-.04em}p.lead{max-width:700px;margin:18px 0 34px;color:var(--muted);font-size:19px;line-height:1.65}
    .contact-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(260px,.9fr);gap:18px}.contact-card{padding:26px;border:1px solid var(--line);border-radius:22px;background:#fff;box-shadow:0 8px 24px #16161d09}.contact-card h2{margin:0 0 14px;font-size:20px;line-height:1.3}.support-link{display:inline-flex;max-width:100%;padding:14px 18px;border-radius:14px;background:#f1f0ff;color:#4338ca;font-size:18px;font-weight:700;overflow-wrap:anywhere}.response-note{margin:12px 0 0;color:var(--muted);font-size:14px}
    .contact-list{display:grid;gap:14px;margin:0;padding:0;list-style:none}.contact-list li{padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:#fff}.contact-list strong{display:block;margin-bottom:3px}.contact-list code{font-size:.9em;overflow-wrap:anywhere}.contact-footer{max-width:1060px;margin:0 auto;padding:0 24px 40px;color:var(--muted);font-size:13px}.contact-footer small{line-height:1.9}.contact-footer a{color:var(--teal)}
    /* The same measured thumb rule the plain legal pages got (1 Dec 2026): this page's own stylesheet meant
       the brand link measured 38px, the header links 26px, the prose links 19px and the footer 17px. */
    header.site .brand{min-height:44px}header.site nav a,main.contact a:not(.support-link),.contact-footer a{display:inline-flex;align-items:center;min-height:44px;vertical-align:baseline}
    @media(max-width:700px){header.site{height:auto;min-height:68px;padding:12px 16px;flex-wrap:wrap;gap:8px}.brand{font-size:18px}.brand-mark{width:34px;height:34px}header.site nav{order:2;flex:1 0 100%;gap:18px;overflow-x:auto;padding:5px 0;scrollbar-width:none}header.site nav::-webkit-scrollbar{display:none}.header-cta{margin-left:auto;padding:9px 16px}main.contact{padding:42px 16px 40px}.contact-grid{grid-template-columns:1fr}.contact-card{padding:20px}.contact-footer{padding:0 16px 28px}p.lead{font-size:17px}}
  ` : `body{font:16px/1.6 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 16px;color:#1b1b1b;background:#fff}h1{font-size:1.6rem}h2{font-size:1.15rem;margin-top:1.6rem}a{color:#1f7a4d}code{background:#f2f2f2;padding:.1rem .3rem;border-radius:4px}
    /* These pages carry their own stylesheet, so the shared site-style.ts thumb rule never reached them:
       measured 1 Dec 2026, every link here was a 17-21px tap target on every device. The same fix the
       shared pages got - inline-flex keeps the underline and the line box, min-height only grows the hit
       area, never the visual size. There is no link catalogue on a legal page, so every link qualifies. */
    main a,footer a{display:inline-flex;align-items:center;min-height:44px;vertical-align:baseline}
    @media (prefers-color-scheme:dark){body{background:#151515;color:#eee}a{color:#6fd3a0}code{background:#262626}}`;
  const header = contact ? `<header class="site"><a class="brand" href="/" aria-label="Glyphcall home"><span class="brand-mark" aria-hidden="true">G</span>Glyphcall</a><nav aria-label="Main navigation"><a href="/pricing">Pricing</a><a href="https://voice.glyphcall.com/">Create</a><a href="https://voice.glyphcall.com/how-to/">Guides</a></nav><a class="header-cta" href="https://voice.glyphcall.com/studio">Open Studio</a></header>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Glyphcall</title><meta name="description" content="${esc(description)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Glyphcall"><meta property="og:title" content="${esc(title)} | Glyphcall"><meta property="og:description" content="${esc(description)}">${path ? `<meta property="og:url" content="https://glyphcall.com${path}"><link rel="canonical" href="https://glyphcall.com${path}">` : ""}<link rel="icon" href="/favicon.svg" type="image/svg+xml"><style>${styles}</style></head><body>${header}${contact ? body : `<main>${body}</main>`}<footer><p class="${contact ? "contact-footer" : ""}"><small>${consumer ? `Last updated ${GLYPHCALL_UPDATED}. <a href="/">${footerBrand}</a> · <a href="/about">About</a> · <a href="/pricing">Pricing</a> · <a href="${VOICE_SITE}/terms">Terms</a> · <a href="${VOICE_SITE}/privacy">Privacy</a> · <a href="${VOICE_SITE}/refunds">Refunds</a> · <a href="/faq">FAQ</a> · <a href="/contact">Contact</a>` : `Last updated ${UPDATED}. <a href="/">${footerBrand}</a> · <a href="/about">About</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/refunds">Refunds</a> · <a href="/faq">FAQ</a> · <a href="/contact">Contact</a> · <a href="/support">Support</a> · <a href="/status">Status</a> · <a href="/changelog">Changelog</a>`}</small></p></footer></body></html>`;
}

/** One line for the footers of the other public pages (tool pages, guides, the browser 402 page). */
export const COMPANY_FOOTER = `<a href="/about">A SpellzCode service</a> · <a href="/status">Reliability</a> · <a href="/changelog">Changelog</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/refunds">Refunds</a> · <a href="/faq">FAQ</a> · <a href="/contact">Contact</a>`;

const mail = `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`;

export const PRIVACY_HTML = page("Privacy policy", `<h1>Privacy policy</h1>
<p>GlyphTools is operated by SpellzCode in Sweden. This page says what the service stores when you or your agent use it. Contact: ${mail}.</p>
<h2>What we store</h2>
<ul>
<li><strong>Request counts.</strong> Per tool and per day: how many calls were quoted, paid, free, failed or paid with credits. No inputs or outputs are stored in these counts.</li>
<li><strong>Request processing logs.</strong> Our host, Cloudflare, records request logs (including IP address, user agent, URL and timing) for operations and debugging, kept for Cloudflare's standard retention period. Tool inputs passed in the URL appear in those logs.</li>
<li><strong>Visit counts without cookies.</strong> Counted events, with no cookie, no identifier and no address in them: an event name and the page path (never its query string); the family of the site a visit came from (for example "google" or "direct", never the full referring address); the kind of software that asked (for example "browser", never the full user agent); the country Cloudflare reports for the request; and a campaign tag if the page address carried one. For AI crawlers that name themselves we count which crawler read which page per day, and for an app that connects over MCP the name of the software and the tag in its connection address. A page opened with a campaign tag passes that tag to its Stripe payment links, so a purchase can be attributed to the campaign; it names no person.</li>
<li><strong>Your language choice.</strong> Only when you pick a language in the language bar or the language menu, your browser keeps one cookie, <code>gc_lang</code>, holding that choice and nothing else (for example "es"), for one year, so the front page opens in that language next time. It is a preference only: it carries no identifier, is not counted or logged by us, and is not used for tracking or advertising. You can delete it in your browser at any time; the site then shows English again, with a one-tap offer of your browser's language.</li>
<li><strong>Glyphcall accounts (optional).</strong> If you sign in, we keep a keyed one-way hash of your email to find your account and an encrypted copy so the account page can show it back to you. We send one-time sign-in codes only when requested; each code expires after 10 minutes, and rate-limit hashes/counts expire within an hour. If you add a passkey, we store its public credential ID and public key (never the private key held by your device), plus its use counter. A random, opaque session cookie is held by your browser for up to 30 days; the server stores only its hash. If you connect a Pro code, we keep its one-way hash and an encrypted copy of the key in your account so you can retrieve it after signing in on another device. Delete your account from its page to remove the email, passkeys, sessions and these links; the paid credit record remains, but is no longer attached to the account.</li>
<li><strong>Uploaded PDF files.</strong> A PDF you send in a request body is read in memory to answer that one request and then dropped. It is not written to any store, cache or log, and it is not fetched again. A payment quote for an upload names the file by a one-way hash, never by its content.</li>
<li><strong>Free calls.</strong> A one-way hash of your IP address and a count of free calls used. The IP address itself is not stored for this.</li>
<li><strong>Crypto payments (x402).</strong> For each settled payment: the paying wallet address, amount, network, transaction reference and tool. Blockchain payments are public by nature.</li>
<li><strong>Agent memory.</strong> What you save with the memory tools (/memory/set), under a one-way hash of the namespace you choose, until it expires (at most 30 days) or you delete it with /memory/delete. Anyone who knows a namespace can read it.</li>
<li><strong>Card credits.</strong> A one-way hash of your API key with its balance and purchase history, and the Stripe Checkout or payment reference that created it. The key itself is kept with that reference only so that reopening your claim link shows the same key. Card details are handled by Stripe and never reach us.</li>
<li><strong>Free keys by e-mail.</strong> When you ask for a free key we send one message with a link to the address you give. We keep a one-way hash of that address, so one address gets one key, with the key's hash, its count of free calls this month, and the key itself so that reopening your link shows the same key. The address itself is not stored and is not used for anything else, with one exception that you choose: the form has a box, unticked unless you tick it, to be e-mailed about new tools and price changes (at most monthly). If you tick it and then open the link in the message, we store that address with the time you agreed, and use it only for those messages. If you do not tick it nothing is stored, and an address whose link is never opened is not kept: until the link is opened it exists only in a form that the link itself is needed to read, and that is deleted when the link expires after ${FREE_KEY_LINK_HOURS} hours. To be removed, write to ${mail} from that address and we delete it. A hash of your IP address and a count are kept for two days to limit sign-ups.</li>
<li><strong>Free voice test keys and the free transcription trial.</strong> Neither is offered at present, so nothing is collected for them. While one is offered and you ask for it (POST /keys/voice-test, POST /credits/trial), no e-mail address is asked for. We keep a one-way hash of your network address (for IPv6, of its /64 prefix) with a count for up to two days, so one address gets one test key and one free trial file a day, and a one-way hash of the key with its count of calls until the key expires. The address and the key themselves are not stored. Audio and text sent with such a key are handled as with any other key.</li>
<li><strong>Sign-in from apps (OAuth, for example ChatGPT).</strong> The app's registration (its name and redirect addresses) and one-way hashes of the access and refresh tokens issued to it, linked to your account. Tokens stop working when they expire.</li>
</ul>
<h2>Why we keep it</h2>
<p>Only to run the service: to answer and bill tool calls, to count and limit free calls, to keep a payment and credit record, to sign apps in, and to find and fix failures. Nothing is used for advertising or profiling.</p>
<h2>How long we keep it</h2>
<ul>
<li>Request logs: Cloudflare's standard retention (days, not months).</li>
<li>Agent memory: until you delete it, at most 30 days.</li>
<li>Account sessions: up to 30 days or until sign-out/deletion. One-time sign-in codes: at most 10 minutes; rate-limit records: at most one hour. Account email and passkey records: until you delete the account.</li>
<li>Request counts, free-call counts, payment and card-credit records: while the service runs, because they are the accounting record. You can ask us to delete card-credit records (see below).</li>
</ul>
<h2>What we do not do</h2>
<ul>
<li>We do not sell or share data with advertisers, and we do not track you across other sites. The pages set no tracking cookies. The language cookie is optional; the account session cookie is set only if you sign in and is needed to keep you signed in.</li>
<li>We do not keep the content you ask a tool to read or compute, beyond the request logs above and what you save with the memory tools.</li>
<li>Tools that read the web fetch the public URL you give them; that site sees a request from our servers.</li>
</ul>
<h2>Third parties</h2>
<p>Cloudflare (hosting, and the AI models behind the AI tools: the text you send to an AI tool is processed by Cloudflare Workers AI to produce the answer), Brave (the query you send to the web and news search tools), Stripe (card payments), Coinbase Developer Platform (x402 payment settlement), and the public data sources each tool names in its description. They receive only what is needed to answer that call.</p>
<h2>Hosted pages</h2>
<p>HTML published through /page/publish is stored for the number of days the publisher chose (at most 7) and then deleted; its text is sent to the moderation model before storage. We keep no record of who published a page beyond the payment receipt.</p>
<h2>Your choices</h2>
<p>To ask what we hold about an API key or wallet, or to have card-credit records deleted (this ends the key's balance), write to ${mail}.</p>`);

export const TERMS_HTML = page("Terms of service", `<h1>Terms of service</h1>
<p>These terms cover use of GlyphTools (the API, the MCP servers and this website), operated by SpellzCode in Sweden.</p>
<h2>The service</h2>
<ul>
<li>Each tool returns data from public sources or from computation, as described in its listing. Data can be incomplete, delayed or wrong; check anything important before relying on it.</li>
<li>Screening, risk and compliance tools (for example sanctions or counterparty checks) give information, not legal, financial or compliance advice, and do not replace your own obligations.</li>
<li>The service is provided as is, without warranties, and we may change, pause or remove tools. Per-tool reliability is published at <a href="/status">/status</a>.</li>
</ul>
<h2>Prices and payment</h2>
<ul>
<li>Each tool's price is shown in its listing and in its payment request. You pay only for successful calls; failed calls are not charged.</li>
<li>Every caller gets a small number of free calls; we may change or end free calls.</li>
<li>Card credits: 1 credit = $0.001. Credits do not expire. Your key and credits are delivered at once after payment. At checkout you ask for immediate delivery and give up the 14-day right of withdrawal, so a purchase is final. If you paid and did not receive a working key or the credits, write to ${mail} and we will deliver them or return the payment.</li>${WEB_PLANS.length ? `
<li>Monthly plan: a card payment through Stripe that repeats every month until you cancel it. Each successful payment adds the plan's credits to your key; they are ordinary credits under the line above. You can cancel at any time at <a href="${esc(PLAN_PORTAL_URL)}">Stripe's customer page</a> (it asks for the e-mail you paid with); cancelling stops future payments and leaves the credits you already have. A payment that fails adds nothing.</li>` : ""}
<li>Crypto payments are final once settled on chain, except where a call failed after payment, which you can report to ${mail}.</li>
</ul>
<h2>Acceptable use</h2>
<ul>
<li>Do not use the service for anything unlawful, to harm others, or to overload it. Keep your API key private; anyone with it can spend its credits.</li>
<li>We may block keys or traffic that break these terms.</li>
</ul>
<h2>Hosted pages (/page/publish)</h2>
<ul>
<li>A page you publish is your content: you must have the right to publish it, and it must not be unlawful, deceptive, infringing, sexual, hateful or harmful. Pages are sanitised (no scripts, styles, frames or forms), screened by automated moderation, marked noindex, and expire after at most 7 days.</li>
<li>We may remove a page at any time without refund if it breaks these terms, and we remove pages on a reasoned request to ${mail}. Pages carry no warranty of availability.</li>
</ul>
<h2>Liability</h2>
<p>To the extent the law allows, our total liability for any claim is limited to what you paid us in the 30 days before it arose.</p>
<h2>Contact</h2><p>${mail}</p>`);

export const SUPPORT_HTML = page("Support", `<h1>Support</h1>
<p>Email ${mail}. We answer within one to two working days.</p>
<ul>
<li><strong>A paid call failed or returned bad data:</strong> include the <code>X-Request-ID</code> response header (or the MCP result's <code>requestId</code>), the tool and the approximate time (UTC).</li>
<li><strong>Card credits:</strong> include the email used at checkout. Do not send your full API key; the first 8 characters are enough.</li>
<li><strong>Bugs and feature requests:</strong> also welcome through the <a href="https://tools.funwords.eu/contact">contact page</a> (never send keys).</li>
</ul>
<p>Buying and using tools: <a href="/credits">pay by card</a>, <a href="/llms.txt">llms.txt</a>, <a href="/openapi.json">OpenAPI</a>.</p>`);

/** /contact: how to reach a person, and what to include so we can help. */
export const CONTACT_HTML = page("Contact", `<main class="contact">
<p class="eyebrow">Glyphcall support</p><h1>We’re here to help.</h1>
<p class="lead">Glyphcall is a voice creation service operated by SpellzCode in Sweden. Tell us what happened and we’ll point you in the right direction.</p>
<div class="contact-grid">
<section class="contact-card" aria-labelledby="contact-support"><h2 id="contact-support">Contact support</h2><a class="support-link" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a><p class="response-note">We usually reply within one to two working days.</p><p>For company, seller and payment details, see <a href="/about">About Glyphcall</a>. Learn how we handle data in our <a href="/privacy">Privacy policy</a>.</p></section>
<section class="contact-card" aria-labelledby="contact-security"><h2 id="contact-security">Report a security issue</h2><p>Use “security” in your email subject. See our <a href="/.well-known/security.txt">security contact details</a> and <a href="/about#security">security policy</a>.</p></section>
<section class="contact-card" aria-labelledby="contact-payment"><h2 id="contact-payment">Payment or failed call?</h2><ul class="contact-list"><li><strong>Paid call failed</strong>Include the <code>X-Request-ID</code> response header (or MCP <code>requestId</code>), tool name and approximate time in UTC. Failed calls are not charged.</li><li><strong>Card or credit issue</strong>Include the checkout email or first 8 characters of your key. Never send a full key, payment signature or card details. See <a href="/refunds">refunds</a>.</li></ul></section>
<section class="contact-card" aria-labelledby="contact-feedback"><h2 id="contact-feedback">Bugs and ideas</h2><p>Send feedback by email or use the <a href="https://tools.funwords.eu/contact">contact page</a>. Never post keys or private information there.</p></section>
</div></main>`);

/** /refunds: the card-credit rule already in the terms, stated plainly for a buyer. */
export const REFUNDS_HTML = page("Refunds", `<h1>Refunds and credits</h1>
<p>If a tool fails it is not charged; if you were charged for a call that did not deliver, write to ${mail} with the request ID and time (UTC) and we will put it right.</p>
<h2>Card credits</h2>
<ul>
<li>1 credit = $0.001. Credits do not expire.</li>
<li><strong>Purchases are final.</strong> Your key and credits are delivered at once after payment. At checkout you ask for immediate delivery and give up the 14-day right of withdrawal, so a purchase is final.</li>
<li><strong>If something was not delivered</strong> (you paid and did not receive a working key or the credits), write to ${mail} with the e-mail used at checkout or the first 8 characters of the key. We will deliver it or return the payment.</li>
<li><strong>A failed call costs nothing:</strong> credits are taken only for a call that delivered its result.</li>
<li>A monthly plan can be cancelled any time at <a href="${esc(PLAN_PORTAL_URL)}">Stripe's customer page</a>; cancelling stops future payments and leaves credits you already have.</li>
</ul>
<h2>Crypto payments</h2>
<p>On-chain x402 and MPP payments are final once settled, except where a call failed after payment — report that to ${mail} with the transaction reference. Network fees are not refundable.</p>
<p>See <a href="/faq">FAQ</a>, <a href="/terms">Terms</a> or <a href="/contact">Contact</a>.</p>`);

/** /faq: short answers a buyer asks before paying, using only facts already on the service. */
export const FAQ_HTML = page("Frequently asked questions", `<h1>Frequently asked questions</h1>
<h2>How do I pay?</h2>
<p>Per call in USDC over x402 or MPP from a wallet, or with prepaid card credits from <a href="/credits">/credits</a>. A card key is sent as <code>Authorization: Bearer adt_…</code> or as <code>api_key=adt_…</code> in the URL.</p>
<h2>Can I try it first?</h2>
<p>Plain HTTP requests get ${FREE_HTTP_CALLS_PER_CALLER} free successful calls per caller with <code>trial=1</code>; an MCP client gets ${FREE_CALLS_PER_CALLER}. They run ${FREE_TOOLS_KIND}: ${FREE_NOT_FOR}. ${FREE_REST_PAID} Failed calls do not count and are never charged.</p>
<h2>What does a call cost?</h2>
<p>Every tool lists its price in its description, OpenAPI entry and payment request. Most are $0.01 or less. Card credits are 1 credit = $0.001, so $1 buys 1,000 credits. See <a href="/llms.txt">llms.txt</a> or <a href="/openapi.json">OpenAPI</a>.</p>
<h2>What if a call fails?</h2>
<p>You are not charged. Seven-day per-tool success rates are public at <a href="/status">/status</a>. Include the request ID when you <a href="/contact">contact us</a>.</p>
<h2>Can I get a refund?</h2>
<p>Card purchases are delivered at once and are final: at checkout you ask for immediate delivery and give up the 14-day right of withdrawal. If you paid and did not receive a working key or the credits, write to us and we will deliver them or return the payment. Settled crypto payments are final. Details on <a href="/refunds">Refunds</a>.</p>
<h2>Do you keep my data or card details?</h2>
<p>Card details go straight to Stripe and never reach us. What we store, and how to ask for deletion, is in <a href="/privacy">Privacy</a>.</p>`);

// Seller details. Registration details (legal form, organisation number, address) are added here only on the
// owner's word once the registration is complete; until then this page says so and names no person.
export const ABOUT_HTML = page("About", `<h1>About</h1>
<p>GlyphTools is a service of <strong>SpellzCode</strong>, a small software business in Sweden. It sells pay-per-call data, web, chain and AI tools to AI agents over HTTP and MCP, paid per call in USDC (x402, MPP) or with prepaid card credits.</p>
<h2>The seller</h2>
<ul>
<li>Name: SpellzCode, Sweden.</li>
<li>Company registration: in progress. The registration details will be listed on this page when it is complete.</li>
<li>Contact: ${mail}. We answer within one to two working days.</li>
</ul>
<h2>Payments</h2>
<ul>
<li>Every tool's price is in its listing and its payment request; failed calls are not charged (<a href="/terms">terms</a>).</li>
<li>The wallets that receive payments are declared at <a href="/.well-known/paycheck.json">/.well-known/paycheck.json</a>, including earlier ones that are still ours. A request to pay any other address does not come from us.</li>
<li>Card payments and prepaid credits are handled by Stripe.</li>
</ul>
<h2>Reliability</h2>
<p>Per-tool success rates for the last seven days, by day, are public at <a href="/status">/status</a>. We do not offer a contractual uptime guarantee. Every change to the service is listed in the <a href="/changelog">changelog</a>.</p>
<h2 id="security">Security</h2>
<p>Report a vulnerability to ${mail} with "security" in the subject; please do not test against other people's keys or data. Our contact details for researchers are also in <a href="/.well-known/security.txt">security.txt</a>.</p>
<h2>Data sources</h2>
<p>Each tool names its sources in its description. Sources whose licences ask for attribution include Wikipedia (CC BY-SA 4.0), Wikidata (CC0), World Bank Open Data (CC BY 4.0), arXiv (thanks to arXiv for use of its open access interoperability) and Alternative.me's Crypto Fear and Greed Index. AI tools run on Cloudflare Workers AI.</p>`);

/**
 * Glyphcall's own About and FAQ (26 Nov 2026), served where the public brand is set. The pages above describe the
 * developer tool catalog; on glyphcall.com people meet the voice product first, and the seller, wallet, reliability
 * and security facts routers check stay on About under their own heading. Numbers come from the catalog and plan
 * constants, never typed.
 */
const voiceFacts = () => {
  const pack = hoursFor(VOICE_HOURS_PACK_CREDITS, voicePrices().long);
  return { voices: CONSOLE_VOICES.length, languages: CONSOLE_VOICE_LANGS.length, pack, from: `$${PLAN_LADDER[0]!.usdCents / 100}` };
};
export const GLYPHCALL_FAQ: readonly [string, string][] = (() => {
  const f = voiceFacts();
  return [
    ["What is Glyphcall?", `An online studio for voice: text to speech with ${f.voices} voices in ${f.languages} languages, transcription and subtitles, audiobooks, multi-voice podcasts and audio clean-up, in your browser.`],
    ["Is it free?", "Yes, for the basics: short text to speech and short transcripts run on your own device, with no account and no watermark. Longer jobs, subtitle files, audiobooks, podcasts and clean audio are part of a plan or the $1 pack."],
    ["Do I need an account?", "No. You can start without one, and pay without one too: after checkout you get a Pro code. A free account is optional and lets you use the code on your other devices."],
    ["What do the paid plans add?", `Work done on our servers: long recordings, hosted voices in ${HOSTED_LANGUAGES_TEXT} that start instantly, summaries with action items and subtitles in more than 90 languages. It starts at $1 once for about ${f.pack} hours of transcription, or ${f.from} a month. See Pricing.`],
    ["Are my files private?", "Free work never leaves your device. Server jobs send the file to us only for the job, and we do not keep it. Card details go straight to Stripe and never reach us."],
    ["How do I cancel a plan?", "Any time, in Stripe's customer portal with the e-mail you paid with. Balance already added stays yours."],
    ["Can I get a refund?", "Purchases are delivered at once and are final: at checkout you ask for immediate delivery and give up the 14-day right of withdrawal. If you paid and did not get a working Pro code or balance, write to us and we will deliver it or return the payment."],
    ["I build software. Is there an API?", "Yes. The same voice and transcription tools are available from code, paid per call or with prepaid credits. See API pricing."],
  ];
})();
const faqLink = (a: string) => esc(a).replace("See Pricing.", `See <a href="/pricing">Pricing</a>.`).replace("See API pricing.", `See <a href="/credits">API pricing</a>.`);
export const GLYPHCALL_FAQ_HTML = page("Frequently asked questions", `<h1>Frequently asked questions</h1>
${GLYPHCALL_FAQ.map(([q, a]) => `<h2>${esc(q)}</h2>\n<p>${faqLink(a)}</p>`).join("\n")}
<p>Still stuck? <a href="/contact">Contact us</a>.</p>
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: GLYPHCALL_FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</g, "\\u003c")}</script>`, true);

export const GLYPHCALL_ABOUT_HTML = page("About", `<h1>About Glyphcall</h1>
<p>Glyphcall is an online studio for voice, made by <strong>SpellzCode</strong>, a small software business in Sweden. Write a script and hear it read aloud, turn a book into an audiobook, make a podcast with several voices, transcribe a recording or clean up audio, all in your browser.</p>
<h2>How it works</h2>
<ul>
<li>The free tools run on your own device: ${voiceFacts().voices} voices in ${voiceFacts().languages} languages, with no account and nothing uploaded.</li>
<li>When you want our servers to do the work (long recordings, hosted voices, summaries), you pay $1 once or choose a monthly plan. See <a href="/pricing">Pricing</a>.</li>
<li>Payments are handled by Stripe. You do not need an account to buy.</li>
</ul>
<h2>The seller</h2>
<ul>
<li>Name: SpellzCode, Sweden.</li>
<li>Company registration: in progress. The registration details will be listed on this page when it is complete.</li>
<li>Contact: ${mail}. We answer within one to two working days.</li>
</ul>
<h2 id="security">Security</h2>
<p>Report a vulnerability to ${mail} with "security" in the subject; please do not test against other people's keys or data. Our contact details for researchers are also in <a href="/.well-known/security.txt">security.txt</a>.</p>
<h2 id="developers">For developers and AI agents</h2>
<p>Glyphcall's tools are also sold per call over HTTP and MCP, in USDC (x402, MPP) or with prepaid card credits (<a href="/credits">API pricing</a>). The wallets that receive payments are declared at <a href="/.well-known/paycheck.json">/.well-known/paycheck.json</a>, including earlier ones that are still ours; a request to pay any other address does not come from us. Failed calls are not charged (<a href="/terms">terms</a>). Per-tool success rates for the last seven days are public at <a href="/status">/status</a>, and every release is in the <a href="/changelog">changelog</a>. Tool data sources are named in each tool's description; those whose licences ask for attribution include Wikipedia (CC BY-SA 4.0), Wikidata (CC0), World Bank Open Data (CC BY 4.0), arXiv (thanks to arXiv for use of its open access interoperability) and Alternative.me's Crypto Fear and Greed Index. AI tools run on Cloudflare Workers AI.</p>`, true,
  // 3 Dec 2026: the page had the placeholder description "Glyphcall: About." (17 characters) in search results.
  `Who makes Glyphcall, the online voice studio from SpellzCode in Sweden: free tools on your device, how paying works, and how to reach us.`);

/** /changelog: the release history, newest first, from the snapshot written by scripts/build-changelog.mjs. */
export const CHANGELOG_HTML = page("Changelog", `<h1>Changelog</h1>
<p>Every release of GlyphTools, newest first. Prices and tools in each release are as they were on that day; current prices are in each tool's listing.</p>
<ul>${CHANGELOG.map((r) => `<li><strong>${esc(r.version)}</strong> (${esc(r.date)}): ${esc(r.text)}</li>`).join("")}</ul>`);

/** RFC 9116 security.txt; Expires is always about six months ahead, as the RFC asks for less than a year. */
export function securityTxt(origin: string, now = Date.now()): string {
  const expires = new Date(now + 182 * 86_400_000);
  expires.setUTCHours(0, 0, 0, 0);
  return [
    `Contact: mailto:${SUPPORT_EMAIL}`,
    `Expires: ${expires.toISOString().replace(".000Z", "Z")}`,
    "Preferred-Languages: en, sv",
    `Canonical: ${origin}/.well-known/security.txt`,
    `Policy: ${origin}/about#security`,
    "",
  ].join("\n");
}

/**
 * A page as served (SEO audit, 21 Nov 2026): the title with the public brand in at most 60 characters, and a canonical
 * naming the page itself (these pages are linked from every footer and had none). Pages on other hosts get the public
 * site's address from the canonical rewrite in src/index.ts.
 */
const DESCRIPTIONS: Record<string, (brand: string) => string> = {
  "/privacy": (b) => `What ${b} stores when you or your agent use it, why it is kept, and for how long.`,
  "/terms": (b) => `The terms of service for ${b}: pay-per-call APIs, card credits, free calls and x402 payments.`,
  "/support": (b) => `How to get help with ${b}: keys, credits, failed calls and payments.`,
  "/contact": (b) => `How to reach ${b} by e-mail.`,
  "/refunds": (b) => `When ${b} refunds or credits a payment, and when it does not.`,
  "/faq": (b) => b === SERVICE_NAME ? `Answers to common questions about ${b}: free calls, card credits, x402 payments and refunds.` : `Answers to common questions about ${b}: free voice tools, plans, privacy, cancelling and refunds.`,
  "/about": (b) => b === SERVICE_NAME ? `About ${b}, a SpellzCode service: pay-per-call data, voice and document APIs for people and AI agents.` : `About ${b}, an online voice studio by SpellzCode in Sweden: text to speech, transcription, audiobooks and podcasts.`,
  "/changelog": (b) => `What changed in each ${b} release.`,
};

function served(env: Env | undefined, requestUrl: string, html: string): string {
  const url = new URL(requestUrl);
  const brand = publicBrand(env ?? {}, SERVICE_NAME);
  const description = Object.hasOwn(DESCRIPTIONS, url.pathname) ? `<meta name="description" content="${esc(DESCRIPTIONS[url.pathname](brand))}">` : "";
  return html.replace(/<title>([^<]*) · GlyphTools<\/title>/, (_, title: string) => `<title>${esc(seoTitle(title, brand))}</title>${description}<link rel="canonical" href="${esc(url.origin + url.pathname)}">`);
}

export const legal = new Hono<{ Bindings: Env }>();
legal.get("/privacy", (c) => c.html(served(c.env, c.req.url, PRIVACY_HTML)));
legal.get("/terms", (c) => c.html(served(c.env, c.req.url, TERMS_HTML)));
legal.get("/support", (c) => c.html(served(c.env, c.req.url, SUPPORT_HTML)));
legal.get("/contact", (c) => c.html(served(c.env, c.req.url, CONTACT_HTML)));
legal.get("/refunds", (c) => c.html(served(c.env, c.req.url, REFUNDS_HTML)));
legal.get("/faq", (c) => c.html(served(c.env, c.req.url, c.env?.PUBLIC_BRAND?.trim() ? GLYPHCALL_FAQ_HTML : FAQ_HTML)));
legal.get("/about", (c) => c.html(served(c.env, c.req.url, c.env?.PUBLIC_BRAND?.trim() ? GLYPHCALL_ABOUT_HTML : ABOUT_HTML)));
legal.get("/changelog", (c) => c.html(served(c.env, c.req.url, CHANGELOG_HTML)));
legal.get("/.well-known/security.txt", (c) => c.text(securityTxt(new URL(c.req.url).origin), 200, { "Cache-Control": "public, max-age=86400" }));
legal.get("/security.txt", (c) => c.redirect("/.well-known/security.txt", 301));
