import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { getTicketInfo } from "@/lib/cloudways";
import { verifyTicketToken, buildTicketUrl } from "@/lib/tickets";
import { renderQrSvg } from "@/lib/qr";
import { formatEventDate, formatEventTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const { token } = await params;
  const { paid } = await searchParams;

  // Validate the signed token before hitting the DB.
  if (!verifyTicketToken(token)) notFound();

  const ticket = await getTicketInfo(token);
  if (!ticket) notFound();

  const qrSvg = await renderQrSvg(buildTicketUrl(token));
  const justPaid = paid === "1";

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-4 py-10">
        {justPaid && (
          <div className="mb-6 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            Payment received — you&apos;re registered! Your ticket is below.
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-[#112f49] px-6 py-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#16c1f3]">
              Your Ticket
            </p>
            <h1 className="mt-1 text-xl font-bold">{ticket.event.title}</h1>
          </div>

          <div className="p-6">
            <div className="mb-5 grid gap-1 text-sm text-slate-700">
              <p>
                <span className="font-semibold">{ticket.first_name} {ticket.last_name}</span>
              </p>
              <p>{formatEventDate(ticket.event.starts_at, ticket.event.timezone)}</p>
              <p>{formatEventTime(ticket.event.starts_at, ticket.event.timezone)}</p>
              {ticket.event.location_name && (
                <p>
                  {ticket.event.location_name}
                  {ticket.event.location_address ? ` — ${ticket.event.location_address}` : ""}
                </p>
              )}
              {ticket.payment_status === "paid" && (
                <p className="text-emerald-700">Payment status: Paid</p>
              )}
            </div>

            {/* QR code (inline SVG) */}
            <div className="mx-auto mb-4 flex w-full max-w-[280px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
              <div
                className="h-auto w-full"
                aria-label="Ticket QR code"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            </div>
            <p className="text-center text-sm text-slate-500">
              Show this QR code at the event entrance to check in.
            </p>

            {ticket.attended ? (
              <div className="mt-5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-center text-sm font-medium text-emerald-800">
                You&apos;re checked in — see you there!
              </div>
            ) : null}

            <div className="mt-6 text-center">
              <Link href="/" className="text-sm font-medium text-[#112f49] hover:underline">
                ← Back to events
              </Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
