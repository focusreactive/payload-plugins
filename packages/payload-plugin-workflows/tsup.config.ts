import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/**/*.{ts,tsx}", "!src/**/*.d.ts"],
  bundle: false,
  format: ["esm"],
  target: "es2022",
  dts: false,
  sourcemap: true,
  clean: true,
});
