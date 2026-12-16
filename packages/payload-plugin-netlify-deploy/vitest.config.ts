import { defineConfig } from "vitest/config";
import { reactCompilerForVite } from "@repo/build-config/reactCompiler";
import { COMPILED_BY_REACT_COMPILER } from "./tsup.config";

export default defineConfig({
  plugins: [reactCompilerForVite(COMPILED_BY_REACT_COMPILER)],
  test: {
    environment: "node",
    globals: false,
    include: ["tests/**/*.test.{ts,tsx}"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    pool: "forks",
    isolate: true,
  },
  esbuild: { jsx: "automatic" },
});
