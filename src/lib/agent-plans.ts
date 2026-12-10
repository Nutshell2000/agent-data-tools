// Agent monthly plans: one Stripe subscription grants credits to a key; the key pays any tool.
// These plans are presented per agent vertical so a buyer sees the calls their month buys
// (chain reads, page reads, company checks, weather calls, memory notes) instead of voice
// characters and hours. The Stripe URLs are the existing PLAN_LADDER links from lib/credits.ts;
// 1 credit = $0.001, so a plan's credits divided by a tool's price = calls per month.
// No new Stripe links are created here; the owner's existing links are reused.
// Unused credits carry over to the next month; cancel any time in Stripe's customer portal.

import { PLAN_LADDER, type LadderStep } from "./credits";
import type { Endpoint } from "../endpoints";

export interface AgentPlan {
  id: string;
  /** The agent job this plan covers. */
  vertical: "chain" | "read" | "kyb" | "weather" | "memory";
  name: string;
  tagline: string;
  /** The tool paths this plan's credits are most useful on. */
  tools: readonly string[];
  /** The price per call used to compute "calls per month" from credits. */
  pricePerCall: string;
  /** The unit a call is counted in ("chain reads", "pages", "checks", "calls", "notes"). */
  unit: string;
  /** What the plan covers, in agent terms. One sentence. */
  cover: (credits: number) => string;
  /** Longer description for the product page. */
  description: readonly string[];
  /** What this plan does not do. */
  limits: readonly string[];
  /** Discovery tags for Bazaar / catalog metadata. */
  tags: readonly string[];
}

/** The monthly plans agents can buy, per vertical. The Stripe link is shared across verticals;
 * only the "calls per month" framing changes. */
