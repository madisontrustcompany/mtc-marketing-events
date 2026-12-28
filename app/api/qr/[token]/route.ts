import { NextResponse } from "next/server";
import { verifyTicketToken } from "@/lib/tickets";
import { renderQrSvg } from "@/lib/qr";
import { buildTicketUrl } from "@/lib/tickets";

export const runtime = "nodejs";

/**
 * GET /api/qr/<ticket_token>
 *
 * Returns an SVG QR code for the ticket. Used as the `src` for <img> tags in
 * the ActiveCampaign confirmation email (and anywhere else a QR image is handy).
 * Only valid, signed ticket tokens produce a QR — invalid tokens 404.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;

  if (!verifyTicketToken(token)) {
    return NextResponse.json({ ok: false, error: "Invalid ticket" }, { status: 404 });
  }

  const svg = await renderQrSvg(buildTicketUrl(token));

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
