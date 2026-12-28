import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Madison Trust Events",
    template: "%s | Madison Trust Events",
  },
  description:
    "Register for Madison Trust networking events — secure your spot, get your ticket, and check in with a single scan.",
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "https://lp.madisontrust.com/images/jan2026/MTC-circles-logo-e1676402279631.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
