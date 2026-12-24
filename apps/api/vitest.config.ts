import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Vitest config for @miandar/api.
 * - @miandar/shared resolves to its built dist in tests too (root `npm test`
 *   builds shared first), so tests exercise the same artifact as production.
 * - Integration tests use PGlite (real PostgreSQL compiled to WASM) applying
 *   the generated migration SQL — see test/db/migrations.integration.test.ts.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@miandar/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
