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
    await applyTagToContact(contactId, input.triggerTag);
  }

  return contactId;
}

/**
 * Apply a tag (by name) to a contact.
 *
 * AC requires two steps:
 *   1. Find the tag by name (GET /api/3/tags?search=NAME); if it doesn't exist,
 *      create it (POST /api/3/tags { tag: { tag, tagType: "contact" } }).
 *   2. Associate it with the contact via POST /api/3/contactTags using the
 *      NUMERIC TAG ID:  { contactTag: { contact, tag } }.
 *
 * (Posting just { tag: { tag, contact } } to /api/3/tags does NOT attach the
 * tag to the contact — that was why the tag showed 0 contacts.)
 */
export async function applyTagToContact(contactId: string, tagName: string): Promise<void> {
  // 1a) Look up an existing tag with this exact name.
  const list = await acFetch<{ tags?: Array<{ id: string; tag: string }> }>(
    `api/3/tags?search=${encodeURIComponent(tagName)}`,
    { method: "GET" },
  );
  let tagId = (list.tags ?? []).find(
    (t) => t.tag?.toLowerCase() === tagName.toLowerCase(),
  )?.id;

  // 1b) Create it if it doesn't exist yet.
  if (!tagId) {
    const created = await acFetch<{ tag?: { id: string } }>("api/3/tags", {
      method: "POST",
      body: { tag: { tag: tagName, tagType: "contact" } },
    });
    tagId = created.tag?.id;
  }
  if (!tagId) throw new Error(`ActiveCampaign could not find/create tag "${tagName}"`);

  // 2) Attach the tag to the contact using the numeric tag id.
  await acFetch("api/3/contactTags", {
    method: "POST",
    body: { contactTag: { contact: contactId, tag: tagId } },
  });
}
