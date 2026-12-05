// Embeddings for agent memory (4 Dec 2026). /agent/memory/search recalls a note by meaning, which needs the note and
// the query in the same vector space: Workers AI's bge-m3, the same model /ai/embed already sells (routes/ai-text.ts
// EMBED_MODEL), so this adds no new upstream and no new secret. One call embeds the write once, and one call embeds
// the query: a recall never re-embeds the store.
//
// Where the money goes: /ai/embed costs $0.01 a call and this path is cheaper (a few hundred tokens), but it is
// Workers AI, so these tools are metered and stay out of the free calls (src/lib/capacity.ts) exactly like /ai/embed.
import { runAi } from "./ai";
import { HttpError, type Env } from "./env";

/** Same model /ai/embed sells, so memory recall adds no upstream. */
export const EMBED_MODEL = "@cf/baai/bge-m3";

/** Embeds texts, trimming to the input the model accepts. Returns one vector per text, or a 503 when it cannot. */
export async function embedTexts(env: Env, texts: string[]): Promise<number[]> {
  const res = await runAi<{ data?: { embedding?: unknown }[] }>(env, EMBED_MODEL, { text: texts.map((t) => t.slice(0, 8_000)) });
  const vec = res?.data?.[0]?.embedding;
  if (!Array.isArray(vec) || !vec.length || typeof vec[0] !== "number") throw new HttpError(503, "the embedding model did not answer; nothing was charged");
  return vec as number[];
}

/** Cosine similarity of two equal-length vectors, in [-1, 1]. */
export function similarity(a: readonly number[], b: readonly number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (!na || !nb) return 0;
  return Math.round((dot / (Math.sqrt(na) * Math.sqrt(nb))) * 1000) / 1000;
}