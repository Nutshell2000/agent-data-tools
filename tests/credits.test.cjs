const assert = require('node:assert/strict');
const Module = require('node:module');
const { createHmac } = require('node:crypto');
const { before, test } = require('node:test');
const esbuild = require('esbuild');
async function load(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const m = new Module(entry, module); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}
let credits, routes, Hono;
before(async () => {
  credits = await load(require.resolve('../src/lib/credits.ts'));
  routes = await load(require.resolve('../src/lib/credit-routes.ts'));
  ({ Hono } = require('hono'));
});

function storage(records = new Map()) {
  let pending = Promise.resolve();
  return { records, transaction(callback) {
    const next = pending.then(async () => {
      const draft = new Map([...records].map(([k, v]) => [k, structuredClone(v)]));
      const result = await callback({ get: async (k) => structuredClone(draft.get(k)), put: async (k, v) => draft.set(k, structuredClone(v)), delete: async (k) => draft.delete(k) });
      records.clear(); for (const [k, v] of draft) records.set(k, v); return result;
    });
    pending = next.catch(() => {}); return next;
  }, async list({ prefix, startAfter, limit }) {
    return new Map([...records].filter(([key]) => key.startsWith(prefix) && (!startAfter || key > startAfter)).sort(([a], [b]) => a.localeCompare(b)).slice(0, limit));
  } };
}
/** A METRICS namespace whose "credits" instance runs the real ledger functions on in-memory storage. */
function metricsFor(store) {
  const stub = {
    issueCredits: (g) => credits.issueCredits(store, g),
    creditSession: (id) => credits.creditSession(store, id),
    reserveRecoveryEmail: (id, email) => credits.reserveRecoveryEmail(store, id, email),
    finishRecoveryEmail: (id, sent) => credits.finishRecoveryEmail(store, id, sent),
    grantSubscriptionInvoice: (subscriptionId, invoiceId) => credits.grantSubscriptionInvoice(store, subscriptionId, invoiceId),
    spendCredits: (h, m, f, id) => credits.spendCredits(store, h, m, f, id),
    refundCredits: (h, m) => credits.refundCredits(store, h, m),
    finishCreditCall: (id, outcome, source) => credits.finishCreditCall(store, id, outcome, source),
    creditCallStatus: (id) => credits.creditCallStatus(store, id),
    listPendingCreditCalls: (cursor) => credits.listPendingCreditCalls(store, cursor),
    creditBalance: (h) => credits.creditBalance(store, h),
    rotateKey: (o, k, n) => credits.rotateKey(store, o, k, n),
  };
  return { idFromName: (name) => { assert.equal(name, 'credits'); return name; }, get: () => stub };
}

test('prices convert to micros exactly', () => {
  assert.equal(credits.priceMicros('$0.001'), 1000);
  assert.equal(credits.priceMicros('$0.0002'), 200);
  assert.equal(credits.priceMicros('$0.25'), 250000);
  assert.equal(credits.priceMicros('$2'), 2000000);
  assert.throws(() => credits.priceMicros('0.001'));
  assert.equal(credits.creditsFromMicros(200), 0.2);
});

test('keys are read from Bearer or X-API-Key and must have our shape', () => {
  const key = credits.newCreditKey();
  assert.match(key, /^adt_[A-Za-z0-9_-]{43}$/);
  assert.equal(credits.apiKeyFrom((n) => ({ authorization: `Bearer ${key}` })[n]), key);
  assert.equal(credits.apiKeyFrom((n) => ({ 'x-api-key': key })[n]), key);
  assert.equal(credits.apiKeyFrom((n) => ({ authorization: key })[n]), key);
  assert.equal(credits.apiKeyFrom((n) => ({ authorization: 'Bearer sk_live_x' })[n]), undefined);
  assert.equal(credits.apiKeyFrom(() => undefined), undefined);
  // Fetch-only clients (31 Oct 2026): the key in the URL as api_key=, same shape rules; a header wins over the query.
  assert.equal(credits.apiKeyFrom(() => undefined, (n) => ({ api_key: key })[n]), key);
  assert.equal(credits.apiKeyFrom(() => undefined, (n) => ({ api_key: 'adt_short' })[n]), undefined);
  assert.equal(credits.apiKeyFrom(() => undefined, (n) => ({ key: key })[n]), undefined, 'only api_key, never the HMAC tool input key');
  assert.equal(credits.apiKeyFrom((n) => ({ authorization: `Bearer ${key}` })[n], () => 'adt_' + 'z'.repeat(43)), key);
});

test('a checkout session grants credits once; a repeat claim returns the same key', async () => {
  const s = storage();
  const first = await credits.issueCredits(s, { sessionId: 'cs_live_a', credits: 5000, key: 'adt_one', keyHash: 'h1' });
  const again = await credits.issueCredits(s, { sessionId: 'cs_live_a', credits: 5000, key: 'adt_two', keyHash: 'h2' });
  assert.equal(first.balanceMicros, 5_000_000);
  assert.equal(again.key, 'adt_one');
  assert.equal(again.repeated, true);
  assert.equal(again.balanceMicros, 5_000_000);
  assert.equal(await credits.creditBalance(s, 'h2'), null);
});

