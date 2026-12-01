const assert = require('node:assert/strict');
const Module = require('node:module');
const { before, after, test } = require('node:test');
const esbuild = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

// The OpenAI-compatible front for /ai/chat: request mapping (unit), and the quote, refusal and model-list behaviour
// with the Worker in Miniflare (no AI binding there, so a paid completion is proven on staging, not here).
async function loadTypeScript(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const loaded = new Module(entry, module);
  loaded.filename = entry;
  loaded.paths = Module._nodeModulePaths(process.cwd());
  loaded._compile(result.outputFiles[0].text, entry);
  return loaded.exports;
}

let lib, mf;
const verified = [];
before(async () => {
  lib = await loadTypeScript('src/lib/openai-chat.ts');
  const b = await esbuild.build({ entryPoints: ['src/index.ts'], bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers', 'node:*'],
    plugins: [{ name: 'url', setup(b) { b.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true })); } }] });
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: b.outputFiles[0].text, compatibilityDate: '2026-09-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { METRICS: { className: 'Metrics', useSQLite: true } },
    bindings: { PAY_TO: '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5', NETWORK: 'eip155:8453', PAYWALL: 'on', TRIALS_ENABLED: 'off', FACILITATOR_URL: 'https://fixture.invalid', BASE_RPC_URL: 'https://rpc.invalid', MPP_SECRET_KEY: 'mpp-test-secret-fixture' },
    outboundService: async (r) => {
      const u = new URL(r.url);
      if (u.hostname === 'fixture.invalid' && u.pathname.endsWith('/verify')) {
        const sent = await r.json();
        verified.push(sent.paymentPayload);
        return Response.json({ isValid: true, payer: sent.paymentPayload.payload.authorization.from });
      }
      if (u.hostname === 'fixture.invalid') return Response.json({ kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453', extra: { name: 'USD Coin', version: '2' } }], extensions: [] });
      return new Response('unexpected outbound request', { status: 599 });
    } }));
});
after(async () => { await mf?.dispose(); });

test('maps OpenAI messages onto the /ai/chat query', () => {
  const one = lib.toChatQuery({ messages: [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: 'Hi' }], max_tokens: 50, temperature: 0.2 });
  assert.deepEqual(one, { query: { prompt: 'Hi', system: 'Be brief.', maxTokens: 50, temperature: 0.2 } });
  const multi = lib.toChatQuery({ messages: [{ role: 'user', content: 'What is x402?' }, { role: 'assistant', content: [{ type: 'text', text: 'A payment protocol.' }] }, { role: 'user', content: 'In one sentence?' }] });
  assert.match(multi.query.prompt, /^Conversation so far:\nUser: What is x402\?\n\nAssistant: A payment protocol\.\n\nUser: In one sentence\?\n\nReply to the last user message\.$/);
  assert.equal(multi.query.system, undefined);
  assert.equal(lib.toChatQuery({ messages: [{ role: 'user', content: 'x' }], max_tokens: 5000 }).query.maxTokens, 1024, 'clamped to the tool limit');
  assert.match(lib.toChatQuery({}).error, /messages/);
  assert.match(lib.toChatQuery({ messages: [{ role: 'assistant', content: 'Hello' }] }).error, /last message must be from the user/);
  assert.match(lib.toChatQuery({ messages: [{ role: 'function', content: 'x' }] }).error, /unsupported message role/);
  // Tool turns, tools and JSON mode go to the model as they are (25 Oct 2026, Llama 4 Scout does function calling).
  const tools = [{ type: 'function', function: { name: 'get_weather', parameters: { type: 'object', properties: { city: { type: 'string' } } } } }];
  const native = lib.toChatQuery({ messages: [{ role: 'user', content: 'Weather in Stockholm?' }], tools, tool_choice: 'auto' }).query;
  assert.deepEqual(native.native, { messages: [{ role: 'user', content: 'Weather in Stockholm?' }], tools, tool_choice: 'auto' });
  assert.equal(native.prompt, 'Weather in Stockholm?');
  assert.ok(lib.toChatQuery({ messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'f', arguments: '{}' } }] }, { role: 'tool', tool_call_id: 'c1', content: '{}' }] }).query.native);
  assert.ok(lib.toChatQuery({ messages: [{ role: 'user', content: 'x' }], response_format: { type: 'json_object' } }).query.native);
  assert.equal(lib.toChatQuery({ messages: [{ role: 'user', content: 'x' }], response_format: { type: 'text' } }).query.native, undefined);
  // 19 Nov 2026: a named large model + tools no longer 400s; it runs the native path with a substitution note.
  const substituted = lib.toChatQuery({ model: 'deepseek-r1', messages: [{ role: 'user', content: 'x' }], tools }).query;
  assert.ok(substituted.native, 'tools are served on the default native path');
  assert.equal(substituted.modelSubstituted, 'deepseek-r1');
  assert.equal(substituted.model, undefined, 'no large-model query param on the native path');
  assert.equal(lib.toChatQuery({ messages: [{ role: 'user', content: 'x' }], stream: true }).query.prompt, 'x', 'stream: true is accepted (answered as server-sent events)');
  const long = lib.toChatQuery({ messages: [{ role: 'user', content: 'a'.repeat(9000) }] });
  assert.equal(long.query.prompt.length, 8000);
});

