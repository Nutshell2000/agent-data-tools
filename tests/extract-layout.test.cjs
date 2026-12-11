// Reading quality (11 Dec 2026), each case seen on a real page: Wikipedia's language menu filled the link list, Hacker
// News (layout tables) came out as one line, and card links wrapping a heading produced broken Markdown.
const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const { build } = require('esbuild');
let pageContent;
before(async () => {
  const out = await build({ entryPoints: ['src/lib/page-content.ts'], bundle: true, write: false, format: 'cjs', platform: 'node' });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', out.outputFiles[0].text)(require, mod, mod.exports);
  pageContent = mod.exports.pageContent;
});
const read = (body) => pageContent(`<html><body><main>${body}</main></body></html>`, 'https://public.example/a', 100000);

test('site chrome inside main is left out of text and links', () => {
  const v = read('<div class="vector-menu mw-portlet-lang"><a href="/de">Deutsch</a></div><div role="navigation"><a href="/nav">Menu entry</a></div><h1>Title</h1><p>Body <span class="mw-editsection">[edit]</span> text with a <a href="/ref">reference</a>.</p>');
  assert.doesNotMatch(v.text, /Deutsch|Menu entry|\[edit\]/);
  assert.deepEqual(v.links.map((l) => l.href), ['https://public.example/ref']);
});

test('layout tables read as lines, data tables stay tables', () => {
  const v = read('<table><tr><td><table><tr><td>1.</td><td><a href="/one">First story</a></td></tr><tr><td></td><td>10 points</td></tr><tr><td>2.</td><td><a href="/two">Second story</a></td></tr></table></td></tr></table><table><tr><th>Plan</th><th>Price</th></tr><tr><td>Pro</td><td>$3</td></tr></table>');
  assert.match(v.markdown, /1\.\s+\[First story\]\(https:\/\/public\.example\/one\)\n/);
  assert.match(v.markdown, /\n\s*2\.\s+\[Second story\]/);
  assert.match(v.markdown, /\| Plan \| Price \|/);
  assert.equal(v.tables.length, 1);
  const layoutRole = read('<table role="presentation"><tr><td><p>Newsletter paragraph.</p></td></tr></table>');
  assert.doesNotMatch(layoutRole.markdown, /\|/);
});

test('card links keep valid Markdown and empty links are dropped from it', () => {
  const v = read('<p>December 10</p><a href="/post"><h2>Scaling to 40 million</h2></a><p>x</p><a href="/card"><h3>Card title</h3><p>Card summary.</p></a><a href="/vote"></a>');
  assert.match(v.markdown, /\n## \[Scaling to 40 million\]\(https:\/\/public\.example\/post\)/);
  assert.match(v.markdown, /\n### \[Card title\]\(https:\/\/public\.example\/card\)\n\nCard summary\./);
  assert.doesNotMatch(v.markdown, /\[\]\(/);
  assert.ok(v.links.some((l) => l.href === 'https://public.example/vote'));
});

test('spans styled as separate lines do not run words together', () => {
  const v = read('<h1><span>Pricing that fits your business.</span><span>Pay as you go.</span></h1><p><span>2.5% + SEK 1.80</span><span><span>for UK cards</span></span></p><p><span>Hel</span><span>lo</span>, 1<span>st</span>, <span>4</span><span>K</span> and <span>21</span><span>st</span>.</p>');
  assert.match(v.text, /your business\. Pay as you go/);
  assert.match(v.markdown, /SEK 1\.80 for UK cards/);
  assert.match(v.text, /Hello, 1st, 4K and 21st\./);
});

test('adjacent links are kept apart', () => {
  const v = read('<p><a href="/a">cli</a><a href="/b">wasm</a></p>');
  assert.match(v.text, /cli wasm/);
  assert.match(v.markdown, /\) \[wasm\]/);
});

test('a bot check answered as a page is refused, a real article with such a title is not', () => {
  const html = (title, body) => pageContent(`<html><head><title>${title}</title></head><body>${body}</body></html>`, 'https://public.example/a', 100000);
  assert.throws(() => html('Client Challenge', '<p>A required part of this site could not load.</p>'), { code: 'EXTRACTION_BLOCKED' });
  assert.throws(() => html('Access Denied', '<h1>Access Denied</h1><p>You do not have permission.</p>'), { code: 'EXTRACTION_BLOCKED' });
  assert.match(html('Access denied', `<main><h1>Access denied</h1><p>${'How this HTTP error works. '.repeat(60)}</p></main>`).text, /HTTP error/);
});
