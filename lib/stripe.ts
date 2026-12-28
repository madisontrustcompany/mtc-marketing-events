import "server-only";
import Stripe from "stripe";
import { env } from "./env";

let _stripe: Stripe | null = null;

/** Lazily construct the Stripe client (avoids crashing at import when unset). */
export function getStripe(): Stripe {
  if (!_stripe) {
    _stripe = new Stripe(env.stripeSecretKey, {
      // Use the SDK's pinned default API version.
      maxNetworkRetries: 2,
    });
  }
  return _stripe;
}

/**
 * Format a cents amount as a Stripe currency string, e.g. 4500 -> "$45.00".
 */
export function formatMoney(cents: number, currency = "usd"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}
