import { Hono } from "hono";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { Accounts } from "../accounts";
import type { Env } from "./env";
import { hashCreditKey, isCreditKey, PLAN_LADDER, WEB_PACKS, WEB_PLANS, VOICE_BUNDLE_PLAN, VOICE_HOURS_PACK_URL, VOICE_PRO_URL, VOICE_STUDIO_PLAN } from "./credits";
import { LANG_COOKIE, OTHER_LANGS, homePath, isOtherLang } from "./i18n/locales";

const COOKIE = "gc_account";
const SESSION_MS = 30 * 24 * 60 * 60_000;
const RP_ID = "glyphcall.com";
const RP_NAME = "Glyphcall";
const ORIGINS = new Set(["https://glyphcall.com", "https://www.glyphcall.com", "https://voice.glyphcall.com", "https://studio.glyphcall.com", "https://tts.glyphcall.com", "https://web.glyphcall.com"]);
const encoder = new TextEncoder();
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unbase64url = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const random = (n = 32) => { const bytes = crypto.getRandomValues(new Uint8Array(n)); return base64url(bytes); };
const accountStore = (env: Env) => env.ACCOUNTS?.get(env.ACCOUNTS.idFromName("glyphcall-account-store"));
const cleanEmail = (value: unknown) => typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? value.trim().toLowerCase() : null;

