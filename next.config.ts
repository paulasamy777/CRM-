import type { NextConfig } from "next";

/**
 * The browser only ever calls its own host. When API_ORIGIN is set, Next.js forwards
 * /api/admin/* to the staff API, so the session cookie stays first-party (design 3.2).
 */
const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  async rewrites() {
    return apiOrigin ? [{ source: "/api/admin/:path*", destination: `${apiOrigin}/api/admin/:path*` }] : [];
  },
};

export default nextConfig;
