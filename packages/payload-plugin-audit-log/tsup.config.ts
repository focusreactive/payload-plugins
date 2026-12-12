import { defineConfig } from "tsup";
import { reactCompilerForEsbuild } from "@repo/build-config/reactCompiler";

export default defineConfig([
  {
    entry: { index: "src/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    splitting: false,
    clean: true,
    external: ["payload"],
  },
  {
    entry: { client: "src/client.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    splitting: false,
    clean: false,
    external: ["react", "react/jsx-runtime", "react/compiler-runtime"],
    banner: { js: '"use client";' },
    esbuildPlugins: [
      reactCompilerForEsbuild({ include: /\/src\/components\/.*\.tsx$/u, target: "19" }),
    ],
  },
]);
