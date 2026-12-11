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

// The refusal classes the seven days to 11 Dec 2026 actually produced, measured on the public /status
// paymentRefusals: 19 "invalid signature s", 9 "No matching payment requirements (differs: accepted missing)",
// 4 already-settled, 3 "valid before expired", 2 "authorization value mismatch", 2 insufficient_funds. Each
// carries raw facilitator text and no way to act on it, and each is the payer's own client - nothing on our
// side can accept the payment - so the only gain available is telling the payer exactly what to change, which
// is what every hint below does. None of them changes whether a payment is accepted.
const BAD_SIGNATURE = /invalid_exact_evm_payload_signature/i;
const ACCEPTED_MISSING = /No matching payment requirements \(differs: accepted missing\)/i;
const EXPIRED_WINDOW = /authorization_valid_before/i;
const VALUE_MISMATCH = /authorization_value/i;
// Deliberately NOT "execution reverted": that phrase also names a settlement failure, where the money has already
// moved and this hint's "nothing was charged" would be false. The facilitator's own insufficient_funds code names
// the verification refusal, which is the only one where nothing moved.
const NO_FUNDS = /insufficient_funds/i;
const ALREADY_SETTLED = /already in use|already settled/i;
const NO_WAYS = "Other ways to pay need no signed x402 header: MPP on Tempo (WWW-Authenticate) or card credits";

/** The hint for a refusal reason, or undefined when the reason is not a smart-wallet signature problem. */
export function smartWalletHint(reason: string | null | undefined, origin: string): string | undefined {
  if (!reason || !SMART_WALLET_REFUSAL.test(reason)) return undefined;
  return "The paying address looks like a smart-contract wallet that is not deployed yet, and its signature carries no " +
    "ERC-6492 deployment data, so it cannot be checked. Either wrap the signature as ERC-6492 (factory address and calldata; " +
    "the wallet is then deployed when the payment settles), deploy the wallet first with any transaction, or sign with the " +
    `owner key (EOA). Other ways to pay need no wallet change: MPP on Tempo (WWW-Authenticate), or card credits at ${origin}/credits. Nothing was charged.`;
}

/**
 * Every refusal we can teach a client to avoid. 23 Nov 2026 it covered smart wallets, bare "Payment required" and
 * bad-base64 headers; the library treats an undecodable header as if nothing was sent, so the buyer gets a normal
 * quote with no explanation. 11 Dec 2026 the public /status paymentRefusals were measured over seven days and the
 * classes that actually occur were added: an unverifiable signature, an `accepted` the align retry cannot rebuild
 * (four chains, one price), an expired validity window, a signed value that is not the quoted amount, a wallet that
 * cannot cover the call, and a payment that already settled - which is the one where the payer is about to pay
 * twice. No client library reads hints to retry, but the text is what a human or a support agent sees in the 402,
 * and it is the only chance to stop the same buyer failing again tomorrow.
 */
export function paymentHintFor(reason: string | null | undefined, origin: string): string | undefined {
  const smart = smartWalletHint(reason, origin);
  if (smart) return smart;
  const r = (reason ?? "").trim();
  // A payment that already settled: the payer is about to pay a second time for an answer they may already have
  // had. Nothing is charged again by this refusal, and saying so is what stops a double payment.
  if (ALREADY_SETTLED.test(r)) return "This exact payment already settled, so it cannot be used again; nothing was " +
    "charged a second time and the answer it paid for was already returned once. Repeat the request with a newly " +
    `signed payment only if you still need the answer. ${NO_WAYS} at ${origin}/credits.`;
  if (BAD_SIGNATURE.test(r)) return "The signature over the payment's TransferWithAuthorization did not verify " +
    "(the authorization, not a transaction, is what signs). Sign the payload exactly as the 402 quotes it - the " +
    "same chain, token contract and amount, and the same authorization fields - and do not alter the payload after " +
    "signing. Some signers emit the upper-half s form, which token contracts refuse; it is rewritten once here " +
    `automatically, so a refusal that stands means the payload changed after signing. ${NO_WAYS} at ${origin}/credits. Nothing was charged.`;
  // The alignment retry cannot fix this one: the same price is quoted on four chains, and a payment with no
  // `accepted` and a signature that matches several of them does not say which chain the payer meant.
  if (ACCEPTED_MISSING.test(r)) return "Your payment named no accepted terms, and the same price is quoted on four " +
    "chains, so which chain it is for cannot be read from the signature. Copy the `accepted` object of the chain " +
    "you signed for, verbatim, from the 402 you are answering, and repeat the request. " +
    `${NO_WAYS} at ${origin}/credits. Nothing was charged.`;
  if (EXPIRED_WINDOW.test(r)) return "The authorization's valid-before time had already passed when the payment " +
    "reached us, so it could not be used. Sign with a window that is still open at the moment of the request (our " +
    "quotes allow maxTimeoutSeconds 300), and retry promptly after signing. " +
    `${NO_WAYS} at ${origin}/credits. Nothing was charged.`;
  if (VALUE_MISMATCH.test(r)) return "The signed authorization carries a different value from the amount this call " +
    "is quoted at, and a payment is only valid for exactly that amount. Read the amount from the 402 you are " +
    "answering (in the token's smallest unit), sign it unchanged, and repeat the request. " +
    `${NO_WAYS} at ${origin}/credits. Nothing was charged.`;
  if (NO_FUNDS.test(r)) return "The paying wallet could not cover this call when the token contract was asked to " +
    "reserve it, so the payment was not accepted and nothing was charged. Fund the wallet and retry, or pay " +
    `another way: ${NO_WAYS} at ${origin}/credits, or a key in one paid request at ${origin}/credits/buy/1.`;
  if (BARE_PAYMENT.test(r)) return "Your payment header could not be decoded, so it was treated as no payment. Send " +
    "PAYMENT-SIGNATURE with base64-encoded JSON for x402 v2, or X-PAYMENT with base64 JSON for x402 v1 (add x402=1 for " +
    "v1 terms). A proxy may have truncated the header. MPP on Tempo (WWW-Authenticate) and card credits at " +
    `${origin}/credits need no signed x402 header. Nothing was charged.`;
  if (BAD_BASE64.test(r)) return "X-PAYMENT must be base64-encoded JSON. Check header length and proxies (some encode " +
    "base64url instead), or use PAYMENT-SIGNATURE for x402 v2. MPP on Tempo (WWW-Authenticate) and card credits at " +
    `${origin}/credits are unaffected. Nothing was charged.`;
  return undefined;
}
