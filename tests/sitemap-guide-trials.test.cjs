const assert = require('node:assert/strict');
const fs = require('node:fs');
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

let sitemap;
before(async () => { sitemap = await load(require.resolve('../src/guides/sitemap.ts')); });

test('sitemap guide tells the truth about free trials', () => {
  const origin = 'https://api.example.test';
  const off = sitemap.sitemapGuideMarkdown(origin, false);
  const on = sitemap.sitemapGuideMarkdown(origin, true);
  assert.match(off, /trials are disabled/);
  assert.doesNotMatch(off, /trial=1/);
  assert.doesNotMatch(on, /trials are disabled/);
  assert.match(on, /trial=1/);
  assert.match(on, /3 successful calls per caller/);
  assert.match(on, /not AI, speech, transcription/);
  const html = sitemap.sitemapGuideHtml(origin, true);
  assert.doesNotMatch(html, /trials are disabled/);
  assert.match(html, /trial=1/);
});

test('both sitemap guide routes derive free-trial wording from the live switches', () => {
  const source = fs.readFileSync('src/index.ts', 'utf8');
  const routes = source.match(/app\.get\("\/guides\/sitemap(?:\.md)?"[^\n]*/g) ?? [];
  assert.equal(routes.length, 2, 'both HTML and Markdown guide routes exist');
  for (const route of routes) {
    assert.match(route, /trialsEnabled\(c\.env\) && httpFree\("\/sitemap"\)/, route);
  }
});
