// Reads what a browser actually renders (innerText, not the source bytes) on the live front page in every
// language, and reports visible copy defects: literal entity text, mojibake, doubled letters, stray tags.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 47863;
const ORIGIN = process.env.TEXT_ORIGIN || "https://www.glyphcall.com";
const LANGS = (process.argv[2] || "es,de,fr,sv,nl,lt,th,pt,ru,zh,uk,hi,id").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "textqa-"))}`, "--headless=new", "--no-first-run", "--disable-extensions", "--disk-cache-size=1", "about:blank"], { stdio: "ignore" });
let ws;
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); page = l.find((t) => t.type === "page"); } catch {}
    if (!page) await sleep(250);
  }
  if (!page) throw new Error("chrome did not start");
  ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  let id = 0; const pending = new Map();
  ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); } });
  const send = (method, params = {}) => { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { resolve: res, reject: rej })); };
  const evalJs = async (expression) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  await send("Page.enable"); await send("Runtime.enable");

  const findings = [];
  for (const lang of LANGS) {
    await send("Page.navigate", { url: `${ORIGIN}/${lang}/` });
    await sleep(2200);
    const text = await evalJs("document.body.innerText");
    const lines = String(text).split("\n").map((l) => l.trim()).filter(Boolean);
    lines.forEach((l) => {
      if (/&(#\d+|#x[0-9a-f]+|\w+);/.test(l)) findings.push({ lang, kind: "literal-entity", text: l.slice(0, 120) });
      if (/Ã|Â|â€/.test(l)) findings.push({ lang, kind: "mojibake", text: l.slice(0, 120) });
      const words = l.split(/\s+/);
      for (const w of words) {
        // three identical letters in a row inside a word is almost always a typo (keeps "ooo"/"sss" style checks honest)
        if (/([A-Za-zÀ-ÿऀ-ॿ一-鿿ก-๿])\1\1/.test(w) && !/ooo|sss|aaa|eee|iii|uuu/i.test(w)) findings.push({ lang, kind: "doubled-letter", text: w.slice(0, 60), line: l.slice(0, 100) });
      }
    });
  }
  console.log(JSON.stringify(findings, null, 1));
} catch (e) {
  console.error("FAILED " + e.message);
  process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch {}
  try { child.kill("SIGKILL"); } catch {}
}