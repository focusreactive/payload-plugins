import { describe, expect, it } from "vitest";

import { documentRows } from "../documentRows";

const ENTRIES = [
  { id: "1", title: "One" },
  { id: "2", title: null },
  { id: "3", title: null },
];

describe("the rows of the selection", () => {
  it("keeps the selection's order, with each document's display name and whether it is on this page", () => {
    const rows = documentRows({
      entries: ENTRIES,
      names: new Map([
        ["1", "One"],
        ["2", "Untitled · 2"],
      ]),
      pageIds: new Set(["1", "3"]),
      live: new Map(),
      failed: new Map(),
      queuedByPanel: new Set(),
      unavailable: new Set(),
    });

    expect(rows.map(({ id, name, onThisPage }) => [id, name, onThisPage])).toEqual([
      ["1", "One", true],
      ["2", "Untitled · 2", false],
      ["3", "Untitled · 3", true],
    ]);
  });

  it("notes what a live document is doing and an unavailable one, the unavailable note first", () => {
    const rows = documentRows({
      entries: ENTRIES,
      names: new Map(),
      pageIds: new Set(),
      live: new Map<string, "translating" | "queued">([
        ["1", "translating"],
        ["2", "queued"],
        ["3", "queued"],
      ]),
      failed: new Map(),
      queuedByPanel: new Set(["3"]),
      unavailable: new Set(["2"]),
    });

    expect(rows.map(({ note }) => note)).toEqual([
      { state: "translating", queuedByPanel: false },
      "unavailable",
      { state: "queued", queuedByPanel: true },
    ]);
  });

  it("notes a failed document with its lines, and none on a document with no run", () => {
    const rows = documentRows({
      entries: ENTRIES,
      names: new Map(),
      pageIds: new Set(),
      live: new Map(),
      failed: new Map([["1", ["de — Provider said no"]]]),
      queuedByPanel: new Set(),
      unavailable: new Set(),
    });

    expect(rows.map(({ note }) => note)).toEqual([
      { state: "failed", lines: ["de — Provider said no"] },
      null,
      null,
    ]);
  });
});
