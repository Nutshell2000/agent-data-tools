/** Payment marks for the homepage footer: only the methods Stripe Checkout actually offers our buyers (card brands
 * plus the wallets Checkout shows alongside them), so no footer promise is broken at checkout. The wider set
 * (PayPal, Klarna and friends) was trimmed 11 Dec 2026: our checkout copy promises card, Apple Pay, Google Pay or
 * Link, and a mark that Checkout may not show costs trust at the exact moment of payment. */
export const PAYMENT_LOGOS = [
  ["Visa", "visa.svg"],
  ["Mastercard", "mastercard.svg"],
  ["American Express", "amex.svg"],
  ["Apple Pay", "apple-pay.svg"],
  ["Google Pay", "google-pay.svg"],
] as const;
