import { describe, expect, it } from "vitest";

import { sanitizeRichText } from "../../src/field/sanitize";

const form = (value: string) => [{ name: "body", type: "richText", value }];

describe("rich text length limit", () => {
  it("refuses a value longer than the limit", () => {
    expect(() => sanitizeRichText(form("<p>abcd</p>"), 10)).toThrow("too long");
  });
});
