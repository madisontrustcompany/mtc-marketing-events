import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { listRegistrations, getEventById } from "@/lib/cloudways";

export const runtime = "nodejs";

/** CSV-escape a value (quote if it contains comma/quote/newline). */
function csvCell(value: unknown): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * GET /api/admin/registrations/export?event_id=<id>
 * Returns a downloadable CSV of the event's registrants.
 */
export async function GET(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const eventId = Number(req.nextUrl.searchParams.get("event_id"));
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return NextResponse.json({ ok: false, error: "Missing event_id" }, { status: 400 });
  }

  try {
    const [event, regs] = await Promise.all([
      getEventById(eventId),
      listRegistrations(eventId),
    ]);

    const header = [
      "First Name",
      "Last Name",
      "Email",
      "Phone",
      "Payment Status",
      "Amount (USD)",
      "Attended",
      "Checked In At",
      "Checked In By",
      "Manual Check-In",
      "Registered At",
    ];

    const rows = regs.map((r) => [
      r.first_name,
      r.last_name,
      r.email,
      r.phone,
      r.payment_status,
      (r.amount_cents / 100).toFixed(2),
      r.attended ? "Yes" : "No",
      r.checked_in_at ?? "",
      r.checked_in_by ?? "",
      r.is_checked_in_manual ? "Yes" : "No",
      r.created_at,
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");

    const safeSlug = (event?.slug ?? `event-${eventId}`).replace(/[^a-z0-9-_]/gi, "-");
    return new NextResponse("\uFEFF" + csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="registrants-${safeSlug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("CSV export failed:", err);
    return NextResponse.json({ ok: false, error: "Export failed" }, { status: 500 });
  }
}
