import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Trip day",
  manifest: "/field/app.webmanifest",
  appleWebApp: { capable: true, title: "Trip day", statusBarStyle: "black" },
  icons: { icon: "/images/tripit-logo.png", apple: "/field/icon-180.png" },
};

// A meta tag cannot use a token.
// eslint-disable-next-line no-restricted-syntax
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0a0a09" };

/** Outside the dashboard: one phone-sized app that also opens without signal (SRS 6.4). */
export default function FieldLayout({ children }: { children: ReactNode }) {
  return children;
}
