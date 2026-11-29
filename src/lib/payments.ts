import { x402ResourceServer, type SettleResultContext } from "@x402/core/server";
import { encodePaymentResponseHeader } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { bazaarResourceServerExtension } from "@x402/extensions/bazaar";
import { builderCodeResourceServerExtension } from "@x402/extensions/builder-code";
import type { Env } from "./env";
import { buildFacilitator } from "./facilitator";
import { ExactSvmScheme } from "@x402/svm/exact/server";
import { paymentOptions, SOLANA_NETWORK } from "./networks";
import { payoutWallets } from "./payout-wallets";
import { settlementRecord } from "./settlement-ledger";
import { activeTrace, markStage } from "./funnel";

interface SettledDelivery {
  body: Uint8Array;
  headers: Record<string, string>;
  receipt: string;
}

const settledDeliveries = new WeakMap<Request, SettledDelivery>();

const requestOf = (context: SettleResultContext): Request | undefined => {
  const transport = context.transportContext as {
    request?: { adapter?: { c?: { req?: { raw?: Request } } } };
  } | undefined;
  return transport?.request?.adapter?.c?.req?.raw;
};

const copiedBody = (value: unknown): Uint8Array | undefined => {
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) {
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return Uint8Array.from(bytes);
  }
  return undefined;
};

/**
 * @x402/hono consumes the successful handler response before settlement. If its post-settlement response assembly
 * throws, its catch returns a bare 402 even though money moved. Keep the consumed response long enough for our outer
 * middleware to return it with the receipt. Recovery never calls the facilitator or the handler a second time.
 */
export function rememberSettledDelivery(context: SettleResultContext): void {
  const request = requestOf(context);
  const transport = context.transportContext as {
    responseBody?: unknown;
    responseHeaders?: Record<string, string>;
  } | undefined;
  const body = copiedBody(transport?.responseBody);
  if (!request || !body) return;
  settledDeliveries.set(request, {
    body,
    headers: { ...(transport?.responseHeaders ?? {}) },
    receipt: encodePaymentResponseHeader(context.result),
  });
}

/** The original successful handler answer, if the SDK emitted an error after successful settlement. */
export function recoverSettledDelivery(request: Request): Response | undefined {
  const settled = settledDeliveries.get(request);
  settledDeliveries.delete(request);
  if (!settled) return undefined;
  const headers = new Headers(settled.headers);
  headers.set("PAYMENT-RESPONSE", settled.receipt);
  headers.set("Cache-Control", "private, no-store");
  headers.delete("transfer-encoding");
  return new Response(settled.body, { status: 200, headers });
}

function diagnosticText(error: unknown): string {
  return String((error as Error)?.message ?? error)
    .replace(/https?:\/\/[^\s"'<>]+/g, (value) => {
      try { return new URL(value).pathname || "/"; } catch { return "[url]"; }
    })
    .replace(/0x[a-f0-9]{32,}/gi, "[redacted]")
    .replace(/[A-Za-z0-9+/]{80,}={0,2}/g, "[redacted]")
    .slice(0, 160);
}

/**
 * Cold initialization belongs to one request. HTTP and MCP cache their own
 * fully initialized state; they must not share a server while its maps are loading.
 */
export function resourceServer(env: Env): x402ResourceServer {
  const server = new x402ResourceServer(buildFacilitator(env));
  for (const { network } of paymentOptions(env)) server.register(network, network === SOLANA_NETWORK ? new ExactSvmScheme() : new ExactEvmScheme());
  server.registerExtension(bazaarResourceServerExtension);
  server.registerExtension(builderCodeResourceServerExtension);
  // Each failure is logged with its reason (never the signature, payload or payer) so refused buyers show up in
  // `wrangler tail` and the funnel, not only as a count of 402s.
  const where = (requirements: { network?: string } | undefined, payload: { resource?: { url?: string } } | undefined) => {
    let resource = "unknown-resource";
    const value = payload?.resource?.url;
    if (value) {
      try { resource = new URL(value).pathname || "/"; } catch { resource = "invalid-resource"; }
    }
    return `request_id=${activeTrace()?.requestId ?? "unknown"} resource=${resource} network=${requirements?.network ?? "unknown"}`;
  };
  server.onAfterVerify(async context => {
    markStage(context.result.isValid ? "verified" : "verification_failed");
    if (!context.result.isValid) console.warn(`x402 v2 verification_failed ${where(context.requirements, context.paymentPayload)} reason=${diagnosticText(context.result.invalidReason ?? "rejected")}`);
  });
  server.onVerifyFailure(async context => {
    const message = diagnosticText(context.error);
    // The client library throws for a facilitator rejection too; an edge block or timeout is an outage instead.
    const outage = !(context.error?.name === "VerifyError" || /^invalid_|insufficient_funds/.test(message));
    markStage(outage ? "facilitator_unavailable" : "verification_failed");
    console.warn(`x402 v2 ${outage ? "facilitator_unavailable" : "verification_failed"} ${where(context.requirements, context.paymentPayload)} reason=${message}`);
  });
  server.onSettleFailure(async context => {
    markStage("settlement_failed");
    console.warn(`x402 v2 settlement_failed ${where(context.requirements, context.paymentPayload)} reason=${diagnosticText(context.error)}`);
  });
  server.onAfterSettle(async context => {
    if (context.phase !== "after-handler" || context.result.success !== true) return;
    rememberSettledDelivery(context);
    markStage("settled");
    try {
      // Every wallet we are paid at, not only the current one: a receipt that paid an earlier wallet a catalogue
      // still shows is our income too (29 Nov 2026, lib/settlement-ledger.ts receiptParties).
      const record = await settlementRecord(context, payoutWallets(env), env.SOLANA_PAY_TO);
      if (!record || !env.METRICS) { console.error("settlement-ledger: unsupported or unavailable receipt storage"); return; }
      await env.METRICS.get(env.METRICS.idFromName("global")).recordSettlement(record);
    } catch {
      // A telemetry/storage failure must never turn an already-settled response into another payment request.
      console.error("settlement-ledger: receipt write failed; operator reconciliation required");
    }
  });
  return server;
}
