import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const rootDir = path.dirname(
  path.dirname(fileURLToPath(import.meta.url)),
);

const apiInternalUrl = (
  process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000"
).replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Phase 8 baseline headers (apply even when the standalone server is
  // exposed directly). Content-Security-Policy is enforced by the
  // production nginx (nginx/prod.conf) so it can be tuned per deployment
  // without rebuilding; HSTS likewise only exists behind TLS there.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  // Browser calls same-origin /api/*; Next proxies server-side to the API
  // container (API_INTERNAL_URL). No localhost URLs ever reach the browser.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${apiInternalUrl}/api/:path*` },
      { source: "/health/:path*", destination: `${apiInternalUrl}/health/:path*` },
    ];
  },
  // Monorepo: standalone output traces from the repo root so the
  // @miandar/shared workspace package is included in the image.
  output: "standalone",
  outputFileTracingRoot: rootDir,
  transpilePackages: ["@miandar/shared"],
};

export default nextConfig;
