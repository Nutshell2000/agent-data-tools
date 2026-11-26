// Free keys by e-mail (the owner, 14 Nov 2026: "Yes, 100 a month"; 25 a month and switched off in production since
// 21 Nov 2026, because every sign-up sends an e-mail). A visitor leaves an address, gets one message with a link, and
// the link shows a key that makes FREE_KEY_CALLS_PER_MONTH (lib/free-calls.ts) successful calls each calendar month on the tools
// outside FREE_EXCLUDED_METERED (lib/capacity.ts; lib/credits.ts `issueFreeKey`, `spendCredits`). Why: every API this service is compared
// with gives 50-1,000 calls a month to an e-mailed key, and 23,978 refusals after our 3 keyless calls led to no sale.
//
// Only a hash of the address is kept: enough to give one address one key, not enough to write to anyone again.
// One exception, by the visitor's own choice (16 Nov 2026): the form has an unticked box "E-mail me about new tools and
// price changes". The address is then stored, with the time of consent, but only once the link in the message was
// opened (`freekey:optin:<address hash>` in the same KV). Until then the sign-up record holds it encrypted under a key
// derived from the link's token, which exists only in the message: an address that is never confirmed cannot be read
// by anyone and expires with the link. Nothing sends to these addresses yet; this change only records the consent.
// Off unless FREE_KEYS is "on" and both EMAIL (a send_email binding) and FREE_KEY_FROM are set, so nothing is
// offered that cannot be delivered.
import { Hono, type Context } from "hono";
import { takeIssueSlot } from "./issue-gate";
import type { Env } from "./env";
import { SUPPORT_EMAIL } from "../endpoints";
import { hashCreditKey, newCreditKey, planLinks, topUpLinks, utcMonth } from "./credits";
import { FREE_KEY_CALLS_PER_MONTH as FREE_KEY_CALLS, FREE_NOT_FOR, FREE_TOOLS_KIND, callerHash, utcDay } from "./free-calls";
import { prefersHtmlApi } from "./negotiate";
import { markStage } from "./funnel";
import { switchedOff } from "./switches";
import { giveBackFreeBudget, takeFreeBudget } from "./free-budget";

type C = Context<{ Bindings: Env }>;

/** Sign-ups one network address may start in a UTC day, and all of them together: a cap on mail sent, not on keys used. */
export const FREE_KEY_REQUESTS_PER_CALLER = 3;
export const FREE_KEY_REQUESTS_PER_DAY = 300;
/** How long the link in the message works. */
export const FREE_KEY_LINK_HOURS = 24;

export const freeKeysOn = (env: Pick<Env, "FREE_KEYS" | "FREE_KEY_FROM" | "EMAIL" | "TRIALS" | "METRICS">): boolean =>
  env.FREE_KEYS === "on" && Boolean(env.EMAIL && env.FREE_KEY_FROM && env.TRIALS && env.METRICS);

/**
 * Whether a free key's monthly calls are honoured (21 Nov 2026, owner: "only paid now"). Keys issued earlier keep their
 * paid balance, but their free calls follow the offer: off in the config or by the `free-keys` runtime switch, a free
 * key pays like any other key.
 */
