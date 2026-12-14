import { describe, expect, it } from "vitest";

import { notQueuedLine, queuedDocuments, upToDateLine } from "../queuedDocuments.js";

describe("which of the sent documents the server queued", () => {
  it("is every sent document when the server left none out", () => {
    expect(queuedDocuments(["1", "2", "3"], {})).toEqual({ queued: ["1", "2", "3"], notQueued: 0 });
  });

  it("leaves out the refused and the busy ones, in the sent order", () => {
    expect(queuedDocuments(["1", "2", "3", "4"], { refused: ["3"], busy: ["2"] })).toEqual({
      queued: ["1", "4"],
      notQueued: 2,
    });
  });

  it("counts a document once even when it is both refused and busy", () => {
    expect(queuedDocuments(["1", "2"], { refused: ["2"], busy: ["2"] })).toEqual({
      queued: ["1"],
      notQueued: 1,
    });
  });

  it("ignores ids the request did not carry", () => {
    expect(queuedDocuments(["1"], { refused: ["9"] })).toEqual({ queued: ["1"], notQueued: 0 });
  });
});

const counted = (count: number) => (count === 1 ? "1 page" : `${count} pages`);

describe("the line that names the documents left selected", () => {
  it("says nothing when every document was queued", () => {
    expect(notQueuedLine(0, counted)).toBeNull();
  });

  it("names how many were left out and that they stay selected", () => {
    expect(notQueuedLine(2, counted)).toBe(
      "2 pages not queued — already translating, or refused. They stay selected."
    );
    expect(notQueuedLine(1, counted)).toBe(
      "1 page not queued — already translating, or refused. It stays selected."
    );
  });
});

describe("the line that says what a run left alone because nothing was behind", () => {
  it("says nothing when no pair was left alone", () => {
    expect(upToDateLine(0, 6, 0)).toBeNull();
  });

  it("says nothing was queued when every pair was left alone", () => {
    expect(upToDateLine(6, 0, 0)).toBe("Nothing is behind the original, so nothing was queued.");
  });

  it("counts the pairs left alone when some were queued", () => {
    expect(upToDateLine(2, 4, 0)).toBe("2 up to date — not queued.");
  });

  it("does not claim nothing is behind when other documents were not queued", () => {
    expect(upToDateLine(2, 0, 1)).toBe("2 up to date — not queued.");
  });
});
