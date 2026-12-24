import { defineConfig } from "vitest/config";
import { reactCompilerForVite } from "@repo/build-config/reactCompiler";
import { COMPILED_BY_REACT_COMPILER } from "./tsup.config";

export default defineConfig({
  plugins: [reactCompilerForVite(COMPILED_BY_REACT_COMPILER)],
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    environment: "node",
    setupFiles: ["tests/setup/translations.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
