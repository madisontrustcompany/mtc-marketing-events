// Server-side environment access, isolated so misconfiguration fails loudly
// and so we never accidentally read a secret into client bundles.

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

function optional(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const env = {
  /** Base URL of the PHP API on Cloudways, e.g. https://phpstack-xxx.cloudwaysapps.com/api */
  get cloudwaysApiBase() {
    return required("CLOUDWAYS_API_BASE").replace(/\/+$/, "");
  },
  /** Shared secret sent as X-Ingest-Key to the PHP API. */
  get cloudwaysApiKey() {
    return required("CLOUDWAYS_API_KEY");
  },
  /** Stripe secret key (sk_live_... or sk_test_...). */
  get stripeSecretKey() {
    return required("STRIPE_SECRET_KEY");
  },
  /** Stripe webhook signing secret (whsec_...). */
  get stripeWebhookSecret() {
    return required("STRIPE_WEBHOOK_SECRET");
  },
  /** Secret used to sign per-ticket QR payloads (HMAC). */
  get ticketHmacSecret() {
    return required("TICKET_HMAC_SECRET");
  },
  /** Public site URL, e.g. https://events.madisontrust.com (used for redirects + QR links). */
  get publicSiteUrl() {
    return required("NEXT_PUBLIC_SITE_URL").replace(/\/+$/, "");
  },
  /** ActiveCampaign API base URL, e.g. https://youraccount.api-us1.com */
  get activeCampaignApiUrl() {
    return optional("ACTIVECAMPAIGN_API_URL");
  },
  get activeCampaignApiKey() {
    return optional("ACTIVECAMPAIGN_API_KEY");
  },
  /**
   * Single ActiveCampaign tag applied to EVERY event registrant. One AC
   * automation triggers on this tag for all events; the event-specific details
   * (name, date, location, ticket URL, QR URL) come through custom fields.
   * Defaults to "event-ticket" when unset.
   */
  get acTriggerTag() {
    return optional("AC_TRIGGER_TAG", "event-ticket").trim() || "event-ticket";
  },
  /** Barney ingest endpoint + key (reuse the same pattern as the LP project). */
  get barneyWebhookUrl() {
    return optional("BARNEY_WEBHOOK_URL");
  },
  get barneyIngestKey() {
    return optional("BARNEY_INGEST_KEY");
  },
  /** Admin login for the /admin area. */
  get adminPassword() {
    return required("ADMIN_PASSWORD");
  },
  /** Signing secret for admin session cookie. */
  get adminSessionSecret() {
    return required("ADMIN_SESSION_SECRET");
  },
  /**
   * Comma-separated list of origins allowed to call the public /api/register
   * endpoint cross-origin (e.g. the WordPress site that embeds a Fluent Form).
   * Defaults to the public site URL.
   */
  get allowedOrigins() {
    return optional("ALLOWED_ORIGINS");
  },
} as const;

/** True when ActiveCampaign is configured (optional integration). */
export function hasActiveCampaign(): boolean {
  return Boolean(env.activeCampaignApiUrl && env.activeCampaignApiKey);
}

/** True when Barney is configured (optional integration). */
export function hasBarney(): boolean {
  return Boolean(env.barneyWebhookUrl && env.barneyIngestKey);
}

/**
 * Live-mode vs. test-mode for the configured Stripe key.
 *
 * Stripe's published key prefixes are `sk_test_` (test mode) and `sk_live_`
 * (live mode). We never log or return the key itself — only this label, which
 * is what the /api/health guard reports.
 *
 * Returns null when the key is unset or unrecognized, so a typo can't
 * masquerade as "test mode" and quietly pass the live-mode guard.
 */
export function stripeKeyMode(): "test" | "live" | null {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return "live";
  if (key.startsWith("sk_test_") || key.startsWith("rk_test_")) return "test";
  return null;
}

/**
 * Optional publishing/edge override: when `STRIPE_MODE` is set ("test" or
 * "live") it must agree with the secret key's own prefix. This catches the
 * common go-live mistake of swapping the key but forgetting the webhook
 * secret (or vice-versa) — and refuses to boot into a half-switched state.
 *
 * Returns a problem description, or null when consistent.
 */
export function stripeModeMismatch(): string | null {
  const declared = optional("STRIPE_MODE").trim().toLowerCase();
  if (!declared) return null;
  if (declared !== "test" && declared !== "live") {
    return `STRIPE_MODE must be "test" or "live" (got "${declared}")`;
  }
  const actual = stripeKeyMode();
  if (actual === null) return "STRIPE_SECRET_KEY is missing or not a recognized sk_/rk_ key";
  if (actual !== declared) {
    return `STRIPE_MODE=${declared} but STRIPE_SECRET_KEY is a ${actual} key`;
  }
  return null;
}

