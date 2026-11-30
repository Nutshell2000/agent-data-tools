// Measures the rendered top bar from local source (no network): writes each page's HTML to a temp directory,
// then drives headless Chrome over those files at desktop and phone widths and reports layout defects
// (tap-target height, wrapped header rows, off-screen dropdown panels, horizontal page overflow).
// Usage: node tools/topbar-layout-qa.mjs
import { buildSync } from "esbuild";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.TOPBAR_PORT || 47873);
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "topbar-layout-"));

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const home = load("src/lib/home-page.ts");
const start = load("src/lib/start-page.ts");
const pricing = load("src/lib/pricing-page.ts");
const pro = load("src/lib/voice-pro.ts");
const alt = load("src/lib/alternatives-page.ts");
const localeMod = load("src/lib/i18n/locales.ts");
const prices = { long: "$0.05", short: "$0.01", summary: "$0.05" };
const pages = {
  "/": localeMod.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" }), "https://glyphcall.com", "en"),
  "/sv/": localeMod.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "sv" }), "https://glyphcall.com", "sv"),
  "/es/": localeMod.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "es" }), "https://glyphcall.com", "es"),
  "/de/": localeMod.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "de" }), "https://glyphcall.com", "de"),
  "/fr/": localeMod.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "fr" }), "https://glyphcall.com", "fr"),
  "/start": localeMod.withLanguages(start.startPage("https://glyphcall.com"), "https://glyphcall.com", "en", "sv", { offerSite: true }),
  "/pricing": localeMod.withLanguages(pricing.pricingPage("https://glyphcall.com", prices), "https://glyphcall.com", "en"),
  "/transcribe-pro": localeMod.withLanguages(pro.voiceProPage("https://glyphcall.com", prices), "https://glyphcall.com", "en"),
  "/alternatives/elevenlabs": localeMod.withLanguages(alt.alternativesElevenLabsPage("https://glyphcall.com", prices), "https://glyphcall.com", "en"),
};
const files = {};
for (const [name, html] of Object.entries(pages)) {
  const p = path.join(DIR, name === "/" ? "index.html" : `${name.replace(/^\//, "").replace(/\/$/, "").replace(/\//g, "__")}.html`);
  files[name] = p;
  fs.writeFileSync(p, html);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "topbar-layout-"))}`,
  "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "about:blank",
], { stdio: "ignore" });
let page;
for (let i = 0; i < 60 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find((t) => t.type === "page"); } catch {}
  if (!page) await sleep(250);
}
if (!page) throw new Error("chrome did not start");
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
let id = 0;
const pending = new Map();
ws.on("message", (raw) => {
  const m = JSON.parse(raw);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
  }
});
const send = (method, params = {}) => {
  const i = ++id;
  ws.send(JSON.stringify({ id: i, method, params }));
  return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej }));
};
const evalJs = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
  return r.result.value;
};
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");

const MEASURE = `(() => {
  const h = document.querySelector('header.nav');
  if (!h) return { error: 'no header' };
  const wrap = h.querySelector('.wrap');
  const r = h.getBoundingClientRect();
  const links = [...h.querySelectorAll('a')].map((a) => {
    const b = a.getBoundingClientRect();
    return {
      text: (a.textContent || '').trim().slice(0, 28), href: a.getAttribute('href'),
      h: Math.round(b.height), w: Math.round(b.width),
      visible: b.width > 0 && b.height > 0 && getComputedStyle(a).display !== 'none',
      zone: a.closest('.gc-langpick') ? 'lang' : a.closest('.menu') ? 'menu' : a.closest('.dd') ? 'dd' : a.closest('nav') ? 'nav' : 'other',
    };
  });
  const summaries = [...h.querySelectorAll('summary')].map((s) => {
    const b = s.getBoundingClientRect();
    return { text: (s.textContent || '').trim().slice(0, 20), h: Math.round(b.height), w: Math.round(b.width), visible: b.width > 0 && getComputedStyle(s).display !== 'none' };
  });
  const langPanel = (() => {
    const d = h.querySelector('.gc-langpick');
    if (!d) return null;
    const b = d.querySelector('div').getBoundingClientRect();
    return { h: Math.round(b.height), w: Math.round(b.width), right: Math.round(b.right), inViewport: b.left >= -1 && b.right <= innerWidth + 1 };
  })();
  return {
    headerHeight: Math.round(r.height), wrapScroll: wrap.scrollWidth, wrapClient: wrap.clientWidth,
    docScroll: document.documentElement.scrollWidth, docClient: document.documentElement.clientWidth,
    links, summaries, langPanel,
  };
})()`;

const report = {};
// Every width a real device uses: 320px is the smallest phone, 1440 the widest laptop, and 720/960 are the
// two breakpoints the header's own CSS switches at (the nav hides at 960, Sign in at 600).
const WIDTHS = [[320, 800, "w320"], [360, 800, "w360"], [390, 844, "w390"], [414, 896, "w414"], [600, 900, "w600"], [720, 900, "w720"], [960, 900, "w960"], [1024, 900, "w1024"], [1280, 900, "w1280"], [1440, 900, "w1440"]];
for (const [w, hgt, label] of WIDTHS) {
  // Phone widths emulate a phone (touch + the viewport meta honoured); the wider ones are desktop windows.
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: hgt, deviceScaleFactor: 1, mobile: w <= 600 });
  for (const [name, file] of Object.entries(files)) {
    await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
    await sleep(900);
    report[`${label} ${name}`] = await evalJs(MEASURE);
  }
}
const findings = [];
for (const [k, m] of Object.entries(report)) {
  if (m.error) { findings.push(`no header: ${k}`); continue; }
  if (m.wrapScroll > m.wrapClient + 1) findings.push(`${k}: top-bar row overflows (${m.wrapScroll} > ${m.wrapClient})`);
  if (m.docScroll > m.docClient + 1) findings.push(`${k}: page overflows horizontally`);
  if (k.startsWith("phone")) {
    if (m.headerHeight > 70) findings.push(`${k}: phone top bar is ${m.headerHeight}px tall (two rows?)`);
    for (const l of m.links) {
      if (l.visible && l.zone !== "dd" && l.h > 0 && l.h < 40) findings.push(`${k}: tap target "${l.text || l.href}" is ${l.h}px tall`);
    }
    for (const s of m.summaries) {
      if (s.visible && s.h < 40) findings.push(`${k}: menu button "${s.text}" is ${s.h}px tall`);
    }
  }
  if (m.langPanel && !m.langPanel.inViewport) findings.push(`${k}: language panel leaves the viewport (right ${m.langPanel.right})`);
}
ws.close();
try { child.kill("SIGKILL"); } catch {}
console.log(JSON.stringify(findings, null, 1));
const out = path.join(os.tmpdir(), "topbar-layout", "report.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ report, findings }, null, 2));
console.log("report: " + out);