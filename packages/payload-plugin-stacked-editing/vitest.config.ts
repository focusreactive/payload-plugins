import { defineConfig } from "vitest/config";
import { reactCompilerForVite } from "@repo/build-config/reactCompiler";
import { COMPILED_BY_REACT_COMPILER } from "./tsup.config";

const DOM_SPECS = "tests/**/*.dom.spec.ts";

export default defineConfig({
  plugins: [reactCompilerForVite(COMPILED_BY_REACT_COMPILER)],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["tests/**/*.spec.ts"],
          exclude: [DOM_SPECS],
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: [DOM_SPECS],
        },
      },
    ],
  },
});
