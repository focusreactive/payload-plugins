import { describe, expect, it } from "vitest";

import { freezeEdge } from "../freezeEdge.js";
import type { ChangeKind, SelectAllMode } from "../tickChanges.types.js";

const edge = (before: SelectAllMode, after: SelectAllMode, change: ChangeKind, totalDocs = 40) =>
  freezeEdge({ before, after, change, totalDocs, limit: 500 });

describe("when 'select all' starts, refuses or withdraws a freeze", () => {
  it("starts on the editor's rising edge into allAvailable, from a page or from some rows", () => {
    expect(edge("allInPage", "allAvailable", "ticks")).toBe("start");
    expect(edge("none", "allAvailable", "ticks")).toBe("start");
  });

  it("refuses the same edge when more documents match than one request may name", () => {
    expect(edge("allInPage", "allAvailable", "ticks", 2000)).toBe("refuse");
    expect(edge("allInPage", "allAvailable", "ticks", 500)).toBe("start");
  });

  it("does nothing when the number of matching documents is not known", () => {
    const unknown = freezeEdge({
      before: "allInPage",
      after: "allAvailable",
      change: "ticks",
      totalDocs: undefined,
      limit: 500,
    });
    expect(unknown).toBe("none");
  });

  it("withdraws on the editor's falling edge, by header or by one row", () => {
    expect(edge("allAvailable", "none", "ticks")).toBe("withdraw");
    expect(edge("allAvailable", "some", "ticks")).toBe("withdraw");
  });

  it("keeps the freeze when the fall is Payload's reset", () => {
    expect(edge("allAvailable", "none", "reset")).toBe("none");
    expect(edge("allAvailable", "none", "list-changed")).toBe("none");
  });

  it("does nothing while allAvailable stays, or while it stays off", () => {
    expect(edge("allAvailable", "allAvailable", "ticks")).toBe("none");
    expect(edge("some", "allInPage", "ticks")).toBe("none");
  });
});
