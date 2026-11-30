// Voice cloning (28 Nov 2026), built and TESTED but OFF: nothing here answers unless the wrangler var VOICE_CLONE is "on",
// and the routes are not in the tool catalogue, the OpenAPI file, llms.txt, the sitemap or any listing. Do not enable or
// advertise it before the owner has signed off the Terms wording, the privacy notice and the data-protection
// impact assessment (the operator's notes hold the research, the consent design and the build plan).
//
// What the Worker does: it is the gate in front of a GPU service that does the cloning (VOICE_CLONE_UPSTREAM; none exists
// yet, so switching the flag on without it still refuses). The Worker
//   1. refuses unless the flag, the upstream URL and the signing secret are all set;
//   2. takes a PAID key only (an adt_ credit key; a free voice test or trial key is refused, free users cost nothing);
//   3. issues a consent challenge: a random sentence the speaker must read aloud now, bound to that key and to a 5-minute
//      expiry by an HMAC, so a pre-recorded clip cannot be reused and nothing needs to be stored;
//   4. checks the request (own-voice statement, token, sizes, languages) and charges credits, then forwards the
//      reference clip, the spoken consent clip and the phrase to the upstream, which must (a) transcribe the consent clip
//      and match the phrase and (b) compare the consent voice with the reference voice before it makes any audio;
//   5. returns the audio marked as AI-generated. It stores no audio, no reference clip and no voice prompt, and logs none.
// A failed call (status 400 or more) is refunded by the credit ledger, the same as every other charged call.
import type { Env } from "./env";

export const VOICE_CLONE_STATUS_PATH = "/voice/clone/status";
export const VOICE_CLONE_CHALLENGE_PATH = "/voice/clone/challenge";
export const VOICE_CLONE_SPEAK_PATH = "/voice/clone/speak";

/**
 * Price per clone call (up to VOICE_CLONE_MAX_CHARS characters, a reference of 5-30 s).
 *
 * Cost side, measured 29-30 Nov 2026 on this box against live vendor prices (RunPod L4 $0.69/h per-second,
 * RTX A5000 $0.27/h; Lambda V100 $0.79/h) and the model's own numbers (0.6B, 2.18 GB VRAM): compute is
 * $0.005-$0.012 per call even at 60 s of output and a pessimistic RTF, so compute is NOT the floor - idle is:
 * a warm endpoint costs $16.56/day at any volume, which at $0.35 breaks even at 47 calls a day. Scale-to-zero
 * makes the idle go away and the cold start the UX constraint; either way $0.35 keeps 29x over the worst-case
 * compute. The earlier placeholder was $0.05 - below the idle floor, a losing price from the first call - and
 * tests/voice-clone.test.cjs now fails the build if the price drops under the measured floor again.
 */
export const VOICE_CLONE_PRICE = "$0.35";
/** Vendor GPU rates (per hour) read 29 Nov 2026, for the cost floor in the test. */
export const CLONE_GPU_RATE_L4 = 0.69;
export const CLONE_GPU_RATE_A5000 = 0.27;
/** Worst-case GPU seconds per call: the 120 s fetch timeout below is the hard bound on a single clone. */
export const CLONE_GPU_SECONDS_MAX = 120;
/** A warm endpoint's idle cost per day, whatever the volume (L4 at the rate above). */
export const CLONE_IDLE_PER_DAY = (CLONE_GPU_RATE_L4 * 24);
export const VOICE_CLONE_MAX_CHARS = 1000;
export const VOICE_CLONE_REF_MIN_BYTES = 40_000;     // about 1.2 s of 16 kHz 16-bit; the upstream enforces the real 5 s minimum
export const VOICE_CLONE_REF_MAX_BYTES = 6 * 1024 * 1024;
export const VOICE_CLONE_CONSENT_MAX_BYTES = 2 * 1024 * 1024;
export const VOICE_CLONE_TOKEN_SECONDS = 300;
/** The statement the user must have confirmed, word for word, in the request. Stored with the call, never shown as a default. */
export const VOICE_CLONE_OWN_VOICE = "this is my own voice or I hold the speaker's written permission";
/** Languages the first engine (Qwen3-TTS 0.6B Base) lists; Swedish is NOT supported by it. */
export const VOICE_CLONE_LANGUAGES = ["English", "Chinese", "Japanese", "Korean", "German", "French", "Russian", "Portuguese", "Spanish", "Italian"] as const;

const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0));

/** On only when the flag says "on" AND an upstream and a secret exist. Anything else: the feature does not exist. */
export function cloneOn(env: Env): boolean {
  return env.VOICE_CLONE === "on" && Boolean(env.VOICE_CLONE_UPSTREAM) && Boolean(env.VOICE_CLONE_SECRET) && /^https:\/\//.test(env.VOICE_CLONE_UPSTREAM ?? "");
}

const hmac = async (secret: string, data: string) => {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
};
const sha256hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");

const WORDS = ["amber", "river", "silver", "morning", "garden", "window", "paper", "orange", "forest", "candle", "harbor", "violet", "market", "winter", "copper", "meadow", "lantern", "pocket", "island", "thunder"];

