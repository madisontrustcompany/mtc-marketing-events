import { notFound } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { CheckinClient } from "@/components/checkin/checkin-client";
import { getPublicEvent } from "@/lib/cloudways";
import { hasCheckinSession } from "@/lib/checkin-auth";

export const dynamic = "force-dynamic";

export default async function CheckinPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) notFound();

  const { getEventById } = await import("@/lib/cloudways");
  const full = await getEventById(event.id);
  const pinOk = await hasCheckinSession(event.id, slug, full?.checkin_pin ?? null);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="mb-1 text-2xl font-extrabold tracking-tight text-[#112f49]">
          Check-in
        </h1>
        <p className="mb-6 text-sm text-slate-600">
          Scan attendee QR codes or search by name to check people in manually.
        </p>
        <CheckinClient
          event={{
            id: event.id,
            slug: event.slug,
            title: event.title,
            starts_at: event.starts_at,
            timezone: event.timezone,
            location_name: event.location_name,
          }}
          initialPinOk={pinOk}
        />
      </main>
      <SiteFooter />
    </>
  );
}
