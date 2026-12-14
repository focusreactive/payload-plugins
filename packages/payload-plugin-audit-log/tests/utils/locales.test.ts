import { describe, expect, it } from "vitest";
import { configuredLocale, readsWithFallbackLocale } from "../../src/utils/locales";

describe("reads with a fallback locale", () => {
  it("is true only when another locale fills missing values", () => {
    expect(readsWithFallbackLocale({ locale: "de", fallbackLocale: "en" })).toBe(true);
    expect(readsWithFallbackLocale({ locale: "de", fallbackLocale: ["fr", "en"] })).toBe(true);
    expect(readsWithFallbackLocale({ locale: "de", fallbackLocale: false })).toBe(false);
    expect(readsWithFallbackLocale({ locale: "de", fallbackLocale: [] })).toBe(false);
    expect(readsWithFallbackLocale({ locale: "en", fallbackLocale: "en" })).toBe(false);
    expect(readsWithFallbackLocale({ locale: "all", fallbackLocale: "en" })).toBe(false);
  });
});

describe("the locale an event records", () => {
  const configured = ["en", "de"];

  it("is a locale the project configured, or all of them", () => {
    expect(configuredLocale("de", configured)).toBe("de");
    expect(configuredLocale("all", configured)).toBe("all");
  });

  it("is none for text that is not a configured locale", () => {
    expect(configuredLocale("fr", configured)).toBeUndefined();
    expect(configuredLocale("\u0000", configured)).toBeUndefined();
    expect(configuredLocale("", configured)).toBeUndefined();
    expect(configuredLocale(["de"], configured)).toBeUndefined();
    expect(configuredLocale(undefined, configured)).toBeUndefined();
  });

  it("is none when the project has no locales", () => {
    expect(configuredLocale("en", [])).toBeUndefined();
    expect(configuredLocale("all", [])).toBeUndefined();
  });
});
