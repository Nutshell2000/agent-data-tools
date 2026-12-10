const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, test } = require('node:test');
const esbuild = require('esbuild');

async function load(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const loaded = new Module(entry, module);
  loaded.filename = entry;
  loaded.paths = Module._nodeModulePaths(process.cwd());
  loaded._compile(result.outputFiles[0].text, entry);
  return loaded.exports;
}

let doc;
before(async () => {
  const discovery = await load(require.resolve('../src/discovery.ts'));
  doc = discovery.openApi('https://api.glyphcall.com');
});

const examples = (path) => Object.fromEntries(doc.paths[path].get.parameters.filter((p) => p.example !== undefined).map((p) => [p.name, p.example]));

test('only the main input of an either-or pair carries an OpenAPI example', () => {
  // A client that fills in every example must send a request the tool accepts.
  for (const [path, main, alts] of [
    ['/se/company', 'orgnr', ['name']],
    ['/weather', 'city', ['lat', 'lon']],
    ['/company', 'name', ['id']],
    ['/vat/validate', 'vat', ['name']],
    ['/x402/seller-record', 'address', ['url']],
    ['/text/keyword-density', 'text', ['url']],
    ['/options/price', 'days', ['expiry', 'years']],
  ]) {
    const ex = examples(path);
    assert.ok(main in ex, `${path}: ${main} keeps its example`);
    for (const a of alts) assert.ok(!(a in ex), `${path}: ${a} is an alternative and has no example`);
  }
});

test('inputs that combine keep their examples', () => {
  // "with or instead of" means both may be sent together.
  const ex = examples('/price/tokens');
  assert.ok('symbols' in ex && 'addresses' in ex);
  assert.ok('fullPage' in examples('/screenshot'));
});

test('alias routes name their canonical tool', () => {
  const op = doc.paths['/weather-api'].get;
  assert.equal(op['x-alias-of'], '/weather');
  assert.match(op.description, /^Another name for \/weather: the same tool, inputs and price\./);
  assert.equal(doc.paths['/weather'].get['x-alias-of'], undefined);
  // An alias with its own price says so rather than claiming it matches.
  assert.match(doc.paths['/time/now'].get.description, /^Another name for \/time, with its own price/);
});
