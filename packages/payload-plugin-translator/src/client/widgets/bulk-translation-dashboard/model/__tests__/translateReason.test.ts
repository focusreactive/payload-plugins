import { describe, expect, it } from "vitest";

import { translateReason } from "../translateReason.js";

const READY = {
  locales: 2,
  documents: 3,
  limit: 500,
  adding: false,
  reading: false,
  unreadable: 0,
};

describe("why Translate cannot be pressed", () => {
  it("has no reason when a locale and documents are chosen and nothing is in flight", () => {
    expect(translateReason(READY)).toBeNull();
  });

  it("asks for a locale when none is ticked", () => {
    expect(translateReason({ ...READY, locales: 0 })).toBe("Tick a locale");
  });

  it("names the limit when more documents are to be queued than one translation takes", () => {
    expect(translateReason({ ...READY, documents: 501 })).toBe(
      "Translate at most 500 documents at a time"
    );
    expect(translateReason({ ...READY, documents: 500 })).toBeNull();
  });

  it("says the translations are being read, and that some could not be read", () => {
    expect(translateReason({ ...READY, reading: true })).toBe("Reading the translations…");
    expect(translateReason({ ...READY, unreadable: 2 })).toBe(
      "The translations of some selected documents could not be read"
    );
  });

  it("says the list's documents are still being added", () => {
    expect(translateReason({ ...READY, adding: true })).toBe(
      "Adding the documents the list shows…"
    );
  });

  it("puts the documents still being added before every other reason", () => {
    expect(
      translateReason({ ...READY, adding: true, reading: true, locales: 0, documents: 900 })
    ).toBe("Adding the documents the list shows…");
  });

  it("asks for a document when nothing is left to queue", () => {
    expect(translateReason({ ...READY, documents: 0 })).toBe(
      "Select a document that is not already being translated"
    );
  });
});
