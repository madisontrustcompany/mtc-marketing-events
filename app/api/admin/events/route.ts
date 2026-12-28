import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { createEvent, listEvents } from "@/lib/cloudways";

export const runtime = "nodejs";

/** GET /api/admin/events -> list all events (admin view). */
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const events = await listEvents();
    return NextResponse.json({ ok: true, events });
  } catch (err) {
    console.error("listEvents failed:", err);
    return NextResponse.json({ ok: false, error: "Failed to load events" }, { status: 500 });
  }
}

/** POST /api/admin/events -> create an event. */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const event = await createEvent(body);
    return NextResponse.json({ ok: true, event });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create event";
    const status = msg.includes("exists") ? 409 : 400;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
