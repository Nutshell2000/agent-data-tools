import { SUPPORT_EMAIL } from "../endpoints";
// Studio voices on the front page (21 Nov 2026): the first place where a visitor can USE a paid voice feature.
//
// The free console (lib/voice-console.ts) makes speech on the visitor's own device, after a 90 MB download, with 21
// English voices. The paid speech API has had 50 server-made voices in English and Spanish all along, but only for
// people who write code. This block puts them under the console: pick a studio voice, press play, and the text in the
// console is spoken by POST /v1/audio/speech and comes back as an MP3 at once.
//
// What a visitor needs is a paid key: a Pro key (the monthly plan) or any prepaid key. Speech costs credits per 100
// characters, up to 2,000 characters a call. There is no free way in (21 Nov 2026, the owner: a free user must cost
// nothing metered, and every studio voice is a speech model call): the free-try button and the free test key it
// asked for are gone from this block. The key is kept in the browser's local storage on this device only, and nothing
// is promised that the speech endpoint does not do.
//
// This file is strings only (no catalogue import): the voice names and numbers are passed in by the page.

export interface StudioVoicesOptions {
  /** The id of the textarea whose text is spoken (the console's). */
  textId: string;
  /** Voice names by language, as the speech tools list them. */
  voices: { en: readonly string[]; es: readonly string[] };
  /** Where the plan is bought, and what it costs ("$3"). */
  planUrl: string;
  planPrice: string;
  /** Characters of studio speech a month of the plan buys. */
  planCharacters: number;
  /** Longest text one call speaks. */
  maxCharacters: number;
  /** Not used any more (the block takes a paid key only); still accepted so the pages that pass them need no change. */
  testCharacters?: number;
  freeTry?: boolean;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const STUDIO_VOICES_CSS = `.sv{margin:18px auto 0;max-width:860px;text-align:left;padding:22px;border-radius:20px;border:1px solid var(--line);background:radial-gradient(520px 200px at 100% 0,rgba(15,118,110,0.055),transparent 65%),var(--card)}.sv h2{font-size:1.15rem;margin:0 0 4px;letter-spacing:0}.sv .pro{display:inline-block;margin-left:8px;font-size:.72rem;font-weight:750;color:#ffffff;background:var(--grad);padding:2px 9px;border-radius:999px;vertical-align:middle}.sv p{margin:0 0 14px;color:var(--muted);font-size:.95rem}.sv-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.sv select,.sv input{font:inherit;color:var(--fg);background:#f7f6f3;border:1px solid var(--line);border-radius:12px;padding:11px 12px;min-width:0}.sv select{flex:1 1 180px}.sv input{flex:2 1 220px}.sv button{font:inherit;font-weight:650;cursor:pointer;border-radius:999px;padding:11px 20px;border:1px solid var(--line);color:var(--fg);background:rgba(22,22,29,0.028)}.sv button.go{border:0;color:#ffffff;background:var(--grad)}.sv button:disabled{opacity:.55;cursor:default}.sv audio{width:100%;margin-top:14px}.sv .msg{margin:12px 0 0;font-size:.92rem;color:var(--muted);min-height:1.3em}.sv .msg.err{color:#b42318}.sv .key{margin-top:12px}.sv .key summary{cursor:pointer;color:var(--muted);font-size:.92rem}.sv .key .sv-row{margin-top:10px}.sv a{color:var(--c)}`;

/** The block's markup. Works without the script as a plain description with a link to the plan. */
/** "about N cents a page" (a page = 1,000 characters), only when it comes out as a whole number of cents. */
const perPage = (price: string, characters: number) => { const cents = Math.round(Number(price.replace(/[^0-9.]/g, "")) * 100) / (characters / 1000); return Number.isInteger(cents) && cents > 0 ? `, about ${cents} cent${cents === 1 ? "" : "s"} a page` : ""; };
export function studioVoices(o: StudioVoicesOptions): string {
  const group = (label: string, lang: string, names: readonly string[]) => names.length ? `<optgroup label="${esc(label)}">${names.map((n) => `<option value="${esc(lang)}:${esc(n)}"${lang === "en" && n === "luna" ? " selected" : ""}>${esc(cap(n))}</option>`).join("")}</optgroup>` : "";
  const total = o.voices.en.length + o.voices.es.length;
  return `<div class="sv" id="sv" data-text="${esc(o.textId)}" data-max="${o.maxCharacters}">
<h2>Studio voices<span class="pro">Pro</span></h2>
<p>${total} voices made on our servers, in English and Spanish. No download: the audio is made for you, so it works the same on any phone or computer. They read the text in the box above, up to ${o.maxCharacters.toLocaleString("en-US")} characters at a time.</p>
<div class="sv-row"><label class="sr" for="sv-voice" style="position:absolute;left:-9999px">Studio voice</label><select id="sv-voice">${group("English", "en", o.voices.en)}${group("Spanish", "es", o.voices.es)}</select>
<button type="button" class="go" id="sv-play" data-ev="studio_play">&#9654; Play with a studio voice</button></div>
<audio id="sv-audio" controls hidden></audio>
<p class="msg" id="sv-msg" role="status" aria-live="polite">Studio voices need a paid key. <a href="${esc(o.planUrl)}">Get Creator for ${esc(o.planPrice)}</a>: ${esc(o.planPrice)} a month for ${o.planCharacters.toLocaleString("en-US")} characters${perPage(o.planPrice, o.planCharacters)}.</p>
<details class="key"><summary>I have a key</summary><div class="sv-row"><label class="sr" for="sv-key" style="position:absolute;left:-9999px">Your key</label><input id="sv-key" type="password" autocomplete="off" spellcheck="false" placeholder="Paste your key (it starts with adt_)"><button type="button" id="sv-save">Use this key</button><button type="button" id="sv-forget" hidden>Forget the key</button></div><details class="lost"><summary>Lost your key?</summary><p>Reopen the page you saw right after paying: the same address shows the same key again. Saved it with Download key? It is in that file. Still stuck? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with the e-mail you paid with, and we will send you the way back to it.</p></details></details>
<noscript><p>Studio voices need JavaScript. <a href="${esc(o.planUrl)}">Get a Pro key</a> or use the <a href="/text-to-speech-api">speech API</a>.</p></noscript>
</div>`;
}

/**
 * The exact shape of a paid key (lib/credits.ts newCreditKey/isCreditKey: "adt_" and 32 to 64 URL-safe base64
 * characters). A code handed over in the URL fragment is accepted only when it matches this.
 */
export const STUDIO_KEY_PATTERN = "^adt_[A-Za-z0-9_-]{32,64}$";

/**
 * Reads a "Welcome to Pro" hand-off from a URL fragment ("#k=<key>&go=studio-voices"). Returns `handOff` true when the
 * fragment is a hand-off at all (it must then be cleared, whatever its value), and `key` only when the value has the key's
 * exact shape; anything else (too long, other characters, markup) gives no key. The page script runs the same steps.
 */
export function studioKeyFromHash(hash: string): { handOff: boolean; key: string | null; go: string | null } {
  const h = String(hash || "").replace(/^#/, "");
  if (!h || h.length > 400) return { handOff: h.length > 400 && /(^|&)(k|go)=/.test(h), key: null, go: null };
  let k: string | null = null, go: string | null = null, handOff = false;
  for (const part of h.split("&")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const name = part.slice(0, i), value = part.slice(i + 1);
    if (name === "k") { handOff = true; k = value; }
    else if (name === "go") { handOff = true; go = value; }
  }
  return { handOff, key: k !== null && new RegExp(STUDIO_KEY_PATTERN).test(k) ? k : null, go: go === "studio-voices" ? go : null };
}

/** The block's behaviour. Kept apart from the console's script: it only reads the console's text box. */
export function studioVoicesScript(): string {
  // The hand-off from the welcome page: steps of studioKeyFromHash, then the key is saved like "Use this key" saves it,
  // the box is scrolled into view and the fragment removed. The key is never written into the page or the console.
  const handOff = `function hand(){var h=String(location.hash||"").replace(/^#/,""),k=null,g=null,on=false;if(!h)return;var ps=h.length>400?[]:h.split("&");if(h.length>400&&/(^|&)(k|go)=/.test(h))on=true;for(var i=0;i<ps.length;i++){var j=ps[i].indexOf("=");if(j<0)continue;var nm=ps[i].slice(0,j),v=ps[i].slice(j+1);if(nm==="k"){on=true;k=v}else if(nm==="go"){on=true;g=v}}if(!on)return;
try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}
if(k===null||!new RegExp(${JSON.stringify(STUDIO_KEY_PATTERN)}).test(k))return;store.set(k);shown();say("Pro is on for this phone or computer. Pick a studio voice and press Play.");try{b.scrollIntoView({block:"start"})}catch(e){}}`;
  return `<script data-gc-studio>(function(){var b=document.getElementById("sv");if(!b)return;

var $=function(i){return document.getElementById(i)},msg=$("sv-msg"),play=$("sv-play"),audio=$("sv-audio"),voice=$("sv-voice"),keyIn=$("sv-key"),save=$("sv-save"),forget=$("sv-forget");
var MAX=Number(b.dataset.max)||2000,K="gc-studio-key",url=null;
var store={get:function(){try{return localStorage.getItem(K)||""}catch(e){return ""}},set:function(v){try{if(v)localStorage.setItem(K,v);else localStorage.removeItem(K)}catch(e){}}};
function say(t,err){msg.textContent=t;msg.className="msg"+(err?" err":"")}
function shown(){var k=store.get();forget.hidden=!k;if(k)keyIn.placeholder="Your key is saved on this device"}
function text(){var el=$(b.dataset.text);return el?String(el.value||"").trim():""}
function speak(k){var t=text();if(!t){say("Type something in the box above first.",true);return}
var lim=MAX,cut=t.length>lim;if(cut)t=t.slice(0,lim);
var v=voice.value.split(":");play.disabled=true;say("Making the audio...");
fetch("/v1/audio/speech",{method:"POST",headers:{"authorization":"Bearer "+k,"content-type":"application/json"},body:JSON.stringify({input:t,voice:v[1],language:v[0]})}).then(function(r){
if(r.ok)return r.blob().then(function(bl){if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(bl);
audio.onplaying=function(){audio.onplaying=null;fetch("/credits/studio-playback",{method:"POST",headers:{"authorization":"Bearer "+k},keepalive:true}).catch(function(){})};
audio.src=url;audio.hidden=false;audio.play().catch(function(){});
say(cut?"Studio voices read up to "+lim.toLocaleString()+" characters at a time; this is the first part.":"Done. Use the player's menu to download the MP3.")});
return r.json().catch(function(){return {}}).then(function(j){var e=j&&j.error;var m=(e&&e.message)||(typeof e==="string"?e:"")||"The audio could not be made (HTTP "+r.status+").";if(r.status===401){store.set("");shown()}say(m,true)})
}).catch(function(){say("The request did not get through. Check your connection and try again.",true)}).then(function(){play.disabled=false})}
play.addEventListener("click",function(){var k=store.get();if(!k){say("Studio voices need a paid key. Paste yours under \\u201cI have a key\\u201d.",true);return}speak(k)});
save.addEventListener("click",function(){var k=keyIn.value.trim();if(!/^adt_[A-Za-z0-9_-]{20,80}$/.test(k)){say("That does not look like a key. It starts with adt_.",true);return}store.set(k);keyIn.value="";shown();say("Key saved on this device. Press Play with a studio voice.")});
forget.addEventListener("click",function(){store.set("");keyIn.placeholder="Paste your key (it starts with adt_)";shown();say("The key was removed from this device.")});
${handOff}
shown();hand()})();</script>`;
}
