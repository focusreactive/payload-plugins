import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    globals: false,
    include: ["{src,tests}/**/*.test.{ts,tsx}"],
    // Integration specs (*.int.test.ts) boot a real Payload and are LOCAL-ONLY — they run via the
    // separate `test:integration` project (vitest.integration.config.ts), never in this default/unit run.
    exclude: [...configDefaults.exclude, "**/*.int.test.{ts,tsx}"],
  },
  esbuild: { jsx: "automatic" },
});
