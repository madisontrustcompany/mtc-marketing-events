import { NextRequest, NextResponse } from "next/server";
import { v4 as uuid } from "uuid";
import {
  createRegistration,
  getPublicEvent,
  getRegistrationByEmail,
  updateStripeSession,
  updateTicketToken,
} from "@/lib/cloudways";
import { buildTicketUrl, createTicketToken } from "@/lib/tickets";
import { getStripe } from "@/lib/stripe";
import { syncEventRegistrant } from "@/lib/activecampaign";
import { sendLeadToBarney } from "@/lib/barney";
import { env, hasActiveCampaign } from "@/lib/env";
import { acEventFieldValues } from "@/lib/ac-fields";
import { corsHeaders } from "@/lib/cors";

export const runtime = "nodejs";

interface RegisterBody {
  event_slug?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Attach CORS headers to a response based on the request's Origin header. */
function withCors(res: NextResponse, req: NextRequest): NextResponse {
  const headers = corsHeaders(req.headers.get("origin"));
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

/** CORS preflight for cross-origin form posts (Fluent Forms on WordPress). */
export async function OPTIONS(req: NextRequest) {
  return withCors(new NextResponse(null, { status: 204 }), req);
}

/** Parse the request body as JSON, form-encoded, or multipart. */
async function readBody(req: NextRequest): Promise<RegisterBody> {
  const contentType = req.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      return (await req.json()) as RegisterBody;
    }
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await req.formData();
      const out: Record<string, string> = {};
      for (const [k, v] of form.entries()) {
        if (typeof v === "string") out[k] = v;
      }
      return out as RegisterBody;
    }
    // Fall back: try JSON, then form data.
    const raw = await req.text();
    try {
      return JSON.parse(raw) as RegisterBody;
    } catch {
      const params = new URLSearchParams(raw);
      return Object.fromEntries(params.entries()) as RegisterBody;
    }
  } catch {
    return {};
  }
}

