import { describe, expect, it } from "vitest";
import type { Field } from "payload";

import { makeIdPath } from "../../../../domain/content-projection/idPath.js";
import type { ListPolicy } from "../../../../domain/row-pairing/index.js";
import type { PipelineContext } from "../../../types/index.js";
import { DataReconcilerStage } from "../DataReconciler.stage.js";

const LINK = "translatorKitSource";

const schema: Field[] = [
  {
    name: "sections",
    type: "array",
    localized: true,
    fields: [{ name: "text", type: "text", localized: true }],
  },
  {
    name: "extras",
    type: "array",
    localized: true,
    fields: [{ name: "text", type: "text", localized: true }],
  },
];

const contextOf = (lists: ListPolicy): PipelineContext => ({
  schema,
  sourceData: {
    sections: [{ id: "a1", text: "Alpha" }],
    extras: [{ id: "b1", text: "Bravo" }],
  },
  targetData: {
    sections: [{ id: "x1", text: "Eigener" }],
    extras: [{ id: "y1", text: "de:Bravo", [LINK]: "b1" }],
  },
  sourceLng: "en",
  targetLng: "de",
  document: { kind: "collection", collection: "pages", id: "1" },
  selection: ["sections.a1.text", "extras.b1.text"],
  languages: [],
  hostLanguageId: "en",
  lists,
});

describe("DataReconcilerStage — a run that replaces the lists with no links", () => {
  it("widens only the replaced list, not the whole document", () => {
    const result = new DataReconcilerStage().execute(
      contextOf({ rebuild: false, unlinkedLists: "replace", answers: {} })
    );

    expect(result.widened?.everything).toBe(false);
    expect(result.widened?.subtrees).toEqual([makeIdPath([{ kind: "key", name: "sections" }])]);
  });
});
