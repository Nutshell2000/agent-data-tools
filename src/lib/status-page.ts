// A human page for /status (29 Nov 2026). The route's JSON answer is unchanged for programs: this is what a
// browser gets, because the only public reliability we had was 200 KB of raw JSON that read "successRate: 0.381"
// with no title, no explanation and no way back into the product. It is built from the same counters
// (metrics.status), so the numbers cannot drift from the JSON a monitor reads.
import { COMPANY_FOOTER } from "./legal";

export interface StatusTool {
  path: string;
  served: number;
  serverErrors: number;
  buyerErrors: number;
  /** Calls that carried a payment and were answered with an error: a lost sale, never charged (outcome `paidfailed`). */
  paidFailures?: number;
  successRate: number | null;
  lastSuccessAt: string | null;
}
export interface StatusDay {
  day: string;
  served: number;
  serverErrors: number;
  paidFailures?: number;
  successRate: number | null;
}
export interface StatusReport {
  windowDays: number;
  coverage: { sinceUtc: string; throughUtc: string; observedDays: number; missingDays: number; recentObservedDays: number; recentMissingDays: number; note: string };
  served: number;
  serverErrors: number;
  paidFailures?: number;
  /**
   * Payment attempts that never settled over the same days: paid failures plus the payments we refused or
   * could not verify, and a retry whose first pass was not counted (lib/funnel.ts stages). Always at least
   * paidFailures; nothing was charged for any of them, so it is a wider count of lost sales, never a cost.
   */
  unsettledAttempts?: number;
  successRate: number | null;
  recent: { days: number; served: number; serverErrors: number; successRate: number | null };
  medianDailySuccessRate: number | null;
  daysAt99: number;
  byDay: StatusDay[];
  tools: StatusTool[];
}

const CHARS: Record<string, string> = { "&": "&", "<": "<", ">": ">", '"': String.fromCharCode(34), "'": String.fromCharCode(39) };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => CHARS[c] ?? c);
const pct = (r: number | null) => (r === null ? "n/a" : `${(r * 100).toFixed(1)}%`);
const num = (n: number) => n.toLocaleString("en-US");
/** The day string is "YYYY-MM-DD". */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d: string) => `${d.slice(8, 10)} ${MONTHS[Number(d.slice(5, 7)) - 1] ?? d.slice(5, 7)}`;

/** The reason a paid call failed, for the "paid calls that failed" table. */
function reasonOf(t: StatusTool & { topFailures?: { reason: string; count: number }[] }): string {
  const top = t.topFailures ?? [];
  return top.length ? `${top[0].reason}${top[0].count > 1 ? ` (×${top[0].count})` : ""}` : "see the JSON for this tool";
}

export function statusPage(origin: string, report: StatusReport, note: string, brand = "Glyphcall"): string {
  const worst = [...report.tools].sort((a, b) => b.serverErrors - a.serverErrors || b.served - a.served).slice(0, 25);
  const failing = report.tools.filter((t) => t.serverErrors > 0).length;
  // Calls that carried a payment and were answered with an error: the buyer's job was not done and the sale was lost
  // (nothing was charged — settle runs after a successful answer). Shown apart from every other error because it is the
  // one number a buyer feels, and because it was invisible here for a week on 3 Dec 2026.
  const lost = [...report.tools].filter((t) => (t.paidFailures ?? 0) > 0).sort((a, b) => (b.paidFailures ?? 0) - (a.paidFailures ?? 0));
  const paidFailures = report.paidFailures ?? lost.reduce((n, t) => n + (t.paidFailures ?? 0), 0);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reliability: success rate per tool, ${report.windowDays} days | ${esc(brand)}</title>
<meta name="description" content="How many tool calls were answered and how many failed, per tool, over the last ${report.windowDays} days. A failed call is never charged.">
<link rel="canonical" href="${esc(origin)}/status"><link rel="icon" href="/favicon.ico">
<style>
:root{--bg:#fff;--fg:#1a1a1a;--muted:#5f6368;--card:#f6f7f9;--line:#e3e5e8;--accent:#0b57d0;--free:#0b6e4f;--grad:linear-gradient(100deg,#4f46e5,#0f766e)}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--fg:#e8eaed;--muted:#a3a8ae;--card:#1c1f24;--line:#2c3036;--accent:#8ab4f8;--free:#5fd0a5}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:860px;margin:0 auto;padding:0 16px 48px}a{color:var(--accent)}h1{font-size:1.8rem;line-height:1.15;margin:0 0 8px}
.bar{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--line);margin-bottom:22px}
.mark{width:44px;height:44px;border-radius:10px;background:var(--grad);display:grid;place-items:center;flex:none}
.mark svg{width:17px;height:17px}.brand{font-weight:700;color:var(--fg);text-decoration:none;min-height:44px;display:inline-flex}
.bar nav{margin-left:auto;display:flex;gap:6px 14px;flex-wrap:wrap;font-size:.92rem}.bar nav a{min-height:44px;display:inline-flex}
.cards{display:grid;gap:12px;grid-template-columns:1fr;margin:18px 0 22px}
@media (min-width:680px){.cards{grid-template-columns:repeat(4,1fr)}}
.kpi{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:14px}
.kpi b{display:block;font-size:1.6rem;line-height:1.1}
.kpi span{color:var(--muted);font-size:.88rem}
.note{color:var(--muted);font-size:.95rem;max-width:74ch}
h2{font-size:1.1rem;margin:28px 0 8px}
table{border-collapse:collapse;width:100%;font-size:.92rem}
td,th{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left;vertical-align:top}
th{white-space:nowrap;color:var(--muted);font-weight:600}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em}
.wrap{overflow-x:auto}.ok{color:var(--free)}
footer{margin-top:34px;padding-top:14px;border-top:1px solid var(--line);color:var(--muted);font-size:.9rem;display:flex;gap:6px 14px;flex-wrap:wrap}footer a{min-height:44px;display:inline-flex}p a{min-height:44px;display:inline-flex}
/* The per-tool failure table and the paid-failure table carry links too, and they sit in <main> outside
   any <p>: measured 9 Dec at 20px, the last three small targets on the page. main a covers every one of
   them (there is no link catalogue on this page). */
