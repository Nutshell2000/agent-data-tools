/**
 * Three jobs our repeat buyers pay other sellers for (traced on Base, 25 Nov - 5 Dec 2026), each from a free public source:
 * Kalshi prediction markets (we sold only Polymarket), DEX trading volumes by protocol (DefiLlama's overview, which the
 * buyers bought through a reseller at $0.005) and the US earnings calendar (bought at $0.005). Read-only; nothing here
 * trades. Prices start at the acquisition price, like the other jobs those buyers already buy from us.
 */
import { entry, getJson, num, opt, type Entry, type Input } from "../family";
import { HttpError } from "../lib/env";

const PRICE = "$0.002";
const KALSHI_SEARCH = "https://api.elections.kalshi.com/v1/search/series";
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : null; };
const round = (v: number | null, d = 2) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);

interface KalshiMarket {
  ticker?: string; title?: string; yes_subtitle?: string; yes_bid_dollars?: string; yes_ask_dollars?: string; last_price_dollars?: string;
  previous_price_dollars?: string; volume?: number; close_ts?: string; result?: string;
}
interface KalshiSeries {
  series_ticker?: string; series_title?: string; event_ticker?: string; event_title?: string; event_subtitle?: string; category?: string;
  recent_volume?: number; total_volume?: number; total_market_count?: number; active_market_count?: number; markets?: KalshiMarket[];
}

/** Kalshi's own trending search: the events with the most recent volume, or those matching a search, with their markets. */
export async function kalshiMarkets(q: Input) {
  const limit = num(q, "limit", { min: 1, max: 20, fallback: 10, integer: true });
  const search = opt(q, "q", 200) ?? opt(q, "query", 200);
  const category = opt(q, "category", 80);
  const r = await getJson<{ total_results_count?: number; current_page?: KalshiSeries[] }>(
    `${KALSHI_SEARCH}?order_by=trending&page_size=${Math.min(50, limit * (category ? 5 : 1))}${search || category ? `&query=${encodeURIComponent(search ?? category ?? "")}` : ""}`, { timeoutMs: 12_000, maxBytes: 4_000_000 });
  const hits = (r.current_page ?? []).filter((e) => !category || (e.category ?? "").toLowerCase().includes(category.toLowerCase())).slice(0, limit);
  if (!hits.length) throw new HttpError(404, `no open Kalshi event matches${search ? ` "${search}"` : ""}${category ? ` in category "${category}"` : ""}`);
  return {
    query: search ?? null, category: category ?? null, count: hits.length,
    events: hits.map((e) => ({
      title: e.event_title ?? null, subtitle: e.event_subtitle || null, eventTicker: e.event_ticker ?? null, seriesTicker: e.series_ticker ?? null,
      series: e.series_title ?? null, category: e.category ?? null, recentVolume: n(e.recent_volume), totalVolume: n(e.total_volume),
      marketCount: n(e.active_market_count ?? e.total_market_count),
      markets: (e.markets ?? []).slice(0, 8).map((m) => ({
        ticker: m.ticker ?? null, title: m.title ?? null, outcome: m.yes_subtitle ?? null,
        yesBid: n(m.yes_bid_dollars), yesAsk: n(m.yes_ask_dollars), lastPrice: n(m.last_price_dollars), previousPrice: n(m.previous_price_dollars),
        volume: n(m.volume), closeTime: m.close_ts ?? null,
      })),
      url: e.series_ticker ? `https://kalshi.com/markets/${encodeURIComponent(e.series_ticker.toLowerCase())}` : null,
    })),
    note: "Prices in dollars per $1 contract. Not financial advice.",
    checkedAt: new Date().toISOString(),
  };
}

interface DexProtocol { name?: string; displayName?: string; slug?: string; category?: string; chains?: string[]; total24h?: number | null; total7d?: number | null; total30d?: number | null; change_1d?: number | null; change_7d?: number | null }
interface DexOverview { total24h?: number; total7d?: number; total30d?: number; change_1d?: number; change_7d?: number; change_1m?: number; allChains?: string[]; protocols?: DexProtocol[] }

