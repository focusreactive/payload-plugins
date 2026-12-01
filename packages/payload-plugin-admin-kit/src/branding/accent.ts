import type { BrandingOptions } from "../types.js";

type Accent = { light: string; dark: string };
type Theme = keyof Accent;

export type AccentColors = { accent: string; fg: string; hover: string };

const HEX = /^#[0-9a-f]{6}$/iu;
const BLACK = "#000000";
const WHITE = "#ffffff";
const HOVER_MIX = 0.12;

// Payload 3.84.1 `--theme-bg` (= `--theme-elevation-0`) per theme, from `@payloadcms/ui/dist/scss/colors.scss`.
const THEME_BG: Accent = { light: "#ffffff", dark: "#141414" };

const TEXT_MIN = 4.5;
const CONTROL_MIN = 3;

const channels = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

const toHex = (rgb: number[]): string =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

const luminance = (hex: string): number => {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrastRatio = (a: string, b: string): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

const checkHex = (value: unknown, name: string): string => {
  if (typeof value !== "string" || !HEX.test(value)) {
    throw new Error(
      `adminKitPlugin: branding.accent ${name} must be a #rrggbb colour, got ${JSON.stringify(value)}.`
    );
  }
  return value.toLowerCase();
};

export const parseAccent = (input: NonNullable<BrandingOptions["accent"]>): Accent =>
  typeof input === "string"
    ? { light: checkHex(input, "value"), dark: checkHex(input, "value") }
    : { light: checkHex(input?.light, "light"), dark: checkHex(input?.dark, "dark") };

export const accentColors = (accent: string): AccentColors => {
  const fg = contrastRatio(accent, BLACK) >= contrastRatio(accent, WHITE) ? BLACK : WHITE;
  const toward = channels(fg === BLACK ? WHITE : BLACK);
  const hover = toHex(
    channels(accent).map((value, index) => value + ((toward[index] ?? 0) - value) * HOVER_MIX)
  );
  return { accent, fg, hover };
};

const ratioText = (ratio: number): string => `${ratio.toFixed(2)}:1`;

export const accentWarnings = (accent: Accent): string[] =>
  (["light", "dark"] as Theme[]).flatMap((theme) => {
    const { accent: color, fg, hover } = accentColors(accent[theme]);
    const warnings: string[] = [];
    for (const [surface, background] of [
      ["accent", color],
      ["hover colour", hover],
    ] as const) {
      const ratio = contrastRatio(fg, background);
      if (ratio < TEXT_MIN) {
        warnings.push(
          `Admin kit accent ${color}, ${theme} theme: button text on the ${surface} is ${ratioText(ratio)}, below ${TEXT_MIN}:1.`
        );
      }
    }
    const edge = contrastRatio(color, THEME_BG[theme]);
    if (edge < CONTROL_MIN) {
      warnings.push(
        `Admin kit accent ${color}, ${theme} theme: the accent against the background is ${ratioText(edge)}, below ${CONTROL_MIN}:1.`
      );
    }
    return warnings;
  });
