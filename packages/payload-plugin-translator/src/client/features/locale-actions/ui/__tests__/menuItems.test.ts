import { describe, expect, it } from "vitest";

import type { LocaleRow } from "../../../../entities/translation/index.js";
import type { Abilities } from "../../../../../types/wire/TranslateKitConfig.js";
import { menuItemsOf } from "../menuItems.js";

const AT = "2026-12-01T10:00:00.000Z";
const RUN = { locales: ["de", "fr"] };

const ROWS: Readonly<Record<LocaleRow["kind"], LocaleRow>> = {
  "up-to-date": { kind: "up-to-date", translatedAt: AT },
  behind: { kind: "behind", drift: { changed: 1, empty: 0, added: 0 }, translatedAt: AT },
  "not-translated": { kind: "not-translated" },
  "written-by-hand": { kind: "written-by-hand" },
  translated: { kind: "translated" },
  translating: { kind: "translating", queuedAt: AT, ...RUN },
  queued: { kind: "queued", queuedAt: AT, ...RUN },
  failed: { kind: "failed", message: "The provider did not answer", ...RUN },
  "not-started": { kind: "not-started", failedLocale: "de", ...RUN },
};

const ALL: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
  listState: true,
};

const KEEP = "Keep the current translation";

const noop = (): void => undefined;

function labelsFor(kind: LocaleRow["kind"], abilities: Abilities): string[] {
  return menuItemsOf({ row: ROWS[kind], abilities, keep: noop }).map((item) => item.label);
}

describe("the menu of a locale row", () => {
  it.each([
    ["up-to-date", []],
    ["behind", [KEEP]],
    ["not-translated", []],
    ["written-by-hand", []],
    ["translated", []],
    ["translating", []],
    ["queued", []],
    ["failed", []],
    ["not-started", []],
  ] as const)("offers a %s row %j when every right is granted", (kind, expected) => {
    expect(labelsFor(kind, ALL)).toEqual(expected);
  });

  it("offers no rebuild for any row, with or without the right to translate", () => {
    for (const kind of Object.keys(ROWS) as LocaleRow["kind"][]) {
      for (const abilities of [ALL, { ...ALL, translate: false }]) {
        expect(labelsFor(kind, abilities).some((label) => label.startsWith("Rebuild"))).toBe(false);
      }
    }
  });

  it("offers keeping without the right to translate", () => {
    expect(labelsFor("behind", { ...ALL, translate: false })).toEqual([KEEP]);
  });

  it("offers no keeping when staleness is not tracked", () => {
    expect(labelsFor("behind", { ...ALL, staleness: false })).toEqual([]);
  });

  it.each([
    ["empty", { changed: 0, empty: 2, added: 0 }],
    ["new", { changed: 0, empty: 0, added: 1 }],
  ] as const)("offers no keeping when the locale is behind only for %s fields", (_, drift) => {
    const labels = menuItemsOf({
      row: { kind: "behind", drift, translatedAt: AT },
      abilities: ALL,
      keep: noop,
    }).map((item) => item.label);

    expect(labels).toEqual([]);
  });

  it("gives Keep no reason and calls back its command", () => {
    const chosen: string[] = [];
    const items = menuItemsOf({
      row: ROWS.behind,
      abilities: ALL,
      keep: () => chosen.push("keep"),
    });
    for (const item of items) item.onSelect();

    expect(items.map(({ reason }) => reason)).toEqual([null]);
    expect(chosen).toEqual(["keep"]);
  });
});
