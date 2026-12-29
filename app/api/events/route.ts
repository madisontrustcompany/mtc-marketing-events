import { NextResponse } from "next/server";
import { listPublicEvents } from "@/lib/cloudways";
import type { PublicEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/events
 *
 * Public, unauthenticated feed of published events of BOTH types (hosted
 * networking events + external "attending" conferences). Used by the
 * WordPress events page (madisontrust.com/events) to render the upcoming list
 * instead of the old Google Sheet.
 *
 * Query params:
 *   ?type=hosted|attending   filter to one type
 *   ?upcoming=1              only events whose starts_at is in the future (default: all published)
 *   ?featured=1              only featured events
 *
 * We return a slim, public-safe shape — never checkin_pin or registration
 * internals (no emails/phones; only counts + open flags).
 */
type SlimEvent = {
  id: number;
  slug: string;
  event_type: PublicEvent["event_type"];
  title: string;
  subtitle: string | null;
  description: string | null;
  event_website: string | null;
  city: string | null;
  state: string | null;
  tags: string[] | null;
  is_featured: 0 | 1;
  cover_image_url: string | null;
  starts_at: string;
  ends_at: string | null;
  timezone: string;
  location_name: string | null;
  location_address: string | null;
  networking_event_enabled: 0 | 1;
  networking_event_name: string | null;
  networking_event_description: string | null;
  networking_event_date: string | null;
  networking_event_start_time: string | null;
  networking_event_end_time: string | null;
  networking_event_timezone: string | null;
  networking_event_venue_address: string | null;
  is_paid: 0 | 1;
  price_cents: number;
  currency: string;
  capacity: number | null;
  registered_count: number;
  registration_open: boolean;
  url: string;
};

function slim(ev: PublicEvent, siteUrl: string): SlimEvent {
  const url = ev.event_type === "hosted" ? `${siteUrl}/events/${ev.slug}` : "";
  return {
    id: ev.id,
    slug: ev.slug,
    event_type: ev.event_type,
    title: ev.title,
    subtitle: ev.subtitle,
    description: ev.description,
    event_website: ev.event_website,
    city: ev.city,
    state: ev.state,
    tags: ev.tags,
    is_featured: ev.is_featured,
    cover_image_url: ev.cover_image_url,
    starts_at: ev.starts_at,
    ends_at: ev.ends_at,
    timezone: ev.timezone,
    location_name: ev.location_name,
    location_address: ev.location_address,
    networking_event_enabled: ev.networking_event_enabled,
    networking_event_name: ev.networking_event_name,
    networking_event_description: ev.networking_event_description,
    networking_event_date: ev.networking_event_date,
    networking_event_start_time: ev.networking_event_start_time,
    networking_event_end_time: ev.networking_event_end_time,
    networking_event_timezone: ev.networking_event_timezone,
    networking_event_venue_address: ev.networking_event_venue_address,
    is_paid: ev.is_paid,
    price_cents: ev.price_cents,
    currency: ev.currency,
    capacity: ev.capacity,
    registered_count: ev.registered_count ?? 0,
    registration_open: Boolean(ev.registration_open),
    url,
  };
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const typeFilter = params.get("type");
  const upcomingOnly = params.get("upcoming") === "1";
  const featuredOnly = params.get("featured") === "1";

  try {
    let events = await listPublicEvents();

    if (typeFilter === "hosted" || typeFilter === "attending") {
      events = events.filter((e) => e.event_type === typeFilter);
    }
    if (featuredOnly) {
      events = events.filter((e) => e.is_featured === 1);
    }
    if (upcomingOnly) {
      const now = Date.now();
      events = events.filter((e) => new Date(e.starts_at).getTime() >= now);
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ?? "";
    const data = events.map((e) => slim(e, siteUrl));

    return NextResponse.json(
      { ok: true, count: data.length, events: data },
      { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } },
    );
  } catch (err) {
    console.error("GET /api/events failed:", err);
    return NextResponse.json({ ok: false, error: "Failed to load events" }, { status: 500 });
  }
}
