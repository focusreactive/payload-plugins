import { describe, expect, it } from "vitest";

import { newestRun } from "../newestRun.js";

import { runRow } from "./fixtures/runRecordStore.js";

const EARLIER = "2026-10-27T10:00:00.000Z";
const LATER = "2026-10-27T11:00:00.000Z";

describe("the run a document's run-now and retry act on", () => {
  it("is none when the document has no rows", () => {
    expect(newestRun([])).toStrictEqual([]);
  });

  it("is the run queued last, whatever order the rows come in", () => {
    const rows = [
      runRow({ handle: "older", targetLng: "de", queuedAt: EARLIER }),
      runRow({ handle: "newer", targetLng: "fr", queuedAt: LATER }),
      runRow({ handle: "older", targetLng: "fr", queuedAt: EARLIER }),
      runRow({ handle: "newer", targetLng: "es", queuedAt: LATER }),
    ];

    expect(newestRun(rows).map((row) => [row.handle, row.targetLng])).toStrictEqual([
      ["newer", "fr"],
      ["newer", "es"],
    ]);
  });

  it("is the first run met when two were queued at the same moment", () => {
    const rows = [
      runRow({ handle: "first", queuedAt: LATER }),
      runRow({ handle: "second", queuedAt: LATER }),
    ];

    expect(newestRun(rows).map((row) => row.handle)).toStrictEqual(["first"]);
  });
});
