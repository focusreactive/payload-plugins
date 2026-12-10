import { describe, expect, it } from "vitest";
import type { Field } from "payload";

import type {
  TranslationOutput,
  TranslationProvider,
} from "../../core/domain/translation-providers/index.js";
import type { TranslateContentArgs } from "../../core/translation-pipeline/TranslateContent.types.js";
import { translateContent } from "../../core/translation-pipeline/translateContent.js";
import { translationLanguages } from "../../server/features/_lib/translationLanguages.js";
import { DEFAULT_LIST_POLICY } from "../../core/domain/row-pairing/index.js";

const LINK = "translatorKitSource";

const schema = [
  {
    name: "sections",
    type: "blocks",
    localized: true,
    blocks: [{ slug: "hero", fields: [{ name: "heading", type: "text", localized: true }] }],
  },
] as Field[];

const seen: string[] = [];
const provider: TranslationProvider = {
  translate: async (input) => {
    const out: TranslationOutput = {};
    for (const [key, value] of Object.entries(input)) {
      if (value.kind === "text") seen.push(value.text);
      out[Number(key)] = { kind: "text", text: value.kind === "text" ? `de:${value.text}` : "" };
    }
    return out;
  },
};

const run = async (
  args: Pick<TranslateContentArgs, "sourceData" | "targetData" | "selection" | "lists">
) => {
  seen.length = 0;
  const result = await translateContent({
    ...args,
    schema,
    sourceLng: "en",
    targetLng: "de",
    document: { kind: "collection", collection: "pages", id: "1" },
    translationProvider: provider,
    ...translationLanguages(),
    callPolicy: { mode: "single" },
  });
  return { result, sent: [...seen] };
};

describe("the collector reads each written row's source from the reconciler's answer", () => {
  it("sends the paired row's source text, and nothing for a copy carrying the same link", async () => {
    const { result, sent } = await run({
      lists: DEFAULT_LIST_POLICY,
      sourceData: { sections: [{ id: "a1", blockType: "hero", heading: "Alpha-2" }] },
      targetData: {
        sections: [
          { id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" },
          { id: "x2", blockType: "hero", heading: "COPY", [LINK]: "a1" },
        ],
      },
      selection: ["sections.a1:hero.heading"],
    });

    expect(sent).toEqual(["Alpha-2"]);
    expect(result.sent && result.translatedData.sections).toEqual([
      { id: "x1", blockType: "hero", heading: "de:Alpha-2", [LINK]: "a1" },
      { id: "x2", blockType: "hero", heading: "COPY", [LINK]: "a1" },
    ]);
    expect(result.sent && result.leaves.map((leaf) => leaf.idPath)).toEqual([
      "sections.a1:hero.heading",
    ]);
  });

  it("finds the source of a reordered target row through its link, never by position", async () => {
    const { result } = await run({
      lists: DEFAULT_LIST_POLICY,
      sourceData: {
        sections: [
          { id: "a1", blockType: "hero", heading: "Alpha" },
          { id: "a2", blockType: "hero", heading: "Bravo" },
        ],
      },
      targetData: {
        sections: [
          { id: "x2", blockType: "hero", heading: "old", [LINK]: "a2" },
          { id: "x1", blockType: "hero", heading: "old", [LINK]: "a1" },
        ],
      },
      selection: ["sections.a1:hero.heading", "sections.a2:hero.heading"],
    });

    expect(result.sent && result.translatedData.sections).toEqual([
      { id: "x2", blockType: "hero", heading: "de:Bravo", [LINK]: "a2" },
      { id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" },
    ]);
  });

  it("translates an inserted row in full, though the run selected none of its leaves", async () => {
    const twoLeaves = [
      {
        name: "sections",
        type: "blocks",
        localized: true,
        blocks: [
          {
            slug: "hero",
            fields: [
              { name: "heading", type: "text", localized: true },
              { name: "subheading", type: "text", localized: true },
            ],
          },
        ],
      },
    ] as Field[];
    seen.length = 0;

    const result = await translateContent({
      lists: DEFAULT_LIST_POLICY,
      schema: twoLeaves,
      sourceData: { sections: [{ id: "a1", blockType: "hero", heading: "H", subheading: "S" }] },
      targetData: {},
      selection: ["sections.a1:hero.heading"],
      sourceLng: "en",
      targetLng: "de",
      document: { kind: "collection", collection: "pages", id: "1" },
      translationProvider: provider,
      ...translationLanguages(),
      callPolicy: { mode: "single" },
    });

    expect(result.sent && result.translatedData.sections).toEqual([
      { blockType: "hero", heading: "de:H", subheading: "de:S", [LINK]: "a1" },
    ]);
  });

  it("translates every leaf under a rebuild, whatever the selection", async () => {
    const { result } = await run({
      sourceData: { sections: [{ id: "a1", blockType: "hero", heading: "Alpha" }] },
      targetData: { sections: [{ id: "x1", blockType: "hero", heading: "MANUAL", [LINK]: "a1" }] },
      selection: [],
      lists: { rebuild: true, unlinkedLists: "skip", answers: {} },
    });

    expect(result.sent && result.translatedData.sections).toEqual([
      { id: "x1", blockType: "hero", heading: "de:Alpha", [LINK]: "a1" },
    ]);
  });

  it("rebuilds the whole document when a touched list has no links and the answer is rebuild", async () => {
    const { result } = await run({
      sourceData: { sections: [{ id: "a1", blockType: "hero", heading: "Alpha" }] },
      targetData: { sections: [{ id: "x9", blockType: "hero", heading: "Eigener" }] },
      selection: ["sections.a1:hero.heading"],
      lists: { rebuild: false, unlinkedLists: "rebuild", answers: {} },
    });

    expect(result.sent && result.translatedData.sections).toEqual([
      { blockType: "hero", heading: "de:Alpha", [LINK]: "a1" },
    ]);
  });

  it("replaces only the list its own answer names, translating every leaf of it and nothing else", async () => {
    const withTitle = [{ name: "title", type: "text", localized: true }, ...schema] as Field[];
    seen.length = 0;

    const result = await translateContent({
      schema: withTitle,
      sourceData: { title: "Home", sections: [{ id: "a1", blockType: "hero", heading: "Alpha" }] },
      targetData: {
        title: "Startseite",
        sections: [{ id: "x9", blockType: "hero", heading: "Eigener" }],
      },
      selection: [],
      lists: { rebuild: false, unlinkedLists: "skip", answers: { sections: "replace" } },
      sourceLng: "en",
      targetLng: "de",
      document: { kind: "collection", collection: "pages", id: "1" },
      translationProvider: provider,
      ...translationLanguages(),
      callPolicy: { mode: "single" },
    });

    expect(seen).toEqual(["Alpha"]);
    expect(result.sent && result.translatedData).toEqual({
      title: "Startseite",
      sections: [{ blockType: "hero", heading: "de:Alpha", [LINK]: "a1" }],
    });
  });

  it("sends nothing and writes nothing for a touched list with no links under the default answer", async () => {
    const { result, sent } = await run({
      lists: DEFAULT_LIST_POLICY,
      sourceData: { sections: [{ id: "a1", blockType: "hero", heading: "Alpha" }] },
      targetData: { sections: [{ id: "x9", blockType: "hero", heading: "Eigener" }] },
      selection: ["sections.a1:hero.heading"],
    });

    expect(sent).toEqual([]);
    expect(result.sent).toBe(false);
  });
});
