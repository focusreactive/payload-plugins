import { defineConfig } from "tsup";
import { reactCompilerForEsbuild } from "@repo/build-config/reactCompiler";

export const COMPILED_BY_REACT_COMPILER = {
  include:
    /\/src\/(create\/CreateLauncher|dashboard\/(RangeControl|views)|list\/StatusSteps|payload-compat\.client|sidebar\/(NavLink|Panel|Rail|SidebarNav|useKeptScroll|useLiveSidebar|usePlace)|topbar\/(SearchDialog|SettingsDialog|SettingsLauncher|ThemeAction|useModalDialog|useRemoteResults)|ui\/(KitText|charts\/ChartInspector|frame\/(WidgetBody|WidgetBoundary|WidgetFrame)|useCurrentMinute))\.tsx?$/u,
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
