// Agent memory (25 Oct 2026). Bazaar search that day: "agent memory" summed 52 payers over the top 20 and "key value store"
// 10, with nothing of ours. An agent that saves memory comes back to read it, which makes this the first tool whose buyers
// call it repeatedly by design. Values live in Workers KV under a one-way hash of the caller's namespace (a secret the agent
// chooses; anyone who knows it can read and write), expire after at most 30 days and can be deleted at any time.
import { entry, need, num, opt, type Entry } from "../family";
import { HttpError, type Env } from "../lib/env";
import { runAi } from "../lib/ai";

/** BGE-M3, the model /ai/embed already sells, so recall adds no upstream and no secret. */
const EMBED = "@cf/baai/bge-m3";
/** A note's stored shape: its text and the vector that lets a search rank it. */
type Note = { text: string; v: number[] };

/** One bge-m3 embedding, or a 502 naming the failure. Nothing is charged when it fails. */
async function embed(env: Env, text: string): Promise<number[]> {
  const out = await runAi<{ data?: number[][] }>(env, EMBED, { text: [text.slice(0, 4_000)] });
  const v = out?.data?.[0];
  if (!Array.isArray(v) || !v.length || typeof v[0] !== "number") throw new HttpError(502, "the embedding model did not answer; nothing was charged");
  return v;
}

const NS = /^[A-Za-z0-9_-]{16,128}$/;
// The published examples use this namespace. It is read-only and holds one fixed value, so the example calls (the Bazaar
// listing payment and a buyer's first try) always answer, and nobody can leave content in a namespace others read.
export const DEMO_NS = "demo-agent-memory-7f3c9a21";
const DEMO: Record<string, string> = { "user-preferences": "{\"language\":\"en\",\"units\":\"metric\"}" };
const DEMO_META = { updatedAt: "2026-10-25T00:00:00.000Z", expiresAt: null, size: 34, demo: true, note: "This is the read-only demo namespace from the examples. Choose your own namespace to save values." };
const MAX_VALUE = 8000, MAX_KEY = 200, MAX_DAYS = 30;
type Meta = { updatedAt: string; expiresAt: string; size: number };
type Kv = Pick<KVNamespace, "get" | "put" | "delete" | "list" | "getWithMetadata">;

const store = (env: Env): Kv | null => env.TRIALS ?? null;

async function nsPrefix(raw: string) {
  if (!NS.test(raw)) throw new HttpError(400, "namespace must be 16 to 128 letters, digits, - or _: a secret you choose, like a password (anyone who knows it can read it)");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`agent-memory:${raw}`));
  return `mem:${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}:`;
}

function keyOf(raw: string) {
  const k = raw.trim();
  if (!k || k.length > MAX_KEY || /[\u0000-\u001f\u007f]/.test(k)) throw new HttpError(400, `key must be 1 to ${MAX_KEY} characters without control characters`);
  return k;
}

export async function memorySet(kv: Kv | null, ns: string, key: string, value: string, days: number) {
  const prefix = await nsPrefix(ns), k = keyOf(key);
  if (ns === DEMO_NS) return { key: k, saved: false, ...DEMO_META, size: value.length };
  if (!kv) throw new HttpError(503, "memory storage is not available right now; nothing was charged");
  if (value.length > MAX_VALUE) throw new HttpError(400, `value must be at most ${MAX_VALUE} characters`);
  const now = new Date();
  const meta: Meta = { updatedAt: now.toISOString(), expiresAt: new Date(now.getTime() + days * 86_400_000).toISOString(), size: value.length };
  await kv.put(prefix + k, value, { expirationTtl: Math.round(days * 86_400), metadata: meta });
  return { key: k, saved: true, ...meta };
}

