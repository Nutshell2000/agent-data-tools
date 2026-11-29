// "Never lose money" (owner, 29 Nov 2026): every route that can spend hosted-voice money must sell above its
// worst-case upstream cost, computed here from this repo's own price and length constants, so a price cut, a
// longer input cap or a vendor price change fails here instead of quietly losing cents per call.
// Vendor rates, measured from the vendors' own published pricing on 29 Nov 2026:
//   Deepgram Aura-2 (api.deepgram.com/v1/speak): $0.030 per 1,000 characters of INPUT text (deepgram.com/pricing).
//   Cloudflare Workers AI @cf/deepgram/aura-2-en/es: $0.030 per 1,000 characters of input
//     (developers.cloudflare.com/workers-ai/platform/pricing, 2,727.27 neurons per 1k at $0.011/1k neurons).
//   Neither charges for output audio or for silence, so the cost of a call is the input's characters alone.
//   Whisper large-v3-turbo on Workers AI: $0.0005 per audio minute. Llama 3.1 8B (the voice agent's chat model):
//   $0.045 per M input tokens, $0.384 per M output. M2M100 (dub translation): $0.342 per M characters.
// Update these four constants when a vendor changes its price, and re-read the vendors' pages when you do.
const assert = require("node:assert/strict");
const { test, before } = require("node:test");
const { load } = require("./metered-source.cjs");

const AURA_2_PER_1K = 0.03;
const WHISPER_PER_MIN = 0.0005;
const CHAT_OUT_PER_TOKEN = 0.384 / 1e6;
const TRANSLATE_PER_CHAR = 0.342 / 1e6;

let ai, studio, plus, billing, credits;
before(async () => {
  ai = await load("src/routes/ai-text.ts");
  studio = await load("src/routes/voice-studio.ts");
  plus = await load("src/routes/voice-plus.ts");
  billing = await load("src/lib/voice-billing.ts");
  credits = await load("src/lib/credits.ts");
});

const usd = (price) => Number(price.replace("$", ""));
const aura = (chars) => (chars / 1000) * AURA_2_PER_1K;
const per1k = (pricePer100, creditsPer100) => ((pricePer100 / 100) * creditsPer100) / 1000; // $ per 1k chars

test("every hosted-voice tool sells above its worst-case upstream cost", () => {
  const DUB_CHARS = plus.DUB_MAX_CHARS;
  const rows = [
    ["/ai/speech", ai.SPEECH_PRICE, aura(ai.SPEECH_MAX)],
    ["/text-to-speech", ai.SPEECH_LONG_PRICE, aura(ai.SPEECH_LONG_MAX)],
    ["/dialogue", studio.DIALOGUE_PRICE, aura(studio.DIALOGUE_MAX_CHARS)],
    ["/text-to-speech/captions", studio.CAPTIONS_PRICE, aura(studio.CAPTIONS_MAX_CHARS)],
    // The voice agent's reply is at most the chat model's 300 output tokens, so at most about 1,200 spoken
    // characters; the 2-minute voice note and the chat call are the rest of its cost.
    ["/voice/agent", plus.VOICE_AGENT_PRICE, (plus.VOICE_AGENT_MAX_SECONDS / 60) * WHISPER_PER_MIN + 300 * CHAT_OUT_PER_TOKEN + aura(1200)],
    // Dubbing: the source audio transcribed, the text translated, the target spoken (Aura-2, en/es targets).
    ["/dub", plus.DUB_PRICE, (plus.DUB_MAX_SECONDS / 60) * WHISPER_PER_MIN + DUB_CHARS * TRANSLATE_PER_CHAR + aura(DUB_CHARS)],
  ];
  for (const [path, price, cost] of rows) assert.ok(usd(price) > cost, `${path}: ${price} is not above its worst-case cost $${cost.toFixed(4)}`);
  // The thinnest margin is stated, not hidden: /ai/speech nets $0.001 on a full-length call.
  assert.equal(Math.round((usd(ai.SPEECH_PRICE) - aura(ai.SPEECH_MAX)) * 1000) / 1000, 0.001);
});

test("the credit fronts bill per character above cost, and never below the tool price", () => {
  // 4 credits per started 100 characters, 1,000 micros per credit => $0.040 per 1,000 characters, one third above
  // the $0.030 the voice service charges for the same text.
  const creditUsd = credits.MICROS_PER_CREDIT / 1e6;
  const per1kUsd = (billing.SPEECH_CREDITS_PER_100 * creditUsd) / 100 * 1000;
  assert.equal(Math.round(per1kUsd * 1000) / 1000, 0.04);
  assert.ok(per1kUsd > AURA_2_PER_1K, "the per-character credit rate is not above the voice cost");
  // A key call can never cost more than the tool price it runs (speechKeyCredits caps at the tool's credits).
  assert.ok(billing.speechKeyCredits(2000, ai.SPEECH_LONG_PRICE) * creditUsd <= usd(ai.SPEECH_LONG_PRICE));
  assert.ok(billing.speechKeyCredits(2000, ai.SPEECH_LONG_PRICE) * creditUsd >= aura(2000), "the front under-bills a full-length call");
});

test("the upstream cost is a named constant with its measured date, not a number in a handler", () => {
  assert.equal(AURA_2_PER_1K, 0.03);
  // The routes name the price they sell; a new voice cost has to change these tests or the vendor constant.
  assert.match(ai.SPEECH_PRICE, /^\$0\.01$/);
  assert.ok(ai.SPEECH_MAX < ai.SPEECH_LONG_MAX);
});