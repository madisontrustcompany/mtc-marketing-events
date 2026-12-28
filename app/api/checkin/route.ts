import { NextRequest, NextResponse } from "next/server";
import { checkInByToken, checkInById, getPublicEvent } from "@/lib/cloudways";
import { hasCheckinSession } from "@/lib/checkin-auth";
import { verifyTicketToken } from "@/lib/tickets";

export const runtime = "nodejs";

interface CheckinBody {
  event_slug?: string;
  ticket_token?: string;
  registration_id?: number;
  checked_in_by?: string;
  manual?: boolean;
}

/**
 * POST /api/checkin
 *
 * Marks an attendee as attended. Requires a valid per-event check-in session
 * (established by entering the event's shared PIN at /checkin/<slug>).
 *
 * Accepts either a signed ticket token (from a QR scan) or a registration id
 * (manual check-in fallback).
 */
export async function POST(req: NextRequest) {
  let body: CheckinBody;
  try {
    body = (await req.json()) as CheckinBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const slug = (body.event_slug ?? "").trim();
  if (!slug) {
    return NextResponse.json({ ok: false, error: "Missing event" }, { status: 400 });
  }

  const event = await getPublicEvent(slug);
  if (!event) {
    return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });
  }

  // The check-in PIN lives on the event row (admin view), but PublicEvent strips
  // it — so we validate the session cookie against the event + PIN instead.
  const { getEventById } = await import("@/lib/cloudways");
  const full = await getEventById(event.id);
  const okSession = await hasCheckinSession(
    event.id,
    slug,
    full?.checkin_pin ?? null,
  );
  if (!okSession) {
    return NextResponse.json(
      { ok: false, error: "Check-in session expired. Re-enter the PIN." },
      { status: 401 },
    );
  }

  const checkedInBy = (body.checked_in_by ?? "device").trim().slice(0, 120) || "device";

  try {
    // Manual check-in by registration id.
    if (body.registration_id) {
      const reg = await checkInById(body.registration_id, checkedInBy);
      if (reg.event_id !== event.id) {
        return NextResponse.json(
          { ok: false, error: "Registration is for a different event" },
          { status: 409 },
        );
      }
      return NextResponse.json({ ok: true, registration: reg });
    }

    // QR scan: verify the signed token, then check in.
    const token = (body.ticket_token ?? "").trim();
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "Missing ticket_token or registration_id" },
        { status: 400 },
      );
    }
    const payload = verifyTicketToken(token);
    if (!payload) {
      return NextResponse.json({ ok: false, error: "Invalid or tampered ticket" }, { status: 400 });
    }
    if (payload.e !== event.id) {
      return NextResponse.json(
        { ok: false, error: "This ticket is for a different event" },
        { status: 409 },
      );
    }

    const reg = await checkInByToken(event.id, token, checkedInBy, false);
    return NextResponse.json({ ok: true, registration: reg });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Check-in failed";
    if (msg.includes("not found")) {
      return NextResponse.json({ ok: false, error: "Ticket not found" }, { status: 404 });
    }
    console.error("Check-in error:", err);
    return NextResponse.json({ ok: false, error: "Check-in failed" }, { status: 500 });
  }
}
