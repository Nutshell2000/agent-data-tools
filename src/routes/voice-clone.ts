// Voice cloning routes (28 Nov 2026), OFF unless VOICE_CLONE=on; see lib/voice-clone.ts for the design and the rules.
// Not catalogued and not advertised: when the flag is off every path answers 404 exactly like an unknown path.
import { Hono } from "hono";
import type { Env } from "../lib/env";
import { apiKeyFrom, hashCreditKey } from "../lib/credits";
import { chargeCredits } from "../lib/credit-routes";
import { voiceKeyKind } from "../lib/voice-keys";
import {
  VOICE_CLONE_CHALLENGE_PATH, VOICE_CLONE_CONSENT_MAX_BYTES, VOICE_CLONE_PRICE, VOICE_CLONE_REF_MAX_BYTES, VOICE_CLONE_REF_MIN_BYTES,
  VOICE_CLONE_SPEAK_PATH, VOICE_CLONE_STATUS_PATH, VOICE_CLONE_TOKEN_SECONDS, callCloneUpstream, checkChallenge, checkSpeakFields, cloneOn,
  consentId, consentPhrase, signChallenge, upstreamHeaders,
} from "../lib/voice-clone";

export const voiceClone = new Hono<{ Bindings: Env }>();

const NOT_FOUND = { error: "Not found" };
const noStore = { "Cache-Control": "no-store" };

voiceClone.get(VOICE_CLONE_STATUS_PATH, (c) => cloneOn(c.env) ? c.json({ enabled: true, price: VOICE_CLONE_PRICE, challengeSeconds: VOICE_CLONE_TOKEN_SECONDS }, 200, noStore) : c.json(NOT_FOUND, 404, noStore));

/** Paid keys only. A free voice test/trial key never reaches the ledger and is refused here with the same words as no key. */
const paidKey = (c: { req: { header: (n: string) => string | undefined; query: (n: string) => string | undefined } }) => {
  const key = apiKeyFrom((n) => c.req.header(n), undefined);
  return key && !voiceKeyKind(key) ? key : undefined;
};

voiceClone.post(VOICE_CLONE_CHALLENGE_PATH, async (c) => {
  if (!cloneOn(c.env)) return c.json(NOT_FOUND, 404, noStore);
  const key = paidKey(c);
  if (!key) return c.json({ error: "Voice cloning needs a paid key.", code: "paid_key_required" }, 401, noStore);
  const phrase = consentPhrase();
  return c.json({ phrase, token: await signChallenge(c.env, await hashCreditKey(key), phrase), expiresInSeconds: VOICE_CLONE_TOKEN_SECONDS }, 200, noStore);
});

voiceClone.post(VOICE_CLONE_SPEAK_PATH, async (c, next) => {
  if (!cloneOn(c.env)) return c.json(NOT_FOUND, 404, noStore);
  const key = paidKey(c);
  if (!key) return c.json({ error: "Voice cloning needs a paid key.", code: "paid_key_required" }, 401, noStore);
  let form: FormData;
  try { form = await c.req.raw.clone().formData(); } catch { return c.json({ error: "Send the request as multipart form data.", code: "bad_form" }, 400, noStore); }
  const fields = checkSpeakFields({ text: form.get("text"), language: form.get("language"), confirm: form.get("confirm") });
  if (!fields.ok) return c.json({ error: fields.error, code: fields.code }, fields.status as 400, noStore);
  const token = await checkChallenge(c.env, String(form.get("token") ?? ""), await hashCreditKey(key));
  if (!token) return c.json({ error: "The consent step has expired or is not yours. Ask for a new sentence and read it again.", code: "consent_expired" }, 400, noStore);
  const reference = form.get("reference"), consent = form.get("consent");
  if (!(reference instanceof File) || !(consent instanceof File)) return c.json({ error: "Send both the reference recording and the recording of you reading the sentence.", code: "files_missing" }, 400, noStore);
  if (reference.size < VOICE_CLONE_REF_MIN_BYTES || reference.size > VOICE_CLONE_REF_MAX_BYTES) return c.json({ error: "The reference recording must be 5 to 30 seconds (under 6 MB).", code: "reference_size" }, 400, noStore);
  if (consent.size < 1000 || consent.size > VOICE_CLONE_CONSENT_MAX_BYTES) return c.json({ error: "The consent recording is missing or too long.", code: "consent_size" }, 400, noStore);
  // Charge only now that everything we can check ourselves passed; a failure from here on (status 400+) is refunded.
  return chargeCredits(c as never, VOICE_CLONE_PRICE, key, async () => {
    const out = new FormData();
    out.set("text", fields.text); out.set("language", fields.language); out.set("phrase", token.phrase);
    out.set("reference", reference, "reference"); out.set("consent", consent, "consent");
    // One retry on a transient failure (money safety, 30 Nov): the GPU service is charged the moment it runs, so
    // a dropped connection or one 5xx used to refund the buyer AND cost us the call. See callCloneUpstream.
    const up = await callCloneUpstream(c.env, out, await upstreamHeaders(c.env));
    if (!up) {
      c.res = c.json({ error: "The voice service did not answer. You were not charged; try again in a minute.", code: "upstream_unavailable" }, 503, noStore); return;
    }
    if (!up.ok) {
      // The upstream names its refusal (consent phrase did not match, voices differ, reference too short or noisy...). Pass the words through, never its internals.
      const j = (await up.json().catch(() => ({}))) as { error?: unknown; code?: unknown };
      c.res = c.json({ error: typeof j.error === "string" ? j.error.slice(0, 300) : "The voice could not be made.", code: typeof j.code === "string" ? j.code.slice(0, 40) : "clone_failed" }, up.status === 422 ? 422 : 502, noStore); return;
    }
    c.res = new Response(up.body, { status: 200, headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-AI-Generated": "true", "X-Voice-Clone": "synthetic", "X-Consent-Id": await consentId(String(form.get("token"))) } });
  });
});
