// Welcome post-payment buyers under the plan they actually bought.
import { readFile, writeFile } from "node:fs/promises";
const f = "src/lib/voice-pro.ts";
let s = await readFile(f, "utf8");
const pairs = [
  ['export type WelcomePlan = "transcribe" | "voice" | "bundle" | "developer" | "pack";',
   'export type WelcomePlan = "transcribe" | "voice" | "bundle" | "creator" | "pro" | "scale" | "developer" | "pack";'],
  ['  // Creator, Pro and Scale share one balance for voices and transcription, like the bundle.\n  if (PLAN_LADDER.some((p) => p.id !== "starter" && p.usdCents === usdCents && p.credits === credits)) return "bundle";',
   '  // Creator, Pro and Scale share one balance for voices and transcription, but keep their own names.\n  const ladder = PLAN_LADDER.find((p) => p.id !== "starter" && p.usdCents === usdCents && p.credits === credits);\n  if (ladder) return ladder.id;'],
  ['  if (plan === "bundle") return "Welcome to Voice and Transcribe Pro";',
   '  if (plan === "bundle") return "Welcome to Voice and Transcribe Pro";\n  if (plan === "creator") return "Welcome to Creator";\n  if (plan === "pro") return "Welcome to Pro";\n  if (plan === "scale") return "Welcome to Scale";'],
  ['  return plan === "voice" ? `${origin}/#k=${k}&go=studio-voices` : `${VOICE_SITE}/transcribe#k=${k}`;',
   '  return plan === "voice" ? `${origin}/#k=${k}&go=studio-voices` : `${VOICE_SITE}/transcribe#k=${k}`;'],
  ['  const order = plan === "voice" ? ["studio", "audiobook", "podcast", ...phone]\n  : plan === "bundle" ? ["transcribe", "subtitles", "studio", "audiobook"]',
   '  const ladder = plan === "creator" || plan === "pro" || plan === "scale";\n  const order = plan === "voice" ? ["studio", "audiobook", "podcast", ...phone]\n  : plan === "bundle" || ladder ? ["transcribe", "subtitles", "studio", "audiobook"]'],
  ['  const more = plan === "bundle" ?', '  const more = plan === "bundle" || ladder ?'],
  ['  else if (plan === "bundle") meter =', '  else if (plan === "bundle" || ladder) meter ='],
  ['  : plan === "bundle" ? "Both are on for this phone or computer."', '  : plan === "bundle" || ladder ? "Both are on for this phone or computer."'],
  ['<section class="meter" aria-label="${plan === "voice" ? "Your studio voice time" : "Your Pro time"}">',
   '<section class="meter" aria-label="${plan === "voice" ? "Your studio voice time" : "Your Pro time"}">'],
];
for (const [a, b] of pairs) {
  if (!s.includes(a)) throw new Error("missing: " + a.slice(0, 60));
  s = s.replace(a, b);
}
await writeFile(f, s);
const t = "src/lib/credit-routes.ts";
let c = await readFile(t, "utf8");
c = c.replace('refunds: `Credits do not expire. Purchases are final: the key and credits are delivered at once. A call that fails costs nothing, and a purchase that was not delivered is put right',
              'refunds: `Credits do not expire. Purchases are final: the key and credits are delivered at once. A call that fails costs nothing; if an order is not delivered, contact support with your payment e-mail');
await writeFile(t, c);
console.log("welcome plan names and refund wording fixed");
