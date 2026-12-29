import type { NextConfig } from "next";

const development = process.env.NODE_ENV === "development";

/**
 * Host that serves signed links to private files, such as https://files.example.com.
 * Read when the app is built. Links on this app's own host need no setting.
 */
const fileHost = process.env.FILE_ORIGIN ?? "";

/** Only this host and the file host may load anything, and no site may frame the app (design 12.3). */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js starts the page with inline scripts. No other origin may run code here.
  `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${fileHost}`,
  `frame-src 'self' blob: ${fileHost}`,
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
]
  .map((rule) => rule.trim())
  .join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The Docker image runs the small standalone server.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  // The image optimizer is off on purpose: it would keep copies of private IDs on the server,
  // and it needs sharp, which package.json replaces with an empty package.
  images: { unoptimized: true },
  // Files the server opens by name. The Docker image copies them, and Vercel only takes what is listed here.
  outputFileTracingIncludes: process.env.VERCEL ? { "/**": ["./drizzle/**/*", "./assets/**/*", "./public/images/**/*"] } : undefined,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          // The camera is for scanning boarding codes in the field app.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      {
        // An uploaded file never runs code, and only this app may show it in a frame.
        source: "/api/files/:id",
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
