import { describe, expect, it } from "vitest";

import type { FieldTranslationNotice } from "../../../../../types/wire/field-translation.js";
import { fieldControlView, originalFor, outcomeOf } from "../fieldControl.js";
import type { ControlOutcome } from "../FieldControl.types.js";

const LOCALES = [
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
];

const ENGLISH = { code: "en", label: "English" };

const notice = (reason: FieldTranslationNotice["reason"]): FieldTranslationNotice => {
  return {
    level: "info",
    reason,
    message: `because ${reason}`,
  };
};

const view = (outcome: ControlOutcome, overrides: { allowed?: boolean; saved?: boolean } = {}) => {
  return fieldControlView({
    allowed: overrides.allowed ?? true,
    saved: overrides.saved ?? true,
    original: ENGLISH,
    outcome,
  });
};

const failure = new Error("provider down");

describe("the original a field is pulled from", () => {
  it("is the project's default locale", () => {
    expect(originalFor({ locales: LOCALES, defaultLocale: "fr", target: "es" })).toEqual({
      code: "fr",
      label: "Français",
    });
  });

  it("is none when the editor stands in the original", () => {
    expect(originalFor({ locales: LOCALES, defaultLocale: "en", target: "en" })).toBeNull();
  });

  it("is none without a default locale", () => {
    expect(originalFor({ locales: LOCALES, defaultLocale: undefined, target: "es" })).toBeNull();
  });
});

describe("the field control's state", () => {
  it("is hidden without the ability, whatever else holds", () => {
    expect(view({ kind: "translated", previous: "x" }, { allowed: false })).toEqual({
      kind: "hidden",
    });
  });

  it("is hidden with no original to pull from", () => {
    expect(
      fieldControlView({ allowed: true, saved: true, original: null, outcome: { kind: "idle" } })
    ).toEqual({ kind: "hidden" });
  });

  it("is unsaved before the document is saved", () => {
    expect(view({ kind: "idle" }, { saved: false })).toEqual({ kind: "unsaved" });
  });

  it("is ready with no notice when nothing was pressed", () => {
    expect(view({ kind: "idle" })).toEqual({ kind: "ready", notice: null });
  });

  it("is translating while the provider is asked", () => {
    expect(view({ kind: "translating", previous: "x" })).toEqual({
      kind: "translating",
    });
  });

  it("is translated after a value came back", () => {
    expect(view({ kind: "translated", previous: "x" })).toEqual({
      kind: "translated",
    });
  });

  it("is failed with the error after a failure", () => {
    expect(view({ kind: "failed", previous: "x", error: failure })).toEqual({
      kind: "failed",
      error: failure,
    });
  });

  it("is ready with the notice after a noop answer", () => {
    expect(view({ kind: "noted", notice: notice("not-translatable") })).toEqual({
      kind: "ready",
      notice: notice("not-translatable"),
    });
  });

  it("is unpaired, with the server's message, after it refuses a block with no pair", () => {
    const refused = { level: "warning" as const, reason: "unpaired-row" as const, message: "Copy" };
    expect(view({ kind: "noted", notice: refused })).toEqual({ kind: "unpaired", hint: "Copy" });
  });
});

describe("an answer's outcome", () => {
  it("keeps the earlier value when a value came back", () => {
    expect(outcomeOf({ status: "translated", value: "Hallo" }, { previous: "Hello" })).toEqual({
      kind: "translated",
      previous: "Hello",
    });
  });

  it("carries the notice of a noop answer", () => {
    expect(
      outcomeOf({ status: "noop", notice: notice("excluded") }, { previous: "Hello" })
    ).toEqual({ kind: "noted", notice: notice("excluded") });
  });
});
