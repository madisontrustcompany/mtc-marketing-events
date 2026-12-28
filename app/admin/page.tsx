import { SiteHeader, SiteFooter } from "@/components/site-header";
import { AdminLogin } from "@/components/admin/admin-login";
import { EventsManager } from "@/components/admin/events-manager";
import { isAdmin } from "@/lib/auth";
import { listEvents } from "@/lib/cloudways";
import type { EventRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const authed = await isAdmin();

  if (!authed) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-2xl px-4 py-12">
          <AdminLogin />
        </main>
        <SiteFooter />
      </>
    );
  }

  let events: EventRecord[] = [];
  try {
    events = await listEvents();
  } catch (err) {
    console.error("Failed to load events:", err);
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-extrabold tracking-tight text-[#112f49]">
          Event admin
        </h1>
        <EventsManager initialEvents={events} />
      </main>
      <SiteFooter />
    </>
  );
}