test('the model string picks the tool: large names go to /ai/chat-large, everything else to /ai/chat', () => {
  assert.deepEqual(lib.toolFor(undefined), { path: '/ai/chat' });
  assert.deepEqual(lib.toolFor('gpt-4o'), { path: '/ai/chat' });
  assert.deepEqual(lib.toolFor('@cf/meta/llama-3.1-8b-instruct-fp8'), { path: '/ai/chat' });
  assert.deepEqual(lib.toolFor('llama-3.3-70b'), { path: '/ai/chat-large', model: 'llama-3.3-70b' });
  assert.deepEqual(lib.toolFor('@cf/meta/llama-3.3-70b-instruct-fp8-fast'), { path: '/ai/chat-large', model: 'llama-3.3-70b' });
  assert.deepEqual(lib.toolFor('gpt-oss-120b'), { path: '/ai/chat-large', model: 'gpt-oss-120b' });
  // Models with their own listing (25 Oct 2026), by slug, Workers AI id or family name.
  assert.deepEqual(lib.toolFor('gpt-oss-20b'), { path: '/ai/model/gpt-oss-20b' });
  // 20 Nov 2026: Qwen3 30B and DeepSeek R1 were retired by Workers AI; their names are served on working models, marked retired.
  assert.deepEqual(lib.toolFor('@cf/qwen/qwen3-30b-a3b-fp8'), { path: '/ai/chat-large', model: 'llama-3.3-70b', retired: true });
  assert.deepEqual(lib.toolFor('qwen2.5-coder-32b'), { path: '/ai/model/qwen-coder' });
  assert.deepEqual(lib.toolFor('deepseek-r1'), { path: '/ai/chat-large', model: 'gpt-oss-120b', retired: true });
  assert.deepEqual(lib.toolFor('mistral-small-3.1'), { path: '/ai/model/mistral-small' });
  assert.deepEqual(lib.toolFor('llama-4-scout'), { path: '/ai/chat' }, 'Llama 4 Scout is the /ai/chat model since 25 Oct 2026');
  assert.deepEqual(lib.toolFor('gpt-4.1-mini'), { path: '/ai/chat' });
  { const q = lib.toChatQuery({ model: 'deepseek-r1', messages: [{ role: 'user', content: 'x' }] }).query; assert.equal(q.tool, undefined); assert.equal(q.model, 'gpt-oss-120b'); assert.equal(q.modelSubstituted, 'deepseek-r1'); }
  assert.equal(lib.toChatQuery({ model: 'llama-3.3-70b', messages: [{ role: 'user', content: 'x' }] }).query.model, 'llama-3.3-70b');
  assert.equal(lib.toChatQuery({ messages: [{ role: 'user', content: 'x' }] }).query.model, undefined);
});

