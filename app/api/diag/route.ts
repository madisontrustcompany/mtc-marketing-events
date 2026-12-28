import { NextResponse } from "next/server";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Temporary diagnostics endpoint (protected by nothing sensitive — it never
 * returns the API key, only whether it's set and the resulting error text).
 *
 * GET /api/diag  ->  { } tells you what the Cloudways call does from Vercel.
 *
 * Remove this route once the deploy is confirmed working.
 */
export async function GET() {
  const out: Record<string, unknown> = {};

  // Which env vars are present (booleans only — never echo secrets).
  out.env = {
    CLOUDWAYS_API_BASE_set: !!process.env.CLOUDWAYS_API_BASE,
    CLOUDWAYS_API_BASE_value: process.env.CLOUDWAYS_API_BASE ?? null,
    CLOUDWAYS_API_KEY_set: !!process.env.CLOUDWAYS_API_KEY,
    CLOUDWAYS_API_KEY_len: process.env.CLOUDWAYS_API_KEY?.length ?? 0,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? null,
    TICKET_HMAC_SECRET_set: !!process.env.TICKET_HMAC_SECRET,
    ADMIN_PASSWORD_set: !!process.env.ADMIN_PASSWORD,
    ADMIN_SESSION_SECRET_set: !!process.env.ADMIN_SESSION_SECRET,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ?? null,
  };

  // Attempt the public_list call and report exactly what happens.
  try {
    const url = `${env.cloudwaysApiBase}/events.php?action=public_list`;
    out.url = url;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ingest-Key": env.cloudwaysApiKey,
      },
      body: "{}",
      cache: "no-store",
    });
    out.status = res.status;
    const text = await res.text();
    out.body_preview = text.slice(0, 500);
  } catch (err) {
    out.fetch_error = err instanceof Error ? err.message : String(err);
  }

  return NextResponse.json(out, {
    headers: { "Cache-Control": "no-store" },
  });
}
