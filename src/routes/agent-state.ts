// Agent state (4 Dec 2026): keep state between runs, and recall it by meaning. Measured from the Mercator market:
// 1gateway.dev sells 153 endpoints and the market's largest single payment ($9.590 in one call) went to it; our 782
// tools hold nothing an agent can write to and read back, so a buyer that needs memory buys elsewhere and never sees us.
//
// Seven tools, priced at or below what that seller charges for the same job ($0.002-0.003):
//   /agent/kv/put, /agent/kv/get, /agent/kv/list, /agent/kv/delete — a key/value store that survives the run
//   /agent/memory/put, /agent/memory/search, /agent/memory/delete — notes recalled by meaning, not by key
//
// The store is Workers KV (the /page/publish precedent: no new Durable Object, no migration). A namespace is
// sc(scope) = SHA-256(account-salt : bucket : caller-address) (lib/agent-store.ts), so a caller reaches only its own
// state and learns nothing about anyone else's. The caller is the address the x402 payment came from, read from the
// payment header the paywall already verifies.
import { entry, need, num, opt, type Entry } from "../family";
import { HttpError, type Env } from "../lib/env";
import { MAX_VALUE, PAYER_INPUT, agentScope, daysParam, kvKey, listRows, normalizeKey, readRow, touchRow, writeRow } from "../lib/agent-store";
import { embedTexts, similarity } from "../lib/agent-embed";

async function scope(env: Env, q: (n: string) => string | undefined): Promise<string> {
  const s = await agentScope(env.TRIALS, q(PAYER_INPUT), (q("bucket") ?? "default").trim() || "default");
  if (!s) throw new HttpError(503, "agent state is unavailable in this environment; nothing was charged");
  return s;
}
const BUCKET = "default";
const KV_BUCKET = { type: "string", description: "Namespace for this state, 1-32 characters (default: default).", example: "research-42" } as const;
const KV_KEY = { type: "string", description: "The key, 1-64 characters of letters, digits, dot, dash or underscore.", required: true, example: "last-run" } as const;
const KV_DAYS = { type: "integer", description: "Days this row survives with no touch, 1 to 90 (default 7).", example: 7 } as const;

