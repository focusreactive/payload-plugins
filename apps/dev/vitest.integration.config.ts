import { defineConfig } from "vitest/config";

const eachBootHasItsOwnDatabaseFile = ["sqlite", undefined].includes(process.env.DB_ADAPTER);

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    globals: false,
    include: ["src/integration/**/*.int.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: eachBootHasItsOwnDatabaseFile,
    // Payload keeps module-level singletons, so two boots in one process corrupt the database adapter.
    pool: "forks",
    isolate: true,
  },
  esbuild: { jsx: "automatic" },
});