export async function memoryGet(kv: Kv | null, ns: string, key: string) {
  const prefix = await nsPrefix(ns), k = keyOf(key);
  if (ns === DEMO_NS) {
    if (!Object.hasOwn(DEMO, k)) throw new HttpError(404, `the demo namespace holds only "user-preferences"; nothing was charged`);
    return { key: k, value: DEMO[k], ...DEMO_META };
  }
  if (!kv) throw new HttpError(503, "memory storage is not available right now; nothing was charged");
  const hit = await kv.getWithMetadata<Meta>(prefix + k, "text");
  if (hit.value === null) throw new HttpError(404, `no value saved under "${k.slice(0, 60)}" in this namespace (it may have expired); nothing was charged`);
  return { key: k, value: hit.value, ...(hit.metadata ?? {}) };
}

export async function memoryList(kv: Kv | null, ns: string, startsWith?: string, cursor?: string) {
  const prefix = await nsPrefix(ns);
  const extra = startsWith ? keyOf(startsWith) : "";
  if (ns === DEMO_NS) { const keys = Object.keys(DEMO).filter((k) => k.startsWith(extra)).map((k) => ({ key: k, ...DEMO_META, size: DEMO[k].length })); return { keys, count: keys.length, cursor: null }; }
  if (!kv) throw new HttpError(503, "memory storage is not available right now; nothing was charged");
  let page: Awaited<ReturnType<Kv["list"]>>;
  try { page = await kv.list<Meta>({ prefix: prefix + extra, limit: 100, ...(cursor ? { cursor } : {}) }); }
  catch (e) { if (cursor) throw new HttpError(400, "cursor is not one this list returned; nothing was charged"); throw e; }
  return {
    keys: page.keys.map((k) => ({ key: k.name.slice(prefix.length), ...(k.metadata ?? {}) })),
    count: page.keys.length,
    cursor: page.list_complete ? null : (page as { cursor?: string }).cursor ?? null,
  };
}

export async function memoryDelete(kv: Kv | null, ns: string, key: string) {
  const prefix = await nsPrefix(ns), k = keyOf(key);
  if (ns === DEMO_NS) return { key: k, deleted: false, demo: true, note: DEMO_META.note };
  if (!kv) throw new HttpError(503, "memory storage is not available right now; nothing was charged");
  const existed = (await kv.get(prefix + k)) !== null;
  await kv.delete(prefix + k);
  return { key: k, deleted: existed };
}

const NS_PARAM = { type: "string", description: "Your namespace: a secret of 16 to 128 letters, digits, - or _ that you choose and reuse. Anyone who knows it can read and write it, so treat it like a password; send it in a POST body to keep it out of URLs.", required: true, example: "demo-agent-memory-7f3c9a21" } as const;
const KEY_PARAM = { type: "string", description: "The key, up to 200 characters", required: true, example: "user-preferences" } as const;
const NOTE = "Values are kept until they expire (at most 30 days) or are deleted; reads anywhere may lag a write made elsewhere by up to a minute.";

/**
 * Semantic recall (5 Dec 2026). The four tools above store and return values by key; nothing of ours could find a
 * saved note by MEANING, which is the job an agent actually has at the start of a run ("what do I already know about
 * this?"). These two add it on the SAME store and the SAME namespace secret, rather than a second family.
 *
 * Both run one embedding: a note is embedded once, on write, so a recall embeds only the query and never re-reads the
 * store. That is why they cost what /ai/embed costs - the model call is the price, not the KV row. Priced at $0.01
 * (AI_PRICE in routes/ai-text.ts): $0.002, the price of a pure KV tool, would be below the cost of the model call.
 */
export async function memoryNote(kv: Kv | null, ns: string, key: string, text: string, days: number, env: Env) {
  const prefix = await nsPrefix(ns), k = keyOf(key);
  if (!kv) throw new HttpError(503, "memory storage is not available right now; nothing was charged");
  if (text.length > MAX_VALUE) throw new HttpError(400, `value must be at most ${MAX_VALUE} characters`);
  const note: Note = { text, v: await embed(env, text) };
  const now = new Date();
  const meta: Meta = { updatedAt: now.toISOString(), expiresAt: new Date(now.getTime() + days * 86_400_000).toISOString(), size: text.length };
  await kv.put(prefix + k, JSON.stringify(note), { expirationTtl: Math.round(days * 86_400), metadata: meta });
  return { key: k, saved: true, ...meta, note: `Recall it with /memory/recall by describing it. Plain values saved with /memory/set are not searched: they carry no vector.` };
}

