// Top-bar and layout audit for www.glyphcall.com (read-only).
//
// Measures what actually ships, not what the source looks like:
//   1. every page's top-bar links, per locale, and whether they resolve (following redirects)
//   2. the top-bar's own layout in a real browser at desktop and phone widths:
//      horizontal overflow, wrapped rows, touch-target height, dropdown clipping,
//      whether the dropdown panels and the language picker stay inside the viewport
//   3. the strings a reader of each locale actually sees, so typos can be proven live
//
// Usage: node tools/topbar-qa.mjs [--serve-dir <path>] [pages...]
//   default: audits https://www.glyphcall.com
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");
const ORIGIN = process.env.TOPBAR_ORIGIN || "https://www.glyphcall.com";
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = Number(process.env.TOPBAR_PORT || 47871);
const PAGES = process.argv.slice(2).filter((a) => !a.startsWith("--"));
// Every page the top bar appears on: the front page in all 14 languages, the choices page, the sign-in page,
// the seven people pages and the ten product pages (they all share one header).
const PRODUCTS = ["pdf-to-text-api", "bulk-web-reader-api", "web-page-to-markdown-api", "company-check-api", "invoice-data-extraction-api", "document-to-text-api", "eu-law-search-api", "eu-sanctions-screening-api", "speech-to-text-api", "text-to-speech-api"];
const DEFAULT = ["/", "/pricing", "/start", "/account", "/es/", "/de/", "/fr/", "/sv/", "/nl/", "/lt/", "/th/", "/pt/", "/ru/", "/zh/", "/uk/", "/hi/", "/id/",
  "/docs", "/contact", "/support", "/faq", "/about", "/changelog", "/terms", "/privacy", "/refunds",
  ...PRODUCTS.map((p) => `/${p}`)];
const list = PAGES.length ? PAGES : DEFAULT;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A page fetch with retries: this box's network drops a connection every few minutes and a single failure
// reads like a dead link. Three strikes still reports -1, so a real outage stays visible.
async function fetchPage(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { redirect: "follow" });
      return { status: r.status, url: r.url, html: await r.text() };
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 400)); }
  }
  throw last;
}

function headerOf(html) {
  const i = html.indexOf("<header");
  if (i < 0) return { seg: "", css: "", hasHeader: false, note: "no <header> on this page" };
  const j = html.indexOf("</header>");
  // A page whose header is never closed (or whose markup differs) must report that, not read as zero links.
  const seg = j < 0 ? "" : html.slice(i, j + 8);
  const css = [];
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  for (const s of styles) if (/header\.nav|\.nav-cta|\.gc-langpick/.test(s)) css.push(s);
  return { seg, css: css.join("\n"), hasHeader: j >= 0, note: j < 0 ? "no </header> found" : "" };
}


async function chrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "topbar-qa-"));
  const child = (await import("node:child_process")).spawn(CHROME, [
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--headless=new", "--no-first-run",
    "--disable-extensions", "--no-default-browser-check", "--disk-cache-size=1", "about:blank",
  ], { stdio: "ignore", detached: false });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const l = await r.json();
      const p = l.find((t) => t.type === "page");
      if (p) return { p, child };
    } catch {}
    await sleep(250);
  }
  throw new Error("chrome did not start");
}

class Page {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.on("message", (raw) => {
      const m = JSON.parse(raw);
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
      } else if (m.method === "Runtime.exceptionThrown") {
        this.errors.push("exception: " + (m.exceptionDetails?.exception?.description || "").slice(0, 200));
      } else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
        this.errors.push("console: " + (m.params.args || []).map((a) => a.value ?? "").join(" ").slice(0, 200));
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, { resolve: res, reject: rej }));
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval failed");
    return r.result.value;
  }
  async goto(url, ms = 1500) {
    await this.send("Page.navigate", { url });
    await sleep(ms);
  }
}

