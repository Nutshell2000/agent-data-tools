// The installable Glyphcall app (17 Nov 2026): the free voice console as a full-screen app that installs from the
// browser on Windows, macOS, Linux, Android and iPhone and keeps working offline once its models have been fetched.
//
// Owner, 17 Nov 2026: "does elevenlabs have their own downloadable program? we need that also". Checked the same day:
// ElevenLabs has no desktop program of its own (ElevenReader is an iOS and Android reading app; "ElevenLabs desktop"
// downloads that turn up in search are third-party pages and wrappers). So the app here covers every platform at once.
// It is an installable web app on purpose, not a .exe or .dmg: nothing for antivirus to flag, no signing certificate to
// buy, no installer to trust, updates arrive with the site, and the visitor can remove it from their system settings.
//
// 26 Nov 2026: #685 rebuilt the page footer (the developer docs and /credits links out, the voice host's how-to
// guide, its terms and privacy in) and gave it the .app-foot layout. The links and their order are kept exactly
// as that build shipped them; this file only translates their labels, from the same app-strings.ts the rest of
// the page uses.
//
// Pieces: GET /app (this page, in every language: "/es/app" and so on, lib/i18n/app-strings.ts), /manifest.webmanifest,
// /sw.js (scope /app only; it caches the page shell and the model runtime so the app opens offline, while the model
// files themselves are cached by the Transformers.js runtime in the browser's Cache Storage after the first use).
import { CONSOLE_VOICES, CONSOLE_VOICE_LANGS, VOICE_CONSOLE_CSS, VOICE_SITE, voiceConsole, voiceConsoleScript, type ConsoleVoiceLang } from "./voice-console";
import { APP_STRINGS } from "./i18n/app-strings";
import type { Lang } from "./i18n/locales";
import { webApplicationScript } from "./app-jsonld";
import { metaDescription, seoTitle } from "./seo-text";

export const APP_PATH = "/app";
export const APP_VERSION = "1";

/** Where the installable app lives in each language: "/app" in English, "/es/app" in the others (lib/i18n/locales.ts). */
export const appPath = (lang: Lang) => (lang === "en" ? APP_PATH : `/${lang}/app`);

/**
 * The voice a first-time visitor of a page in this language starts with: the language's own when Kokoro has one
 * (es, fr, pt-br, hi, zh), English otherwise - German, Dutch, Lithuanian, Thai, Russian, Ukrainian and Indonesian
 * have no Kokoro voice yet, and the page still names every language in the console's chips.
 */
const VOICE_LANG: Partial<Record<Lang, ConsoleVoiceLang>> = { es: "es", fr: "fr", pt: "pt-br", hi: "hi", zh: "zh" };
const firstVoiceFor = (lang: Lang) => (VOICE_LANG[lang] ? CONSOLE_VOICES.find((x) => x.lang === VOICE_LANG[lang])?.id : undefined) ?? CONSOLE_VOICES[0].id;

/** The speech-to-text dropdown opens on this page's language, where Whisper has it (all of ours). */
const STT_LANG: Record<Lang, string> = {
  en: "english", es: "spanish", de: "german", fr: "french", sv: "swedish", nl: "dutch", lt: "lithuanian", th: "thai",
  pt: "portuguese", ru: "russian", zh: "chinese", uk: "ukrainian", hi: "hindi", id: "indonesian",
};

/** The voice model the page prints in its note, as the console measures it (the same "about 90 MB" the tools name). */
const MODEL_MB = "90 MB";

// The three install bodies are the only translator strings printed as markup: the live English copy emphasises
// the button names with <em>, so they are inserted unescaped. Everything else stays escaped; tests/i18n.test.cjs
// scans every language for tags that must never appear, and tests/voice-app.test.cjs renders all 14.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function appManifest(brand: string): Record<string, unknown> {
  return {
    name: `${brand} Voice`,
    short_name: brand,
    description: "Free text to speech and speech to text that run on your own device. No account required; no monthly cap; works offline after setup.",
    id: APP_PATH,
    start_url: `${APP_PATH}?source=app`,
    scope: `${APP_PATH}`,
    display: "standalone",
    orientation: "any",
    background_color: "#07070c",
    theme_color: "#07070c",
    categories: ["productivity", "utilities"],
    icons: [
      { src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "Text to speech", url: `${APP_PATH}?tab=tts&source=shortcut` },
      { name: "Speech to text", url: `${APP_PATH}?tab=stt&source=shortcut` },
    ],
  };
}

