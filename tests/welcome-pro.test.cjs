const assert = require('node:assert/strict');
const Module = require('node:module');
const vm = require('node:vm');
const { before, test } = require('node:test');
const esbuild = require('esbuild');

// "Welcome to Pro" (21 Nov 2026): the page a voice plan buyer lands on after paying at /credits/claim?for=voice.
// It celebrates, lists what the plan can do now with links that carry the code only in the URL fragment, shows hours
// or pages instead of credits, folds the code away, and never shows a "Details:" line.
async function load(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const m = new Module(entry, module); m.filename = entry; m.paths = Module._nodeModulePaths(process.cwd());
  m._compile(result.outputFiles[0].text, entry); return m.exports;
}
let credits, routes, voice, studio, Hono;
before(async () => {
  credits = await load(require.resolve('../src/lib/credits.ts'));
  routes = await load(require.resolve('../src/lib/credit-routes.ts'));
  voice = await load(require.resolve('../src/lib/voice-pro.ts'));
  studio = await load(require.resolve('../src/lib/studio-voices.ts'));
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
  } };
}
function metricsFor(store) {
  const stub = {
    issueCredits: (g) => credits.issueCredits(store, g),
    creditBalance: (h) => credits.creditBalance(store, h),
  };
  return { idFromName: () => 'credits', get: () => stub };
}
function app(env) {
  const a = new Hono();
  a.route('/', routes.credits);
  return (path, accept) => a.fetch(new Request(`https://glyphcall.test${path}`, { headers: { accept } }), env, { waitUntil() {} });
}

