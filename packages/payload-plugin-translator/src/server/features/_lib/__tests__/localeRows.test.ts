import { describe, expect, it } from "vitest";

import type { FieldLike } from "../../../../core/kernel/field-traversal/index.js";
import { localeRowsOf } from "../localeRows.js";

const LINK = "translatorKitSource";

const NOTHING_ASKED = { unlinkedLists: [], missingRows: [] };

const schema: FieldLike[] = [
  { type: "text", name: "title", localized: true },
  {
    type: "blocks",
    name: "sections",
    localized: true,
    blocks: [{ slug: "hero", fields: [{ type: "text", name: "heading", localized: true }] }],
  },
  {
    type: "array",
    name: "shared",
    fields: [{ type: "text", name: "label", localized: true }],
  },
];

const source = {
  title: "Doc",
  sections: [
    { id: "a1", blockType: "hero", heading: "Alpha" },
    { id: "a2", blockType: "hero", heading: "Bravo" },
  ],
  shared: [{ id: "s1", label: "One" }],
};

describe("what a locale's own lists need decided, from the source and target as stored", () => {
  it("names nothing when every source row has its pair", () => {
    const target = {
      sections: [
        { id: "x1", blockType: "hero", heading: "de", [LINK]: "a1" },
        { id: "x2", blockType: "hero", heading: "de", [LINK]: "a2" },
      ],
    };

    expect(localeRowsOf({ schema, source, target })).toEqual(NOTHING_ASKED);
  });

  it("names a source row with no pair, by its address", () => {
    const target = { sections: [{ id: "x1", blockType: "hero", heading: "de", [LINK]: "a1" }] };

    expect(localeRowsOf({ schema, source, target })).toEqual({
      unlinkedLists: [],
      missingRows: ["sections.a2:hero"],
    });
  });

  it("names a list with rows and no links as needing a decision, not its rows as missing", () => {
    const target = { sections: [{ id: "x9", blockType: "hero", heading: "Eigener Held" }] };

    expect(localeRowsOf({ schema, source, target })).toEqual({
      unlinkedLists: [{ address: "sections", sourceRows: 2, targetRows: 1 }],
      missingRows: [],
    });
  });

  it("names every row of an empty target as missing", () => {
    expect(localeRowsOf({ schema, source, target: {} })?.missingRows).toEqual([
      "sections.a1:hero",
      "sections.a2:hero",
    ]);
  });

  it("never names a shared row: it is one row in every locale", () => {
    const target = {
      sections: [
        { id: "x1", blockType: "hero", heading: "de", [LINK]: "a1" },
        { id: "x2", blockType: "hero", heading: "de", [LINK]: "a2" },
      ],
      shared: [],
    };

    expect(localeRowsOf({ schema, source, target })).toEqual(NOTHING_ASKED);
  });
});