export async function freeKeyCallsOn(env: Parameters<typeof freeKeysOn>[0] & Pick<Env, "TRIALS">): Promise<boolean> {
  return freeKeysOn(env) && !(await switchedOff(env, "free-keys"));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const sha256Hex = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * The address as one person has it, or null when it is not an address: lower case, a "+tag" dropped, and the dots
 * Gmail ignores removed, so the usual ways of writing one mailbox twice give the same key.
 */
export function normalEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const address = raw.trim().toLowerCase();
  if (address.length > 254 || !/^[^\s@<>()",;:\\]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(address) || address.includes("..")) return null;
  const at = address.lastIndexOf("@");
  let local = address.slice(0, at).split("+")[0];
  let domain = address.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replaceAll(".", "");
  return local ? `${local}@${domain}` : null;
}
export const emailHash = (normal: string) => sha256Hex(`free-key-email:${normal}`);

const pendingKey = (tokenHash: string) => `freekey:pending:${tokenHash}`;
/** Where a confirmed address that asked for news is kept: { email, consentAt, confirmedAt }. */
export const optInKey = (addressHash: string) => `freekey:optin:${addressHash}`;
export const OPT_IN_LABEL = "E-mail me about new tools and price changes (optional, at most monthly)";
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
const optInCipher = async (token: string) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`free-key-optin:${token}`)), "AES-GCM", false, ["encrypt", "decrypt"]);
/** The address, readable only with the token from the message (AES-GCM; the stored record is keyed by the token's hash). */
async function sealAddress(token: string, address: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await optInCipher(token), new TextEncoder().encode(address));
  return `${b64(iv)}:${b64(new Uint8Array(sealed))}`;
}
async function openAddress(token: string, sealed: string): Promise<string | null> {
  try {
    const [iv, data] = sealed.split(":");
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await optInCipher(token), unb64(data)));
  } catch { return null; }
}
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Counts one sign-up for this address and the day; false when either is used up. KV: close enough for a mail cap. */
async function withinLimits(env: Env, kv: KVNamespace, ip: string | undefined): Promise<boolean> {
  const day = utcDay();
  const caller = await callerHash(ip ?? "unknown");
  const callerKey = `freekey:rate:${day}:${caller}`;
  const totalKey = `freekey:total:${day}`;
  const [mine, all] = await Promise.all([kv.get(callerKey), kv.get(totalKey)]);
  if (Number(mine ?? 0) >= FREE_KEY_REQUESTS_PER_CALLER || Number(all ?? 0) >= FREE_KEY_REQUESTS_PER_DAY) return false;
  // Requests sent at the same moment all read the same KV number; the counted slot lets only the allowed ones on.
  if (await takeIssueSlot(env, "freekey", day, caller, FREE_KEY_REQUESTS_PER_CALLER) === false) return false;
  await Promise.all([
    kv.put(callerKey, String(Number(mine ?? 0) + 1), { expirationTtl: 2 * 86_400 }),
    kv.put(totalKey, String(Number(all ?? 0) + 1), { expirationTtl: 2 * 86_400 }),
  ]);
  return true;
}

