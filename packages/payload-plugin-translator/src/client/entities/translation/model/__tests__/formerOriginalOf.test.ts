import { describe, expect, it } from "vitest";

import type {
  ContentState,
  LeafVerdict,
} from "../../../../../types/wire/DocumentTranslationState.js";
import { formerOriginalOf } from "../formerOriginal.js";

const AT = "2026-11-01T09:00:00.000Z";
const LATER = "2026-11-20T15:30:00.000Z";

const tracked = (
  sourceLocale: string,
  verdicts: Record<string, LeafVerdict> = { title: "current" },
  translatedAt = AT
): ContentState => ({ kind: "tracked", verdicts, translatedAt, sourceLocale });

describe("the former original a locale was translated from", () => {
  it.each<ContentState["kind"]>(["empty", "untracked", "filled"])(
    "names nothing for %s content, which records no source",
    (kind) => {
      expect(formerOriginalOf({ kind } as ContentState, "en")).toBeNull();
      expect(
        formerOriginalOf(tracked("de"), "en"),
        "the same answer from tracked content with a different source is not null"
      ).toBe("de");
    }
  );

  it("names nothing when the translation was made from the current original", () => {
    expect(formerOriginalOf(tracked("en"), "en")).toBeNull();
  });

  it("names the recorded source when it is not the current original", () => {
    expect(formerOriginalOf(tracked("de"), "en")).toBe("de");
  });

  it("returns the recorded source exactly as written", () => {
    expect(formerOriginalOf(tracked("pt-BR"), "en")).toBe("pt-BR");
  });

  it("compares codes as written, so a different case is a different locale", () => {
    expect(formerOriginalOf(tracked("EN"), "en")).toBe("EN");
    expect(formerOriginalOf(tracked("en"), "EN")).toBe("en");
  });

  it("names a recorded source that is not among the project's usual locales", () => {
    expect(formerOriginalOf(tracked("xx-retired"), "en")).toBe("xx-retired");
  });

  it("names a former original even when every leaf reads current", () => {
    expect(formerOriginalOf(tracked("de", { title: "current", body: "current" }), "en")).toBe("de");
  });

  it("names a former original when leaves have drifted", () => {
    expect(formerOriginalOf(tracked("de", { title: "drifted", body: "unanswered" }), "en")).toBe(
      "de"
    );
  });

  it.each<[string, Record<string, LeafVerdict>, string]>([
    ["no leaves", {}, AT],
    ["unrecorded leaves", { title: "unrecorded" }, AT],
    ["a later translation time", { title: "drifted" }, LATER],
  ])("does not let %s change the answer", (_, verdicts, translatedAt) => {
    expect(formerOriginalOf(tracked("de", verdicts, translatedAt), "en")).toBe("de");
    expect(formerOriginalOf(tracked("en", verdicts, translatedAt), "en")).toBeNull();
  });
});