test('Stripe webhooks provision paid checkouts before redirects and retry idempotently', async () => {
  const s = storage(), emails = [];
  const secret = 'whsec_fixture';
  const a = new Hono();
  a.route('/', routes.credits);
  const env = {
    METRICS: metricsFor(s),
    STRIPE_WEBHOOK_SECRET: secret,
    EMAIL: { send: async (message) => { emails.push(message); return { messageId: String(emails.length) }; } },
    FREE_KEY_FROM: 'credits@example.test',
  };
  const send = async (type, object, id = `evt_${type.replaceAll('.', '_')}`) => {
    const body = JSON.stringify({ id, type, data: { object } });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
    return a.fetch(new Request('https://x.test/credits/webhook/stripe', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': `t=${timestamp},v1=${signature}` },
      body,
    }), env, { waitUntil() {} });
  };
  const session = {
    id: 'cs_test_webhookFulfill001',
    mode: 'payment', status: 'complete', payment_status: 'unpaid',
    currency: 'usd', amount_total: 100, metadata: { adt_credits: '1000' },
    client_reference_id: new URL(credits.paymentLinkForTool('https://checkout.test', '/weather?city=London')).searchParams.get('client_reference_id'),
    customer_details: { email: 'Buyer@Example.com' },
  };
  const pending = await send('checkout.session.completed', session);
  assert.equal(pending.status, 200);
  assert.equal((await pending.json()).ignored, 'payment pending');
  assert.equal((await send('checkout.session.async_payment_failed', session)).status, 200);
  assert.equal(s.records.size, 0, 'pending/declined async payment creates no entitlement');

  const paidSession = { ...session, payment_status: 'paid' };
  assert.equal((await send('checkout.session.async_payment_succeeded', paidSession)).status, 200);
  const duplicate = await send('checkout.session.async_payment_succeeded', paidSession);
  assert.equal((await duplicate.json()).repeated, true);
  assert.equal(emails.length, 1, 'duplicate webhook does not send a second recovery link');
  assert.equal((await credits.creditSession(s, session.id)).purchase.toolReference, '/weather?city=London');
  assert.match(emails[0].text, /session_id=cs_test_webhookFulfill001/);

  const claim = await a.fetch(new Request('https://x.test/credits/claim?session_id=cs_test_webhookFulfill001', { headers: { accept: 'application/json' } }), {
    ...env, STRIPE_READ_KEY: undefined,
  }, { waitUntil() {} });
  assert.equal(claim.status, 200, await claim.clone().text());
  const key = (await claim.json()).apiKey;
  assert.match(key, /^adt_/);
  assert.equal((await credits.creditBalance(s, await credits.hashCreditKey(key))).balanceMicros, 1_000_000);

  const invalid = await a.fetch(new Request('https://x.test/credits/claim?session_id=not-a-session'), {
    ...env, STRIPE_READ_KEY: undefined,
  }, { waitUntil() {} });
  assert.equal(invalid.status, 503, 'the Stripe-read outage remains visible for an unprovisioned invalid session');

  const planSession = {
    id: 'cs_test_planFulfill002',
    mode: 'subscription', status: 'complete', payment_status: 'paid',
    currency: 'usd', amount_total: 300, metadata: { adt_credits: '3000' },
    subscription: 'sub_testfulfill0001', invoice: 'in_testfirst0001',
    customer_details: { email: 'plan@example.com' },
  };
  assert.equal((await send('checkout.session.completed', planSession)).status, 200);
  const renewal = { id: 'in_testrenewal0001', subscription: planSession.subscription, status: 'paid', paid: true, amount_paid: 300 };
  const firstRenewal = await send('invoice.paid', renewal);
  assert.equal((await firstRenewal.json()).renewed, true);
  const repeatedRenewal = await send('invoice.paid', renewal, 'evt_duplicate_invoice');
  assert.equal((await repeatedRenewal.json()).renewed, false);
  const modernRenewal = { id: 'in_testmodern0001', parent: { type: 'subscription_details', subscription_details: { subscription: planSession.subscription } }, status: 'paid', paid: true, amount_paid: 300 };
  assert.equal((await (await send('invoice.paid', modernRenewal)).json()).renewed, true);
  assert.equal((await (await send('invoice.paid', modernRenewal, 'evt_modern_duplicate')).json()).renewed, false);
  const zeroRenewal = { ...modernRenewal, id: 'in_testzero0001', amount_paid: 0 };
  assert.equal((await (await send('invoice.paid', zeroRenewal)).json()).ignored, 'zero invoice');
  for (const invalid of [{ paid: false }, { status: 'open' }, { amount_paid: -1 }, { amount_paid: undefined }]) {
    assert.equal((await send('invoice.paid', { ...renewal, id: 'in_invalidpaid001', ...invalid })).status, 400);
  }
  assert.equal((await send('invoice.payment_failed', { ...renewal, status: 'open', paid: false })).status, 200);
  assert.equal((await send('customer.subscription.deleted', { id: planSession.subscription, status: 'canceled' })).status, 200);
  const prior = await credits.creditSession(s, planSession.id);
  const planBalance = await credits.creditBalance(s, prior.keyHash);
  assert.equal(planBalance.balanceMicros, 9_000_000, 'one initial invoice plus two paid renewals; duplicates, zero invoices and failure add nothing');
  assert.equal(emails.length, 2);

  const bad = await a.fetch(new Request('https://x.test/credits/webhook/stripe', {
    method: 'POST', headers: { 'stripe-signature': 't=1,v1=' + '0'.repeat(64) }, body: '{}',
  }), env, { waitUntil() {} });
  assert.equal(bad.status, 400);
});

test('spend refuses unknown keys and overdrafts; refund restores the balance', async () => {
  const s = storage();
  await credits.issueCredits(s, { sessionId: 'cs_live_b', credits: 2, key: 'adt_k', keyHash: 'h' });
  assert.deepEqual(await credits.spendCredits(s, 'nope', 1000), { ok: false, reason: 'unknown_key', balanceMicros: 0 });
  assert.deepEqual(await credits.spendCredits(s, 'h', 1500), { ok: true, balanceMicros: 500 });
  assert.deepEqual(await credits.spendCredits(s, 'h', 1000), { ok: false, reason: 'insufficient', balanceMicros: 500 });
  assert.equal(await credits.refundCredits(s, 'h', 1500), 2000);
  const bal = await credits.creditBalance(s, 'h');
  assert.equal(bal.calls, 0);
  assert.equal(bal.spentMicros, 0);
});

