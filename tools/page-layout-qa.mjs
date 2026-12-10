// Full-page layout audit for www.glyphcall.com, measured (read-only). The top-bar sweep found the bar's
// defects; this covers everything below it on every consumer page, at the widths real people use.
// For each page x width it reports: horizontal page overflow, elements that stick out of the viewport,
// clickable targets too small for a thumb, controls without an accessible name, and the page's weight.
// Usage: node tools/page-layout-qa.mjs [--pages a,b] [--widths 320,390]
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.PL_PORT || 47895);
const ORIGIN = process.env.PL_ORIGIN || "https://www.glyphcall.com";
const arg = (name, dflt) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3).split(",") : dflt; };
const PAGES = arg("pages", ["/", "/pricing", "/start", "/account", "/sv/", "/es/", "/de/", "/fr/", "/id/", "/th/", "/zh/", "/ru/", "/uk/", "/hi/", "/lt/", "/nl/", "/pt/", "/alternatives/elevenlabs", "/transcribe-pro", "/contact", "/about", "/faq", "/docs"]);
const WIDTHS = arg("widths", [320, 390, 768, 1280]).map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "pl-"))}`,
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
let id = 0; const pending = new Map();
ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej })); };
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable"); await send("Network.enable");

const AUDIT = (w) => `(() => {
  const cw = document.documentElement.clientWidth;
  const out = [];
  // Two things a page does on purpose that look like defects: the skip link is parked off-screen until it is
  // focused, and a decorative logo is aria-hidden and unfocusable next to the real brand link.
  const skip = (el) => el.classList.contains('skip') || el.closest('.skip') || el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]') || el.closest('.sr');
  // A control without an accessible name is unusable with a screen reader and ambiguous for everyone.
  for (const el of document.querySelectorAll('a,button')) {
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1) continue;
    if (skip(el)) continue;
    const name = (el.getAttribute('aria-label') || el.textContent || '').trim() || el.getAttribute('title') || '';
    if (!name) out.push({ kind: 'no-name', text: el.outerHTML.slice(0, 70) });
  }
  // A clickable target too small for a thumb (44px is the guideline; 40 is where it gets hard).
  for (const el of document.querySelectorAll('a,button,summary')) {
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1 || getComputedStyle(el).display === 'none') continue;
    if (skip(el)) continue;
    if (b.height < 40 && b.width < 400) out.push({ kind: 'small-target', h: Math.round(b.height), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 34) });
  }
  // Anything that sticks out sideways, which on a phone means a sideways scroll.
  for (const el of document.querySelectorAll('body *')) {
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1) continue;
    if (skip(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'hidden') continue;
    let scroller = el.parentElement, inScroller = false;
    while (scroller && scroller !== document.body) { const s = getComputedStyle(scroller); if (s.overflowX === 'auto' || s.overflowX === 'scroll' || s.overflowX === 'hidden') { inScroller = true; break; } scroller = scroller.parentElement; }
    if (inScroller) continue;
    if (b.right > cw + 1 || b.left < -1) out.push({ kind: 'overflow', tag: el.tagName + '.' + String(el.className).split(' ')[0].slice(0, 24), right: Math.round(b.right), left: Math.round(b.left), text: (el.textContent || '').trim().slice(0, 34) });
  }
  const imgs = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt'));
  return { pageOverflow: document.documentElement.scrollWidth - cw, height: document.documentElement.scrollHeight, out: out.slice(0, 25), imgsNoAlt: imgs.length, width: cw };
})()`;

try {
  const rows = [];
  for (const w of WIDTHS) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w <= 768 });
    for (const p of PAGES) {
      const label = `${w} ${p}`;
      try {
        await send("Page.navigate", { url: ORIGIN + p });
        await sleep(2600);
        const r = await evalJs(AUDIT(w));
        const seen = new Map();
        for (const f of r.out) { const k = `${f.kind}:${f.tag || f.text}:${f.h ?? f.right ?? 0}`; if (!seen.has(k)) seen.set(k, f); }
        const problems = [...seen.values()];
        rows.push({ label, ...r, out: problems });
        const byKind = problems.reduce((a, x) => ({ ...a, [x.kind]: (a[x.kind] ?? 0) + 1 }), {});
        const flag = (r.pageOverflow > 1 ? ` OVERFLOW+${r.pageOverflow}` : "") + (problems.length ? ` ${Object.entries(byKind).map(([k, v]) => `${k}x${v}`).join(",")}` : "");
        console.log(`${label.padEnd(30)} ${String(r.height).padStart(6)}px tall${flag}`);
        for (const f of problems.slice(0, 5)) console.log(`      - ${JSON.stringify(f).slice(0, 150)}`);
      } catch (e) { console.log(`${label.padEnd(30)} ERROR ${String(e).slice(0, 90)}`); }
    }
  }
  const summary = rows.reduce((a, r) => {
    for (const f of r.out) { const k = `${r.label.split(' ')[1]} ${f.kind}`; (a[k] ??= { count: 0 }); a[k].count++; }
    return a;
  }, {});
  console.log("\n=== problems by page and kind ===");
  for (const [k, v] of Object.entries(summary).sort((a, b) => b[1].count - a[1].count)) console.log(`  ${k.padEnd(44)} ${v.count}`);
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}