// Voice cloning (src/lib/voice-clone.ts, src/routes/voice-clone.ts): OFF unless VOICE_CLONE=on with an https upstream and a
// secret. Covers the gate, the consent challenge (signed, expiring, bound to one key) and the request checks that run
// before any credit is spent. The charged path itself (ledger + GPU upstream) is not exercised here: no upstream exists yet.
const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const esbuild = require("esbuild");
const Module = require("node:module");

async function loadTypeScript(entry) {
  const built = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false, external: ["cloudflare:workers"] });
  const mod = new Module(entry, null);
  mod.filename = entry;
  mod.paths = Module._nodeModulePaths(process.cwd());
  mod._compile(built.outputFiles[0].text, entry);
  return mod.exports;
}

const KEY = "adt_" + "a".repeat(40), OTHER = "adt_" + "b".repeat(40);
const ON = { VOICE_CLONE: "on", VOICE_CLONE_UPSTREAM: "https://gpu.invalid", VOICE_CLONE_SECRET: "test-secret-not-real" };
let L, R;
before(async () => {
  L = await loadTypeScript(require.resolve("../src/lib/voice-clone.ts"));
  R = await loadTypeScript(require.resolve("../src/routes/voice-clone.ts"));
});

test("the price is above the measured GPU floor and the idle break-even is stated", () => {
  // Never lose money (owner, 30 Nov 2026): a clone call is priced per call, and its cost is GPU time.
  // Worst case (12 Hz 0.6B model, 120 s timeout, a pessimistic 0.8 RTF on the dearest card we would rent):
  //   gpu seconds = 120 x 0.8 = 96 s; at $0.69/h that is $0.0184 per call.
  const gpuSeconds = L.CLONE_GPU_SECONDS_MAX * 0.8;
  const worstCost = (gpuSeconds / 3600) * L.CLONE_GPU_RATE_L4;
  const price = Number(L.VOICE_CLONE_PRICE.replace("$", ""));
  assert.ok(price > worstCost * 5, `$${price} is not 5x above the worst-case compute $${worstCost.toFixed(4)}`);
  // The idle floor is the real one: a warm endpoint costs CLONE_IDLE_PER_DAY whatever the volume; the price must
  // break even at a volume we can say out loud, not one we have to hope for.
  const breakEvenPerDay = L.CLONE_IDLE_PER_DAY / price;
  assert.ok(breakEvenPerDay <= 60, `at $${price} a warm endpoint needs ${breakEvenPerDay.toFixed(0)} calls/day to break even - price it higher or run scale-to-zero`);
  assert.equal(L.VOICE_CLONE_MAX_CHARS, 1000, "the text cap bounds the compute per call");
});
const call = (env, method, path, init = {}) => R.voiceClone.fetch(new Request("https://x.test" + path, { method, ...init }), env);
const auth = (k) => ({ authorization: "Bearer " + k });

test("off by default: every path answers 404 like an unknown path, even with a key", async () => {
  for (const env of [{}, { VOICE_CLONE: "on" }, { VOICE_CLONE: "on", VOICE_CLONE_UPSTREAM: "http://insecure.test", VOICE_CLONE_SECRET: "s" }, { VOICE_CLONE: "off", VOICE_CLONE_UPSTREAM: "https://g.test", VOICE_CLONE_SECRET: "s" }]) {
    assert.equal((await call(env, "GET", "/voice/clone/status")).status, 404);
    assert.equal((await call(env, "POST", "/voice/clone/challenge", { headers: auth(KEY) })).status, 404);
    assert.equal((await call(env, "POST", "/voice/clone/speak", { headers: auth(KEY) })).status, 404);
  }
});

test("on: status answers; challenge and speak need a paid key", async () => {
  const s = await call(ON, "GET", "/voice/clone/status");
  assert.equal(s.status, 200);
  assert.equal((await s.json()).enabled, true);
  assert.equal(s.headers.get("cache-control"), "no-store");
  assert.equal((await call(ON, "POST", "/voice/clone/challenge")).status, 401);
  assert.equal((await call(ON, "POST", "/voice/clone/challenge", { headers: { authorization: "Bearer not-a-key" } })).status, 401);
  assert.equal((await call(ON, "POST", "/voice/clone/speak")).status, 401);
});

test("the challenge is a fresh sentence with a token that only its key can use, only for five minutes", async () => {
  const r = await call(ON, "POST", "/voice/clone/challenge", { headers: auth(KEY) });
  assert.equal(r.status, 200);
  const { phrase, token, expiresInSeconds } = await r.json();
  assert.match(phrase, /^I allow Glyphcall to copy my voice\. /);
  assert.equal(expiresInSeconds, 300);
  const kh = "k".repeat(64);
  const t = await L.signChallenge(ON, kh, phrase, 1_000_000);
  assert.deepEqual((await L.checkChallenge(ON, t, kh, 1_000_000 + 299_000)).phrase, phrase);
  assert.equal(await L.checkChallenge(ON, t, kh, 1_000_000 + 301_000), null, "expired");
  assert.equal(await L.checkChallenge(ON, t, "z".repeat(64), 1_000_000), null, "another key");
  assert.equal(await L.checkChallenge({ ...ON, VOICE_CLONE_SECRET: "other" }, t, kh, 1_000_000), null, "another secret");
  const [body, sig] = t.split(".");
  // Change a significant base64url character. Replacing only the last character can alter unused pad bits
  // and decode to the same signature bytes, so it does not reliably test tampering.
  const tampered = (sig[0] === "A" ? "B" : "A") + sig.slice(1);
  assert.equal(await L.checkChallenge(ON, body + "." + tampered, kh, 1_000_000), null, "tampered signature");
  assert.equal(await L.checkChallenge(ON, "", kh), null);
  assert.equal(typeof token, "string");
  const a = L.consentPhrase(), b = L.consentPhrase();
  assert.notEqual(a, b, "phrases differ between calls");
});