test('concurrent spends never overdraw', async () => {
  const s = storage();
  await credits.issueCredits(s, { sessionId: 'cs_live_c', credits: 5, key: 'adt_k', keyHash: 'h' });
  const results = await Promise.all(Array.from({ length: 20 }, () => credits.spendCredits(s, 'h', 1000)));
  assert.equal(results.filter((r) => r.ok).length, 5);
  assert.equal((await credits.creditBalance(s, 'h')).balanceMicros, 0);
});

test('credit operation refunds once and follows an account through many key rotations', async () => {
  const s = storage(), id = crypto.randomUUID();
  await credits.issueCredits(s, { sessionId: 'cs_op', credits: 5, key: 'key', keyHash: 'h0' });
  await credits.spendCredits(s, 'h0', 2000, undefined, id);
  await assert.rejects(credits.spendCredits(s, 'h0', 2000, undefined, id), /already exists/);
  for (let n = 0; n < 25; n++) await credits.rotateKey(s, `h${n}`, 'new', `h${n + 1}`);
  const results = await Promise.all([credits.finishCreditCall(s, id, 'failed'), credits.finishCreditCall(s, id, 'failed')]);
  assert.ok(results.every((r) => r.status === 'refunded'));
  assert.equal((await credits.creditBalance(s, 'h25')).balanceMicros, 5000);
  assert.equal((await credits.creditBalance(s, 'h25')).calls, 0);
  await assert.rejects(credits.finishCreditCall(s, id, 'succeeded'), /outcome conflict/);
});

