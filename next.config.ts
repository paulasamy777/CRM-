import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The image optimizer is off on purpose: it would keep copies of private IDs on the server,
  // and it needs sharp, which package.json replaces with an empty package.
  images: { unoptimized: true },
};

export default nextConfig;
