import "server-only";
import QRCode from "qrcode";

/**
 * Render a QR code to raw SVG markup (for serving as image/svg+xml).
 */
export async function renderQrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 400,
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
