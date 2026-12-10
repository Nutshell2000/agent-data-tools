// /status and /credits, rendered from source, at every width (2 Dec 2026 measured live: 100 and 79 small tap
// targets; the handoff to their lanes was never landed, so this lane measures and fixes them itself).
// They were absent from every rendered sweep - the body sweep covers ten consumer pages, the locale sweep the
// 13 front pages, the legal sweep the legal cluster and /docs - and each carries its own stylesheet, so the
// shared site-style.ts thumb rule never reached them either. Usage: node tools/status-credits-layout-qa.mjs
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
const PORT = Number(process.env.SC_PORT || 47873);
const WIDTHS = (process.env.SC_WIDTHS || "320,390,768,1280").split(",").map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const status = load("src/lib/status-page.ts");
const routes = load("src/lib/credit-routes.ts");
const { Hono } = require("hono");

// The /status report shape (src/lib/status-page.ts), filled with numbers that render every block: the KPI
// cards, the per-day table, the per-tool table with failures and the unsettled-attempts note.
const report = {
  windowDays: 7,
  coverage: { sinceUtc: "2026-12-02T00:00:00Z", throughUtc: "2026-12-09T00:00:00Z", observedDays: 7, missingDays: 0, recentObservedDays: 3, recentMissingDays: 0, note: "" },
  served: 6445, serverErrors: 2, paidFailures: 11, unsettledAttempts: 35, successRate: 0.997,
  recent: { days: 3, served: 3000, serverErrors: 1, successRate: 0.999 }, medianDailySuccessRate: 0.997, daysAt99: 7,
  byDay: ["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"].map((d) => ({ day: d, served: 920, serverErrors: 0, paidFailures: 2, successRate: 0.998 })),
  tools: [
    { path: "/scrape", served: 40, serverErrors: 0, buyerErrors: 3, paidFailures: 2, successRate: 1, lastSuccessAt: "2026-12-09T09:00:00Z" },
    { path: "/weather/forecast", served: 380, serverErrors: 1, buyerErrors: 0, paidFailures: 0, successRate: 0.997, lastSuccessAt: "2026-12-09T09:30:00Z" },
  ],
};
const STATUS_HTML = status.statusPage("https://glyphcall.com", report, "A note about this page.", "Glyphcall");

// /credits through the real route, the way the repo's own tests drive it (a Hono app + a fake env), on the
// Glyphcall origin so the consumer version renders.
const app = new Hono(); app.route("/", routes.credits);
const res = await app.fetch(new Request("https://glyphcall.com/credits", { headers: { accept: "text/html" } }), { STRIPE_READ_KEY: "sk_test_qa", PUBLIC_BRAND: "Glyphcall" });
const CREDITS_HTML = await res.text();

const DIR = path.join(os.tmpdir(), "status-credits-layout");
fs.mkdirSync(DIR, { recursive: true });
const files = { "/status": path.join(DIR, "status.html"), "/credits": path.join(DIR, "credits.html") };
fs.writeFileSync(files["/status"], STATUS_HTML);
fs.writeFileSync(files["/credits"], CREDITS_HTML);

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "sc-"))}`,
  "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "about:blank",
], { stdio: "ignore" });
let page;
for (let n = 0; n < 60 && !page; n++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find((t) => t.type === "page"); } catch {}
  if (!page) await sleep(250);
}
if (!page) throw new Error("chrome did not start");
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
let id = 0; const pending = new Map();
ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } });
const send = (method, params = {}) => { const n = ++id; ws.send(JSON.stringify({ id: n, method, params })); return new Promise((res, rej) => pending.set(n, { resolve: res, reject: rej })); };
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");

// The same checks the live and rendered body sweeps run: horizontal overflow, elements wider than the
// viewport, tap targets under 40px, and controls without an accessible name. Two intentional looks are
// skipped: the off-screen skip link and the aria-hidden brand mark.
const PROBE = `(() => {
  const cw = document.documentElement.clientWidth;
  const skip = (el) => el.classList.contains('skip') || el.classList.contains('skip-content') || el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"],.skip,.sr');
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const b = el.getBoundingClientRect();
    if (b.width < 1 || skip(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'hidden') continue;
    let s = el.parentElement, inScroller = false;
    while (s && s !== document.body) { const st = getComputedStyle(s); if (st.overflowX === 'auto' || st.overflowX === 'scroll' || st.overflowX === 'hidden') { inScroller = true; break; } s = s.parentElement; }
    if (!inScroller && (b.right > cw + 1 || b.left < -1)) out.push({ kind: 'overflow', tag: el.tagName + '.' + String(el.className).split(' ')[0], w: Math.round(b.width), right: Math.round(b.right), text: (el.textContent || '').trim().slice(0, 34) });
  }
  for (const el of document.querySelectorAll('a,button,summary')) {
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1 || skip(el)) continue;
    if (b.height < 40) out.push({ kind: 'small-target', h: Math.round(b.height), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40) });
    const name = (el.getAttribute('aria-label') || el.textContent || '').trim() || el.getAttribute('title') || '';
    if (!name) out.push({ kind: 'no-name', text: el.outerHTML.slice(0, 70) });
  }
  const cw2 = document.documentElement.scrollWidth;
  if (cw2 > cw + 1) out.push({ kind: 'page-overflow', by: cw2 - cw });
  return out;
})()`;

const results = [];
try {
  for (const w of WIDTHS) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700 });
    for (const [name, file] of Object.entries(files)) {
      await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
      await sleep(1200);
      const r = await evalJs(PROBE);
      results.push({ page: name, width: w, defects: r });
      console.log(`${String(w).padStart(4)}px ${name.padEnd(22)} ${r.length === 0 ? "clean" : `DEFECTS x${r.length}`}`);
      for (const d of r.slice(0, 8)) console.log(`     ${JSON.stringify(d)}`);
    }
  }
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}
const bad = results.filter((r) => r.defects.length > 0);
console.log(`\n${results.length} page/width combinations, ${bad.length} with defects`);
for (const r of bad) console.log(`  ${r.width}px ${r.page}: ${r.defects.map((d) => d.kind).join(", ")}`);
if (bad.length) process.exitCode = 1;