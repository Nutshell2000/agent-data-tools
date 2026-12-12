// The competitor comparison pages (src/lib/alternatives-page.ts): every page states its own canonical, keeps the
// title/description within search limits, carries FAQPage JSON-LD matching the visible questions, dates the
// competitor column, and never claims subtitle files are free (they are part of a plan or the $1 pack since the
// 10 Dec 2026 voice fix). Our numbers come from constants, so the rendered figures must track them.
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

let pages, credits, console_, split, discovery;
before(async () => {
  pages = await load(require.resolve('../src/lib/alternatives-page.ts'));
  credits = await load(require.resolve('../src/lib/credits.ts'));
  console_ = await load(require.resolve('../src/lib/voice-console.ts'));
  split = await load(require.resolve('../src/lib/tool-page-split.ts'));
  discovery = await load(require.resolve('../src/discovery.ts'));
});

const PRICES = { long: '$0.05', short: '$0.01', summary: '$0.05' };
const ORIGIN = 'https://glyphcall.com';

test('every comparison page renders with bounded metadata, its canonical, dated competitor column and matching FAQ JSON-LD', () => {
  assert.equal(pages.ALTERNATIVE_PAGES.length, 5);
  assert.equal(pages.ALTERNATIVE_PAGES[0].path, '/alternatives/elevenlabs');
  for (const { path, page } of pages.ALTERNATIVE_PAGES) {
    const html = page(ORIGIN, PRICES);
    const title = /<title>([^<]+)<\/title>/.exec(html)[1];
    assert.ok(title.length <= 60, `${path} title ${title.length} chars`);
    const description = /<meta name="description" content="([^"]+)"/.exec(html)[1];
    assert.ok(description.length <= 160, `${path} description ${description.length} chars`);
    assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN}${path}">`), `${path} canonical`);
    assert.match(html, /public pricing page listed on \d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December) 2026/, `${path} dates the competitor read`);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1].replace(/\\u003c/g, '<')));
    const faqLd = ld.find((d) => d['@type'] === 'FAQPage');
    assert.ok(faqLd, `${path} has FAQPage JSON-LD`);
    const visible = [...html.matchAll(/<details><summary>([^<]+)<\/summary>/g)].map((m) => m[1]);
    assert.deepEqual(faqLd.mainEntity.map((e) => e.name), visible, `${path} JSON-LD questions match the visible ones`);
    assert.ok(!html.includes('with subtitles in SRT and VTT. Long recordings'), `${path} does not claim free subtitle files`);
    assert.match(html, /Subtitle files \(SRT\/VTT\) and long recordings are part of a plan or the \$1 pack/, `${path} qualifies subtitle files`);
    // footer cross-links every comparison page
    for (const other of pages.ALTERNATIVE_PAGES) assert.ok(html.includes(`href="${other.path}"`), `${path} footer links ${other.path}`);
  }
});

test('our figures track the constants: voice count, language list and pack hours', () => {
  const html = pages.ALTERNATIVE_PAGES[0].page(ORIGIN, PRICES);
  const voices = `${console_.CONSOLE_VOICES.length} free voices in ${console_.CONSOLE_VOICE_LANGS.length} languages`;
  assert.ok(html.includes(voices), `page states ${voices}`);
  for (const l of console_.CONSOLE_VOICE_LANGS) assert.ok(l.label.length > 0);
  // the language parenthetical is derived from CONSOLE_VOICE_LANGS, so every group is named
  assert.match(html, /English \(US\), English \(UK\), Spanish, French, Italian, Portuguese \(Brazil\), Hindi, Japanese, Mandarin/, 'derived language list');
  const packHours = Math.floor(credits.VOICE_HOURS_PACK_CREDITS / 50);
  assert.ok(html.includes(`about ${packHours} hours`), 'pack hours come from the credit price');
});

test('every comparison page is a voice-site page in the sitemaps (12 Dec 2026 regression)', () => {
  // VOICE_KEEP in lib/tool-page-split.ts is a hardcoded allowlist: a listed human page missing from it is
  // classified as a tool page, which drops it from glyphcall.com's sitemap and redirects browsers to the tool
  // host. The four pages added 11 Dec shipped missing from the live sitemap until this pin existed.
  const paths = discovery.sitemapPaths();
  const voice = split.sitemapFor('voice', paths);
  const tools = split.sitemapFor('tools', paths);
  for (const { path } of pages.ALTERNATIVE_PAGES) {
    assert.ok(paths.includes(path), `${path} is listed`);
    assert.ok(voice.includes(path), `${path} is in the voice (glyphcall.com) sitemap`);
    assert.ok(!tools.includes(path), `${path} is not in the tool-host sitemap`);
    assert.equal(split.isToolPagePath(path, new Set(paths)), false, `${path} is not a tool page (no browser redirect)`);
  }
});
