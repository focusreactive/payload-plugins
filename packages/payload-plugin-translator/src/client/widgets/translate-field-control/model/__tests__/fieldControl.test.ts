import { describe, expect, it } from "vitest";

import type { FieldTranslationNotice } from "../../../../../types/wire/field-translation.js";
import { fieldControlView, localePairOf, outcomeOf } from "../fieldControl.js";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError.js";
import type { ControlOutcome, FieldControlView } from "../FieldControl.types.js";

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

const SPANISH = { code: "es", label: "Español" };

const view = (
  outcome: ControlOutcome,
  overrides: { allowed?: boolean; saved?: boolean; target?: string } = {}
) => {
  return fieldControlView({
    allowed: overrides.allowed ?? true,
    saved: overrides.saved ?? true,
    pair: { original: ENGLISH, target: { ...SPANISH, code: overrides.target ?? "es" } },
    outcome,
  });
};

const failure = new Error("provider down");

describe("the locales a field is translated between", () => {
  it("is the project's default locale into the edited one, each with its label", () => {
    expect(localePairOf({ locales: LOCALES, defaultLocale: "fr", target: "es" })).toEqual({
      original: { code: "fr", label: "Français" },
      target: { code: "es", label: "Español" },
    });
  });

  it("names a locale missing from the config by its code", () => {
    expect(localePairOf({ locales: LOCALES, defaultLocale: "en", target: "pt" })?.target).toEqual({
      code: "pt",
      label: "pt",
    });
  });

  it("is none when the editor stands in the original", () => {
    expect(localePairOf({ locales: LOCALES, defaultLocale: "en", target: "en" })).toBeNull();
  });

  it("is none without a default locale", () => {
    expect(localePairOf({ locales: LOCALES, defaultLocale: undefined, target: "es" })).toBeNull();
  });
});

describe("the field control's state", () => {
  it("is hidden without the ability, whatever else holds", () => {
    expect(view({ kind: "translated", previous: "x", target: "es" }, { allowed: false })).toEqual({
      kind: "hidden",
    });
  });

  it("is hidden with no original to pull from", () => {
    expect(
      fieldControlView({ allowed: true, saved: true, pair: null, outcome: { kind: "idle" } })
    ).toEqual({ kind: "hidden" });
  });

  it("is hidden before the document is first saved", () => {
    expect(view({ kind: "idle" }, { saved: false })).toEqual({ kind: "hidden" });
  });

  it("has no view of its own for an unsaved document", () => {
    // @ts-expect-error a never-saved document hides the control
    const unsaved: FieldControlView = { kind: "unsaved" };
    expect(unsaved.kind).toBe("unsaved");
  });

  it("is ready with no notice when nothing was pressed", () => {
    expect(view({ kind: "idle" })).toEqual({ kind: "ready", notice: null });
  });

  it("is translating while the provider is asked", () => {
    expect(view({ kind: "translating", previous: "x", target: "es" })).toEqual({
      kind: "translating",
    });
  });

  it("is translated after a value came back", () => {
    expect(view({ kind: "translated", previous: "x", target: "es" })).toEqual({
      kind: "translated",
    });
  });

  it("is failed with the error after a failure", () => {
    expect(view({ kind: "failed", previous: "x", target: "es", error: failure })).toEqual({
      kind: "failed",
      error: failure,
    });
  });

  it("words a 403 as the two causes the route can have", () => {
    const refused = new ApiRequestError("forbidden", "Forbidden", { status: 403 });

    expect(view({ kind: "failed", previous: "x", target: "es", error: refused })).toEqual({
      kind: "failed",
      error: new Error(
        "You may not translate this field: you lack the right to translate, or you may not change this document."
      ),
    });
  });

  it.each([
    ["a 401", new ApiRequestError("forbidden", "Unauthorized", { status: 401 })],
    ["a network error", new ApiRequestError("network", "offline")],
    ["a timeout", new ApiRequestError("timeout", "slow")],
  ])("keeps the error of %s", (_name, error) => {
    expect(view({ kind: "failed", previous: "x", target: "es", error })).toEqual({
      kind: "failed",
      error,
    });
  });

  it("is ready with the notice after a noop answer", () => {
    expect(view({ kind: "noted", notice: notice("not-translatable"), target: "es" })).toEqual({
      kind: "ready",
      notice: notice("not-translatable"),
    });
  });

  it("is unpaired, with the server's message, after it refuses a block with no pair", () => {
    const refused = { level: "warning" as const, reason: "unpaired-row" as const, message: "Copy" };
    expect(view({ kind: "noted", notice: refused, target: "es" })).toEqual({
      kind: "unpaired",
      hint: "Copy",
    });
  });
});

describe("an outcome made for another locale", () => {
  const made = [
    { kind: "translating", previous: "x", target: "es" },
    { kind: "translated", previous: "x", target: "es" },
    { kind: "failed", previous: "x", target: "es", error: failure },
  ] as const;

  it("shows ready with no notice once the editor switched after a notice", () => {
    const refused = { level: "warning" as const, reason: "unpaired-row" as const, message: "Copy" };
    expect(view({ kind: "noted", notice: refused, target: "es" }, { target: "de" })).toEqual({
      kind: "ready",
      notice: null,
    });
  });

  it.each(made)("shows ready with no notice once the editor switched ($kind)", (outcome) => {
    expect(view(outcome, { target: "de" })).toEqual({ kind: "ready", notice: null });
  });

  it.each(made)("shows as made in the locale it was made for ($kind)", (outcome) => {
    expect(view(outcome).kind).toBe(outcome.kind);
  });
});

describe("an answer's outcome", () => {
  it("keeps the earlier value when a value came back", () => {
    expect(
      outcomeOf({ status: "translated", value: "Hallo" }, { previous: "Hello", target: "de" })
    ).toEqual({ kind: "translated", previous: "Hello", target: "de" });
  });

  it("carries the notice of a noop answer", () => {
    expect(
      outcomeOf({ status: "noop", notice: notice("excluded") }, { previous: "Hello", target: "de" })
    ).toEqual({ kind: "noted", notice: notice("excluded"), target: "de" });
  });
});
