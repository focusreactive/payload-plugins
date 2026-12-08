import { describe, expect, it } from "vitest";

import { fieldLabelOf } from "../fieldLabel.js";
import type { LabelledField } from "../FieldLabel.shapes.js";

const GERMAN_EDITOR = { language: "de", fallbackLanguage: "en" };

describe("a field's label as the editor sees it", () => {
  it.each<[string, LabelledField, string]>([
    ["a plain label", { name: "title", label: "Page title" }, "Page title"],
    ["the editor's language", { name: "title", label: { en: "Title", de: "Titel" } }, "Titel"],
    ["the fallback language", { name: "title", label: { en: "Title", fr: "Titre" } }, "Title"],
    ["the name without a label", { name: "title" }, "title"],
    ["the name when the label is hidden", { name: "title", label: false }, "title"],
    ["the name for an empty label", { name: "title", label: "" }, "title"],
    ["the name when no language matches", { name: "title", label: { fr: "Titre" } }, "title"],
    ["the name for an empty entry", { name: "title", label: { de: "", en: "" } }, "title"],
  ])("reads %s", (_, field, expected) => {
    expect(fieldLabelOf(field, GERMAN_EDITOR)).toBe(expected);
  });
});
