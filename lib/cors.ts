import "server-only";
import { env } from "./env";

/**
 * CORS helper for the public registration API, so the WordPress site can
 * submit a Fluent Form to /api/register cross-origin.
 *
 * Allowed origins come from ALLOWED_ORIGINS (comma-separated). The public
 * site URL is always allowed too. Requests from any other origin get no CORS
 * headers (the browser will block the response, and the POST still won't be
 * readable by the caller).
 */
export function resolveAllowedOrigin(requestOrigin: string | null): string | null {
  if (!requestOrigin) return null;

  const allowed = new Set<string>();
  allowed.add(env.publicSiteUrl);
  for (const raw of env.allowedOrigins.split(",")) {
    const origin = raw.trim().replace(/\/+$/, "");
    if (origin) allowed.add(origin);
  }

  return allowed.has(requestOrigin.replace(/\/+$/, "")) ? requestOrigin : null;
}

/** Build the CORS headers for an allowed origin (or {} when not allowed). */
export function corsHeaders(requestOrigin: string | null): Record<string, string> {
  const origin = resolveAllowedOrigin(requestOrigin);
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
