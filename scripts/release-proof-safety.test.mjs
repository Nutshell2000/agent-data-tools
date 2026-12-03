import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertMppTerms, assertReleaseTarget, assertReleaseTerms, guardedReleaseFetch, onePayment } from './release-proof-safety.mjs';
import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { registerExactEvmScheme } from '@x402/evm/exact/client';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const origin = 'https://agent-data-tools-staging.revmesh2074.workers.dev';
const terms = { scheme: 'exact', network: 'eip155:84532', amount: '2000', asset: '0x036cbd53842c5426634e7929541ec2318f3dcf7e', payTo: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5' };
const mpp = { method: 'evm', intent: 'charge', request: { amount: '2000', currency: terms.asset, recipient: terms.payTo, methodDetails: { chainId: 84532 } } };

test('release proof only accepts the fixed staging path and exact testnet payment', () => {
  assertReleaseTarget(`${origin}/btc-fees`);
  assertReleaseTarget(origin, true);
  for (const target of [`${origin}/btc-fees?other=1`, 'https://glyphcall.com/btc-fees', `${origin}/other`]) {
    assert.throws(() => assertReleaseTarget(target));
  }
  assertReleaseTerms(terms, 2);
  assertReleaseTerms({ ...terms, network: 'base-sepolia', maxAmountRequired: '2000' }, 1);
  for (const change of [{ network: 'eip155:8453' }, { amount: '2001' }, { asset: '0x0' }, { payTo: '0x0' }, { scheme: 'upto' }]) {
    assert.throws(() => assertReleaseTerms({ ...terms, ...change }, 2));
  }
  assertMppTerms(mpp);
  for (const change of [{ amount: '2001' }, { currency: '0x0' }, { recipient: '0x0' }, { methodDetails: { chainId: 8453 } }]) {
    assert.throws(() => assertMppTerms({ ...mpp, request: { ...mpp.request, ...change } }));
  }
});

test('HTTP and MCP transports refuse corrective paid retries before network submission', async () => {
  for (const path of ['/btc-fees', '/mcp']) {
    let submissions = 0;
    const fetch = guardedReleaseFetch(async request => { assert.equal(request.redirect, 'error'); submissions++; return new Response('ok'); }, onePayment(), path);
    const payload = { x402Version: 2, accepted: terms };
    const headers = path === '/mcp' ? { 'content-type': 'application/json' } : { 'payment-signature': Buffer.from(JSON.stringify(payload)).toString('base64') };
    const body = path === '/mcp' ? JSON.stringify({ method: 'tools/call', params: { _meta: { 'x402/payment': payload } } }) : undefined;
    const options = { method: 'POST', headers, body };
    await fetch(`${origin}${path}`, options);
    await assert.rejects(fetch(`${origin}${path}`, options), /already submitted/);
    assert.equal(submissions, 1);
  }
});

test('failed or ambiguous paid HTTP submission cannot be retried', async () => {
  let submissions = 0;
  const fetch = guardedReleaseFetch(async () => { submissions++; throw new Error('connection lost'); }, onePayment());
  const options = { headers: { authorization: 'Payment credential' } };
  await assert.rejects(fetch(`${origin}/btc-fees`, options), /connection lost/);
  await assert.rejects(fetch(`${origin}/btc-fees`, options), /already submitted/);
  assert.equal(submissions, 1);
  await assert.rejects(fetch('https://example.com/btc-fees'), /approved staging/);
});

test('real x402 fetch recovery cannot submit a second signed payment', async () => {
  const accepted = { ...terms, maxTimeoutSeconds: 60, extra: { name: 'USDC', version: '2' } };
  const challenge = { x402Version: 2, resource: { url: `${origin}/btc-fees`, description: 'test', mimeType: 'application/json' }, accepts: [accepted] };
  const encoded = Buffer.from(JSON.stringify(challenge)).toString('base64');
  let requests = 0;
  const transport = guardedReleaseFetch(async () => {
    requests++;
    return new Response('', { status: 402, headers: { 'payment-required': encoded } });
  }, onePayment());
  const client = new x402Client();
  registerExactEvmScheme(client, { signer: privateKeyToAccount(generatePrivateKey()) });
  client.onPaymentResponse(async () => ({ recovered: true }));
  await assert.rejects(wrapFetchWithPayment(transport, client)(`${origin}/btc-fees`), /already submitted/);
  assert.equal(requests, 2, 'one unpaid quote and one paid submission');
});