async function hmac(secret: string, text: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text))));
}
async function emailBox(secret: string, email: string) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: encoder.encode("glyphcall-account-v1"), info: encoder.encode("email-at-rest") }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(email)));
  return `${base64url(iv)}.${base64url(cipher)}`;
}
async function openEmail(secret: string, box: string) {
  const [iv, cipher] = box.split(".");
  if (!iv || !cipher) throw new Error("invalid account email box");
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: encoder.encode("glyphcall-account-v1"), info: encoder.encode("email-at-rest") }, material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unbase64url(iv) }, key, unbase64url(cipher)));
}
async function sealAccountKey(secret: string, value: string) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: encoder.encode("glyphcall-account-v1"), info: encoder.encode("api-key-at-rest") }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(value)));
  return `${base64url(iv)}.${base64url(cipher)}`;
}
async function openAccountKey(secret: string, box: string) {
  const [iv, cipher] = box.split(".");
  if (!iv || !cipher) throw new Error("invalid account key box");
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: encoder.encode("glyphcall-account-v1"), info: encoder.encode("api-key-at-rest") }, material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unbase64url(iv) }, key, unbase64url(cipher)));
}
async function sha256(value: string) { return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)))); }
function setSession(c: any, token: string) {
  const domain = new URL(c.req.url).hostname.endsWith(".glyphcall.com") || new URL(c.req.url).hostname === "glyphcall.com" ? "; Domain=.glyphcall.com" : "";
  c.header("Set-Cookie", `${COOKIE}=${token}; Path=/; Max-Age=${SESSION_MS / 1000}; HttpOnly; Secure; SameSite=Lax${domain}`);
}
function clearSession(c: any) {
  const host = new URL(c.req.url).hostname;
  const domain = host === "glyphcall.com" || host.endsWith(".glyphcall.com") ? "; Domain=.glyphcall.com" : "";
  c.header("Set-Cookie", `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax${domain}`);
}
function cookie(c: any) {
  const raw = c.req.header("cookie") ?? "";
  const hit = raw.split(";").map((v: string) => v.trim()).find((v: string) => v.startsWith(`${COOKIE}=`));
  return hit?.slice(COOKIE.length + 1) || null;
}
function noStore(c: any) { c.header("Cache-Control", "no-store"); }
function safeOrigin(c: any) {
  const origin = c.req.header("origin");
  if (!origin) return false;
  try { return ORIGINS.has(new URL(origin).origin); } catch { return false; }
}
function enabled(env: Env): env is Env & { ACCOUNTS: NonNullable<Env["ACCOUNTS"]>; ACCOUNT_AUTH_SECRET: string; ACCOUNT_EMAIL_FROM: string; EMAIL: NonNullable<Env["EMAIL"]> } {
  return Boolean(env.ACCOUNTS && env.ACCOUNT_AUTH_SECRET && env.ACCOUNT_EMAIL_FROM && env.EMAIL);
}
async function signedIn(c: any) {
  const store = accountStore(c.env);
  const token = cookie(c);
  if (!store || !token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const account = await store.sessionAccount(await sha256(token), Date.now());
  return account ? { account, token, store } : null;
}
async function readJson(c: any) {
  if (!/application\/json/i.test(c.req.header("content-type") ?? "")) return null;
  const raw = await c.req.text();
  if (raw.length > 16_384) return null;
  try { const v = JSON.parse(raw); return v && typeof v === "object" ? v as Record<string, unknown> : null; } catch { return null; }
}
async function startSession(c: any, store: NonNullable<ReturnType<typeof accountStore>>, accountId: string) {
  const token = random();
  if (!await store.createSession(await sha256(token), accountId, Date.now() + SESSION_MS, Date.now())) throw new Error("account not found");
  setSession(c, token);
}
/**
 * The home a visitor came from, read from the language cookie the rest of the site keeps (Nov 2026: "Back to
 * Glyphcall" always named the English home, so a visitor reading Swedish who tapped Sign in was sent back to
 * English). This page stays English — it is a form, and the footer switcher of a translated page is not the
 * place for it — but the way out is the way back.
 */
const homeFor = (cookie: string | undefined): string => {
  for (const part of (cookie ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== LANG_COOKIE) continue;
    const lang = decodeURIComponent(rest.join("="));
    return isOtherLang(lang) && OTHER_LANGS.includes(lang) ? homePath(lang) : "/";
  }
  return "/";
};

/** The sign-in page's markup. Exported so a harness can render and measure it (its own bar and its own
    stylesheet live in a separate string from the site's, so the shared audits cannot see it). */
export const accountPage = (origin: string, home: string = "/") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sign in - Glyphcall</title><meta name="theme-color" content="#fbfaf7"><style>
:root{font:16px/1.5 system-ui,sans-serif;color:#19221d;background:#f7f8f5}*{box-sizing:border-box}body{margin:0;min-height:100vh}.bar{height:68px;border-bottom:1px solid #e1e6e1;background:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 max(20px,calc((100vw - 1080px)/2))}.brand{font-weight:800;color:#17221c;text-decoration:none;font-size:20px}.bar a:last-child{color:#185f49;text-decoration:none}
/* The two ways out of the sign-in page are 24 and 30px tall on a phone (measured 1 Dec 2026, a full-page
   layout audit of 23 pages): the brand text and "Back to Glyphcall". On an auth page they are the only
   navigation there is, so they need a thumb-sized target. */
.bar a{display:inline-flex;align-items:center;min-height:44px}.wrap{max-width:1000px;margin:56px auto;padding:0 20px;display:grid;grid-template-columns:1fr 400px;gap:60px;align-items:start}.intro{padding-top:32px}.eyebrow{color:#24715a;font-size:13px;font-weight:700;letter-spacing:.09em;text-transform:uppercase}.intro h1{font-size:clamp(34px,5vw,56px);line-height:1.03;letter-spacing:-.045em;margin:14px 0}.intro p{font-size:18px;color:#637067;max-width:500px}.card{background:#fff;border:1px solid #e0e5df;border-radius:20px;padding:26px;box-shadow:0 14px 50px #26382b0c}.card h2{margin:0 0 6px;font-size:24px}.hint{margin:0 0 20px;color:#667268}.field{display:grid;gap:7px;margin:14px 0}.field label{font-size:14px;font-weight:650}.field input{font:inherit;min-height:48px;padding:10px 12px;border:1px solid #cbd4cc;border-radius:10px;width:100%}.btn{font:inherit;font-weight:650;min-height:48px;padding:10px 14px;border-radius:10px;border:1px solid #c7d2c9;background:#fff;color:#1c2b22;cursor:pointer;width:100%}.btn.primary{background:#174d3b;border-color:#174d3b;color:#fff}.btn+.btn{margin-top:10px}.separator{display:flex;align-items:center;gap:12px;color:#8a938d;font-size:13px;margin:16px 0}.separator:before,.separator:after{content:"";height:1px;background:#e2e7e2;flex:1}.note{font-size:13px;color:#5b6660}.status{min-height:24px;color:#275b44;font-size:14px;margin:10px 0}.panel[hidden]{display:none}.balance{border-top:1px solid #e5e9e5;margin-top:18px;padding-top:10px}.keyrow{padding:13px 0;border-bottom:1px solid #edf0ed;display:grid;gap:8px}.account-key{display:block;overflow-wrap:anywhere;padding:9px;background:#f3f5f2;border-radius:8px}.offers{display:grid;gap:8px;margin:12px 0}.offer{display:block;padding:11px 12px;border:1px solid #d9e1da;border-radius:10px;color:#185f49;text-decoration:none}.offer:hover{background:#f4f8f4}.danger{color:#a43c34}.footer{max-width:1000px;padding:0 20px;margin:30px auto;color:#5b6660;font-size:13px}.footer a{color:inherit}
/* The footer's legal links measured 17px on a phone (1 Dec 2026): the same tap-target rule the rest of the
   site follows. min-height grows the hit area, not the line. */
.footer a{display:inline-flex;align-items:center;min-height:44px}@media(max-width:760px){.wrap{grid-template-columns:1fr;gap:20px;margin:22px auto}.intro{padding-top:12px}.card{padding:22px}#dashboard{grid-column:1!important}}
</style></head><body><header class="bar"><a class="brand" href="${esc(origin)}${home}">Glyphcall</a><a href="${esc(origin)}${home}">Back to Glyphcall</a></header><main class="wrap"><section class="intro"><div class="eyebrow">Your Glyphcall account</div><h1>Your Pro balance and plans, in one place.</h1><p>Sign in with a one-time email code or Face ID, fingerprint, or another passkey. No password to remember.</p><p class="note">Prefer no account? You can still pay and keep a Pro code instead.</p></section><section class="card" id="auth"><h2>Sign in or create an account</h2><p class="hint">Use your email to get a six-digit code.</p><div class="field"><label for="email">Email address</label><input id="email" type="email" autocomplete="email" maxlength="254" required placeholder="you@example.com"></div><button class="btn primary" id="send">Send a sign-in code</button><button class="btn" id="passkey-login">Continue with a passkey</button><div class="panel" id="code-panel" hidden><div class="separator">check your inbox</div><div class="field"><label for="code">Six-digit code</label><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></div><button class="btn primary" id="verify">Verify and continue</button></div><p class="status" id="status" role="status" aria-live="polite"></p><p class="note">We store your email encrypted, use it only to sign you in, and never send marketing without permission.</p></section><section class="card panel" id="dashboard" hidden style="grid-column:2"><h2>Your account</h2><p class="hint" id="who"></p><button class="btn" id="add-passkey">Add Face ID or fingerprint</button><div class="balance" id="balances"><p class="hint">No Pro codes are connected yet. Add one below or choose a plan.</p></div><div class="field"><label for="pro-code">Connect an existing Pro code</label><input id="pro-code" autocomplete="off" placeholder="Paste your Pro code"></div><button class="btn primary" id="link-code">Connect Pro code</button><h3>Choose a plan</h3><div class="offers">${PLAN_LADDER.map((p) => `<a class="offer" href="/account/checkout/ladder-${p.id}">${p.name} · $${p.usdCents / 100}/month</a>`).join("")}<a class="offer" href="/account/checkout/voice-pack">One-time pack · $1</a></div><p class="note">Building an app? <a href="/credits">API pricing</a>.</p><div class="field"><label>Manage your plan</label><a class="btn" href="https://billing.stripe.com/p/login/dRm28r15U4Hl9xMfnnbII00">Manage or cancel in Stripe</a></div><button class="btn" id="logout">Sign out</button><button class="btn danger" id="delete">Delete account</button></section></main><footer class="footer">Account sign-in uses a code or a passkey. <a href="${esc(origin)}/privacy">Privacy</a> · <a href="${esc(origin)}/terms">Terms</a></footer>
<script>
const $=s=>document.querySelector(s),status=$('#status');async function post(path,data={}){const r=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(data)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'That did not work. Try again.');return j}function say(t){status.textContent=t}function b64u(s){const x=atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'='));return Uint8Array.from(x,c=>c.charCodeAt(0))}function enc(v){return btoa(String.fromCharCode(...new Uint8Array(v))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'')}function publicKeyOptions(o){o.challenge=b64u(o.challenge);if(o.user)o.user.id=b64u(o.user.id);for(const k of ['allowCredentials','excludeCredentials'])if(o[k])o[k]=o[k].map(c=>({...c,id:b64u(c.id)}));return o}function credentialBody(c){const r=c.response;const out={id:c.id,rawId:enc(c.rawId),type:c.type,clientExtensionResults:c.getClientExtensionResults(),authenticatorAttachment:c.authenticatorAttachment};if(r.attestationObject)Object.assign(out,{response:{clientDataJSON:enc(r.clientDataJSON),attestationObject:enc(r.attestationObject),transports:r.getTransports?r.getTransports():[]}});else Object.assign(out,{response:{clientDataJSON:enc(r.clientDataJSON),authenticatorData:enc(r.authenticatorData),signature:enc(r.signature),userHandle:r.userHandle?enc(r.userHandle):null}});return out}async function load(){const r=await fetch('/account/me',{credentials:'same-origin'});if(!r.ok)return;const a=await r.json();$('#auth').hidden=true;$('#dashboard').hidden=false;$('#who').textContent=a.email;const box=$('#balances');box.innerHTML='';if(!a.keys.length)box.innerHTML='<p class="hint">No Pro codes are connected yet.</p>';for(const k of a.keys){const d=document.createElement('div');d.className='keyrow';const label=document.createElement('b');label.textContent=k.balanceCredits.toLocaleString()+' credits';const code=document.createElement('code');code.className='account-key';code.textContent=k.apiKey;const copy=document.createElement('button');copy.type='button';copy.className='btn';copy.textContent='Copy Pro code';copy.onclick=async()=>{try{await navigator.clipboard.writeText(k.apiKey);say('Pro code copied.')}catch{say('Your browser could not copy it. Select the code above instead.')}};d.append(label,code,copy);box.appendChild(d)}let pending=null;try{pending=sessionStorage.getItem('gc-account-code');if(pending)sessionStorage.removeItem('gc-account-code')}catch{}if(pending){$('#pro-code').value=pending;try{await post('/account/codes',{code:pending});$('#pro-code').value='';say('Pro code saved to your account.');return load()}catch(e){say(e.message+' You can connect it below.')}}}$('#send').onclick=async()=>{try{say('Sending your code...');await post('/account/email/start',{email:$('#email').value});$('#code-panel').hidden=false;say('If the address can receive mail, a sign-in code is on its way.')}catch(e){say(e.message)}};$('#verify').onclick=async()=>{try{await post('/account/email/verify',{email:$('#email').value,code:$('#code').value});say('Signed in.');await load()}catch(e){say(e.message)}};$('#passkey-login').onclick=async()=>{try{if(!window.PublicKeyCredential)throw new Error('Passkeys are not available in this browser. Use an email code.');const o=await post('/account/passkey/login/options');const c=await navigator.credentials.get({publicKey:publicKeyOptions(o.options)});await post('/account/passkey/login/verify',{flowId:o.flowId,credential:credentialBody(c)});say('Signed in.');await load()}catch(e){say(e.message||'Passkey sign-in was cancelled.')}};$('#add-passkey').onclick=async()=>{try{if(!window.PublicKeyCredential)throw new Error('Passkeys are not available in this browser.');const o=await post('/account/passkey/register/options');const c=await navigator.credentials.create({publicKey:publicKeyOptions(o.options)});await post('/account/passkey/register/verify',{flowId:o.flowId,credential:credentialBody(c)});say('Passkey added. Next time, sign in with Face ID or fingerprint.')}catch(e){say(e.message||'Passkey setup was cancelled.')}};$('#link-code').onclick=async()=>{try{await post('/account/codes',{code:$('#pro-code').value});$('#pro-code').value='';say('Pro code connected.');await load()}catch(e){say(e.message)}};$('#logout').onclick=async()=>{await post('/account/logout');location.reload()};$('#delete').onclick=async()=>{if(!confirm('Delete this account and its passkeys? Paid Pro codes are not refunded or deleted.'))return;try{await post('/account/delete');location.reload()}catch(e){say(e.message)}};load();
</script></body></html>`;

export const account = new Hono<{ Bindings: Env }>();

account.get("/account", (c) => {
  noStore(c);
  const home = homeFor(c.req.header("cookie"));
  return c.html(accountPage(c.env.PUBLIC_SITE_ORIGIN || "https://glyphcall.com", home));
});

account.get("/account/checkout/:offer", async (c) => {
  noStore(c);
  if (!enabled(c.env)) return c.redirect("/account", 303);
  const session = await signedIn(c);
  if (!session) return c.redirect("/account", 303);
  const id = c.req.param("offer");
  const oneTime = WEB_PACKS.map((p) => [`pack-${p.usdCents / 100}`, p.url] as const);
  const monthly = WEB_PLANS.map((p) => [`plan-${p.usdCents}`, p.url] as const);
  const links = new Map<string, string>([
    ...oneTime, ...monthly, ...PLAN_LADDER.map((p) => [`ladder-${p.id}`, p.url] as const),
    ["voice-3", VOICE_PRO_URL], ["voice-5", VOICE_STUDIO_PLAN.url], ["voice-7", VOICE_BUNDLE_PLAN.url], ["voice-pack", VOICE_HOURS_PACK_URL],
  ]);
  const target = links.get(id);
  if (!target) return c.json({ error: "That plan is not available." }, 404);
  const email = await openEmail(c.env.ACCOUNT_AUTH_SECRET, session.account.emailBox);
  const url = new URL(target);
  url.searchParams.set("client_reference_id", await signedAccountReference(c.env, session.account.id));
  url.searchParams.set("prefilled_email", email);
  return c.redirect(url.href, 303);
});

account.get("/account/me", async (c) => {
  noStore(c);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const session = await signedIn(c);
  if (!session) return c.json({ error: "Sign in to continue." }, 401);
  let email: string;
  try { email = await openEmail(c.env.ACCOUNT_AUTH_SECRET, session.account.emailBox); } catch { return c.json({ error: "Account details are temporarily unavailable." }, 503); }
  const keys = await session.store.creditKeys(session.account.id);
  const ledger = c.env.METRICS?.get(c.env.METRICS.idFromName("global"));
  const balances = [];
  try {
    if (ledger) for (const key of keys) {
      const row = await ledger.creditBalance(key.keyHash);
      if (row) balances.push({ apiKey: await openAccountKey(c.env.ACCOUNT_AUTH_SECRET, key.keyBox), balanceCredits: Math.max(0, Math.round(row.balanceMicros / 1000)) });
    }
  } catch { return c.json({ error: "Account key details are temporarily unavailable." }, 503); }
  return c.json({ email, keys: balances, passkeys: (await session.store.credentialRows(session.account.id)).length });
});

account.post("/account/email/start", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const body = await readJson(c), email = cleanEmail(body?.email);
  if (!email) return c.json({ error: "Enter a valid email address." }, 400);
  const store = accountStore(c.env)!;
  const emailHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `email:${email}`);
  const ipHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `ip:${c.req.header("cf-connecting-ip") ?? "unknown"}`);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
  const codeHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `email-code:${emailHash}:${code}`);
  if (await store.startEmailCode(emailHash, codeHash, ipHash, Date.now())) {
    try {
      await c.env.EMAIL.send({
        to: email, from: c.env.ACCOUNT_EMAIL_FROM, subject: "Your Glyphcall sign-in code",
        text: `Your Glyphcall sign-in code is ${code}.\n\nIt expires in 10 minutes. If you did not ask for a code, you can ignore this email.\n\nGlyphcall will never ask you to share this code.`,
        html: `<p>Your Glyphcall sign-in code is <strong style="font-size:24px;letter-spacing:.2em">${code}</strong>.</p><p>It expires in 10 minutes. If you did not ask for a code, ignore this email.</p><p>Glyphcall will never ask you to share this code.</p>`,
      });
    } catch (error) {
      await store.cancelEmailCode(emailHash, codeHash);
      console.error("account: email code delivery failed", error instanceof Error ? error.name : "unknown");
      return c.json({ error: "We could not send a sign-in code right now. Please try again shortly." }, 503);
    }
  }
  return c.json({ sent: true }, 202);
});

account.post("/account/email/verify", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const body = await readJson(c), email = cleanEmail(body?.email), code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!email || !/^\d{6}$/.test(code)) return c.json({ error: "Enter the six-digit code from your email." }, 400);
  const store = accountStore(c.env)!;
  const emailHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `email:${email}`);
  const codeHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `email-code:${emailHash}:${code}`);
  const ipHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `ip:${c.req.header("cf-connecting-ip") ?? "unknown"}`);
  if (!await store.allowAttempt(`email-verify:${ipHash}`, 30, 60 * 60_000, Date.now())) return c.json({ error: "Too many attempts. Request a new code later." }, 429);
  const user = await store.confirmEmailCode(emailHash, codeHash, await emailBox(c.env.ACCOUNT_AUTH_SECRET, email), Date.now(), `acct_${random(24)}`);
  if (!user) return c.json({ error: "That code is incorrect or expired. Request a new one and try again." }, 400);
  await startSession(c, store, user.id);
  return c.json({ ok: true });
});

account.post("/account/passkey/login/options", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const store = accountStore(c.env)!;
  const ipHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `ip:${c.req.header("cf-connecting-ip") ?? "unknown"}`);
  if (!await store.allowAttempt(`passkey-login:${ipHash}`, 30, 60_000, Date.now())) return c.json({ error: "Too many attempts. Try again in a minute." }, 429);
  const flowId = random();
  const options = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: "required", allowCredentials: [] });
  await store.storeChallenge(flowId, options.challenge, "login", null, Date.now() + 5 * 60_000);
  return c.json({ flowId, options });
});

account.post("/account/passkey/login/verify", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const ipHash = await hmac(c.env.ACCOUNT_AUTH_SECRET, `ip:${c.req.header("cf-connecting-ip") ?? "unknown"}`);
  if (!await accountStore(c.env)!.allowAttempt(`passkey-verify:${ipHash}`, 30, 60_000, Date.now())) return c.json({ error: "Too many attempts. Try again in a minute." }, 429);
  const body = await readJson(c), flowId = typeof body?.flowId === "string" ? body.flowId : "", response = body?.credential as any;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(flowId) || !response || typeof response.id !== "string") return c.json({ error: "Passkey response is incomplete." }, 400);
  const store = accountStore(c.env)!, challenge = await store.takeChallenge(flowId, "login", null, Date.now());
  const credential = await store.credentialById(response.id);
  if (!challenge || !credential) return c.json({ error: "That passkey request expired. Start again." }, 400);
  try {
    const verified = await verifyAuthenticationResponse({ response, expectedChallenge: challenge.challenge, expectedOrigin: new URL(c.req.header("origin")!).origin, expectedRPID: RP_ID, requireUserVerification: true, credential: { id: credential.id, publicKey: new Uint8Array(credential.publicKey), counter: credential.counter, transports: credential.transports as any } });
    if (!verified.verified) return c.json({ error: "Passkey could not be verified." }, 401);
    await store.updateCounter(credential.id, verified.authenticationInfo.newCounter);
    await startSession(c, store, credential.accountId);
    return c.json({ ok: true });
  } catch {
    return c.json({ error: "Passkey could not be verified. Use an email code or try again." }, 401);
  }
});

account.post("/account/passkey/register/options", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const session = await signedIn(c);
  if (!session) return c.json({ error: "Sign in before adding a passkey." }, 401);
  const existing = await session.store.credentialRows(session.account.id);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME, rpID: RP_ID, userID: new Uint8Array(encoder.encode(session.account.id)), userName: "Glyphcall account", userDisplayName: "Glyphcall account",
    attestationType: "none", excludeCredentials: existing.map((p) => ({ id: p.id, transports: p.transports as any })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" }, supportedAlgorithmIDs: [-7, -257],
  });
  const flowId = random();
  await session.store.storeChallenge(flowId, options.challenge, "register", session.account.id, Date.now() + 5 * 60_000);
  return c.json({ flowId, options });
});

account.post("/account/passkey/register/verify", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const session = await signedIn(c);
  if (!session) return c.json({ error: "Sign in before adding a passkey." }, 401);
  const body = await readJson(c), flowId = typeof body?.flowId === "string" ? body.flowId : "", response = body?.credential as any;
  const challenge = /^[A-Za-z0-9_-]{40,60}$/.test(flowId) ? await session.store.takeChallenge(flowId, "register", session.account.id, Date.now()) : null;
  if (!challenge || !response) return c.json({ error: "Passkey request expired. Start again." }, 400);
  try {
    const verified = await verifyRegistrationResponse({ response, expectedChallenge: challenge.challenge, expectedOrigin: new URL(c.req.header("origin")!).origin, expectedRPID: RP_ID, requireUserVerification: true });
    if (!verified.verified || !verified.registrationInfo) return c.json({ error: "Passkey could not be verified." }, 400);
    const info = verified.registrationInfo;
    await session.store.saveCredential({ id: info.credential.id, accountId: session.account.id, publicKey: info.credential.publicKey.slice().buffer as ArrayBuffer, counter: info.credential.counter, transports: info.credential.transports ?? [] });
    return c.json({ ok: true });
  } catch {
    return c.json({ error: "Passkey could not be verified. Try another device or use an email code." }, 400);
  }
});

account.post("/account/codes", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  if (!enabled(c.env)) return c.json({ error: "Account sign-in is temporarily unavailable." }, 503);
  const session = await signedIn(c), body = await readJson(c), code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!session) return c.json({ error: "Sign in to continue." }, 401);
  if (!isCreditKey(code)) return c.json({ error: "Enter a valid Pro code." }, 400);
  const ledger = c.env.METRICS?.get(c.env.METRICS.idFromName("global"));
  if (!ledger) return c.json({ error: "Credit balances are temporarily unavailable." }, 503);
  const hash = await hashCreditKey(code);
  if (!await ledger.creditBalance(hash)) return c.json({ error: "We could not find credits for that Pro code." }, 404);
  if (!await session.store.linkCredit(session.account.id, hash, await sealAccountKey(c.env.ACCOUNT_AUTH_SECRET, code))) return c.json({ error: "That Pro code is already connected to another account." }, 409);
  return c.json({ ok: true });
});

account.post("/account/logout", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  const session = await signedIn(c);
  if (session) await session.store.revokeSession(await sha256(session.token));
  clearSession(c);
  return c.json({ ok: true });
});

account.post("/account/delete", async (c) => {
  noStore(c);
  if (!safeOrigin(c)) return c.json({ error: "Request origin is not allowed." }, 403);
  const session = await signedIn(c);
  if (!session) return c.json({ error: "Sign in to continue." }, 401);
  await session.store.deleteAccount(session.account.id);
  clearSession(c);
  return c.json({ ok: true });
});

/** Verify a user-entered Stripe client_reference_id before attaching any purchase to an account. */
export async function accountIdFromReference(env: Env, value: unknown): Promise<string | null> {
  if (typeof value !== "string" || !env.ACCOUNT_AUTH_SECRET) return null;
  // Account IDs and base64url signatures can both contain underscores. Fixed lengths avoid an ambiguous split.
  const m = /^gcacct_(acct_[A-Za-z0-9_-]{32})_([A-Za-z0-9_-]{43})$/.exec(value);
  if (!m) return null;
  const expected = await hmac(env.ACCOUNT_AUTH_SECRET, `checkout:${m[1]}`);
  return expected === m[2] ? m[1] : null;
}

export async function signedAccountReference(env: Env, accountId: string): Promise<string> {
  const secret = env.ACCOUNT_AUTH_SECRET;
  if (!secret) throw new Error("account checkout is unavailable");
  return `gcacct_${accountId}_${await hmac(secret, `checkout:${accountId}`)}`;
}

export { accountStore, enabled as accountsEnabled, signedIn as getSignedInAccount, openEmail as openAccountEmail, sealAccountKey };
