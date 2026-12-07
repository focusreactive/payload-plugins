import { describe, expect, it } from "vitest";

import type { LocaleRow } from "../localeRow.js";
import { runOfferOf } from "../runOffer.js";
import type { RunOffer } from "../RunOffer.types.js";

const AT = "2026-11-01T09:00:00.000Z";
const locales = ["de", "fr"];

const upToDate: LocaleRow = { kind: "up-to-date", translatedAt: AT };
const behind: LocaleRow = {
  kind: "behind",
  drift: { changed: 1, empty: 0, added: 0 },
  translatedAt: AT,
};
const notTranslated: LocaleRow = { kind: "not-translated" };
const writtenByHand: LocaleRow = { kind: "written-by-hand" };
const translated: LocaleRow = { kind: "translated" };
const queued: LocaleRow = { kind: "queued", queuedAt: AT, locales };
const translating: LocaleRow = { kind: "translating", queuedAt: AT, locales };
const failed: LocaleRow = { kind: "failed", message: "no answer", locales };
const notStarted: LocaleRow = { kind: "not-started", failedLocale: "fr", locales };

const everyRow: readonly LocaleRow[] = [
  upToDate,
  behind,
  notTranslated,
  writtenByHand,
  translated,
  queued,
  translating,
  failed,
  notStarted,
];
const runRows: readonly LocaleRow[] = [queued, translating, failed, notStarted];
const stalenessEither: readonly boolean[] = [true, false];

const nothing: RunOffer = { kind: "none" };

const underEitherStaleness = (rows: readonly LocaleRow[]): [string, LocaleRow, boolean][] => {
  return rows.flatMap((row) => {
    return stalenessEither.map((staleness): [string, LocaleRow, boolean] => [
      row.kind,
      row,
      staleness,
    ]);
  });
};

describe("what a locale row offers the document's run", () => {
  it.each(underEitherStaleness(everyRow))(
    "offers nothing without the translate right (%s, staleness %s)",
    (_, row, staleness) => {
      expect(runOfferOf(row, { translate: false, staleness })).toEqual(nothing);
    }
  );

  it("offers a behind locale ticked and sent the stale rule", () => {
    expect(runOfferOf(behind, { translate: true, staleness: true })).toEqual({
      kind: "offered",
      defaultTicked: true,
      defaultScope: "behind",
    });
  });

  it("offers a behind locale nothing without the staleness ability", () => {
    expect(runOfferOf(behind, { translate: true, staleness: false })).toEqual(nothing);
  });

  it.each(stalenessEither)(
    "offers a locale with nothing in it ticked and whole (staleness %s)",
    (staleness) => {
      expect(runOfferOf(notTranslated, { translate: true, staleness })).toEqual({
        kind: "offered",
        defaultTicked: true,
        defaultScope: "whole",
      });
    }
  );

  it.each(stalenessEither)(
    "offers a locale written by hand unticked and whole (staleness %s)",
    (staleness) => {
      expect(runOfferOf(writtenByHand, { translate: true, staleness })).toEqual({
        kind: "offered",
        defaultTicked: false,
        defaultScope: "whole",
      });
    }
  );

  it.each(stalenessEither)(
    "offers a locale translated where no records are kept unticked and whole (staleness %s)",
    (staleness) => {
      expect(runOfferOf(translated, { translate: true, staleness })).toEqual({
        kind: "offered",
        defaultTicked: false,
        defaultScope: "whole",
      });
    }
  );

  it.each(stalenessEither)(
    "offers an up-to-date locale unticked, whole (staleness %s)",
    (staleness) => {
      expect(runOfferOf(upToDate, { translate: true, staleness })).toEqual({
        kind: "offered",
        defaultTicked: false,
        defaultScope: "whole",
      });
    }
  );

  it.each(underEitherStaleness(runRows))(
    "offers a locale of a run nothing, whatever stage the run is at (%s, staleness %s)",
    (_, row, staleness) => {
      expect(runOfferOf(row, { translate: true, staleness })).toEqual(nothing);
    }
  );
});