function page(title: string, body: string, indexable = false, seo?: { origin: string; path: string; description: string }) {
  // 20 Nov 2026: /keys/free is indexable but had no canonical/og/description, unlike the other acquisition pages.
  const seoTags = seo
    ? `<meta name="description" content="${esc(seo.description)}"><link rel="canonical" href="${esc(seo.origin + seo.path)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(seo.description)}"><meta property="og:url" content="${esc(seo.origin + seo.path)}"><meta property="og:image" content="${esc(seo.origin)}/og-glyphcall.png"><meta name="twitter:card" content="summary_large_image">`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${indexable ? "" : `<meta name="robots" content="noindex">`}${seoTags}<meta name="referrer" content="no-referrer"><style>body{font:16px/1.5 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 16px;color:#1b1b1b;background:#fff}code,pre{background:#f2f2f2;padding:.1rem .3rem;border-radius:4px;overflow-wrap:anywhere}pre{padding:.75rem;white-space:pre-wrap}input[type=email]{font:inherit;padding:.5rem;width:100%;max-width:22rem;box-sizing:border-box}button{font:inherit;padding:.5rem .9rem;border:1px solid #1b1b1b;border-radius:6px;background:none;color:inherit;cursor:pointer}@media (prefers-color-scheme:dark){body{background:#151515;color:#eee}code,pre{background:#262626}button{border-color:#eee}}</style></head><body>${body}</body></html>`;
}

const WHAT = `${FREE_KEY_CALLS} successful calls each calendar month, for as long as you use it. Failed calls do not count. It runs ${FREE_TOOLS_KIND} (PDF and page text, company and VAT checks, DNS, prices, chain reads and the rest), ${FREE_NOT_FOR}: those need credits on the key.`;
const PRIVACY = `We keep a hash of your address so one address gets one key, and we send this one message. The address itself is stored only if you tick the box for news, and only once you have opened the link; to be removed later, write to ${SUPPORT_EMAIL}.`;

export const freeKeys = new Hono<{ Bindings: Env }>();

freeKeys.get("/keys/free", (c) => {
  const on = freeKeysOn(c.env);
  const origin = new URL(c.req.url).origin;
  if (!prefersHtmlApi(c.req.header("accept"), c.req.header("user-agent"))) {
    return c.json(on
      ? { freeKey: true, callsEachMonth: FREE_KEY_CALLS, what: WHAT, how: `POST ${origin}/keys/free with JSON {"email":"you@example.com"}; open the link in the message to see the key`, updates: `Optional: add "updates": true to the JSON to be e-mailed about new tools and price changes (at most monthly).`, privacy: PRIVACY }
      : { freeKey: false, note: `Free keys are not offered right now. Try one of the ${FREE_TOOLS_KIND} without a key, or buy credits from $1 at ${origin}/credits.` }, on ? 200 : 404);
  }
  if (!on) return c.html(page("Free API key", `<h1>Free keys are not offered right now</h1><p>You can try the ${FREE_TOOLS_KIND} without a key, or <a href="/credits">buy credits from $1</a>.</p>`), 404);
  return c.html(page(`Free API key: ${FREE_KEY_CALLS} calls a month`, `<h1>A free API key: ${FREE_KEY_CALLS} calls a month</h1><p>${esc(WHAT)}</p>
<form method="post" action="/keys/free"><p><label>Your e-mail address<br><input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label></p><p><label><input type="checkbox" name="updates" value="1"> ${esc(OPT_IN_LABEL)}</label></p><p><button type="submit">Send me the link</button></p></form>
<p>${esc(PRIVACY)} <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p><p>Need more? <a href="/credits">Credits from $1, or a monthly plan</a>; they go on the same key.</p>`, true, { origin, path: "/keys/free", description: `A free API key for ${FREE_KEY_CALLS} calls a month on ${FREE_TOOLS_KIND}. No card, no account: just your e-mail.` }));
});

freeKeys.post("/keys/free", async (c) => {
  c.header("Cache-Control", "no-store");
  const html = prefersHtmlApi(c.req.header("accept"), c.req.header("user-agent"));
  const answer = (status: 200 | 400 | 404 | 429 | 503, title: string, text: string) => html
    ? c.html(page(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p>`), status)
    : c.json(status === 200 ? { sent: true, note: text } : { error: text }, status);
  if (!freeKeysOn(c.env) || await switchedOff(c.env, "free-keys")) return answer(404, "Free keys are not offered right now", "Try a tool without a key, or buy credits at /credits.");
  const type = c.req.header("content-type") ?? "";
  const input = (type.includes("json")
    ? await c.req.json().catch(() => null) as { email?: unknown; updates?: unknown } | null
    : await c.req.parseBody().catch(() => null) as { email?: unknown; updates?: unknown } | null) ?? {};
  const sent = input.email;
  // The box is unticked unless the visitor ticks it: a missing field, "0" or false all mean no.
  const wantsNews = input.updates === true || input.updates === "1" || input.updates === "on";
  const normal = normalEmail(sent);
  if (!normal) return answer(400, "That is not an e-mail address", "Send one address, such as you@example.com.");
  const kv = c.env.TRIALS!;
  if (!await withinLimits(c.env, kv, c.req.header("cf-connecting-ip")).catch(() => false)) return answer(429, "Too many sign-ups from here today", "Try again tomorrow (UTC), or buy credits at /credits.");
  // The message is the cost of a sign-up: its worst case is charged to the day's budget of all free work first.
  if (!await takeFreeBudget(c.env, "free-key-email")) return answer(429, "Too many sign-ups today", "Try again tomorrow (UTC), or buy credits at /credits.");
  const token = newToken();
  await kv.put(pendingKey(await sha256Hex(token)), JSON.stringify({ emailHash: await emailHash(normal), at: new Date().toISOString(), ...(wantsNews ? { optIn: await sealAddress(token, String(sent).trim()) } : {}) }), { expirationTtl: FREE_KEY_LINK_HOURS * 3600 });
  const origin = new URL(c.req.url).origin;
  const link = `${origin}/keys/free/confirm?token=${token}`;
  try {
    // The message goes to the address as typed; only its hash was stored above.
    await c.env.EMAIL!.send({
      to: String(sent).trim(), from: c.env.FREE_KEY_FROM!, subject: "Your free API key",
      text: `Open this link to see your free API key (${FREE_KEY_CALLS} calls a month):\n\n${link}\n\nThe link works for ${FREE_KEY_LINK_HOURS} hours. If you did not ask for a key, ignore this message; nothing else will be sent.\n${wantsNews ? `\nYou ticked the box for news about new tools and price changes (at most monthly). It counts only once you open the link; to stop it later, write to ${SUPPORT_EMAIL}.\n` : ""}`,
    });
  } catch (e) {
    console.error(`free key: mail not sent (${(e as { code?: string })?.code ?? "error"})`);
    await giveBackFreeBudget(c.env, "free-key-email");
    return answer(503, "The message could not be sent", "Nothing was created. Try again in a few minutes.");
  }
  return answer(200, "Check your inbox", `We sent a link to that address. Open it within ${FREE_KEY_LINK_HOURS} hours to see your key.`);
});

freeKeys.get("/keys/free/confirm", async (c) => {
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  const html = prefersHtmlApi(c.req.header("accept"), c.req.header("user-agent"));
  const fail = (status: 400 | 404 | 503, text: string) => html ? c.html(page("Free API key", `<h1>Not ready</h1><p>${esc(text)}</p>`), status) : c.json({ error: text }, status);
  if (!freeKeysOn(c.env) || await switchedOff(c.env, "free-keys")) return fail(404, "Free keys are not offered right now.");
  const token = c.req.query("token") ?? "";
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return fail(400, "This link is not complete. Open the link from the message again.");
  const kv = c.env.TRIALS!;
  const pending = await kv.get(pendingKey(await sha256Hex(token)), "json").catch(() => null) as { emailHash?: string; at?: string; optIn?: string } | null;
  if (!pending?.emailHash) return fail(400, `This link has expired or was never issued. Ask for a new one at /keys/free.`);
  const store = c.env.METRICS!.get(c.env.METRICS!.idFromName("credits"));
  const fresh = newCreditKey();
  const issued = await store.issueFreeKey({ emailHash: pending.emailHash, key: fresh, keyHash: await hashCreditKey(fresh), perMonth: FREE_KEY_CALLS, month: utcMonth() }).catch((e: unknown) => { console.error("free key: ledger unavailable", e); return null; });
  if (!issued) return fail(503, "The key cannot be made right now. Open the link again in a few minutes.");
  if (!issued.repeated) markStage("free_key_issued");
  // The link was opened, so the address is confirmed: keep it now if the box was ticked (the first consent stays).
  if (pending.optIn) {
    const email = await openAddress(token, pending.optIn);
    const now = new Date().toISOString();
    if (email && !await kv.get(optInKey(pending.emailHash)).catch(() => "unknown")) await kv.put(optInKey(pending.emailHash), JSON.stringify({ email, consentAt: pending.at ?? now, confirmedAt: now })).catch(() => console.error("free key: the news opt-in was not stored"));
  }
  const origin = new URL(c.req.url).origin;
  if (!issued.key) return fail(400, "This address already has a key, and it was replaced since it was first shown. Use your current key; its allowance is at /credits/balance.");
  // 19 Nov 2026: the page promises credits are "added to this same key", but plain /credits links issue a NEW key on
  // claim. Build the pack/plan links with this key's topup reference so Stripe's client_reference_id routes the grant
  // back to the same key — the same mechanism the claim page and insufficient-credit errors already use.
  const freeKeyHash = await hashCreditKey(issued.key);
  const packs = topUpLinks(freeKeyHash).map((l) => `<a class="buy" href="${esc(l.buy)}">${esc(l.price)}: ${l.credits.toLocaleString("en-US")} credits</a>`).join("");
  const plans = planLinks(freeKeyHash).map((l) => `<a class="buy" href="${esc(l.buy)}">${esc(l.price)}: ${l.creditsEachMonth.toLocaleString("en-US")} credits each month</a>`).join("");
  const upgradeLinks = `${packs}${plans ? `<br>${plans}` : ""}`;
  const upgrades = topUpLinks(freeKeyHash);
  // A machine client reading addCredits must land on the cheapest same-key pack, not the generic page that issues a
  // second key; the page text already promises credits are added to this key (19 Nov 2026).
  const result = { apiKey: issued.key, callsEachMonth: issued.perMonth, what: WHAT, mcpUrl: `${origin}/mcp/k/${issued.key}`, balance: `${origin}/credits/balance`, addCredits: upgrades[0]?.buy ?? `${origin}/credits`, topUp: upgrades.length ? upgrades : undefined, plans: plans ? planLinks(freeKeyHash) : undefined };
  if (!html) return c.json(result);
  return c.html(page("Your free API key", `<h1>Your free API key</h1><pre>${esc(issued.key)}</pre><p><strong>Save it now.</strong> Opening this link again within ${FREE_KEY_LINK_HOURS} hours shows the same key; after that, keep your own copy.</p><p>${esc(WHAT)}</p>
<h2>Use it</h2><pre>curl -H "Authorization: Bearer ${esc(issued.key)}" "${esc(origin)}/pdf/text?url=https://bitcoin.org/bitcoin.pdf&amp;pages=1"</pre><p>Send a file instead of a link:</p><pre>curl -H "Authorization: Bearer ${esc(issued.key)}" -H "Content-Type: application/pdf" --data-binary @invoice.pdf "${esc(origin)}/pdf/text"</pre>
<p>Calls left this month: <code>${esc(origin)}/credits/balance</code> with the same header. More calls or the tools a free key does not cover — these are added to <strong>this same key</strong>, so your apps keep working:</p><p>${upgradeLinks}</p><p><a href="/credits">See all options and prices</a>.</p>`));
});
