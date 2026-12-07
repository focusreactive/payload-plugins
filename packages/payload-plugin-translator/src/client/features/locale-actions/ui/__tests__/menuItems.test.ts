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
};

const REBUILD = "Rebuild from English…";
const KEEP = "Keep the current translation";

const noop = (): void => undefined;

function labelsFor(kind: LocaleRow["kind"], abilities: Abilities): string[] {
  return menuItemsOf({
    row: ROWS[kind],
    abilities,
    sourceLabel: "English",
    askRebuild: noop,
    keep: noop,
  }).map((item) => item.label);
}

describe("the arrow menu of a locale row", () => {
  it.each([
    ["up-to-date", [REBUILD]],
    ["behind", [REBUILD, KEEP]],
    ["not-translated", []],
    ["written-by-hand", [REBUILD]],
    ["translated", [REBUILD]],
    ["translating", []],
    ["queued", []],
    ["failed", []],
    ["not-started", []],
  ] as const)("offers a %s row %j when every right is granted", (kind, expected) => {
    expect(labelsFor(kind, ALL)).toEqual(expected);
  });

  it("offers no rebuild to someone who may not translate", () => {
    expect(labelsFor("translated", { ...ALL, translate: false })).toEqual([]);
    expect(labelsFor("behind", { ...ALL, translate: false })).toEqual([KEEP]);
  });

  it("offers no keeping when staleness is not tracked", () => {
    expect(labelsFor("behind", { ...ALL, staleness: false })).toEqual([REBUILD]);
  });

  it.each([
    ["empty", { changed: 0, empty: 2, added: 0 }],
    ["new", { changed: 0, empty: 0, added: 1 }],
  ] as const)("offers no keeping when the locale is behind only for %s fields", (_, drift) => {
    const labels = menuItemsOf({
      row: { kind: "behind", drift, translatedAt: AT },
      abilities: ALL,
      sourceLabel: "English",
      askRebuild: noop,
      keep: noop,
    }).map((item) => item.label);

    expect(labels).toEqual([REBUILD]);
  });

  it("calls back the command of the item chosen", () => {
    const chosen: string[] = [];
    const items = menuItemsOf({
      row: ROWS.behind,
      abilities: ALL,
      sourceLabel: "English",
      askRebuild: () => chosen.push("rebuild"),
      keep: () => chosen.push("keep"),
    });
    for (const item of items) item.onSelect();
    expect(chosen).toEqual(["rebuild", "keep"]);
  });
});
