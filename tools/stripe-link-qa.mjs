// Watch the Stripe payment-link click path in headless Chrome: which checkout session URL it opens and
// what the response says. Read-only: nothing is paid.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), "stripe-link-"));
const PORT = 47898;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cdpTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("chrome did not start");
}

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--disable-dev-shm-usage",
  `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, "--window-size=1280,900",
  "--disk-cache-size=1", "--mute-audio", "about:blank",
], { stdio: "ignore" });

const ws = new WebSocket(await cdpTarget());
await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); setTimeout(() => rej(new Error("ws timeout")), 15000); });

let id = 0;
const pending = new Map();
const reqs = new Map();
const log = [];
ws.on("message", (raw) => {
  const m = JSON.parse(raw);
  if (m.id && pending.has(m.id)) { const { resolve } = pending.get(m.id); pending.delete(m.id); resolve(m.result); return; }
  if (m.method === "Network.requestWillBeSent") reqs.set(m.params.requestId, m.params.request.url);
  if (m.method === "Network.responseReceived") {
    const u = m.params.response.url;
    if (/stripe\.com/.test(u) && !/\.(js|css|woff2?|png|svg|ico)(\?|$)/.test(u)) log.push({ kind: "response", status: m.params.response.status, url: u.slice(0, 160) });
  }
  if (m.method === "Network.loadingFinished") {
    const u = reqs.get(m.params.requestId);
    if (u && /pay|checkout|session/i.test(u)) log.push({ kind: "finished", url: u.slice(0, 160), len: m.params.encodedDataLength });
  }
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((r) => pending.set(i, { resolve: r })); };

try {
  await send("Page.enable"); await send("Network.enable"); await send("Runtime.enable");
  await send("Page.navigate", { url: "https://buy.stripe.com/9B6aEX5ma5LpcJYgrrbII0a?utm_source=test" });
  await sleep(9000);
  const state = await send("Runtime.evaluate", { expression: "({ href: location.href, title: document.title, text: document.body.innerText.slice(0, 300) })", returnByValue: true });
  console.log("FINAL:", JSON.stringify(state.result.value, null, 1));
  console.log("STRIPE-RPC-ISH LOG:", JSON.stringify(log.filter((l, i, a) => a.findIndex((x) => x.url === l.url) === i).slice(0, 25), null, 1));
} catch (e) {
  console.log("HARNESS ERROR", String(e).slice(0, 300));
} finally {
  chrome.kill(); await sleep(1200);
  try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 2, retryDelay: 600 }); } catch {}
}