import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const rootDir = path.dirname(
  path.dirname(fileURLToPath(import.meta.url)),
);

const nextConfig: NextConfig = {
  // Monorepo: standalone output traces from the repo root so the
  // @miandar/shared workspace package is included in the image.
  output: "standalone",
  outputFileTracingRoot: rootDir,
  transpilePackages: ["@miandar/shared"],
};

export default nextConfig;
