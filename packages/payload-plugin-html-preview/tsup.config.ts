import { defineConfig } from "tsup";
import { reactCompilerForEsbuild } from "@repo/build-config/reactCompiler";

export default defineConfig({
  entry: ["src/**/*.{ts,tsx}"],
  bundle: false,
  format: ["esm"],
  target: "es2022",
  dts: false,
  sourcemap: true,
  clean: true,
  esbuildPlugins: [
    reactCompilerForEsbuild({ include: /\/src\/components\/.*\.tsx?$/u, target: "19" }),
  ],
});
