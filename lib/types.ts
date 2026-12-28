// Shared domain types. These mirror the MySQL schema (db/schema.sql)
// exposed through the Cloudways PHP API.

export type EventStatus = "draft" | "published" | "cancelled";

/** An event as returned by the PHP API (GET /events.php). */
export interface EventRecord {
  id: number;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  location_name: string | null;
  location_address: string | null;
  starts_at: string; // ISO datetime (UTC)
  ends_at: string | null; // ISO datetime (UTC)
  timezone: string; // IANA tz, e.g. "America/New_York"
  is_paid: 0 | 1;
  price_cents: number;
  currency: string; // "usd"
  capacity: number | null;
  cover_image_url: string | null;
  status: EventStatus;
  checkin_pin: string | null;
  created_at: string;
  updated_at: string;
}

/** Public-facing subset of an event (never leaks checkin_pin). */
export type PublicEvent = Omit<EventRecord, "checkin_pin" | "created_at" | "updated_at"> & {
  registered_count?: number;
  spots_remaining?: number | null;
  is_sold_out?: boolean;
};

export type PaymentStatus = "not_required" | "pending" | "paid" | "refunded" | "failed";

/** A registration row (POST/GET /registrations.php). */
export interface RegistrationRecord {
  id: number;
  event_id: number;
  ticket_token: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  payment_status: PaymentStatus;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  amount_cents: number;
  attended: 0 | 1;
  checked_in_at: string | null;
  checked_in_by: string | null; // device/person label
  is_checked_in_manual: 0 | 1;
  created_at: string;
  updated_at: string;
}

/** Public-facing ticket info returned from GET /ticket.php?token=... */
export interface TicketInfo {
  ticket_token: string;
  event: {
    id: number;
    slug: string;
    title: string;
    starts_at: string;
    ends_at: string | null;
    timezone: string;
    location_name: string | null;
    location_address: string | null;
  };
  first_name: string;
  last_name: string;
  email: string;
  payment_status: PaymentStatus;
  attended: 0 | 1;
  checked_in_at: string | null;
}

export interface EventStats {
  registered: number;
  paid: number;
  attended: number;
  no_shows: number;
  revenue_cents: number;
  spots_remaining: number | null;
}
