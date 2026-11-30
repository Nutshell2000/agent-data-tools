// 30 Nov 2026: a price that depends on the request must still carry the amount an unnamed request pays, so a
// directory that reads `price.amount` does not read the door as free.
const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const { build } = require('esbuild');

async function load(entry) {
  const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const m = new Module(entry, module); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}

let paymentInfo;
before(async () => {
  const mod = await load(require.resolve('../src/lib/payment-info.ts'));
  paymentInfo = mod.paymentInfo;
});

test('a fixed price carries its amount, and no range', () => {
  const info = paymentInfo({ amount: '0.002' }, []);
  assert.deepEqual(info.price, { mode: 'fixed', currency: 'USD', amount: '0.002' });
});

test('a price that depends on the request carries its range AND the amount a default request pays', () => {
  // /v1/chat/completions: the small model by default, the large one by name.
  const info = paymentInfo({ min: '0.003', max: '0.01' }, []);
  assert.deepEqual(info.price, { mode: 'dynamic', currency: 'USD', min: '0.003', max: '0.01', amount: '0.003' });
});

test('an MPP rail still learns that the price depends on the request', () => {
  const tempo = { mpp: { method: 'tempo', intent: 'charge', currency: '0x20c000000000000000000000b9537d11c60e8b50' } };
  const info = paymentInfo({ min: '0.003', max: '0.01' }, [tempo]);
  assert.equal(info.offers[0].amount, null, 'an MPP buyer is told the price depends on the request');
  assert.equal(info.offers[0].method, 'tempo');
});

test('a $ sign in a price is stripped so both readers get a number', () => {
  assert.deepEqual(paymentInfo({ amount: '$0.01' }, []).price.amount, '0.01');
  assert.deepEqual(paymentInfo({ min: '$0.003', max: '$0.01' }, []).price.amount, '0.003');
});