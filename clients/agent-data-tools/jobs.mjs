// Node-only durable job runner. The caller chooses the ID; retries must reuse it.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";
import { ORIGIN } from "./index.mjs";
import { baseOffer, walletPayer } from "./wallet-pay.mjs";

const recipes = { "weather-alerts": 2000, "screen-urls": 12000 };
const jobId = /^[a-z0-9][a-z0-9_-]{0,63}$/;
// The job's result is what an agent relays to the person who can pay, so each stop says what to do next.
const fund = checkout => `Not enough free calls or credits for the next step. $1 buys 1,000 credits: pay by card at ${checkout}, save the key as ADT_API_KEY (restart a running MCP server) and run this job ID again. Finished items are kept and not paid for twice.`;
const unconfirmed = "The $1 purchase is not confirmed. Run this job ID again to check it; no second purchase is sent for this ID. If the wallet shows no 1 USDC transfer after 10 minutes, nothing was paid: use a new job ID.";
function validate(spec) {
  if (!Object.hasOwn(recipes, spec?.recipe) || !Array.isArray(spec.items) || !spec.items.length || spec.items.length > 100)
    throw Error("Choose weather-alerts or screen-urls and supply 1–100 items.");
  for (const value of spec.items) {
    if (typeof value !== "string" || !value.trim() || value.length > 2048) throw Error("Invalid job item.");
    if (spec.recipe === "screen-urls" && !/^https?:\/\//i.test(value)) throw Error("Expected an HTTP(S) URL.");
  }
  if (spec.recipe === "weather-alerts" && !Number.isFinite(spec.thresholdC)) throw Error("Supply a finite thresholdC.");
  return { recipe: spec.recipe, items: spec.items, ...(spec.recipe === "weather-alerts" ? { thresholdC: spec.thresholdC } : {}) };
}
async function load(path) {
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") throw e; }
}
async function save(path, data) {
  const temp = path + "." + randomUUID();
  await writeFile(temp, JSON.stringify(data), { flag: "wx", mode: 0o600, flush: true });
  await rename(temp, path);
}
// An OS-held loopback lock is released even on process termination. A hash collision only refuses a run.
async function lock(path) {
  const port = 20000 + createHash("sha256").update(path).digest().readUInt32BE() % 40000;
  const server = createServer(socket => socket.destroy());
  await new Promise((ok, fail) => server.once("error", fail).listen(port, "127.0.0.1", ok));
  return server;
}

/** Optional $1 funding authorization, restricted to one named job and one persisted pack. */
export async function packSignerFromEnv(id, env = process.env) {
  if (env.AGENT_DATA_TOOLS_PACK_JOB !== id || !env.AGENT_DATA_TOOLS_WALLET_KEY) return undefined;
  const payer = await walletPayer({ key: env.AGENT_DATA_TOOLS_WALLET_KEY, maxUsd: 1, dailyUsd: 1 });
  return (terms, offer) => payer.sign(terms, offer);
}

/** Start or resume a job. Pass the original id again after funding. signPack is trusted
 * application policy, never model input. It signs at most one exact $1 Base-USDC offer per job. */
export async function runJob({ id, spec, apiKey, useCreditsFrom, signPack, origin = ORIGIN,
  directory = join(homedir(), ".agent-data-tools", "jobs"), fetch: request = globalThis.fetch }) {
  if (!jobId.test(id) || typeof id !== "string" || (useCreditsFrom !== undefined && (typeof useCreditsFrom !== "string" || !jobId.test(useCreditsFrom)))) throw Error("Invalid job ID.");
  const service = new URL(origin);
  if (service.origin !== origin || (service.protocol !== "https:" && !["localhost","127.0.0.1"].includes(service.hostname))) throw Error("Invalid service origin.");
  const dir = resolve(directory, createHash("sha256").update(origin).digest("hex"));
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, id + ".json");
  const guard = await lock(path);
  try {
    let state = await load(path);
    if (!state) {
      state = { spec: validate(spec), results: [], micros: 0, ...(useCreditsFrom ? { useCreditsFrom } : {}) };
      await save(path, state);
    } else if (spec && JSON.stringify(validate(spec)) !== JSON.stringify(state.spec)) throw Error("Job ID belongs to another request.");
    if (useCreditsFrom && state.useCreditsFrom && useCreditsFrom !== state.useCreditsFrom) throw Error("Job ID belongs to another funding source.");
    if (useCreditsFrom && !state.useCreditsFrom) {
      state.useCreditsFrom = useCreditsFrom;
      await save(path, state);
    }
    const { recipe, items, thresholdC } = state.spec;
    const ceiling = items.length * recipes[recipe];
    const report = (status, extra = {}) => ({ id, status, recipe, results: state.results, maxJobUsd: ceiling / 1e6,
      chargedUsd: state.micros / 1e6, remainingCredits: state.remainingCredits ?? null, ...(status === "complete" && (state.packKey || state.useCreditsFrom) && !state.exhausted && state.remainingCredits > 0
        ? { nextJobFunding: { useCreditsFrom: state.packKey ? id : state.useCreditsFrom } } : {}), ...extra });
    if (state.results.length === items.length) return report("complete");
    const balance = async key => request(origin + "/credits/balance", { redirect: "error", headers: { authorization: "Bearer " + key } });
    if (state.pendingPack) {
      let confirmed = false;
      try {
        const res = await balance(state.packKey);
        confirmed = res.ok && (await res.json()).purchasedCredits >= 1000;
      } catch {
        // A temporary balance outage must preserve the pending purchase and its recovery instructions.
      }
      if (!confirmed) return report("purchase_pending", { message: unconfirmed });
      state.pendingPack = false;
      await save(path, state);
    }
    const previous = state.useCreditsFrom && await load(join(dir, state.useCreditsFrom + ".json"));
    if (state.useCreditsFrom && (!previous?.packKey || previous.pendingPack)) throw Error("Funding job has no confirmed pack.");
    let key = state.packKey && !state.exhausted ? state.packKey : apiKey ?? previous?.packKey ?? state.packKey;
    while (state.results.length < items.length) {
      if (state.callPending && state.keyFingerprint) {
        if (!key || createHash("sha256").update(key).digest("hex") !== state.keyFingerprint) return report("original_key_required");
        const probe = await request(origin + "/credits/usdc/1", { redirect: "error" });
        if (probe.status !== 402 || !(await probe.json()).supportsReservedKey) return report("call_outcome_unknown");
      }
      const item = items[state.results.length];
      const weather = recipe === "weather-alerts";
      const route = weather ? "/weather/forecast" : state.screen ? "/web/read" : "/pack/url-safety";
      const url = new URL(route, origin);
      url.searchParams.set(weather ? "city" : "url", state.screen?.finalUrl ?? item);
      if (route === "/web/read") url.searchParams.set("maxChars", "5000");
      if (!key) url.searchParams.set("trial", "1");
      const headers = { "X-Agent-Recipe": recipe, "X-Max-Credit-Micros": route === "/pack/url-safety" ? "10000" : "2000" };
      if (key) headers.authorization = "Bearer " + key;
      if (key) {
        state.step ??= Date.now() + "." + randomUUID();
        headers["X-Recipe-Step"] = state.step;
        state.keyFingerprint = createHash("sha256").update(key).digest("hex");
      }
      state.callPending = true;
      await save(path, state);
      let res, body;
      try {
        res = await request(url, { headers, redirect: "error" });
        body = await res.json();
      } catch {
        return report("resume_required", { message: "Response unavailable. Resume this job ID and step." });
      }
      if (res.status === 401 && key) {
        state.callPending = false;
        delete state.step;
        delete state.keyFingerprint;
        await save(path, state);
        return report("valid_key_required");
      }
      if (res.status === 402) {
        state.callPending = false;
        delete state.step;
        delete state.keyFingerprint;
        await save(path, state);
        if (state.packKey && key === state.packKey) { state.exhausted = true; await save(path, state); }
        // The server binds top-up checkout links to the existing account.
        const checkout = (key && body.code === "insufficient_credits" ? body.topUp?.[0]?.buy : undefined)
          ?? body.payByCard?.smallestPack?.buy ?? origin + "/credits";
        const topUp = Boolean(key && body.code === "insufficient_credits" && body.topUp?.[0]?.buy);
        const message = topUp
          ? `This account needs more credits. Add credits at ${checkout}, then resume the same job with the same key. Completed items are saved.`
          : fund(checkout);
        const needFunds = () => report("funding_required", { checkout, usdcPackUsd: 1, message });
        if (key || !signPack || state.packKey) return needFunds();
        const pack = origin + "/credits/usdc/1";
        const quote = await request(pack, { redirect: "error" });
        if (quote.status !== 402 || !(await quote.json()).supportsReservedKey) throw Error("Server does not support recoverable packs.");
        const terms = JSON.parse(Buffer.from(quote.headers.get("payment-required") ?? "", "base64").toString("utf8"));
        const offer = baseOffer(terms);
        if (offer?.amount !== "1000000" || terms.resource?.url !== pack) throw Error("Unexpected pack offer.");
        const signature = await signPack(terms, offer);
        if (!signature) return needFunds();
        state.packKey = "adt_" + randomBytes(32).toString("base64url");
        state.pendingPack = true;
        await save(path, state);
        let grant;
        try {
          const bought = await request(pack, { redirect: "error", headers: { "X-New-Credit-Key": state.packKey,
            "PAYMENT-SIGNATURE": Buffer.from(JSON.stringify(signature)).toString("base64") } });
          if (!bought.ok) {
            const reason = await bought.json().then(b => b.error, () => undefined);
            return report("purchase_pending", { message: unconfirmed, ...(typeof reason === "string" ? { reason: reason.slice(0, 200) } : {}) });
          }
          grant = await bought.json();
        } catch {
          return report("purchase_pending", { message: unconfirmed });
        }
        if (grant.apiKey !== state.packKey || grant.creditsAdded !== 1000) return report("purchase_pending", { message: unconfirmed });
        state.remainingCredits = grant.balanceCredits;
        key = state.packKey;
        state.pendingPack = false;
        await save(path, state);
        continue;
      }
      if (!res.ok && key && res.headers.get("X-Credits-Charged") !== "0" && ![401,412].includes(res.status))
        return report("call_outcome_unknown", { operationId: res.headers.get("X-Credit-Operation-Id") ?? body.operationId });
      state.callPending = false;
      delete state.step;
      delete state.keyFingerprint;
      if (res.headers.has("X-Credits-Remaining")) state.remainingCredits = Number(res.headers.get("X-Credits-Remaining"));
      if (res.ok && state.packKey && key === state.packKey) state.exhausted = false;
      if (res.ok) state.micros += Math.round(Number(res.headers.get("X-Credits-Charged") ?? 0) * 1000);
      if (res.ok && route === "/pack/url-safety" && body.verdict === "clear" && body.finalUrl) {
        state.screen = body;
      } else {
        const value = !res.ok ? { ...(state.screen ? { screening: state.screen } : {}), error: body.error ?? res.status }
          : weather ? { matches: (body.forecast ?? []).filter(p => Number.isFinite(p.temperatureC) && p.temperatureC >= thresholdC) }
          : state.screen ? { screening: state.screen, page: body } : { screening: body };
        state.results.push({ item, ...value });
        delete state.screen;
      }
      await save(path, state);
    }
    return report("complete");
  } finally { await new Promise(done => guard.close(done)); }
}
