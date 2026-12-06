import { describe, expect, it } from "vitest";

import { asObject } from "../asObject.js";

describe("asObject", () => {
  it("hands an object back as it is", () => {
    const value = { a: 1 };

    expect(asObject(value)).toBe(value);
  });

  it.each([null, undefined, "text", 0, true])("reads %s as an empty object", (value) => {
    expect(asObject(value)).toEqual({});
  });
});
