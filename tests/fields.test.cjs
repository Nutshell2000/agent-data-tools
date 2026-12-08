const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const esbuild = require('esbuild');

async function loadTypeScript(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const loaded = new Module(entry, module);
  loaded.filename = entry;
  loaded.paths = Module._nodeModulePaths(process.cwd());
  loaded._compile(result.outputFiles[0].text, entry);
  return loaded.exports;
}

let fields, endpoints;
before(async () => {
  fields = await loadTypeScript('src/lib/fields.ts');
  endpoints = await loadTypeScript('src/endpoints.ts');
});

test('pickFields keeps only the listed top-level keys and leaves everything else alone', () => {
  const r = { a: 1, b: { c: 2 }, d: [3] };
  assert.deepEqual(fields.pickFields(r, 'a, d'), { a: 1, d: [3] });
  assert.deepEqual(fields.pickFields(r, 'b'), { b: { c: 2 } });
  assert.equal(fields.pickFields(r, undefined), r);
  assert.equal(fields.pickFields(r, ''), r);
  assert.equal(fields.pickFields(r, 'nope,zzz'), r, 'no match returns the full result');
  assert.deepEqual(fields.pickFields([1, 2], 'a'), [1, 2]);
  assert.equal(fields.pickFields(null, 'a'), null);
});

test('every paid tool publishes an input schema; tools without inputs of their own carry only, and examples ignore it', () => {
  const noInput = [];
  for (const e of endpoints.ENDPOINTS) {
    const names = Object.keys(e.params);
    assert.ok(names.length >= 1, `${e.path} has no parameters`);
    if (names.length === 1 && names[0] === 'only') noInput.push(e.path);
    assert.deepEqual(endpoints.exampleParams(e).filter(([n]) => n === 'only'), [], `${e.path} example must not use only`);
  }
  // Plus the gas price of each extra network (1.82.0), which takes no inputs either.
  const extraGas = ['avax', 'gnosis', 'linea', 'zksync', 'scroll', 'mantle', 'celo', 'sonic', 'unichain', 'hyperevm', 'bera', 'ink', 'sei'].map((s) => `/${s}/gas`);
  // 1.260.0: /fortune takes no input (it returns a random fortune), so it joins this list.
  // 8 Dec 2026 (1.365.0): the parameter-free "agent treats" doors join it too (their optional params are real params).
  assert.deepEqual(noInput.sort(), ['/arb/gas', '/base-gas', '/bitcoin/fees', '/btc-fees', '/crypto/trending', '/eth/gas', '/excuse', '/fortune', '/fortune-cookie', '/fx/symbols', '/gas/price', '/iss', '/market/trending', '/network', '/op/gas', '/pack/fun-toolbox', '/pack/gas-tracker', '/ping', '/polygon/gas', '/riddle', '/trivia', '/yes-no', ...extraGas].sort());
  assert.deepEqual(endpoints.exampleParams(endpoints.ENDPOINTS.find((e) => e.path === '/btc-fees')), [], 'the Bazaar-listed /btc-fees example stays input-free');
});
