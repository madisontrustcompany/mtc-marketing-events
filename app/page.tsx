import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { listPublicEvents } from "@/lib/cloudways";
import { formatEventDateTime, formatMoney, isEventPast } from "@/lib/format";
import type { PublicEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let events: PublicEvent[] = [];
  let loadError = false;
  try {
    events = await listPublicEvents();
  } catch (err) {
    console.error("Failed to load events:", err);
    loadError = true;
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <section className="mb-10">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#112f49] sm:text-4xl">
            Networking Events
          </h1>
          <p className="mt-3 max-w-2xl text-slate-600">
            Connect with fellow investors and professionals at Madison Trust
            networking events. Register below to secure your spot.
          </p>
        </section>

        {loadError && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
            We couldn&apos;t load events right now. Please try again shortly.
          </div>
        )}

        {!loadError && events.length === 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center text-slate-600">
            No upcoming events are posted yet. Check back soon.
          </div>
        )}

        <div className="grid gap-6">
          {events.map((ev) => {
            const past = isEventPast(ev.starts_at);
            const soldOut = ev.is_sold_out;
            const registrable = ev.networking_event_enabled === 1;
            return (
              <article
                key={ev.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
              >
                <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      {registrable ? (
                        ev.is_paid ? (
                          <span className="rounded-full bg-[#e1f8ff] px-2.5 py-0.5 text-xs font-semibold text-[#112f49]">
                            {formatMoney(ev.price_cents, ev.currency)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            Complimentary
                          </span>
                        )
                      ) : (
                        <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                          We&apos;ll be there
                        </span>
                      )}
                      {registrable && ev.networking_event_enabled === 1 && (
                        <span className="rounded-full bg-[#e1f8ff] px-2.5 py-0.5 text-xs font-semibold text-[#112f49]">
                          Networking event
                        </span>
                      )}
                      {past && (
                        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          Past
                        </span>
                      )}
                      {soldOut && !past && registrable && (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          Sold out
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-[#112f49]">{ev.title}</h2>
                    {ev.subtitle && <p className="text-sm text-slate-600">{ev.subtitle}</p>}
                    <p className="mt-2 text-sm text-slate-500">
                      {formatEventDateTime(ev.starts_at, ev.timezone)}
                      {ev.location_name ? ` · ${ev.location_name}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <Link
                      href={`/events/${ev.slug}`}
                      className="inline-flex items-center justify-center rounded-lg bg-[#16c1f3] px-5 py-2.5 font-semibold text-[#112f49] transition hover:bg-[#0fb0e0]"
                    >
                      {registrable ? "View & register" : "View details"}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
