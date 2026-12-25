import { BREAKDOWN_SLOTS, breakdownVar, CSS_VARS, TOKEN_VARS } from "../constants";
import type {
  BrandingOptions,
  ColorToken,
  ElevationStep,
  FontOptions,
  RadiusOptions,
  ThemeTokens,
} from "../types";

type Theme = "light" | "dark";
type Tokens = Record<Theme, ThemeTokens>;
type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

const THEMES: Theme[] = ["light", "dark"];

const COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu;
const LENGTH = /^(?:0|-?\d+(?:\.\d+)?px)$/u;
const FONT = /^[\w\s,"'-]+$/u;
const RADIUS_MAX = 32;

const OPTIONAL = new Set<ColorToken>([
  "muted",
  "line",
  "sidebar",
  "sidebarHover",
  "sidebarCurrent",
  "sidebarInk",
  "sidebarRow",
  "sidebarMuted",
  "sidebarAccent",
  "sidebarLine",
  "chip",
  "chipHover",
  "chipInk",
  "chartCurrent",
  "chartPrevious",
  "chartInspect",
  "photoCaption",
  "photoLink",
]);
const OPAQUE = new Set<ColorToken>(["surface", "ink", "muted", "positive", "warning", "negative"]);
const MUTED_STEP = 500;
const COLOR_TOKENS = Object.keys(TOKEN_VARS) as ColorToken[];

const ELEVATION_STEPS = Array.from({ length: 21 }, (_, index) => index * 50) as ElevationStep[];
const STATUS_STEPS = ELEVATION_STEPS.slice(1, -1);
const PHOTO_TEXT = "#ffffff";

const TEXT_MIN = 4.5;
const GRAPHIC_MIN = 3;

const fail = (option: string, rule: string, value: unknown): never => {
  throw new Error(`adminKitPlugin: ${option} must be ${rule}, got ${JSON.stringify(value)}.`);
};

const rgba = (hex: string): Rgba => {
  const digits = hex.slice(1);
  const full =
    digits.length <= 4
      ? [...digits.padEnd(4, "f")].map((digit) => digit + digit).join("")
      : digits.padEnd(8, "f");
  const [r, g, b, a] = [0, 2, 4, 6].map((at) =>
    Number.parseInt(full.slice(at, at + 2), 16)
  ) as Rgba;
  return [r, g, b, a / 255];
};

const toHex = (rgb: number[]): string =>
  `#${rgb
    .map((value) =>
      Math.round(Math.min(255, Math.max(0, value)))
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;

const toLinear = (value: number): number => {
  const c = value / 255;
  return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const over = (color: string, background: string): string => {
  const [r, g, b, a] = rgba(color);
  const under = rgba(background);
  return toHex([r, g, b].map((value, index) => value * a + (under[index] ?? 0) * (1 - a)));
};

const luminance = (hex: string): number => {
  const [r, g, b] = rgba(hex).slice(0, 3).map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrastRatio = (foreground: string, background: string): number => {
  const back = over(background, "#ffffff");
  const [high, low] = [luminance(over(foreground, back)), luminance(back)].sort(
    (x, y) => y - x
  ) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

const fromLinear = (value: number): number =>
  255 * (value <= 0.003_130_8 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);

const toOklab = (hex: string): Rgb => {
  const [r, g, b] = rgba(hex).slice(0, 3).map(toLinear) as Rgb;
  const l = Math.cbrt(0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b);
  const m = Math.cbrt(0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b);
  const s = Math.cbrt(0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b);
  return [
    0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s,
    1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s,
    0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s,
  ];
};

const fromOklab = ([lightness, a, b]: Rgb): string => {
  const l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
  const m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
  const s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
  return toHex(
    [
      4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
      -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
      -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s,
    ].map(fromLinear)
  );
};

const mix = (from: string, to: string, amount: number): string => {
  const a = toOklab(from);
  const b = toOklab(to);
  return fromOklab(a.map((value, index) => value + ((b[index] ?? 0) - value) * amount) as Rgb);
};

const ramp = (anchors: Map<number, string>, steps: number[]): Record<number, string> => {
  const positions = [...anchors.keys()].sort((x, y) => x - y);
  return Object.fromEntries(
    steps.map((step) => {
      const exact = anchors.get(step);
      if (exact) {
        return [step, exact];
      }
      const upper = positions.find((position) => position > step) ?? 1000;
      const lower = positions.filter((position) => position < step).at(-1) ?? 0;
      return [
        step,
        mix(
          anchors.get(lower) as string,
          anchors.get(upper) as string,
          (step - lower) / (upper - lower)
        ),
      ];
    })
  );
};

export const elevationRamp = (theme: ThemeTokens): Record<ElevationStep, string> =>
  ramp(
    new Map<number, string>([
      [0, theme.surface],
      [1000, theme.ink],
      ...(theme.muted ? [[MUTED_STEP, theme.muted] as const] : []),
      ...Object.entries(theme.elevation ?? {}).map(
        ([step, color]) => [Number(step), color] as const
      ),
    ]),
    ELEVATION_STEPS
  ) as Record<ElevationStep, string>;

// Payload's dark theme mirrors its status scales (step N reads step 1000 - N), so text steps turn light.
const statusRamp = (color: string, theme: Theme): Record<number, string> =>
  ramp(
    new Map([
      [0, theme === "light" ? "#ffffff" : "#000000"],
      [500, color],
      [1000, theme === "light" ? "#000000" : "#ffffff"],
    ]),
    STATUS_STEPS
  );

const checkColor = (value: unknown, option: string): string =>
  typeof value === "string" && COLOR.test(value)
    ? value.toLowerCase()
    : fail(option, "a #rgb, #rgba, #rrggbb or #rrggbbaa colour", value);

const checkOpaque = (value: string, option: string): string =>
  rgba(value)[3] === 1 ? value : fail(option, "an opaque colour, because the ramps mix it", value);

const checkShadow = (value: unknown, option: string): string => {
  const parts = typeof value === "string" ? value.trim().split(/\s+/u) : [];
  const color = parts.at(-1) ?? "";
  const lengths = parts.slice(0, -1);
  return value === "none" ||
    (lengths.length >= 2 &&
      lengths.length <= 4 &&
      lengths.every((length) => LENGTH.test(length)) &&
      COLOR.test(color))
    ? (value as string).trim().toLowerCase()
    : fail(option, 'a shadow such as "0 2px 3px #241b1308", or "none"', value);
};

const parseTheme = (input: unknown, theme: Theme): ThemeTokens => {
  const option = `branding.tokens.${theme}`;
  if (typeof input !== "object" || input === null) {
    return fail(option, "an object of theme tokens", input);
  }
  const source = input as Record<string, unknown>;

  const colors = Object.fromEntries(
    COLOR_TOKENS.flatMap((key) => {
      if (source[key] === undefined && OPTIONAL.has(key)) {
        return [];
      }
      const color = checkColor(source[key], `${option}.${key}`);
      return [[key, OPAQUE.has(key) ? checkOpaque(color, `${option}.${key}`) : color]];
    })
  );

  const breakdown = source.breakdown;
  if (!Array.isArray(breakdown) || breakdown.length === 0) {
    return fail(`${option}.breakdown`, "a non-empty list of colours", breakdown);
  }

  const elevation = Object.fromEntries(
    Object.entries((source.elevation ?? {}) as Record<string, unknown>).map(([step, color]) => {
      const name = `${option}.elevation.${step}`;
      if (!ELEVATION_STEPS.includes(Number(step) as ElevationStep)) {
        fail(name, "a step of 0, 50, 100 … 1000", step);
      }
      return [step, checkOpaque(checkColor(color, name), name)];
    })
  );

  return {
    ...(colors as Record<ColorToken, string>),
    breakdown: breakdown.map((color, index) => checkColor(color, `${option}.breakdown[${index}]`)),
    shadowCard: checkShadow(source.shadowCard, `${option}.shadowCard`),
    shadowOverlay: checkShadow(source.shadowOverlay, `${option}.shadowOverlay`),
    ...(source.elevation === undefined ? {} : { elevation }),
  };
};

export const parseTokens = (input: NonNullable<BrandingOptions["tokens"]>): Tokens => {
  const source = (input ?? {}) as Partial<Tokens>;
  return { light: parseTheme(source.light, "light"), dark: parseTheme(source.dark, "dark") };
};

export const parseFonts = (input: FontOptions): FontOptions =>
  Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      typeof value === "string" && FONT.test(value)
        ? value.trim()
        : fail(`branding.fonts.${key}`, "a CSS font-family list", value),
    ])
  );

export const parseRadius = (input: RadiusOptions): RadiusOptions =>
  Object.fromEntries(
    (["s", "m", "l"] as const).map((key) => {
      const value = input[key];
      return [
        key,
        Number.isInteger(value) && value >= 0 && value <= RADIUS_MAX
          ? value
          : fail(`branding.radius.${key}`, `an integer from 0 to ${RADIUS_MAX} (px)`, value),
      ];
    })
  ) as RadiusOptions;

const sidebarColors = (theme: ThemeTokens) => {
  const canvas = over(theme.canvas, theme.surface);
  const sidebar = theme.sidebar ?? mix(canvas, theme.surface, 0.5);
  const sidebarInk = theme.sidebarInk ?? theme.ink;
  const sidebarAccent = theme.sidebarAccent ?? theme.accent;

  const base = over(sidebar, canvas);
  const tint = (color: string, amount: number) => mix(base, over(color, base), amount);
  return {
    sidebar,
    sidebarInk,
    sidebarAccent,
    sidebarHover: tint(sidebarInk, 0.05),
    sidebarCurrent: tint(sidebarAccent, 0.14),
    sidebarRow: tint(sidebarInk, 0.85),
    sidebarMuted: tint(sidebarInk, 0.65),
    sidebarLine: tint(sidebarInk, 0.12),
    chip: tint(sidebarInk, 0.08),
    chipHover: tint(sidebarInk, 0.13),
    chipInk: tint(sidebarInk, 0.85),
  };
};

const resolved = (theme: ThemeTokens): Record<ColorToken, string> => {
  const elevation = elevationRamp(theme);
  const line = theme.line ?? elevation[100];
  const muted = elevation[MUTED_STEP];
  return {
    ...sidebarColors(theme),
    chartCurrent: theme.accent,
    chartPrevious: muted,
    chartInspect: line,
    photoCaption: PHOTO_TEXT,
    photoLink: PHOTO_TEXT,
    ...theme,
    line,
    muted,
  };
};

const themeVariables = (theme: ThemeTokens, name: Theme): [string, string][] => {
  const colors = resolved(theme);
  const elevation = elevationRamp(theme);
  const status = (scale: string, color: string): [string, string][] =>
    Object.entries(statusRamp(color, name)).map(([step, value]) => [
      `--theme-${scale}-${step}`,
      value,
    ]);

  return [
    ...COLOR_TOKENS.map((key): [string, string] => [TOKEN_VARS[key], colors[key]]),
    ...Array.from({ length: BREAKDOWN_SLOTS }, (_, index): [string, string] => [
      breakdownVar(index),
      theme.breakdown[index % theme.breakdown.length] as string,
    ]),
    [CSS_VARS.shadowCard, theme.shadowCard],
    [CSS_VARS.shadowOverlay, theme.shadowOverlay],
    ["--theme-bg", colors.canvas],
    ["--theme-input-bg", colors.input],
    ["--theme-text", colors.ink],
    ["--theme-border-color", colors.line],
    ["--theme-overlay", colors.overlay],
    ...ELEVATION_STEPS.map((step): [string, string] => [
      `--theme-elevation-${step}`,
      elevation[step],
    ]),
    ...status("success", colors.positive),
    ...status("warning", colors.warning),
    ...status("error", colors.negative),
  ];
};

const fontVariables = (fonts: FontOptions = {}): [string, string][] =>
  (
    [
      ["--font-serif", fonts.display],
      ["--font-body", fonts.body],
      ["--font-mono", fonts.mono],
    ] satisfies [string, string | undefined][]
  ).flatMap(([name, value]): [string, string][] => (value === undefined ? [] : [[name, value]]));

const radiusVariables = (radius?: RadiusOptions): [string, string][] =>
  radius
    ? (["s", "m", "l"] as const).map((key) => [`--style-radius-${key}`, `${radius[key]}px`])
    : [];

const declarations = (variables: [string, string][]): string =>
  variables.map(([name, value]) => `${name}:${value}`).join(";");

const ACCENT_RULES =
  // This layer outranks Payload's, so a bare `.btn--style-primary` would also recolour disabled buttons.
  ".btn--style-primary:not(.btn--disabled){--bg-color:var(--ak-accent);--hover-bg:var(--ak-accent-hover);--color:var(--ak-accent-ink)}" +
  ".nav__link-indicator{background:var(--ak-accent)}";

const FOCUS: [string, string][] = [
  ["--accessibility-outline", "2px solid var(--ak-accent)"],
  ["--accessibility-outline-offset", "4px"],
];

export const tokensCss = ({
  tokens,
  fonts,
  radius,
}: {
  tokens?: Tokens;
  fonts?: FontOptions;
  radius?: RadiusOptions;
}): string => {
  const root = [
    ...(tokens ? [...themeVariables(tokens.light, "light"), ...FOCUS] : []),
    ...fontVariables(fonts),
    ...radiusVariables(radius),
  ];
  const dark = tokens
    ? `html[data-theme="dark"]{${declarations(themeVariables(tokens.dark, "dark"))}}`
    : "";
  return `@layer payload{:root{${declarations(root)}}${dark}${tokens ? ACCENT_RULES : ""}}`;
};

const ratioText = (ratio: number): string => `${ratio.toFixed(2)}:1`;

type Pair = [foreground: ColorToken, background: ColorToken, minimum: number];

const PAIRS: Pair[] = [
  ["ink", "canvas", TEXT_MIN],
  ["ink", "surface", TEXT_MIN],
  ["muted", "canvas", TEXT_MIN],
  ["muted", "surface", TEXT_MIN],
  ["accentInk", "accent", TEXT_MIN],
  ["accentInk", "accentHover", TEXT_MIN],
  ["sidebarInk", "sidebar", TEXT_MIN],
  ["sidebarInk", "sidebarCurrent", TEXT_MIN],
  ["sidebarRow", "sidebar", TEXT_MIN],
  ["sidebarMuted", "sidebar", TEXT_MIN],
  ["chartCurrent", "surface", GRAPHIC_MIN],
  ["chartPrevious", "surface", GRAPHIC_MIN],
];

const STATUS_TEXT: ColorToken[] = ["positive", "warning", "negative"];
const STATUS_TEXT_STEP = 750;

export const tokenWarnings = (tokens: Tokens): string[] =>
  THEMES.flatMap((theme) => {
    const colors = resolved(tokens[theme]);
    const checks: [label: string, foreground: string, background: ColorToken, minimum: number][] = [
      ...PAIRS.map(([foreground, background, minimum]): [string, string, ColorToken, number] => [
        foreground,
        colors[foreground],
        background,
        minimum,
      ]),
      ...STATUS_TEXT.map((token): [string, string, ColorToken, number] => [
        `${token} (step ${STATUS_TEXT_STEP})`,
        statusRamp(colors[token], theme)[STATUS_TEXT_STEP] as string,
        "surface",
        TEXT_MIN,
      ]),
    ];
    return checks.flatMap(([label, foreground, background, minimum]) => {
      const ratio = contrastRatio(foreground, over(colors[background], colors.canvas));
      return ratio < minimum
        ? [
            `admin-kit: branding.tokens, ${theme} theme: ${label} on ${background} is ${ratioText(ratio)}, below ${minimum}:1.`,
          ]
        : [];
    });
  });