export async function POST(req: NextRequest) {
  const body = await readBody(req).catch(() => ({}) as RegisterBody);

  const slug = (body.event_slug ?? "").trim();
  const firstName = (body.first_name ?? "").trim();
  const lastName = (body.last_name ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const phone = (body.phone ?? "").trim();

  if (!slug) {
    return withCors(NextResponse.json({ ok: false, error: "Missing event" }, { status: 400 }), req);
  }
  if (!firstName || !lastName) {
    return withCors(
      NextResponse.json({ ok: false, error: "Please enter your first and last name" }, { status: 400 }),
      req,
    );
  }
  if (!EMAIL_RE.test(email)) {
    return withCors(
      NextResponse.json({ ok: false, error: "Please enter a valid email address" }, { status: 400 }),
      req,
    );
  }
  if (!phone) {
    return withCors(
      NextResponse.json({ ok: false, error: "Please enter a phone number" }, { status: 400 }),
      req,
    );
  }

  // Load the event (must be published).
  const event = await getPublicEvent(slug);
  if (!event) {
    return withCors(NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 }), req);
  }

  // Only events with a networking event attached are registrable.
  if (event.networking_event_enabled === 0) {
    return withCors(
      NextResponse.json(
        { ok: false, error: "Registration is not available for this event." },
        { status: 400 },
      ),
      req,
    );
  }

  // Registration can be manually disabled.
  if (event.registration_enabled === 0) {
    return withCors(
      NextResponse.json(
        { ok: false, error: "Registration is currently closed for this event." },
        { status: 403 },
      ),
      req,
    );
  }

  // Registration deadline is a hard stop.
  if (event.registration_deadline && new Date(event.registration_deadline).getTime() < Date.now()) {
    return withCors(
      NextResponse.json(
        { ok: false, error: "Registration for this event has closed." },
        { status: 403 },
      ),
      req,
    );
  }

  // Capacity check.
  if (event.is_sold_out) {
    return withCors(
      NextResponse.json({ ok: false, error: "Sorry, this event is full." }, { status: 409 }),
      req,
    );
  }

  // Already registered?
  const existing = await getRegistrationByEmail(event.id, email);
  if (existing && existing.payment_status === "paid") {
    return withCors(
      NextResponse.json(
        {
          ok: true,
          already_registered: true,
          ticket_token: existing.ticket_token,
          redirect: `/t/${existing.ticket_token}`,
        },
        { status: 200 },
      ),
      req,
    );
  }

  const ticketToken = createTicketToken({
    tid: 0, // patched after insert (we use a random token here, verified server-side)
    e: event.id,
    n: uuid(),
  });

  // NOTE: The signed token embeds the registration id only after creation.
  // We first reserve the registration row, then re-sign the token with the id.
  const isPaid = event.is_paid === 1 && event.price_cents > 0;

  // 1) Create the registration row (token is provisional until we know the id).
  let registration;
  try {
    registration = await createRegistration({
      event_id: event.id,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      ticket_token: ticketToken,
      payment_status: isPaid ? "pending" : "not_required",
      amount_cents: isPaid ? event.price_cents : 0,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("already_registered")) {
      return withCors(
        NextResponse.json(
          { ok: false, error: "You're already registered for this event." },
          { status: 409 },
        ),
        req,
      );
    }
    console.error("createRegistration failed:", err);
    return withCors(
      NextResponse.json({ ok: false, error: "Could not save your registration." }, { status: 500 }),
      req,
    );
  }

  // 2) Re-sign the ticket token with the real registration id.
  const finalToken = createTicketToken({
    tid: registration.id,
    e: event.id,
    n: uuid(),
  });
  // Persist the final token.
  await updateTicketToken(registration.id, finalToken);

  // 3) Barney lead ingest (fire-and-forget) — every registrant is a lead.
  const siteUrl = env.publicSiteUrl;
  void sendLeadToBarney({
    first_name: firstName,
    last_name: lastName,
    email,
    phone_number: phone,
    lead_source: "Networking Event Registration",
    page_url: `${siteUrl}/events/${event.slug}`,
    stripped_url: `${siteUrl}/events/${event.slug}`,
    event_name: event.title,
    event_slug: event.slug,
    event_date: event.starts_at,
  });

  // 4) Free event -> send confirmation email immediately via ActiveCampaign.
  if (!isPaid) {
    if (hasActiveCampaign()) {
      try {
        await syncEventRegistrant({
          contact: { email, firstName, lastName, phone },
          fieldValues: await acEventFieldValues({
            event,
            ticketUrl: buildTicketUrl(finalToken),
            qrImageUrl: `${siteUrl}/api/qr/${finalToken}?format=png`,
          }),
          triggerTag: env.acTriggerTag,
        });
      } catch (err) {
        console.error("ActiveCampaign sync failed:", err);
      }
    }
    return withCors(
      NextResponse.json({
        ok: true,
        free: true,
        ticket_token: finalToken,
        redirect: `/t/${finalToken}`,
      }),
      req,
    );
  }

  // 5) Paid event -> create a Stripe Checkout Session.
  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        customer_email: email,
        line_items: [
          {
            price_data: {
              currency: event.currency || "usd",
              product_data: { name: event.title },
              unit_amount: event.price_cents,
            },
            quantity: 1,
          },
        ],
        metadata: {
          registration_id: String(registration.id),
          event_id: String(event.id),
          event_slug: event.slug,
          ticket_token: finalToken,
        },
        success_url: `${siteUrl}/t/${finalToken}?paid=1`,
        cancel_url: `${siteUrl}/events/${event.slug}?canceled=1`,
      },
      // Idempotency: a double-submitted form (or a retried request) for the
      // same registration shouldn't create two Checkout Sessions. Stripe
      // returns the first session for any repeat with the same key.
      { idempotencyKey: `reg-${registration.id}` },
    );

    // Persist the Stripe session id on the registration.
    await updateStripeSession(registration.id, session.id);

    return withCors(
      NextResponse.json({ ok: true, checkout_url: session.url }),
      req,
    );
  } catch (err) {
    console.error("Stripe checkout failed:", err);
    return withCors(
      NextResponse.json(
        { ok: false, error: "Could not start checkout. Please try again." },
        { status: 500 },
      ),
      req,
    );
  }
}