test('an unpaid POST for a large model is quoted at the /ai/chat-large price', async () => {
  const res = await mf.dispatchFetch('https://api.test/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'gpt-oss-120b', messages: [{ role: 'user', content: 'Hi' }] }) });
  assert.equal(res.status, 402);
  const quote = await res.json();
  assert.equal(quote.accepts[0].amount, '10000');
  assert.equal(res.headers.get('x-tool'), '/ai/chat-large');
  const models = await (await mf.dispatchFetch('https://api.test/v1/models')).json();
  assert.deepEqual(models.data.map((m) => m.id).slice(0, 3), ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/openai/gpt-oss-120b']);
  assert.ok(!models.data.some((m) => /deepseek|qwen3-30b/.test(m.id)), 'retired models are not listed');
  const deepseek = await mf.dispatchFetch('https://api.test/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'deepseek-r1', messages: [{ role: 'user', content: 'Hi' }] }) });
  assert.equal(deepseek.status, 402);
  assert.equal(deepseek.headers.get('x-tool'), '/ai/chat-large');
  await deepseek.arrayBuffer();
});

test('tool calls come back in the OpenAI shape, with the model token counts, in JSON and in the stream', () => {
  const call = { id: 'call_1', type: 'function', function: { name: 'get_weather', arguments: '{"city":"Stockholm"}' } };
  const out = lib.toOpenAiResponse({ prompt: 'Weather?' }, { model: 'm', response: '', tool_calls: [call], finish_reason: 'tool_calls', usage: { prompt_tokens: 120, completion_tokens: 18, total_tokens: 138 } });
  assert.deepEqual(out.choices[0].message, { role: 'assistant', content: null, tool_calls: [call] });
  assert.equal(out.choices[0].finish_reason, 'tool_calls');
  assert.deepEqual(out.usage, { prompt_tokens: 120, completion_tokens: 18, total_tokens: 138, estimated: false });
  const chunks = lib.toOpenAiStream(out, false).trim().split('\n\n').slice(0, -1).map((e) => JSON.parse(e.replace(/^data: /, '')));
  const delta = chunks.find((c) => c.choices[0]?.delta?.tool_calls)?.choices[0].delta.tool_calls;
  assert.deepEqual(delta, [{ index: 0, ...call }]);
  assert.equal(chunks.at(-1).choices[0].finish_reason, 'tool_calls');
});

test('/ai/chat native mode: messages, tools and JSON mode passed to the model as they are, answer normalized', async () => {
  const b = await esbuild.build({ entryPoints: ['src/routes/ai-text.ts'], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  const { nativeChatInput, nativeChat, CHAT_MODEL } = m.exports;
  const q = (o) => (n) => o[n];
  assert.equal(nativeChatInput(q({ prompt: 'x' })), null);
  // 14 Nov 2026: plain text is one user message (src/lib/chat-messages.ts); a malformed array is still refused.
  assert.deepEqual(nativeChatInput(q({ messages: 'not json' })).messages, [{ role: 'user', content: 'not json' }]);
  assert.throws(() => nativeChatInput(q({ messages: '[{"role":"user"' })), (e) => e.status === 400);
  assert.throws(() => nativeChatInput(q({ messages: '[{"role":"function","content":"x"}]' })), (e) => e.status === 400);
  assert.throws(() => nativeChatInput(q({ messages: JSON.stringify([{ role: 'user', content: 'a'.repeat(21000) }]) })), (e) => e.status === 400);
  const input = nativeChatInput(q({ messages: '[{"role":"developer","content":"Be brief."},{"role":"user","content":"Weather?"}]', tools: '[{"type":"function","function":{"name":"get_weather"}}]', tool_choice: 'auto', response_format: '{"type":"json_object"}' }));
  assert.equal(input.messages[0].role, 'system');
  assert.equal(input.tool_choice, 'auto');
  let sent;
  const env = { AI: { run: async (model, body) => { sent = { model, body }; return { choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [{ id: 'chatcmpl-tool-1', type: 'function', function: { name: 'get_weather', arguments: '{"city": "Stockholm"}' } }] } }], usage: { prompt_tokens: 120, completion_tokens: 18, total_tokens: 138 } }; } } };
  const out = await nativeChat(env, input, 200, 0.2);
  assert.equal(sent.model, CHAT_MODEL);
  assert.deepEqual(Object.keys(sent.body).sort(), ['max_tokens', 'messages', 'response_format', 'temperature', 'tool_choice', 'tools']);
  assert.deepEqual(out.tool_calls, [{ id: 'chatcmpl-tool-1', type: 'function', function: { name: 'get_weather', arguments: '{"city": "Stockholm"}' } }]);
  assert.equal(out.finish_reason, 'tool_calls');
  assert.equal(out.response, '');
  assert.deepEqual(out.usage, { prompt_tokens: 120, completion_tokens: 18, total_tokens: 138 });
  const json = await nativeChat({ AI: { run: async () => ({ response: { capital: 'Stockholm' }, tool_calls: [], usage: {} }) } }, input, 200, 0);
  assert.equal(json.response, '{"capital":"Stockholm"}');
  // 21 Nov 2026: a call written as JSON text (seen live on the published example) becomes a proper tool call.
  const asText = (response) => nativeChat({ AI: { run: async () => ({ response, tool_calls: [], usage: {} }) } }, input, 200, 0);
  const t1 = await asText('{"type": "function", "name": "get_weather", "parameters": {"city": "Stockholm"}}');
  assert.deepEqual(t1.tool_calls, [{ id: 'call_0', type: 'function', function: { name: 'get_weather', arguments: '{"city":"Stockholm"}' } }]);
  assert.equal(t1.finish_reason, 'tool_calls'); assert.equal(t1.response, '');
  const t2 = await asText('```json\n[{"function": {"name": "get_weather", "arguments": "{\\"city\\":\\"Oslo\\"}"}}]\n```');
  assert.equal(t2.tool_calls[0].function.arguments, '{"city":"Oslo"}');
  const t3 = await asText('{"name": "delete_everything", "parameters": {}}');
  assert.deepEqual(t3.tool_calls, [], 'a function the caller did not offer is never turned into a call');
  assert.match(t3.response, /delete_everything/);
});

test('stream: true is answered as OpenAI server-sent events ending in [DONE]', () => {
  const completion = lib.toOpenAiResponse({ prompt: 'Hi' }, { model: '@cf/meta/llama-3.1-8b-instruct-fp8', response: 'Hello!' });
  const sse = lib.toOpenAiStream(completion, true);
  const events = sse.trim().split('\n\n').map((e) => e.replace(/^data: /, ''));
  assert.equal(events.at(-1), '[DONE]');
  const chunks = events.slice(0, -1).map((e) => JSON.parse(e));
  assert.ok(chunks.every((c) => c.object === 'chat.completion.chunk' && c.id === completion.id));
  assert.equal(chunks.map((c) => c.choices[0]?.delta?.content ?? '').join(''), 'Hello!');
  assert.equal(chunks[2].choices[0].finish_reason, 'stop');
  assert.deepEqual(chunks[3].usage, completion.usage);
  assert.equal(lib.toOpenAiStream(completion, false).trim().split('\n\n').length, 4, 'no usage chunk unless asked');
});

test('shapes the answer like OpenAI and estimates usage', () => {
  const out = lib.toOpenAiResponse({ prompt: 'Hi there', system: 'Be brief.' }, { model: '@cf/meta/llama-3.1-8b-instruct-fp8', response: 'Hello!' }, 'gpt-4o');
  assert.match(out.id, /^chatcmpl-[0-9a-f]{24}$/);
  assert.equal(out.object, 'chat.completion');
  assert.equal(out.model, '@cf/meta/llama-3.1-8b-instruct-fp8');
  assert.deepEqual(out.choices, [{ index: 0, message: { role: 'assistant', content: 'Hello!' }, finish_reason: 'stop' }]);
  assert.deepEqual(out.usage, { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7, estimated: true });
});

test('an unpaid POST gets the /ai/chat quote with x402 terms and MPP challenges, even with an empty body', async () => {
  for (const body of [JSON.stringify({ messages: [{ role: 'user', content: 'Hi' }] }), '', 'not json']) {
    const res = await mf.dispatchFetch('https://api.test/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal(res.status, 402, `body ${JSON.stringify(body)}`);
    assert.ok(res.headers.get('payment-required'), 'x402 v2 terms');
    assert.match(res.headers.get('www-authenticate') ?? '', /method="evm"/, 'MPP challenge');
    const quote = await res.json();
    assert.equal(quote.x402Version, 2);
    assert.equal(quote.accepts[0].amount, '3000', 'the /ai/chat price');
    assert.equal(quote.resource.url, 'https://api.test/v1/chat/completions', 'the body names the front, as the header does');
    const terms = JSON.parse(Buffer.from(res.headers.get('payment-required'), 'base64').toString());
    assert.equal(terms.resource.url, 'https://api.test/v1/chat/completions', 'the v2 quote names the front, without a query');
    assert.match(terms.resource.description, /^OpenAI-compatible chat completions/);
    assert.ok(terms.extensions.bazaar, 'the tool\'s Bazaar extension stays (the paid retry echoes it)');
    assert.deepEqual(terms.extensions['builder-code'].info, { a: 'bc_09e30bdm' }, 'our Base Builder Code is declared');
  }
});

test('a real x402 client pays the renamed front quote: the retry passes the paywall under the front\'s name', async () => {
  const { x402Client, x402HTTPClient } = await import('@x402/fetch');
  const { ExactEvmScheme } = await import('@x402/evm');
  const { privateKeyToAccount, generatePrivateKey } = await import('viem/accounts');
  const http = new x402HTTPClient(new x402Client().register('eip155:*', new ExactEvmScheme(privateKeyToAccount(generatePrivateKey()))));
  const url = 'https://api.test/v1/chat/completions';
  const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Hi' }] }) };
  const quote = await mf.dispatchFetch(url, init);
  const required = http.getPaymentRequiredResponse((n) => quote.headers.get(n), await quote.json());
  const payload = await http.createPaymentPayload(required);
  verified.length = 0;
  const paid = await mf.dispatchFetch(url, { ...init, headers: { ...init.headers, ...http.encodePaymentSignatureHeader(payload) } });
  await paid.arrayBuffer();
  assert.notEqual(paid.status, 402, 'not refused: matching ignores the renamed resource and the echoed extension is the tool\'s');
  assert.equal(verified.length, 1, 'the facilitator verified the payment');
  assert.equal(verified[0].resource.url, url, 'the payment (and so its settlement) names the front');
});

test('invalid input with a payment attached is refused before anything is charged', async () => {
  const res = await mf.dispatchFetch('https://api.test/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', 'payment-signature': 'eyJmYWtlIjp0cnVlfQ' }, body: JSON.stringify({ messages: [] }) });
  assert.equal(res.status, 400);
  const err = await res.json();
  assert.equal(err.error.type, 'invalid_request_error');
  assert.match(err.error.message, /messages/);
});

test('a GET carries the same inputs in the query: a bare GET is quoted, prompt= is forwarded, paid nonsense is refused', async () => {
  assert.equal(lib.chatBodyFromQuery({}), null);
  assert.deepEqual(lib.chatBodyFromQuery({ prompt: 'Hi', system: 'Be brief.', model: 'gpt-oss-120b', max_tokens: '50', temperature: '0.2' }),
    { messages: [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: 'Hi' }], model: 'gpt-oss-120b', max_tokens: 50, temperature: 0.2 });
  assert.deepEqual(lib.chatBodyFromQuery({ input: 'Hi' }).messages, [{ role: 'user', content: 'Hi' }]);
  assert.deepEqual(lib.chatBodyFromQuery({ messages: '[{"role":"user","content":"Yo"}]' }).messages, [{ role: 'user', content: 'Yo' }]);
  const bare = await mf.dispatchFetch('https://api.test/v1/chat/completions');
  assert.equal(bare.status, 402, 'a bare GET gets the quote, like a bare POST');
  assert.ok(bare.headers.get('payment-required'));
  await bare.arrayBuffer();
  const get = await mf.dispatchFetch('https://api.test/v1/chat/completions?prompt=Hi&model=llama-3.3-70b');
  assert.equal(get.status, 402);
  const quote = await get.json();
  assert.equal(quote.accepts[0].amount, '10000');
  assert.equal(quote.resource.url, 'https://api.test/v1/chat/completions');
  const head = await mf.dispatchFetch('https://api.test/v1/chat/completions?prompt=Hi', { method: 'HEAD' });
  assert.equal(head.status, 402);
  await head.arrayBuffer();
  const bad = await mf.dispatchFetch('https://api.test/v1/chat/completions', { headers: { 'payment-signature': 'eyJmYWtlIjp0cnVlfQ' } });
  assert.equal(bad.status, 400, 'a paid GET without a prompt is refused before anything is forwarded');
  await bad.arrayBuffer();
});

