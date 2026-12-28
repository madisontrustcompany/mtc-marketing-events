import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getRegistrationStats, listRegistrations } from "@/lib/cloudways";

export const runtime = "nodejs";

/** GET /api/admin/registrations?event_id=<id> -> list registrants + stats. */
export async function GET(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const eventId = Number(req.nextUrl.searchParams.get("event_id"));
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return NextResponse.json({ ok: false, error: "Missing event_id" }, { status: 400 });
  }

  try {
    const [registrations, stats] = await Promise.all([
      listRegistrations(eventId),
      getRegistrationStats(eventId),
    ]);
    return NextResponse.json({ ok: true, registrations, stats });
  } catch (err) {
    console.error("listRegistrations failed:", err);
    return NextResponse.json({ ok: false, error: "Failed to load registrants" }, { status: 500 });
  }
}
