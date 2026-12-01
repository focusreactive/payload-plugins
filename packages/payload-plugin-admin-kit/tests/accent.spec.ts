import { describe, expect, it } from "vitest";

import {
  accentColors,
  accentWarnings,
  contrastRatio,
  parseAccent,
} from "../src/branding/accent.js";
import { accentCss } from "../src/branding/AccentStyle.js";

describe("contrastRatio", () => {
  it("matches known WCAG pairs", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
    expect(contrastRatio("#ffffff", "#777777")).toBe(contrastRatio("#777777", "#ffffff"));
    expect(contrastRatio("#3366cc", "#3366cc")).toBe(1);
  });
});

describe("parseAccent", () => {
  it("uses one colour for both themes, or a pair", () => {
    expect(parseAccent("#1A73E8")).toEqual({ light: "#1a73e8", dark: "#1a73e8" });
    expect(parseAccent({ light: "#1a73e8", dark: "#8ab4f8" })).toEqual({
      light: "#1a73e8",
      dark: "#8ab4f8",
    });
  });

  it.each(["blue", "#fff", "#12345g", "#1234567", "1a73e8", "#1a73e8; } body { display: none"])(
    "throws on %j",
    (value) => {
      expect(() => parseAccent(value)).toThrow(/#rrggbb/u);
    }
  );

  it("throws on a bad half of a pair", () => {
    expect(() => parseAccent({ light: "#1a73e8", dark: "red" })).toThrow(/dark/u);
  });
});

describe("accentColors", () => {
  it("picks the foreground with the higher ratio", () => {
    expect(accentColors("#1a1a6e").fg).toBe("#ffffff");
    expect(accentColors("#ffd54f").fg).toBe("#000000");
  });

  it("never lowers the foreground ratio on hover", () => {
    for (let step = 0; step <= 255; step += 15) {
      for (const hex of [
        `#${step.toString(16).padStart(2, "0")}3366`,
        `#33${step.toString(16).padStart(2, "0")}66`,
        `#${step.toString(16).padStart(2, "0").repeat(3)}`,
      ]) {
        const { accent, fg, hover } = accentColors(hex);
        expect(contrastRatio(fg, hover)).toBeGreaterThanOrEqual(contrastRatio(fg, accent));
      }
    }
  });
});

describe("accentWarnings", () => {
  it("passes an accent that holds in both themes", () => {
    expect(accentWarnings(parseAccent({ light: "#1a56db", dark: "#76a9fa" }))).toEqual([]);
  });

  it("names the dark theme and the ratio for an accent that fails there", () => {
    const warnings = accentWarnings(parseAccent("#1a1a6e"));
    expect(warnings).toHaveLength(1);
    const ratio = contrastRatio("#1a1a6e", "#141414").toFixed(2);
    expect(warnings[0]).toContain("dark theme");
    expect(warnings[0]).toContain(`${ratio}:1`);
    expect(warnings[0]).toContain("below 3:1");
  });

  it("names the light theme for a pale accent", () => {
    const warnings = accentWarnings(parseAccent("#ffe082"));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("light theme");
  });
});

describe("accentCss", () => {
  it("sets the three variables per theme", () => {
    const css = accentCss({ light: accentColors("#1a56db"), dark: accentColors("#76a9fa") });
    expect(css).toContain(
      "html[data-theme=light]{--admin-kit-accent:#1a56db;--admin-kit-accent-fg:#ffffff;"
    );
    expect(css).toContain(
      "html[data-theme=dark]{--admin-kit-accent:#76a9fa;--admin-kit-accent-fg:#000000;"
    );
    expect(css.match(/--admin-kit-accent-hover:#[0-9a-f]{6};/gu)).toHaveLength(2);
  });
});
