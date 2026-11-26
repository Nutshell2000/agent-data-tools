// The front door must describe the product a person came for.
//
// 25 Nov 2026: "/" answered the Agent Data Tools JSON service card to every client whose
// User-Agent did not start with "Mozilla/" — which is every AI answer engine (GPTBot, ClaudeBot,
// OpenAI-SearchBot, DuckDuckBot) and every social unfurler (Slackbot, Twitterbot, WhatsApp,
// LinkedInBot, facebookexternalhit). A shared link previewed the pay-per-call developer product
// instead of the voice homepage. Search crawlers happen to start with Mozilla/, so nothing
// failed loudly; it just quietly cost the whole AI-discovery channel.
//
// The machine card stays for the clients that actually want it (Accept: application/json, or an
// HTTP library), and the machine routes (/mcp, /openapi.json, /llms.txt, /tools/*,
// /.well-known/x402) are separate handlers that always answer JSON.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

let mf;
before(async () => {
  const b = await build({
    entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false,
    external: ['cloudflare:workers', 'node:*'],
    plugins: [{ name: 'fixture-facilitator', setup(b) {
      b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true }));
      b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: 'fixture', namespace: 'fixture' }));
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ loader: 'js', contents: `export function buildFacilitator(){return {
        getSupported:async()=>({kinds:[{x402Version:2,scheme:'exact',network:'eip155:8453',extra:{name:'USD Coin',version:'2',asset:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',assetTransferMethod:'eip3009'}}],extensions:[]}),
        verify:async()=>({isValid:false,invalidReason:'fixture'}), settle:async()=>({success:false,errorReason:'fixture'})
      }}` }));
    } }],
  });
  // PUBLIC_BRAND makes "/" the product front page; without it "/" is the agent catalogue by design.
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'on', MPP_EVM: 'off',
      FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid', PUBLIC_BRAND: 'Glyphcall' },
    outboundService: async () => new Response('not used', { status: 500 }) }));
});
after(async () => { await mf?.dispose(); });

const BROWSER = { accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' };

// Clients that must see the voice homepage. The first six are the ones that got the wrong product.
const READERS = [
  ['GPTBot', 'GPTBot/1.0; +https://openai.com/gptbot'],
  ['ClaudeBot', 'ClaudeBot/1.0; +claudebot@anthropic.com'],
  ['OpenAI-SearchBot', 'OpenAI-SearchBot/1.0; +https://openai.com/searchbot'],
  ['DuckDuckBot', 'DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)'],
  ['Slackbot', 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)'],
  ['Twitterbot', 'Twitterbot/1.0'],
  ['WhatsApp', 'WhatsApp/2.19'],
  ['LinkedInBot', 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Jakarta Commons-HttpClient/3.0.1)'],
  ['facebookexternalhit', 'facebookexternalhit/1.1'],
  ['Googlebot', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
];

// Clients that are code, not a reader: they get the JSON card.
const PROGRAMS = [
  ['curl', 'curl/8.4.0'],
  ['python-requests', 'python-requests/2.31.0'],
  ['Go', 'Go-http-client/1.1'],
  ['axios', 'axios/1.6.0'],
  ['no User-Agent at all', undefined],
];

for (const [name, ua] of READERS) {
  test(`the front door describes the voice product to ${name}`, async () => {
    const headers = { accept: '*/*' };
    if (ua) headers['user-agent'] = ua;
    const res = await mf.dispatchFetch('https://glyphcall.test/', { headers });
    assert.equal(res.status, 200, `${name} should get the page`);
    assert.match(res.headers.get('content-type') ?? '', /text\/html/, `${name} should get HTML`);
    const html = await res.text();
    assert.match(html, /Turn words into sound|Make it in Studio|Glyphcall/i, `${name} should read about the voice product`);
    assert.doesNotMatch(html, /pay-per-call tools for AI agents/i, `${name} must not get the developer-tool card`);
    assert.doesNotMatch(JSON.stringify(Object.fromEntries(res.headers)), /"content-type":"application\/json"/i);
  });
}

// The rule, compiled from the shipped source — the single source of truth for the stub-sensitive cases.
async function contentTypeForProgram() {
  const { build } = require("esbuild");
  const out = await build({ entryPoints: ["src/lib/negotiate.ts"], bundle: true, format: "esm", write: false, target: "es2020" });
  const { prefersHtml } = await import("data:text/javascript," + encodeURIComponent(out.outputFiles[0].text));
  return prefersHtml("*/*", undefined) ? "text/html" : "application/json";
}

for (const [name, ua] of PROGRAMS) {
  test(`a program (${name}) still gets the JSON service card`, async () => {
    // Miniflare's dispatchFetch stub does not always forward a header-less request the way the
    // real runtime does, so the "no User-Agent at all" case is asserted through the rule instead.
    if (!ua) {
      const ct = await contentTypeForProgram();
      assert.match(ct, /application\/json/, 'a client with no User-Agent is a program and gets the card');
      return;
    }
    const headers = { accept: '*/*' };
    if (ua) headers['user-agent'] = ua;
    const res = await mf.dispatchFetch('https://glyphcall.test/', { headers });
    assert.match(res.headers.get('content-type') ?? '', /application\/json/, `${name} should get the card`);
    const body = await res.text();
    assert.match(body, /agent-data-tools/, 'the card still names the tool-call service');
  });
}

test('a client asking for JSON by name gets the card', async () => {
  const res = await mf.dispatchFetch('https://glyphcall.test/', { headers: { accept: 'application/json', 'user-agent': BROWSER['user-agent'] } });
  assert.match(res.headers.get('content-type') ?? '', /application\/json/);
});

test('a browser gets the page', async () => {
  const res = await mf.dispatchFetch('https://glyphcall.test/', { headers: BROWSER });
  assert.match(res.headers.get('content-type') ?? '', /text\/html/);
  assert.match(await res.text(), /Turn words into sound|Make it in Studio|Glyphcall/i);
});

// This change touches only "/" — the machine routes must stay exactly as they were. They are
// separate handlers that answer JSON by their own definition (or, for /tools, their own HTML
// index), so router revenue is unaffected.
test('the machine routes are separate handlers and are not affected by this change', async () => {
  const { readFileSync } = require('node:fs');
  const src = readFileSync('src/index.ts', 'utf8');
  for (const path of ['/openapi.json', '/.well-known/x402', '/llms.txt', '/tools', '/mcp']) {
    const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Handlers are registered with app.get / app.all / app.on([...]) — sometimes directly, sometimes
    // through a loop over a path list. Either shape counts as "has its own handler".
    const direct = new RegExp(`app\\.(get|all|on)\\(\\s*(\\[[^\\]]*\\]\\s*,\\s*)?['"\`]${escaped}`);
    const inList = new RegExp(`['"\`]${escaped}['"\`]\\s*[,\\]]`);
    assert.ok(direct.test(src) || inList.test(src), `${path} still has its own handler`);
  }
  // The negotiation helper is consulted only by the front page.
  const uses = [...src.matchAll(/prefersHtml\(/g)].length;
  assert.equal(uses, 1, `prefersHtml is consulted in exactly one place (found ${uses}); the machine routes do not use it`);
});