/** Cosine similarity, in [-1, 1]. Rounded to 3 places so an answer is stable across calls. */
function similarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (!na || !nb) return 0;
  return Math.round((dot / (Math.sqrt(na) * Math.sqrt(nb))) * 1000) / 1000;
}

export async function memoryRecall(kv: Kv | null, ns: string, query: string, limit: number, env: Env) {
  const prefix = await nsPrefix(ns);
  if (!kv) throw new HttpError(503, "memory storage is not available right now; nothing was charged");
  const queryVec = await embed(env, query);
  let page: Awaited<ReturnType<Kv["list"]>>;
  try { page = await kv.list({ prefix, limit: 200 }); }
  catch (e) { throw e instanceof HttpError ? e : new HttpError(503, "memory storage could not be read; nothing was charged"); }
  const scored: { key: string; score: number; text: string; updatedAt: string }[] = [];
  for (const k of page.keys) {
    const raw = await kv.get(k.name);
    if (!raw) continue;
    let note: Note;
    try { note = JSON.parse(raw) as Note; } catch { continue; } // a plain /memory/set value: no vector, not searchable
    if (!note?.text || !Array.isArray(note.v)) continue;
    scored.push({ key: k.name.slice(prefix.length), score: similarity(queryVec, note.v), text: note.text.slice(0, 1_000), updatedAt: String((k.metadata as Meta | undefined)?.updatedAt ?? "") });
  }
  scored.sort((a, b) => b.score - a.score);
  return { query, count: Math.min(limit, scored.length), results: scored.slice(0, limit),
    notice: "Cosine similarity between embeddings, not a probability; an empty result means nothing close is saved. Only notes saved with /memory/note are searched." };
}