test('operator reconciliation requires a separate secret and a confirmed outcome', async () => {
  const s = storage(), id = crypto.randomUUID(), token = 'r'.repeat(48);
  await credits.issueCredits(s, { sessionId: 'cs_reconcile', credits: 5, key: 'key', keyHash: 'secret-hash' });
  await credits.spendCredits(s, 'secret-hash', 2000, undefined, id);
  const a = new Hono(); a.route('/', routes.credits);
  const request = (method, authorization, body) => a.fetch(new Request(`https://x.test/credits/reconcile/${id}`, {
    method, headers: { ...(authorization ? { authorization } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }), { METRICS: metricsFor(s), CREDIT_RECONCILIATION_TOKEN: token, REVENUE_TOKEN: 'other' });
  assert.equal((await request('GET')).status, 401);
  assert.equal((await request('POST', 'Bearer other', { outcome: 'failed', confirmed: true })).status, 401);
  const list = await a.fetch(new Request('https://x.test/credits/reconcile', { headers: { authorization: `Bearer ${token}` } }), { METRICS: metricsFor(s), CREDIT_RECONCILIATION_TOKEN: token });
  assert.deepEqual((await list.json()).pending.map((call) => call.operationId), [id]);
  const pending = await request('GET', `Bearer ${token}`);
  assert.equal(pending.headers.get('Cache-Control'), 'no-store');
  const view = await pending.json();
  assert.equal(view.status, 'pending');
  assert.doesNotMatch(JSON.stringify(view), /secret-hash/);
  assert.equal((await request('POST', `Bearer ${token}`, { outcome: 'failed' })).status, 400);
  assert.equal((await credits.creditBalance(s, 'secret-hash')).balanceMicros, 3000);
  const resolved = await request('POST', `Bearer ${token}`, { outcome: 'failed', confirmed: true });
  assert.equal((await resolved.json()).resolvedBy, 'operator');
  assert.equal((await request('POST', `Bearer ${token}`, { outcome: 'failed', confirmed: true })).status, 200);
  assert.equal((await request('POST', `Bearer ${token}`, { outcome: 'succeeded', confirmed: true })).status, 409);
  assert.equal((await credits.creditBalance(s, 'secret-hash')).balanceMicros, 5000);
});

test('operator journal listing pages through completed entries without skipping pending calls', async () => {
  const s = storage();
  for (let n = 0; n < 105; n++) {
    const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    s.records.set(`credit:call:${id}`, { status: n === 104 ? 'pending' : 'succeeded', micros: 1000, createdAt: '2026-01-01' });
  }
  const first = await credits.listPendingCreditCalls(s);
  assert.deepEqual(first.pending, []);
  assert.ok(first.next);
  const second = await credits.listPendingCreditCalls(s, first.next);
  assert.equal(second.pending.length, 1);
  assert.equal(second.next, null);
  await assert.rejects(credits.listPendingCreditCalls(s, 'invalid'), /invalid/);
});

test('HTTP and MCP surface uncertain refund and debit outcomes with a durable operation ID', async () => {
  const s = storage(), namespace = metricsFor(s), stub = namespace.get();
  const key = credits.newCreditKey(), hash = await credits.hashCreditKey(key);
  await credits.issueCredits(s, { sessionId: 'cs_fault', credits: 20, key, keyHash: hash });
  const originalFinish = stub.finishCreditCall;
  stub.finishCreditCall = async () => { throw new Error('injected refund outage'); };
  const res = await app({ METRICS: namespace }).fetch('/tool?fail=1', { 'x-api-key': key });
  assert.equal(res.status, 503);
  assert.match((await res.clone().json()).error, /refund status is unknown/);
  assert.equal(res.headers.get('X-Credits-Charged'), 'unknown');
  assert.equal(res.headers.get('X-Credits-Remaining'), null);
  const id = res.headers.get('X-Credit-Operation-Id');
  assert.equal((await credits.creditCallStatus(s, id)).status, 'pending');
  assert.equal((await credits.creditBalance(s, hash)).balanceMicros, 18000);
  await originalFinish(id, 'failed');
  assert.equal((await credits.creditBalance(s, hash)).balanceMicros, 20000);

  const out = await routes.creditCharger({ METRICS: namespace }, key, '$0.002', 'https://x.test')(
    async () => ({ isError: true, content: [{ type: 'text', text: 'failed' }] }));
  assert.match(out.content[1].text, /Refund status is unknown/);
  const mcpId = out.content[1].text.match(/[0-9a-f-]{36}/)[0];
  assert.equal((await credits.creditCallStatus(s, mcpId)).status, 'pending');
  await originalFinish(mcpId, 'failed');

  const originalSpend = stub.spendCredits;
  stub.spendCredits = async (...args) => { await originalSpend(...args); throw new Error('response lost after commit'); };
  const uncertain = await app({ METRICS: namespace }).fetch('/tool', { 'x-api-key': key });
  assert.equal(uncertain.status, 503);
  assert.equal(uncertain.headers.get('X-Credits-Charged'), 'unknown');
  assert.equal((await credits.creditCallStatus(s, uncertain.headers.get('X-Credit-Operation-Id'))).status, 'pending');
  stub.spendCredits = originalSpend;
  stub.finishCreditCall = async (...args) => { await originalFinish(...args); throw new Error('refund response lost'); };
  const afterCommit = await app({ METRICS: namespace }).fetch('/tool?fail=1', { 'x-api-key': key });
  assert.equal(afterCommit.headers.get('X-Credits-Charged'), 'unknown');
  const afterCommitId = afterCommit.headers.get('X-Credit-Operation-Id');
  assert.equal((await credits.creditCallStatus(s, afterCommitId)).status, 'refunded');
  const balance = (await credits.creditBalance(s, hash)).balanceMicros;
  await originalFinish(afterCommitId, 'failed');
  assert.equal((await credits.creditBalance(s, hash)).balanceMicros, balance);

  stub.spendCredits = async () => { throw new Error('spend did not commit'); };
  let ran = false;
  const mcpSpend = await routes.creditCharger({ METRICS: namespace }, key, '$0.002', 'https://x.test')(
    async () => { ran = true; return { content: [] }; });
  assert.match(mcpSpend.content[0].text, /charge status is unknown/);
  assert.equal(ran, false);
  assert.equal((await credits.creditBalance(s, hash)).balanceMicros, balance);
  stub.spendCredits = originalSpend;
  stub.finishCreditCall = async () => { throw new Error('refund outage'); };
  const thrown = await routes.creditCharger({ METRICS: namespace }, key, '$0.002', 'https://x.test')(
    async () => { throw new Error('tool exception'); });
  assert.match(thrown.content[0].text, /refund status is unknown/i);
});

test('MCP instructions promise x402 for direct calls and MPP only for HTTP prepayment', () => {
  const instructions = routes.mcpInstructions('https://x.test', false, 5, true);
  assert.match(instructions, /x402 payment request/);
  assert.doesNotMatch(instructions, /x402.*or MPP \(Tempo\)/);
  assert.match(instructions, /MPP.*over HTTP/);
  assert.match(routes.paymentHint('https://x.test', '$0.01'), /x402 wallet can instead settle each MCP call directly/);
});

function stripeFetch(session, status = 200) {
  return async (url, init) => {
    assert.match(url, /^https:\/\/api\.stripe\.com\/v1\/checkout\/sessions\/cs_/);
    assert.equal(init.headers.authorization, 'Bearer rk_test_key');
    return new Response(JSON.stringify(session), { status });
  };
}
const paid = { mode: 'payment', status: 'complete', payment_status: 'paid', currency: 'usd', amount_total: 2000, metadata: { adt_credits: '22000' } };

test('only a paid, complete credits checkout with matching amount and pack is accepted', async () => {
  const id = 'cs_live_a1B2c3D4e5F6g7';
  assert.equal((await credits.verifyCheckout('rk_test_key', id, stripeFetch(paid))).credits, 22000);
  const reject = async (session, status, code) => {
    await assert.rejects(credits.verifyCheckout('rk_test_key', id, stripeFetch(session, status)), (e) => e.status === code);
  };
  await reject({ ...paid, payment_status: 'unpaid' }, 200, 402);
  await reject({ ...paid, status: 'open' }, 200, 402);
  await reject({ ...paid, amount_total: 500 }, 200, 400);
  await reject({ ...paid, metadata: {} }, 200, 400);
  await reject({ ...paid, currency: 'sek' }, 200, 400);
  // Adaptive Pricing: paid in SEK, the USD price sits in currency_conversion.
  const sek = { ...paid, currency: 'sek', amount_total: 21950, currency_conversion: { amount_total: paid.amount_total, source_currency: 'usd', fx_rate: '10.97' } };
  assert.equal((await credits.verifyCheckout('rk_test_key', id, stripeFetch(sek))).credits, 22000);
  await reject({ ...sek, currency_conversion: { amount_total: 100, source_currency: 'usd' } }, 200, 400);
  await reject({ ...sek, currency_conversion: { amount_total: paid.amount_total, source_currency: 'eur' } }, 200, 400);
  await reject({}, 404, 404);
  await assert.rejects(credits.verifyCheckout(undefined, id), (e) => e.status === 503);
  await assert.rejects(credits.verifyCheckout('rk_test_key', '../../v1/charges'), (e) => e.status === 400);
});

function app(env) {
  const a = new Hono();
  a.use('/tool', async (c, next) => {
    const key = credits.apiKeyFrom((n) => c.req.header(n), (n) => c.req.query(n));
    if (key) return routes.chargeCredits(c, '$0.002', key, next);
    return c.json({}, 402);
  });
  a.get('/tool', (c) => (c.req.query('fail') ? c.json({ error: 'bad input' }, 400) : c.json({ ok: true })));
  a.route('/', routes.credits);
  return { fetch: (path, headers = {}) => a.fetch(new Request(`https://x.test${path}`, { headers }), env, { waitUntil() {} }) };
}

test('paywall charges a key per successful call and refunds failed calls', async () => {
  const s = storage();
  const env = { METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' };
  const key = credits.newCreditKey();
  await credits.issueCredits(s, { sessionId: 'cs_live_d', credits: 5, key, keyHash: await credits.hashCreditKey(key) });
  const { fetch } = app(env);
  const auth = { authorization: `Bearer ${key}` };

  let res = await fetch('/tool', auth);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Credits-Charged'), '2');
  assert.equal(res.headers.get('X-Credits-Remaining'), '3');

  res = await fetch('/tool?fail=1', { 'x-api-key': key });
  assert.equal(res.status, 400);
  assert.equal(res.headers.get('X-Credits-Charged'), '0');
  assert.equal(res.headers.get('X-Credits-Remaining'), '3');

  // The same key in the URL (fetch-only clients) is charged like the header.
  res = await fetch(`/tool?api_key=${key}`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Credits-Charged'), '2');
  assert.equal(res.headers.get('X-Credits-Remaining'), '1');
  assert.equal((await fetch('/tool?api_key=adt_notakey')).status, 402, 'a key of the wrong shape is ignored');
  res = await fetch('/tool', auth);
  assert.equal(res.status, 402);
  const short = await res.json();
  assert.match(short.error, /^This key does not have enough credits.*Top up this key/);
  assert.match(short.topUp[0].buy, /^https:\/\/buy\.stripe\.com\/.+\?client_reference_id=topup_[0-9a-f]{64}$/);

  res = await fetch('/tool', { authorization: `Bearer ${credits.newCreditKey()}` });
  assert.equal(res.status, 401);

  res = await fetch('/credits/balance', auth);
  const balance = await res.json();
  const { since, topUp, monthlyPlans, ...rest } = balance;
  assert.deepEqual(rest, { balanceCredits: 1, purchasedCredits: 5, spentCredits: 4, calls: 2 });
  // A key without a plan is offered the one ladder (28 Nov 2026: the same links every page sells), each naming this key so the plan tops it up.
  assert.deepEqual(monthlyPlans.map((p) => [p.price, p.creditsEachMonth]), [['$3 a month', 3000], ['$9 a month', 9000], ['$39 a month', 39000], ['$129 a month', 129000], ['$349 a month', 349000]]);
  for (const p of monthlyPlans) assert.match(p.buy, new RegExp(`^https://buy\\.stripe\\.com/[A-Za-z0-9]+\\?client_reference_id=topup_${await credits.hashCreditKey(key)}$`));
  assert.equal(topUp.length, 4);
  for (const l of topUp) assert.ok(l.buy.endsWith(`?client_reference_id=topup_${await credits.hashCreditKey(key)}`));

  assert.equal((await fetch('/tool')).status, 402);
});

test('/credits offers no pack while claims cannot issue keys (STRIPE_READ_KEY unset)', async () => {
  const body = await (await app({}).fetch('/credits', { accept: 'application/json' })).json();
  assert.equal(body.cardReady, false);
  assert.deepEqual(body.packs, []);
  assert.match(body.what, /not available yet/);
  const html = await (await app({}).fetch('/credits', { accept: 'text/html' })).text();
  assert.doesNotMatch(html, /buy\.stripe\.com/);
});

test('/credits lists the four packs as JSON for agents', async () => {
  const res = await app({ STRIPE_READ_KEY: 'rk_test_key' }).fetch('/credits', { accept: 'application/json' });
  const body = await res.json();
  assert.equal(body.cardReady, true);
  assert.deepEqual(body.packs.map((p) => [p.price, p.credits]), [['$1', 1000], ['$5', 5000], ['$20', 22000], ['$100', 125000]]);
  for (const p of body.packs) assert.match(p.buy, /^https:\/\/buy\.stripe\.com\//);
});

test('/credits page for people: packs with calls per pack, app setup, free previews, indexable', async () => {
  const res = await app({ STRIPE_READ_KEY: 'rk_test_key' }).fetch('/credits', { accept: 'text/html' });
  const html = await res.text();
  assert.match(html, /about 100–1,000 calls depending on the tool/);
  assert.match(html, /\/mcp\/account/);
  assert.match(html, /\/check\/counterparty\?sample=1/);
  // The free calls: the numbers, the kind of tool they run, and that the rest is paid (21 Nov 2026).
  assert.match(html, /Try the tools that only compute or look up public data free first, with no card: 3 calls from a browser or plain HTTP, 10 through an AI app \(MCP\); not AI, speech, transcription, images, rendering, search or resold data\. Everything else is prepaid or paid per call\./);
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /<main>.*One API key/s, 'the page has a main landmark');
  assert.match(html, /<meta name="description" content="API credits by card/);
  // 20 Nov 2026: /credits is indexable but had no canonical/og tags and a stale "no subscription" title.
  assert.doesNotMatch(html, /no subscription/i, 'title reflects the $3 monthly plan');
  assert.match(html, /\$3 a month/);
  assert.match(html, /rel="canonical" href="https:\/\/[^"]*\/credits"/);
  for (const tag of ['og:type', 'og:title', 'og:url', 'twitter:card']) assert.ok(html.includes(`${tag}"`), `${tag} present`);
  assert.match(html, /a\{color:#0645ad\}/, 'links have a contrasting colour in light mode');
  assert.match(html, /a\{color:#8ecbff\}/, 'links have a contrasting colour in dark mode');
});

test('/credits/claim waits for the Stripe key instead of issuing anything', async () => {
  const s = storage();
  const res = await app({ METRICS: metricsFor(s) }).fetch('/credits/claim?session_id=cs_live_a1B2c3D4e5F6g7', { accept: 'application/json' });
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(s.records.size, 0);
});

test('free calls: 10 per caller, a daily total cap of 1,000, refunds restore the allowance', async () => {
  const free = await load(require.resolve('../src/lib/free-calls.ts'));
  // The owner's numbers of 21 Nov 2026 ("very minimal free calls").
  assert.equal(free.FREE_CALLS_PER_CALLER, 10);
  assert.equal(free.FREE_CALLS_PER_DAY, 1000);
  const s = storage();
  const left = [];
  for (let i = 0; i < 11; i++) left.push(await free.takeFreeCall(s, 'a', '2026-10-19'));
  assert.equal(left[0], 9);
  assert.equal(left[9], 0);
  assert.equal(left[10], null);
  await free.refundFreeCall(s, 'a', '2026-10-19');
  assert.equal(await free.takeFreeCall(s, 'a', '2026-10-19'), 0);
  s.records.set('free:day:2026-10-20', free.FREE_CALLS_PER_DAY);
  assert.equal(await free.takeFreeCall(s, 'b', '2026-10-20'), null);
  assert.equal(await free.takeFreeCall(s, 'b', '2026-10-21'), 9);
  assert.notEqual(await free.callerHash('1.2.3.4'), '1.2.3.4');
  assert.match(await free.callerHash('1.2.3.4'), /^[0-9a-f]{64}$/);
});

test('credit summary totals sales and use without exposing keys', async () => {
  const store = storage();
  const list = async ({ prefix }) => new Map([...store.records].filter(([k]) => k.startsWith(prefix)));
  const keyA = 'adt_' + 'a'.repeat(40), keyB = 'adt_' + 'b'.repeat(40);
  const hashA = await credits.hashCreditKey(keyA), hashB = await credits.hashCreditKey(keyB);
  await credits.issueCredits(store, { sessionId: 'cs_1', credits: 5000, key: keyA, keyHash: hashA });
  await credits.issueCredits(store, { sessionId: 'cs_1', credits: 5000, key: keyA, keyHash: hashA }); // repeat claim
  await credits.issueCredits(store, { sessionId: 'cs_2', credits: 22000, key: keyB, keyHash: hashB });
  await credits.spendCredits(store, hashA, 3000);
  const summary = await credits.creditSummary({ list });
  assert.equal(summary.purchases, 2);
  assert.equal(summary.topUps, 0);
  assert.equal(summary.buyers, 2);
  assert.equal(summary.purchasedUsd, 27);
  assert.equal(summary.spentUsd, 0.003);
  assert.equal(summary.creditCalls, 1);
  assert.equal(summary.activeBuyers, 1);
  assert.equal(Object.values(summary.perDay)[0].credits, 27000);
  assert.ok(!JSON.stringify(summary).includes('adt_') && !JSON.stringify(summary).includes(hashA));
});

test('top-up: a checkout naming an existing key adds credits to it, once; an unknown key gets a new key', async () => {
  const s = storage();
  const env = { METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' };
  const key = credits.newCreditKey();
  const keyHash = await credits.hashCreditKey(key);
  await credits.issueCredits(s, { sessionId: 'cs_live_first', credits: 5000, key, keyHash });
  const { fetch } = app(env);
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ ...paid, client_reference_id: `topup_${keyHash}` }));
    let res = await fetch('/credits/claim?session_id=cs_live_TopupOne0001', { accept: 'application/json' });
    let body = await res.json();
    assert.equal(body.toppedUp, true);
    assert.equal(body.apiKey, undefined, 'the key is never shown or re-issued on a top-up');
    assert.equal(body.balanceCredits, 27000);
    res = await fetch('/credits/claim?session_id=cs_live_TopupOne0001', { accept: 'application/json' });
    assert.equal((await res.json()).balanceCredits, 27000, 'reloading does not add twice');
    res = await fetch('/credits/claim?session_id=cs_live_TopupOne0001', { accept: 'text/html' });
    assert.match(await res.text(), /added to your existing key/);
    assert.equal((await fetch('/credits/balance', { authorization: `Bearer ${key}` }).then((r) => r.json())).balanceCredits, 27000);

    globalThis.fetch = async () => new Response(JSON.stringify({ ...paid, client_reference_id: `topup_${'0'.repeat(64)}` }));
    body = await (await fetch('/credits/claim?session_id=cs_live_TopupTwo0002', { accept: 'application/json' })).json();
    assert.match(body.apiKey, /^adt_/, 'an unknown top-up target falls back to a new key, so the payment is not lost');
    assert.equal(body.balanceCredits, 22000);

    globalThis.fetch = async () => new Response(JSON.stringify({ ...paid, client_reference_id: 'something-else' }));
    assert.equal((await credits.verifyCheckout('rk_test_key', 'cs_live_a1B2c3D4e5F6g7')).topUpKeyHash, undefined);
  } finally { globalThis.fetch = realFetch; }
});

test('a first claim without a webhook sends the recovery e-mail once; without mail configured the claim still issues', async () => {
  const s = storage(), emails = [];
  const realFetch = globalThis.fetch;
  const session = { ...paid, customer_details: { email: 'claim-buyer@example.com' } };
  try {
    globalThis.fetch = async () => new Response(JSON.stringify(session));
    const withMail = app({
      METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key',
      EMAIL: { send: async (m) => { emails.push(m); return { messageId: String(emails.length) }; } },
      FREE_KEY_FROM: 'credits@example.test',
    });
    const first = await withMail.fetch('/credits/claim?session_id=cs_live_ClaimMail0001', { accept: 'application/json' });
    assert.equal(first.status, 200, await first.clone().text());
    assert.match((await first.json()).apiKey, /^adt_/);
    assert.equal(emails.length, 1, 'the first claim sends the recovery link even though no webhook fired');
    assert.equal(emails[0].to, 'claim-buyer@example.com');
    assert.match(emails[0].text, /session_id=cs_live_ClaimMail0001/);
    await withMail.fetch('/credits/claim?session_id=cs_live_ClaimMail0001', { accept: 'application/json' });
    assert.equal(emails.length, 1, 'a repeat claim sends no second recovery link');

    const s2 = storage();
    const noMail = app({ METRICS: metricsFor(s2), STRIPE_READ_KEY: 'rk_test_key' });
    const res = await noMail.fetch('/credits/claim?session_id=cs_live_ClaimMail0002', { accept: 'application/json' });
    assert.equal(res.status, 200, await res.clone().text());
    assert.match((await res.json()).apiKey, /^adt_/, 'missing mail config never blocks issuing the key');
  } finally { globalThis.fetch = realFetch; }
});

test('new-key claim page offers top-up links for that same key', async () => {
  const s = storage();
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify(paid));
    const html = await (await app({ METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' }).fetch('/credits/claim?session_id=cs_live_NewKey000001', { accept: 'text/html' })).text();
    const key = /<pre id="gc-key">(adt_[A-Za-z0-9_-]+)<\/pre>/.exec(html)[1];
    // 21 Nov 2026: the key can be copied and saved as a file, made in the browser (nothing is sent anywhere).
    assert.match(html, /data-ev="key_copy"/);
    assert.match(html, /data-ev="key_download"/);
    assert.match(html, /a\.download="glyphcall-key\.txt"/);
    const keyScript = /<script data-gc-key>([\s\S]*?)<\/script>/.exec(html)[1];
    assert.doesNotThrow(() => new Function(keyScript), 'the copy/download script parses');
    assert.ok(html.includes(`client_reference_id=topup_${await credits.hashCreditKey(key)}`));
    // 19 Nov 2026: the claim page builds a working command from the visitor's own console text, with no injection.
    assert.match(html, /<pre id="reuse">/, 'the claim page has a reuse slot');
    assert.match(html, /localStorage\.getItem\("gc-vc-text"\)/, 'it reads the text the free console stored');
    assert.match(html, /\/v1\/audio\/speech -H \\"Authorization: Bearer adt_/, 'the command uses the issued key with JS-escaped quotes');
    assert.match(html, /JSON\.stringify\(JSON\.stringify\(/, 'the text is JSON-escaped, not interpolated into HTML');
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
    assert.doesNotThrow(() => new Function(script), 'the inline command is valid JavaScript (quotes escaped)');
    // 28 Nov 2026 (the first-sale pass): the pack claim says what the credits are, offers the plan, and closes the
    // loop for whoever came from a tool page: the click that started the checkout stashed the tool URL, so the claim
    // page builds "continue where you left off" with the new key already in the link.
    assert.match(html, /These credits are yours\.<\/strong> They never expire, and nothing renews\./, 'what a pack is');
    assert.match(html, /Using it every month\?<\/strong> Starter is \$3 a month: 3,000 credits added to this key every month/, 'the plan beside the pack');
    assert.doesNotMatch(html, /Continue where you left off/, 'no continuation without a tool reference');
    assert.doesNotMatch(html, /gc-pending-tool/, 'the continuation rides the Stripe session, not browser storage');
  } finally { globalThis.fetch = realFetch; }
});

test('low balance: the call that drops a key below 200 credits says so once, with a top-up link', async () => {
  assert.equal(routes.crossedLow(200_000, 199_999), true);
  assert.equal(routes.crossedLow(199_999, 197_999), false);
  assert.equal(routes.crossedLow(300_000, 250_000), false);
  const s = storage();
  const key = credits.newCreditKey();
  await credits.issueCredits(s, { sessionId: 'cs_live_low', credits: 201, key, keyHash: await credits.hashCreditKey(key) });
  const { fetch } = app({ METRICS: metricsFor(s) });
  const auth = { authorization: `Bearer ${key}` };
  let res = await fetch('/tool', auth);
  assert.equal(res.headers.get('X-Credits-Remaining'), '199');
  assert.match(res.headers.get('X-Credits-Low'), /^199 credits left; top up this key: https:\/\/buy\.stripe\.com\/.+client_reference_id=topup_/);
  res = await fetch('/tool', auth);
  assert.equal(res.headers.get('X-Credits-Low'), null, 'only the crossing call carries the warning');
});

test('low balance over MCP: the crossing call appends one note for the user', async () => {
  const s = storage();
  const key = credits.newCreditKey();
  await credits.issueCredits(s, { sessionId: 'cs_live_lowmcp', credits: 201, key, keyHash: await credits.hashCreditKey(key) });
  const charge = routes.creditCharger({ METRICS: metricsFor(s) }, key, '$0.002', 'https://x.test');
  const ok = { content: [{ type: 'text', text: '{}' }] };
  const first = await charge(async () => ok);
  assert.equal(first.content.length, 2);
  assert.match(first.content[1].text, /^Credits running low: 199 left/);
  const second = await charge(async () => ok);
  assert.equal(second.content.length, 1);
});

test('rotate: the balance moves to a new key, the old key stops working, purchase pages stop showing it', async () => {
  const s = storage();
  const env = { METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' };
  const old = credits.newCreditKey();
  await credits.issueCredits(s, { sessionId: 'cs_live_RotateMe0001', credits: 5000, key: old, keyHash: await credits.hashCreditKey(old) });
  const a = new Hono(); a.route('/', routes.credits);
  const call = (path, init = {}) => a.fetch(new Request(`https://x.test${path}`, init), env, { waitUntil() {} });

  assert.equal((await call('/credits/rotate', { method: 'POST' })).status, 401);
  assert.equal((await call('/credits/rotate', { method: 'POST', headers: { authorization: `Bearer ${credits.newCreditKey()}` } })).status, 401);
  const res = await call('/credits/rotate', { method: 'POST', headers: { authorization: `Bearer ${old}` } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.match(body.apiKey, /^adt_/);
  assert.notEqual(body.apiKey, old);
  assert.equal(body.balanceCredits, 5000);

  assert.equal((await call('/credits/balance', { headers: { authorization: `Bearer ${old}` } })).status, 401, 'old key is dead');
  assert.equal((await (await call('/credits/balance', { headers: { authorization: `Bearer ${body.apiKey}` } })).json()).balanceCredits, 5000);

  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ mode: 'payment', status: 'complete', payment_status: 'paid', currency: 'usd', amount_total: 500, metadata: { adt_credits: '5000' } }));
    const reload = await call('/credits/claim?session_id=cs_live_RotateMe0001', { headers: { accept: 'application/json' } });
    const text = JSON.stringify(await reload.json());
    assert.ok(!text.includes(old) && !text.includes(body.apiKey), 'the purchase page shows neither key after rotation');
    assert.match(text, /replaced/);
  } finally { globalThis.fetch = realFetch; }
});

// The full first-sale loop (28 Nov 2026): a paywall card button carries client_reference_id=tool:<the request>;
// the claim page turns it into "Continue where you left off" with the key in the link; a foreign or absolute value
// never becomes a link.
test('the claim page continues the tool request the buyer came from, with the key in the link', async () => {
  const s = storage();
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ ...paid, client_reference_id: 'tool:' + encodeURIComponent('/pdf/text?url=https%3A%2F%2Fexample.com%2Fa.pdf') }));
    const html = await (await app({ METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' }).fetch('/credits/claim?session_id=cs_live_Tool0000001', { accept: 'text/html', 'user-agent': 'Mozilla/5.0' })).text();
    const key = /<pre id="gc-key">(adt_[A-Za-z0-9_-]+)<\/pre>/.exec(html)[1];
    assert.match(html, /Continue where you left off:<\/b> <a class="buy" href="\/pdf\/text\?url=https%3A%2F%2Fexample\.com%2Fa\.pdf(&#38;|&)api_key=/, 'the request continues with the key already in it');
    assert.ok(html.includes(`href="/pdf/text?url=https%3A%2F%2Fexample.com%2Fa.pdf&#38;api_key=${key}"`), 'the link carries the issued key');
    globalThis.fetch = async () => new Response(JSON.stringify({ ...paid, client_reference_id: 'tool:' + encodeURIComponent('https://evil.example/x') }));
    const hostile = await (await app({ METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' }).fetch('/credits/claim?session_id=cs_live_Tool0000002', { accept: 'text/html', 'user-agent': 'Mozilla/5.0' })).text();
    assert.doesNotMatch(hostile, /evil\.example/, 'a foreign tool reference never becomes a link');
  } finally { globalThis.fetch = realFetch; }
});

test('payment link preserves a URL tool request through Stripe reference decoding', () => {
  const request = '/pack/url-safety?url=https%3A%2F%2Fexample.com%2Fpage%3Fx%3D1';
  const link = credits.paymentLinkForTool('https://buy.stripe.com/test', request);
  const reference = new URL(link).searchParams.get('client_reference_id');
  assert.match(reference, /^[A-Za-z0-9_-]+$/);
  assert.equal(credits.toolPathFromReference(reference), request);
  assert.equal(credits.paymentLinkForTool('https://buy.stripe.com/test', '//evil.example/'), 'https://buy.stripe.com/test');
  assert.equal(credits.paymentLinkForTool('https://buy.stripe.com/test', '/weather?api_key=secret'), 'https://buy.stripe.com/test');
});

// Marketing pages (7 Dec 2026): /pricing, /start, the front page and /credits tag their Stripe links with
// client_reference_id=page_<base64url of the page path>, so a purchase can be attributed to the page that sold it.
// The value stays inside Stripe's accepted set (base64url, at most 200 chars — the same encoding as tool_ references)
// and is stored as pageReference only, never toolReference, so the claim page never offers to "continue" a page.
test('a page_ reference round-trips, lands on the purchase as pageReference, and earns no continue link', async () => {
  const reference = credits.pageReferenceForPage('/pricing/starter');
  assert.match(reference, /^page_[A-Za-z0-9_-]+$/);
  assert.ok(reference.length <= 200);
  assert.equal(credits.pagePathFromReference(reference), '/pricing/starter');
  assert.equal(credits.pagePathFromReference('page_!!!'), undefined);
  assert.equal(credits.pagePathFromReference('tool_abc'), undefined);
  assert.equal(credits.pageReferenceForPage('https://evil.example/'), '');
  assert.equal(credits.pageReferenceForPage('/weather?api_key=secret'), '');

  const s = storage();
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ ...paid, client_reference_id: reference }));
    const html = await (await app({ METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' }).fetch('/credits/claim?session_id=cs_live_Page0000001', { accept: 'text/html', 'user-agent': 'Mozilla/5.0' })).text();
    assert.doesNotMatch(html, /Continue where you left off/, 'a marketing-page purchase offers no continue link');
    const record = [...s.records.entries()].find(([k]) => k.startsWith('credit:session:cs_live_Page0000001'));
    assert.equal(record[1].purchase.pageReference, '/pricing/starter', 'the sale is attributed to the page');
    assert.equal(record[1].purchase.toolReference, undefined);
  } finally { globalThis.fetch = realFetch; }
});

test('recipe reporting deduplicates replay and counts distinct external funding wallets across UTC days', async () => {
  const store = storage();
  for (const [i, buyer] of ['outside', 'outside', undefined].entries()) {
    const hash = 'acct' + i;
    await credits.issueCredits(store, { sessionId: 'purchase' + i, key: null, keyHash: hash, credits: 1000, externalBuyer: buyer });
    const id = crypto.randomUUID();
    await credits.spendCredits(store, hash, 2000, undefined, id);
    const entry = store.records.get('credit:call:' + id);
    entry.createdAt = '2026-12-0' + (i + 1) + 'T12:00:00Z';
    await credits.finishCreditCall(store, id, 'succeeded', 'handler', 'weather-alerts');
    await credits.finishCreditCall(store, id, 'succeeded', 'handler', 'weather-alerts');
    const failed = crypto.randomUUID();
    await credits.spendCredits(store, hash, 2000, undefined, failed);
    await credits.finishCreditCall(store, failed, 'failed', 'handler', 'weather-alerts');
  }
  assert.deepEqual((await credits.creditSummary(store)).recipes['weather-alerts'], {
    paidCalls: 3, externalCalls: 2, externalFundingWallets: 1, returningFundingWallets: 1
  });
});
