// Smart-contract wallet refusals (21 Nov 2026): a payment refused because an undeployed smart wallet signed without its
// ERC-6492 deployment data gets the exact fix and the ways to pay that need no wallet change; other refusals are untouched.
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

const O = 'https://agent-data-tools.test';
const PAY_TO = '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5';
let mf, H, refusal = 'smart';
const REASONS = {
  // As seen on /status in production: the facilitator's reason carries the Go error after the code.
  smart: { isValid: false, invalidReason: 'invalid_exact_evm_payload_signature: failed to unpack result: abi: attempting to unmarshal an empty string while arguments are expected', payer: '0x1111111111111111111111111111111111111111' },
  funds: { isValid: false, invalidReason: 'insufficient_funds', invalidMessage: 'contract call failed', payer: '0x1111111111111111111111111111111111111111' },
  // A refusal we have no advice for yet: the hint stays off rather than guessing.
  opaque: { isValid: false, invalidReason: 'settlement failed on the facilitator', payer: '0x1111111111111111111111111111111111111111' },
  // The money HAS moved here, so any hint claiming "nothing was charged" would be false.
  settledBad: { isValid: false, invalidReason: 'settlement failed: USDC: transfer amount exceeds balance: execution reverted', payer: '0x1111111111111111111111111111111111111111' },
};

before(async () => {
  const url = { name: 'url', setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true })); } };
  const worker = await build({ bundle: true, format: 'esm', platform: 'browser', write: false, logLevel: 'silent', external: ['cloudflare:workers', 'node:*'], plugins: [url],
    stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `import app, { Metrics } from './src/index.ts'; export { Metrics }; export default app;` } });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: worker.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } }, kvNamespaces: ['TRIALS'],
    bindings: { PAY_TO, NETWORK: 'eip155:8453', PAYWALL: 'on', QUOTE_CACHE: 'off', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://fixture.invalid', PUBLIC_SITE_ORIGIN: O },
    outboundService: async (r) => {
      const u = new URL(r.url);
      if (u.hostname !== 'fixture.invalid') return new Response('offline', { status: 503 });
      if (u.pathname.endsWith('/verify')) return Response.json(REASONS[refusal]);
      if (u.pathname.endsWith('/settle')) return Response.json({ success: false, errorReason: 'not expected' });
      return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2' } }], extensions: [], signers: {} });
    } }));
  H = await (async () => {
    const b = await build({ entryPoints: [require.resolve('@x402/core/http')], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
    const m = { exports: {} }; new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require); return m.exports;
  })();
});
after(async () => { await mf?.dispose(); });

const pay = async (path) => {
  const quote = await mf.dispatchFetch(`${O}${path}`, { headers: { accept: 'application/json', 'user-agent': 'node' } });
  await quote.text();
  const required = H.decodePaymentRequiredHeader(quote.headers.get('payment-required'));
  const accepted = required.accepts.find((a) => a.network === 'eip155:8453');
  const now = Math.floor(Date.now() / 1000);
  const payload = { x402Version: 2, resource: required.resource, accepted, payload: {
    signature: '0x' + 'ab'.repeat(65),
    authorization: { from: '0x1111111111111111111111111111111111111111', to: accepted.payTo, value: accepted.amount, validAfter: String(now - 60), validBefore: String(now + 300), nonce: '0x' + '22'.repeat(32) } } };
  return mf.dispatchFetch(`${O}${path}`, { headers: { accept: 'application/json', 'user-agent': 'node', 'payment-signature': H.encodePaymentSignatureHeader(payload) } });
};

test('a smart-wallet signature refusal names the fix and the ways to pay without a wallet change; nothing is charged', async () => {
  refusal = 'smart';
  const res = await pay('/weather');
  const text = await res.text();
  assert.equal(res.status, 402);
  const hint = res.headers.get('x-payment-hint');
  assert.ok(hint, 'X-Payment-Hint is set');
  for (const words of ['ERC-6492', 'deploy the wallet first', 'MPP on Tempo', `${O}/credits`, 'Nothing was charged']) assert.ok(hint.includes(words), words);
  assert.ok(Buffer.byteLength(hint) < 1024, 'the hint stays small');
  if ((res.headers.get('content-type') ?? '').includes('json')) { const b = JSON.parse(text); assert.equal(b.paymentHint, hint, 'and in the JSON body'); assert.ok(b.hint && b.hint !== hint, 'the general hint is kept'); }
  assert.match(H.decodePaymentRequiredHeader(res.headers.get('payment-required')).error ?? '', /unmarshal an empty/, 'the facilitator reason still reaches the buyer');
});