/** DEX trading volume: the market total and the top protocols by 24-hour volume, for all chains or one chain. */
export async function dexVolumes(q: Input) {
  const limit = num(q, "limit", { min: 1, max: 50, fallback: 15, integer: true });
  const chainIn = opt(q, "chain", 60);
  const chain = chainIn?.trim();
  if (chain && !/^[A-Za-z0-9 ._-]{2,60}$/.test(chain)) throw new HttpError(400, "chain must be a chain name such as Base, Solana, Ethereum or Arbitrum");
  const url = `https://api.llama.fi/overview/dexs${chain ? `/${encodeURIComponent(chain)}` : ""}?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyVolume`;
  const r = await getJson<DexOverview>(url, { timeoutMs: 15_000, maxBytes: 12_000_000, notFound: `DefiLlama has no DEX volume for chain "${chain}"; use a chain name such as Base, Solana or Ethereum` });
  const protocols = (r.protocols ?? []).filter((p) => (p.total24h ?? 0) > 0).sort((a, b) => (b.total24h ?? 0) - (a.total24h ?? 0));
  if (!protocols.length) throw new HttpError(404, `no DEX volume reported${chain ? ` on ${chain}` : ""}`);
  const total = n(r.total24h);
  return {
    chain: chain ?? "all",
    total24hUsd: round(total, 0), total7dUsd: round(n(r.total7d), 0), total30dUsd: round(n(r.total30d), 0),
    change1dPct: round(n(r.change_1d)), change7dPct: round(n(r.change_7d)), change1mPct: round(n(r.change_1m)),
    protocolCount: protocols.length,
    protocols: protocols.slice(0, limit).map((p) => ({
      name: p.displayName || p.name || null, slug: p.slug ?? null, category: p.category ?? null,
      volume24hUsd: round(n(p.total24h), 0), volume7dUsd: round(n(p.total7d), 0), volume30dUsd: round(n(p.total30d), 0),
      sharePct: total ? round(((p.total24h ?? 0) / total) * 100) : null,
      change1dPct: round(n(p.change_1d)), change7dPct: round(n(p.change_7d)), chains: (p.chains ?? []).length,
    })),
    source: "DefiLlama DEX volume overview",
    checkedAt: new Date().toISOString(),
  };
}

interface NasdaqRow { symbol?: string; name?: string; time?: string; marketCap?: string; fiscalQuarterEnding?: string; epsForecast?: string; noOfEsts?: string; lastYearRptDt?: string; lastYearEPS?: string }

const money = (s: string | undefined) => {
  if (!s || s === "N/A") return null;
  const neg = /^\(.*\)$/.test(s.trim());
  const v = Number(s.replace(/[$,()\s]/g, ""));
  return Number.isFinite(v) ? (neg ? -v : v) : null;
};
const NASDAQ_HEADERS = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", accept: "application/json, text/plain, */*", "accept-language": "en-US,en;q=0.9", origin: "https://www.nasdaq.com", referer: "https://www.nasdaq.com/" };
const TIMES: Record<string, string> = { "time-pre-market": "before market open", "time-after-hours": "after market close", "time-not-supplied": "not given" };

/** Companies reporting earnings on one US trading day, with the consensus EPS forecast and last year's EPS. */
export async function earningsCalendar(q: Input) {
  const dateIn = opt(q, "date", 10) ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIn) || Number.isNaN(Date.parse(dateIn))) throw new HttpError(400, "date must be YYYY-MM-DD");
  const symbol = opt(q, "symbol", 12)?.toUpperCase();
  const limit = num(q, "limit", { min: 1, max: 200, fallback: 50, integer: true });
  // Nasdaq's calendar API answers only browser-like requests (an API user agent times out).
  const res = await fetch(`https://api.nasdaq.com/api/calendar/earnings?date=${dateIn}`, { headers: NASDAQ_HEADERS, signal: AbortSignal.timeout(12_000) }).catch(() => null);
  if (!res || !res.ok) throw new HttpError(502, `the earnings calendar did not answer${res ? ` (HTTP ${res.status})` : " in time"}; try again`);
  const r = (await res.json().catch(() => ({}))) as { data?: { asOf?: string; rows?: NasdaqRow[] | null } };
  const rows = (r.data?.rows ?? []).filter((x) => !symbol || x.symbol?.toUpperCase() === symbol);
  rows.sort((a, b) => (money(b.marketCap) ?? 0) - (money(a.marketCap) ?? 0));
  return {
    date: dateIn, symbol: symbol ?? null, count: rows.length,
    earnings: rows.slice(0, limit).map((x) => ({
      symbol: x.symbol ?? null, name: x.name ?? null,
      time: (x.time && Object.hasOwn(TIMES, x.time) ? TIMES[x.time] : x.time) ?? null,
      marketCap: money(x.marketCap), fiscalQuarter: x.fiscalQuarterEnding ?? null,
      epsForecast: money(x.epsForecast), estimates: n(x.noOfEsts), lastYearReportDate: x.lastYearRptDt || null, lastYearEps: money(x.lastYearEPS),
    })),
    note: rows.length ? "Report dates can move." : "No US company has published an earnings report for this day (weekends and holidays are empty).",
    checkedAt: new Date().toISOString(),
  };
}

