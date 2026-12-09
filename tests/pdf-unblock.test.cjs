const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

async function load(entry) {
  const b = await build({ entryPoints: [entry], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent', external: ['@cloudflare/puppeteer'] });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('a DOI is read from publisher, doi.org and query URLs; other URLs have none (9 Dec 2026)', async () => {
  const { doiOf } = await load('src/lib/pdf-oa.ts');
  assert.equal(doiOf('https://doi.org/10.1038/s41586-020-2649-2'), '10.1038/s41586-020-2649-2');
  assert.equal(doiOf('https://onlinelibrary.wiley.com/doi/pdf/10.1002/anie.202012345'), '10.1002/anie.202012345');
  assert.equal(doiOf('https://www.pnas.org/doi/10.1073/pnas.2101234118.pdf'), '10.1073/pnas.2101234118');
  assert.equal(doiOf('https://example.com/get?doi=10.1145%2F3442188.3445922&x=1'), '10.1145/3442188.3445922');
  assert.equal(doiOf('https://example.com/report-2024.pdf'), null);
});

test('open-access links come from OpenAlex, OA only, hosts other than the refusing one first, at most four', async () => {
  const { oaPdfLinks } = await load('src/lib/pdf-oa.ts');
  const seen = [];
  const fetcher = async (url) => { seen.push(String(url)); return json({
    best_oa_location: { is_oa: true, pdf_url: 'https://www.publisher.example/a.pdf' },
    locations: [
      { is_oa: true, pdf_url: 'https://www.publisher.example/a.pdf' },
      { is_oa: false, pdf_url: 'https://paywall.example/a.pdf' },
      { is_oa: true, pdf_url: 'https://europepmc.org/a.pdf' },
      { is_oa: true, pdf_url: null },
      { is_oa: true, pdf_url: 'ftp://old.example/a.pdf' },
    ],
  }); };
  const links = await oaPdfLinks('10.1/x', 'publisher.example', 'k', fetcher);
  assert.deepEqual(links, ['https://europepmc.org/a.pdf', 'https://www.publisher.example/a.pdf']);
  assert.match(seen[0], /api\.openalex\.org\/works\/doi:10\.1\/x\?.*api_key=k/);
  assert.deepEqual(await oaPdfLinks('10.1/x', 'h', undefined, async () => json({}, 404)), []);
  assert.deepEqual(await oaPdfLinks('10.1/x', 'h', undefined, async () => { throw new Error('down'); }), []);
});

test('the browser read fetches in the page and returns the exact bytes in slices', async () => {
  const { fetchScript, sliceScript, fromBase64 } = await load('src/lib/pdf-browser.ts');
  const pdf = new Uint8Array(1_000_000).map((_, i) => (i < 4 ? [0x25, 0x50, 0x44, 0x46][i] : i % 251));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(pdf, { status: 200, headers: { 'content-type': 'application/pdf' } });
  try {
    const info = JSON.parse(await eval(fetchScript('https://site.example/a.pdf', 10_000_000)));
    assert.deepEqual(info, { status: 200, size: pdf.length, type: 'application/pdf' });
    const out = new Uint8Array(info.size);
    for (let at = 0; at < info.size; at += 384 * 1024) out.set(fromBase64(eval(sliceScript(at, Math.min(384 * 1024, info.size - at)))), at);
    assert.deepEqual(out, pdf);
    assert.equal(JSON.parse(await eval(fetchScript('https://site.example/a.pdf', 10))).status, 413);
    globalThis.fetch = async () => new Response('no', { status: 403 });
    assert.equal(JSON.parse(await eval(fetchScript('https://site.example/a.pdf', 10_000_000))).status, 403);
  } finally { globalThis.fetch = realFetch; delete globalThis.__adtPdf; }
});
