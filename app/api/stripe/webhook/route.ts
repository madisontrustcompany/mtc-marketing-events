import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { env, hasActiveCampaign } from "@/lib/env";
import {
  getEventById,
  markRegistrationFailed,
  markRegistrationPaid,
} from "@/lib/cloudways";
import { buildTicketUrl } from "@/lib/tickets";
import { syncEventRegistrant } from "@/lib/activecampaign";
import { acEventFieldValues } from "@/lib/ac-fields";
import type { PublicEvent } from "@/lib/types";
import type Stripe from "stripe";

export const runtime = "nodejs";

/**
 * Stripe webhook handler.
 *
 * Handles:
 *   - checkout.session.completed  -> mark paid, trigger AC confirmation+ticket email
 *   - checkout.session.expired    -> mark failed
 *
 * Configure this endpoint in the Stripe Dashboard:
 *   https://<site>/api/stripe/webhook
 * with events: checkout.session.completed, checkout.session.expired
 * and set the signing secret as STRIPE_WEBHOOK_SECRET.
 */
export async function POST(req: NextRequest) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ ok: false, error: "Missing signature" }, { status: 400 });
  }

  const rawBody = await req.text();
  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.stripeWebhookSecret,
    );
  } catch (err) {
    console.error("Stripe webhook signature verification failed:", err);
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const sessionId = session.id;
        const paymentIntent =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        // Only finalize when payment is actually complete (delayed methods like ACH
        // arrive as `unpaid` here and later transition via payment_intent.succeeded;
        // for card payments payment_status is "paid").
        const registration = await markRegistrationPaid(sessionId, paymentIntent);

        // Send the confirmation + QR ticket via ActiveCampaign once.
        if (hasActiveCampaign() && registration.payment_status === "paid") {
          const ev = await resolveEvent(registration.event_id);

          if (ev) {
            const ticketUrl = buildTicketUrl(registration.ticket_token);
            const qrImageUrl = `${env.publicSiteUrl}/api/qr/${registration.ticket_token}?format=png`;
            try {
              await syncEventRegistrant({
                contact: {
                  email: registration.email,
                  firstName: registration.first_name,
                  lastName: registration.last_name,
                  phone: registration.phone,
                },
                fieldValues: await acEventFieldValues({
                  event: ev,
                  ticketUrl,
                  qrImageUrl,
                }),
                triggerTag: `event-${ev.slug}`,
              });
            } catch (err) {
              console.error("ActiveCampaign sync failed (paid):", err);
            }
          }
        }
        break;
      }

      case "checkout.session.expired": {
        const session = event.data.object as Stripe.Checkout.Session;
        await markRegistrationFailed(session.id).catch(() => {});
        break;
      }

      default:
        break;
    }
  } catch (err) {
    console.error("Stripe webhook handler error:", err);
    // Return 500 so Stripe retries.
    return NextResponse.json({ ok: false, error: "Handler error" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

/** Fetch an event by id shaped as a PublicEvent (strips the check-in PIN). */
async function resolveEvent(eventId: number): Promise<PublicEvent | null> {
  const ev = await getEventById(eventId);
  if (!ev) return null;
  const { checkin_pin: _pin, created_at: _c, updated_at: _u, ...pub } = ev;
  void _pin;
  void _c;
  void _u;
  return pub;
}
