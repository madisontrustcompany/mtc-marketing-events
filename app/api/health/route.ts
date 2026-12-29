import { NextResponse } from "next/server";
import { stripeKeyMode, stripeModeMismatch } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health
 *
 * Small go-live guard. Reports whether the Stripe config looks internally
 * consistent so a mis-set deploy is obvious:
 *
 *   - `stripe.mode`: "test" | "live" | null (derived from the key's prefix,
 *     never the key itself)
 *   - `stripe.key_present` / `stripe.webhook_secret_present`
 *   - `stripe.mode_mismatch`: set when STRIPE_MODE disagrees with the key
 *
 * `status` is "ok" when the Stripe config is coherent, else "misconfigured".
 * This endpoint exposes NO secrets and no PII, so it is safe to hit
 * unauthenticated (and for uptime monitors).
 */
export async function GET() {
  const keyPresent = Boolean(process.env.STRIPE_SECRET_KEY);
  const webhookPresent = Boolean(process.env.STRIPE_WEBHOOK_SECRET);
  const mode = stripeKeyMode();
  const mismatch = stripeModeMismatch();

  const problems: string[] = [];
  if (!keyPresent) problems.push("STRIPE_SECRET_KEY is not set");
  if (!webhookPresent) problems.push("STRIPE_WEBHOOK_SECRET is not set");
  if (mismatch) problems.push(mismatch);

  const stripe = {
    mode,
    key_present: keyPresent,
    webhook_secret_present: webhookPresent,
    mode_mismatch: mismatch,
  };

  return NextResponse.json(
    {
      ok: problems.length === 0,
      status: problems.length === 0 ? "ok" : "misconfigured",
      stripe,
      problems,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
