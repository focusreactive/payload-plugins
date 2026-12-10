import { describe, expect, it } from "vitest";

import type { ListTranslationState } from "../../../../../types/wire/ListTranslationState.js";
import { translateGate } from "../translateGate.js";

const LIST: ListTranslationState = { collection: "pages", docs: [] };

const READY = {
  targets: ["de", "fr"],
  documents: ["1", "2", "3"],
  list: LIST,
  limit: 500,
  adding: false,
  reading: false,
  unreadable: 0,
};

const blocked = (reason: string) => {
  return { state: "blocked", reason };
};

describe("whether Translate can be pressed", () => {
  it("is open with the documents, the locales and the read list once all of them are there", () => {
    expect(translateGate(READY)).toEqual({
      state: "open",
      documents: ["1", "2", "3"],
      targets: ["de", "fr"],
      list: LIST,
    });
  });

  it("asks for a locale when none is ticked", () => {
    expect(translateGate({ ...READY, targets: [] })).toEqual(blocked("Tick a locale"));
  });

  it("names the limit when more documents are to be queued than one translation takes", () => {
    const many = Array.from({ length: 501 }, (_, index) => String(index));
    expect(translateGate({ ...READY, documents: many })).toEqual(
      blocked("Translate at most 500 documents at a time")
    );
    expect(translateGate({ ...READY, documents: many.slice(1) }).state).toBe("open");
  });

  it("says the translations are being read, and that some could not be read", () => {
    expect(translateGate({ ...READY, reading: true })).toEqual(
      blocked("Reading the translations…")
    );
    expect(translateGate({ ...READY, unreadable: 2 })).toEqual(
      blocked("The translations of some selected documents could not be read")
    );
  });

  it("says the list's documents are still being added", () => {
    expect(translateGate({ ...READY, adding: true })).toEqual(
      blocked("Adding the documents the list shows…")
    );
  });

  it("puts the documents still being added before every other reason", () => {
    expect(
      translateGate({ ...READY, adding: true, reading: true, targets: [], list: undefined })
    ).toEqual(blocked("Adding the documents the list shows…"));
  });

  it("asks for a document when nothing is left to queue", () => {
    expect(translateGate({ ...READY, documents: [] })).toEqual(
      blocked("Select a document that is not already being translated")
    );
  });

  it("stays shut, as still reading, while no list has been read for the chosen documents", () => {
    expect(translateGate({ ...READY, list: undefined })).toEqual(
      blocked("Reading the translations…")
    );
  });

  it("asks for a document, not for the read, when nothing is chosen", () => {
    expect(translateGate({ ...READY, documents: [], list: undefined })).toEqual(
      blocked("Select a document that is not already being translated")
    );
  });
});
