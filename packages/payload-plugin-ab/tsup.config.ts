import { defineConfig } from "tsup";
import { reactCompilerForEsbuild } from "@repo/build-config/reactCompiler";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "adapters/payloadGlobal/index": "src/adapters/payloadGlobal/index.ts",
    "adapters/vercelGlobal/index": "src/adapters/vercelGlobal/index.ts",
    "analytics/index": "src/analytics/index.ts",
    "analytics/client": "src/analytics/client.ts",
    "middleware/index": "src/middleware/index.ts",
    "admin/VariantsField": "src/admin/components/VariantsField.tsx",
  },
  format: ["esm"],
  dts: true,
  sourcemap: true,
  splitting: false,
  clean: true,
  external: ["payload", "react", "next", "@vercel/global-config", "@payloadcms/ui"],
  injectStyle: true,
  esbuildPlugins: [
    reactCompilerForEsbuild({
      include: /\/src\/(admin|analytics)\/components\/.*\.tsx?$/u,
      target: "19",
    }),
  ],
});
