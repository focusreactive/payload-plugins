import { defineConfig } from "vitest/config";
import { reactCompilerForVite } from "@repo/build-config/reactCompiler";
import { COMPILED_BY_REACT_COMPILER } from "./tsup.config";

const SPECS_THAT_WRITE_INTO_SRC = ["src/client/__tests__/lintZones.test.ts"];

export default defineConfig({
  plugins: [reactCompilerForVite(COMPILED_BY_REACT_COMPILER)],
  test: {
    globals: true,
    environment: "node",
    server: {
      deps: { inline: [/@payloadcms\/ui\/dist\/providers\/(Selection|Auth|ListQuery|Locale)\//u] },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "reads-src",
          include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
          exclude: SPECS_THAT_WRITE_INTO_SRC,
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: "writes-into-src",
          include: SPECS_THAT_WRITE_INTO_SRC,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
