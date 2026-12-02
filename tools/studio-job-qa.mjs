// Drives the free text-to-speech tool in the live Studio end to end, the way a first-time visitor would:
// open Studio, press Speak, and see whether audio actually comes out. 445 views and 0 jobs completed.
// Patient: the shell mounts fast, the tool content later, and the model downloads on first use.
// Usage: node tools/studio-job-qa.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.SJ_PORT || 47887);
const SHOTS = path.join(os.tmpdir(), "studio-job");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "sj-"))}`,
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
const errs = []; const net = [];
ws.on("message", (raw) => {
  const m = JSON.parse(raw);
  if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); }
  else if (m.method === "Runtime.exceptionThrown") errs.push((m.params.exceptionDetails?.exception?.description || "").slice(0, 140));
  else if (m.method === "Network.loadingFailed") net.push(`${m.params.request?.url?.slice(0, 70)} ${m.params.errorText}`);
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej })); };
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable"); await send("Network.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
const shot = async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, n + ".png"), Buffer.from(r.data, "base64")); };
const note = (s, ok, d) => console.log(`${ok ? "PASS" : "FAIL"}  ${s.padEnd(46)} ${d}`);

// The Studio's tool content lives inside a shadow root, so document.querySelector cannot see it. Everything
// below walks the shadow trees. (This is why a first probe reported "no textarea" on a page that shows one.)
const Q = `(() => {
  const all = (sel) => { const out = []; const walk = (root) => { for (const el of root.querySelectorAll(sel)) out.push(el); for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot); }; walk(document); return out; };
  return { textareas: all('textarea').length, editables: all('[contenteditable="true"]').length,
           buttons: all('button').map(b => (b.textContent || '').trim()).filter(Boolean).slice(0, 40) };
})()`;

try {
  await send("Page.navigate", { url: "https://voice.glyphcall.com/studio" });
  // Wait for the tool's own text entry rather than the shell.
  let ui = null;
  for (let i = 0; i < 40; i++) {
    ui = await evalJs(Q);
    if (ui.textareas || ui.editables) break;
    await sleep(500);
  }
  note("the free tool's text entry appears", Boolean(ui && (ui.textareas || ui.editables)), JSON.stringify(ui?.buttons?.slice(0, 8)));
  await shot("01-tool");

  const speak = await evalJs(`(() => {
    const all = (sel) => { const out = []; const walk = (root) => { for (const el of root.querySelectorAll(sel)) out.push(el); for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot); }; walk(document); return out; };
    const b = all('button').find(x => /^\\s*(speak|generate|make this|create)\\s*$/i.test(x.textContent || ''));
    return b ? { label: b.textContent.trim(), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true' } : { buttons: all('button').map(x => (x.textContent || '').trim()).filter(Boolean).slice(0, 20) };
  })()`);
  note("the Speak control is there", Boolean(speak.label), JSON.stringify(speak));

  if (speak.label && !speak.disabled) {
    const t0 = Date.now();
    await evalJs(`(() => {
      const all = (sel) => { const out = []; const walk = (root) => { for (const el of root.querySelectorAll(sel)) out.push(el); for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot); }; walk(document); return out; };
      all('button').find(x => /^\\s*(speak|generate|make this|create)\\s*$/i.test(x.textContent || ''))?.click();
      return true;
    })()`);
    let audio = null;
    for (let i = 0; i < 90; i++) {
      audio = await evalJs(`(() => [...document.querySelectorAll('audio')].map(x => ({ src: (x.currentSrc || x.src || '').slice(-40), paused: x.paused, t: Math.round(x.currentTime * 100) / 100, dur: Math.round(x.duration * 100) / 100, err: x.error ? x.error.code : null })))()`);
      if (audio && audio.length) break;
      await sleep(1000);
    }
    const secs = Math.round((Date.now() - t0) / 1000);
    note("pressing Speak produces audio", Boolean(audio && audio.length), `${secs} s — ${audio && audio.length ? JSON.stringify(audio[0]) : "no <audio> element in 90 s"}`);
    await shot("02-after-speak");
    const dl = await evalJs(`(() => {
      const all = (sel) => { const out = []; const walk = (root) => { for (const el of root.querySelectorAll(sel)) out.push(el); for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot); }; walk(document); return out; };
      return all('a,button').filter(x => /download|save|export|\\.mp3|\\.wav/i.test(x.textContent || '')).map(x => (x.textContent || '').trim().slice(0, 22)).slice(0, 5);
    })()`);
    note("the result can be downloaded", dl.length > 0, `${dl.length}: ${dl.join(" | ")}`);
  }
  note("no page exceptions", errs.length === 0, errs.length ? errs.slice(0, 3).join(" | ") : "none");
} catch (e) {
  note("harness", false, String(e).slice(0, 120));
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}
console.log("failed requests: " + (net.length ? net.slice(0, 5).join(" | ") : "none"));
console.log("screenshots: " + SHOTS);