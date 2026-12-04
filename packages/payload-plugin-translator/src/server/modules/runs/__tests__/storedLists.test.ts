import { describe, expect, it } from "vitest";

import { listsFromStore, storedLists } from "../storedLists.js";

const DEFAULT = { rebuild: false, unlinkedLists: "skip", answers: {} } as const;

describe("the list policy a run stores", () => {
  it("stores the default as null, so a run from before the option reads the same", () => {
    expect(storedLists(DEFAULT)).toBeNull();
    expect(listsFromStore(null)).toEqual(DEFAULT);
  });

  it("reads back what it stored", () => {
    const asked = { rebuild: false, unlinkedLists: "append", answers: {} } as const;
    const answered = {
      rebuild: false,
      unlinkedLists: "skip",
      answers: { sections: "replace" },
    } as const;

    expect(listsFromStore(storedLists(asked))).toEqual(asked);
    expect(listsFromStore(storedLists(answered))).toEqual(answered);
    expect(
      listsFromStore(storedLists({ rebuild: true, unlinkedLists: "skip", answers: {} }))
    ).toEqual({ rebuild: true, unlinkedLists: "skip", answers: {} });
  });

  it("reads a value it cannot parse as the default, which never removes a row", () => {
    expect(listsFromStore("}{")).toEqual(DEFAULT);
    expect(listsFromStore(JSON.stringify({ rebuild: "yes", unlinkedLists: "guess" }))).toEqual(
      DEFAULT
    );
  });
});
