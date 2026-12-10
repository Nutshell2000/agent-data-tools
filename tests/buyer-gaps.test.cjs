// The three jobs traced from our repeat buyers (5 Dec 2026): Kalshi markets, DEX volumes, earnings calendar. Each handler
// is driven with a recorded upstream answer (no network) and must answer the shape its listing publishes.
const assert = require('node:assert/strict');
const { before, test, afterEach } = require('node:test');
const { build } = require('esbuild');
const Module = require('node:module');

let G;
const realFetch = globalThis.fetch;
before(async () => {
  const entry = require.resolve('../src/routes/buyer-gaps.ts');
  const out = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const mod = new Module(entry, null); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(out.outputFiles[0].text, entry); G = mod.exports;
});
afterEach(() => { globalThis.fetch = realFetch; });
const answer = (body, seen) => { globalThis.fetch = async (url, init) => { seen?.push({ url: String(url), init }); return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }); }; };
const q = (o) => (k) => o[k];

test('/kalshi/markets reads Kalshi trending search and shapes events and markets', async () => {
  const seen = [];
  answer({ current_page: [{ series_ticker: 'KXFEDDECISION', series_title: 'Fed meeting', event_ticker: 'KXFEDDECISION-26DEC', event_title: 'Fed decision in December?', event_subtitle: 'On Dec 9, 2026', category: 'Economics', recent_volume: 7080905, total_volume: 44286652, active_market_count: 5, markets: [{ ticker: 'KXFEDDECISION-26DEC-H25', title: 'Hike 25?', yes_subtitle: 'Hike 25bps', yes_bid_dollars: '0.9500', yes_ask_dollars: '0.9600', last_price_dollars: '0.9500', previous_price_dollars: '0.9400', volume: 16671044, close_ts: '2026-12-09T18:59:00Z' }] }] }, seen);
  const r = await G.kalshiMarkets(q({ q: 'fed', limit: '1' }));
  assert.match(seen[0].url, /search\/series\?order_by=trending&page_size=1&query=fed$/);
  assert.equal(r.count, 1);
  assert.equal(r.events[0].eventTicker, 'KXFEDDECISION-26DEC');
  assert.deepEqual(r.events[0].markets[0], { ticker: 'KXFEDDECISION-26DEC-H25', title: 'Hike 25?', outcome: 'Hike 25bps', yesBid: 0.95, yesAsk: 0.96, lastPrice: 0.95, previousPrice: 0.94, volume: 16671044, closeTime: '2026-12-09T18:59:00Z' });
  answer({ current_page: [] });
  await assert.rejects(G.kalshiMarkets(q({ q: 'nothing' })), (e) => e.status === 404);
});

test('/defi/dex-volumes ranks protocols by 24h volume with their share, for one chain', async () => {
  const seen = [];
  answer({ total24h: 1000, total7d: 7000, total30d: 30000, change_1d: 5, change_7d: -1, change_1m: 2, protocols: [{ name: 'B', slug: 'b', category: 'Dexs', chains: ['Base'], total24h: 250, total7d: 1, total30d: 2 }, { name: 'A', displayName: 'A Dex', slug: 'a', chains: ['Base', 'Ethereum'], total24h: 750 }, { name: 'Z', total24h: 0 }] }, seen);
  const r = await G.dexVolumes(q({ chain: 'Base', limit: '5' }));
  assert.match(seen[0].url, /overview\/dexs\/Base\?/);
  assert.equal(r.protocolCount, 2);
  assert.deepEqual(r.protocols.map((p) => [p.name, p.sharePct, p.chains]), [['A Dex', 75, 2], ['B', 25, 1]]);
  await assert.rejects(G.dexVolumes(q({ chain: 'bad/../chain' })), (e) => e.status === 400);
});

test('/stock/earnings-calendar asks like a browser, parses money and sorts by market cap', async () => {
  const seen = [];
  answer({ data: { rows: [{ symbol: 'SMALL', name: 'Small Co', time: 'time-pre-market', marketCap: '$1,000', epsForecast: '($0.08)', noOfEsts: '2', lastYearEPS: '$0.10', lastYearRptDt: '11/14/2025', fiscalQuarterEnding: 'Sep/2026' }, { symbol: 'BIG', name: 'Big Co', time: 'time-after-hours', marketCap: '$9,000,000', epsForecast: '$1.25', noOfEsts: '10', lastYearEPS: 'N/A' }] } }, seen);
  const r = await G.earningsCalendar(q({ date: '2026-12-08' }));
  assert.match(seen[0].url, /earnings\?date=2026-12-08$/);
  assert.match(seen[0].init.headers['user-agent'], /Mozilla/);
  assert.deepEqual(r.earnings.map((e) => [e.symbol, e.time, e.marketCap, e.epsForecast, e.lastYearEps]), [['BIG', 'after market close', 9000000, 1.25, null], ['SMALL', 'before market open', 1000, -0.08, 0.1]]);
  await assert.rejects(G.earningsCalendar(q({ date: '12/08/2026' })), (e) => e.status === 400);
});
