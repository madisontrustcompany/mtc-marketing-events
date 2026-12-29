import "server-only";
import { env, hasActiveCampaign } from "./env";

/**
 * Minimal ActiveCampaign API client.
 *
 * Flow on successful registration:
 *   1. upsert contact (email, first/last name, phone)
 *   2. set custom fields: event_name, event_date, event_location, ticket_url, qr_image_url
 *   3. add contact to the configured list
 *   4. trigger automation (via the "automation" tag or entry point)
 *
 * The AC automation (created by Collin) sends the confirmation + QR ticket email.
 * Stripe itself sends the payment receipt.
 */

const API_TIMEOUT_MS = 10_000;

interface ACResponse {
  [key: string]: unknown;
}

async function acFetch<T extends ACResponse>(
  path: string,
  init: { method: string; body?: unknown },
): Promise<T> {
  const url = `${env.activeCampaignApiUrl.replace(/\/+$/, "")}/${path.replace(
    /^\/+/,
    "",
  )}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: init.method,
      headers: {
        "Content-Type": "application/json",
        "Api-Token": env.activeCampaignApiKey,
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`ActiveCampaign ${init.method} ${path} -> ${res.status} ${text}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export interface ACContactInput {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
}

export interface ACSyncInput {
  contact: ACContactInput;
  /** Custom field values keyed by ActiveCampaign field id (e.g. "%EVENT_NAME%" -> value). */
  fieldValues: Record<string, string>;
  /** Tag to apply to trigger the event confirmation automation. */
  triggerTag?: string;
}

interface ACContactResponse {
  contact?: { id: string };
  [key: string]: unknown;
}

/**
 * Create or update a contact. ActiveCampaign's `POST /api/3/contact/sync`
 * performs an upsert keyed on email.
 */
export async function upsertContact(contact: ACContactInput): Promise<string> {
  const res = await acFetch<ACContactResponse>("api/3/contact/sync", {
    method: "POST",
    body: { contact: { email: contact.email, firstName: contact.firstName, lastName: contact.lastName, phone: contact.phone } },
  });
  const id = res.contact?.id;
  if (!id) throw new Error("ActiveCampaign contact sync returned no id");
  return id;
}

/**
 * Upsert a contact, set custom fields, and apply the trigger tag.
 * Returns the ActiveCampaign contact id.
 */
export async function syncEventRegistrant(input: ACSyncInput): Promise<string> {
  if (!hasActiveCampaign()) return "";

  const contactId = await upsertContact(input.contact);

  // AC's documented endpoint sets ONE field value per request:
  //   POST /api/3/fieldValues  { fieldValue: { contact, field, value } }
  // (`field` is the numeric field id.) The bulk array form is unreliable, so
  // we POST each field individually.
  const entries = Object.entries(input.fieldValues).filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  );
  for (const [field, value] of entries) {
    await acFetch("api/3/fieldValues", {
      method: "POST",
      body: { fieldValue: { contact: contactId, field, value } },
    });
  }

  if (input.triggerTag) {
    await acFetch("api/3/tags", {
      method: "POST",
      body: { tag: { tag: input.triggerTag, tagType: "contact", contact: contactId } },
    });
  }

  return contactId;
}
