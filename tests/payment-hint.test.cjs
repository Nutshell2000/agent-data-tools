// src/lib/smart-wallet-hint.ts: every refusal we can teach a client to avoid (23 Nov 2026).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

async function load() {
  const b = await build({ entryPoints: ['src/lib/smart-wallet-hint.ts'], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}
const O = 'https://x.test';

test('smart-wallet refusals keep the ERC-6492 and alternate-rail advice', async () => {
  const { paymentHintFor, smartWalletHint } = await load();
  const reason = 'invalid_exact_evm_payload_signature: failed to unpack result: abi: attempting to unmarshal an empty';
  const hint = paymentHintFor(reason, O);
  assert.ok(hint.includes('ERC-6492') && hint.includes(`${O}/credits`) && hint.includes('Tempo'));
  assert.equal(smartWalletHint(reason, O), hint, 'the old export is unchanged');
});

test('an undecodable header gets a precise hint instead of an ordinary quote', async () => {
  const { paymentHintFor } = await load();
  const bare = paymentHintFor('Payment required', O);
  assert.ok(bare.includes('PAYMENT-SIGNATURE') && bare.includes('X-PAYMENT') && bare.includes('base64'));
  const bad = paymentHintFor('X-PAYMENT is not valid base64 JSON', O);
  assert.ok(bad.includes('base64-encoded JSON') && bad.includes('header length') && bad.includes(`${O}/credits`));
  assert.equal(paymentHintFor('No matching payment requirements', O), undefined, 'form-only refusals use the align retry, not a hint');
  assert.equal(paymentHintFor(null, O), undefined);
});
