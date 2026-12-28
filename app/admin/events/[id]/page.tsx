import { notFound, redirect } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { RegistrantsView } from "@/components/admin/registrants-view";
import { isAdmin } from "@/lib/auth";
import { getEventById } from "@/lib/cloudways";

export const dynamic = "force-dynamic";

export default async function AdminEventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const authed = await isAdmin();
  if (!authed) redirect("/admin");

  const { id } = await params;
  const eventId = Number(id);
  if (!Number.isFinite(eventId)) notFound();

  const event = await getEventById(eventId);
  if (!event) notFound();

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <RegistrantsView event={event} />
      </main>
      <SiteFooter />
    </>
  );
}
