import { describe, expect, it } from "vitest";

import { pairRows } from "../pairRows.js";
import { isUnlinkedList, ROW_LINK_FIELD } from "../rowLink.js";

const hero = (id: string, link?: string | null) => {
  return {
    id,
    blockType: "hero",
    ...(link === undefined ? {} : { [ROW_LINK_FIELD]: link }),
  };
};
const cta = (id: string, link?: string | null) => {
  return {
    id,
    blockType: "cta",
    ...(link === undefined ? {} : { [ROW_LINK_FIELD]: link }),
  };
};

const perLocale = { by: "link", isBlocks: true } as const;

describe("pairRows — per-locale rows pair by link", () => {
  it("pairs a target row with the source row its link names, whatever the order", () => {
    const answer = pairRows(
      [hero("a1"), cta("a2")],
      [cta("x1", "a2"), hero("x2", "a1")],
      perLocale
    );

    expect(answer.targets).toEqual([
      { kind: "paired", source: 1 },
      { kind: "paired", source: 0 },
    ]);
    expect(answer.targetOfSource).toEqual([1, 0]);
  });

  it("leaves alone a row with no link, and a row whose link is empty", () => {
    const answer = pairRows(
      [hero("a1")],
      [hero("x1"), hero("x2", null), hero("x3", "")],
      perLocale
    );

    expect(answer.targets.map((row) => row.kind === "alone" && row.because)).toEqual([
      "no-link",
      "no-link",
      "no-link",
    ]);
    expect(answer.targetOfSource).toEqual([null]);
  });

  it("leaves alone a row whose link names no source row", () => {
    const answer = pairRows([hero("a1")], [hero("x1", "gone")], perLocale);

    expect(answer.targets).toEqual([{ kind: "alone", because: "dangling" }]);
    expect(answer.targetOfSource).toEqual([null]);
  });

  it("gives a claimed link to the first claimant only", () => {
    const answer = pairRows([hero("a1")], [hero("x1", "a1"), hero("x2", "a1")], perLocale);

    expect(answer.targets).toEqual([
      { kind: "paired", source: 0 },
      { kind: "alone", because: "claimed" },
    ]);
    expect(answer.targetOfSource).toEqual([0]);
  });

  it("leaves alone a row of another block type, and lets a later row of the right type claim", () => {
    const answer = pairRows([hero("a1")], [cta("x1", "a1"), hero("x2", "a1")], perLocale);

    expect(answer.targets).toEqual([
      { kind: "alone", because: "type-differs" },
      { kind: "paired", source: 0 },
    ]);
    expect(answer.targetOfSource).toEqual([1]);
  });

  it("never pairs by position or by the row's own id", () => {
    const answer = pairRows([hero("a1"), hero("a2")], [hero("a1"), hero("a2")], perLocale);

    expect(answer.targetOfSource).toEqual([null, null]);
  });

  it("ignores block types in an array", () => {
    const answer = pairRows([{ id: "a1" }], [{ id: "x1", [ROW_LINK_FIELD]: "a1" }], {
      by: "link",
      isBlocks: false,
    });

    expect(answer.targetOfSource).toEqual([0]);
  });

  it("answers for non-object rows without pairing them", () => {
    const answer = pairRows(["text", hero("a1")], [null, hero("x1", "a1")], perLocale);

    expect(answer.targets).toEqual([
      { kind: "alone", because: "no-link" },
      { kind: "paired", source: 1 },
    ]);
    expect(answer.targetOfSource).toEqual([null, 1]);
  });
});

describe("pairRows — shared rows pair by id", () => {
  const shared = { by: "id", isBlocks: true } as const;

  it("pairs the row with the same id, and ignores any link", () => {
    const answer = pairRows([hero("a1"), hero("a2")], [hero("a2", "a1"), hero("a1")], shared);

    expect(answer.targetOfSource).toEqual([1, 0]);
  });

  it("does not pair a row of another type that shares the id", () => {
    const answer = pairRows([hero("a1")], [cta("a1")], shared);

    expect(answer.targetOfSource).toEqual([null]);
    expect(answer.targets).toEqual([{ kind: "alone", because: "type-differs" }]);
  });
});

describe("isUnlinkedList", () => {
  it("is a list with rows of which none carries a link", () => {
    expect(isUnlinkedList([hero("x1"), hero("x2", null)])).toBe(true);
  });

  it("is not an empty list", () => {
    expect(isUnlinkedList([])).toBe(false);
  });

  it("is not a list where one row carries a link, even a dangling one", () => {
    expect(isUnlinkedList([hero("x1"), hero("x2", "gone")])).toBe(false);
  });
});