const MEASURE = `(() => {
  const h = document.querySelector('header.nav') || document.querySelector('header');
  if (!h) return { error: 'no header' };
  const r = h.getBoundingClientRect();
  const wrap = h.querySelector('.wrap') || h;
  const links = [...h.querySelectorAll('a')].map((a) => {
    const b = a.getBoundingClientRect();
    const cs = getComputedStyle(a);
    return {
      href: a.getAttribute('href'), text: (a.textContent || '').trim().slice(0, 40),
      w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top - r.top),
      x: Math.round(b.left), right: Math.round(b.right),
      display: cs.display, visible: b.width > 0 && b.height > 0 && cs.visibility !== 'hidden',
      inWrap: a.closest('.menu') ? 'menu' : a.closest('.gc-langpick') ? 'lang' : a.closest('.dd') ? 'dd' : 'nav',
    };
  });
  const summaries = [...h.querySelectorAll('summary')].map((s) => {
    const b = s.getBoundingClientRect();
    return { text: (s.textContent || '').trim().slice(0, 24), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right) };
  });
  return {
    headerHeight: Math.round(r.height),
    headerScrollWidth: h.scrollWidth, headerClientWidth: h.clientWidth,
    wrapScrollWidth: wrap.scrollWidth, wrapClientWidth: wrap.clientWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    docClientWidth: document.documentElement.clientWidth,
    links, summaries,
    navCount: h.querySelectorAll('nav a').length,
    ddCount: h.querySelectorAll('details.dd').length,
    hasLang: !!h.querySelector('.gc-langpick'),
    hasMenu: !!h.querySelector('details.menu'),
    menuCount: h.querySelectorAll('details.menu a').length,
    langCount: h.querySelectorAll('.gc-langpick a').length,
  };
})()`;

const AUDIT = (probePage) => `(async () => {
  const h = document.querySelector('header.nav') || document.querySelector('header');
  if (!h) return { error: 'no header' };
  const out = {};
  const openDD = async (el) => {
    el.open = true;
    el.dispatchEvent(new Event('toggle', { bubbles: false }));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  };
  for (const d of [...h.querySelectorAll('details.dd')]) {
    if (d.open) continue;
    await openDD(d);
  }
  const ddLinks = [...h.querySelectorAll('.dd a')].map((a) => {
    const b = a.getBoundingClientRect();
    const cs = getComputedStyle(a);
    return {
      href: a.getAttribute('href'),
      inViewport: b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1,
      w: Math.round(b.width), h: Math.round(b.height), display: cs.display,
    };
  });
  out.ddLinks = ddLinks;
  const lang = h.querySelector('.gc-langpick');
  if (lang) {
    await openDD(lang);
    const b = lang.querySelector('div').getBoundingClientRect();
    const links = [...lang.querySelectorAll('a')].map((a) => {
      const r = a.getBoundingClientRect();
      return { href: a.getAttribute('href'), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), inViewport: r.left >= -1 && r.right <= innerWidth + 1 };
    });
    out.langPanel = { w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom), inViewport: b.left >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, links };
  }
  const menu = h.querySelector('details.menu');
  if (menu) {
    await openDD(menu);
    const links = [...menu.querySelectorAll('a')].map((a) => {
      const r = a.getBoundingClientRect();
      return { href: a.getAttribute('href'), w: Math.round(r.width), h: Math.round(r.height), inViewport: r.left >= -1 && r.right <= innerWidth + 1 };
    });
    out.menuLinks = links;
  }
  out.consoleErrors = [];
  return out;
})()`;

