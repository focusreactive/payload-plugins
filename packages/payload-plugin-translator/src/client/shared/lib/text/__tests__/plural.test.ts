import { describe, expect, it } from "vitest";

import { plural } from "../plural.js";

describe("a count with its noun", () => {
  it("takes the singular for one and the plural for any other count", () => {
    expect(plural(1, "field", "fields")).toBe("1 field");
    expect(plural(0, "field", "fields")).toBe("0 fields");
    expect(plural(3, "field", "fields")).toBe("3 fields");
  });
});
