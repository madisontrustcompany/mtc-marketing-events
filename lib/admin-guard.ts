import "server-only";
import { NextResponse } from "next/server";
import { isAdmin } from "./auth";

/** Return a 401 response if the request is not an authenticated admin, else null. */
export async function requireAdmin(): Promise<NextResponse | null> {
  if (await isAdmin()) return null;
  return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
}
