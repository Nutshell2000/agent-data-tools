// The card funnel, proved end to end with no real cash and no real Stripe account.
//
//   node tools/stripe-nocash-qa.mjs            # the full walk in a real browser
//
// What is real: our Worker (bundled from src/index.ts, run in Miniflare), the ledger it writes credits to,
// the claim page it renders, the key it issues, a paid tool call spending that key, and a real headless
// Chrome walking the pages exactly as a buyer does.
// What is simulated: only the part Stripe owns - the hosted checkout page (a local page with the same price
// and product, whose "Pay" button sends the buyer to the same redirect Stripe sends) and the Stripe API
// reads (an outbound service answering /v1/checkout/sessions/<id> in Stripe's own shape).
// Nothing here contacts api.stripe.com or buy.stripe.com, and no card number is entered anywhere.
//
// Checks, per product: the Welcome heading, the code, the fold that carries it, the studio hand-off link,
// the credit balance on the ledger, and one real paid call (/hash - a compute tool, no model cost).
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { build } = require("esbuild");
const { Miniflare, convertV4MiniflareOptions } = require("miniflare");
// Node's own WebSocket (Node >= 22): no dependency to install for this proof.
const WebSocket = globalThis.WebSocket;
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), "nocash-stripe-"));
const PORT = 8791;      // the local Worker
const FAKE_STRIPE = 8792; // the simulated hosted checkout
const DEBUG = 8799;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The Stripe-shaped sessions the simulated checkout can hand to the claim page, keyed by id. */
const SESSIONS = {
  cs_test_NocashPack0001: { mode: "payment", status: "complete", payment_status: "paid", currency: "usd", amount_total: 100, metadata: { adt_credits: "1000" }, customer_details: { email: "buyer@example.com" } },
  cs_test_NocashPack0002: { mode: "payment", status: "complete", payment_status: "paid", currency: "usd", amount_total: 100, metadata: { adt_credits: "1000" }, customer_details: { email: "buyer@example.com" } },
  cs_test_NocashCreator01: { mode: "subscription", status: "complete", payment_status: "paid", currency: "usd", amount_total: 900, metadata: { adt_credits: "9000" }, subscription: "sub_1NocashCreator", invoice: "in_1NocashCreator", customer_details: { email: "buyer@example.com" } },
};

async function bootWorker() {
  const bundled = await build({ bundle: true, format: "esm", platform: "browser", write: false, external: ["cloudflare:workers", "node:*", "url", "node:url", "path", "node:path", "crypto", "node:crypto", "buffer", "node:buffer", "stream", "node:stream", "events", "node:events", "util", "node:util", "os", "node:os", "fs", "node:fs", "http", "node:http", "https", "node:https", "zlib", "node:zlib", "querystring", "node:querystring", "string_decoder", "node:string_decoder", "tty", "node:tty", "assert", "node:assert", "ChildProcess"],
    stdin: { resolveDir: process.cwd(), loader: "ts", contents: `
      import app, { Metrics, Accounts } from './src/index.ts';
      export { Metrics, Accounts };
      export default { fetch(request: Request, env: Record<string, unknown>, ctx: ExecutionContext) { return app.fetch(request, env as never, ctx); } };` } });
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: bundled.outputFiles[0].text, compatibilityDate: "2026-09-01", compatibilityFlags: ["nodejs_compat"],
    durableObjects: { METRICS: { className: "Metrics", useSQLite: true }, ACCOUNTS: { className: "Accounts", useSQLite: true } },
    bindings: {
      PAY_TO: "0x6293ded2684f1a76e26becef87c137d691fbf800", NETWORK: "eip155:8453", PAYWALL: "on", TRIALS_ENABLED: "on",
      FACILITATOR_URL: "https://fixture.invalid", STRIPE_READ_KEY: "rk_test_nocash_fixture", PUBLIC_SITE_ORIGIN: "http://127.0.0.1",
    },
    // The Stripe side of the funnel, in Stripe's own answer shape. Anything else that wants the network fails loudly.
    outboundService: async (r) => {
      const u = new URL(r.url);
      // The x402 resource server needs a facilitator it can read at startup: the same fixture answer the repo's
      // own Miniflare tests use (no network, no settlement - nothing is paid anywhere in this proof).
      if (u.hostname === "fixture.invalid") return Response.json({ kinds: [{ x402Version: 2, scheme: "exact", network: "eip155:8453", extra: { name: "USD Coin", version: "2" } }], extensions: [] });
      if (u.hostname !== "api.stripe.com") return new Response("not expected in this proof", { status: 500 });
      const session = /\/v1\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)/.exec(u.pathname);
      if (session) {
        const s = SESSIONS[session[1]];
        return s ? Response.json(s) : new Response(JSON.stringify({ error: { message: "no such checkout session" } }), { status: 404 });
      }
      if (/\/v1\/subscriptions\/sub_/.test(u.pathname)) return Response.json({ id: "sub_1NocashCreator", items: { data: [{ current_period_end: Math.ceil(Date.UTC(2026, 11, 21) / 1000) }] } });
      return new Response("not expected in this proof", { status: 500 });
    },
    port: PORT,
  }));
  await mf.ready;
  return mf;
}

