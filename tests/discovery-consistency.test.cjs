const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const esbuild = require('esbuild');

async function load(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const loaded = new Module(entry, module);
  loaded.filename = entry;
  loaded.paths = Module._nodeModulePaths(process.cwd());
  loaded._compile(result.outputFiles[0].text, entry);
  return loaded.exports;
}

let index, discovery, publicSite;
before(async () => {
  index = await load(require.resolve('../src/lib/discovery-index.ts'));
  discovery = await load(require.resolve('../src/discovery.ts'));
  publicSite = await load(require.resolve('../src/lib/public-site.ts'));
});

test('discovery resources carry the current time, not the epoch', () => {
  const env = { NETWORK: 'eip155:8453', EXTRA_NETWORKS: '', PAY_TO: '0x6293ded2684f1a76e26becef87c137d691fbf800', SOLANA_PAY_TO: '' };
  const page = index.discoveryResources(env, 'https://api.test', 25);
  assert.ok(page.items.length > 0);
  const stamps = new Set(page.items.map((i) => i.lastUpdated));
  assert.equal(stamps.size, 1, 'one timestamp for the whole response');
  const stamp = [...stamps][0];
  assert.match(stamp, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(Math.abs(Date.now() - Date.parse(stamp)) < 60_000, `stamp ${stamp} is current`);
});

test('the server card names both tool counts it publishes', () => {
  const card = discovery.mcpServerCard('https://api.test');
  assert.equal(typeof card.canonicalToolCount, 'number');
  assert.equal(card.canonicalToolCount, card.toolCount);
  assert.ok(card.callablePathCount >= card.canonicalToolCount);
  assert.equal(card.tools.length, card.callablePathCount);
});

test('robots.txt keeps the public sitemap and adds the worker tool sitemap', () => {
  const here = 'https://api.test';
  const robots = ['User-agent: *', `Sitemap: ${here}/sitemap.xml`].join('\n');
  const out = publicSite.withPublicSitemap(robots, here, 'https://glyphcall.com');
  assert.match(out, /Sitemap: https:\/\/glyphcall\.com\/sitemap\.xml/);
  assert.match(out, /Sitemap: https:\/\/api\.test\/sitemap\.xml/);
});
