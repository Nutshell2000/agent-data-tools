// /page/find and /site/crawl (src/routes/reading.ts) in a real Workers runtime against a stubbed site.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
const para = (s) => `<p>${s} ${'Filler sentence about nothing in particular. '.repeat(15)}</p>`;
const page = (title, body) => `<html><head><title>${title}</title></head><body><main><h1>${title}</h1>${body}</main></body></html>`;
const site = {
  '/manual': page('Manual', `<h2>Install</h2>${para('Run the installer.')}<h2>Refunds</h2>${para('Refunds are paid within fourteen days of a request.')}<h2>Support</h2>${para('Write to us.')}`),
  '/docs/': page('Docs', '<p>Start here.</p><a href="/docs/a">A</a> <a href="/docs/b#part">B</a> <a href="/docs/secret">S</a> <a href="/blog">Blog</a> <a href="/docs/logo.png">Logo</a> <a href="https://elsewhere.example/docs/x">Else</a> <a href="/docs/gone">Gone</a>'),
  '/docs/a': page('Page A', '<p>Alpha text.</p><a href="/docs/c">C</a><a href="/docs/">Home</a>'),
  '/docs/b': page('Page B', '<p>Beta text.</p>'),
  '/docs/c': page('Page C', '<p>Gamma text.</p>'),
};
const fetched = [];
// A hosted browser that renders any page to a front page linking into the docs.
const BROWSER = `export default { launch: async () => { let at = ''; return { newPage: async () => ({ setRequestInterception: async () => {}, on: () => {}, setViewport: async () => {}, goto: async (u) => { at = u; return { status: () => 200 }; }, content: async () => '<html><head><title>Rendered</title></head><body><main><h1>Rendered</h1><p>' + 'Rendered body text. '.repeat(20) + '</p><a href="/docs/a">A</a></main></body></html>', url: () => at }), close: async () => {} }; } };`;
let mf;
before(async () => {
  const b = await build({ stdin: { contents: `import {findInPage,crawl} from './src/routes/reading';const kv=new Map();const TRIALS={get:async(k)=>kv.get(k)??null,put:async(k,v)=>{kv.set(k,v)}};export default{async fetch(r){const env=r.url.includes('browser=1')?{BROWSER:{},TRIALS}:undefined;const q=new URL(r.url).searchParams;try{return Response.json(q.get('op')==='find'?await findInPage(undefined,q.get('url'),q.get('query'),3):await crawl(env,q.get('url'),Number(q.get('maxPages')??5),4000,q.get('include')??undefined))}catch(e){return Response.json({error:e.message,code:e.code},{status:e.status||500})}}}`, resolveDir: process.cwd(), sourcefile: 'reading-worker.ts' }, bundle: true, write: false, format: 'esm', platform: 'browser', external: ['cloudflare:*', 'node:*'], plugins: [{ name: 'no-browser', setup(x) { x.onResolve({ filter: /^@cloudflare\/puppeteer$/ }, () => ({ path: 'puppeteer', namespace: 'stub' })); x.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: BROWSER })); } }] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'], outboundService: async (r) => {
    const u = new URL(r.url);
    fetched.push(u.host + u.pathname);
    if (u.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /docs/secret\n', { headers: { 'content-type': 'text/plain' } });
    if (u.pathname === '/walled') return new Response('no', { status: 403 });
    return site[u.pathname] ? new Response(site[u.pathname], { headers: { 'content-type': 'text/html' } }) : new Response('missing', { status: 404 });
  } }));
});
after(async () => { await mf?.dispose(); });
const call = async (params) => { const r = await mf.dispatchFetch('https://worker.test/?' + new URLSearchParams(params)); return { status: r.status, body: await r.json() }; };

test('find returns the matching section first, with its heading, and far less than the page', async () => {
  const { status, body } = await call({ op: 'find', url: 'https://public.example/manual', query: 'when are refunds paid' });
  assert.equal(status, 200);
  assert.match(body.passages[0].heading, /Manual > Refunds/);
  assert.match(body.passages[0].text, /fourteen days/);
  assert.ok(body.returnedChars < body.pageChars);
});

test('find with no match is refused uncharged', async () => {
  const { status, body } = await call({ op: 'find', url: 'https://public.example/manual', query: 'zeppelin mooring' });
  assert.equal(status, 422);
  assert.equal(body.code, 'NO_MATCH');
});

test('crawl follows same-site links breadth first, honours robots and include, and lists failures', async () => {
  fetched.length = 0;
  const { status, body } = await call({ url: 'https://public.example/docs/', maxPages: '10', include: '/docs/' });
  assert.equal(status, 200);
  assert.deepEqual(body.pages.map((p) => new URL(p.url).pathname).sort(), ['/docs/', '/docs/a', '/docs/b', '/docs/c']);
  assert.equal(body.pages[0].depth, 0);
  assert.equal(body.skippedByRobots, 1);
  assert.deepEqual(body.failed.map((f) => new URL(f.url).pathname), ['/docs/gone']);
  assert.equal(body.stopped, 'no_more_links');
  assert.ok(!fetched.some((f) => /secret|blog|logo|elsewhere/.test(f)), fetched.join());
});

test('crawl stops at the page limit and refuses a start page that cannot be read', async () => {
  const two = await call({ url: 'https://public.example/docs/', maxPages: '2' });
  assert.equal(two.body.pagesRead, 2);
  assert.equal(two.body.stopped, 'page_limit');
  const gone = await call({ url: 'https://public.example/nothing' });
  assert.equal(gone.status, 422);
  assert.match(gone.body.error, /not found/);
});

test('a walled start page is read in the browser and its links are followed', async () => {
  const refused = await call({ url: 'https://public.example/walled' });
  assert.notEqual(refused.status, 200);
  const { status, body } = await call({ url: 'https://public.example/walled', browser: '1' });
  assert.equal(status, 200);
  assert.deepEqual(body.pages.map((p) => new URL(p.url).pathname).sort(), ['/docs/', '/docs/a', '/docs/b', '/docs/c', '/walled']);
});

test('a match at the end of a very long table is returned, in pieces of passage size', async () => {
  site['/table'] = page('Fees', '<table><tr><th>Name</th><th>Fee</th></tr>' + Array.from({ length: 300 }, (_, i) => `<tr><td>Row number ${i}</td><td>ordinary</td></tr>`).join('') + '<tr><td>Zeppelin</td><td>mooring</td></tr></table>');
  const { status, body } = await call({ op: 'find', url: 'https://public.example/table', query: 'zeppelin mooring' });
  assert.equal(status, 200);
  assert.match(body.passages[0].text, /Zeppelin/);
  assert.ok(body.passages[0].text.length <= 3000);
});