function form(extra = {}) {
  const f = new FormData();
  const base = { text: "Hello there.", language: "English", confirm: L.VOICE_CLONE_OWN_VOICE, token: "x", ...extra };
  for (const [k, v] of Object.entries(base)) if (v !== null) f.set(k, v);
  return f;
}

test("speak refuses, before any charge, a missing statement, an unsupported language, long text, a bad token or missing files", async () => {
  const go = async (extra) => { const r = await call(ON, "POST", "/voice/clone/speak", { headers: auth(KEY), body: form(extra) }); return [r.status, (await r.json()).code]; };
  assert.deepEqual(await go({ confirm: "yes" }), [400, "consent_missing"]);
  assert.deepEqual(await go({ language: "Swedish" }), [400, "language_unsupported"]);
  assert.deepEqual(await go({ text: "x".repeat(1001) }), [400, "text_too_long"]);
  assert.deepEqual(await go({ text: "  " }), [400, "no_text"]);
  assert.deepEqual(await go({}), [400, "consent_expired"]);
  const ch = await (await call(ON, "POST", "/voice/clone/challenge", { headers: auth(KEY) })).json();
  assert.deepEqual(await go({ token: ch.token }), [400, "files_missing"]);
  const other = await call(ON, "POST", "/voice/clone/speak", { headers: auth(OTHER), body: form({ token: ch.token }) });
  assert.equal((await other.json()).code, "consent_expired", "another key cannot use this key's consent token");
  const small = new File([new Uint8Array(100)], "a.wav");
  const tiny = await call(ON, "POST", "/voice/clone/speak", { headers: auth(KEY), body: form({ token: ch.token, reference: small, consent: small }) });
  assert.equal((await tiny.json()).code, "reference_size");
});

test("the clone paths are in no catalogue, listing or discovery file", async () => {
  const fs = require("node:fs");
  const hits = [];
  for (const f of ["src/endpoints.ts", "src/families.ts", "src/discovery.ts", "src/tools.ts", "src/lib/sitemap.ts"]) {
    try { if (/voice\/clone/.test(fs.readFileSync(f, "utf8"))) hits.push(f); } catch {}
  }
  assert.deepEqual(hits, []);
});

test("a transient upstream failure is retried once; a persistent one refunds; a 4xx is not retried", async () => {
  // Money safety (owner, 30 Nov 2026): the GPU service is charged the moment it runs, so one dropped connection
  // used to refund the buyer AND cost us the call. One retry rides it out; a definitive refusal is not retried.
  const real = globalThis.fetch;
  const env = { VOICE_CLONE_UPSTREAM: "https://gpu.invalid", VOICE_CLONE_SECRET: "s" };
  const body = new FormData();
  body.set("text", "hello");
  const headers = await L.upstreamHeaders(env);
  try {
    let calls = 0;
    globalThis.fetch = async () => { calls++; if (calls === 1) throw new TypeError("fetch failed"); return new Response(new Uint8Array([1, 2, 3]), { status: 200 }); };
    const ok = await L.callCloneUpstream(env, body, headers);
    assert.equal(ok && ok.status, 200, "one dropped connection must not lose the call");
    assert.equal(calls, 2, "exactly one retry");

    let calls2 = 0;
    globalThis.fetch = async () => { calls2++; return new Response("no", { status: 500 }); };
    const still = await L.callCloneUpstream(env, body, headers);
    assert.equal(still && still.status, 500, "a persistent 5xx comes back after one retry (the route refunds it)");
    assert.equal(calls2, 2, "one retry, then the answer");

    let calls3 = 0;
    globalThis.fetch = async () => { calls3++; throw new TypeError("fetch failed"); };
    const gone = await L.callCloneUpstream(env, body, headers);
    assert.equal(gone, null, "a service that never answers returns null (the route answers 503 and refunds)");
    assert.equal(calls3, 2, "one retry, then give up");

    let calls4 = 0;
    globalThis.fetch = async () => { calls4++; return new Response(JSON.stringify({ error: "the phrase did not match" }), { status: 422 }); };
    const refused = await L.callCloneUpstream(env, body, headers);
    assert.equal(refused && refused.status, 422, "a 4xx is a definitive answer");
    assert.equal(calls4, 1, "a 4xx is never retried - it is a refusal, not a failure");
  } finally { globalThis.fetch = real; }
});
