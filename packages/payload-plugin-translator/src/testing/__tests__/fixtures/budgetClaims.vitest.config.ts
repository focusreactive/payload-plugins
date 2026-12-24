import { defineConfig } from "vitest/config";

/**
 * The kit registers `describe`/`it`, so the only way to show that it *fails* a dishonest provider
 * is to run it and read the outcome. This config exists so that run can be started deliberately,
 * by the kit's own test, without the fixture joining the package's ordinary suite.
 */
export default defineConfig({
  test: {
    include: ["src/testing/__tests__/fixtures/budgetClaims.fixture.ts"],
    root: new URL("../../../..", import.meta.url).pathname,
  },
});
