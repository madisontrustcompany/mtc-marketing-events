import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { env } from "./env";

/**
 * Per-event check-in access. The team enters a shared PIN on /checkin/<slug>
 * once; we store a signed cookie scoped to that event slug so they don't
 * re-enter it every scan. The PIN itself lives on the event row (checkin_pin).
 */

function cookieName(slug: string): string {
  return `mtc_checkin_${slug}`;
}

function sign(eventId: number, pin: string): string {
  return crypto
    .createHmac("sha256", env.adminSessionSecret)
    .update(`checkin:${eventId}:${pin}`)
    .digest("hex");
}

export function verifyPin(pin: string, expectedPin: string | null): boolean {
  if (!expectedPin) return false;
  const a = Buffer.from(pin.trim());
  const b = Buffer.from(expectedPin.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function setCheckinSession(eventId: number, slug: string, pin: string): Promise<void> {
  const store = await cookies();
  store.set(cookieName(slug), sign(eventId, pin), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // a week — plenty for an event
  });
}

export async function hasCheckinSession(eventId: number, slug: string, pin: string | null): Promise<boolean> {
  if (!pin) return false;
  const store = await cookies();
  const token = store.get(cookieName(slug))?.value;
  if (!token) return false;
  const expected = sign(eventId, pin);
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}
