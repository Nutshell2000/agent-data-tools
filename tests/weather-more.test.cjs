// /weather/alerts, /weather/history and /fx/history (src/routes/weather-more.ts) against stubbed sources.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
let mf;
before(async () => {
  const b = await build({ stdin: { contents: `import {weatherAlerts,weatherHistory,fxHistory} from './src/routes/weather-more';const ops={alerts:weatherAlerts,history:weatherHistory,fx:fxHistory};export default{async fetch(r){const p=new URL(r.url).searchParams;try{return Response.json(await ops[p.get('op')]((n)=>p.get(n)??undefined))}catch(e){return Response.json({error:e.message,code:e.code},{status:e.status||500})}}}`, resolveDir: process.cwd(), sourcefile: 'weather-more-worker.ts' }, bundle: true, write: false, format: 'esm', platform: 'browser', external: ['cloudflare:*', 'node:*', '@cloudflare/puppeteer'] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'], outboundService: async (r) => {
    const u = new URL(r.url);
    if (u.host === 'api.weather.gov') return u.searchParams.get('point').startsWith('51.') ? new Response('{}', { status: 400 }) : Response.json({ features: [{ properties: { event: 'Flood Watch', severity: 'Severe', description: 'x'.repeat(3000) } }] });
    if (u.host === 'archive-api.open-meteo.com') return Response.json({ timezone: 'Europe/London', daily: { time: ['2026-11-01', '2026-11-02'], temperature_2m_max: [9, null], temperature_2m_min: [3, null] } });
    if (u.host === 'api.frankfurter.dev') return Response.json({ rates: { '2026-11-03': { EUR: 0.9 }, '2026-11-02': { EUR: 0.8 } } });
    return new Response('unexpected', { status: 500 });
  } }));
});
after(async () => { await mf?.dispose(); });
const call = async (params) => { const r = await mf.dispatchFetch('https://worker.test/?' + new URLSearchParams(params)); return { status: r.status, body: await r.json() }; };

test('alerts: an empty call answers for New York, long texts are cut', async () => {
  const { status, body } = await call({ op: 'alerts' });
  assert.equal(status, 200);
  assert.equal(body.place, 'New York');
  assert.equal(body.alerts[0].event, 'Flood Watch');
  assert.equal(body.alerts[0].description.length, 1500);
});

test('alerts: a point outside the United States is refused uncharged', async () => {
  const { status, body } = await call({ op: 'alerts', city: 'London' });
  assert.equal(status, 422);
  assert.equal(body.code, 'OUTSIDE_COVERAGE');
});

test('history: days without data are left out; bad ranges are refused', async () => {
  const ok = await call({ op: 'history', city: 'London', start: '2026-11-01', end: '2026-11-02' });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.days.map((d) => d.date), ['2026-11-01']);
  assert.equal((await call({ op: 'history', start: '2026-01-01', end: '2026-03-01' })).status, 400);
  assert.equal((await call({ op: 'history', start: '2026-11-31' })).status, 400);
});

test('fx history: sorted by day with a summary', async () => {
  const { status, body } = await call({ op: 'fx', start: '2026-11-01', end: '2026-11-30' });
  assert.equal(status, 200);
  assert.deepEqual(body.rates.map((x) => x.rate), [0.8, 0.9]);
  assert.equal(body.summary.changePercent, 12.5);
  assert.equal((await call({ op: 'fx', from: 'USD', to: 'USD' })).status, 400);
});
