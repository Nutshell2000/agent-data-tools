// Proves the two body-layout fixes (1 Dec 2026) on the locally rendered pages, before they ship.
//   1. the German front page's start-question button overflowed the page by 20px on a 320px phone
//   2. links inside running text were 19-20px tap targets
// Renders the pages from source, then drives Chrome over them. Usage: node tools/body-layout-qa.mjs [origin]
import { buildSync } from "esbuild";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.BL_PORT || 47899);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const home = load("src/lib/home-page.ts");
const pricing = load("src/lib/pricing-page.ts");
const start = load("src/lib/start-page.ts");
const pro = load("src/lib/voice-pro.ts");
const alt = load("src/lib/alternatives-page.ts");
const accounts = load("src/lib/account-routes.ts");
const L = load("src/lib/i18n/locales.ts");
const prices = { long: "$0.05", short: "$0.01", summary: "$0.05" };
const DIR = path.join(os.tmpdir(), "body-layout");
fs.mkdirSync(DIR, { recursive: true });
const ACCOUNT_PAGE = typeof accounts.accountPage === "function" ? accounts.accountPage("https://glyphcall.com") : null;
const pages = {
  "/": L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" }), "https://glyphcall.com", "en"),
  "/de/": L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "de" }), "https://glyphcall.com", "de"),
  "/sv/": L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "sv" }), "https://glyphcall.com", "sv"),
  "/es/": L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "es" }), "https://glyphcall.com", "es"),
  "/fr/": L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "fr" }), "https://glyphcall.com", "fr"),
  "/pricing": L.withLanguages(pricing.pricingPage("https://glyphcall.com", prices), "https://glyphcall.com", "en"),
  "/start": L.withLanguages(start.startPage("https://glyphcall.com"), "https://glyphcall.com", "en", "sv", { offerSite: true }),
  "/transcribe-pro": L.withLanguages(pro.voiceProPage("https://glyphcall.com", prices), "https://glyphcall.com", "en"),
  "/alternatives/elevenlabs": L.withLanguages(alt.alternativesElevenLabsPage("https://glyphcall.com", prices), "https://glyphcall.com", "en"),
  ...(ACCOUNT_PAGE ? { "/account": ACCOUNT_PAGE } : {}),
};
const files = {};
for (const [name, html] of Object.entries(pages)) {
  const p = path.join(DIR, name === "/" ? "index.html" : `${name.replace(/^\//, "").replace(/\//g, "__")}.html`);
  files[name] = p;
  fs.writeFileSync(p, html);
}

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "bl-"))}`,
  "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "about:blank",
], { stdio: "ignore" });
let page;
for (let i = 0; i < 60 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find((t) => t.type === "page"); } catch {}
  if (!page) await sleep(250);
}
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
let id = 0; const pending = new Map();
ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej })); };
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 900, deviceScaleFactor: 1, mobile: true });

const PROBE = `(() => {
  const cw = document.documentElement.clientWidth;
  const skip = (el) => el.classList.contains('skip') || el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"],.skip,.sr');
  const overflow = [];
  for (const el of document.querySelectorAll('body *')) {
    const b = el.getBoundingClientRect();
    if (b.width < 1 || skip(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'hidden') continue;
    let s = el.parentElement, inScroller = false;
    while (s && s !== document.body) { const st = getComputedStyle(s); if (st.overflowX === 'auto' || st.overflowX === 'scroll' || st.overflowX === 'hidden') { inScroller = true; break; } s = s.parentElement; }
    if (!inScroller && (b.right > cw + 1 || b.left < -1)) overflow.push({ tag: el.tagName + '.' + String(el.className).split(' ')[0], w: Math.round(b.width), right: Math.round(b.right), text: (el.textContent || '').trim().slice(0, 34) });
  }
  const small = [...document.querySelectorAll('a,button,summary')].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.height < 40 && getComputedStyle(el).display !== 'none' && !skip(el); }).map((el) => ({ h: Math.round(el.getBoundingClientRect().height), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30) }));
  const uniq = {}; for (const s of small) uniq[s.h + 'px ' + s.text] = 1;
  return { cw, docScroll: document.documentElement.scrollWidth, overflow: overflow.slice(0, 6), small: Object.keys(uniq).slice(0, 10), smallCount: small.length };
})()`;

try {
  for (const [name, file] of Object.entries(files)) {
    await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
    await sleep(1400);
    const r = await evalJs(PROBE);
    const ov = r.docScroll > r.cw + 1 ? ` OVERFLOW+${r.docScroll - r.cw}` : "";
    console.log(`${name.padEnd(24)} 320px phone${ov} | small targets: ${r.smallCount}`);
    for (const o of r.overflow) console.log(`     OVERFLOW ${o.tag} w=${o.w} right=${o.right} :: ${JSON.stringify(o.text)}`);
    for (const s of r.small.slice(0, 6)) console.log(`     small ${s}`);
  }
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}