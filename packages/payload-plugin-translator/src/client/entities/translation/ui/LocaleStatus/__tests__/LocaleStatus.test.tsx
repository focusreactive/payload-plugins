// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { LocaleStatus } from "../LocaleStatus";

const STARTED = "2026-11-24T09:00:00.000Z";
const A_MINUTE = 60_000;

const minutesAfterStart = (minutes: number) =>
  new Date(new Date(STARTED).getTime() + minutes * A_MINUTE);

const sentenceAt = (now: Date, kind: "translating" | "queued" = "translating"): string => {
  const { container } = render(
    <LocaleStatus
      row={{ kind, queuedAt: STARTED, locales: ["de"] }}
      labelOf={(locale) => locale}
      now={now}
    />
  );
  return container.textContent ?? "";
};

afterEach(cleanup);

describe("a locale whose run is still open", () => {
  it("reads as translating while the run is young", () => {
    expect(sentenceAt(minutesAfterStart(2))).toContain("Translating");
  });

  it("still reads as translating a minute short of the window", () => {
    expect(sentenceAt(minutesAfterStart(4))).toContain("Translating");
  });

  it("says there has been no news once the run outlives the window", () => {
    const sentence = sentenceAt(minutesAfterStart(6));

    expect(sentence).toMatch(/No news since \d{1,2}:\d{2}/u);
    expect(sentence).not.toContain("Translating");
  });
});

describe("the dot beside a locale's status", () => {
  const dotOf = (kind: "translating" | "queued") => {
    const { container } = render(
      <LocaleStatus
        row={{ kind, queuedAt: STARTED, locales: ["de"] }}
        labelOf={(locale) => locale}
        now={minutesAfterStart(2)}
      />
    );
    const dot = container.querySelector('[class*="indicator"]');
    expect(dot).not.toBeNull();
    return dot?.className ?? "";
  };

  it("is a ring for a queued locale", () => {
    const dot = dotOf("queued");
    expect(dot).toContain("ring-indicator");
    expect(dot).not.toContain("animated");
  });

  it("is a pulsing blue dot for a translating locale", () => {
    const dot = dotOf("translating");
    expect(dot).toContain("blue-indicator");
    expect(dot).toContain("animated");
  });
});

/*
 * A run whose work disappeared before anything picked it up never reaches `translating`, so the
 * window added for a run in flight never covered it. It is also the likelier of the two: the work
 * is unclaimed for longest while it is still waiting.
 */
describe("a locale whose run never started", () => {
  it("reads as queued while the run is young", () => {
    expect(sentenceAt(minutesAfterStart(2), "queued")).toContain("Queued");
  });

  it("says there has been no news once it outlives the window", () => {
    const sentence = sentenceAt(minutesAfterStart(6), "queued");

    expect(sentence).toMatch(/No news since \d{1,2}:\d{2}/u);
    expect(sentence).not.toContain("Queued");
  });
});

describe("a locale behind its source", () => {
  const textOf = (drift: { changed: number; empty: number; added: number }) => {
    const { container } = render(
      <LocaleStatus
        row={{ kind: "behind", drift, translatedAt: STARTED }}
        labelOf={(locale) => locale}
        now={minutesAfterStart(1)}
      />
    );
    return (container.textContent ?? "").replace(/\s+/gu, " ").trim();
  };

  it("summarises its fields by the tags the tree shows", () => {
    expect(textOf({ changed: 2, empty: 1, added: 3 })).toBe("2 Changed ! 1 Empty 3 New");
  });

  it("summarises only the tags some field carries", () => {
    expect(textOf({ changed: 0, empty: 2, added: 0 })).toBe("! 2 Empty");
  });
});

describe("a locale of a failed run that never started", () => {
  it("says it was skipped and where the run stopped", () => {
    const { container } = render(
      <LocaleStatus
        row={{ kind: "not-started", failedLocale: "fr", locales: ["fr", "es"] }}
        labelOf={(locale) => (locale === "fr" ? "Français" : locale)}
        now={new Date(STARTED)}
      />
    );

    expect(container.textContent).toBe("Skipped — the run stopped at Français");
  });
});