export const AGENT_STATE: Entry[] = [
  entry("/agent/kv/put", "Agent KV put: save state between runs",
    "Store a value your agent reads back on a later call: up to 8,000 characters, kept until its TTL ends. Use to keep a cursor, a config or a token between runs without a database. Scoped to your wallet.",
    ["agent-state", "key-value-store", "agent-memory", "persistence", "kv-store", "agentic"], {
      bucket: KV_BUCKET,
      key: KV_KEY,
      value: { type: "string", description: "The value to store, up to 8,000 characters (JSON is fine).", required: true, example: "{\"cursor\":1842,\"note\":\"read to the last article\"}" },
      days: KV_DAYS,
    },
    { bucket: BUCKET, key: "last-run", chars: 43, expiresAt: "2026-12-11T12:00:00.000Z", updatedAt: "2026-12-04T12:00:00.000Z", stored: true },
    async (env, q) => {
      const s = await scope(env, q);
      const key = normalizeKey(need(q, "key", 64));
      const value = need(q, "value", MAX_VALUE);
      const row = await writeRow(env.TRIALS!, s, key, value, daysParam(q("days")));
      return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, key, chars: row.v.length, stored: true, expiresAt: new Date(row.x).toISOString(), updatedAt: new Date(row.t).toISOString(), notice: "Scoped to your wallet; /agent/kv/get reads it back with the same bucket and key." };
    }, "$0.01"),

  entry("/agent/kv/get", "Agent KV get: read saved state back",
    "Read back a value written with /agent/kv/put. Use to resume a run where it stopped. Answers value=null when the key was never written or its TTL ended, so a caller can tell the two apart. Scoped to your wallet.",
    ["agent-state", "key-value-store", "agent-memory", "persistence", "kv-store", "agentic"], {
      bucket: KV_BUCKET,
      key: { ...KV_KEY, description: "The key written with /agent/kv/put." },
    },
    { bucket: BUCKET, key: "last-run", value: "{\"cursor\":1842,\"note\":\"read to the last article\"}", chars: 43, expiresAt: "2026-12-11T12:00:00.000Z", updatedAt: "2026-12-04T12:00:00.000Z", found: true },
    async (env, q) => {
      const s = await scope(env, q);
      const key = normalizeKey(need(q, "key", 64));
      const row = await readRow(env.TRIALS!, s, key);
      if (!row) return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, key, found: false, value: null, notice: "No row with this key in this bucket: never written or its TTL ended. Nothing was charged." };
      return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, key, found: true, value: row.v, chars: row.v.length, expiresAt: new Date(row.x).toISOString(), updatedAt: new Date(row.t).toISOString() };
    }, "$0.01"),

  entry("/agent/kv/list", "Agent KV list: list your saved keys",
    "List the keys your agent stored, newest first, with each row's size and expiry. Use before writing more state, to see what a run already has. At most 200 keys a call; the cursor continues. Scoped to your wallet.",
    ["agent-state", "key-value-store", "agent-memory", "persistence", "kv-store", "agentic"], {
      bucket: KV_BUCKET,
      cursor: { type: "string", description: "Continue from a previous answer's cursor.", example: "" },
    },
    { bucket: BUCKET, keys: [{ key: "last-run", chars: 43, expiresAt: "2026-12-11T12:00:00.000Z", updatedAt: "2026-12-04T12:00:00.000Z" }], count: 1, cursor: null },
    async (env, q) => {
      const s = await scope(env, q);
      const { rows, cursor } = await listRows(env.TRIALS!, s, 200, q("cursor")?.trim() || undefined);
      return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, count: rows.length, keys: rows, cursor };
    }, "$0.01"),

  entry("/agent/kv/delete", "Agent KV delete: delete saved state",
    "Delete one stored key. Use to drop state a run no longer needs. Answers deleted=false when the key was not there, so a caller never has to guess whether it worked. Scoped to your wallet.",
    ["agent-state", "key-value-store", "agent-memory", "persistence", "kv-store", "agentic"], {
      bucket: KV_BUCKET,
      key: { ...KV_KEY, description: "The key to delete." },
    },
    { bucket: BUCKET, key: "last-run", deleted: true },
    async (env, q) => {
      const s = await scope(env, q);
      const key = normalizeKey(need(q, "key", 64));
      const row = await readRow(env.TRIALS!, s, key);
      if (!row) return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, key, deleted: false, notice: "No row with this key in this bucket: nothing to delete. Nothing was charged." };
      await env.TRIALS!.delete(kvKey(s, key));
      return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, key, deleted: true };
    }, "$0.01"),

  entry("/agent/memory/put", "Agent memory put: save a note to recall",
    "Save a note your agent recalls later by meaning, not by key: up to 4,000 characters. Use for what an agent learned or a fact it must not lose. The text is embedded once, on write, so recall never re-reads the store.",
    ["agent-memory", "agent-state", "semantic-memory", "vector-search", "recall", "agentic"], {
      bucket: KV_BUCKET,
      id: { type: "string", description: "Name for this note, 1-64 characters (default: a generated one). Write the same id again to replace it.", example: "user-prefers-metric" },
      text: { type: "string", description: "The note to remember, up to 4,000 characters.", required: true, example: "The owner wants Swedish invoices in SEK, not USD." },
      days: KV_DAYS,
    },
    { bucket: BUCKET, id: "user-prefers-metric", stored: true, chars: 52, expiresAt: "2026-12-11T12:00:00.000Z", updatedAt: "2026-12-04T12:00:00.000Z" },
    async (env, q) => {
      const s = await scope(env, q);
      const text = need(q, "text", 4_000);
      const id = normalizeKey(q("id") ?? "", "id") || [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const row = await writeRow(env.TRIALS!, s, `${id}`, JSON.stringify({ text, v: await embedTexts(env, [text]) }), daysParam(q("days")));
      return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, id, stored: true, chars: text.length, expiresAt: new Date(row.x).toISOString(), updatedAt: new Date(row.t).toISOString(), notice: "Scoped to your wallet; /agent/memory/search recalls it by meaning." };
    }, "$0.01"),

  entry("/agent/memory/search", "Agent memory search: recall notes by meaning",
    "Recall saved notes by describing them, in any language: the closest come back with their text and a similarity score. Use to reload context at the start of a run, or mid-run to check what is already known.",
    ["agent-memory", "agent-state", "semantic-memory", "vector-search", "recall", "agentic"], {
      bucket: KV_BUCKET,
      query: { type: "string", description: "What to recall, in any language: describe it.", required: true, example: "what currency should invoices use" },
      limit: { type: "integer", description: "Notes to return, 1 to 10 (default 3).", example: 3 },
    },
    { bucket: BUCKET, query: "what currency should invoices use", results: [{ id: "user-prefers-metric", score: 0.82, text: "The owner wants Swedish invoices in SEK, not USD." }], count: 1 },
    async (env, q) => {
      const s = await scope(env, q);
      const query = need(q, "query", 1_000);
      const limit = num(q, "limit", { min: 1, max: 10, fallback: 3, integer: true });
      const page = await env.TRIALS!.list({ prefix: `agent:kv:${s}:`, limit: 500 });
      const scored = [];
      for (const k of page.keys) {
        const raw = await env.TRIALS!.get(k.name);
        if (!raw) continue;
        const row = JSON.parse(raw) as { v: string; x: number; t: number };
        if (row.x <= Date.now()) continue;
        let note: { text?: string; v?: number[] };
        try { note = JSON.parse(row.v); } catch { continue; }
        if (!note?.text || !Array.isArray(note.v)) continue;
        scored.push({ id: k.name.slice(`agent:kv:${s}:`.length), score: similarity(await embedTexts(env, [query]), note.v), text: note.text.slice(0, 1_000), updatedAt: new Date(row.t).toISOString() });
      }
      scored.sort((a, b) => b.score - a.score);
      return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, query, count: Math.min(limit, scored.length), results: scored.slice(0, limit), notice: "Cosine similarity, not a probability; empty results mean nothing close is stored." };
    }, "$0.01"),

  entry("/agent/memory/delete", "Agent memory delete: forget a saved note",
    "Delete one saved note by id. Answers deleted=false when it was not there. Use to remove a note that is no longer true. Scoped to your wallet.",
    ["agent-memory", "agent-state", "semantic-memory", "recall", "agentic"], {
      bucket: KV_BUCKET,
      id: { ...KV_KEY, description: "The note's id from /agent/memory/put or search." },
    },
    { bucket: BUCKET, id: "user-prefers-metric", deleted: true },
    async (env, q) => {
      const s = await scope(env, q);
      const id = normalizeKey(need(q, "id", 64));
      const row = await readRow(env.TRIALS!, s, id);
      if (!row) return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, id, deleted: false, notice: "No note with this id in this bucket: nothing to delete. Nothing was charged." };
      await env.TRIALS!.delete(kvKey(s, id));
      return { bucket: (q("bucket") ?? BUCKET).trim() || BUCKET, id, deleted: true };
    }, "$0.01"),
];