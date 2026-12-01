// One diagnostic: what world is CDP evaluating in, versus what the browser renders?
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 47889;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "diag-"))}`, "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "about:blank"], { stdio: "ignore" });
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
const evalJs = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.value;
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");
try {
  for (const attempt of [1, 2]) {
    await send("Page.navigate", { url: "https://voice.glyphcall.com/studio" });
    await sleep(6000);
    // Which execution contexts exist, and which one are we in?
    await send("Runtime.evaluate", { expression: "1", returnByValue: true });
    const worlds = await evalJs(`(() => {
      const shadows = []; const walk = (root, d) => { for (const el of root.querySelectorAll('*')) if (el.shadowRoot) { shadows.push(d + ':' + el.tagName.toLowerCase()); walk(el.shadowRoot, d + 1); } };
      walk(document, 1);
      return { href: location.href, title: document.title, ready: document.readyState,
               textareas: document.querySelectorAll('textarea').length,
               iframes: [...document.querySelectorAll('iframe')].map(f => ({ src: (f.src || '').slice(0, 70), w: f.width })), frames: window.frames.length, shadowHosts: shadows.slice(0, 8), shadowCount: shadows.length,
               buttons: [...document.querySelectorAll('button')].map(b => (b.textContent || '').trim()).filter(Boolean).slice(0, 8),
               bodyLen: document.body ? document.body.innerHTML.length : 0,
               firstWords: (document.body ? document.body.innerText : '').slice(0, 90) };
    })()`);
    console.log(`attempt ${attempt}: ` + JSON.stringify(worlds, null, 1));
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(os.tmpdir(), `diag-${attempt}.png`), Buffer.from(r.data, "base64"));
  }
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}