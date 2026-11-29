// MeloTTS is retired (Workers AI, 20 Nov 2026): /dub, /voice/agent and the speech tools refuse fr, zh, ja and ko with
// a 422 that names en and es. The WAV helpers still run in unit tests (dead at runtime after the retirement).
const assert = require('node:assert/strict');
const { test, before } = require('node:test');
const { build } = require('esbuild');

let M, V, AI_TEXT, VOICES, VOICE_COUNT;
const load = async (entry) => {
  const b = await build({ entryPoints: [entry], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent', external: ['cloudflare:workers'] });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
before(async () => { M = await load('src/lib/melo.ts'); V = await load('src/routes/voice-plus.ts'); const at = await load('src/routes/ai-text.ts'); AI_TEXT = at.AI_TEXT; VOICES = at.SPEECH_VOICES; VOICE_COUNT = at.SPEECH_VOICE_COUNT; });

// A WAV as MeloTTS returned: RIFF, LIST chunk before data, 44.1 kHz mono 16-bit.
function wav(samples, rate = 44100, extra = true) {
  const list = extra ? Buffer.concat([Buffer.from('LIST'), Buffer.from([4, 0, 0, 0]), Buffer.from('INFO')]) : Buffer.alloc(0);
  const fmt = Buffer.alloc(24); fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(1, 10); fmt.writeUInt32LE(rate, 12); fmt.writeUInt32LE(rate * 2, 16); fmt.writeUInt16LE(2, 20); fmt.writeUInt16LE(16, 22);
  const data = Buffer.alloc(8 + samples.length * 2); data.write('data', 0); data.writeUInt32LE(samples.length * 2, 4); samples.forEach((s, i) => data.writeInt16LE(s, 8 + i * 2));
  const body = Buffer.concat([Buffer.from('WAVE'), fmt, list, data]);
  const head = Buffer.alloc(8); head.write('RIFF', 0); head.writeUInt32LE(body.length, 4);
  return new Uint8Array(Buffer.concat([head, body]));
}

test('wav: samples and rate are read past other chunks; anything else is a 502', () => {
  const { samples, rate } = M.wavSamples(wav([1, -2, 3, 32767, -32768]));
  assert.equal(rate, 44100);
  assert.deepEqual([...samples], [1, -2, 3, 32767, -32768]);
  assert.throws(() => M.wavSamples(new Uint8Array(Buffer.from('ID3' + 'x'.repeat(60)))), (e) => e.status === 502);
});

test('wav: 44.1 kHz to 16 kHz keeps the length in time and the level of a steady signal', () => {
  const second = new Int16Array(44100).fill(1000);
  const out = M.resample(second, 44100);
  assert.equal(out.length, 16000);
  assert.ok(out.every((s) => s === 1000));
  const low = new Int16Array(10);
  assert.equal(M.resample(low, 16000), low);
});

test('wav: parts join into one valid 16 kHz file with a pause between them', () => {
  const joined = M.joinWav([new Int16Array([5, 6]), new Int16Array([7])], 16000, 1);
  const back = M.wavSamples(joined);
  assert.equal(back.rate, 16000);
  assert.deepEqual([...back.samples], [5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7]);
  assert.equal(Buffer.from(joined).readUInt32LE(4), joined.length - 8);
});

test('dub target: en and es answer codes; retired fr/zh/ja/ko are a 422 naming en and es; other languages are a 400 naming them', () => {
  for (const [sent, code] of [['en', 'en'], ['es', 'es']]) assert.equal(V.dubTarget(sent), code);
  for (const retired of ['fr', 'FR', 'french', 'français', 'zh', 'mandarin', 'zh-cn', 'ja', 'jp', 'japanese', 'ko', 'kr', 'korean'])
    assert.throws(() => V.dubTarget(retired), (e) => e.status === 422 && /en or es/.test(e.message), retired);
  assert.throws(() => V.dubTarget('sv'), (e) => e.status === 400 && /en, es/.test(e.message));
  assert.throws(() => V.dubTarget('constructor'), (e) => e.status === 400);
});

test('speech tools: zh/ko are refused with a 422 that names the spoken languages; unknown languages are a 400; en and es still answer', async () => {
  const tool = (p) => AI_TEXT.find((e) => e.endpoint.path === p);
  const env = { AI: { run: async () => ({ audio: Buffer.from(wav(new Array(441).fill(100))).toString('base64') }) } };
  const q = (o) => (n) => o[n];
  for (const [lang, code] of [['zh', 'zh'], ['ko', 'ko']])
    await assert.rejects(tool('/ai/speech').run(env, q({ text: 'Bonjour.', lang })), (e) => e.status === 422 && e.message.includes(code) && /en, es, de, fr, nl, it, ja/.test(e.message));
  for (const p of ['/ai/speech', '/text-to-speech'])
    await assert.rejects(tool(p).run(env, q({ text: 'Hallo', lang: 'zh' })), (e) => e.status === 422 && /retired/.test(e.message));
  for (const p of ['/ai/speech', '/text-to-speech'])
    await assert.rejects(tool(p).run(env, q({ text: 'Hallo', lang: 'sv' })), (e) => e.status === 400 && /en, es/.test(e.message));
  const ok = await tool('/ai/speech').run(env, q({ text: 'Hello.', lang: 'en' }));
  assert.equal(ok.lang, 'en');
  for (const p of ['/ai/speech', '/text-to-speech'])
    assert.deepEqual(tool(p).endpoint.params.lang.enum, ['en', 'es', 'de', 'fr', 'nl', 'it', 'ja']);
});

test('voice agent: fr/zh/ja/ko are refused before any model call, unknown languages are a 400', async () => {
  const q = (o) => (n) => o[n];
  const e = { AI: { run: async () => { throw new Error('model must not run'); } } };
  const tool = V.VOICE_PLUS.find((t) => t.endpoint.path === '/voice/agent');
  for (const lang of ['fr', 'ja', 'ko', 'zh'])
    await assert.rejects(tool.run(e, q({ text: 'hi', lang })), (err) => err.status === 422 && /en or es/.test(err.message));
  await assert.rejects(tool.run(e, q({ text: 'hi', lang: 'sv' })), (err) => err.status === 400);
});

test('hosted voices in de, fr, nl, it and ja go to Deepgram only when the key exists, with the format parameters and the voice in the model name', async () => {
  const tool = (p) => AI_TEXT.find((e) => e.endpoint.path === p);
  const q = (o) => (n) => o[n];
  const real = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push({ url: String(url), init }); return new Response(new Uint8Array([0xff, 0xfb, 0x90, 0x00, 1, 2, 3, 4]), { status: 200 }); };
  try {
    // No key: a 503 that names the cause, before any request leaves.
    for (const lang of ['de', 'fr', 'nl', 'it', 'ja'])
      await assert.rejects(tool('/ai/speech').run({}, q({ text: 'Hallo.', lang })), (e) => e.status === 503 && /not switched on/.test(e.message), lang);
    assert.equal(seen.length, 0);
    const env = { DEEPGRAM_API_KEY: 'dg_test_key' };
    const cases = [['de', 'julius'], ['fr', 'agathe'], ['nl', 'rhea'], ['it', 'livia'], ['ja', 'izanami']];
    for (const [lang, voice] of cases) {
      seen.length = 0;
      const out = await tool('/ai/speech').run(env, q({ text: 'Guten Tag.', lang }));
      assert.equal(out.lang, lang); assert.equal(out.voice, voice); assert.equal(out.contentType, 'audio/mpeg');
      assert.equal(seen.length, 1);
      const u = new URL(seen[0].url);
      assert.equal(u.origin + u.pathname, 'https://api.deepgram.com/v1/speak');
      assert.equal(u.searchParams.get('model'), `aura-2-${voice}-${lang}`);
      assert.equal(u.searchParams.get('encoding'), 'mp3');
      assert.equal(seen[0].init.headers.authorization, 'Token dg_test_key');
      assert.deepEqual(JSON.parse(seen[0].init.body), { text: 'Guten Tag.' });
    }
    // A named voice, a regional tag and a language name are read; a voice of another language is a 400.
    seen.length = 0;
    const named = await tool('/ai/speech').run(env, q({ text: 'Bonjour.', lang: 'fr-FR', voice: 'hector' }));
    assert.equal(named.voice, 'hector');
    assert.equal(new URL(seen[0].url).searchParams.get('model'), 'aura-2-hector-fr');
    assert.equal((await tool('/ai/speech').run(env, q({ text: 'Ciao.', lang: 'Italian' }))).lang, 'it');
    await assert.rejects(tool('/ai/speech').run(env, q({ text: 'Bonjour.', lang: 'fr', voice: 'julius' })), (e) => e.status === 400 && /voice must be one of the fr voices/.test(e.message));
    // Long text: parts are spoken separately and joined into one MP3.
    seen.length = 0;
    const long = await tool('/text-to-speech').run(env, q({ text: ('Das ist ein Satz. ').repeat(100), lang: 'de' }));
    assert.ok(seen.length >= 2 && long.parts === seen.length);
    // A failing upstream is a 502 (an error answer is never charged) and the key never appears in it.
    globalThis.fetch = async () => new Response('no', { status: 500 });
    await assert.rejects(tool('/ai/speech').run(env, q({ text: 'Hallo.', lang: 'de' })), (e) => e.status === 502 && !/dg_test_key/.test(e.message));
  } finally { globalThis.fetch = real; }
});

test('hosted voices: 89 in seven languages; es is the ten Workers AI voices plus the seven Deepgram-only ones', () => {
  assert.equal(VOICE_COUNT, 89);
  assert.equal(VOICES.en.length, 40);
  assert.deepEqual(VOICES.es.slice(0, 10), ['sirio', 'nestor', 'carina', 'celeste', 'alvaro', 'diana', 'aquila', 'selena', 'estrella', 'javier']);
  assert.deepEqual(VOICES.es.slice(10), ['agustina', 'antonia', 'gloria', 'luciano', 'olivia', 'silvia', 'valerio']);
  for (const [lang, n] of [['de', 7], ['fr', 2], ['nl', 9], ['it', 9], ['ja', 5]]) assert.equal(VOICES[lang].length, n, lang);
});

test('the seven extra Spanish voices ride the Deepgram route; the ten Workers AI es voices still run there, key or not', async () => {
  const tool = (p) => AI_TEXT.find((e) => e.endpoint.path === p);
  const q = (o) => (n) => o[n];
  const real = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push({ url: String(url), init }); return new Response(new Uint8Array([0xff, 0xfb, 0x90, 0x00, 1, 2, 3, 4]), { status: 200 }); };
  try {
    const env = { DEEPGRAM_API_KEY: 'dg_test_key' };
    for (const voice of ['agustina', 'antonia', 'gloria', 'luciano', 'olivia', 'silvia', 'valerio']) {
      seen.length = 0;
      const out = await tool('/ai/speech').run(env, q({ text: 'Hola.', lang: 'es', voice }));
      assert.equal(out.voice, voice);
      assert.equal(out.lang, 'es');
      assert.equal(seen.length, 1);
      const u = new URL(seen[0].url);
      assert.equal(u.origin + u.pathname, 'https://api.deepgram.com/v1/speak');
      assert.equal(u.searchParams.get('model'), `aura-2-${voice}-es`);
      // Without the key the same request is a 503 that names the cause, like the five languages.
      await assert.rejects(tool('/ai/speech').run({}, q({ text: 'Hola.', lang: 'es', voice })), (e) => e.status === 503 && /not switched on/.test(e.message), voice);
    }
    // A Spanish voice Workers AI accepts still goes through Workers AI and works without the Deepgram key.
    seen.length = 0;
    const ai = { run: async () => ({ audio: Buffer.from(wav(new Array(441).fill(100))).toString('base64') }) };
    const kept = await tool('/ai/speech').run({ AI: ai }, q({ text: 'Hola.', lang: 'es', voice: 'alvaro' }));
    assert.equal(kept.voice, 'alvaro');
    assert.equal(seen.length, 0);
    assert.equal((await tool('/ai/speech').run({ AI: ai }, q({ text: 'Hola.', lang: 'es' }))).voice, 'aquila');
  } finally { globalThis.fetch = real; }
});

test('one upstream failure is retried, a persistent one is still a 502 and no part is fetched more than twice', async () => {
  // Money safety (owner, 29 Nov 2026): a long call speaks up to five parts side by side and each part is billed
  // by the voice service the moment it runs. One transient failure used to reject the whole call, throwing away
  // the parts we had already paid for while charging nobody. speakOnce now retries once on an upstream failure.
  const tool = (p) => AI_TEXT.find((e) => e.endpoint.path === p);
  const q = (o) => (n) => o[n];
  const real = globalThis.fetch;
  const long = 'Das ist ein Satz. '.repeat(100); // several parts on /text-to-speech (1,900 characters)
  try {
    // A single dropped connection, then answers: the call succeeds and every part was fetched at most twice.
    let calls = 0;
    globalThis.fetch = async (url, init) => { calls++; if (calls === 2) throw new TypeError('fetch failed'); return new Response(new Uint8Array([0xff, 0xfb, 0x90, 0x00, 1, 2, 3, 4]), { status: 200 }); };
    const out = await tool('/text-to-speech').run({ DEEPGRAM_API_KEY: 'k' }, q({ text: long, lang: 'de' }));
    assert.ok(out.bytes > 0);
    const parts = out.parts;
    assert.ok(calls <= parts * 2, `each part fetched at most twice: ${calls} fetches for ${parts} parts`);
    // A persistent 5xx: 502 (the contract buyers read), nothing charged. Promise.all rejects on the first
    // part's second failure, so the count races the other parts' retries: each part retries at most once and
    // at least one retry proves itself here.
    let calls2 = 0;
    globalThis.fetch = async () => { calls2++; return new Response('no', { status: 500 }); };
    await assert.rejects(tool('/text-to-speech').run({ DEEPGRAM_API_KEY: 'k' }, q({ text: long, lang: 'de' })), (e) => e.status === 502 && /voice service answered 500/.test(e.message));
    assert.ok(calls2 > parts && calls2 <= parts * 2, `a persistent 5xx retries each part at most once: ${calls2} fetches for ${parts} parts`);
    // A definitive answer is not retried: a 4xx from the service fails each part at once.
    let calls3 = 0;
    globalThis.fetch = async () => { calls3++; return new Response('bad', { status: 400 }); };
    await assert.rejects(tool('/text-to-speech').run({ DEEPGRAM_API_KEY: 'k' }, q({ text: long, lang: 'de' })), (e) => e.status === 502 && /voice service answered 400/.test(e.message));
    assert.equal(calls3, parts, `a 4xx is not retried: ${calls3} fetches for ${parts} parts`);
    // Without the key the 503 is definitive too: no retry, and no request leaves.
    let calls4 = 0;
    globalThis.fetch = async () => { calls4++; return new Response('', { status: 200 }); };
    await assert.rejects(tool('/text-to-speech').run({}, q({ text: long, lang: 'de' })), (e) => e.status === 503 && /not switched on/.test(e.message));
    assert.equal(calls4, 0, 'no key: no upstream call at all');
  } finally { globalThis.fetch = real; }
});
