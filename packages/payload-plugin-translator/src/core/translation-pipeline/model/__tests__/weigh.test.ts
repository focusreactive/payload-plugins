import { describe, expect, it } from "vitest";

import { translatableTextLength } from "../../../../server/features/translate-field/translatableTextLength.js";
import type { IdPath } from "../../../domain/content-projection/idPath.js";
import { weigh } from "../weigh.js";

const address = "posts.title" as IdPath;

describe("weigh", () => {
  it("counts a text value as one entry and its characters", () => {
    expect(weigh({ kind: "text", text: "four" })).toEqual({ characters: 4, entries: 1 });
  });

  it("counts a segments value as one entry per segment", () => {
    const value = {
      kind: "segments",
      segments: [
        { id: 0, text: "one" },
        { id: 1, text: "two" },
        { id: 2, text: "three" },
      ],
    } as const;

    expect(weigh(value)).toEqual({ characters: 11, entries: 3 });
  });

  it("charges nothing for a placeholder segment carrying no text", () => {
    const value = {
      kind: "segments",
      segments: [
        { id: 0, text: "one" },
        { id: 1, text: null },
      ],
    } as const;

    expect(weigh(value)).toEqual({ characters: 3, entries: 2 });
  });

  it("counts the characters the field route already counts", () => {
    const content = [
      { address, ownText: "a title", crossedIn: [{ foundAt: address, text: "crossed in" }] },
    ];
    const values = [
      { kind: "text", text: "a title" },
      { kind: "text", text: "crossed in" },
    ] as const;

    const byWeigh = values.reduce((total, value) => total + weigh(value).characters, 0);

    expect(byWeigh).toBe(translatableTextLength(content));
  });
});
