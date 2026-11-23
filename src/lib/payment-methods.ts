/** Methods enabled in Stripe's dynamic Checkout and Payment Links configuration. */
export const STRIPE_CHECKOUT_METHODS = [
  "Card",
  "Apple Pay",
  "Google Pay",
  "Link",
  "PayPal",
  "Amazon Pay",
  "Klarna",
  "Revolut Pay",
  "MobilePay",
  "Local payment methods",
] as const;

export const STRIPE_CHECKOUT_METHODS_LINE =
  "Pay by card, Apple Pay, Google Pay, Link, PayPal, Amazon Pay, Klarna, Revolut Pay, MobilePay or other local payment methods.";