export const AGENT_PLANS: readonly AgentPlan[] = [
  {
    id: "chain-monthly",
    vertical: "chain",
    name: "Chain Data Monthly",
    tagline: "Blockchain reads for AI agents: balances, nonces, transfers, ENS, contract data on 16 chains. One key, one monthly payment.",
    tools: ["/base/balance", "/eth/balance", "/arb/balance", "/op/balance", "/polygon/balance", "/base/token-balance", "/eth/nonce", "/ens", "/base/gas"],
    pricePerCall: "$0.003",
    unit: "chain reads",
    cover: (credits) => `${Math.floor(Number(credits) / 3)} chain reads a month at $0.003 each — enough for a wallet monitor or an on-chain research agent`,
    description: [
      "ERC-20 token balances, native balances, nonces, block height, gas prices, transfers and ENS lookups across Base, Ethereum, Arbitrum, Optimism and Polygon.",
      "One GET per read; failed calls (bad address, unsupported chain, RPC error) are never charged.",
      "Priced at $0.003 per chain read — inside the band competitors already sell at ($0.001–$0.008).",
      "The same key pays every tool in the catalog, so chain reads can be mixed with page reads, company checks and weather calls.",
    ],
    limits: [
      "Chain data only: no trading, no transaction submission, no private mempool access.",
      "Reads are from public RPC endpoints; rate limits vary by chain.",
    ],
    tags: ["blockchain", "chain-reads", "erc20", "balance", "nonce", "ens", "gas", "web3", "api"],
  },
  {
    id: "read-monthly",
    vertical: "read",
    name: "Page Read Monthly",
    tagline: "Read web pages as clean Markdown or text for LLMs. One GET per URL, bot walls and JavaScript pages recovered in a hosted browser.",
    tools: ["/extract", "/extract/rendered", "/page/markdown", "/scrape", "/web/fetch", "/web/read", "/sitemap", "/pdf/text"],
    pricePerCall: "$0.002",
    unit: "pages",
    cover: (credits) => `${Math.floor(Number(credits) / 2)} page reads a month at $0.002 each — enough for a research agent or a small crawler`,
    description: [
      "Fetch any public web page and get clean Markdown or plain text: main content, headings, tables, code blocks and links.",
      "Bot walls, empty pages and JavaScript-only pages are retried in a hosted browser at no extra charge; if nothing can be read, the call is not charged.",
      "Up to 100,000 output characters a call; read one section by ID, or up to 200 pages through a sitemap.",
      "Priced at $0.002 per page read — the band where buying actually happens (0.89% quote-to-attempt conversion).",
    ],
    limits: [
      "Public pages only: no logins, paywalls or cookie consent.",
      "Sites that block automated readers stay blocked; the call fails and is not charged.",
    ],
    tags: ["web-scraping", "page-read", "markdown", "extract", "rag", "browser", "crawler", "api"],
  },
  {
    id: "kyb-monthly",
    vertical: "kyb",
    name: "Company Check Monthly",
    tagline: "Vet a business before you pay it: EU VAT, Swedish/Norwegian/Finnish/French company registers, OFAC sanctions, LEI. One GET per check.",
    tools: ["/vat/validate", "/se/company", "/no/company", "/fi/company", "/fr/company", "/sanctions/check", "/lei/lookup", "/check/counterparty"],
    pricePerCall: "$0.002",
    unit: "checks",
    cover: (credits) => `${Math.floor(Number(credits) / 2)} company checks a month at $0.002 each — enough for a KYB or procurement agent`,
    description: [
      "EU VAT numbers validated against the European Commission's VIES service, with the registered name and address.",
      "Company registers of Sweden, Norway, Finland and France: legal form, status, bankruptcy, registration date, industry codes, address.",
      "OFAC SDN sanctions screening of a person or company name, with a block / review / pass verdict.",
      "Legal Entity Identifiers from GLEIF by LEI or company name.",
      "Priced at $0.002 per company check — below the price where buying stops ($0.01 converts 89× worse).",
    ],
    limits: [
      "Public register facts only: not a credit report, no credit score, no personal data about owners.",
      "Sanctions screening is an aid, not legal advice; it covers the OFAC SDN list.",
    ],
    tags: ["kyb", "company-check", "vat", "sanctions", "ofac", "lei", "compliance", "procurement", "api"],
  },
  {
    id: "weather-monthly",
    vertical: "weather",
    name: "Weather Monthly",
    tagline: "Current weather and 48-hour forecasts for any city, by name or coordinates. From the Norwegian Meteorological Institute.",
    tools: ["/weather", "/weather/forecast"],
    pricePerCall: "$0.002",
    unit: "calls",
    cover: (credits) => `${Math.floor(Number(credits) / 2)} weather calls a month at $0.002 each — enough for a weather agent or a logistics bot`,
    description: [
      "Current weather by city name or latitude/longitude: temperature, conditions, precipitation, wind, humidity, cloud cover, air pressure.",
      "Hourly forecast for up to 48 hours.",
      "City names resolve via Wikidata.",
      "Priced at $0.002 per weather call — we hold #1–#3 on Mercator's 'current weather in a city' task wording.",
    ],
    limits: [
      "Public forecast data only; no historical archives beyond the forecast window.",
      "The data source may be slow or unavailable; a timed-out call is not charged.",
    ],
    tags: ["weather", "forecast", "meteorological", "climate", "api"],
  },
  {
    id: "memory-monthly",
    vertical: "memory",
    name: "Memory Monthly",
    tagline: "Save and recall agent notes by meaning. Semantic search over saved notes with BGE-M3 embeddings; one key, one monthly payment.",
    tools: ["/memory/note", "/memory/recall", "/memory/set", "/memory/get", "/memory/list", "/memory/delete"],
    pricePerCall: "$0.01",
    unit: "notes",
    cover: (credits) => `${Math.floor(Number(credits) / 10)} memory calls a month at $0.01 each — enough for a stateful agent that remembers across sessions`,
    description: [
      "/memory/note saves a note (up to 4,000 characters) with a BGE-M3 embedding, indexed once on write.",
      "/memory/recall embeds a query and returns the closest saved notes in a namespace, ranked by cosine similarity with text and score.",
      "Namespace-scoped: multiple agents or users can keep separate note spaces.",
      "Priced at $0.01 per memory call because each recall runs an embedding model — above the $0.002 band where per-call buying converts, so a monthly plan is the right way to buy it.",
    ],
    limits: [
      "Notes are text only (up to 4,000 characters); no files or images.",
      "Recall returns the closest notes by similarity, not an exact keyword search.",
    ],
    tags: ["memory", "agent-memory", "semantic-search", "embeddings", "bge-m3", "stateful-agent", "api"],
  },
] as const;

/** The monthly subscription ladder, shared with the voice plans. A plan grants its credits to one key
 * every month; the key spends them on any tool. These links are the owner's existing Stripe links. */
export const MONTHLY_PLANS = PLAN_LADDER;

/** How many calls this plan's credits buy for one tool at the given per-call price, for hints. */
export function callsPerMonth(credits: number, pricePerCall: string): number {
  const micro = Number(pricePerCall.slice(1)) * 1000; // "$0.003" -> 3000 micros
  return Math.floor((credits * 1000) / micro); // credits are $0.001 each
}

/** Find an agent plan by id. */
export const findAgentPlan = (id: string) => AGENT_PLANS.find((p) => p.id === id);

/** The Stripe checkout URL for a ladder step, tagged with where the buyer came from. */
export function planUrl(step: LadderStep, placement: string): string {
  const link = new URL(step.url);
  link.searchParams.set("utm_source", "glyphcall");
  link.searchParams.set("utm_medium", "website");
  link.searchParams.set("utm_campaign", "agent-plans");
  link.searchParams.set("utm_content", placement);
  return link.href;
}