/** A sentence of seven random words and a two-digit number: long enough to be hard to guess, easy to read in one breath. */
export function consentPhrase(random: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n): string {
  const w = Array.from({ length: 6 }, () => WORDS[random(WORDS.length)]);
  return `I allow Glyphcall to copy my voice. ${w.slice(0, 3).join(" ")} ${10 + random(90)} ${w.slice(3).join(" ")}.`;
}

export interface CloneToken { kh: string; exp: number; phrase: string }

/** A signed, expiring challenge bound to one key (by hash). Nothing is stored server-side. */
export async function signChallenge(env: Env, keyHash: string, phrase: string, now = Date.now()): Promise<string> {
  const body = b64u(enc.encode(JSON.stringify({ kh: keyHash.slice(0, 32), exp: Math.floor(now / 1000) + VOICE_CLONE_TOKEN_SECONDS, phrase } satisfies CloneToken)));
  return `${body}.${b64u(await hmac(env.VOICE_CLONE_SECRET ?? "", body))}`;
}

/** The token's content when it is genuine, unexpired and bound to this key; otherwise null. Constant-time signature compare. */
export async function checkChallenge(env: Env, token: string, keyHash: string, now = Date.now()): Promise<CloneToken | null> {
  const [body, sig] = String(token ?? "").split(".");
  if (!body || !sig || body.length > 800) return null;
  const want = await hmac(env.VOICE_CLONE_SECRET ?? "", body);
  let got: Uint8Array;
  try { got = unb64u(sig); } catch { return null; }
  if (got.length !== want.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want[i] ^ got[i];
  if (diff !== 0) return null;
  try {
    const t = JSON.parse(new TextDecoder().decode(unb64u(body))) as CloneToken;
    if (typeof t.exp !== "number" || t.exp < Math.floor(now / 1000) || t.kh !== keyHash.slice(0, 32) || typeof t.phrase !== "string") return null;
    return t;
  } catch { return null; }
}

/** The consent record the user can keep: a short id (hash of the token); the Worker keeps nothing. */
export const consentId = async (token: string) => (await sha256hex(token)).slice(0, 16);

export type CloneCheck = { ok: true; text: string; language: string } | { ok: false; status: number; code: string; error: string };

/** Validates the non-file fields of a speak request. Files are checked by the route (sizes, types). */
export function checkSpeakFields(f: { text?: unknown; language?: unknown; confirm?: unknown }): CloneCheck {
  const text = typeof f.text === "string" ? f.text.trim() : "";
  if (!text) return { ok: false, status: 400, code: "no_text", error: "Write the text to speak." };
  if (text.length > VOICE_CLONE_MAX_CHARS) return { ok: false, status: 400, code: "text_too_long", error: `Cloned voices read up to ${VOICE_CLONE_MAX_CHARS} characters at a time.` };
  const language = typeof f.language === "string" ? f.language : "";
  if (!(VOICE_CLONE_LANGUAGES as readonly string[]).includes(language)) return { ok: false, status: 400, code: "language_unsupported", error: `Cloned voices speak: ${VOICE_CLONE_LANGUAGES.join(", ")}.` };
  if (f.confirm !== VOICE_CLONE_OWN_VOICE) return { ok: false, status: 400, code: "consent_missing", error: "Confirm that this is your own voice, or that you hold the speaker's written permission." };
  return { ok: true, text, language };
}

/** Headers the upstream authenticates the Worker with: a timestamp and an HMAC of it (the upstream rejects stale ones). */
export async function upstreamHeaders(env: Env, now = Date.now()): Promise<Record<string, string>> {
  const ts = String(Math.floor(now / 1000));
  return { "x-clone-ts": ts, "x-clone-sig": b64u(await hmac(env.VOICE_CLONE_SECRET ?? "", `clone:${ts}`)) };
}

/** The upstream call's fetch timeout: it bounds both the wait and the GPU cost of one clone (the price floor uses it). */
export const CLONE_UPSTREAM_TIMEOUT_MS = 120_000;
/** One retry after this long, so a transient failure does not refund a call the GPU service already ran. */
const CLONE_RETRY_MS = 250;

/**
 * Calls the cloning upstream with one retry on a transient failure (money safety, 30 Nov 2026).
 *
 * The GPU service is charged the moment it runs, so a dropped connection or a single 5xx used to mean: the
 * buyer is refunded by the ledger AND we paid the vendor - nobody paid us. One retry rides that out. A
 * definitive refusal (4xx/422) is returned immediately: it is an answer, not a failure, and refunding it is
 * correct. Returns null only when the service did not answer twice - the route then answers 503 and the ledger
 * refunds, exactly as before.
 */
export async function callCloneUpstream(env: Env, body: FormData, headers: Record<string, string>): Promise<Response | null> {
  const url = `${(env as { VOICE_CLONE_UPSTREAM?: string }).VOICE_CLONE_UPSTREAM}/clone`;
  const init = () => ({ method: "POST", body, headers, signal: AbortSignal.timeout(CLONE_UPSTREAM_TIMEOUT_MS) });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, init());
      if (res.ok || res.status < 500 || attempt === 2) return res;
    } catch {
      if (attempt === 2) return null;
    }
    await new Promise((r) => setTimeout(r, CLONE_RETRY_MS));
  }
}
