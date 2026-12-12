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
  // A form-only refusal the align retry can rebuild stays silent: the retry is the answer, a hint would be noise.
  assert.equal(paymentHintFor('No matching payment requirements', O), undefined, 'form-only refusals use the align retry, not a hint');
  assert.equal(paymentHintFor(null, O), undefined);
});

// 11 Dec 2026, measured on the public /status paymentRefusals over seven days: 19 unverifiable signatures,
// 9 "accepted missing", 4 already-settled, 3 expired windows, 2 value mismatches, 2 insufficient funds.
test('the refusal classes that actually occur each say what to change', async () => {
  const { paymentHintFor } = await load();

  const sig = paymentHintFor('402 invalid_exact_evm_payload_signature: invalid signature s', O);
  assert.ok(sig.includes('TransferWithAuthorization') && sig.includes('do not alter the payload'), 'an unverifiable signature');
  assert.ok(!/ERC-6492/.test(sig), 'the smart-wallet hint stays its own case');
  assert.ok(sig.includes(`${O}/credits`));

  // The one the align retry cannot rebuild: the same price on four chains, no accepted terms.
  const missing = paymentHintFor('402 No matching payment requirements (differs: accepted missing)', O);
  assert.ok(missing.includes('four') && missing.includes('verbatim') && missing.includes(`${O}/credits`));

  const expired = paymentHintFor('402 invalid_exact_evm_payload_authorization_valid_before: valid before expired: 123', O);
  assert.ok(expired.includes('maxTimeoutSeconds') && expired.includes(`${O}/credits`));

  const value = paymentHintFor('402 invalid_exact_evm_payload_authorization_value: authorization value mismatch: 20000 != 2000', O);
  assert.ok(value.includes('smallest unit') && value.includes(`${O}/credits`));

  const funds = paymentHintFor('402 insufficient_funds: contract call failed: unable to call contract: execution reverted', O);
  assert.ok(funds.includes('Fund the wallet') && funds.includes(`${O}/credits/buy/1`));

  // The payer has already paid: the hint must say so, or they pay a second time.
  const settled = paymentHintFor('402 this payment is already in use or was already settled; sign a new payment', O);
  assert.ok(/nothing was charged a second time/i.test(settled) && settled.includes(`${O}/credits`));
});

test('every new hint names another way to pay and never suggests a double charge', async () => {
  const { paymentHintFor } = await load();
  const reasons = [
    '402 invalid_exact_evm_payload_signature: invalid signature s',
    '402 No matching payment requirements (differs: accepted missing)',
    '402 invalid_exact_evm_payload_authorization_valid_before: valid before expired: 1',
    '402 invalid_exact_evm_payload_authorization_value: authorization value mismatch: 1 != 2',
    '402 insufficient_funds: contract call failed: unable to call contract: execution reverted',
    '402 this payment is already in use or was already settled',
  ];
  for (const reason of reasons) {
    const hint = paymentHintFor(reason, O);
    assert.ok(hint && hint.length > 60, `a hint for ${reason}`);
    assert.ok(hint.includes(`${O}/credits`), `another way to pay for ${reason}`);
    assert.ok(!/pay again|pay a second time|retry the same payment/i.test(hint), `never a double charge for ${reason}`);
  }
});
