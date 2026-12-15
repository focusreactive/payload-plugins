import { defineConfig } from "vitest/config";
import { reactCompilerForVite } from "@repo/build-config/reactCompiler";
import { COMPILED_BY_REACT_COMPILER } from "./tsup.config";

export default defineConfig({
  plugins: [reactCompilerForVite(COMPILED_BY_REACT_COMPILER)],
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    server: {
      deps: { inline: [/@payloadcms\/ui\/dist\/providers\/(Selection|Auth|ListQuery|Locale)\//u] },
    },
  },
});
