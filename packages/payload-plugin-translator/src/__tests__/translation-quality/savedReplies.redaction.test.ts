import { describe, expect, it } from "vitest";
import { runMeasurement } from "./runMeasurement.js";
import { readSavedReplies, savedRepliesText } from "./savedReplies.js";
import type { SavedReply } from "./SavedReply.types.js";

const KEY = "sk-test-0123456789";

const ENTRY: SavedReply = {
  model: "gpt-4o-mini",
  language: "fr",
  document: 2,
  verdicts: { p1: ["unknown-segment"], p2: [], text: [] },
  answer: { kind: "reply", text: '{"marked":{},"plain":{"0":"Salut"}}' },
};

describe("the saved-reply file never holds the API key's value", () => {
  it.each<[string, SavedReply, SavedReply]>([
    ["the model", { ...ENTRY, model: `proxy-${KEY}` }, { ...ENTRY, model: "proxy-[redacted]" }],
    ["the language", { ...ENTRY, language: `fr-${KEY}` }, { ...ENTRY, language: "fr-[redacted]" }],
    [
      "a reply's text, at every occurrence",
      { ...ENTRY, answer: { kind: "reply", text: `${KEY} said ${KEY}` } },
      { ...ENTRY, answer: { kind: "reply", text: "[redacted] said [redacted]" } },
    ],
    [
      "an error's message",
      { ...ENTRY, answer: { kind: "error", message: `401: invalid key ${KEY}` } },
      { ...ENTRY, answer: { kind: "error", message: "401: invalid key [redacted]" } },
    ],
  ])("replaces it with [redacted] in %s", (_, written, readBack) => {
    const text = savedRepliesText([written], KEY);

    expect(readSavedReplies(text)).toEqual([readBack]);
    expect(text).not.toContain(KEY);
  });

  it("replaces it in a run's file, where a thrown call's message carried it", async () => {
    const { savedRepliesText: fileText } = await runMeasurement({
      argv: ["--models=leaks", "--languages=fr"],
      env: { OPENAI_API_KEY: KEY },
      connect: async () => {
        return () => Promise.reject(new Error(`401: invalid key ${KEY}`));
      },
    });
    const messages = readSavedReplies(fileText).map((entry) => {
      return entry.answer.kind === "error" ? entry.answer.message : "";
    });

    expect(messages).toHaveLength(9);
    expect(messages.every((message) => message.includes("invalid key [redacted]"))).toBe(true);
    expect(fileText).not.toContain(KEY);
  });
});
