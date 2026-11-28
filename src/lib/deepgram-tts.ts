/**
 * Hosted voices in German, French, Dutch, Italian and Japanese (27 Nov 2026, owner: "Yes, add Deepgram").
 *
 * Workers AI carries Deepgram Aura-2 only in English and Spanish (and MeloTTS, which spoke fr/ja, was retired 20 Nov
 * 2026), so these five languages go to Deepgram's own API (POST https://api.deepgram.com/v1/speak?model=aura-2-<voice>-<lang>,
 * `Authorization: Token <key>`, JSON body {text}, 2,000 characters at most, answer = the audio). Same model family, same
 * $0.030 per 1,000 characters we already pay on Workers AI, so no plan changes.
 *
 * The languages are offered only when the Worker secret DEEPGRAM_API_KEY exists (`deepgramOn`): without it a request in
 * one of them is a 503 that names the cause, and nothing is charged (an error answer is never paid).
 * Voice names are Deepgram's tables read 27 Nov 2026 (developers.deepgram.com/docs/tts-models).
 */
import { HttpError, type Env } from "./env";

export const DEEPGRAM_LANGS = ["de", "fr", "nl", "it", "ja"] as const;
export type DeepgramLang = (typeof DEEPGRAM_LANGS)[number];
export const isDeepgramLang = (lang: string): lang is DeepgramLang => (DEEPGRAM_LANGS as readonly string[]).includes(lang);

/** Voice names by language, default first. */
export const DEEPGRAM_VOICES = {
  de: ["julius", "elara", "aurelia", "lara", "fabian", "kara", "viktoria"],
  fr: ["agathe", "hector"],
  nl: ["rhea", "beatrix", "daphne", "cornelia", "sander", "hestia", "lars", "roman", "leda"],
  it: ["livia", "melia", "elio", "flavio", "maia", "cinzia", "cesare", "dionisio", "demetra"],
  ja: ["izanami", "uzume", "ebisu", "fujin", "ama"],
} as const satisfies Record<DeepgramLang, readonly string[]>;

/**
 * Seven more Spanish voices (28 Nov 2026). Deepgram's table lists 17 Aura-2 Spanish voices, but the Workers AI copy of
 * aura-2-es accepts only the ten we already sell: measured 28 Nov, every other name answers 400
 * "enum <voice> not in sirio,nestor,carina,...". Deepgram's own API speaks all seventeen (measured 28 Nov: seven 200
 * answers, real MP3 bytes), at the same $0.030 per 1,000 characters, so these seven ride the same direct route as
 * de/fr/nl/it/ja and only answer while DEEPGRAM_API_KEY is set.
 */
export const DEEPGRAM_ES_VOICES = ["agustina", "antonia", "gloria", "luciano", "olivia", "silvia", "valerio"] as const;
export const isDeepgramEsVoice = (voice: string) => (DEEPGRAM_ES_VOICES as readonly string[]).includes(voice);

/** Prefix of the `model` string that routes a request to Deepgram's own API (the rest is the Deepgram model name). */
export const DEEPGRAM_PREFIX = "deepgram:";
export const deepgramModel = (voice: string, lang: DeepgramLang | "es") => `${DEEPGRAM_PREFIX}aura-2-${voice}-${lang}`;

export const deepgramOn = (env: Env) => Boolean((env as { DEEPGRAM_API_KEY?: string }).DEEPGRAM_API_KEY);

/** One part (at most 2,000 characters) spoken; the audio as base64. `params` are the Aura-2 format parameters (encoding, container, sample_rate). */
export async function speakDeepgram(env: Env, model: string, text: string, params: Record<string, string | number>): Promise<string> {
  const key = (env as { DEEPGRAM_API_KEY?: string }).DEEPGRAM_API_KEY;
  if (!key) throw new HttpError(503, "voices in this language are not switched on yet (nothing was charged)");
  const q = new URLSearchParams({ model: model.slice(DEEPGRAM_PREFIX.length) });
  for (const [k, v] of Object.entries(params)) q.set(k, String(v));
  const res = await fetch(`https://api.deepgram.com/v1/speak?${q}`, {
    method: "POST",
    headers: { authorization: `Token ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new HttpError(502, `the voice service answered ${res.status}; nothing was charged`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.length) throw new HttpError(502, "the voice service returned no audio; nothing was charged");
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
