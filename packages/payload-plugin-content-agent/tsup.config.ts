import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/**/*.{ts,tsx}", "!src/**/*.d.ts"],
  // File to file: the Pro package tests against single files of dist.
  bundle: false,
  format: ["esm"],
  target: "es2022",
  dts: false,
  clean: true,
});
