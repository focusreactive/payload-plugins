import { describe, expect, it } from "vitest";

import type { TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import { type ConfiguredField, collectionPresentation } from "../collectionPresentation.js";
import { documentTree } from "../documentTree.js";
import { localeRowsOf } from "../../_lib/localeRows.js";

const LINK = "translatorKitSource";
const text = (name: string): ConfiguredField => {
  return { name, type: "text", localized: true };
};

const fields: ConfiguredField[] = [
  {
    name: "sections",
    type: "blocks",
    localized: true,
    blocks: [{ slug: "hero", fields: [text("heading")] }],
  },
  {
    name: "page",
    type: "group",
    localized: true,
    fields: [
      {
        name: "cards",
        type: "array",
        fields: [text("title"), { name: "points", type: "array", fields: [text("text")] }],
      },
    ],
  },
];

const source = {
  sections: [{ id: "a1", blockType: "hero", heading: "Alpha" }],
  page: {
    cards: [
      { id: "c1", title: "One", points: [{ id: "p1", text: "First" }] },
      { id: "c2", title: "Two", points: [{ id: "p2", text: "Second" }] },
    ],
  },
};

const target = {
  sections: [{ id: "x9", blockType: "hero", heading: "Eigener" }],
  page: {
    cards: [{ id: "y1", title: "de:One", points: [], [LINK]: "c1" }],
  },
};

const nodeAddresses = (nodes: readonly TreeNode[]): string[] => {
  return nodes.flatMap((node) =>
    node.kind !== "leaf" ? [node.address, ...nodeAddresses(node.children)] : [node.address]
  );
};

describe("the rows the state names are nodes of the tree", () => {
  const tree = documentTree({
    document: source,
    schema: fields,
    presentation: collectionPresentation({ fields }),
  });
  const rows = localeRowsOf({ schema: fields, source, target });

  it("names a list with no links by its node's address", () => {
    expect(rows?.unlinkedLists.map(({ address }) => address)).toEqual(["sections"]);
    expect(nodeAddresses(tree)).toContain("sections");
  });

  it("names every missing row, nested ones included, by its node's address", () => {
    expect(rows?.missingRows.length).toBeGreaterThan(1);
    for (const row of rows?.missingRows ?? []) expect(nodeAddresses(tree)).toContain(row);
  });
});