test('/v1/models is free; OpenAPI declares the POST, the GET variant and the model list', async () => {
  const models = await (await mf.dispatchFetch('https://api.test/v1/models')).json();
  assert.equal(models.object, 'list');
  assert.equal(models.data[0].id, '@cf/meta/llama-4-scout-17b-16e-instruct');
  const api = await (await mf.dispatchFetch('https://api.test/openapi.json')).json();
  const post = api.paths['/v1/chat/completions'].post;
  assert.deepEqual(post['x-payment-info'].price, { mode: 'dynamic', currency: 'USD', min: '0.003', max: '0.01', amount: '0.003' });
  assert.deepEqual(post['x-payment-info'].protocols[0], { x402: {} });
  assert.ok(post.requestBody.content['application/json'].schema.properties.messages);
  const get = api.paths['/v1/chat/completions'].get;
  assert.deepEqual(get['x-payment-info'], post['x-payment-info']);
  assert.deepEqual(get.parameters.map((p) => [p.name, p.required]), [['prompt', true], ['system', false], ['model', false], ['max_tokens', false], ['temperature', false]]);
  assert.equal(get.responses['402'].description, 'Payment Required');
  assert.deepEqual(api.paths['/v1/models'].get.security, []);
});

test('an SDK\'s own key is not a payment: its empty probe gets the quote, not 400 (21 Nov 2026)', async () => {
  for (const headers of [{ authorization: 'Bearer sk-test' }, { 'x-api-key': 'sk-ant-test' }]) {
    const head = await mf.dispatchFetch('https://api.test/v1/chat/completions', { method: 'HEAD', headers });
    assert.equal(head.status, 402, `HEAD ${JSON.stringify(headers)}`);
    const post = await mf.dispatchFetch('https://api.test/v1/chat/completions', { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(post.status, 402, `POST {} ${JSON.stringify(headers)}`);
    await post.arrayBuffer();
  }
  // A real payment header still makes bad input a 400 before anything is forwarded.
  const paid = await mf.dispatchFetch('https://api.test/v1/chat/completions', { method: 'POST', headers: { 'payment-signature': 'e30=', 'content-type': 'application/json' }, body: '{}' });
  assert.equal(paid.status, 400);
  await paid.arrayBuffer();
});

test('retired paths with a successor redirect instead of answering 503 (21 Nov 2026)', async () => {
  for (const [from, to] of [['/base/gas', '/base-gas'], ['/base/tx?hash=0x1', '/base-tx?hash=0x1']]) {
    const res = await mf.dispatchFetch(`https://api.test${from}`, { redirect: 'manual' });
    assert.equal(res.status, 308, from);
    assert.equal(res.headers.get('location'), to);
    await res.arrayBuffer();
  }
});

test('HEAD on the chat front never forwards a payment or key: it is answered like an unpaid probe (21 Nov 2026)', async () => {
  for (const headers of [{ 'payment-signature': 'e30=' }, { authorization: 'Bearer adt_' + 'a'.repeat(43) }, { 'x-payment': 'e30=' }]) {
    const head = await mf.dispatchFetch('https://api.test/v1/chat/completions?prompt=hi&trial=1', { method: 'HEAD', headers });
    assert.equal(head.status, 402, JSON.stringify(headers));
  }
});


test('a long POSTed chat history travels as a held reference: the quote fits common clients and names the same resource each time (21 Nov 2026)', async () => {
  const messages = Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(200) + ' turn ' + i }));
  const quote = async () => {
    const res = await mf.dispatchFetch('https://api.test/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages }) });
    assert.equal(res.status, 402);
    let total = 0; res.headers.forEach((v, k) => { total += k.length + v.length + 4; });
    const url = JSON.parse(Buffer.from(res.headers.get('payment-required'), 'base64').toString()).resource.url;
    await res.arrayBuffer();
    return { total, url };
  };
  const a = await quote(), b = await quote();
  assert.ok(a.total < 16_000, `quote headers are ${a.total} bytes`);
  assert.match(a.url, /messages=%40sha256%3A[0-9a-f]{64}/);
  assert.equal(a.url, b.url, 'the unpaid quote and the paid retry name the same resource');
  // A hand-built GET with a reference that is not held is refused 400 only once a payment is attached; unpaid it is quoted.
  const handmade = await mf.dispatchFetch('https://api.test/ai/chat?messages=%40sha256%3A' + '0'.repeat(64));
  assert.equal(handmade.status, 402);
  await handmade.arrayBuffer();
});

test('a POST body over 2 MB is refused 413 before anything else runs (21 Nov 2026)', async () => {
  const res = await mf.dispatchFetch('https://api.test/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'x'.repeat(2_200_000) }) });
  assert.equal(res.status, 413);
  await res.arrayBuffer();
});