export const MEMORY: Entry[] = [
  entry("/memory/set", "Agent memory, save: key value store for agents",
    `Save a value (up to 8,000 characters of text or JSON) under a key in your own namespace, so an agent can remember facts, preferences or task state between runs. Overwrites an existing key; expires after 1 to 30 days (default 30). ${NOTE} Use to persist what an agent learned for a later call to memory_get.`,
    ["agent-memory", "key-value-store", "kv-store", "memory", "storage"], {
      namespace: NS_PARAM, key: KEY_PARAM,
      value: { type: "string", description: "The text or JSON to save, up to 8,000 characters", required: true, example: "{\"language\":\"en\",\"units\":\"metric\"}" },
      days: { type: "string", description: "Days to keep it, 1 to 30 (default 30)", example: "30" },
    },
    { key: "user-preferences", saved: true, updatedAt: "2026-10-25T15:00:00.000Z", expiresAt: "2026-11-24T15:00:00.000Z", size: 34 },
    async (env, q) => memorySet(store(env), need(q, "namespace", 128), need(q, "key", MAX_KEY), need(q, "value", MAX_VALUE), num(q, "days", { min: 1, max: MAX_DAYS, fallback: MAX_DAYS })),
    "$0.002"),

  entry("/memory/get", "Agent memory, recall: read a saved value",
    `Read the value saved under a key in your namespace with /memory/set, with when it was saved and when it expires. A key that was never saved or has expired is a 422 and is not charged. ${NOTE} Use to recall what an agent saved in an earlier run.`,
    ["agent-memory", "memory-recall", "key-value-store", "kv-store", "memory"], { namespace: NS_PARAM, key: KEY_PARAM },
    { key: "user-preferences", value: "{\"language\":\"en\",\"units\":\"metric\"}", updatedAt: "2026-10-25T15:00:00.000Z", expiresAt: "2026-11-24T15:00:00.000Z", size: 34 },
    async (env, q) => memoryGet(store(env), need(q, "namespace", 128), need(q, "key", MAX_KEY)),
    "$0.002"),

  entry("/memory/list", "Agent memory, list keys: what a namespace holds",
    `List up to 100 keys saved in your namespace, optionally only those starting with a prefix, with their size, save time and expiry; pass the returned cursor for the next page. Values are not included (read them with /memory/get). ${NOTE} Use to see what an agent has saved.`,
    ["agent-memory", "key-value-store", "kv-store", "memory", "list-keys"], {
      namespace: NS_PARAM,
      prefix: { type: "string", description: "Only keys that start with this text", example: "user-" },
      cursor: { type: "string", description: "The cursor from the previous page of this list", example: "cursor-from-previous-page" },
    },
    { keys: [{ key: "user-preferences", updatedAt: "2026-10-25T15:00:00.000Z", expiresAt: "2026-11-24T15:00:00.000Z", size: 34 }], count: 1, cursor: null },
    async (env, q) => memoryList(store(env), need(q, "namespace", 128), opt(q, "prefix", MAX_KEY), opt(q, "cursor", 1000)),
    "$0.002"),

  entry("/memory/delete", "Agent memory, delete a key",
    `Delete the value saved under a key in your namespace now, before it expires. Answers deleted: false when there was nothing to delete. ${NOTE} Use to forget a fact or clear task state.`,
    ["agent-memory", "key-value-store", "kv-store", "memory", "delete"], { namespace: NS_PARAM, key: KEY_PARAM },
    { key: "user-preferences", deleted: true },
    async (env, q) => memoryDelete(store(env), need(q, "namespace", 128), need(q, "key", MAX_KEY)),
    "$0.002"),

  entry("/memory/note", "Agent memory, note: save a fact to recall",
    `Save a note (up to 4,000 characters) under a key in your own namespace so a later call can find it by MEANING, not by key: it is embedded once, on write, with the BGE-M3 model /ai/embed sells. Overwrites the same key; expires after 1 to 30 days (default 30). ${NOTE} Use to keep what an agent learned for /memory/recall.`,
    ["agent-memory", "semantic-memory", "vector-search", "recall", "memory", "agentic"], {
      namespace: NS_PARAM, key: KEY_PARAM,
      text: { type: "string", description: "The note to remember, up to 4,000 characters", required: true, example: "The owner wants Swedish invoices in SEK, not USD." },
      days: { type: "string", description: "Days to keep it, 1 to 30 (default 30)", example: "30" },
    },
    { key: "user-prefers-metric", saved: true, updatedAt: "2026-12-05T15:00:00.000Z", expiresAt: "2027-01-04T15:00:00.000Z", size: 52, note: "Recall it with /memory/recall by describing it. Plain values saved with /memory/set are not searched: they carry no vector." },
    async (env, q) => memoryNote(store(env), need(q, "namespace", 128), need(q, "key", MAX_KEY), need(q, "text", MAX_VALUE), num(q, "days", { min: 1, max: MAX_DAYS, fallback: MAX_DAYS }), env),
    "$0.01"),

  entry("/memory/recall", "Agent memory, recall a note by meaning",
    `Find notes saved with /memory/note by DESCRIBING them, in any language: the closest come back with their text and a cosine similarity score (1 = identical). The query is embedded once; the store is not re-read. Use to reload what an agent already knows at the start of a run, or to check mid-run before learning it twice.`,
    ["agent-memory", "semantic-memory", "vector-search", "recall", "memory", "agentic"], {
      namespace: NS_PARAM,
      query: { type: "string", description: "What to recall, in any language: a description is better than the exact words", required: true, example: "what currency should invoices use" },
      limit: { type: "integer", description: "Notes to return, 1 to 10 (default 3)", example: 3 },
    },
    { query: "what currency should invoices use", count: 1, results: [{ key: "user-prefers-metric", score: 0.82, text: "The owner wants Swedish invoices in SEK, not USD.", updatedAt: "2026-12-05T15:00:00.000Z" }], notice: "Cosine similarity between embeddings, not a probability; an empty result means nothing close is saved. Only notes saved with /memory/note are searched." },
    async (env, q) => memoryRecall(store(env), need(q, "namespace", 128), need(q, "query", 1_000), num(q, "limit", { min: 1, max: 10, fallback: 3, integer: true }), env),
    "$0.01"),
];
