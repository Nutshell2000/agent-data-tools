// Measures the home page's voice sampler for real: presses a voice button and records what actually loads
// and whether sound starts. 445 views and 11 plays today, so the sampler is the product's front door.
// Usage: node tools/home-samples-qa.mjs [origin]
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.HS_PORT || 47883);
const ORIGIN = process.argv[2] || "https://www.glyphcall.com";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "hs-"))}`,
  "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1",
  "--autoplay-policy=no-user-gesture-required", "about:blank",
], { stdio: "ignore" });
let page;
for (let i = 0; i < 60 && !page; i++) {
  try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find((t) => t.type === "page"); } catch {}
  if (!page) await sleep(250);
}
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
let id = 0; const pending = new Map();
const requests = []; const errs = [];
ws.on("message", (raw) => {
  const m = JSON.parse(raw);
  if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); }
  else if (m.method === "Runtime.exceptionThrown") errs.push((m.params.exceptionDetails?.exception?.description || "").slice(0, 120));
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej })); };
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
ws.on("message", (raw) => {
  const m = JSON.parse(raw);
  if (m.method === "Network.responseReceived" && /samples|voice\.glyphcall/.test(m.params.response.url)) requests.push(`${m.params.response.status} ${m.params.response.url.slice(0, 90)}`);
  if (m.method === "Network.loadingFailed" && /samples|voice\.glyphcall/.test(m.params.request?.url || "")) requests.push(`FAILED ${m.params.request.url.slice(0, 90)} (${m.params.errorText})`);
});

try {
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: ORIGIN + "/" });
  await sleep(3000);
  const buttons = await evalJs(`document.querySelectorAll('.hear .voices button[data-voice]').length`);
  console.log(`voice buttons on the page: ${buttons}`);
  // Watch the player: every Audio() the page makes, and what happens to it.
  await evalJs(`window.__played = []; const Native = window.Audio; window.Audio = function (...a) { const el = new Native(...a); window.__made = el; el.addEventListener('playing', () => window.__played.push({ src: el.currentSrc, t: Math.round(el.currentTime * 100) / 100 })); el.addEventListener('error', () => window.__played.push({ src: el.currentSrc, error: 'media error' })); return el; }; window.Audio.prototype = Native.prototype; true`);
  const first = await evalJs(`document.querySelector('.hear .voices button[data-voice]')?.dataset.voice || null`);
  await evalJs(`document.querySelector('.hear .voices button[data-voice]')?.click(); true`);
  await sleep(5000);
  const after = await evalJs(`(() => { const made = window.__made; return { voice: '${first}', made: made ? { src: (made.currentSrc || made.src || '').slice(0, 90), paused: made.paused, t: Math.round(made.currentTime * 100) / 100, readyState: made.readyState, networkState: made.networkState, error: made.error ? made.error.code : null, duration: made.duration } : null, played: window.__played }; })()`);
  console.log("what the press did: " + JSON.stringify(after, null, 1));
  console.log("requests to the voice host: " + (requests.length ? "\n  " + requests.join("\n  ") : "none"));
  const pressed = await evalJs(`document.querySelector('.hear .voices button[aria-pressed="true"]') ? 'yes' : 'no'`);
  console.log("button shows as pressed: " + pressed);
  // Does the link beside the sampler name the product a listener would want?
  const cta = await evalJs(`document.querySelector('.hear a.sample-studio')?.textContent?.trim() || null`);
  console.log("the sampler's own call to action: " + JSON.stringify(cta));
  console.log("page exceptions: " + (errs.length ? errs.join(" | ") : "none"));
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}