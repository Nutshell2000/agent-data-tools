// First-sale funnel QA: drive the live buyer path in headless Chrome over raw CDP and report what breaks.
// Read-only: no purchase, no paid call, no email sent. Usage: node tools/funnel-qa.mjs [steps...]
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), "firstsale-"));
const PORT = 47899;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cdpTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("chrome did not start");
}

class Page {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    this.console = []; this.errors = []; this.failed = [];
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method === "Runtime.consoleAPICalled") {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        this.console.push(`${msg.params.type}: ${text.slice(0, 300)}`);
        if (msg.params.type === "error") this.errors.push(text.slice(0, 300));
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.errors.push("exception: " + (msg.params.exceptionDetails?.exception?.description || "").slice(0, 300));
      } else if (msg.method === "Network.loadingFailed") {
        this.failed.push(`${msg.params.type} ${msg.params.errorText} ${msg.params.requestId}`);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expression, awaitPromise = false) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval failed");
    return r.result.value;
  }
  async goto(url, waitMs = 3500) {
    await this.send("Page.navigate", { url });
    await sleep(waitMs);
    return this.eval("location.href");
  }
  async clickText(text) {
    const ok = await this.eval(`(() => {
      const els = [...document.querySelectorAll('a,button')].filter(e => (e.innerText||'').trim() === ${JSON.stringify(text)});
      if (!els.length) return false; els[0].click(); return true;
    })()`);
    await sleep(2500);
    return ok;
  }
}

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--disable-dev-shm-usage",
  `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, "--window-size=1280,900",
  "--disk-cache-size=1", "--mute-audio", "about:blank",
], { stdio: "ignore" });
process.on("exit", () => { try { chrome.kill(); } catch {} });

const report = [];
const step = (name, data) => { report.push({ name, ...data }); console.log(`\n== ${name} ==\n` + JSON.stringify(data, null, 1).slice(0, 2500)); };

try {
  const wsUrl = await cdpTarget();
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { ws.addEventListener("open", resolve, { once: true }); ws.addEventListener("error", reject, { once: true }); setTimeout(() => reject(new Error("ws open timeout")), 15000); });
  const page = new Page(ws);
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Network.enable");
  await page.send("Log.enable");

  page.errors = []; page.failed = [];
  let url = await page.goto("https://glyphcall.com/");
  step("home", { url, title: await page.eval("document.title"), errors: page.errors, failed: page.failed.slice(0, 5), bodyChars: await page.eval("document.body.innerText.length") });

  // The front door's primary action. 30 Nov 2026: #718 and the frontpage lane moved it from /start (a chooser page)
  // to the Studio itself, so this reports where the hero actually leads instead of asserting the old target.
  const hero = await page.eval(`(() => {
    const btns = [...document.querySelectorAll('a.btn.primary, a.btn')].filter(b => /Get started|Open Studio|Studio/i.test(b.innerText) || b.getBoundingClientRect().top < 400);
    const b = btns[0];
    return b ? (b.innerText || '').trim() + ' -> ' + (b.getAttribute('href') || '') : null;
  })()`);
  const started = await page.clickText("Get started");
  const afterHero = await page.eval("location.href");
  step("home's primary action", { hero, clicked: started, landedOn: afterHero, title: await page.eval("document.title"), errors: page.errors, failed: page.failed.slice(0, 5) });

  // /start is still a live route in its own right (the front page's secondary path and the phone funnel's page).
  const startUrl = await page.goto("https://glyphcall.com/start");
  step("/start still serves", { url: startUrl, title: await page.eval("document.title"), bodyChars: await page.eval("document.body.innerText.length"), errors: page.errors, failed: page.failed.slice(0, 5) });

  const studio = await page.clickText("Make a voiceover");
  step("start -> studio", { clicked: studio, url: await page.eval("location.href"), title: await page.eval("document.title"), errors: page.errors, failed: page.failed.slice(0, 6) });

  // Studio free path: does a text box exist, and what happens at the free limit?
  const studioInfo = await page.eval(`(() => {
    const ta = [...document.querySelectorAll('textarea')].map(t => ({ id: t.id || t.name, placeholder: (t.placeholder||'').slice(0,60), max: t.maxLength }));
    const btns = [...document.querySelectorAll('button,a')].map(b => (b.innerText||'').trim()).filter(Boolean).slice(0, 40);
    const text = document.body.innerText.slice(0, 600);
    return { textareas: ta, buttons: btns, text };
  })()`);
  step("studio contents", studioInfo);

  const overLimit = await page.eval(`(() => {
    const ta = [...document.querySelectorAll('textarea')].sort((a,b) => (b.value||'').length - (a.value||'').length)[0];
    if (!ta) return 'no textarea';
    const before = ta.value.length;
    ta.value = 'word '.repeat(300);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return { before, after: ta.value.length };
  })()`);
  await sleep(1500);
  const afterLimit = await page.eval(`(() => {
    const body = document.body.innerText;
    const m = body.match(/.{0,120}(limit|characters left|1,000|upgrade|Pro|\\$1|plan).{0,160}/gi) || [];
    return m.slice(0, 8);
  })()`);
  step("free limit in studio", { typed: overLimit, upgradeCopy: afterLimit, errors: page.errors.slice(0, 3) });

  // Pricing page: the buy doors.
  page.errors = []; page.failed = [];
  await page.goto("https://glyphcall.com/pricing", 2500);
  const buy = await page.eval(`(() => {
    const out = [];
    for (const a of document.querySelectorAll('a[data-ev], a.btn')) {
      const ev = a.getAttribute('data-ev') || '';
      if (ev.startsWith('plan_click') || ev.startsWith('pack_click')) out.push({ ev, text: (a.innerText||'').trim().slice(0,40), href: a.getAttribute('href') });
    }
    return out;
  })()`);
  step("pricing buy links", { url: await page.eval("location.href"), buy, errors: page.errors, failed: page.failed.slice(0, 4) });

  // Account page.
  page.errors = []; page.failed = [];
  await page.goto("https://glyphcall.com/account", 2000);
  step("account", { url: await page.eval("location.href"), errors: page.errors, failed: page.failed.slice(0, 4), hasForm: await page.eval("!!document.querySelector('input,button')") });
} catch (e) {
  step("HARNESS ERROR", { error: String(e).slice(0, 400) });
} finally {
  chrome.kill();
  await sleep(1500);
  try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 3, retryDelay: 800 }); } catch { /* the profile is scratch space; the box GC clears it */ }
}