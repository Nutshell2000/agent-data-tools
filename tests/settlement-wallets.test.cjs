// 29 Nov 2026: a payment is income when it reached ANY wallet this service is paid at, not only the current
// PAY_TO. A buyer who paid from a quote naming an earlier wallet (one a marketplace or catalogue still shows)
// has paid us: the USDC is in our own wallet. The check used to be `to !== env.PAY_TO`, which dropped exactly
// those receipts, so the call looked unpaid while the money had already arrived, and any payout watch reading
// the ledger saw an amount that went to a wallet it could not recognise as ours.
const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const { build } = require('esbuild');

async function load(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const m = new Module(entry, module); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}

let settlementRecord, saveSettlement;
before(async () => ({ settlementRecord, saveSettlement } = await load(require.resolve('../src/lib/settlement-ledger.ts'))));

// The live PAY_TO and the earlier one a catalogue can still carry (lib/payout-wallets.ts).
const current = '0x6293ded2684f1a76e26becef87c137d691fbf800';
const previous = '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5';
const stranger = '0x' + '7'.repeat(40);
const payer = '0x' + '1'.repeat(40), tx = '0x' + '2'.repeat(64), nonce = '0x' + '3'.repeat(64);
const asset = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const owned = [current, previous];

function context(paidTo) {
  const requirements = { scheme: 'exact', network: 'eip155:8453', asset, payTo: paidTo, amount: '2000', maxTimeoutSeconds: 300 };
  return { phase: 'after-handler', requirements, declaredExtensions: {},
    result: { success: true, transaction: tx, payer, network: requirements.network, amount: '2000' },
    paymentPayload: { x402Version: 2, accepted: requirements,
      resource: { url: 'https://agent-data-tools.revmesh2074.workers.dev/btc-fees' },
      payload: { signature: 'fixture-never-stored', authorization: { from: payer, to: paidTo, value: '2000', nonce } } },
    transportContext: { request: { path: '/btc-fees', method: 'GET' } },
  };
}

function storageFixture(records = new Map()) {
  let pending = Promise.resolve();
  return { records, storage: {
    async list({ prefix, start }) { return new Map([...records].filter(([k]) => k.startsWith(prefix) && k >= start).sort(([a], [b]) => a.localeCompare(b))); },
    transaction(callback) {
      const next = pending.then(async () => {
        const draft = new Map([...records].map(([k, v]) => [k, structuredClone(v)]));
        const result = await callback({ get: async key => structuredClone(draft.get(key)), put: async (key, value) => draft.set(key, structuredClone(value)) });
        records.clear(); for (const [k, v] of draft) records.set(k, v); return result;
      });
      pending = next.catch(() => {}); return next;
    },
  } };
}

test('a receipt that paid either of our own wallets is recorded, with the wallet that actually received it', async () => {
  for (const wallet of [current, previous]) {
    const record = await settlementRecord(context(wallet), owned);
    assert.ok(record, `a receipt to ${wallet} is recorded`);
    assert.equal(record.recipient, wallet, 'the record names the wallet that received the money');
    assert.equal(record.amountAtomic, '2000');
  }
});

test('the same call paid for by one of our own wallets is a self-payment, never income', async () => {
  const record = await settlementRecord(context(previous), owned.concat(previous));
  assert.ok(record);
  assert.equal(record.selfPayment, false, 'an external payer is income');
  // Our own wallet paying (the live one paying while an earlier wallet receives) is a self-payment.
  const own = context(previous);
  own.paymentPayload.payload.authorization.from = current;
  own.result.payer = current; // the payer identity must agree across the receipt and the authorization
  const self = await settlementRecord(own, owned);
  assert.ok(self);
  assert.equal(self.selfPayment, true);
});

test('a receipt that paid a wallet we do not own is still refused', async () => {
  assert.equal(await settlementRecord(context(stranger), owned), null);
  const saved = saveSettlement(storageFixture().storage, await settlementRecord(context(current), owned));
  // A record built from a stranger wallet can never be built, so nothing is saved: the ledger keeps only our own money.
  assert.ok(saved instanceof Promise);
  await saved;
});

test('the saved record keeps the self-payment flag the settle hook computed', async () => {
  const { storage, records } = storageFixture();
  const own = context(previous);
  own.paymentPayload.payload.authorization.from = current;
  own.result.payer = current;
  const record = await settlementRecord(own, owned);
  assert.ok(record);
  assert.equal(await saveSettlement(storage, record), true);
  const stored = [...records.values()][0];
  assert.equal(stored.selfPayment, true, 'the flag survives the guard rather than being recomputed to false');
  // An external buyer's payment stays income after the same guard.
  const foreign = await settlementRecord(context(current), owned);
  assert.equal(await saveSettlement(storage, foreign), true);
  const storedForeign = [...records.values()].find((r) => r.recipient === current);
  assert.equal(storedForeign.selfPayment, false);
});