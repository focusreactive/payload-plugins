import { describe, expect, it } from "vitest";

import {
  failedLine,
  idleReason,
  liveLine,
  planSummary,
  runControlNames,
  translateText,
} from "../barText.js";

const AT = "2026-12-07T09:00:00.000Z";
const SOON = new Date("2026-12-07T09:01:00.000Z");
const LATE = new Date("2026-12-07T09:30:00.000Z");
const LABELS: Record<string, string> = { es: "Español", fr: "Français" };
const labelOf = (locale: string) => LABELS[locale] ?? locale;
const run = { locales: ["es", "fr"], undelivered: ["es", "fr"], queuedAt: AT };

describe("the run bar's words", () => {
  it("names the queued locales by label", () => {
    expect(liveLine({ kind: "queued", ...run }, labelOf, SOON)).toBe("Queued: Español, Français");
  });

  it("names the locale being translated and how far the run is", () => {
    expect(
      liveLine({ kind: "translating", ...run, current: "es", position: 1 }, labelOf, SOON)
    ).toBe("Translating Español — 1 of 2 locales");
  });

  it("stops claiming work once a live run has gone quiet", () => {
    expect(liveLine({ kind: "queued", ...run }, labelOf, LATE)).toMatch(
      /^No news since \d{2}:\d{2}: Español, Français$/u
    );
  });

  it("says which locale failed and why", () => {
    const failed = {
      kind: "failed",
      failedLocale: "fr",
      retry: ["fr", "es"],
      idle: { kind: "nothing-ticked" },
    } as const;

    expect(failedLine({ ...failed, message: "No answer" }, labelOf)).toBe(
      "Français failed — No answer"
    );
  });

  it("says why Translate cannot act", () => {
    expect(idleReason({ kind: "nothing-ticked" }, labelOf)).toBe("No locale is ticked.");
    expect(idleReason({ kind: "unanswered", locale: "fr" }, labelOf)).toContain("Français");
    expect(idleReason({ kind: "up-to-date" }, labelOf)).toBe("No locale is ticked.");
  });

  it("names one locale on the button, and counts several", () => {
    expect(translateText([])).toBe("Translate");
    expect(translateText(["Español"])).toBe("Translate Español");
    expect(translateText(["Español", "Français"])).toBe("Translate 2 locales");
  });

  it("sums the ticked locales and their fields", () => {
    expect(planSummary(2, 9)).toBe("2 locales · 9 fields");
    expect(planSummary(1, 1)).toBe("1 locale · 1 field");
  });

  it("counts only the locales when every ticked one goes in with no fields to count", () => {
    expect(planSummary(1, 0)).toBe("1 locale");
  });

  it("names every locale a control acts on, by label", () => {
    expect(runControlNames(["Español", "Français"])).toEqual({
      translate: "Translate Español and Français",
      runNow: "Run Español and Français now",
      cancel: "Cancel the translation of Español and Français",
      retry: "Retry the translation of Español and Français",
    });
  });
});
