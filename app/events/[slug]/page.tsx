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
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ canceled?: string }>;
}) {
  const { slug } = await params;
  const { canceled } = await searchParams;
  const event = await getPublicEvent(slug);
  if (!event) notFound();

  const past = isEventPast(event.starts_at);
  const soldOut = event.is_sold_out;
  // An event is registrable only when it has a networking event attached.
  const registrable = event.networking_event_enabled === 1;
  // Registration is open only if the networking event is registrable AND open
  // (enabled, published, deadline not passed).
  const canRegister = registrable && event.registration_open !== false;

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
              {!registrable ? (
                <span className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-semibold text-indigo-800">
                  We&apos;ll be there
                </span>
              ) : event.is_paid ? (
                <span className="rounded-full bg-[#e1f8ff] px-3 py-1 text-sm font-semibold text-[#112f49]">
                  {formatMoney(event.price_cents, event.currency)}
                </span>
              ) : (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
                  Complimentary
                </span>
              )}
              {registrable && (
                <span className="rounded-full bg-[#e1f8ff] px-3 py-1 text-sm font-semibold text-[#112f49]">
                  Networking event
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
              {(event.city || event.state) && (
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 font-semibold text-slate-700">Location</dt>
                  <dd className="text-slate-700">
                    {[event.city, event.state].filter(Boolean).join(", ")}
                  </dd>
                </div>
              )}
              {event.event_website && (
                <div className="flex gap-2">
                  <dt className="w-24 shrink-0 font-semibold text-slate-700">Website</dt>
                  <dd className="text-slate-700">
                    <a
                      href={event.event_website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#16c1f3] hover:underline"
                    >
                      Visit event website ↗
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            {event.networking_event_enabled === 1 && event.networking_event_name && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-lg font-bold text-[#112f49]">{event.networking_event_name}</h2>
                {event.networking_event_description && (
                  <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                    {event.networking_event_description}
                  </p>
                )}
                <div className="mt-3 space-y-1 text-sm text-slate-600">
                  {event.networking_event_date && (
                    <p>
                      {event.networking_event_date}
                      {event.networking_event_start_time ? ` · ${event.networking_event_start_time}` : ""}
                      {event.networking_event_end_time ? `–${event.networking_event_end_time}` : ""}
                      {event.networking_event_timezone ? ` (${event.networking_event_timezone})` : ""}
                    </p>
                  )}
                  {event.networking_event_venue_address && <p>{event.networking_event_venue_address}</p>}
                </div>
              </div>
            )}

            {event.description && (
              <div className="mt-6 whitespace-pre-line text-slate-700">{event.description}</div>
            )}
          </div>

          <div className="lg:col-span-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              {!registrable ? (
                <>
                  <p className="text-sm text-slate-600">
                    We&apos;ll be at this event — there&apos;s nothing to register for here. Come
                    say hello, or{" "}
                    <Link href="/" className="font-medium text-[#16c1f3] hover:underline">
                      see our other events
                    </Link>
                    .
                  </p>
                  {event.event_website && (
                    <a
                      href={event.event_website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1 rounded-lg bg-[#112f49] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0c2237]"
                    >
                      Event website ↗
                    </a>
                  )}
                </>
              ) : past ? (
                <p className="text-sm text-slate-600">
                  Registration is closed for this event.
                </p>
              ) : !canRegister ? (
                <p className="text-sm text-slate-600">
                  Registration is currently closed for this event.
                </p>
              ) : soldOut ? (
                <p className="text-sm font-medium text-rose-700">
                  Sorry, this event is sold out.
                </p>
              ) : (
                <>
                  <h2 className="mb-4 text-lg font-bold text-[#112f49]">Register</h2>
                  {canceled === "1" && (
                    <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      Payment canceled — no charge was made. You can register again below.
                    </div>
                  )}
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
