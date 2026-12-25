import type { ThemeTokens } from "@focus-reactive/payload-plugin-admin-kit";

const shared = {
  breakdown: ["#0f6e6e", "#4f86c6", "#c9853d", "#7d6bb3", "#5a9a5b", "#b55d73"],
  thumb: "#eef1f4",
  overlay: "#0e141b82",
  photoOverlay: "#0e141bd9",
};

export const light: ThemeTokens = {
  ...shared,
  canvas: "#f4f5f7",
  surface: "#ffffff",
  input: "#ffffff",
  ink: "#15191f",
  accent: "#0f6e6e",
  accentHover: "#0b5757",
  accentInk: "#ffffff",
  accentSoft: "#dcefee",
  tint: "#2a8f8f",
  positive: "#2e6b4f",
  warning: "#8a5a12",
  negative: "#a63a32",
  shadowCard: "0 1px 2px #0f172a0d",
  shadowOverlay: "0 12px 32px #0f172a29",
  elevation: { 50: "#f0f2f5", 100: "#e1e5ea", 500: "#5d6875" },
};

export const dark: ThemeTokens = {
  ...shared,
  canvas: "#0f141a",
  surface: "#18202a",
  input: "#151c25",
  ink: "#e8edf2",
  accent: "#5fc9c3",
  accentHover: "#7fdad5",
  accentInk: "#0b2424",
  accentSoft: "#1d3b3d",
  tint: "#6fd3cd",
  positive: "#8fd1ae",
  warning: "#e2b56f",
  negative: "#f2a69d",
  shadowCard: "none",
  shadowOverlay: "0 12px 32px #0008",
  elevation: { 50: "#1f2833", 100: "#2b3643", 500: "#97a4b2" },
};
