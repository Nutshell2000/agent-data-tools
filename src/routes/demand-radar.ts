// Demand radar (27 Nov 2026): for a task agents search for ("keyword ideas", "weather forecast", "sanctions check"),
// what the market pays today: the top listings in the Coinbase Bazaar search with their unique payers and calls over
// 30 days and their price, and how contested the task is. A committed snapshot (src/data/demand-radar.generated.ts,
// scripts/build-demand-radar.mjs), refreshed with each release; every answer names its date. Public Bazaar search fields
// only; no one's traffic or wallets, and none of our own caller data, is in it.
import { entry, num, opt, type Entry } from "../family";
import { DEMAND_RADAR, DEMAND_RADAR_AS_OF } from "../data/demand-radar.generated";

const STOP = new Set(["a", "an", "the", "of", "for", "to", "and", "in", "on", "by", "with", "my", "is"]);
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w && !STOP.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));

export type Contest = "open" | "moderate" | "crowded";
/** How contested a task is, from the unique payers of its leading listing: at most 5 open, at most 30 moderate, else crowded. */
export const contest = (leaderPayers: number): Contest => (leaderPayers <= 5 ? "open" : leaderPayers <= 30 ? "moderate" : "crowded");

type Row = (typeof DEMAND_RADAR)[number];
const shape = ([task, top]: Row) => {
  const prices = top.map((t) => t[4]).filter((p) => p > 0).sort((a, b) => a - b);
  const leaderPayers = Math.max(0, ...top.map((t) => t[2]));
  return {
    task, competition: contest(leaderPayers), leaderPayers30: leaderPayers, leaderCalls30: Math.max(0, ...top.map((t) => t[3])),
    ...(prices.length ? { medianPriceUsd: prices[Math.floor(prices.length / 2)], priceRangeUsd: [prices[0], prices[prices.length - 1]] } : {}),
    leaders: top.map(([name, host, payers30, calls30, price]) => ({ name, host, payers30, calls30, priceUsd: price })),
  };
};

/** The tasks closest to a phrase by shared words (all of the phrase's words first), most contested first among ties; no phrase: the biggest tasks. */
export function radar(q: string | undefined, count: number) {
  const asked = q ? words(q) : [];
  if (!asked.length) return [...DEMAND_RADAR].sort((a, b) => Math.max(...b[1].map((t) => t[2])) - Math.max(...a[1].map((t) => t[2]))).slice(0, count).map(shape);
  const scored = DEMAND_RADAR.map((row) => {
    const w = new Set(words(row[0]));
    const hit = asked.filter((a) => w.has(a)).length;
    return { row, hit, all: hit === asked.length, score: hit / (asked.length + w.size - hit) };
  }).filter((s) => s.hit > 0).sort((a, b) => Number(b.all) - Number(a.all) || b.score - a.score || Math.max(...b.row[1].map((t) => t[2])) - Math.max(...a.row[1].map((t) => t[2])));
  return scored.slice(0, count).map((s) => shape(s.row));
}

export const DEMAND_RADAR_TOOLS: Entry[] = [
  entry("/demand/radar", "Demand radar: what agents pay for a task, who sells it, how crowded it is",
    `For a task agents search for (keyword ideas, weather forecast, sanctions check, wallet balance…), the leading Coinbase Bazaar listings with their unique payers and calls over 30 days and their price, the median price and how contested the task is (open: the leader has at most 5 payers, moderate: at most 30, crowded: more). ${DEMAND_RADAR.length} tasks from a dated snapshot; leave q empty for the biggest tasks. Use to decide what to build or what to charge. Public Bazaar search data only.`,
    ["demand", "market-research", "pricing", "x402", "bazaar", "competition", "tool-market"], {
      q: { type: "string", description: "The task in a few words, for example keyword ideas; empty for the biggest tasks", example: "keyword ideas" },
      count: { type: "integer", description: "Tasks to return (1-20, default 8)", example: 5 },
    },
    {
      asOf: DEMAND_RADAR_AS_OF, query: "keyword ideas", count: 1,
      tasks: [{ task: "keyword ideas", competition: "moderate", leaderPayers30: 12, leaderCalls30: 40, medianPriceUsd: 0.01, priceRangeUsd: [0.002, 0.01], leaders: [{ name: "Keyword ideas", host: "example.com", payers30: 12, calls30: 40, priceUsd: 0.01 }] }],
      source: "Coinbase Bazaar search, 30-day unique payers and calls per listing",
    },
    (_env, q) => {
      const phrase = opt(q, "q", 120);
      const count = num(q, "count", { min: 1, max: 20, fallback: 8, integer: true });
      return { asOf: DEMAND_RADAR_AS_OF, ...(phrase ? { query: phrase } : {}), count: radar(phrase, count).length, tasks: radar(phrase, count), source: "Coinbase Bazaar search, 30-day unique payers and calls per listing; a dated snapshot, not live", tasksIndexed: DEMAND_RADAR.length };
    }, "$0.01"),
];
