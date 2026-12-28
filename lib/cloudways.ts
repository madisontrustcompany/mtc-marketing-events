import "server-only";
import { env } from "./env";
import type {
  EventRecord,
  EventStats,
  PublicEvent,
  RegistrationRecord,
  TicketInfo,
} from "./types";

/**
 * Thin client for the PHP API hosted on Cloudways.
 *
 * Every endpoint accepts JSON POSTs and requires the `X-Ingest-Key` header.
 * Responses are shaped `{ ok: boolean, data?: T, error?: string }`.
 */

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

/** A single request attempt (no retry). */
async function callOnce<T>(
  path: string,
  body: object,
  method: "GET" | "POST",
): Promise<T> {
  const url = `${env.cloudwaysApiBase}/${path.replace(/^\/+/, "")}`;
  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Ingest-Key": env.cloudwaysApiKey,
    },
    body: method === "GET" ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  let envelope: ApiEnvelope<T>;
  try {
    envelope = (await res.json()) as ApiEnvelope<T>;
  } catch {
    throw new Error(`Cloudways API returned non-JSON (${res.status})`);
  }

  if (!res.ok || !envelope.ok) {
    const err = new Error(envelope.error || `Cloudways API error (${res.status})`);
    // Tag the HTTP status so the caller can decide whether a retry makes sense.
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return envelope.data as T;
}

/**
 * Make a Cloudways API call with ONE retry on transient failures
 * (network error, or 5xx). 4xx responses (e.g. 401 Unauthorized, 400
 * validation) are not retried — they won't succeed on a second try.
 *
 * Cloudways can briefly return a 5xx / drop a connection; a single retry
 * with a short backoff lets that self-heal instead of surfacing as an error.
 * Writes are safe to retry: registrations have a unique (event_id, email)
 * constraint, so a duplicate insert is rejected rather than double-booked.
 */
