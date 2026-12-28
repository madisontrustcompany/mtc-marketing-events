import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { env } from "./env";

/**
 * Simple signed-cookie auth for the /admin area (single password, set via
 * ADMIN_PASSWORD). Not a user system — just enough to keep the admin UI private.
 */

export const ADMIN_COOKIE = "mtc_events_admin";

function sign(value: string): string {
  return crypto
    .createHmac("sha256", env.adminSessionSecret)
    .update(value)
    .digest("hex");
}

export function makeAdminSession(): string {
  const issued = Date.now().toString();
  return `${issued}.${sign(issued)}`;
}

export function verifyAdminSession(token: string | undefined): boolean {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const issued = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = sign(issued);
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  // 30-day expiry
  const age = Date.now() - Number(issued);
  return Number.isFinite(age) && age >= 0 && age < 30 * 24 * 60 * 60 * 1000;
}

/** Server helper: is the current request an authenticated admin? */
export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return verifyAdminSession(store.get(ADMIN_COOKIE)?.value);
}

/** Constant-time password check. */
export function checkAdminPassword(candidate: string): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(env.adminPassword);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
