import { describe, expect, it } from "vitest";

import { idleWords, liveLine, planSummary, runControlNames, translateText } from "../barText.js";
import { failedLine, replacesFailedRun, retryNote, retryText } from "../failedRunText.js";

const AT = "2026-12-07T09:00:00.000Z";
const SOON = new Date("2026-12-07T09:01:00.000Z");
const LATE = new Date("2026-12-07T09:30:00.000Z");
const LABELS: Record<string, string> = { es: "Español", fr: "Français" };
const labelOf = (locale: string) => LABELS[locale] ?? locale;
const run = {
  locales: ["es", "fr"],
  undelivered: ["es", "fr"],
  queuedAt: AT,
  may: { run: true, cancel: true },
};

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

  it("says which locale failed", () => {
    const failed = {
      kind: "failed",
      failedLocale: "fr",
      retry: ["fr", "es"],
      queuedAt: AT,
      may: { run: true, cancel: true },
      idle: { kind: "nothing-ticked" },
    } as const;

    expect(failedLine({ ...failed, message: "No answer" }, labelOf)).toBe("Français failed");
  });

  it("gives the line and the button's own label for each state where Translate cannot act", () => {
    expect(idleWords({ kind: "up-to-date" }, labelOf)).toEqual({
      line: "Every locale is up to date",
      button: "Up to date",
    });
    expect(idleWords({ kind: "nothing-ticked" }, labelOf)).toEqual({
      line: "Tick a locale to translate",
      button: "Tick a locale",
    });
    expect(idleWords({ kind: "unanswered", locale: "fr" }, labelOf)).toEqual({
      line: "Choose what to do with the blocks that don't match in Français.",
      button: "Answer for Français",
    });
  });

  it("has no words of this kind for a bar that is ready to run", () => {
    // @ts-expect-error a ready bar's Translate can act
    expect(() => idleWords({ kind: "ready", locales: ["fr"], fields: 1 }, labelOf)).not.toThrow();
  });

  it("says a new run beside a failed one leaves the failed locales untranslated", () => {
    expect(replacesFailedRun(["Français", "Español"])).toBe(
      "Starting a new run replaces the failed one — Français and Español stay untranslated."
    );
    expect(replacesFailedRun(["Deutsch"])).toBe(
      "Starting a new run replaces the failed one — Deutsch stays untranslated."
    );
  });

  it("says Retry repeats one locale plainly, and counts several", () => {
    expect(retryText(1)).toBe("Retry");
    expect(retryText(3)).toBe("Retry all 3");
  });

  it("says Retry repeats the translation of the run's locales", () => {
    expect(retryNote(["Français", "Español"])).toBe(
      "Repeats the translation of Français and Español."
    );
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
