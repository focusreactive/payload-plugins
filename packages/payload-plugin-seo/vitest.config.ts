import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    environment: "node",
    setupFiles: ["tests/setup/translations.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