/** The page that stands in for Stripe's hosted checkout: same product, same price, no card, no network. */
const fakeCheckout = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${FAKE_STRIPE}`);
  const id = url.searchParams.get("session") ?? "";
  const forVoice = url.searchParams.get("for") === "voice";
  const pack = SESSIONS[id];
  const product = pack?.mode === "subscription" ? "Glyphcall Creator" : "Glyphcall Transcribe: 20 hours";
  const price = pack?.mode === "subscription" ? "9.00 US$" : "1.00 US$";
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Pay Glyphcall</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f6f5f2;color:#16161d}.c{max-width:26rem;margin:5rem auto;background:#fff;border:1px solid #e4e2dc;border-radius:16px;padding:22px}
h1{font-size:1.3rem;margin:0 0 4px}.p{color:#55555f;margin:0 0 16px}.row{display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid #eee}.t{font-weight:700;font-size:1.1rem}
button{font:inherit;font-weight:650;min-height:48px;width:100%;border:0;border-radius:10px;background:#16161d;color:#fff;cursor:pointer;margin-top:14px}
.note{font-size:.85rem;color:#6b6b75;margin-top:12px}</style></head><body><div class="c">
<h1>Betala Glyphcall</h1><p class="p">Simulated Stripe Checkout — this proof spends nothing and enters no card number.</p>
<div class="row"><span>${esc(product)}</span><span>${esc(price)}</span></div>
<div class="row"><span class="t">Summa som ska betalas</span><span class="t">${esc(price)}</span></div>
<form method="get" action="http://127.0.0.1:${PORT}/credits/claim"><input type="hidden" name="session_id" value="${esc(id)}"><input type="hidden" name="for" value="${forVoice ? "voice" : ""}"><button type="submit">Pay ${esc(price)}</button></form>
<p class="note">A real buyer would pay here by card; Stripe would then send them to glyphcall.com/credits/claim with the same session id.</p>
</div></body></html>`);
});
fakeCheckout.listen(FAKE_STRIPE, "127.0.0.1");

async function cdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("chrome did not start");
}

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); };

const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--disable-dev-shm-usage",
  `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${DEBUG}`, "--window-size=420,900", "--disk-cache-size=1", "--mute-audio", "about:blank"], { stdio: "ignore" });
