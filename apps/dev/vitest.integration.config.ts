import { defineConfig } from "vitest/config";

// Integration tests: boot a REAL Payload (node env). Run via `test:integration` and excluded from the
// default unit run (see vitest.config.ts). CI runs them on sqlite.
const EACH_BOOT_HAS_ITS_OWN_FILE = ["sqlite", undefined].includes(process.env.DB_ADAPTER);

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    globals: false,
    include: ["src/integration/**/*.int.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    // Each spec file gets its OWN fresh isolated fork: booting more than one Payload in a single
    // process collides on Payload's module-level singletons (corrupts the DB adapter). Postgres and
    // Mongo runs share one server, so their files also run one at a time.
    fileParallelism: EACH_BOOT_HAS_ITS_OWN_FILE,
    pool: "forks",
    isolate: true,
  },
  esbuild: { jsx: "automatic" },
});
