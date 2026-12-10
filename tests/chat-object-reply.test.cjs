// Llama 4 Scout on Workers AI answers a JSON-shaped reply as an already-parsed OBJECT in `response` (measured 3 Dec 2026:
// 9 of 9 /transcribe/summary prompts in English, Swedish and Spanish). chat() used to read only a string there, so the
// answer became "" and every meeting summary failed as "the AI model returned an empty answer".
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

async function load(entry) {
  const b = await build({ entryPoints: [entry], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
}

// The shape Scout returned for a short planning call (copied from the 3 Dec probe, names shortened).
const SCOUT = { response: { actionItems: [{ due: 'Friday', owner: 'Maria', task: 'Finish pricing page' }, { due: 'Thursday', owner: 'Tom', task: 'Check Stripe links' }], keyPoints: ['Pricing page due Friday'], questions: ['Are the Spanish voices ready?'], summary: 'A quick launch sync.', title: 'Launch sync' } };

test('an object answer from Scout is read as its JSON text', async () => {
  const { modelReplyText } = await load('src/routes/ai-text.ts');
  const text = modelReplyText(SCOUT);
  assert.ok(text.length > 0, 'an object answer must not become empty');
  assert.deepEqual(JSON.parse(text), SCOUT.response);
});

test('the meeting summary reads a Scout object answer in full', async () => {
  const { modelReplyText } = await load('src/routes/ai-text.ts');
  const { readSummary } = await load('src/routes/voice.ts');
  const s = readSummary(modelReplyText(SCOUT));
  assert.equal(s.title, 'Launch sync');
  assert.equal(s.summary, 'A quick launch sync.');
  assert.deepEqual(s.keyPoints, ['Pricing page due Friday']);
  assert.deepEqual(s.actionItems, [{ task: 'Finish pricing page', owner: 'Maria', due: 'Friday' }, { task: 'Check Stripe links', owner: 'Tom', due: 'Thursday' }]);
  assert.deepEqual(s.questions, ['Are the Spanish voices ready?']);
});

test('every other answer shape reads as before', async () => {
  const { modelReplyText } = await load('src/routes/ai-text.ts');
  assert.equal(modelReplyText({ response: 'plain text' }), 'plain text');
  assert.equal(modelReplyText({ choices: [{ message: { content: 'from choices' } }] }), 'from choices');
  assert.equal(modelReplyText({ output: [{ type: 'reasoning', content: [{ text: 'x' }] }, { type: 'message', content: [{ text: 'a' }, { text: 'b' }] }] }), 'ab');
  assert.equal(modelReplyText({}), '');
  assert.equal(modelReplyText(null), '');
  assert.equal(modelReplyText({ response: null, choices: [{ message: { content: 'fallback' } }] }), 'fallback');
});