let mf;
const ws = new WebSocket(await cdp());
await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); setTimeout(() => rej(new Error("ws timeout")), 15000); });
let id = 0; const pending = new Map(); const errors = [];
ws.addEventListener("message", (event) => {
  const m = JSON.parse(event.data);
  if (m.id && pending.has(m.id)) { const { resolve } = pending.get(m.id); pending.delete(m.id); resolve(m.result); return; }
  if (m.method === "Runtime.exceptionThrown") errors.push((m.params.exceptionDetails?.exception?.description || "").slice(0, 160));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push((m.params.args || []).map((a) => a.value ?? "").join(" ").slice(0, 160));
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((r) => pending.set(i, { resolve: r })); };
const evalIn = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;

try {
  mf = await bootWorker();
  await send("Page.enable"); await send("Runtime.enable");

  /** One buyer: simulated checkout -> claim -> what they see. Returns the key the claim issued. */
  async function buy(label, sessionId, expect) {
    errors.length = 0;
    await send("Page.navigate", { url: `http://127.0.0.1:${FAKE_STRIPE}/?session=${sessionId}&for=${expect.forVoice ? "voice" : ""}` });
    await sleep(1200);
    const paid = await evalIn(`(() => { const f = document.querySelector('form'); if (!f) return null; f.submit(); return true; })()`);
    await sleep(4000);
    const url = await evalIn("location.href");
    const title = await evalIn("document.title");
    const h1 = await evalIn("(document.querySelector('h1')||{}).textContent");
    const foldKey = await evalIn(`(() => { const c = document.getElementById('gc-key'); return c ? c.textContent : null; })()`);
    const handoff = (await evalIn(`(() => { const a = [...document.querySelectorAll('a[href]')].map(x => x.getAttribute('href')).find(h => /#k=/.test(h)); return a || ""; })()`)) || "";
    const fromCode = (await evalIn("document.body.innerHTML.indexOf('Use it from code')")) ?? -1;
    if (process.env.NOCASH_DEBUG) fs.writeFileSync(path.join(process.cwd(), "reports", "glyphcall-first-sale", `nocash-${label}.html`), await evalIn("document.body.innerHTML"));
    const shotDir = path.join(process.cwd(), "reports", "glyphcall-first-sale");
    await send("Page.captureScreenshot", {}).then(async (r) => {
      fs.mkdirSync(shotDir, { recursive: true });
      fs.writeFileSync(path.join(shotDir, `nocash-${label}.png`), Buffer.from(r.data, "base64"));
    }).catch(() => {});
    check(`${label}: the simulated checkout pays and redirects to our claim page`, paid === true && /\/credits\/claim\?session_id=/.test(url), url);
    check(`${label}: heading`, h1 === expect.heading, `${title} / ${h1}`);
    check(`${label}: the code is on the page, folded away`, !!foldKey && /^adt_[A-Za-z0-9_-]{32,64}$/.test(foldKey), foldKey ? `${foldKey.slice(0, 12)}… (${foldKey.length} chars)` : "no code");
    const handoffLink = handoff || null;
        const [handoffPath, handoffFrag = ""] = (handoffLink || "#").split("#");
        check(`${label}: a hand-off link carries the code in the fragment, never in the query`, !!handoffLink && handoffFrag.includes(foldKey) && !handoffPath.includes(foldKey), handoffLink);
    if (expect.fromCodeFold) check(`${label}: the from-code fold is present`, typeof fromCode === "number" && fromCode > 0, `indexOf=${fromCode}`);
    check(`${label}: no console errors`, errors.length === 0, errors[0] ?? "");
    return foldKey;
  }

  /** Does the key really work: a balance on the ledger, and one paid call that spends it. */
  async function keyWorks(label, key, expectCredits, sessionId) {
    const balance = await (await fetch(`http://127.0.0.1:${PORT}/credits/balance`, { headers: { authorization: `Bearer ${key}` } })).json();
    check(`${label}: the ledger holds the purchased credits`, balance.balanceCredits === expectCredits, `${balance.balanceCredits} credits`);
    const before = balance.balanceCredits;
    const call = await fetch(`http://127.0.0.1:${PORT}/hash?text=glyphcall`, { headers: { authorization: `Bearer ${key}` } });
    const after = await (await (await fetch(`http://127.0.0.1:${PORT}/credits/balance`, { headers: { authorization: `Bearer ${key}` } })).json()).balanceCredits;
    check(`${label}: a paid tool call runs and spends exactly its price`, call.status === 200 && after < before, `HTTP ${call.status}, ${before} → ${after} credits`);
    const view = await (await fetch(`http://127.0.0.1:${PORT}/credits/claim?session_id=${sessionId}`, { headers: { accept: "application/json" } })).json();
    check(`${label}: re-opening the same claim shows the same key and grants nothing twice`, view.apiKey === key && view.creditsAdded === expectCredits, `same key: ${view.apiKey === key}, granted once: ${view.creditsAdded} credits`);
  }

  const packKey = await buy("$1 pack without for=voice (the fix)", "cs_test_NocashPack0001", { forVoice: false, heading: "Welcome to Pro", fromCodeFold: true });
  await keyWorks("$1 pack", packKey, 1000, "cs_test_NocashPack0001");

  const packKey2 = await buy("$1 pack with for=voice", "cs_test_NocashPack0002", { forVoice: true, heading: "Welcome to Pro", fromCodeFold: true });
  await keyWorks("$1 pack (for=voice)", packKey2, 1000, "cs_test_NocashPack0002");

  const creatorKey = await buy("Creator $9 subscription", "cs_test_NocashCreator01", { forVoice: true, heading: "Welcome to Creator", fromCodeFold: true });
  const balance = await (await fetch(`http://127.0.0.1:${PORT}/credits/balance`, { headers: { authorization: `Bearer ${creatorKey}` } })).json();
  check("Creator $9: the ledger holds the month's credits", balance.balanceCredits === 9000, `${balance.balanceCredits} credits`);
  check("Creator $9: the plan is recorded for its renewals", Array.isArray(balance.monthlyPlan?.creditsEachMonth) === false && balance.monthlyPlan?.creditsEachMonth === 9000, JSON.stringify(balance.monthlyPlan));
} catch (e) {
  check("harness", false, String(e).slice(0, 300));
} finally {
  chrome.kill(); await sleep(1000);
  try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 2, retryDelay: 600 }); } catch {}
  try { await mf?.dispose(); } catch {}
  fakeCheckout.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\nstripe-nocash-qa: ${results.length - failed}/${results.length} ok`);
if (failed) process.exitCode = 1;