export const BUYER_GAPS: Entry[] = [
  entry("/kalshi/markets", "Kalshi odds",
    "Kalshi events, trending or by search or category, each with up to 8 markets: yes bid, ask, last price (implied probability), volume, close time. Use to read the odds on a Fed decision, election or crypto event.",
    ["kalshi", "prediction-markets", "odds", "elections", "forecasts"],
    {
      q: { type: "string", description: "Optional search words; default trending", example: "fed" },
      category: { type: "string", description: "Optional category, e.g. Economics, Politics, Crypto", example: "Economics" },
      limit: { type: "integer", description: "Events to return, 1-20 (default 10)", example: 5 },
    },
    { query: "fed", category: null, count: 1, events: [{ title: "Fed decision in December?", subtitle: "On Dec 9, 2026", eventTicker: "KXFEDDECISION-26DEC", seriesTicker: "KXFEDDECISION", series: "Fed meeting", category: "Economics", recentVolume: 7080905, totalVolume: 44286652, marketCount: 5, markets: [{ ticker: "KXFEDDECISION-26DEC-H25", title: "Hike 25bps?", outcome: "Hike 25bps", yesBid: 0.95, yesAsk: 0.96, lastPrice: 0.95, previousPrice: 0.95, volume: 16671044, closeTime: "2026-12-09T18:59:00Z" }], url: "https://kalshi.com/markets/kxfeddecision" }], note: "Prices in dollars per $1 contract. Not financial advice.", checkedAt: "2026-12-05T00:30:00.000Z" },
    (_env, q) => kalshiMarkets(q), PRICE),
  entry("/defi/dex-volumes", "DEX volumes",
    "DefiLlama DEX volume, all chains or one: 24-hour, 7-day and 30-day totals with change, and the top protocols with share. Use to rank DEXs or spot one gaining share.",
    ["dex-volume", "defillama", "defi", "trading-volume", "dex"],
    {
      chain: { type: "string", description: "Optional chain, e.g. Base, Solana; default all", example: "Base" },
      limit: { type: "integer", description: "Protocols to return, 1-50 (default 15)", example: 5 },
    },
    { chain: "Base", total24hUsd: 1850000000, total7dUsd: 11200000000, total30dUsd: 46000000000, change1dPct: 12.4, change7dPct: -3.1, change1mPct: 8.2, protocolCount: 112, protocols: [{ name: "Aerodrome Slipstream", slug: "aerodrome-slipstream", category: "Dexs", volume24hUsd: 720000000, volume7dUsd: 4300000000, volume30dUsd: 17800000000, sharePct: 38.92, change1dPct: 10.5, change7dPct: -2.2, chains: 1 }], source: "DefiLlama DEX volume overview", checkedAt: "2026-12-05T00:30:00.000Z" },
    (_env, q) => dexVolumes(q), PRICE),
  entry("/stock/earnings-calendar", "Earnings calendar",
    "US companies reporting on a day, largest first: symbol, time, market cap, quarter, EPS forecast, estimates, last year's EPS. Use to see who reports today or when a stock reports.",
    ["earnings-calendar", "earnings", "stocks", "eps", "equities"],
    {
      date: { type: "string", description: "Day as YYYY-MM-DD (default today, UTC)", example: "2026-12-04" },
      symbol: { type: "string", description: "Optional ticker", example: "AREC" },
      limit: { type: "integer", description: "Companies to return, 1-200 (default 50)", example: 10 },
    },
    { date: "2026-12-04", symbol: null, count: 1, earnings: [{ symbol: "AREC", name: "American Resources Corporation", time: "not given", marketCap: 167990688, fiscalQuarter: "Sep/2026", epsForecast: -0.08, estimates: 2, lastYearReportDate: "11/14/2025", lastYearEps: -0.07 }], note: "Report dates can move.", checkedAt: "2026-12-05T00:30:00.000Z" },
    (_env, q) => earningsCalendar(q), PRICE),
];
