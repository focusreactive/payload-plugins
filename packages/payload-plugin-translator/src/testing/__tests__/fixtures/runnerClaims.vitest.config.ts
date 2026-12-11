import { defineConfig } from "vitest/config";

/**
 * The suite registers `describe`/`it`, so the only way to show that it fails a runner that lies
 * about what it can do is to run it and read the outcome. See `budgetClaims.vitest.config.ts`.
 */
export default defineConfig({
  test: {
    include: ["src/testing/__tests__/fixtures/runnerClaims.fixture.ts"],
    root: new URL("../../../..", import.meta.url).pathname,
  },
});
