import { describe, expect, it } from "vitest";

import { cleanPresetData } from "../../src/components/utils";

describe("cleanPresetData", () => {
  it("never lets a __proto__ key change the prototype of a row", () => {
    const row = JSON.parse('{"blockType":"x","__proto__":{"polluted":1}}');

    const cleaned = cleanPresetData(row, new Set(["id"])) as Record<string, unknown>;

    expect(Object.getPrototypeOf(cleaned)).toBe(Object.prototype);
    expect("polluted" in cleaned).toBe(false);
    expect(cleaned).toEqual({ blockType: "x" });
  });
});