// 11 Dec 2026: the classes the seven days to 11 Dec actually produced, measured on the public /status
// paymentRefusals. Each one drove a payment through the real paywalled Worker and read the answer the payer gets.
const MEASURED = {
  'an unverifiable signature': { reason: 'invalid_exact_evm_payload_signature: invalid signature s', want: ['TransferWithAuthorization', 'do not alter the payload', `${O}/credits`] },
  'an accepted the retry cannot rebuild': { reason: 'No matching payment requirements (differs: accepted missing)', want: ['four', 'verbatim', `${O}/credits`] },
  'an expired validity window': { reason: 'invalid_exact_evm_payload_authorization_valid_before: valid before expired: 1', want: ['maxTimeoutSeconds', `${O}/credits`] },
  'a signed value that is not the quote': { reason: 'invalid_exact_evm_payload_authorization_value: authorization value mismatch: 20000 != 2000', want: ['smallest unit', `${O}/credits`] },
  'a wallet that cannot cover the call': { reason: 'insufficient_funds: contract call failed: unable to call contract: execution reverted', want: ['Fund the wallet', `${O}/credits/buy/1`] },
  'a payment that already settled': { reason: 'this payment is already in use or was already settled; sign a new payment', want: ['nothing was charged', `${O}/credits`] },
};

for (const [name, spec] of Object.entries(MEASURED)) {
  test(`a measured refusal reaches the payer with what to change: ${name}`, async () => {
    refusal = 'opaque';
    // The fixture answers this reason for /verify, exactly as the facilitator does in production.
    REASONS.opaque = { isValid: false, invalidReason: spec.reason, payer: '0x1111111111111111111111111111111111111111' };
    const res = await pay('/weather');
    const text = await res.text();
    assert.equal(res.status, 402);
    const hint = res.headers.get('x-payment-hint');
    assert.ok(hint, 'X-Payment-Hint is set');
    for (const words of spec.want) assert.ok(hint.includes(words), words);
    assert.ok(!/pay again|pay a second time|retry the same payment/i.test(hint), 'never a double charge');
    assert.ok(Buffer.byteLength(hint) < 1024, 'the hint stays small');
    if ((res.headers.get('content-type') ?? '').includes('json')) {
      const b = JSON.parse(text);
      assert.equal(b.paymentHint, hint, 'and in the JSON body');
      assert.ok(b.hint && b.hint !== hint, 'the general hint is kept');
    }
  });
}

test('other refusals and plain quotes get no hint', async () => {
  // The loop above rewrites the shared fixture; put back a reason we have no advice for.
  REASONS.opaque = { isValid: false, invalidReason: 'settlement failed on the facilitator', payer: '0x1111111111111111111111111111111111111111' };
  refusal = 'funds';
  const res = await pay('/weather');
  await res.text();
  assert.equal(res.status, 402);
  // 11 Dec 2026: this assertion was inverted. It was written on 21 Nov with no refusal data behind it, and the
  // seven days to 11 Dec show two insufficient_funds refusals whose payer gets raw facilitator text and no way
  // out. A hint now names the fix, so the hint is asserted instead of its absence.
  const hint = res.headers.get('x-payment-hint');
  assert.ok(hint && hint.includes('Fund the wallet') && hint.includes(`${O}/credits/buy/1`), 'insufficient funds says what to change');
  // A refusal we still cannot teach a client to avoid, and a plain quote, stay silent.
  refusal = 'opaque';
  const other = await pay('/weather');
  await other.text();
  assert.equal(res.status, 402);
  assert.equal(other.headers.get('x-payment-hint'), null);
  const quote = await mf.dispatchFetch(`${O}/weather`, { headers: { accept: 'application/json', 'user-agent': 'node' } });
  await quote.text();
  assert.equal(quote.headers.get('x-payment-hint'), null);
});

// 11 Dec 2026: "execution reverted" names a SETTLEMENT failure too, where the money has already moved. The
// insufficient-funds hint must not reach it, because it would tell the payer nothing was charged.
test('a settlement failure gets no hint, because its money already moved', async () => {
  refusal = 'settledBad';
  const res = await pay('/weather');
  const text = await res.text();
  assert.equal(res.status, 402);
  assert.equal(res.headers.get('x-payment-hint'), null, 'no "nothing was charged" hint where money moved');
  assert.ok(/execution reverted/.test(text), 'the facilitator reason still reaches the buyer');
});
