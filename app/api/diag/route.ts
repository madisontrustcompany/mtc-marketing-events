import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { listPublicEvents } from "@/lib/cloudways";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Temporary diagnostics endpoint.
 * GET /api/diag
 */
export async function GET() {
  const out: Record<string, unknown> = {};

  out.env = {
    CLOUDWAYS_API_BASE_set: !!process.env.CLOUDWAYS_API_BASE,
    CLOUDWAYS_API_BASE_value: process.env.CLOUDWAYS_API_BASE ?? null,
    CLOUDWAYS_API_KEY_set: !!process.env.CLOUDWAYS_API_KEY,
    CLOUDWAYS_API_KEY_len: process.env.CLOUDWAYS_API_KEY?.length ?? 0,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? null,
  };

  // 1) Raw fetch (what the diagnostics already showed working).
  try {
    const url = `${env.cloudwaysApiBase}/events.php?action=public_list`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ingest-Key": env.cloudwaysApiKey,
      },
      body: "{}",
      cache: "no-store",
    });
    out.raw_status = res.status;
    out.raw_body_preview = (await res.text()).slice(0, 300);
  } catch (err) {
    out.raw_fetch_error = err instanceof Error ? err.message : String(err);
  }

  // 2) The actual helper the home page calls — does IT throw?
  try {
    const events = await listPublicEvents();
    out.listPublicEvents = { ok: true, count: events.length };
  } catch (err) {
    out.listPublicEvents = {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack?.split("\n").slice(0, 5) : undefined,
    };
  }

  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
