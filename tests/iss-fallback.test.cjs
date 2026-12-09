const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

async function load() {
  const b = await build({ entryPoints: ['src/routes/public-data.ts'], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return Object.values(m.exports).flat().find((e) => e && e.endpoint && e.endpoint.path === '/iss');
}

const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

test('/iss answers from wheretheiss.at, and from Open Notify (position only) when it does not answer (9 Dec 2026)', async (t) => {
  const iss = await load();
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => String(url).includes('wheretheiss')
    ? json({ latitude: 1.5, longitude: 2.5, altitude: 418.24, velocity: 27580.4, visibility: 'daylight', timestamp: 1796846173 })
    : json({});
  const a = await iss.run({}, () => undefined);
  assert.deepEqual([a.lat, a.altitudeKm, a.speedKmh, a.visibility, a.source], [1.5, 418.2, 27580, 'daylight', undefined]);

  globalThis.fetch = async (url) => {
    if (String(url).includes('wheretheiss')) throw new TypeError('network down');
    return json({ message: 'success', timestamp: 1796846173, iss_position: { latitude: '-51.5739', longitude: '37.6044' } });
  };
  const b = await iss.run({}, () => undefined);
  assert.deepEqual([b.lat, b.lon, b.altitudeKm, b.speedKmh, b.visibility, b.source], [-51.5739, 37.6044, null, null, null, 'Open Notify (position only)']);
  assert.equal(b.time, new Date(1796846173 * 1000).toISOString());

  globalThis.fetch = async () => { throw new TypeError('network down'); };
  await assert.rejects(() => iss.run({}, () => undefined));
});
