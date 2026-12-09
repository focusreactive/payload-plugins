import { describe, expect, it } from "vitest";

import type { LocaleRow } from "../localeRow.js";
import { runOfferOf } from "../runOffer.js";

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

const underEitherStaleness = (rows: readonly LocaleRow[]): [string, LocaleRow, boolean][] => {
  return rows.flatMap((row) => {
    return stalenessEither.map((staleness): [string, LocaleRow, boolean] => [
      row.kind,
      row,
      staleness,
    ]);
  });
};

describe("whether a locale row may join the document's run", () => {
  it.each(underEitherStaleness(everyRow))(
    "lets no locale join without the translate right (%s, staleness %s)",
    (_, row, staleness) => {
      expect(runOfferOf(row, { translate: false, staleness })).toBe(false);
    }
  );

  it("lets a behind locale join with the staleness ability", () => {
    expect(runOfferOf(behind, { translate: true, staleness: true })).toBe(true);
  });

  it("keeps a behind locale out without the staleness ability", () => {
    expect(runOfferOf(behind, { translate: true, staleness: false })).toBe(false);
  });

  it.each(stalenessEither)("lets a locale with nothing in it join (staleness %s)", (staleness) => {
    expect(runOfferOf(notTranslated, { translate: true, staleness })).toBe(true);
  });

  it.each(stalenessEither)("lets a locale written by hand join (staleness %s)", (staleness) => {
    expect(runOfferOf(writtenByHand, { translate: true, staleness })).toBe(true);
  });

  it.each(stalenessEither)(
    "lets a locale translated where no records are kept join (staleness %s)",
    (staleness) => {
      expect(runOfferOf(translated, { translate: true, staleness })).toBe(true);
    }
  );

  it.each(stalenessEither)("lets an up-to-date locale join (staleness %s)", (staleness) => {
    expect(runOfferOf(upToDate, { translate: true, staleness })).toBe(true);
  });

  it.each(underEitherStaleness(runRows))(
    "keeps a locale of a run out, whatever stage the run is at (%s, staleness %s)",
    (_, row, staleness) => {
      expect(runOfferOf(row, { translate: true, staleness })).toBe(false);
    }
  );
});
