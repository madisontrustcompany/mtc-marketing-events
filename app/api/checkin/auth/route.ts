import { NextRequest, NextResponse } from "next/server";
import { getPublicEvent } from "@/lib/cloudways";
import { setCheckinSession, verifyPin } from "@/lib/checkin-auth";

export const runtime = "nodejs";

interface AuthBody {
  event_slug?: string;
  pin?: string;
}

/**
 * POST /api/checkin/auth
 *
 * Validates the shared per-event PIN and sets a signed check-in cookie so the
 * team can use /checkin/<slug> on the iPad and their phones without re-entering.
 */
export async function POST(req: NextRequest) {
  let body: AuthBody;
  try {
    body = (await req.json()) as AuthBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const slug = (body.event_slug ?? "").trim();
  const pin = (body.pin ?? "").trim();
  if (!slug || !pin) {
    return NextResponse.json({ ok: false, error: "Missing event or PIN" }, { status: 400 });
  }

  const event = await getPublicEvent(slug);
  if (!event) {
    return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });
  }

  const { getEventById } = await import("@/lib/cloudways");
  const full = await getEventById(event.id);
  const expectedPin = full?.checkin_pin ?? null;

  if (!expectedPin) {
    return NextResponse.json(
      { ok: false, error: "Check-in is not configured for this event" },
      { status: 400 },
    );
  }

  if (!verifyPin(pin, expectedPin)) {
    return NextResponse.json({ ok: false, error: "Incorrect PIN" }, { status: 401 });
  }

  await setCheckinSession(event.id, slug, expectedPin);
  return NextResponse.json({ ok: true });
}