async function call<T>(
  path: string,
  body: object = {},
  method: "GET" | "POST" = "POST",
): Promise<T> {
  try {
    return await callOnce<T>(path, body, method);
  } catch (err) {
    const status = (err as Error & { status?: number }).status;
    const isTransient = status === undefined || status >= 500;
    if (!isTransient) throw err;

    // Short backoff, then one more attempt.
    await new Promise((r) => setTimeout(r, 300));
    return callOnce<T>(path, body, method);
  }
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/** List all events (admin view). */
export async function listEvents(): Promise<EventRecord[]> {
  return call<EventRecord[]>("events.php?action=list");
}

/** List only published upcoming events (public view). */
export async function listPublicEvents(): Promise<PublicEvent[]> {
  return call<PublicEvent[]>("events.php?action=public_list");
}

/** Get a single event by slug (public view, no PIN). */
export async function getPublicEvent(slug: string): Promise<PublicEvent | null> {
  try {
    return await call<PublicEvent>("events.php?action=get_public", { slug });
  } catch {
    return null;
  }
}

/** Get a single event by id (admin view, includes PIN). */
export async function getEventById(id: number): Promise<EventRecord | null> {
  try {
    return await call<EventRecord>("events.php?action=get", { id });
  } catch {
    return null;
  }
}

/** Create an event. */
export async function createEvent(
  data: Partial<EventRecord>,
): Promise<EventRecord> {
  return call<EventRecord>("events.php?action=create", data);
}

/** Update an event. */
export async function updateEvent(
  id: number,
  data: Partial<EventRecord>,
): Promise<EventRecord> {
  return call<EventRecord>("events.php?action=update", { id, ...data });
}

/** Delete an event. */
export async function deleteEvent(id: number): Promise<void> {
  await call("events.php?action=delete", { id });
}

// ---------------------------------------------------------------------------
// Registrations
// ---------------------------------------------------------------------------

export interface CreateRegistrationInput {
  event_id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  ticket_token: string;
  payment_status: RegistrationRecord["payment_status"];
  amount_cents: number;
  stripe_session_id?: string;
}

/** Create a registration row. */
export async function createRegistration(
  input: CreateRegistrationInput,
): Promise<RegistrationRecord> {
  return call<RegistrationRecord>("registrations.php?action=create", input);
}

/** List registrations for an event. */
export async function listRegistrations(
  eventId: number,
): Promise<RegistrationRecord[]> {
  return call<RegistrationRecord[]>("registrations.php?action=list", {
    event_id: eventId,
  });
}

/** Look up a registration by ticket token. */
export async function getRegistrationByToken(
  token: string,
): Promise<RegistrationRecord | null> {
  try {
    return await call<RegistrationRecord>("registrations.php?action=get_by_token", {
      ticket_token: token,
    });
  } catch {
    return null;
  }
}

/** Look up a registration by email for a given event (dedupe). */
export async function getRegistrationByEmail(
  eventId: number,
  email: string,
): Promise<RegistrationRecord | null> {
  try {
    return await call<RegistrationRecord>("registrations.php?action=get_by_email", {
      event_id: eventId,
      email,
    });
  } catch {
    return null;
  }
}

/** Look up a registration by Stripe Checkout Session id. */
export async function getRegistrationBySession(
  sessionId: string,
): Promise<RegistrationRecord | null> {
  try {
    return await call<RegistrationRecord>(
      "registrations.php?action=get_by_session",
      { stripe_session_id: sessionId },
    );
  } catch {
    return null;
  }
}

/** Persist the final signed ticket token on a registration. */
export async function updateTicketToken(
  registrationId: number,
  ticketToken: string,
): Promise<void> {
  await call("registrations.php?action=update_token", {
    registration_id: registrationId,
    ticket_token: ticketToken,
  });
}

/** Persist the Stripe Checkout Session id on a registration. */
export async function updateStripeSession(
  registrationId: number,
  stripeSessionId: string,
): Promise<void> {
  await call("registrations.php?action=update_session", {
    registration_id: registrationId,
    stripe_session_id: stripeSessionId,
  });
}

/** Mark a payment as paid after Stripe confirms it. */
export async function markRegistrationPaid(
  sessionId: string,
  paymentIntentId: string | null,
): Promise<RegistrationRecord> {
  return call<RegistrationRecord>("registrations.php?action=mark_paid", {
    stripe_session_id: sessionId,
    stripe_payment_intent_id: paymentIntentId,
  });
}

/** Mark a payment as failed. */
export async function markRegistrationFailed(sessionId: string): Promise<void> {
  await call("registrations.php?action=mark_failed", {
    stripe_session_id: sessionId,
  });
}

/** Check an attendee in by ticket token (idempotent). */
export async function checkInByToken(
  eventId: number,
  ticketToken: string,
  checkedInBy: string,
  manual = false,
): Promise<RegistrationRecord> {
  return call<RegistrationRecord>("registrations.php?action=check_in", {
    event_id: eventId,
    ticket_token: ticketToken,
    checked_in_by: checkedInBy,
    manual: manual ? 1 : 0,
  });
}

/** Manual check-in by registration id (fallback when QR unavailable). */
export async function checkInById(
  registrationId: number,
  checkedInBy: string,
): Promise<RegistrationRecord> {
  return call<RegistrationRecord>("registrations.php?action=check_in", {
    event_id: 0,
    ticket_token: "",
    registration_id: registrationId,
    checked_in_by: checkedInBy,
    manual: 1,
  });
}

/** Search registrants by name/email for manual check-in. */
export async function searchRegistrations(
  eventId: number,
  query: string,
): Promise<RegistrationRecord[]> {
  return call<RegistrationRecord[]>("registrations.php?action=search", {
    event_id: eventId,
    q: query,
  });
}

/** Count registrations for an event (used for capacity checks). */
export async function getRegistrationStats(
  eventId: number,
): Promise<EventStats> {
  return call<EventStats>("registrations.php?action=stats", {
    event_id: eventId,
  });
}

/** Fetch ticket + event details by token for the ticket page. */
export async function getTicketInfo(token: string): Promise<TicketInfo | null> {
  try {
    return await call<TicketInfo>("ticket.php?action=get", {
      token,
    });
  } catch {
    return null;
  }
}
