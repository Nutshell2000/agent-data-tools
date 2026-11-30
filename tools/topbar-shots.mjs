// Screenshots the top bar, with every dropdown open, in the languages given (default sv en es), from local source.
// Usage: node tools/topbar-shots.mjs [lang...]
import { buildSync } from "esbuild";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.TOPBAR_PORT || 47879);
const LANGS = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const list = LANGS.length ? LANGS : ["sv", "en", "es"];
const DIR = path.join(os.tmpdir(), "topbar-shots");
fs.mkdirSync(DIR, { recursive: true });

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const home = load("src/lib/home-page.ts");
const L = load("src/lib/i18n/locales.ts");
const files = {};
for (const lang of list) {
  const p = path.join(DIR, `${lang}.html`);
  files[lang] = p;
  fs.writeFileSync(p, L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang }), "https://glyphcall.com", lang));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "topbar-shots-"))}`,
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
await send("Page.enable"); await send("Runtime.enable");

for (const [w, hgt, label] of [[1280, 900, "desktop"], [390, 844, "phone"]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: hgt, deviceScaleFactor: 1, mobile: label === "phone" });
  for (const [lang, file] of Object.entries(files)) {
    await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
    await sleep(800);
    await send("Runtime.evaluate", { expression: "for (const d of document.querySelectorAll('header details')) d.open = true; true" });
    await sleep(300);
    const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    fs.writeFileSync(path.join(DIR, `${label}-${lang}-topbar.png`), Buffer.from(r.data, "base64"));
  }
}
ws.close();
try { child.kill("SIGKILL"); } catch {}
console.log(DIR);