main a{min-height:44px;display:inline-flex}
</style></head><body><main>
<div class="bar"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="#fff"><rect x="4" y="9" width="3" height="6" rx="1.5"/><rect x="10" y="5" width="3" height="14" rx="1.5"/><rect x="16" y="8" width="3" height="8" rx="1.5"/></svg></span>
<a class="brand" href="/">${esc(brand)}</a>
<nav><a href="/tools">All tools</a><a href="/credits">Pricing</a><a href="/docs">Docs</a><a href="/llms.txt">For agents</a></nav></div>
<h1>Reliability</h1>
<p class="note">Recorded tool executions over the last ${report.windowDays} UTC days, including free, unsettled and paid calls. These counts do not measure purchases or customer delivery. The same numbers are available as JSON at <a href="${esc(origin)}/status">${esc(origin)}/status</a> for monitors.</p>
<div class="cards">
<div class="kpi"><b>${pct(report.successRate)}</b><span>answered, ${report.windowDays} days</span></div>
<div class="kpi"><b>${pct(report.recent.successRate)}</b><span>last ${report.recent.days} days</span></div>
<div class="kpi"><b>${num(report.served)}</b><span>calls served</span></div>
<div class="kpi"><b>${num(report.serverErrors)}</b><span>failed server-side</span></div>
<div class="kpi"><b>${num(paidFailures)}</b><span>paid calls answered with an error (nothing was charged)</span></div>
<div class="kpi"><b>${num(report.unsettledAttempts ?? 0)}</b><span>payment attempts that never settled (nothing was charged)</span></div>
</div>
<p class="note">The two numbers count different things and both are shown so they do not have to be reconciled against the revenue funnel: a paid call answered with an error is a payment we verified and then could not serve, while a payment attempt that never settled also includes a payment we refused or could not verify and a retry whose first pass was not counted. Nothing was charged for any of them, so each is a lost sale rather than a cost.</p>
<p class="note">${esc(note)} Rows available: ${report.coverage.observedDays} of ${report.windowDays} days; ${report.coverage.missingDays} missing. Recent: ${report.coverage.recentObservedDays} of ${report.recent.days} days; ${report.coverage.recentMissingDays} missing. ${esc(report.coverage.note)} Median observed day: ${pct(report.medianDailySuccessRate)} · observed days at 99% or better: ${report.daysAt99} · tools with at least one failure: ${failing} of ${report.tools.length}.</p>
<h2>By day</h2><div class="wrap"><table><tr><th>Day</th><th class="n">Served</th><th class="n">Failed</th><th class="n">Answered</th></tr>${report.byDay.map((d) => `<tr><td>${esc(day(d.day))}</td><td class="n">${num(d.served)}</td><td class="n">${num(d.serverErrors)}</td><td class="n ${d.successRate !== null && d.successRate >= 0.99 ? "ok" : ""}">${pct(d.successRate)}</td></tr>`).join("")}</table></div>
<h2>Worst ${worst.length} tools by failures</h2><div class="wrap"><table><tr><th>Tool</th><th class="n">Served</th><th class="n">Failed</th><th class="n">Answered</th><th>Last success</th></tr>${worst.map((t) => `<tr><td><a href="/tools/${esc(t.path.replace(/^\//, "").replace(/\//g, "-"))}"><code>${esc(t.path)}</code></a></td><td class="n">${num(t.served)}</td><td class="n">${num(t.serverErrors)}</td><td class="n ${t.successRate !== null && t.successRate >= 0.99 ? "ok" : ""}">${pct(t.successRate)}</td><td>${t.lastSuccessAt ? esc(t.lastSuccessAt.slice(0, 16).replace("T", " ")) : "not in this window"}</td></tr>`).join("")}</table></div>
${lost.length ? `<h2>Paid calls answered with an error: ${lost.length} tool${lost.length === 1 ? "" : "s"}</h2><div class="wrap"><table><tr><th>Tool</th><th class="n">Paid calls that failed</th><th class="n">Served</th><th>Most common reason</th></tr>${lost.map((t) => `<tr><td><a href="/tools/${esc(t.path.replace(/^\//, "").replace(/\//g, "-"))}"><code>${esc(t.path)}</code></a></td><td class="n">${num(t.paidFailures ?? 0)}</td><td class="n">${num(t.served)}</td><td>${esc(reasonOf(t))}</td></tr>`).join("")}</table></div><p class="note">A paid call answered with an error is a sale lost, not a cost: the payment settles only after a successful answer, so nothing was charged. It is counted apart from every other error because it is the number a buyer feels.</p>` : ""}
<footer><a href="/credits">Pricing</a><a href="/docs">Docs</a><a href="/guides">Guides</a><a href="/tools">All tools</a><a href="/llms.txt">Docs for agents</a><a href="/refunds">Refunds</a> · ${COMPANY_FOOTER}</footer>
</main></body></html>`;
}