import { describe, expect, it } from "vitest";

import { idOf } from "../idOf.js";

describe("idOf", () => {
  it("keeps a string id and writes a number id as a string", () => {
    expect(idOf("abc")).toBe("abc");
    expect(idOf(7)).toBe("7");
  });

  it("answers null for anything else", () => {
    expect(idOf(undefined)).toBeNull();
    expect(idOf(null)).toBeNull();
    expect(idOf({})).toBeNull();
  });
});
