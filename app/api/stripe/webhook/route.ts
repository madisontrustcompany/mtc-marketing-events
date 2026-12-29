import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { env, hasActiveCampaign } from "@/lib/env";
import {
  getEventById,
  getRegistrationBySession,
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
 *   - payment_intent.succeeded    -> finalize delayed payment methods (ACH, etc.)
 *   - checkout.session.expired    -> mark failed
 *
 * Configure this endpoint in the Stripe Dashboard:
 *   https://<site>/api/stripe/webhook
 * with events: checkout.session.completed, payment_intent.succeeded,
 * checkout.session.expired — and set the signing secret as
 * STRIPE_WEBHOOK_SECRET.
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

        // Delayed payment methods (ACH, etc.) arrive here with payment_status
        // "unpaid" and only become "paid" later — that transition is handled
        // by payment_intent.succeeded below. Don't finalize on an unpaid
        // session or the grid would issue a ticket for money not received.
        if (session.payment_status !== "paid") {
          console.log(
            `checkout.session.completed with payment_status=${session.payment_status}; deferring to payment_intent.succeeded`,
          );
          break;
        }

        const paymentIntent =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        await finalizePaidRegistration(session.id, paymentIntent);
        break;
      }

      case "payment_intent.succeeded": {
        // Covers delayed payment methods, where checkout.session.completed
        // arrived with payment_status "unpaid". A PaymentIntent doesn't embed
        // the Checkout Session that created it, so list the sessions it
        // produced and finalize the one we have a registration for.
        const pi = event.data.object as Stripe.PaymentIntent;
        const stripe = getStripe();
        const sessions = await stripe.checkout.sessions.list({
          payment_intent: pi.id,
          limit: 1,
        });
        const sessionId = sessions.data[0]?.id ?? null;
        if (sessionId) {
          await finalizePaidRegistration(sessionId, pi.id);
        } else {
          console.log(
            `payment_intent.succeeded ${pi.id} has no Checkout Session; ignoring (non-checkout payment)`,
          );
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

/**
 * Mark a registration paid and send the confirmation + QR ticket email ONCE.
 *
 * Idempotent: Stripe retries webhooks (and both checkout.session.completed and
 * payment_intent.succeeded can fire for the same sale), so we check whether
 * the registration was already `paid` before touching it. If it already was,
 * we skip the ActiveCampaign sync — otherwise the attendee would get a
 * duplicate ticket email.
 */
async function finalizePaidRegistration(
  sessionId: string,
  paymentIntentId: string | null,
): Promise<void> {
  const existing = await getRegistrationBySession(sessionId);
  if (existing?.payment_status === "paid") {
    return;
  }

  const registration = await markRegistrationPaid(sessionId, paymentIntentId);

  // Send the confirmation + QR ticket via ActiveCampaign once.
  if (hasActiveCampaign() && registration.payment_status === "paid") {
    const ev = await resolveEvent(registration.event_id);
    if (!ev) return;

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
        triggerTag: env.acTriggerTag,
      });
    } catch (err) {
      console.error("ActiveCampaign sync failed (paid):", err);
    }
  }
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