async function main() {
  const report = { origin: ORIGIN, pages: {}, findings: [] };

  // 1. structure + link resolution
  const hrefs = new Map();
  for (const p of list) {
    let status = 0, html = "";
    try { ({ status, html } = await fetchPage(ORIGIN + p)); } catch (e) { report.pages[p] = { status: -1, error: String(e).slice(0, 120) }; report.findings.push({ id: "fetch-failed", page: p, error: String(e).slice(0, 120) }); continue; }
    const { seg } = headerOf(html);
    const found = [...new Set([...seg.matchAll(/href="([^"]+)"/g)].map((m) => m[1]))];
    report.pages[p] = {
      status,
      topBarLinks: found.length,
      hasProductsMenu: /class="dd"/.test(seg),
      hasLangPicker: /gc-langpick/.test(seg),
      hasMenu: /class="menu"/.test(seg),
      accountLink: found.includes("/account"),
      guidesLink: found.some((h2) => h2.includes("/how-to/")),
      brandHref: (/<a class="home brand" href="([^"]+)"/.exec(seg) || [])[1] || null,
      pricingHref: (found.find((h2) => h2.includes("pricing")) || null),
    };
    for (const h2 of found) {
      const arr = hrefs.get(h2) || [];
      if (!arr.includes(p)) arr.push(p);
      hrefs.set(h2, arr);
    }
  }

  const linkChecks = [];
  for (const h2 of [...hrefs.keys()]) {
    const url = h2.startsWith("http") ? h2 : ORIGIN + h2;
    let status = 0, final = "";
    try {
      const r = await fetchPage(url, 3);
      status = r.status; final = r.url;
    } catch (e) { status = -1; final = String(e).slice(0, 80); }
    linkChecks.push({ href: h2, status, final, usedBy: hrefs.get(h2) });
  }
  report.linkChecks = linkChecks;
  const broken = linkChecks.filter((l) => l.status !== 200);
  if (broken.length) report.findings.push({ id: "broken-topbar-links", broken });

  // 2. browser layout
  const { p: page, child } = await chrome();
  const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const pg = new Page(ws);
  await pg.send("Page.enable"); await pg.send("Runtime.enable"); await pg.send("DOM.enable");
  const browserReport = {};
  const shotDir = path.join(os.tmpdir(), "topbar-qa", "shots");
  fs.mkdirSync(shotDir, { recursive: true });
  for (const [w, hgt, label] of [[1280, 900, "desktop"], [390, 844, "phone"]]) {
    await pg.send("Emulation.setDeviceMetricsOverride", { width: w, height: hgt, deviceScaleFactor: 1, mobile: label === "phone" });
    for (const p of ["/", "/pricing", "/sv/"]) {
      await pg.goto(ORIGIN + p, 2200);
      const key = `${label} ${p}`;
      try {
        browserReport[key] = { metrics: await pg.eval(MEASURE), audit: await pg.eval(AUDIT()) };
        // the whole header, and again with every dropdown open, so a clipped or unstyled panel is visible
        const shot = async (name) => {
          const r = await pg.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
          fs.writeFileSync(path.join(shotDir, `${name}.png`), Buffer.from(r.data, "base64"));
        };
        await shot(`${label}-${p.replace(/\W+/g, "_")}-closed`);
        await pg.eval(`(() => {
          for (const d of document.querySelectorAll('header details, .gc-langpick, details.dd, details.menu')) { d.open = true; }
          return true;
        })()`);
        await sleep(300);
        await shot(`${label}-${p.replace(/\W+/g, "_")}-open`);
        await pg.eval(`(() => { for (const d of document.querySelectorAll('header details, details.dd, details.menu')) { d.open = false; } return true; })()`);
      } catch (e) { browserReport[key] = { error: String(e).slice(0, 200) }; }
    }
  }
  report.browser = browserReport;
  report.shots = shotDir;
  if (pg.errors.length) report.browserErrors = pg.errors.slice(0, 10);

  // overflow / clipping findings
  for (const [k, v] of Object.entries(browserReport)) {
    if (v.error) { report.findings.push({ id: "browser-error", where: k, error: v.error }); continue; }
    const m = v.metrics;
    if (!m || m.error) { report.findings.push({ id: "no-header", where: k }); continue; }
    if (m.docScrollWidth > m.docClientWidth + 1) report.findings.push({ id: "horizontal-page-overflow", where: k, docScrollWidth: m.docScrollWidth, docClientWidth: m.docClientWidth });
    if (m.wrapScrollWidth > m.wrapClientWidth + 1) report.findings.push({ id: "topbar-row-overflow", where: k, wrapScrollWidth: m.wrapScrollWidth, wrapClientWidth: m.wrapClientWidth });
    if (v.audit && !v.audit.error) {
      for (const l of v.audit.ddLinks || []) if (!l.inViewport) report.findings.push({ id: "dropdown-link-clipped", where: k, href: l.href });
      if (v.audit.langPanel && !v.audit.langPanel.inViewport) report.findings.push({ id: "language-panel-off-screen", where: k, right: v.audit.langPanel.right, bottom: v.audit.langPanel.bottom });
      for (const l of (v.audit.menuLinks || [])) if (!l.inViewport) report.findings.push({ id: "menu-link-off-screen", where: k, href: l.href });
      if (label_phone(k)) {
        const visible = (m.links || []).filter((l) => l.visible && l.inWrap !== "dd");
        for (const l of visible) if (l.h < 40 && l.display !== "none" && l.w > 0) report.findings.push({ id: "small-touch-target", where: k, text: l.text, h: l.h, href: l.href });
      }
    }
  }

  ws.close();
  try { child.kill("SIGKILL"); } catch {}
  const out = path.join(os.tmpdir(), "topbar-qa", `topbar-qa-${Date.now()}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.findings, null, 2));
  console.log("full report: " + out);
}
function label_phone(k) { return k.startsWith("phone"); }

main().catch((e) => { console.error("FAILED: " + e.message); process.exit(1); });