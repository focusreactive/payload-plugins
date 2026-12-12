import { defineConfig } from "tsup";
import { reactCompilerForEsbuild } from "@repo/build-config/reactCompiler";

export const COMPILED_BY_REACT_COMPILER = {
  include: /\/src\/(admin|client\/react)\/.*\.tsx?$/u,
  target: "18",
} as const;

export default defineConfig({
  entry: ["src/**/*.{ts,tsx}"],
  bundle: false,
  format: ["esm"],
  target: "es2022",
  dts: false,
  sourcemap: true,
  clean: true,
  esbuildPlugins: [reactCompilerForEsbuild(COMPILED_BY_REACT_COMPILER)],
});
