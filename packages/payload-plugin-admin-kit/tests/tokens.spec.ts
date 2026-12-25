import { describe, expect, it } from "vitest";

import {
  contrastRatio,
  elevationRamp,
  parseFonts,
  parseRadius,
  parseTokens,
  tokensCss,
  tokenWarnings,
} from "../src/branding/tokens";
import { brewlineTokens } from "./brewline-tokens";

const block = (css: string, selector: string): string => {
  const start = css.indexOf(`${selector}{`);
  expect(start).toBeGreaterThanOrEqual(0);
  return css.slice(start + selector.length + 1, css.indexOf("}", start));
};

const variable = (declarations: string, name: string): string | undefined =>
  new RegExp(`(?:^|;)${name}:([^;]+)`, "u").exec(declarations)?.[1];

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

const compositeOver = (color: string, background: string): string => {
  const alpha = color.length === 9 ? Number.parseInt(color.slice(7), 16) / 255 : 1;
  const under = channels(background);
  return `#${channels(color)
    .map((value, index) => Math.round(value * alpha + (under[index] ?? 0) * (1 - alpha)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
};

describe("contrastRatio", () => {
  it("matches known WCAG pairs", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
    expect(contrastRatio("#fff", "#777")).toBe(contrastRatio("#777777", "#ffffff"));
  });

  it("composites an alpha foreground over its background", () => {
    expect(contrastRatio("#00000000", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#000000ff", "#ffffff")).toBeCloseTo(21, 5);
  });
});

describe("parseTokens", () => {
  it("accepts Brewline's palette with #rgb, #rrggbb and #rrggbbaa colours", () => {
    const parsed = parseTokens(brewlineTokens());
    expect(parsed.light.input).toBe("#fff");
    expect(parsed.light.overlay).toBe("#10161282");
    expect(parsed.dark.shadowCard).toBe("none");
  });

  it.each([
    ["light", "accent", "tomato"],
    ["light", "accent", "#12345"],
    ["dark", "ink", "#1a73e8; } body { display: none"],
    ["dark", "sidebar", 42],
  ])("throws naming branding.tokens.%s.%s for %j", (theme, key, value) => {
    const tokens = brewlineTokens();
    (tokens[theme as "light"] as Record<string, unknown>)[key] = value;
    expect(() => parseTokens(tokens)).toThrow(`branding.tokens.${theme}.${key}`);
  });

  it("throws on a missing colour, an empty breakdown and a bad breakdown colour", () => {
    const missing = brewlineTokens();
    delete (missing.light as Partial<typeof missing.light>).chip;
    expect(() => parseTokens(missing)).toThrow("branding.tokens.light.chip");

    const empty = brewlineTokens();
    empty.dark.breakdown = [];
    expect(() => parseTokens(empty)).toThrow("branding.tokens.dark.breakdown");

    const bad = brewlineTokens();
    bad.dark.breakdown = ["#b77857", "red"];
    expect(() => parseTokens(bad)).toThrow("branding.tokens.dark.breakdown[1]");
  });

  it.each(["red", "0 2px #000;}", "0 2px 3px 4px 5px #000", "2 2px 3px #000"])(
    "throws on the shadow %j",
    (value) => {
      const tokens = brewlineTokens();
      tokens.light.shadowCard = value;
      expect(() => parseTokens(tokens)).toThrow("branding.tokens.light.shadowCard");
    }
  );

  it("throws on an unknown elevation step and an alpha anchor", () => {
    const step = brewlineTokens();
    step.light.elevation = { ...step.light.elevation, 75: "#ffffff" } as never;
    expect(() => parseTokens(step)).toThrow("branding.tokens.light.elevation.75");

    const alpha = brewlineTokens();
    alpha.dark.surface = "#22282480";
    expect(() => parseTokens(alpha)).toThrow(/branding\.tokens\.dark\.surface.*opaque/u);
  });

  it("throws without both themes", () => {
    expect(() => parseTokens({ light: brewlineTokens().light } as never)).toThrow(
      "branding.tokens.dark"
    );
  });
});

describe("parseFonts", () => {
  it("accepts font-family lists", () => {
    const fonts = {
      display: '"Newsreader", Georgia, serif',
      body: "'Schibsted Grotesk', system-ui, sans-serif",
      mono: "IBM Plex Mono, monospace",
    };
    expect(parseFonts(fonts)).toEqual(fonts);
  });

  it.each(["Inter; } body { color: red", "Inter</style>", "url(x)", ""])(
    "throws naming the option for %j",
    (value) => {
      expect(() => parseFonts({ display: value })).toThrow("branding.fonts.display");
    }
  );
});

describe("parseRadius", () => {
  it("accepts integers from 0 to 32", () => {
    expect(parseRadius({ s: 0, m: 12, l: 32 })).toEqual({ s: 0, m: 12, l: 32 });
  });

  it.each([33, -1, 1.5, "12"])("throws naming the option for %j", (value) => {
    expect(() => parseRadius({ s: 8, m: value as number, l: 18 })).toThrow("branding.radius.m");
  });
});

describe("elevationRamp", () => {
  it("starts at surface, ends at ink and lands on every anchor", () => {
    const { light, dark } = parseTokens(brewlineTokens());
    const ramp = elevationRamp(light);
    expect(ramp[0]).toBe("#fefdfb");
    expect(ramp[1000]).toBe("#1c1a17");
    expect(ramp[100]).toBe("#e3ddd3");
    expect(ramp[500]).toBe("#675e55");
    expect(Object.keys(ramp)).toHaveLength(21);
    expect(elevationRamp(dark)[0]).toBe("#222824");
    expect(elevationRamp(dark)[800]).toBe("#e4e6df");
  });

  it("interpolates between anchors in OKLab, darkening step by step on a light theme", () => {
    const ramp = elevationRamp(parseTokens(brewlineTokens()).light);
    expect(ramp[300]).toMatch(/^#[0-9a-f]{6}$/u);
    const steps = Object.values(ramp);
    for (let index = 1; index < steps.length; index += 1) {
      expect(contrastRatio(steps[index] as string, "#ffffff")).toBeGreaterThanOrEqual(
        contrastRatio(steps[index - 1] as string, "#ffffff")
      );
    }
  });

  it("interpolates the whole ramp from surface to ink without anchors", () => {
    const { light } = parseTokens(brewlineTokens());
    const ramp = elevationRamp({ ...light, elevation: undefined });
    expect(ramp[0]).toBe("#fefdfb");
    expect(ramp[1000]).toBe("#1c1a17");
    expect(ramp[500]).not.toBe(ramp[0]);
  });
});

describe("tokensCss", () => {
  const css = tokensCss({
    tokens: parseTokens(brewlineTokens()),
    fonts: {
      display: '"Newsreader", serif',
      body: "Schibsted Grotesk, sans-serif",
    },
    radius: { s: 8, m: 12, l: 18 },
  });
  const light = block(css, ":root");
  const dark = block(css, 'html[data-theme="dark"]');

  it("sits in Payload's plugin layer", () => {
    expect(css.startsWith("@layer payload{")).toBe(true);
  });

  it("maps Payload's variables from the tokens in each theme", () => {
    expect(variable(light, "--theme-bg")).toBe("#f5f3ef");
    expect(variable(light, "--theme-input-bg")).toBe("#fff");
    expect(variable(light, "--theme-text")).toBe("#1c1a17");
    expect(variable(light, "--theme-elevation-0")).toBe("#fefdfb");
    expect(variable(light, "--theme-elevation-1000")).toBe("#1c1a17");
    expect(variable(light, "--theme-border-color")).toBe("#e3ddd3");
    expect(variable(light, "--theme-overlay")).toBe("#10161282");
    expect(variable(light, "--theme-success-500")).toBe("#356a50");
    expect(variable(light, "--theme-warning-500")).toBe("#8f591e");
    expect(variable(light, "--theme-error-500")).toBe("#a33d2c");
    expect(variable(light, "--theme-success-950")).toMatch(/^#[0-9a-f]{6}$/u);
    expect(variable(dark, "--theme-bg")).toBe("#171b18");
    expect(variable(dark, "--theme-elevation-0")).toBe("#222824");
    expect(variable(dark, "--theme-error-500")).toBe("#ffc7a6");
  });

  it("mirrors the status ramps in the dark theme, as Payload's dark scale does", () => {
    const surface = brewlineTokens().dark.surface;
    for (const name of ["success", "warning", "error"]) {
      const text = variable(dark, `--theme-${name}-750`) as string;
      expect(contrastRatio(text, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(variable(dark, `--theme-${name}-50`) as string, "#000000")).toBeLessThan(
        contrastRatio(variable(dark, `--theme-${name}-950`) as string, "#000000")
      );
      expect(
        contrastRatio(variable(light, `--theme-${name}-50`) as string, "#000000")
      ).toBeGreaterThan(contrastRatio(variable(light, `--theme-${name}-950`) as string, "#000000"));
    }
  });

  it("writes every kit token, deriving line and muted from the ramp", () => {
    expect(variable(light, "--ak-accent")).toBe("#9a4a23");
    expect(variable(dark, "--ak-accent")).toBe("#e8a175");
    expect(variable(light, "--ak-line")).toBe("#e3ddd3");
    expect(variable(light, "--ak-muted")).toBe("#675e55");
    expect(variable(dark, "--ak-line")).toBe("#3e4941");
    expect(variable(light, "--ak-sidebar-line")).toBe("#ffffff24");
    expect(variable(light, "--ak-shadow-card")).toBe("0 2px 3px #241b1308");
    expect(variable(dark, "--ak-shadow-card")).toBe("none");
  });

  it("uses muted for secondary text, unless elevation 500 is set", () => {
    const tokens = parseTokens(brewlineTokens());
    tokens.light.muted = "#4a4a4a";
    expect(variable(block(tokensCss({ tokens }), ":root"), "--theme-elevation-500")).toBe(
      tokens.light.elevation?.[500]
    );

    delete tokens.light.elevation;
    const muted = block(tokensCss({ tokens }), ":root");
    expect(variable(muted, "--theme-elevation-500")).toBe("#4a4a4a");
    expect(variable(muted, "--ak-muted")).toBe("#4a4a4a");
  });

  it("warns about secondary text that is hard to read", () => {
    const tokens = parseTokens(brewlineTokens());
    tokens.dark.muted = "#5a605c";
    delete tokens.dark.elevation;
    const warnings = tokenWarnings(tokens).join("\n");
    expect(warnings).toContain("dark theme: muted on canvas");
    expect(warnings).toContain("dark theme: muted on surface");
  });

  it("fills all eight breakdown slots, cycling a shorter palette", () => {
    for (let slot = 1; slot <= 8; slot += 1) {
      expect(variable(light, `--ak-breakdown-${slot}`)).toMatch(/^#[0-9a-f]{6}$/u);
    }
    expect(variable(light, "--ak-breakdown-8")).toBe("#b77857");
    expect(variable(light, "--ak-breakdown-9")).toBeUndefined();
  });

  it("derives the optional colours when they are absent", () => {
    const tokens = parseTokens(brewlineTokens());
    for (const theme of [tokens.light, tokens.dark]) {
      delete theme.sidebarLine;
      delete theme.photoCaption;
      delete theme.photoLink;
    }
    const derived = block(tokensCss({ tokens }), ":root");
    expect(variable(derived, "--ak-sidebar-line")).toMatch(/^#[0-9a-f]{6}$/u);
    expect(variable(derived, "--ak-photo-caption")).toBe("#f9f4ed");
    expect(variable(derived, "--ak-photo-link")).toBe("#f8c5a6");
  });

  it("sets fonts and radii on Payload's variables", () => {
    expect(variable(light, "--font-serif")).toBe('"Newsreader", serif');
    expect(variable(light, "--font-body")).toBe("Schibsted Grotesk, sans-serif");
    expect(variable(light, "--font-mono")).toBeUndefined();
    expect(variable(light, "--style-radius-s")).toBe("8px");
    expect(variable(light, "--style-radius-l")).toBe("18px");
    expect(variable(dark, "--font-serif")).toBeUndefined();
  });

  it("recolours primary buttons and the focus ring from the accent, leaving disabled buttons", () => {
    expect(css).toContain(
      ".btn--style-primary:not(.btn--disabled){--bg-color:var(--ak-accent);--hover-bg:var(--ak-accent-hover);--color:var(--ak-accent-ink)}"
    );
    expect(variable(light, "--accessibility-outline")).toBe("2px solid var(--ak-accent)");
    expect(variable(light, "--accessibility-outline-offset")).toBe("4px");
  });

  it("writes only fonts and radii without tokens", () => {
    const only = tokensCss({ radius: { s: 4, m: 6, l: 10 } });
    expect(only).toBe(
      "@layer payload{:root{--style-radius-s:4px;--style-radius-m:6px;--style-radius-l:10px}}"
    );
  });
});

describe("the link colour on the feature card", () => {
  const COLOURS = ["#000000", "#ffffff", "#9a4a23", "#e8a175", "#7a5cff", "#ffd400", "#777777"];

  const linkOf = (css: string, theme: "light" | "dark") =>
    variable(
      block(css, theme === "light" ? ":root" : 'html[data-theme="dark"]'),
      "--ak-feature-link"
    ) as string;

  it("keeps an accent that reads on the card", () => {
    expect(linkOf(tokensCss({ tokens: parseTokens(brewlineTokens()) }), "dark")).toBe("#e8a175");
  });

  it("moves an accent that does not read towards the card's ink, no further than it needs", () => {
    const tokens = parseTokens(brewlineTokens());
    const link = linkOf(tokensCss({ tokens }), "light");
    expect(contrastRatio(tokens.light.accent, tokens.light.feature)).toBeLessThan(4.5);
    expect(contrastRatio(link, tokens.light.feature)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(link, tokens.light.feature)).toBeLessThan(5.5);
  });

  it("reads at 4.5:1 whatever colours a client picks, or the startup check names the pair", () => {
    for (const theme of ["light", "dark"] as const) {
      for (const accent of [...COLOURS, "#9a4a2340"]) {
        for (const feature of [...COLOURS, "#1b272480"]) {
          for (const featureInk of COLOURS) {
            const tokens = brewlineTokens();
            Object.assign(tokens[theme], { accent, feature, featureInk });
            const parsed = parseTokens(tokens);
            const named = tokenWarnings(parsed).some((warning) =>
              warning.includes(`${theme} theme: featureInk on feature`)
            );
            const card = compositeOver(feature, tokens[theme].canvas);
            const ratio = contrastRatio(linkOf(tokensCss({ tokens: parsed }), theme), card);
            expect(ratio >= 4.5 || named, `${theme} ${accent} ${feature} ${featureInk}`).toBe(true);
          }
        }
      }
    }
  });
});

describe("tokenWarnings", () => {
  it("stays silent for Brewline's palette, low-contrast breakdown colours included", () => {
    expect(tokenWarnings(parseTokens(brewlineTokens()))).toEqual([]);
  });

  it("names the theme, the pair and the ratio for a failing sidebar ink", () => {
    const tokens = brewlineTokens();
    tokens.dark.sidebarInk = "#3a4a40";
    const warnings = tokenWarnings(parseTokens(tokens));
    expect(warnings).toHaveLength(1);
    const ratio = contrastRatio("#3a4a40", "#101612").toFixed(2);
    expect(warnings[0]).toContain("dark theme");
    expect(warnings[0]).toContain("sidebarInk on sidebar");
    expect(warnings[0]).toContain(`${ratio}:1`);
    expect(warnings[0]).toContain("below 4.5:1");
  });

  it("composites an alpha ink before measuring", () => {
    const tokens = brewlineTokens();
    tokens.light.sidebarInk = "#e9e9df20";
    expect(contrastRatio("#e9e9df", "#202925")).toBeGreaterThan(4.5);
    expect(tokenWarnings(parseTokens(tokens))).toEqual([
      expect.stringContaining("light theme: sidebarInk on sidebar"),
    ]);
  });

  it("checks text pairs at 4.5:1 and chart lines on the feature card at 3:1", () => {
    const tokens = brewlineTokens();
    tokens.light.ink = "#a09a90";
    tokens.light.accentInk = "#b05a30";
    tokens.light.featureInk = "#3a4a44";
    tokens.dark.chartPrevious = "#34483e";
    const warnings = tokenWarnings(parseTokens(tokens));
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("light theme: ink on canvas"),
        expect.stringContaining("light theme: ink on surface"),
        expect.stringContaining("light theme: accentInk on accent"),
        expect.stringContaining("light theme: featureInk on feature"),
        expect.stringContaining("dark theme: chartPrevious on feature"),
      ])
    );
    expect(warnings.find((warning) => warning.includes("chartPrevious"))).toContain("below 3:1");
  });

  it("checks status text, step 750 of each status ramp, on surface in each theme", () => {
    const tokens = brewlineTokens();
    tokens.dark.warning = "#2a2010";
    tokens.dark.negative = "#3a1a14";
    const warnings = tokenWarnings(parseTokens(tokens));
    expect(warnings).toEqual([
      expect.stringContaining("dark theme: warning (step 750) on surface"),
      expect.stringContaining("dark theme: negative (step 750) on surface"),
    ]);
    expect(warnings[0]).toContain("below 4.5:1");
  });
});
