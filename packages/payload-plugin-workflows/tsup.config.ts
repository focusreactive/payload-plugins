import { defineConfig } from "tsup";
import { reactCompilerForEsbuild } from "@repo/build-config/reactCompiler";

export const COMPILED_BY_REACT_COMPILER = {
  include: /\/src\/components\/.*\.tsx?$/u,
  exclude:
    /\/components\/(document\/WorkflowHeaderAction|list\/RunCell|widget\/WorkflowsWidget|shared\/(format|history|indicator))\.tsx?$/u,
  target: "19",
} as const;

export default defineConfig({
  entry: ["src/**/*.{ts,tsx}", "!src/**/*.d.ts"],
  bundle: false,
  format: ["esm"],
  target: "es2022",
  dts: false,
  sourcemap: true,
  clean: true,
  esbuildPlugins: [reactCompilerForEsbuild(COMPILED_BY_REACT_COMPILER)],
});
