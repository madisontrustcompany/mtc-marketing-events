import "server-only";
import type { PublicEvent } from "./types";

/**
 * ActiveCampaign custom field IDs are account-specific, so they are configured
 * via env vars. When an ID is unset the field is simply skipped.
 *
 * To find your field IDs: ActiveCampaign -> Contacts -> Manage Fields, or
 * GET https://youraccount.api-us1.com/api/3/fields with your API key.
 */
const FIELD_IDS = {
  eventName: process.env.AC_FIELD_EVENT_NAME ?? "",
  eventDate: process.env.AC_FIELD_EVENT_DATE ?? "",
  eventLocation: process.env.AC_FIELD_EVENT_LOCATION ?? "",
  ticketUrl: process.env.AC_FIELD_TICKET_URL ?? "",
  qrImageUrl: process.env.AC_FIELD_QR_IMAGE_URL ?? "",
};

function setField(map: Record<string, string>, id: string, value: string) {
  if (id && value) map[id] = value;
}

/** Human-readable event date in the event's timezone, e.g. "Feb 12, 2027, 6:00 PM EST". */
function formatEventDate(event: PublicEvent): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone: event.timezone || "America/New_York",
    }).format(new Date(event.starts_at));
  } catch {
    return event.starts_at;
  }
}

/**
 * Build the ActiveCampaign fieldValues map for a registrant.
 *
 * `ticketUrl` is the QR-encoded public ticket URL. We pass it as a field so the
 * AC automation email can render the QR (as a link) and link to the ticket.
 * A generated QR image URL is included as well (see `qrImageUrl`).
 */
export async function acEventFieldValues(input: {
  event: PublicEvent;
  ticketUrl: string;
  qrImageUrl?: string;
}): Promise<Record<string, string>> {
  const { event, ticketUrl, qrImageUrl } = input;
  const map: Record<string, string> = {};
  setField(map, FIELD_IDS.eventName, event.title);
  setField(map, FIELD_IDS.eventDate, formatEventDate(event));
  setField(
    map,
    FIELD_IDS.eventLocation,
    [event.location_name, event.location_address].filter(Boolean).join(", "),
  );
  setField(map, FIELD_IDS.ticketUrl, ticketUrl);
  if (qrImageUrl) setField(map, FIELD_IDS.qrImageUrl, qrImageUrl);
  return map;
}