/**
 * The service worker. Cache-first for the shell, stale-while-revalidate for the model runtime on public CDNs. The
 * espeak-ng files for the non-English voices (jsDelivr, about 18 MB) are fetched on demand, the first time such a voice
 * speaks, and cached by the same CDN rule then: offline, a non-English voice works only after one use online.
 */
export function appServiceWorker(): string {
  return `const V="glyphcall-app-v${APP_VERSION}",SHELL=["${APP_PATH}","/logo.png","/favicon.svg"];
const CDN=/^https:\\/\\/(cdn\\.jsdelivr\\.net|cdnjs\\.cloudflare\\.com)\\//;
self.addEventListener("install",(e)=>{e.waitUntil(caches.open(V).then((c)=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",(e)=>{e.waitUntil(caches.keys().then((ks)=>Promise.all(ks.filter((k)=>k.startsWith("glyphcall-app-")&&k!==V).map((k)=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",(e)=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);
if(u.origin===location.origin&&(u.pathname==="${APP_PATH}"||SHELL.includes(u.pathname))){e.respondWith(caches.open(V).then(async(c)=>{const hit=await c.match(u.pathname==="${APP_PATH}"?"${APP_PATH}":r);const net=fetch(r).then((res)=>{if(res.ok)c.put(u.pathname==="${APP_PATH}"?"${APP_PATH}":r,res.clone());return res;}).catch(()=>hit);return hit||net;}));return;}
if(CDN.test(r.url)){e.respondWith(caches.open(V).then(async(c)=>{const hit=await c.match(r);const net=fetch(r).then((res)=>{if(res.ok)c.put(r,res.clone());return res;}).catch(()=>hit);return hit||net;}));}});`;
}

// Light palette from the redesign (next release after 1.330.0): page #fbfaf7, cards #fff, alt #f7f6f3, lines #e7e3dc,
// text #16161d, muted #55555f, links #0f766e, primary buttons #16161d with white text, logo gradient indigo to teal;
// the console takes the same colours through its --vc-* variables on .vc.
const STYLE = `*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fbfaf7;color:#16161d;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh}
a{color:#0f766e}.wrap{max-width:860px;margin:0 auto;padding:0 16px}
header.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;max-width:860px;margin:0 auto}
header.bar .brand{display:flex;align-items:center;gap:10px;color:#16161d;text-decoration:none;font-weight:750}header.bar img{width:30px;height:30px;border-radius:8px}
.logo-grad{background:linear-gradient(100deg,#4f46e5,#0f766e);-webkit-background-clip:text;background-clip:text;color:transparent}
.btn{appearance:none;font:inherit;font-weight:650;font-size:.92rem;border:1px solid #e7e3dc;background:#fff;color:#16161d;padding:8px 14px;border-radius:10px;cursor:pointer;text-decoration:none}
.btn.primary{border:0;background:#16161d;color:#fff}
h1{font-size:clamp(1.6rem,4vw,2.3rem);line-height:1.15;margin:8px 0 6px}p.lede{color:#55555f;margin:0 0 18px}
.card{border:1px solid #e7e3dc;border-radius:16px;background:#fff;padding:16px;margin:20px 0}.card h2{margin:0 0 6px;font-size:1.05rem}.card p,.card li{color:#55555f;font-size:.93rem}.card ul{margin:8px 0 0;padding-left:20px}
.offline{display:none;background:#f7f6f3;border:1px solid #e7e3dc;border-radius:12px;padding:10px 14px;margin:0 0 14px;font-size:.9rem}.offline.on{display:block}
footer{max-width:860px;margin:30px auto 40px;padding:0 16px;color:#55555f;font-size:.85rem}
.vc{--vc-card:#fff;--vc-card2:#f7f6f3;--vc-line:#e7e3dc;--vc-fg:#16161d;--vc-muted:#55555f;--vc-accent:#0f766e;--vc-btn:#16161d;--vc-btn-fg:#fff;--vc-ok:#0f766e;--vc-err:#b42318}`;

