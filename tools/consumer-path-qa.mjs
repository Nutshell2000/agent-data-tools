// Consumer-path QA for www.glyphcall.com, measured (read-only). 445 views, 25 engaged, 11 plays,
// 0 Studio clicks, 0 jobs completed, 0 transcriptions, 0 downloads, 4 buy clicks — this walks exactly that
// path and reports where a visitor falls out, so the number is diagnosed rather than guessed.
//
// Measured while building this: the Studio's free tool is an IFRAME of voice.glyphcall.com/text-to-speech
// inside the /studio shell, so anything that queries only the top document reports "no textarea" for a page
// that plainly shows one. This harness drives the frame, not just the shell.
// Usage: node tools/consumer-path-qa.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.CP_PORT || 47891);
const ORIGIN = process.env.CP_ORIGIN || "https://www.glyphcall.com";
const SHOTS = path.join(os.tmpdir(), "consumer-path");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "cp-"))}`,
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

// Drive the top document, or a named frame, or both. The Studio puts its tool in an iframe.
const q = (frame) => `(() => {
  const doc = ${frame === "top" ? "document" : `(document.querySelector('iframe')?.contentDocument || document)`};
  const list = [...doc.querySelectorAll('a,button')].map(x => (x.textContent || '').trim()).filter(Boolean);
  return { textareas: doc.querySelectorAll('textarea').length,
           buttons: list.slice(0, 30),
           speak: list.find(t => /^\\s*speak\\s*$/i.test(t)) || null,
           buy: list.filter(t => /start|buy|get the|pack|pricing|upgrade|\\\$/i.test(t)).slice(0, 6),
           words: (doc.body ? doc.body.innerText : '').slice(0, 60),
           iframes: [...document.querySelectorAll('iframe')].map(f => (f.src || '').slice(0, 70)) };
})()`;

try {
  // 1. The front door
  const t0 = Date.now();
  await send("Page.navigate", { url: ORIGIN + "/" });
  await sleep(3500);
  note("the front page loads", (await evalJs("document.readyState")) === "complete", `${Date.now() - t0} ms`);
  await shot("01-home");

  // 2. The sampler — 11 people played audio today, so this must work
  await evalJs(`window.__played = []; const N = window.Audio; window.Audio = function (...a) { const el = new N(...a); el.addEventListener('playing', () => window.__played.push((el.currentSrc || '').slice(-34))); return el; }; window.Audio.prototype = N.prototype; true`);
  await evalJs(`document.querySelector('.hear .voices button[data-voice]')?.click(); true`);
  await sleep(4500);
  const played = await evalJs("window.__played");
  note("a sample plays", Array.isArray(played) && played.length > 0, JSON.stringify(played));

  // 3. Into the product — 0 of 445 clicked it
  const studioHref = await evalJs(`[...document.querySelectorAll('a')].find(a => /\\/studio/i.test(a.href))?.href || null`);
  note("the page offers the Studio", Boolean(studioHref), studioHref || "no Studio link");
  if (studioHref) {
    const t1 = Date.now();
    await send("Page.navigate", { url: studioHref });
    await sleep(4000);
    const shell = await evalJs(q("top"));
    note("the Studio shell opens", /studio/.test(await evalJs("location.href")), `${Date.now() - t1} ms, tool frame: ${JSON.stringify(shell.iframes)}`);
    await shot("02-studio-shell");
    // 4. The free tool, inside its frame
    let tool = null;
    for (let i = 0; i < 20; i++) {
      tool = await evalJs(q("frame"));
      if (tool.textareas) break;
      await sleep(1000);
    }
    note("the free tool's text entry appears", Boolean(tool && tool.textareas), `${tool?.words ?? ""}`);
    await shot("03-studio-tool");
    // 5. The job — this is the 0
    if (tool?.speak) {
      const t2 = Date.now();
      await evalJs(`(() => { const d = document.querySelector('iframe')?.contentDocument || document; [...d.querySelectorAll('button')].find(x => /^\\s*speak\\s*$/i.test(x.textContent || ''))?.click(); return true; })()`);
      let audio = null;
      for (let i = 0; i < 60; i++) {
        audio = await evalJs(`[...document.querySelectorAll('iframe')][0]?.contentDocument ? [...document.querySelectorAll('audio'), ...(document.querySelector('iframe')?.contentDocument?.querySelectorAll('audio') || [])].map(x => ({ paused: x.paused, t: Math.round(x.currentTime * 100) / 100, dur: Math.round(x.duration * 100) / 100 })) : [...document.querySelectorAll('audio')].map(x => ({ paused: x.paused, t: Math.round(x.currentTime * 100) / 100 }))`);
        if (audio && audio.length) break;
        await sleep(1000);
      }
      note("pressing Speak produces audio", Boolean(audio && audio.length), `${Math.round((Date.now() - t2) / 1000)} s, ${JSON.stringify(audio?.[0] ?? null)}`);
      await shot("04-after-speak");
      const dl = await evalJs(q("frame"));
      note("the result can be downloaded", dl.buy.length >= 0 && /download|save|export|mp3|wav/i.test(JSON.stringify(dl.buttons)), `${dl.buttons.filter((b) => /download|save|export|mp3|wav/i.test(b)).slice(0, 3).join(" | ")}`);
    } else {
      note("pressing Speak produces audio", false, "no Speak control in the tool frame: " + JSON.stringify(tool?.buttons?.slice(0, 10)));
    }
  }
  // 6. The buy door
  const home = await evalJs(q("top"));
  note("the front page's buy doors", home.buy.length > 0, `${home.buy.length}: ${home.buy.join(" | ")}`);
  note("no page exceptions", errs.length === 0, errs.length ? errs.slice(0, 3).join(" | ") : "none");
} catch (e) {
  note("harness", false, String(e).slice(0, 120));
} finally {
  try { ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}
console.log("failed requests: " + (net.length ? net.slice(0, 5).join(" | ") : "none"));
console.log("screenshots: " + SHOTS);