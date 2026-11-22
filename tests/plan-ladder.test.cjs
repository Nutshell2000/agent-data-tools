// The plan ladder (lib/credits.ts PLAN_LADDER, 21 Nov 2026): Starter $3, Creator $9, Pro $39, Scale $129, one shared
// monthly balance. A checkout of each new tier must verify and grant exactly its credits; every tier must cover its
// worst case (all credits spent on studio speech at $0.030 per 1,000 characters) after a 2.9% + $0.30 card fee; and the
// welcome page must name the tier that was bought.
const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const esbuild = require('esbuild');
async function load(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const m = new Module(entry, module); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}
let credits, voicePro;
before(async () => {
  credits = await load(require.resolve('../src/lib/credits.ts'));
  voicePro = await load(require.resolve('../src/lib/voice-pro.ts'));
});
const sessionFetch = (session) => async (url) => {
  if (/\/v1\/checkout\/sessions\//.test(url)) return new Response(JSON.stringify(session));
  if (/\/v1\/subscriptions\//.test(url)) return new Response(JSON.stringify({ id: 'sub_1QabcDEFghiJKL', current_period_end: 1797000000 }));
  return new Response(JSON.stringify({ id: 'in_1QfirstINVOICE01', status: 'paid', subscription: 'sub_1QabcDEFghiJKL' }));
};

test('the ladder is Starter, Creator, Pro, Scale, cheapest first, each on a real payment link', () => {
  assert.deepEqual(credits.PLAN_LADDER.map((p) => [p.id, p.usdCents, p.credits]), [['starter', 300, 3000], ['creator', 900, 4000], ['pro', 3900, 20000], ['scale', 12900, 80000]]);
  for (const p of credits.PLAN_LADDER) assert.match(p.url, /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/, p.id);
  assert.equal(credits.PLAN_LADDER[0].url, credits.VOICE_PRO_URL, 'Starter is the Transcribe Pro link');
});

test('every tier covers its worst case after card fees, and no tier grants more credits than its price', () => {
  for (const p of credits.PLAN_LADDER) {
    const worst = credits.speechCharacters(p.credits) / 1000 * 0.03;
    const net = p.usdCents / 100 * (1 - 0.029) - 0.30;
    assert.ok(net > worst, `${p.id}: net ${net.toFixed(2)} vs worst ${worst.toFixed(2)}`);
    assert.ok(p.credits <= p.usdCents * 10, `${p.id}: credits within the price`);
  }
});

test('a checkout of Creator, Pro or Scale verifies and grants exactly its credits; a mismatched pair is refused', async () => {
  for (const p of credits.PLAN_LADDER.slice(1)) {
    const s = { mode: 'subscription', status: 'complete', payment_status: 'paid', currency: 'usd', amount_total: p.usdCents, metadata: { adt_credits: String(p.credits) }, subscription: 'sub_1QabcDEFghiJKL', invoice: 'in_1QfirstINVOICE01' };
    const got = await credits.verifyCheckout('rk_test_key', 'cs_live_a1B2c3D4e5F6g7', sessionFetch(s));
    assert.equal(got.credits, p.credits, p.id); assert.equal(got.usdCents, p.usdCents, p.id); assert.ok(got.plan, `${p.id} is a plan`);
    await assert.rejects(credits.verifyCheckout('rk_test_key', 'cs_live_a1B2c3D4e5F6g7', sessionFetch({ ...s, metadata: { adt_credits: String(p.credits * 2) } })), (e) => e.status === 400, `${p.id}: doubled credits refused`);
  }
});

test('the welcome names the tier bought and treats it as one balance for voices and transcription', () => {
  assert.equal(voicePro.voicePlanName(900), 'Creator');
  assert.equal(voicePro.voicePlanName(3900), 'Pro');
  assert.equal(voicePro.voicePlanName(12900), 'Scale');
  assert.equal(voicePro.voicePlanName(300), 'Transcribe Pro');
  assert.equal(voicePro.welcomePlan(900, 4000, true, true), 'creator');
  assert.equal(voicePro.welcomePlan(12900, 80000, true, true), 'scale');
  assert.equal(voicePro.welcomePlan(900, 15000, true, true), 'transcribe', 'the retired $9 pair is not Creator');
});
