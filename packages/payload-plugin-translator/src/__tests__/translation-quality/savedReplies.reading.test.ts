import { describe, expect, it } from "vitest";
import type { FieldFailure } from "./Judgement.types.js";
import { readSavedReplies, savedRepliesText } from "./savedReplies.js";
import type { SavedReply } from "./SavedReply.types.js";

const KEY = "sk-test-0123456789";

const REPLY_ENTRY: SavedReply = {
  model: "gpt-4o-mini",
  language: "fr",
  document: 1,
  verdicts: { p1: ["missing-segment"], p2: [], text: [] },
  answer: { kind: "reply", text: '{"marked":{"0":"<1>Bonjour</1>"},"plain":{"1":"Salut"}}' },
};

const ERROR_ENTRY: SavedReply = {
  model: "gpt-5.4-mini",
  language: "de",
  document: 9,
  verdicts: { p1: ["call-failed"], p2: ["call-failed"], text: ["call-failed"] },
  answer: { kind: "error", message: "socket hang up" },
};

const EVERY_FAILURE: Record<FieldFailure, null> = {
  malformed: null,
  refused: null,
  untranslatable: null,
  "missing-segment": null,
  "unknown-segment": null,
  "repeated-segment": null,
  "no-text": null,
  "wrong-kind": null,
  "not-answered": null,
  "too-long": null,
  "call-failed": null,
};

const fileOf = (...entries: unknown[]): string => {
  return JSON.stringify(entries);
};

const byPlace = (a: SavedReply, b: SavedReply): number => {
  return `${a.model}/${a.language}/${a.document}`.localeCompare(
    `${b.model}/${b.language}/${b.document}`
  );
};

const without = (entry: SavedReply, field: string): Record<string, unknown> => {
  return Object.fromEntries(Object.entries(entry).filter(([name]) => name !== field));
};

describe("the saved-reply file reads back the entries it was written from", () => {
  it("gives the same entries, of both answer kinds, when the key occurs in none", () => {
    const entries = [REPLY_ENTRY, ERROR_ENTRY];

    expect(readSavedReplies(savedRepliesText(entries, KEY)).sort(byPlace)).toEqual(
      [...entries].sort(byPlace)
    );
  });

  it("gives back a failure code of every kind", () => {
    const entry: SavedReply = {
      ...REPLY_ENTRY,
      verdicts: Object.fromEntries(
        (Object.keys(EVERY_FAILURE) as FieldFailure[]).map((code, at) => [`p${at + 1}`, [code]])
      ),
    };

    expect(readSavedReplies(savedRepliesText([entry], KEY))).toEqual([entry]);
  });

  it("gives an empty list for a file written from no entries", () => {
    expect(readSavedReplies(savedRepliesText([], KEY))).toEqual([]);
  });
});

describe("reading the saved-reply file throws rather than return a partial or coerced list", () => {
  it("when the text is not JSON", () => {
    const file = fileOf(REPLY_ENTRY);

    expect(readSavedReplies(file)).toEqual([REPLY_ENTRY]);
    expect(() => readSavedReplies(file.slice(0, -1))).toThrow();
  });

  it.each([
    ["a single entry", JSON.stringify(REPLY_ENTRY)],
    ["an object holding the list", JSON.stringify({ replies: [REPLY_ENTRY] })],
    ["a string", JSON.stringify(fileOf(REPLY_ENTRY))],
    ["null", "null"],
  ])("when the text is %s, not a list", (_, text) => {
    expect(readSavedReplies(fileOf(REPLY_ENTRY))).toEqual([REPLY_ENTRY]);
    expect(() => readSavedReplies(text)).toThrow();
  });

  it.each(["model", "language", "document", "verdicts", "answer"])(
    "when an entry lacks its %s",
    (field) => {
      expect(readSavedReplies(fileOf(REPLY_ENTRY))).toEqual([REPLY_ENTRY]);
      expect(() => readSavedReplies(fileOf(REPLY_ENTRY, without(ERROR_ENTRY, field)))).toThrow();
    }
  );

  it.each([
    ["0", 0],
    ["negative", -1],
    ["fractional", 1.5],
    ["a numeric string", "2"],
  ])("when an entry's document number is %s", (_, document) => {
    expect(readSavedReplies(fileOf(REPLY_ENTRY))).toEqual([REPLY_ENTRY]);
    expect(() => readSavedReplies(fileOf(REPLY_ENTRY, { ...ERROR_ENTRY, document }))).toThrow();
  });

  it("when an entry's verdicts hold a failure code that is not a FieldFailure", () => {
    const unknownCode = { ...REPLY_ENTRY, verdicts: { p1: ["exploded"], p2: [], text: [] } };

    expect(readSavedReplies(fileOf(REPLY_ENTRY))).toEqual([REPLY_ENTRY]);
    expect(() => readSavedReplies(fileOf(REPLY_ENTRY, unknownCode))).toThrow();
  });

  it.each([
    ["of an unknown kind", { kind: "timeout", message: "socket hang up" }],
    ["without a kind", { text: "Bonjour" }],
    ["a reply without text", { kind: "reply" }],
    ["an error without a message", { kind: "error" }],
    ["a reply carrying a message instead of text", { kind: "reply", message: "socket hang up" }],
    ["a reply that also carries a message", { kind: "reply", text: "Bonjour", message: "late" }],
    ["an error that also carries text", { kind: "error", message: "socket hang up", text: "Hi" }],
  ])("when an entry's answer is %s", (_, answer) => {
    expect(readSavedReplies(fileOf(ERROR_ENTRY))).toEqual([ERROR_ENTRY]);
    expect(() => readSavedReplies(fileOf(ERROR_ENTRY, { ...REPLY_ENTRY, answer }))).toThrow();
  });
});
