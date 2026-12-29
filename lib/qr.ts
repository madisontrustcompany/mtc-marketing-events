import "server-only";
import QRCode from "qrcode";

/**
 * Make a qrcode-generated SVG responsive: drop the fixed width/height
 * attributes (which cause clipping/distortion when the SVG is forced to
 * width:100% inside a flex box) and scale purely via the viewBox.
 */
function makeResponsiveSvg(svg: string): string {
  return svg
    .replace(/\swidth="[^"]*"/, "")
    .replace(/\sheight="[^"]*"/, "")
    .replace(
      "<svg ",
      '<svg preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto;display:block" ',
    );
}

/**
 * Render a QR code to raw SVG markup (for serving as image/svg+xml).
 */
export async function renderQrSvg(text: string): Promise<string> {
  const svg = await QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 400,
    color: { dark: "#112f49", light: "#ffffff" },
  });
  return makeResponsiveSvg(svg);
}

/**
 * Render a QR code to a PNG buffer (for serving as image/png).
 *
 * Used for the ticket email: many email clients (Outlook, Gmail web) will NOT
 * render inline SVG, so the ActiveCampaign ticket email should embed the QR as
 * a PNG image URL (see /api/qr/[token]?format=png).
 */
export async function renderQrPng(text: string): Promise<Buffer> {
  return QRCode.toBuffer(text, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 600,
    color: { dark: "#112f49", light: "#ffffff" },
  });
}

/**
 * Render a QR code to an SVG string and return a data URI.
 * Used to produce the QR image included in the ActiveCampaign ticket email.
 */
export async function qrToDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 400,
    color: { dark: "#112f49", light: "#ffffff" },
  });
}

/**
 * Render a QR code directly to an embeddable <img> data URI for the ticket page.
 * (Kept separate from qrToDataUrl so we can tune styles for on-screen display.)
 */
export async function qrToSvgDataUrl(text: string): Promise<string> {
  const svg = await QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 400,
    color: { dark: "#112f49", light: "#ffffff" },
  });
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
