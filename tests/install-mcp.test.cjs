// The public MCP install document (29 Nov 2026, GET /llms-install.md). The repository's own llms-install.md is
// private, so the marketplace submission and every agent were pointed at a 404 for the install steps and at a
// stale npm package for the local option; this route serves the install steps from the service itself.
const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const PAY_TO = '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5';
const O = 'https://api.test';
let mf;

before(async () => {
  const b = await build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers', 'node:*'], plugins: [{ name: 'fixture-facilitator', setup(b) {
    b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true }));
    b.onResolve({ filter: /^\.\/facilitator$/ }, () => ({ path: 'fixture', namespace: 'fixture' }));
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ loader: 'js', contents: `export function buildFacilitator(){return {getSupported:async()=>({kinds:[],extensions:[]}),verify:async()=>({isValid:false,invalidReason:'fixture'}),settle:async()=>({success:false,errorReason:'fixture'})}}` }));
  } }] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO, NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'on', MPP_EVM: 'off', PUBLIC_BRAND: 'Glyphcall', STRIPE_READ_KEY: 'rk_test_fixture', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid' },
    outboundService: async () => new Response('not used', { status: 500 }) }));
});
after(async () => { await mf?.dispose(); });

const get = (path) => mf.dispatchFetch(O + path, { headers: { accept: 'text/plain, */*', 'user-agent': 'node' } });

test('/llms-install.md serves the hosted MCP entry and the checks a reviewer runs', async () => {
  const res = await get('/llms-install.md');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/plain/);
  const md = await res.text();
  // The entry a reviewer copies into a client.
  assert.match(md, /"type": "streamableHttp"/);
  assert.match(md, new RegExp(`${O}/mcp/compact`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  // The three tools that cover the catalogue, and the verification calls.
  for (const t of ['find_tool', 'tool_details', 'call_tool']) assert.ok(md.includes(t), `${t} is named`);
  assert.match(md, /"name":"time"/);
  // The free calls and the payment doors, derived from the constants.
  assert.match(md, /free successful calls/);
  assert.match(md, /trial=1/);
  assert.match(md, new RegExp(`${O}/credits`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(md, /PAYMENT-REQUIRED/);
});

test('it names no npm package to install and no private-repository link', async () => {
  const md = await (await get('/llms-install.md')).text();
  // The old copy named `npx -y agent-data-tools mcp`; that package predates the hosted server and the current
  // reader client, so an agent following it got something else. The supported ways are the hosted server and
  // the capped local adapter downloaded from this service.
  assert.doesNotMatch(md, /npx\s+-y\s+agent-data-tools/, 'no stale npm package');
  assert.doesNotMatch(md, /raw\.githubusercontent\.com/, 'no private-repository raw link');
  assert.doesNotMatch(md, /github\.com\/Nutshell2000\/agent-data-tools\/blob\//, 'no private blob link');
  // The local option still exists, pointing at this service's own reader client and its checksum.
  assert.match(md, /clients\/reader\/[\d.]+\/reader-mcp\.mjs/);
  assert.match(md, /reader-mcp\.mjs\.sha256/);
});

test('the short llms.txt and the root card both lead a reader to it', async () => {
  const md = await (await get('/llms.txt')).text();
  assert.match(md, new RegExp(`/llms-install\\.md`), 'the brief names the install document');
  const card = await (await get('/')).json();
  assert.match(String(card.links.llmsInstall), /\/llms-install\.md$/, 'the root card links it');
  const serviceCard = await (await get('/service-card.json')).json();
  assert.match(String(serviceCard.docs.llmsInstall), /\/llms-install\.md$/, 'the service card links it');
  const agentCard = await (await get('/.well-known/agent.json')).json();
  assert.match(String(agentCard.interfaces.llmsInstall), /\/llms-install\.md$/, 'the A2A card lists it');
});