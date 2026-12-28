import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "TripIt CRM", template: "%s · TripIt CRM" },
  icons: { icon: "/images/tripit-logo.png" },
  // A private staff tool: never index it.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={geist.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