export function appPage(brand: string, origin: string, lang: Lang = "en", path: string = APP_PATH): string {
  const s = APP_STRINGS[lang];
  const voiceCount = CONSOLE_VOICES.length;
  const langCount = CONSOLE_VOICE_LANGS.length;
  // 21 Nov 2026: through lib/seo-text.ts (at most 60 / 160 characters); the data block repeats the same description.
  const title = seoTitle(s.title.map((t) => t.split("{brand}").join(brand)), brand);
  const description = metaDescription(s.description(brand, voiceCount, langCount));
  // 20 Nov 2026: questions the page visibly answers, reused verbatim in the FAQPage JSON-LD above.
  const APP_FAQ: [string, string][] = s.faq.map(([q, a]) => [q, a]);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
${webApplicationScript({ name: `${brand} Voice`, url: `${origin}${path}`, description, brand, offers: [], category: "MultimediaApplication", free: true })}
<link rel="canonical" href="${esc(origin)}${path}"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#fbfaf7">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${esc(brand)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(origin)}${path}"><meta property="og:image" content="${esc(origin)}/og-glyphcall.png"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json" data-ld="faq">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: APP_FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</g, "\\u003c")}</script>
<style>${STYLE}\n${VOICE_CONSOLE_CSS}\n.app-foot{display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:center;padding:20px 16px 28px}.app-foot a{display:inline-flex;align-items:center;min-height:32px}</style></head><body>
<header class="bar"><a class="brand" href="/"><img src="/logo.png" alt="" width="30" height="30">${esc(brand)} Voice</a><a href="/account">${esc(s.signIn)}</a><button type="button" class="btn primary" id="install" hidden>${esc(s.install)}</button></header>
<main class="wrap">
<h1>${esc(s.h1)}</h1>
<p class="lede">${esc(s.lede(brand, voiceCount, langCount))}</p>
<div class="offline" id="offline" role="status">${esc(s.offline)}</div>
${voiceConsole({ id: "app-vc", voiceSite: VOICE_SITE, first: "tts", persist: true, labels: s.console, language: STT_LANG[lang], upsellTts: s.upsellTts(s.apiTts), upsellStt: s.upsellStt(s.apiStt) })}
<div class="card" id="how"><h2>${esc(s.howH2)}</h2>
<ul><li><strong>${esc(s.win)}</strong> ${s.winBody}</li>
<li><strong>${esc(s.android)}</strong> ${s.androidBody}</li>
<li><strong>${esc(s.ios)}</strong> ${s.iosBody}</li></ul>
<p>${esc(s.note(brand, MODEL_MB))}</p></div>
<div class="card"><h2>${esc(s.apiH2)}</h2><p>${esc(s.apiP)} <a href="/text-to-speech-api">${esc(s.apiTts)}</a> &middot; <a href="/speech-to-text-api">${esc(s.apiStt)}</a> &middot; <a href="/docs">${esc(s.docs)}</a></p></div>
<div class="card"><h2>${esc(s.faqH2)}</h2>${APP_FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join("")}</div>
</main>
<footer class="app-foot"><a href="/">${esc(brand)}</a> &middot; <a href="/pricing">${esc(s.pricing)}</a> &middot; <a href="${VOICE_SITE}/how-to/">${esc(s.howTo)}</a> &middot; <a href="/contact">${esc(s.contact)}</a> &middot; <a href="${VOICE_SITE}/terms">${esc(s.terms)}</a> &middot; <a href="${VOICE_SITE}/privacy">${esc(s.privacy)}</a></footer>
${voiceConsoleScript("/credits", firstVoiceFor(lang), s.console)}
<script>(()=>{"use strict";
const p=new URLSearchParams(location.search),t=p.get("tab");if(t==="stt"){const b=document.getElementById("app-vc-t-stt");if(b)b.click();}
const off=document.getElementById("offline"),upd=()=>off.classList.toggle("on",!navigator.onLine);addEventListener("online",upd);addEventListener("offline",upd);upd();
if("serviceWorker"in navigator)addEventListener("load",()=>{navigator.serviceWorker.register("/sw.js",{scope:"${APP_PATH}"}).catch(()=>{});});
let ev=null;const ib=document.getElementById("install");
addEventListener("beforeinstallprompt",(e)=>{e.preventDefault();ev=e;ib.hidden=false;});
ib.onclick=async()=>{if(!ev)return;ev.prompt();try{await ev.userChoice;}catch{}ev=null;ib.hidden=true;};
addEventListener("appinstalled",()=>{ib.hidden=true;});
})();</script></body></html>`;
}
