import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { deleteEvent, updateEvent } from "@/lib/cloudways";

export const runtime = "nodejs";

/** PATCH /api/admin/events/<id> -> update an event. */
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await ctx.params;
  const eventId = Number(id);
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return NextResponse.json({ ok: false, error: "Invalid event id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const event = await updateEvent(eventId, body);
    return NextResponse.json({ ok: true, event });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update event";
    const status = msg.includes("exists") ? 409 : 400;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}

/** DELETE /api/admin/events/<id> -> delete an event. */
export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await ctx.params;
  const eventId = Number(id);
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return NextResponse.json({ ok: false, error: "Invalid event id" }, { status: 400 });
  }

  try {
    await deleteEvent(eventId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("deleteEvent failed:", err);
    return NextResponse.json({ ok: false, error: "Failed to delete event" }, { status: 500 });
  }
}
