import { describe, it, expect } from "vitest";

import type { FieldContent } from "../../../../core/domain/content-projection/translatableFields.js";
import { translatableTextLength } from "../translatableTextLength.js";

const field = (ownText: string, crossedIn: Array<{ text: string }> = []): FieldContent =>
  ({ address: "a", ownText, crossedIn }) as unknown as FieldContent;

describe("translatableTextLength", () => {
  it("is zero for nothing collected", () => {
    expect(translatableTextLength([])).toBe(0);
  });

  it("adds up what every field would send", () => {
    expect(translatableTextLength([field("abc"), field("de")])).toBe(5);
  });

  it("counts text crossed into a field, which travels in the same request", () => {
    expect(translatableTextLength([field("abc", [{ text: "de" }, { text: "f" }])])).toBe(6);
  });

  it("counts a field that carries nothing but crossed-in text", () => {
    expect(translatableTextLength([field("", [{ text: "xyz" }])])).toBe(3);
  });
});
