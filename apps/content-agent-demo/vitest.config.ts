import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("src", import.meta.url));

export default defineConfig({
  resolve: { alias: { "@payload-config": `${src}/payload.config.ts`, "@": src } },
  test: {
    environment: "node",
    globalSetup: ["src/integration/postgresDatabase.ts"],
    include: ["src/integration/**/*.int.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
