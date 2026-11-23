// Smart-contract wallet refusals (21 Nov 2026). In seven days /status showed six /extract payments refused with
// "invalid_exact_evm_payload_signature: failed to unpack result: abi: attempting to unmarshal an empty …": the payer
// address had no contract code and the signature was not a plain one, so the facilitator asked the address to check the
// signature (ERC-1271) and got nothing back. That is a smart wallet that is not deployed yet, signing without the ERC-6492
// wrapper that carries its deployment data. The facilitator deploys such a wallet during settlement only when that wrapper
// is present. Nothing on our side can accept the bare signature, so the refusal tells the buyer exactly what to change,
// and which ways to pay need no wallet change at all.

const SMART_WALLET_REFUSAL = /unmarshal an empty|undeployed_smart_wallet|smart_wallet_deployment_failed/i;
const BARE_PAYMENT = /^Payment required$/i;
const BAD_BASE64 = /not valid base64|invalid base64/i;

/** The hint for a refusal reason, or undefined when the reason is not a smart-wallet signature problem. */
export function smartWalletHint(reason: string | null | undefined, origin: string): string | undefined {
  if (!reason || !SMART_WALLET_REFUSAL.test(reason)) return undefined;
  return "The paying address looks like a smart-contract wallet that is not deployed yet, and its signature carries no " +
    "ERC-6492 deployment data, so it cannot be checked. Either wrap the signature as ERC-6492 (factory address and calldata; " +
    "the wallet is then deployed when the payment settles), deploy the wallet first with any transaction, or sign with the " +
    `owner key (EOA). Other ways to pay need no wallet change: MPP on Tempo (WWW-Authenticate), or card credits at ${origin}/credits. Nothing was charged.`;
}

/**
 * Every refusal we can teach a client to avoid, not just smart wallets (23 Nov 2026). In seven days /status showed 11
 * bare "Payment required" and 3 bad-base64 X-PAYMENT headers: the library treats an undecodable header as if nothing was
 * sent, so the buyer gets a normal quote with no explanation. No client library reads hints to retry, but the text is what
 * a human or a support agent sees in the 402, and it is the only chance to stop the same buyer failing again tomorrow.
 */
export function paymentHintFor(reason: string | null | undefined, origin: string): string | undefined {
  const smart = smartWalletHint(reason, origin);
  if (smart) return smart;
  const r = (reason ?? "").trim();
  if (BARE_PAYMENT.test(r)) return "Your payment header could not be decoded, so it was treated as no payment. Send " +
    "PAYMENT-SIGNATURE with base64-encoded JSON for x402 v2, or X-PAYMENT with base64 JSON for x402 v1 (add x402=1 for " +
    "v1 terms). A proxy may have truncated the header. MPP on Tempo (WWW-Authenticate) and card credits at " +
    `${origin}/credits need no signed x402 header. Nothing was charged.`;
  if (BAD_BASE64.test(r)) return "X-PAYMENT must be base64-encoded JSON. Check header length and proxies (some encode " +
    "base64url instead), or use PAYMENT-SIGNATURE for x402 v2. MPP on Tempo (WWW-Authenticate) and card credits at " +
    `${origin}/credits are unaffected. Nothing was charged.`;
  return undefined;
}
