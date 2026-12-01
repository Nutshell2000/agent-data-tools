// Proves the voice sampler's error message: when a sample cannot play, the row says so and the message is
// announced. Measured before (1 Dec 2026): a press that failed did nothing at all — no message, no focus —
// so a visitor pressed again and again. Usage: node tools/sample-error-qa.mjs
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
const PORT = 47888;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const load = (entry) => {
  const r = buildSync({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const m = { exports: {} };
  new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const home = load("src/lib/home-page.ts");
const L = load("src/lib/i18n/locales.ts");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "samperr-"));
const file = path.join(dir, "home.html");
fs.writeFileSync(file, L.withLanguages(home.landingPage("Glyphcall", "https://glyphcall.com", true, { lang: "en" }), "https://glyphcall.com", "en"));

const child = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "samperr-"))}`, "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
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
const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable"); await send("Network.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

const results = [];
const note = (ok, what, detail) => { results.push({ ok, what, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${what.padEnd(46)} ${detail}`); };
try {
  await send("Page.navigate", { url: "file:///" + file.replace(/\\/g, "/") });
  await sleep(2500);
  // The message exists, is hidden, and is a live region.
  const base = await evalJs(`(() => { const m = document.querySelector('.sample-error'); return { exists: !!m, hidden: m ? m.hidden : null, live: m ? m.getAttribute('aria-live') : null, role: m ? m.getAttribute('role') : null, cssDisplay: m ? getComputedStyle(m).display : null }; })()`);
  note(base.exists, "the message element is on the page", JSON.stringify(base));
  note(base.hidden === true && base.live === "polite" && base.role === "status", "it is a hidden live region", `hidden=${base.hidden} aria-live=${base.live} role=${base.role}`);

  // Break the sample host so a real press fails, then press one.
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["*voice.glyphcall.com/samples/*"] });
  const pressed = await evalJs(`(() => { const b = document.querySelector('.hear .voices button'); if (!b) return null; b.focus(); b.click(); return (b.textContent || '').trim().slice(0, 24); })()`);
  await sleep(3500);
  const after = await evalJs(`(() => { const m = document.querySelector('.sample-error'); return { hidden: m.hidden, text: (m.textContent || '').trim(), focused: document.activeElement ? (document.activeElement.textContent || '').trim().slice(0, 24) : null, pressedStill: document.querySelector('.hear .voices button[aria-pressed=\"true\"]') ? 'stuck' : 'released' }; })()`);
  note(after.hidden === false, "a failed press shows the message", JSON.stringify(after));
  note(after.pressedStill === "released", "the button is not left stuck on", after.pressedStill);
  note(Boolean(after.text) && after.text.length > 20, "the message says something useful", JSON.stringify(after.text.slice(0, 60)));
  note(after.focused === pressed, "focus stays on the pressed voice", `focused=${after.focused}`);

  // A second press hides it again, so a stale message never sits there.
  await send("Network.setBlockedURLs", { urls: [] });
  await evalJs(`document.querySelector('.hear .voices button')?.click(); true`);
  await sleep(2500);
  const cleared = await evalJs(`(() => { const m = document.querySelector('.sample-error'); return { hidden: m.hidden }; })()`);
  note(cleared.hidden === true, "a new press clears the stale message", JSON.stringify(cleared));

  // And a press that SUCCEEDS must not show an error (the message is for failures only).
  await evalJs(`(() => { const b = document.querySelector('.hear .voices button'); b.click(); return true; })()`);
  await sleep(4000);
  const good = await evalJs(`(() => { const m = document.querySelector('.sample-error'); const a = document.querySelector('audio'); return { hidden: m.hidden, playing: a ? !a.paused && a.currentTime > 0 : null }; })()`);
  note(good.hidden === true, "a press that plays shows no error", JSON.stringify(good));
} catch (e) {
  note(false, "harness", String(e).slice(0, 140));
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);