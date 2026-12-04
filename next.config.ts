import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Vercel restores .next/cache between builds. With the Turbopack build cache on, the production build
    // after the redesign (PR 8) reused a stale Tailwind result and shipped the old CSS while the HTML was
    // new. Builds are about 40 seconds, so correctness wins over the warm cache.
    turbopackFileSystemCacheForBuild: false,
  },
  // Security headers on every route (see docs/operations.md). The CSP is REPORT-ONLY for now.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          dev: process.env.NODE_ENV === "development",
        }),
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
