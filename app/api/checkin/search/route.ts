import { NextRequest, NextResponse } from "next/server";
import { searchRegistrations, getPublicEvent } from "@/lib/cloudways";
import { hasCheckinSession } from "@/lib/checkin-auth";

export const runtime = "nodejs";

/**
 * GET /api/checkin/search?event=<slug>&q=<query>
 *
 * Search registrants by name/email for manual check-in. Requires a valid
 * per-event check-in session (PIN already entered).
 */
export async function GET(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get("event") ?? "").trim();
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (!slug) {
    return NextResponse.json({ ok: false, error: "Missing event" }, { status: 400 });
  }

  const event = await getPublicEvent(slug);
  if (!event) {
    return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });
  }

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

  try {
    const results = await searchRegistrations(event.id, q);
    // Strip the signed token — the scanner UI only needs id + name + attended.
    const safe = results.map((r) => ({
      id: r.id,
      first_name: r.first_name,
      last_name: r.last_name,
      email: r.email,
      attended: r.attended,
      payment_status: r.payment_status,
    }));
    return NextResponse.json({ ok: true, results: safe });
  } catch (err) {
    console.error("Search error:", err);
    return NextResponse.json({ ok: false, error: "Search failed" }, { status: 500 });
  }
}
