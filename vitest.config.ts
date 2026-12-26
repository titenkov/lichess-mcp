import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  test: {
    projects: [
      {
        test: {
          name: "node",
          include: ["test/**/*.test.ts"],
          exclude: ["test/worker/**", "test/live/**", "test/e2e/**"],
        },
      },
      {
        // Runs inside workerd, the runtime of the hosted server.
        plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })],
        test: { name: "worker", include: ["test/worker/**/*.test.ts"] },
      },
      // Depends on lichess.org, so it only runs when asked for: pnpm test:live
      ...(mode === "live"
        ? [{ test: { name: "live", include: ["test/live/**/*.test.ts"], testTimeout: 60_000 } }]
        : []),
    ],
  },
}));
