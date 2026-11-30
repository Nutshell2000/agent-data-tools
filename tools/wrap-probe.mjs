// Renders the pages that show the top bar locally, then drives Chrome over them and reports which header
// children sit on which row at each phone width, plus any element overflowing the page (read-only).
// Usage: node tools/wrap-probe.mjs
import { buildSync } from "esbuild";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.TOPBAR_PORT || 47877);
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
const L = load("src/lib/i18n/locales.ts");
const prices = { long: "$0.05", short: "$0.01", summary: "$0.05" };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wrap-html-"));
const pages = {
  "/": L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" }), "https://glyphcall.com", "en"),
  "/sv/": L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "sv" }), "https://glyphcall.com", "sv"),
  "/pricing": L.withLanguages(pricing.pricingPage("https://glyphcall.com", prices), "https://glyphcall.com", "en"),
  "/start": L.withLanguages(start.startPage("https://glyphcall.com"), "https://glyphcall.com", "en", "sv", { offerSite: true }),
};
const files = {};
for (const [name, html] of Object.entries(pages)) {
  const p = path.join(dir, name === "/" ? "index.html" : `${name.replace(/^\//, "").replace(/\//g, "__")}.html`);
  files[name] = p;
  fs.writeFileSync(p, html);
}

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "wrap-"))}`,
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
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable");

const probe = `(() => {
  const h = document.querySelector('header.nav');
  const wrap = h.querySelector('.wrap');
  const rows = {};
  for (const el of wrap.children) {
    const b = el.getBoundingClientRect();
    const key = 'row@' + Math.round(b.top);
    rows[key] = (rows[key] || []).concat((el.className || el.tagName) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
  }
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const b = el.getBoundingClientRect();
    if (b.right > document.documentElement.clientWidth + 1 && b.width > 0) out.push(el.tagName + '.' + String(el.className).split(' ')[0] + ' w=' + Math.round(b.width) + ' text=' + (el.textContent || '').trim().slice(0, 26));
  }
  return { rows, header: Math.round(h.getBoundingClientRect().height), overflow: out.slice(0, 4) };
})()`;

try {
  for (const [w, label] of [[320, "w320"], [360, "w360"], [390, "w390"], [414, "w414"], [600, "w600"], [960, "w960"]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: w <= 600 });
    for (const [name, file] of Object.entries(files)) {
      await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
      await sleep(700);
      const r = await evalJs(probe);
      const over = r.overflow.length ? "  OVERFLOW " + r.overflow.map((o) => o.split(" text=").pop()).join("; ") : "";
      console.log(`${label} ${name.padEnd(9)} header=${String(r.header).padStart(3)}${over}`);
      if (Object.keys(r.rows).length > 1) for (const [k, v] of Object.entries(r.rows)) console.log(`      ${k}: ${v.join(" · ")}`);
    }
  }
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}