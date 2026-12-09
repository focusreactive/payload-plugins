import { describe, expect, it } from "vitest";

import { tickChanges } from "../tickChanges.js";
import type { SelectAllMode, TickBaseline, Ticks } from "../tickChanges.types.js";

const Q1 = { page: 1 };
const Q2 = { page: 2 };

const ticks = (query: object, ids: string[], selectAll: SelectAllMode = "some"): Ticks => ({
  query,
  ticked: new Set(ids),
  selectAll: ids.length === 0 && selectAll === "some" ? "none" : selectAll,
});
const baselineOf = (now: Ticks, payloadClearOwed = false): TickBaseline => ({
  ...now,
  payloadClearOwed,
});

describe("telling the editor's ticks from Payload's reset", () => {
  it("adds a row the editor ticked and removes one the editor unticked, on the same view", () => {
    const before = baselineOf(ticks(Q1, ["1", "2"]));

    const ticked = tickChanges(before, ticks(Q1, ["1", "2", "3"]));
    expect(ticked).toMatchObject({ kind: "ticks", added: ["3"], removed: [] });

    const unticked = tickChanges(before, ticks(Q1, ["1"]));
    expect(unticked).toMatchObject({ kind: "ticks", added: [], removed: ["2"] });
  });

  it("changes nothing when a view changes, and still owes the reset when anything was ticked", () => {
    const change = tickChanges(baselineOf(ticks(Q1, ["1", "2"])), ticks(Q2, ["1", "2"]));

    expect(change).toMatchObject({ kind: "list-changed", added: [], removed: [] });
    expect(change.next.payloadClearOwed).toBe(true);
    expect(change.next.query).toBe(Q2);
  });

  it("owes no reset when nothing was ticked as the view changed", () => {
    const change = tickChanges(baselineOf(ticks(Q1, [])), ticks(Q2, []));

    expect(change.kind).toBe("list-changed");
    expect(change.next.payloadClearOwed).toBe(false);
  });

  it("reads the cleared ticks after a view change as Payload's reset, removing nothing", () => {
    const afterChange = tickChanges(baselineOf(ticks(Q1, ["1", "2"])), ticks(Q2, ["1", "2"])).next;

    const reset = tickChanges(afterChange, ticks(Q2, []));

    expect(reset).toMatchObject({ kind: "reset", added: [], removed: [] });
    expect(reset.next.payloadClearOwed).toBe(false);
  });

  it("reads an untick of every row as the editor's once the reset has been seen", () => {
    const afterReset = tickChanges(
      tickChanges(baselineOf(ticks(Q1, ["1"])), ticks(Q2, ["1"])).next,
      ticks(Q2, [])
    ).next;
    const tickedAgain = tickChanges(afterReset, ticks(Q2, ["5"])).next;

    const unticked = tickChanges(tickedAgain, ticks(Q2, []));

    expect(unticked).toMatchObject({ kind: "ticks", removed: ["5"] });
  });

  it("treats a new query object of equal content as a new view", () => {
    const change = tickChanges(baselineOf(ticks(Q1, ["1"])), ticks({ ...Q1 }, ["1"]));

    expect(change.kind).toBe("list-changed");
  });

  it("counts 'select all' as ticks when every row on the page is locked", () => {
    const allAvailableNoRows = ticks(Q1, [], "allAvailable");
    const changed = tickChanges(baselineOf(allAvailableNoRows), {
      ...allAvailableNoRows,
      query: Q2,
    });
    expect(changed.next.payloadClearOwed).toBe(true);

    const reset = tickChanges(changed.next, ticks(Q2, [], "none"));
    expect(reset.kind).toBe("reset");
  });

  it("clears the owed reset when the editor ticks before it lands", () => {
    const owed = tickChanges(baselineOf(ticks(Q1, ["1"])), ticks(Q2, ["1"])).next;

    const ticked = tickChanges(owed, ticks(Q2, ["1", "9"]));

    expect(ticked.next.payloadClearOwed).toBe(false);
  });

  it("keeps the owed reset across a commit that changes no tick", () => {
    const owed = tickChanges(baselineOf(ticks(Q1, ["1"])), ticks(Q2, ["1"])).next;

    const idle = tickChanges(owed, ticks(Q2, ["1"]));

    expect(idle).toMatchObject({ kind: "ticks", added: [], removed: [] });
    expect(idle.next.payloadClearOwed).toBe(true);
  });
});
