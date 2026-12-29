import { NextRequest, NextResponse } from "next/server";
import { env, hasActiveCampaign } from "@/lib/env";
import { applyTagToContact, upsertContact } from "@/lib/activecampaign";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * TEMPORARY diagnostics for the ActiveCampaign integration.
 *
 * GET /api/ac-diag?email=you@example.com
 *
 * Reports whether AC is configured and the trigger tag in use, then attempts:
 *   1. upsertContact(email)
 *   2. applyTagToContact(contactId, triggerTag)
 * returning the result/error of each step.
 *
 * Never returns secrets. Remove this route once AC is confirmed working.
 */
export async function GET(req: NextRequest) {
  const email = new URL(req.url).searchParams.get("email")?.trim();

  const out: Record<string, unknown> = {
    ac: {
      configured: hasActiveCampaign(),
      ACTIVE_AC_URL_set: !!env.activeCampaignApiUrl,
      ACTIVE_AC_KEY_set: !!env.activeCampaignApiKey,
      trigger_tag: env.acTriggerTag,
      field_ids: {
        eventName: process.env.AC_FIELD_EVENT_NAME ?? null,
        eventDate: process.env.AC_FIELD_EVENT_DATE ?? null,
        eventLocation: process.env.AC_FIELD_EVENT_LOCATION ?? null,
        ticketUrl: process.env.AC_FIELD_TICKET_URL ?? null,
        qrImageUrl: process.env.AC_FIELD_QR_IMAGE_URL ?? null,
      },
    },
  };

  if (!email) {
    out.note = "Add ?email=you@example.com to run a live upsert + tag test.";
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  }

  if (!hasActiveCampaign()) {
    out.error = "ActiveCampaign is NOT configured — set ACTIVECAMPAIGN_API_URL and ACTIVECAMPAIGN_API_KEY for Production and redeploy.";
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const contactId = await upsertContact({
      email,
      firstName: "AC",
      lastName: "Diag",
      phone: "5551234567",
    });
    out.contact_id = contactId;

    await applyTagToContact(contactId, env.acTriggerTag);
    out.tag_applied = env.acTriggerTag;
    out.ok = true;
  } catch (err) {
    out.ok = false;
    out.error = err instanceof Error ? err.message : String(err);
  }

  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
