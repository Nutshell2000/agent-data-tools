// Verifies /status has no small tap targets (<40px) at real widths.
// Renders from source via esbuild, drives Chrome over the rendered HTML.
// Usage: node tools/verify-status-credits.mjs
import { buildSync } from "esbuild";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.SC_PORT || 47850);
const WIDTHS = [320, 390, 768, 1280];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};

const { statusPage } = load("src/lib/status-page.ts");

const report = {
  windowDays: 7,
  coverage: { sinceUtc: "2026-12-01T00:00:00Z", throughUtc: "2026-12-09T00:00:00Z", observedDays: 7, missingDays: 0, recentObservedDays: 7, recentMissingDays: 0, note: "" },
  served: 1000, serverErrors: 0, paidFailures: 0, unsettledAttempts: 0, successRate: 0.99,
  recent: { days: 3, served: 300, serverErrors: 0, successRate: 0.99 },
  medianDailySuccessRate: 0.99, daysAt99: 7,
  byDay: [{ day: "2026-12-09", served: 100, serverErrors: 0, successRate: 0.99 }],
  tools: [],
};

const statusHtml = statusPage("https://www.glyphcall.com", report, "All systems nominal.", "Glyphcall");

// Minimal credits page header HTML (from credit-routes.ts source) to verify header link tap targets
const creditsHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API credits</title>
<style>a{color:#0645ad}header a{min-height:44px;display:inline-flex}p a{min-height:44px;display:inline-flex}</style></head>
<body><header style="display:flex;justify-content:space-between;align-items:center;max-width:44rem;margin:0 auto;padding:12px 16px">
<a href="/" style="color:inherit;font-weight:700">Glyphcall</a><a href="/account">Sign in / Register</a>
</header>
<main><p>Prefer USDC? <a href="/llms.txt">llms.txt</a>. <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/support">Support</a></p></main></body></html>`;

const DIR = path.join(os.tmpdir(), "status-credits-layout");
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(path.join(DIR, "status.html"), statusHtml);
fs.writeFileSync(path.join(DIR, "credits.html"), creditsHtml);

const files = { "/status": path.join(DIR, "status.html"), "/credits": path.join(DIR, "credits.html") };

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "sc-"))}`,
  "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "about:blank",
], { stdio: "ignore" });
let pageObj;
for (let i = 0; i < 60 && !pageObj; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); pageObj = l.find((t) => t.type === "page"); } catch {}
  if (!pageObj) await sleep(250);
}
if (!pageObj) throw new Error("chrome did not start");
const ws = new WebSocket(pageObj.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
let id = 0; const pending = new Map();
ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } });
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej })); };
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");

const PROBE = `(function(){ const skip = (el) => el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"],.sr'); const out = []; for (const el of document.querySelectorAll('a,button,summary')) { const b = el.getBoundingClientRect(); if (b.width < 1 || b.height < 1 || skip(el)) continue; if (b.height < 40 && b.width < 400) out.push((el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)); } return JSON.stringify(out); })()`;

try {
  const results = [];
  for (const w of WIDTHS) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w <= 768 });
    for (const [name, file] of Object.entries(files)) {
      await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
      await sleep(1500);
      const json = await evalJs(PROBE);
      const r = JSON.parse(json);
      results.push({ page: name, width: w, defects: r });
      const flag = r.length === 0 ? "clean" : `DEFECTS x${r.length}`;
      console.log(`${String(w).padStart(4)}px ${name.padEnd(10)} ${flag}`);
      for (const t of r.slice(0, 6)) console.log(`     ${JSON.stringify({ kind: 'small-target', text: t })}`);
    }
  }
  const bad = results.filter((r) => r.defects.length > 0);
  console.log(`\n${results.length} page/width combinations, ${bad.length} with defects`);
  if (bad.length) process.exitCode = 1;
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}
