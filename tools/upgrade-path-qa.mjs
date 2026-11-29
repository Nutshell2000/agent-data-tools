// Where the studio's own "Upgrade" door leads, and what a free user meets there (read-only).
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), "upgrade-qa-"));
const PORT = 47897;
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
const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--disable-dev-shm-usage",
  `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, "--window-size=1280,900", "--disk-cache-size=1", "--mute-audio", "about:blank"], { stdio: "ignore" });
const ws = new WebSocket(await cdpTarget());
await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); setTimeout(() => rej(new Error("ws timeout")), 15000); });
let id = 0; const pending = new Map(); const errors = [];
ws.on("message", (raw) => {
  const m = JSON.parse(raw);
  if (m.id && pending.has(m.id)) { const { resolve } = pending.get(m.id); pending.delete(m.id); resolve(m.result); return; }
  if (m.method === "Runtime.exceptionThrown") errors.push((m.params.exceptionDetails?.exception?.description || "").slice(0, 200));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push((m.params.args || []).map((a) => a.value ?? "").join(" ").slice(0, 200));
});
const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((r) => pending.set(i, { resolve: r })); };
const evalIn = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
const out = {};
try {
  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.navigate", { url: "https://voice.glyphcall.com/studio" });
  await sleep(6000);
  out.studio = { url: await evalIn("location.href"), title: await evalIn("document.title") };
  // Click the Upgrade button in the free card.
  const clicked = await evalIn(`(() => {
    const els = [...document.querySelectorAll('a,button')].filter(e => /^upgrade$/i.test((e.innerText||'').trim()));
    if (!els.length) return false;
    const href = els[0].getAttribute('href') || els[0].dataset?.href || null;
    els[0].click(); return href;
  })()`);
  await sleep(4000);
  out.upgradeClick = { clicked, url: await evalIn("location.href"), title: await evalIn("document.title") };
  out.upgradePageText = (await evalIn("document.body.innerText") || "").slice(0, 1600);
  out.upgradePageLinks = (await evalIn("(() => [...document.querySelectorAll('a[href],button')].map(a => ({ t: (a.innerText||'').trim().slice(0,40), h: a.getAttribute('href')||'' })).filter(x => /buy|stripe|pricing|plan|\\$|credit|upgrade|start/i.test(x.t + x.h)).slice(0, 12))()")) || [];
  out.errors = [...new Set(errors)].slice(0, 6);
} catch (e) { out.error = String(e).slice(0, 300); }
finally {
  chrome.kill(); await sleep(1200);
  try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 2, retryDelay: 600 }); } catch {}
}
console.log(JSON.stringify(out, null, 1));