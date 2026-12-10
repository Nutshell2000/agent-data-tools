// Every locale front page at every width, measured (read-only). The 320px sweep covered nine English pages
// and five locales; this walks all 14 languages at 320/390/768/1280 and reports the same defects, because the
// long translations are where a layout breaks and the English page cannot show it.
// Usage: node tools/locale-layout-qa.mjs
import { buildSync } from "esbuild";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const require = createRequest();
function createRequest() { try { return createRequire(import.meta.url); } catch { return null; } }
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.LL_PORT || 47865);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const home = load("src/lib/home-page.ts");
const L = load("src/lib/i18n/locales.ts");
const DIR = path.join(os.tmpdir(), "locale-layout");
fs.mkdirSync(DIR, { recursive: true });
const files = {};
for (const lang of L.OTHER_LANGS) {
  const p = path.join(DIR, `${lang}.html`);
  files[lang] = p;
  fs.writeFileSync(p, L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang }), "https://glyphcall.com", lang));
}

const child = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "ll-"))}`, "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "about:blank"], { stdio: "ignore" });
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

const PROBE = `(() => {
  const cw = document.documentElement.clientWidth;
  const skip = (el) => el.classList.contains('skip') || el.closest('.skip,.sr,[aria-hidden=\"true\"]');
  const small = [...document.querySelectorAll('a,button,summary')].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.height < 40 && getComputedStyle(el).display !== 'none' && !skip(el); }).map((el) => ({ h: Math.round(el.getBoundingClientRect().height), t: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 26) }));
  const wide = [...document.querySelectorAll('body *')].filter((el) => { const b = el.getBoundingClientRect(); if (b.width < 1 || skip(el)) return false; const cs = getComputedStyle(el); if (cs.overflowX !== 'visible') return false; let s = el.parentElement; while (s && s !== document.body) { if (getComputedStyle(s).overflowX !== 'visible') return false; s = s.parentElement; } return b.right > cw + 1 || b.left < -1; }).map((el) => ({ w: Math.round(el.getBoundingClientRect().width), t: (el.textContent || '').trim().slice(0, 40), tag: el.tagName + '.' + String(el.className).split(' ')[0] }));
  const clipped = [...document.querySelectorAll('h1,h2,h3,p,li,td,th')].filter((el) => el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible').map((el) => (el.textContent || '').trim().slice(0, 30));
  return { cw, docScroll: document.documentElement.scrollWidth - cw, small, wide: wide.slice(0, 5), clipped: clipped.slice(0, 5), height: document.documentElement.scrollHeight };
})()`;

try {
  const rows = [];
  for (const [w, hgt, label] of [[320, 800, "320"], [390, 844, "390"], [768, 1024, "768"], [1280, 900, "1280"]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: hgt, deviceScaleFactor: 1, mobile: w <= 768 });
    for (const [lang, file] of Object.entries(files)) {
      await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
      await sleep(1100);
      const r = await evalJs(PROBE);
      rows.push({ label, lang, ...r });
      const flags = [];
      if (r.docScroll > 1) flags.push(`OVERFLOW+${r.docScroll}`);
      if (r.small.length) flags.push(`small x${r.small.length} (${r.small.slice(0, 3).map((s) => `${s.h}px "${s.t}"`).join(", ")})`);
      for (const x of r.wide) flags.push(`wide ${x.w}px "${x.t}"`);
      for (const c of r.clipped) flags.push(`clipped "${c}"`);
      if (flags.length) console.log(`${label} /${lang} ${flags.join(" | ")}`);
    }
  }
  const problems = rows.filter((r) => r.docScroll > 1 || r.small.length || r.wide.length || r.clipped.length);
  console.log(`\n${rows.length} page/width combinations, ${problems.length} with defects`);
  const byLang = {};
  for (const p of problems) (byLang[p.lang] ??= []).push(p.label);
  console.log("locales with defects: " + Object.entries(byLang).map(([l, w]) => `${l} (${w.join(",")})`).join(" · "));
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}