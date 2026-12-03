// The USDC-only packs (lib/credits.ts USDC_ONLY_PACKS): $3 and $7 paid once from a wallet. They give exactly what the
// price covers and are never offered by card (not a card pack, not a web pack, no payment link).
const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const esbuild = require('esbuild');
async function load(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const m = new Module(entry, module); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}
let credits, checkout;
before(async () => {
  credits = await load(require.resolve('../src/lib/credits.ts'));
  checkout = await load(require.resolve('../src/lib/usdc-checkout.ts'));
});

test('USDC packs are $1, $3, $5, $7 and $20, never more credits than the price covers except the card packs', () => {
  assert.deepEqual(credits.USDC_PACKS.map((p) => p.usdCents), [100, 300, 500, 700, 2000]);
  for (const p of credits.USDC_ONLY_PACKS) assert.ok(p.credits <= p.usdCents * 10, `${p.usdCents} gives ${p.credits}`);
  assert.equal(credits.usdcPackPath(credits.USDC_ONLY_PACKS[0]), '/credits/usdc/3');
});

test('USDC-only packs are never sold by card', () => {
  for (const p of credits.USDC_ONLY_PACKS) {
    assert.ok(!credits.CREDIT_PACKS.some((c) => c.usdCents === p.usdCents), `card pack at ${p.usdCents}`);
    assert.ok(!credits.WEB_PACKS.some((c) => c.usdCents === p.usdCents), `web pack at ${p.usdCents}`);
  }
});

test('the checkout page offers every USDC pack and states the consent line', () => {
  const html = checkout.usdcCheckoutPage('https://example.test');
  for (const p of credits.USDC_PACKS) assert.match(html, new RegExp(`data-path="/credits/usdc/${p.usdCents / 100}"`));
  assert.match(html, /give up the 14-day right of withdrawal/);
  assert.match(html, /eth_signTypedData_v4/);
});

test('after a USDC payment the key opens Studio as a Pro code, and the page no longer points at retired pages', () => {
  const html = checkout.usdcCheckoutPage('https://example.test');
  assert.match(html, /id="studio"[^>]*hidden>Open Studio with this key</);
  assert.match(html, /"https:\/\/voice\.glyphcall\.com\/studio#k=" \+ encodeURIComponent\(body\.apiKey\)/);
  assert.doesNotMatch(html, /Glyphcall Voice Transcribe/);
  // The inline script still parses after the edit.
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  assert.doesNotThrow(() => new Function(script));
});