const SUB = 'sub_1QwelcomePLAN01', INV = 'in_1QwelcomeFIRST1';
const PERIOD_END = Date.UTC(2026, 11, 21) / 1000; // 21 December 2026
const plan = (usdCents, credits) => ({ mode: 'subscription', status: 'complete', payment_status: 'paid', currency: 'usd', amount_total: usdCents, metadata: { adt_credits: String(credits) }, subscription: SUB, invoice: INV });
const pack = { mode: 'payment', status: 'complete', payment_status: 'paid', currency: 'usd', amount_total: 100, metadata: { adt_credits: '1000' } };
/** Stripe: the checkout session, and the subscription with its current period end (newer API: on the items). */
const stripe = (session, periodEnd = PERIOD_END) => async (url) => {
  const u = String(url);
  if (u.includes('/v1/subscriptions/')) return periodEnd ? new Response(JSON.stringify({ id: SUB, items: { data: [{ current_period_end: periodEnd }] } })) : new Response('{"error":{}}', { status: 403 });
  return new Response(JSON.stringify(session));
};
async function claim(session, sessionId, { periodEnd, query = '&for=voice' } = {}) {
  const s = storage();
  const fetchApp = app({ METRICS: metricsFor(s), STRIPE_READ_KEY: 'rk_test_key' });
  const realFetch = globalThis.fetch;
  globalThis.fetch = stripe(session, periodEnd);
  try {
    const path = `/credits/claim?session_id=${sessionId}${query}`;
    const res = await fetchApp(path, 'text/html');
    const html = await res.text();
    const json = await (await fetchApp(path, 'application/json')).json();
    return { status: res.status, html, json };
  } finally { globalThis.fetch = realFetch; }
}
/** The text a person sees with the fold closed: no scripts, styles, attributes or folded section. */
const visible = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<details[\s\S]*?<\/details>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const hrefs = (html) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1].replace(/&(amp|#38);/g, '&'));
const cardHref = (html, name) => (new RegExp(`<a class="btn" href="([^"]*)" data-ev="welcome_card_${name}"`).exec(html) || [])[1]?.replace(/&(amp|#38);/g, '&');

function common(html, json) {
  const key = json.apiKey;
  assert.match(key, /^adt_[A-Za-z0-9_-]{43}$/);
  const seen = visible(html);
  assert.ok(!seen.includes('adt_'), 'no code outside the fold');
  assert.doesNotMatch(seen, /credits?\b/i, 'never "credits" to these buyers');
  assert.doesNotMatch(html, /Details:/, 'no Details line');
  assert.doesNotMatch(seen, /\bkey\b|\bAPI\b/i, 'never key or API in the visible copy');
  assert.doesNotMatch(seen, /in seconds|instant|right away|as soon as|refund/i, 'no time words, no refund wording');
  assert.match(seen, /You're all set\./);
  assert.match(seen, /What you can do now/);
  // Every link: the code only in a fragment, never in a query string.
  for (const h of hrefs(html)) {
    const q = h.split('#')[0];
    assert.ok(!q.includes(key) && !/[?&](k|key|api_key)=/.test(q), `no code in a query string: ${h}`);
  }
  // The fold: the code, Copy, the sign-in file and the QR code, under the spec's names and beacon events.
  const fold = /<details class="device"[\s\S]*?<\/details>/.exec(html)[0];
  assert.match(fold, /<summary>Use Pro on another phone or computer<\/summary>/);
  assert.ok(fold.includes(`<code id="gc-key">${key}</code>`));
  for (const ev of ['welcome_device_file', 'welcome_device_copy', 'welcome_device_qr', 'welcome_account']) assert.ok(fold.includes(`data-ev="${ev}"`), ev);
  assert.match(fold, /Download a sign-in file/); assert.match(fold, /Copy my Pro code/); assert.match(fold, /<svg[^>]*>[\s\S]*<\/svg>/, 'the QR code is drawn on the page');
  assert.match(fold, /Save this Pro code to an account/);
  // Beacon names: all of the receiver's shape; welcome_shown is sent on load.
  for (const [, ev] of html.matchAll(/data-ev="([^"]*)"/g)) assert.match(ev, /^[a-z0-9_-]{1,40}$/);
  assert.match(html, /\/e\?ev=welcome_shown&p="\+encodeURIComponent\(location\.pathname\)/, 'welcome_shown, with the path only');
  const script = /<script data-gc-key>([\s\S]*?)<\/script>/.exec(html)[1];
  assert.doesNotThrow(() => new Function(script), 'the page script parses');
  assert.ok(!script.includes(key), 'the code is read from the fold, not written into the script');
  assert.match(script, /sessionStorage\.setItem\("gc-account-code",k\)/, 'account linking transfers the code without putting it in a URL');
  // Phone layout: 2×2 cards from 340 px, 28 px heading, 48 px buttons, 44 px fold and footer links.
  assert.match(html, /@media \(min-width:340px\)\{\.cards\{grid-template-columns:1fr 1fr;gap:12px\}\}/);
  assert.match(html, /h1\{font-size:28px/); assert.match(html, /min-height:48px/);
  assert.match(html, /summary\{min-height:44px/); assert.match(html, /\.welcome-footer a\{display:inline-flex;min-height:44px;align-items:center\}/);
  assert.match(html, /prefers-reduced-motion:reduce/);
  return { key, seen };
}

test('$3 Transcribe Pro: heading, cards to the voice page with the code in the fragment, hours, renewal, manage', async () => {
  const { html, json } = await claim(plan(300, 3000), 'cs_live_WelcomeThree01');
  const { key, seen } = common(html, json);
  assert.match(html, /<h1 id="gcw-h" tabindex="-1">Welcome to Transcribe Pro<\/h1>/);
  assert.match(seen, /Pro is on for this phone or computer\./);
  assert.match(seen, /Your Pro time/);
  assert.match(seen, /About 60 hours this month · renews on 21 December/);
  for (const name of ['transcribe', 'subtitles', 'summary']) assert.equal(cardHref(html, name), `https://voice.glyphcall.com/transcribe#k=${key}`, name);
  assert.match(seen, /Transcribe a long recording/); assert.match(seen, /Get subtitles for a video/); assert.match(seen, /Summary and action items/); assert.match(seen, /Use it on your phone/);
  assert.match(html, /data-gcw-phone data-ev="welcome_card_phone">Show the code to scan</);
  assert.match(html, /<a href="https:\/\/billing\.stripe\.com\/[^"]+" data-ev="welcome_manage">Manage or cancel any time<\/a>/);
  assert.doesNotMatch(seen, /studio/i, 'no studio voice card on the transcription plan');
  // JSON: every field as before, plus the welcome fields.
  assert.equal(json.creditsAdded, 3000); assert.equal(json.balanceCredits, 3000); assert.ok(json.mcpUrl && json.use && json.monthlyPlan && json.voicePro);
  assert.deepEqual([json.plan, json.hoursLeft, json.charsLeft, json.renewsOn, json.oneOff], ['transcribe', 60, 75000, '2026-12-21', false]);
});

test('$5 Voice Pro: studio voices on this origin by fragment, audiobook and podcast makers, pages meter', async () => {
  const { html, json } = await claim(plan(500, 4000), 'cs_live_WelcomeFive001');
  const { key, seen } = common(html, json);
  assert.match(html, /<h1 id="gcw-h" tabindex="-1">Welcome to Voice Pro<\/h1>/);
  assert.match(seen, /The \d+ studio voices are on for this phone or computer\./);
  assert.match(seen, /Your studio voice time/);
  assert.match(seen, /About 55 pages of text this month · renews on 21 December/);
  assert.equal(cardHref(html, 'studio'), `https://voice.glyphcall.com/studio#k=${key}&go=studio-voices`, 'Glyphcall Studio reads the code from the fragment only');
  assert.equal(cardHref(html, 'audiobook'), 'https://studio.glyphcall.com/audiobook');
  assert.equal(cardHref(html, 'podcast'), 'https://studio.glyphcall.com/dialogue');
  assert.match(seen, /Try the \d+ studio voices/); assert.match(seen, /Make an audiobook/); assert.match(seen, /Make a podcast/);
  assert.doesNotMatch(seen, /with studio voices/, 'cards 2 and 3 promise no studio voices');
  assert.match(html, /data-link="https:\/\/voice\.glyphcall\.com\/studio#k=[^"]+&#38;go=studio-voices"/, 'the sign-in file opens the studio voices');
  assert.deepEqual([json.plan, json.hoursLeft, json.charsLeft, json.renewsOn, json.oneOff], ['voice', 80, 100000, '2026-12-21', false]);
});

test('$7 bundle: four cards, the More line, two meters, and "renews every month" when Stripe gives no date', async () => {
  const { html, json } = await claim(plan(700, 7000), 'cs_live_WelcomeSeven01', { periodEnd: 0 });
  const { key, seen } = common(html, json);
  assert.match(html, /<h1 id="gcw-h" tabindex="-1">Welcome to Voice and Transcribe Pro<\/h1>/);
  assert.match(seen, /Both are on for this phone or computer\./);
  assert.match(seen, /Recordings to text: about 140 hours/);
  assert.match(seen, /Studio voices: about 97 pages/);
  assert.match(seen, /renews every month/);
  assert.equal(cardHref(html, 'transcribe'), `https://voice.glyphcall.com/transcribe#k=${key}`);
  assert.equal(cardHref(html, 'subtitles'), `https://voice.glyphcall.com/transcribe#k=${key}`);
  assert.equal(cardHref(html, 'studio'), `https://voice.glyphcall.com/studio#k=${key}&go=studio-voices`);
  assert.equal(cardHref(html, 'audiobook'), 'https://studio.glyphcall.com/audiobook');
  assert.match(seen, /More: Summary and action items · Make a podcast · Use it on your phone/);
  assert.match(html, /Manage or cancel any time/);
  assert.deepEqual([json.plan, json.hoursLeft, json.charsLeft, json.renewsOn, json.oneOff], ['bundle', 140, 175000, null, false]);
});

test('$1 pack from the voice site: never runs out, nothing to cancel', async () => {
  const { html, json } = await claim(pack, 'cs_live_WelcomePack001');
  const { seen } = common(html, json);
  assert.match(html, /<h1 id="gcw-h" tabindex="-1">Welcome to Pro<\/h1>/);
  assert.match(seen, /You have about 20 hours of recordings to turn into text\. They never run out\./);
  assert.match(seen, /About 20 hours left · yours to keep/);
  assert.doesNotMatch(seen, /renews|cancel/i);
  assert.deepEqual([json.plan, json.hoursLeft, json.renewsOn, json.oneOff], ['pack', 20, null, true]);
});

test('$1 pack with no for=voice in the return URL: still the welcome page, never the curl page (28 Nov 2026)', async () => {
  // The payment links keep their own success URL and only some of them were set with for=voice, so the page a
  // first buyer lands on cannot depend on a query string we do not control. A one-off $1 pack is sold only for
  // the voice tools, so the claim is answered with the welcome page, code fold and from-code details included.
  const { html, json } = await claim(pack, 'cs_live_WelcomePackNoFlag', { query: '' });
  const { key, seen } = common(html, json);
  assert.match(html, /<h1 id="gcw-h" tabindex="-1">Welcome to Pro<\/h1>/);
  assert.doesNotMatch(html, /<pre id="gc-key">|Details:/);
  assert.match(seen, /You have about 20 hours of recordings to turn into text\. They never run out\./);
  // The same balance pays for hosted studio voices, so the pack shows that card too.
  assert.equal(cardHref(html, 'studio'), `https://voice.glyphcall.com/studio#k=${key}&go=studio-voices`);
  assert.match(seen, /Try the \d+ studio voices/);
  // The developer details that the key page used to own: the curl line and the connector URL, in their own fold.
  const fold = /<details class="device"><summary>Use it from code<\/summary>[\s\S]*?<\/details>/.exec(html)[0];
  assert.match(fold, new RegExp(`curl -H "Authorization: Bearer ${key}" "https://glyphcall\\.test/transcribe/long\\?url=https://example\\.com/episode\\.mp3&subtitles=srt"`));
  assert.match(fold, /\/mcp\/account/);
  assert.match(fold, /POST https:\/\/glyphcall\.test\/v1\/audio\/speech/);
  assert.doesNotMatch(visible(html), /curl/, 'the curl line is folded away from the visible copy');
  assert.deepEqual([json.plan, json.hoursLeft, json.oneOff], ['pack', 20, true]);
});

test('the developer view keeps the key, top-up links and curl, without Details; its JSON names the plan', async () => {
  const { html, json } = await claim(plan(300, 3000), 'cs_live_WelcomeDev0001', { query: '' });
  assert.match(html, /<pre id="gc-key">adt_/);
  assert.match(html, /client_reference_id=topup_/);
  assert.match(html, /curl -H "Authorization: Bearer adt_/);
  assert.doesNotMatch(html, /Details:|Welcome to/);
  assert.deepEqual([json.plan, json.hoursLeft, json.oneOff, json.voicePro], ['developer', 60, false, undefined]);
});

test('a ladder checkout is welcomed to the rung it bought, not to a retired product name (29 Nov 2026)', async () => {
  // Measured: a $9 Creator checkout was greeted "Welcome to Voice and Transcribe Pro" - a name no page sells any
  // more, so the buyer's first words after paying did not name the thing they chose. The heading now comes from the
  // ladder rung that was paid for. The entry rung keeps its own name (one link sold as Starter and Transcribe Pro).
  const creator = await claim(plan(900, 9000), 'cs_live_WelcomeCreator01');
  const { key } = common(creator.html, creator.json);
  assert.match(creator.html, /<h1 id="gcw-h" tabindex="-1">Welcome to Creator<\/h1>/);
  assert.doesNotMatch(creator.html, /Voice and Transcribe Pro|Welcome to Pro</);
  assert.match(creator.html, /Both are on for this phone or computer\./);
  assert.deepEqual(creator.json.plan, 'bundle');
  assert.equal(cardHref(creator.html, 'studio'), `https://voice.glyphcall.com/studio#k=${key}&go=studio-voices`);

  const scale = await claim(plan(12900, 129000), 'cs_live_WelcomeScale0001');
  assert.match(scale.html, /<h1 id="gcw-h" tabindex="-1">Welcome to Scale<\/h1>/);
  const entry = await claim(plan(300, 3000), 'cs_live_WelcomeEntry00001', { query: '&for=voice' });
  assert.match(entry.html, /<h1 id="gcw-h" tabindex="-1">Welcome to Transcribe Pro<\/h1>/);
  const bundle = await claim(plan(700, 7000), 'cs_live_WelcomeBundle0001');
  assert.match(bundle.html, /<h1 id="gcw-h" tabindex="-1">Welcome to Voice and Transcribe Pro<\/h1>/, 'the retired pair keeps the name its buyers chose');
});

test('the fallback page has no Details line and logs the reason', async () => {
  const errors = []; const realError = console.error; console.error = (...a) => errors.push(a.join(' '));
  try {
    const { status, html } = await claim({ ...pack, payment_status: 'unpaid' }, 'cs_live_WelcomeUnpaid1');
    assert.equal(status, 402);
    assert.doesNotMatch(html, /Details:|not paid yet/);
    assert.match(html, /We can't see your payment yet\. If you just paid, wait a minute and press Try again\./);
    assert.ok(errors.some((e) => /claim not shown \(402/.test(e) && !e.includes('cs_live_WelcomeUnpaid1')), 'logged, without the full session id');
    const dev = await claim({ ...pack, payment_status: 'unpaid' }, 'cs_live_WelcomeUnpaid2', { query: '' });
    assert.doesNotMatch(dev.html, /Details:/);
  } finally { console.error = realError; }
});

test('renewal date and plan helpers', () => {
  assert.equal(voice.renewsText('2026-12-21'), 'renews on 21 December');
  assert.equal(voice.renewsText(null), 'renews every month');
  assert.equal(voice.renewsText('nonsense'), 'renews every month');
  assert.equal(voice.welcomePlan(300, 3000, true, true), 'transcribe');
  assert.equal(voice.welcomePlan(300, 3000, true, false), 'developer');
  assert.equal(voice.welcomePlan(500, 4000, true, false), 'voice');
  assert.equal(voice.welcomePlan(700, 7000, true, true), 'bundle');
  assert.equal(voice.welcomePlan(500, 5000, false, true), 'pack');
  assert.equal(voice.welcomePages(100000), 55);
});

test('studio voices: a hand-off fragment with a well-formed key is accepted, anything else is not', () => {
  const key = 'adt_' + 'A1b2_C3-'.repeat(5) + 'xyz';
  assert.deepEqual(studio.studioKeyFromHash(`#k=${key}&go=studio-voices`), { handOff: true, key, go: 'studio-voices' });
  assert.deepEqual(studio.studioKeyFromHash(`#k=${key}`), { handOff: true, key, go: null });
  for (const bad of ['#k=adt_short', '#k=<script>alert(1)</script>', `#k=${key}"><img src=x>`, '#k=sk_live_' + 'a'.repeat(40), `#k=adt_${'a'.repeat(65)}`, `#k=${encodeURIComponent(key + '<')}`, '#k=']) {
    const r = studio.studioKeyFromHash(bad);
    assert.equal(r.handOff, true, bad); assert.equal(r.key, null, bad);
  }
  assert.deepEqual(studio.studioKeyFromHash('#try'), { handOff: false, key: null, go: null });
  assert.deepEqual(studio.studioKeyFromHash(''), { handOff: false, key: null, go: null });
  // The pattern is the shape of a real key.
  assert.match(credits.newCreditKey(), new RegExp(studio.STUDIO_KEY_PATTERN));
});

/** Runs the studio voices script against a minimal page and returns what it stored, replaced and printed. */
function runStudio(hash) {
  const els = {}; const el = (id) => (els[id] ||= { id, textContent: '', className: '', hidden: false, value: '', placeholder: '', dataset: id === 'sv' ? { max: '2000', text: 't' } : {}, scrolled: false, addEventListener() {}, scrollIntoView() { this.scrolled = true; } });
  const stored = {}; const replaced = []; const logs = [];
  const location = { hash, pathname: '/', search: '' };
  const ctx = {
    document: { getElementById: el }, location, localStorage: { getItem: (k) => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; }, removeItem: (k) => { delete stored[k]; } },
    history: { replaceState: (s, t, u) => { replaced.push(u); location.hash = ''; } }, console: { log: (...a) => logs.push(a), error: (...a) => logs.push(a), warn: (...a) => logs.push(a) },
    fetch: () => Promise.reject(new Error('no network')), URL: {},
  };
  const src = /<script data-gc-studio>([\s\S]*?)<\/script>/.exec(studio.studioVoicesScript())[1];
  vm.runInNewContext(src, ctx);
  return { stored, replaced, logs, msg: el('sv-msg').textContent, box: el('sv') };
}

test('studio voices script: a valid fragment key is saved and the fragment cleared; an invalid one is ignored but still cleared', () => {
  const key = credits.newCreditKey();
  const ok = runStudio(`#k=${key}&go=studio-voices`);
  assert.equal(ok.stored['gc-studio-key'], key, 'saved where "Use this key" saves it');
  assert.deepEqual(ok.replaced, ['/'], 'the fragment is removed');
  assert.ok(ok.box.scrolled, 'the studio voices box is scrolled into view');
  assert.ok(!ok.msg.includes(key) && ok.logs.length === 0, 'the key is never printed');
  for (const bad of ['#k=%3Cscript%3Ealert(1)%3C%2Fscript%3E&go=studio-voices', '#k=adt_short', `#k=${key}x"onerror=1`]) {
    const r = runStudio(bad);
    assert.equal(r.stored['gc-studio-key'], undefined, bad);
    assert.deepEqual(r.replaced, ['/'], `cleared: ${bad}`);
    assert.ok(!r.box.scrolled);
  }
  const none = runStudio('#try');
  assert.deepEqual(none.replaced, [], 'another fragment is left alone');
  assert.match(studio.studioVoicesScript(), /^<script data-gc-studio>/);
});
