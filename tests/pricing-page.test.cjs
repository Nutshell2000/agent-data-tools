// The /pricing page's own invariants (29 Nov 2026): the unit rate card, the calculator's data, and the dated
// competitor comparison — a dated claim about a rival must be re-read, not left to rot, so the date is gated.
const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const esbuild = require('esbuild');
async function load(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const m = new (require('node:module'))(entry, module);
  m.filename = entry; m.paths = require('node:module')._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}
let credits, pricing;
before(async () => {
  credits = await load(require.resolve('../src/lib/credits.ts'));
  pricing = await load(require.resolve('../src/lib/pricing-page.ts'));
});

test('every figure on /pricing is computed: the ladder, the rate card, the calculator data and the offers', () => {
  const html = pricing.pricingPage('https://glyphcall.com', { long: '$0.05', short: '$0.01', summary: '$0.05' }, 'Glyphcall');
  for (const p of credits.PLAN_LADDER) {
    assert.ok(html.includes(`>${p.name}<`), `${p.name} is on the page`);
    assert.ok(html.includes(`$${p.usdCents / 100}<small> / month</small>`), `${p.name} price is the constant`);
    assert.ok(html.includes(credits.speechCharacters(p.credits).toLocaleString('en-US')), `${p.name} allowance is computed`);
  }
  // The unit rate card: the credit price and the pack rates, all derived.
  assert.match(html, /1 credit = \$0\.001/);
  assert.match(html, /\$0\.032 to \$0\.040 per 1,000 characters/, 'the cheapest-to-dearest pack rate');
  // The calculator's plan data is the ladder itself.
  const data = JSON.parse(/<script id="plans" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(data.length, credits.PLAN_LADDER.length, 'the calculator offers every rung');
  assert.deepEqual(data.map((d) => d.name), credits.PLAN_LADDER.map((p) => p.name));
  // Both offer sets in the JSON-LD.
  const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1];
  assert.equal((ld.match(/"@type":"Offer"/g) || []).length, credits.PLAN_LADDER.length + 2, 'free, the pack, and every rung');
});

test('the dated competitor comparison is fresh: a rival price claim is re-read, not left to rot', () => {
  const read = Date.parse(pricing.RIVAL_READ.replace(/(\d+) November (\d+)/, "$2 $1")) || Date.parse(pricing.RIVAL_READ.replace(/(\d+) (\w+) (\d+)/, "$2 $1, $3"));
  assert.ok(!Number.isNaN(read), `the read date parses: ${pricing.RIVAL_READ}`);
  const days = (Date.now() - read) / 86_400_000;
  assert.ok(days <= 60, `the ElevenLabs figures were read ${Math.round(days)} days ago; re-read their pricing page and update RIVAL_READ (60-day limit)`);
  // The page says the date it was read, in words, so a buyer can check it.
  const html = pricing.pricingPage('https://glyphcall.com', { long: '$0.05', short: '$0.01', summary: '$0.05' }, 'Glyphcall');
  assert.ok(html.includes(`we read them on ${pricing.RIVAL_READ}`), 'the page names its own read date');
  assert.match(html, /Check their pricing page for the current figures/, 'the page sends the buyer to check');
});

test('the calculator accounts for voice and transcription spending the same balance', () => {
  const html = pricing.pricingPage('https://glyphcall.com', { long: '$0.05', short: '$0.01', summary: '$0.05' }, 'Glyphcall');
  const data = /<script id="plans" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1];
  const script = /<script>\s*(\(function\(\)\{var P=JSON\.parse[\s\S]*?)<\/script>/.exec(html)[1];
  const elements = { plans: { textContent: data }, 'c-h': { value: '60', addEventListener(_event, fn) { this.update = fn; } }, 'c-c': { value: '75000', addEventListener(_event, fn) { this.update = fn; } }, 'c-out': { textContent: '' } };
  require('node:vm').runInNewContext(script, { document: { getElementById: (id) => elements[id] } });
  elements['c-h'].update();
  assert.match(elements['c-out'].textContent, /^Creator may cover/);
  elements['c-c'].value = '0';
  elements['c-h'].update();
  assert.match(elements['c-out'].textContent, /^Starter may cover/);
});
