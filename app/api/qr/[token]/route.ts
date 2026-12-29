import { NextResponse } from "next/server";
import { verifyTicketToken } from "@/lib/tickets";
import { renderQrSvg, renderQrPng } from "@/lib/qr";
import { buildTicketUrl } from "@/lib/tickets";

export const runtime = "nodejs";

/**
 * GET /api/qr/<ticket_token>
 *
 * Returns a QR code for the ticket. Default format is SVG; pass `?format=png`
 * to get a PNG (use this for the ActiveCampaign ticket email, since many email
 * clients will not render inline SVG).
 *
 * Only valid, signed ticket tokens produce a QR — invalid tokens 404.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;

  if (!verifyTicketToken(token)) {
    return NextResponse.json({ ok: false, error: "Invalid ticket" }, { status: 404 });
  }

  const url = buildTicketUrl(token);
  const format = new URL(req.url).searchParams.get("format")?.toLowerCase();

  if (format === "png") {
    const png = await renderQrPng(url);
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  const svg = await renderQrSvg(url);

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
