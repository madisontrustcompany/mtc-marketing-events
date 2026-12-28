import "server-only";
import crypto from "node:crypto";
import { env } from "./env";

/**
 * Per-ticket QR payload = `t_<base64url(payload)>.<base64url(hmac)>`
 * where payload = JSON { tid: registration id, e: event id, n: nonce }.
 *
 * The HMAC is computed with TICKET_HMAC_SECRET so a QR code cannot be
 * forged / guessed. Verification happens server-side on check-in.
 */

export interface TicketPayload {
  /** registration id */
  tid: number;
  /** event id */
  e: number;
  /** random nonce to make each token unique even if regenerated */
  n: string;
}

function base64url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64url(str: string): Buffer {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(padded, "base64");
}

function sign(data: string): string {
  return base64url(
    crypto.createHmac("sha256", env.ticketHmacSecret).update(data).digest(),
  );
}

/** Generate a signed ticket token for a registration. */
export function createTicketToken(payload: TicketPayload): string {
  const json = JSON.stringify(payload);
  const body = base64url(Buffer.from(json, "utf8"));
  const sig = sign(body);
  return `t_${body}.${sig}`;
}

/** Verify and decode a ticket token. Returns null if invalid/tampered. */
export function verifyTicketToken(token: string): TicketPayload | null {
  if (!token || !token.startsWith("t_")) return null;
  const rest = token.slice(2);
  const dot = rest.lastIndexOf(".");
  if (dot <= 0) return null;

  const body = rest.slice(0, dot);
  const sig = rest.slice(dot + 1);
  const expected = sign(body);

  // timing-safe compare
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(fromBase64url(body).toString("utf8"));
    if (
      typeof parsed?.tid !== "number" ||
      typeof parsed?.e !== "number" ||
      typeof parsed?.n !== "string"
    ) {
      return null;
    }
    return parsed as TicketPayload;
  } catch {
    return null;
  }
}

/** Build the URL that the QR code encodes for a ticket. */
export function buildTicketUrl(token: string): string {
  return `${env.publicSiteUrl}/t/${token}`;
}
