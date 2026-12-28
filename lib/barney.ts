import "server-only";
import { env, hasBarney } from "./env";

/**
 * Barney (custom CRM) ingest.
 *
 * Mirrors the LP project's /api/web-form pattern: POST JSON with the
 * X-Ingest-Key header to the configured Barney webhook. Every event
 * registrant is treated as a lead, so we send the same shape.
 */

export interface BarneyLeadPayload {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  lead_source: string;
  page_url?: string;
  stripped_url?: string;
  [key: string]: unknown;
}

const TIMEOUT_MS = 8_000;

/**
 * Fire-and-forget Barney lead ingest. Never throws — failures are logged so
 * they don't break the registration flow.
 */
export async function sendLeadToBarney(payload: BarneyLeadPayload): Promise<void> {
  if (!hasBarney()) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(env.barneyWebhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ingest-Key": env.barneyIngestKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error("Barney ingest failed:", res.status);
    }
  } catch (err) {
    console.error("Barney ingest error:", err);
  } finally {
    clearTimeout(timer);
  }
}
