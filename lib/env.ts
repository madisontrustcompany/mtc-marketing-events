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

