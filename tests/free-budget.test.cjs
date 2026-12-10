// One budget for all free server work together (lib/free-budget.ts, 21 Nov 2026): $5 a month whatever the traffic.
// These tests prove the cap on the real counting code over an in-memory Durable Object transaction mock:
//   - 10,000,000 logical free requests never spend more than the day's budget, and exactly floor(budget / unit cost)
//     are admitted; a zero-cost kind stops at the item ceiling;
//   - a refused request writes nothing; a failed item's charge comes back; another day's charge is never touched;
//   - the free-call counters charge the budget in the same transaction, and the free offers in lib/daily-cap.ts and
//     unpaid AI calls are refused like a used-up allowance (never a 5xx) when it is spent;
//   - tool pages carry the paid line only when card payments are ready.
// Nothing leaves this process.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');

const stubWorkers = { name: 'stubs', setup(p) {
  p.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: 'cloudflare:workers', namespace: 'stub' }));
  p.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }\nexport class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', loader: 'js' }));
  p.onResolve({ filter: /^url$/ }, () => ({ path: 'node:url', external: true }));
} };
const cache = new Map();
/** Several source files as ONE bundle, so they share one copy of the request trace. */
async function load(...files) {
  const id = files.join('|');
  if (cache.has(id)) return cache.get(id);
  const b = await build({ stdin: { contents: files.map((f) => `export * from './${f}';`).join('\n'), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent', plugins: [stubWorkers] });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', b.outputFiles[0].text)(m, m.exports, require);
  cache.set(id, m.exports);
  return m.exports;
}

/**
 * Durable Object storage in memory: transactions run one after another, as in the object. Reads and writes resolve at
 * once (no extra tick) so ten million takes finish in seconds; `writes` counts every put.
 */
function memoryStorage() {
  const data = new Map();
  const stats = { writes: 0 };
  const txn = { get: (k) => Promise.resolve(data.has(k) ? structuredClone(data.get(k)) : undefined), put: (k, v) => { stats.writes++; data.set(k, structuredClone(v)); return Promise.resolve(); } };
  let queue = Promise.resolve();
  return { data, stats, transaction(cb) { const run = queue.then(() => cb(txn)); queue = run.catch(() => {}); return run; } };
}
const DAY = '2026-11-21';
const BUDGET = ['src/lib/free-budget.ts'];

test('the numbers: $5 a month, a thirtieth of it a day, one exported table of worst-case costs', async () => {
  const fb = await load(...BUDGET);
  assert.equal(fb.FREE_BUDGET_USD_PER_MONTH, 5);
  assert.equal(fb.FREE_BUDGET_NANO_PER_DAY, 166_666_666);
  assert.ok(fb.FREE_BUDGET_NANO_PER_DAY * 30 <= 5 * fb.NANO_PER_USD, 'thirty full days never pass $5');
  // Model prices written in the table: Aura-2 $0.030 per 1,000 characters, Whisper large-v3-turbo $0.000513 a minute.
  assert.equal(fb.FREE_COST_NANO['voice-test-speech'] * 1000, 0.030 * fb.NANO_PER_USD);
  assert.equal(fb.FREE_COST_NANO['voice-test-transcribe'], 0.000513 * fb.NANO_PER_USD);
  assert.equal(fb.FREE_COST_NANO['voice-trial-transcribe'], 0.000513 * fb.NANO_PER_USD);
  // Requests-only work costs 0 here and is bounded by the item ceiling instead.
  for (const k of ['free-call', 'pdf-try', 'pdf-try-upload', 'lexglyph-search', 'payee-claim']) assert.equal(fb.FREE_COST_NANO[k], 0, k);
  for (const [k, v] of Object.entries(fb.FREE_COST_NANO)) assert.ok(Number.isSafeInteger(v) && v >= 0, k);
  assert.equal(fb.costOf('nope', 1), null);
  assert.equal(fb.costOf('voice-test-speech', -1), null);
  assert.equal(fb.costOf('voice-test-speech', Number.NaN), null);
  assert.equal(fb.costOf('voice-test-transcribe', 0.2), 513_000, 'a part of a unit is charged as a whole unit');
});

/**
 * Runs the ten-million loop in a worker thread over the real bundled counting code: node:test runs every test inside
 * an async context, which makes each of the 30 million awaits many times slower, so the same loop there takes minutes.
 * The worker uses a lean store: requests are awaited one after another (so they are serial, as in the object) and
 * reads and writes answer at once. It reports after every chunk of 1,000,000.
 */
async function tenMillionInWorker(kind, units) {
  const { Worker } = require('node:worker_threads');
  const b = await build({ entryPoints: ['src/lib/free-budget.ts'], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent', plugins: [stubWorkers] });
  const code = `
    const { parentPort, workerData } = require('node:worker_threads');
    const m = { exports: {} };
    new Function('module', 'exports', 'require', workerData.bundle)(m, m.exports, require);
    const fb = m.exports;
    const data = new Map(); let writes = 0;
    const txn = { get: (k) => data.get(k), put: (k, v) => { writes++; data.set(k, { ...v }); } };
    const storage = { transaction: (cb) => cb(txn) };
    (async () => {
      let admitted = 0;
      for (let done = 0; done < 10000000; done += 1000000) {
        for (let i = 0; i < 1000000; i++) if (await fb.takeFreeBudgetIn(storage, workerData.day, workerData.kind, workerData.units)) admitted++;
        parentPort.postMessage({ chunk: done + 1000000, spent: (await fb.readFreeBudget(storage, workerData.day)).nano });
      }
      parentPort.postMessage({ done: true, admitted, writes, records: data.size, record: await fb.readFreeBudget(storage, workerData.day) });
    })();`;
  return new Promise((resolve, reject) => {
    const chunks = [];
    const w = new Worker(code, { eval: true, workerData: { bundle: b.outputFiles[0].text, day: DAY, kind, units } });
    w.on('message', (m) => { if (m.done) { resolve({ ...m, chunks }); w.terminate(); } else chunks.push(m); });
    w.on('error', reject);
  });
}

test('10,000,000 free requests: the day never spends more than its budget, and floor(budget / unit cost) are admitted', async () => {
  const fb = await load(...BUDGET);
  const unit = fb.FREE_COST_NANO['voice-test-transcribe'];
  const expected = Math.floor(fb.FREE_BUDGET_NANO_PER_DAY / unit);
  assert.equal(expected, 324);
  assert.ok(expected < fb.FREE_ITEMS_PER_DAY, 'the dollar budget, not the item ceiling, is what binds here');
  const run = await tenMillionInWorker('voice-test-transcribe', 1);
  assert.equal(run.chunks.length, 10);
  for (const c of run.chunks) assert.ok(c.spent <= fb.FREE_BUDGET_NANO_PER_DAY, `spend ${c.spent} passed the budget after ${c.chunk} requests`);
  assert.equal(run.admitted, expected);
  assert.equal(run.record.items, expected);
  assert.equal(run.record.nano, expected * unit);
  assert.ok(run.record.nano * 30 <= 5 * fb.NANO_PER_USD, 'a month of such days stays within $5');
  // No write for a refused request: one write per admitted request and none for the other 9,999,676.
  assert.equal(run.writes, expected);
  assert.equal(run.records, 1, 'one record, no per-user records');
});

test('a burst of 20,000 parallel requests through the serial object admits exactly floor(budget / unit cost)', async () => {
  const fb = await load(...BUDGET);
  const storage = memoryStorage();
  const unit = fb.FREE_COST_NANO['voice-test-speech'] * 100;
  const answers = await Promise.all(Array.from({ length: 20_000 }, () => fb.takeFreeBudgetIn(storage, DAY, 'voice-test-speech', 100)));
  const expected = Math.floor(fb.FREE_BUDGET_NANO_PER_DAY / unit);
  assert.equal(answers.filter(Boolean).length, expected);
  assert.equal(storage.stats.writes, expected);
  assert.ok((await fb.readFreeBudget(storage, DAY)).nano <= fb.FREE_BUDGET_NANO_PER_DAY);
});

test('a zero-cost kind stops at the item ceiling; a mix of kinds shares one budget; a new day starts from nothing', async () => {
  const fb = await load(...BUDGET);
  const storage = memoryStorage();
  let admitted = 0;
  for (let i = 0; i < 5_000; i++) if (await fb.takeFreeBudgetIn(storage, DAY, 'free-call', 1)) admitted++;
  assert.equal(admitted, fb.FREE_ITEMS_PER_DAY);
  assert.equal((await fb.readFreeBudget(storage, DAY)).nano, 0);
  assert.equal(storage.stats.writes, fb.FREE_ITEMS_PER_DAY);

  // A mix: whatever the order, the day's spend never passes the budget.
  const mixed = memoryStorage();
  const kinds = [['voice-test-speech', 100], ['ai-unpaid', 1], ['voice-trial-transcribe', 30], ['browser-unpaid', 1], ['free-call', 1]];
  for (let i = 0; i < 20_000; i++) { const [k, u] = kinds[i % kinds.length]; await fb.takeFreeBudgetIn(mixed, DAY, k, u); }
  const day = await fb.readFreeBudget(mixed, DAY);
  assert.ok(day.nano <= fb.FREE_BUDGET_NANO_PER_DAY && day.items <= fb.FREE_ITEMS_PER_DAY);
  // The next day is a fresh record in the same key.
  assert.equal(await fb.takeFreeBudgetIn(mixed, '2026-11-22', 'ai-unpaid', 1), true);
  assert.deepEqual(await fb.readFreeBudget(mixed, '2026-11-22'), { day: '2026-11-22', nano: fb.FREE_COST_NANO['ai-unpaid'], items: 1 });
  assert.equal(mixed.data.size, 1);
  // A charge that is not valid is refused and writes nothing.
  const before = mixed.stats.writes;
  assert.equal(await fb.takeFreeBudgetIn(mixed, '2026-11-22', 'unknown-kind', 1), false);
  assert.equal(await fb.takeFreeBudgetIn(mixed, '2026-11-22', 'ai-unpaid', -3), false);
  assert.equal(await fb.takeFreeBudgetIn(mixed, 'today', 'ai-unpaid', 1), false);
  assert.equal(mixed.stats.writes, before);
});

test('refunds: a failed item gives its charge back, never below zero, and never into another day', async () => {
  const fb = await load(...BUDGET);
  const storage = memoryStorage();
  const unit = fb.FREE_COST_NANO['voice-test-speech'] * 100;
  const fits = Math.floor(fb.FREE_BUDGET_NANO_PER_DAY / unit);
  for (let i = 0; i < fits; i++) assert.equal(await fb.takeFreeBudgetIn(storage, DAY, 'voice-test-speech', 100), true);
  const writes = storage.stats.writes;
  assert.equal(await fb.takeFreeBudgetIn(storage, DAY, 'voice-test-speech', 100), false, 'full');
  assert.equal(storage.stats.writes, writes, 'the refused request wrote nothing');
  await fb.giveBackFreeBudgetIn(storage, DAY, 'voice-test-speech', 100);
  assert.deepEqual(await fb.readFreeBudget(storage, DAY), { day: DAY, nano: (fits - 1) * unit, items: fits - 1 });
  assert.equal(await fb.takeFreeBudgetIn(storage, DAY, 'voice-test-speech', 100), true, 'the refund made room for exactly one');
  assert.equal(await fb.takeFreeBudgetIn(storage, DAY, 'voice-test-speech', 100), false);
  // A refund for yesterday does not touch today.
  await fb.giveBackFreeBudgetIn(storage, '2026-11-20', 'voice-test-speech', 100);
  assert.equal((await fb.readFreeBudget(storage, DAY)).items, fits);
  // Never below zero.
  const empty = memoryStorage();
  await fb.giveBackFreeBudgetIn(empty, DAY, 'ai-unpaid', 1);
  assert.equal(empty.stats.writes, 0);
  await fb.takeFreeBudgetIn(empty, DAY, 'free-call', 1);
  await fb.giveBackFreeBudgetIn(empty, DAY, 'ai-unpaid', 1);
  assert.deepEqual(await fb.readFreeBudget(empty, DAY), { day: DAY, nano: 0, items: 0 });
});

test('the free-call counters charge the budget in the same transaction; a spent budget answers "used up" and writes nothing', async () => {
  const free = await load('src/lib/free-calls.ts');
  const fb = await load(...BUDGET);
  const storage = memoryStorage();
  assert.equal(await free.takeFreeCall(storage, 'caller-a', DAY), free.FREE_CALLS_PER_CALLER - 1);
  assert.deepEqual(storage.data.get(fb.FREE_BUDGET_KEY), { day: DAY, nano: 0, items: 1 });
  await free.refundFreeCall(storage, 'caller-a', DAY);
  assert.deepEqual(storage.data.get(fb.FREE_BUDGET_KEY), { day: DAY, nano: 0, items: 0 });
  // A voice key's charge, under a counter name that carries the day.
  const speech = { kind: 'voice-test-speech', units: 100 };
  assert.notEqual(await free.takeFreeCall(storage, 'voicetest:k', `voicetest:${DAY}`, 25, speech), null);
  assert.equal(storage.data.get(fb.FREE_BUDGET_KEY).nano, 3_000_000);
  await free.refundFreeCall(storage, 'voicetest:k', `voicetest:${DAY}`, speech);
  assert.equal(storage.data.get(fb.FREE_BUDGET_KEY).nano, 0);
  // The issue gate charges nothing.
  await free.takeFreeCall(storage, `issue:x:${DAY}:c`, `issue:x:${DAY}`, 3, null);
  assert.equal(storage.data.get(fb.FREE_BUDGET_KEY).items, 0);

  // Spent: every counter answers as when its allowance is used up, and nothing at all is written.
  storage.data.set(fb.FREE_BUDGET_KEY, { day: DAY, nano: fb.FREE_BUDGET_NANO_PER_DAY, items: fb.FREE_ITEMS_PER_DAY });
  const writes = storage.stats.writes;
  assert.equal(await free.takeFreeCall(storage, 'caller-b', DAY), null);
  assert.equal(await free.takeDailyCall(storage, 'caller-b', DAY, 5, 5000), null);
  assert.equal((await free.takeSessionFreeCall(storage, 'session-1', 'address-1', DAY)).left, null);
  assert.equal(await free.takeFreeCall(storage, 'voicetest:k2', `voicetest:${DAY}`, 25, speech), null);
  assert.equal(storage.stats.writes, writes);
  assert.equal(storage.data.has('free:caller:caller-b'), false);
  // The issue gate still works: it runs nothing.
  assert.notEqual(await free.takeFreeCall(storage, `issue:x:${DAY}:d`, `issue:x:${DAY}`, 3, null), null);
});

test('takeFreeBudget: no counter binding goes on, a broken counter refuses (fails closed), a working one counts', async () => {
  const fb = await load(...BUDGET);
  const quiet = console.error; console.error = () => {};
  try {
    assert.equal(await fb.takeFreeBudget({}, 'pdf-try'), true);
    const broken = { idFromName: (n) => n, get: () => ({ freeBudgetTake: async () => { throw new Error('down'); } }) };
    assert.equal(await fb.takeFreeBudget({ METRICS: broken }, 'pdf-try'), false);
  } finally { console.error = quiet; }
  const storage = memoryStorage();
  const names = [];
  const METRICS = { idFromName: (n) => { names.push(n); return n; }, get: () => ({ freeBudgetTake: (d, k, u) => fb.takeFreeBudgetIn(storage, d, k, u), freeBudgetGiveBack: (d, k, u) => fb.giveBackFreeBudgetIn(storage, d, k, u) }) };
  assert.equal(await fb.takeFreeBudget({ METRICS }, 'ai-unpaid'), true);
  assert.equal((await fb.readFreeBudget(storage, fb.utcDay())).nano, fb.FREE_COST_NANO['ai-unpaid']);
  await fb.giveBackFreeBudget({ METRICS }, 'ai-unpaid');
  assert.equal((await fb.readFreeBudget(storage, fb.utcDay())).nano, 0);
  assert.ok(names.every((n) => n === 'credits'), 'the budget lives in the "credits" instance, with the free-call counters');
});

test('the free offers and unpaid AI calls are refused like a used-up allowance (429, never a 5xx) once the day is spent', async () => {
  const { takeDailyBudget, refundDailyBudget, runAi, withRequestTrace, markUnpaidCall, forgetSwitches, takeFreeBudgetIn, readFreeBudget, utcDay, FREE_BUDGET_NANO_PER_DAY, FREE_ITEMS_PER_DAY, FREE_COST_NANO, FREE_BUDGET_KEY } =
    await load('src/lib/daily-cap.ts', 'src/lib/ai.ts', 'src/lib/funnel.ts', 'src/lib/unpaid-call.ts', 'src/lib/switches.ts', 'src/lib/free-budget.ts');
  forgetSwitches?.();
  const storage = memoryStorage();
  const kvData = new Map();
  const TRIALS = { get: async (k) => (kvData.has(k) ? kvData.get(k) : null), put: async (k, v) => { kvData.set(k, String(v)); }, delete: async (k) => { kvData.delete(k); } };
  const capacity = await load('src/lib/capacity-count.ts');
  const { giveBackFreeBudgetIn } = await load('src/lib/free-budget.ts');
  const stub = {
    freeBudgetTake: (d, k, u) => takeFreeBudgetIn(storage, d, k, u),
    freeBudgetGiveBack: (d, k, u) => giveBackFreeBudgetIn(storage, d, k, u),
    capacityTake: (kind, day, cap, unpaidCap) => capacity.takeCapacity(storage, kind, day, cap, unpaidCap),
    capacityGiveBack: (kind, day, unpaid) => capacity.giveBackCapacity(storage, kind, day, unpaid),
  };
  const env = { TRIALS, METRICS: { idFromName: (n) => n, get: () => stub }, AI: { run: async () => ({ ok: true }) } };
  const today = utcDay();
  // The PDF try charges a request-only item and gives it back with its slot.
  const slot = await takeDailyBudget(env, 'pdftry', undefined, 150, 'free PDF try');
  assert.equal((await readFreeBudget(storage, today)).items, 1);
  await slot.giveBack();
  assert.equal((await readFreeBudget(storage, today)).items, 0);
  // An unpaid AI call charges its worst case; a paid one charges nothing.
  await withRequestTrace({}, '/x', null, () => {}, async () => { markUnpaidCall(); return runAi(env, '@cf/x', {}); });
  assert.equal((await readFreeBudget(storage, today)).nano, FREE_COST_NANO['ai-unpaid']);
  await withRequestTrace({}, '/x', null, () => {}, async () => runAi(env, '@cf/x', {}));
  assert.equal((await readFreeBudget(storage, today)).nano, FREE_COST_NANO['ai-unpaid']);

  // The day's items spent: the offer (requests only, $0) is refused with 429 FREE_BUDGET; its KV slot is given back.
  storage.data.set(FREE_BUDGET_KEY, { day: today, nano: 0, items: FREE_ITEMS_PER_DAY });
  const kvBefore = kvData.get(`cap:lexglyph:${today}`) ?? null;
  await assert.rejects(() => takeDailyBudget(env, 'lexglyph', undefined, 500, 'LexGlyph'), (e) => e.status === 429 && e.code === 'FREE_BUDGET');
  assert.equal(Number(kvData.get(`cap:lexglyph:${today}`) ?? 0), Number(kvBefore ?? 0));
  // The day's dollars spent: a $0 item still fits under the item ceiling, an unpaid AI call does not.
  storage.data.set(FREE_BUDGET_KEY, { day: today, nano: FREE_BUDGET_NANO_PER_DAY, items: 0 });
  await (await takeDailyBudget(env, 'lexglyph', undefined, 500, 'LexGlyph')).giveBack();
  const aiRow = () => storage.data.get('capacity:ai');
  const usedBefore = aiRow().used;
  await assert.rejects(() => withRequestTrace({}, '/x', null, () => {}, async () => { markUnpaidCall(); return runAi(env, '@cf/x', {}); }), (e) => e.status === 429 && e.code === 'FREE_BUDGET');
  assert.equal(aiRow().used, usedBefore, 'a refused unpaid call takes no AI slot');
  // A paid call is never refused by the free budget.
  assert.deepEqual(await withRequestTrace({}, '/x', null, () => {}, async () => runAi(env, '@cf/x', {})), { ok: true });
  await refundDailyBudget(env, 'pdftry');
});

test('tool pages: the paid line sits right under the heading only when card payments are ready; titles stay the same', async () => {
  const { toolDocPage, TOOL_PAGE_PAID_LINE } = await load('src/lib/tool-pages.ts');
  const { ENDPOINTS } = await load('src/endpoints.ts');
  assert.equal(TOOL_PAGE_PAID_LINE, 'No account. Pay by card from $1, or $3 a month for 3,000 credits that carry over. Your key appears right after payment.');
  for (const path of ['/weather', '/pdf/text', '/vat/validate', '/ai/chat']) {
    const e = ENDPOINTS.find((x) => x.path === path);
    const ready = toolDocPage(e, 'https://x.test', false, undefined, undefined, 'Brand', true);
    const notReady = toolDocPage(e, 'https://x.test', false, undefined, undefined, 'Brand', false);
    assert.equal((ready.match(/data-ev="toolpage_buy"/g) ?? []).length, 1, path);
    // 10 Dec 2026: the main button opens the $1 pack's checkout with this request attached, not /credits.
    assert.match(ready, /<a class="btn primary" href="https:\/\/buy\.stripe\.com\/[^"?]+\?client_reference_id=tool_[^"]+" data-ev="toolpage_buy">Get a key by card: \$1 = [0-9,]+ calls<\/a>/);
    assert.ok(ready.includes(TOOL_PAGE_PAID_LINE), path);
    assert.ok(ready.indexOf('data-ev="toolpage_buy"') > ready.indexOf('<h1>') && ready.indexOf('data-ev="toolpage_buy"') < ready.indexOf('<p class="meta">'), `${path}: above the price line, under the heading`);
    assert.ok(!notReady.includes('toolpage_buy') && !notReady.includes(TOOL_PAGE_PAID_LINE), path);
    // The head is unchanged: same title and description.
    const head = (html) => html.slice(0, html.indexOf('</head>'));
    assert.equal(head(ready), head(notReady), path);
    // Links to /credits: unchanged by the line (its buttons go straight to checkout).
    const count = (html, re) => (html.match(re) ?? []).length;
    assert.equal(count(ready, /href="\/credits\?back=/g), count(notReady, /href="\/credits\?back=/g), path);
    // 10 Dec 2026: two more buttons: the key and the first monthly plan, which carries this request so the buyer comes back to it.
    assert.equal(count(ready, /class="btn/g), count(notReady, /class="btn/g) + 2, path);
    assert.match(ready, /<a class="btn" href="https:\/\/buy\.stripe\.com\/[^"?]+\?client_reference_id=tool_[^"]+" data-ev="plan_click">\$3 a month plan<\/a>/, path);
  }
});

test('the GlyphTools catalogue opens the $1 pack checkout and offers the plan when card payments are ready (10 Dec 2026)', async () => {
  const { toolIndexPage } = await load('src/lib/tool-pages.ts');
  const { ENDPOINTS } = await load('src/endpoints.ts');
  const groups = [{ name: 'Everyday data', tools: ENDPOINTS.filter((e) => e.path === '/weather') }];
  const ready = toolIndexPage('https://x.test', groups, 'GlyphTools', true);
  const notReady = toolIndexPage('https://x.test', groups, 'GlyphTools', false);
  assert.match(ready, /<a class="btn primary" href="https:\/\/buy\.stripe\.com\/[^"?]+\?client_reference_id=page_L3Rvb2xz" data-ev="pack_click">Get a key: \$1 by card<\/a>/);
  assert.match(ready, /<a class="btn" href="https:\/\/buy\.stripe\.com\/[^"?]+\?client_reference_id=page_L3Rvb2xz" data-ev="plan_click">\$3 a month plan<\/a>/);
  assert.ok(notReady.includes('<a class="btn primary" href="/credits">Get a key from $1</a>'));
  assert.ok(!notReady.includes('buy.stripe.com'));
});

test('the tool page key button says how many calls of this tool $1 buys (10 Dec 2026)', async () => {
  const { toolDocPage } = await load('src/lib/tool-pages.ts');
  const { ENDPOINTS } = await load('src/endpoints.ts');
  const { keyOfferNumbers } = await load('src/lib/key-prices.ts');
  for (const path of ['/weather', '/pdf/text', '/ai/chat']) {
    const e = ENDPOINTS.find((x) => x.path === path);
    const price = keyOfferNumbers(e.path, e.price)?.price ?? e.price;
    const calls = Math.floor(1000 / Math.round(Number(price.slice(1)) * 1000)).toLocaleString('en-US');
    const html = toolDocPage(e, 'https://x.test', false, undefined, undefined, 'Brand', true);
    assert.ok(html.includes(`>Get a key by card: $1 = ${calls} calls</a>`), `${path}: $1 = ${calls} calls at ${price}`);
  }
});
