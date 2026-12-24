import { describe, expect, it } from "vitest";

import { sanitizeRichText } from "../../src/field/sanitize";

const form = (value: string) => [{ name: "body", type: "richText", value }];

describe("rich text length limit", () => {
  it("refuses a value longer than the limit", () => {
    expect(() => sanitizeRichText(form("<p>abcd</p>"), 10)).toThrow("too long");
  });

  it("accepts a value within the limit", () => {
    expect(sanitizeRichText(form("<p>ab</p>"), 10)).toEqual(form("<p>ab</p>"));
  });

  it("has no limit unless one is given", () => {
    expect(sanitizeRichText(form("<p>abcd</p>"))).toEqual(form("<p>abcd</p>"));
  });
});
