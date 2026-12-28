import { notFound } from "next/navigation";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { RegistrationForm } from "@/components/registration-form";
import { getPublicEvent } from "@/lib/cloudways";
import {
  formatEventDate,
  formatEventTime,
  formatMoney,
  isEventPast,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) notFound();

  const past = isEventPast(event.starts_at);
  const soldOut = event.is_sold_out;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <Link href="/" className="text-sm font-medium text-[#112f49] hover:underline">
          ← All events
        </Link>

        <div className="mt-4 grid gap-8 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {event.is_paid ? (
                <span className="rounded-full bg-[#e1f8ff] px-3 py-1 text-sm font-semibold text-[#112f49]">
                  {formatMoney(event.price_cents, event.currency)}
                </span>
              ) : (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
                  Complimentary
                </span>
              )}
              {past && (
                <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-semibold text-slate-700">
                  This event has passed
                </span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-[#112f49]">{event.title}</h1>
            {event.subtitle && <p className="mt-2 text-lg text-slate-600">{event.subtitle}</p>}

            <dl className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm">
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 font-semibold text-slate-700">Date</dt>
                <dd className="text-slate-700">{formatEventDate(event.starts_at, event.timezone)}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 font-semibold text-slate-700">Time</dt>
                <dd className="text-slate-700">{formatEventTime(event.starts_at, event.timezone)}</dd>
              </div>
              {event.location_name && (
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 font-semibold text-slate-700">Location</dt>
                  <dd className="text-slate-700">
                    {event.location_name}
                    {event.location_address ? (
                      <span className="block text-slate-500">{event.location_address}</span>
                    ) : null}
                  </dd>
                </div>
              )}
              {event.capacity != null && (
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 font-semibold text-slate-700">Capacity</dt>
                  <dd className="text-slate-700">
                    {event.capacity} attendees
                    {event.spots_remaining != null ? ` · ${event.spots_remaining} spots left` : ""}
                  </dd>
                </div>
              )}
            </dl>

            {event.description && (
              <div className="mt-6 whitespace-pre-line text-slate-700">{event.description}</div>
            )}
          </div>

          <div className="lg:col-span-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              {past ? (
                <p className="text-sm text-slate-600">
                  Registration is closed for this event.
                </p>
              ) : soldOut ? (
                <p className="text-sm font-medium text-rose-700">
                  Sorry, this event is sold out.
                </p>
              ) : (
                <>
                  <h2 className="mb-4 text-lg font-bold text-[#112f49]">Register</h2>
                  <RegistrationForm eventSlug={event.slug} />
                </>
              )}
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
