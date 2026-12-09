import { describe, expect, it } from "vitest";

import { titleOf } from "../titleOf.js";

describe("titleOf", () => {
  it("reads the title field when it holds a non-empty string", () => {
    expect(titleOf({ name: "About" }, "name")).toBe("About");
  });

  it("answers null for an empty, missing or non-string title", () => {
    expect(titleOf({ name: "" }, "name")).toBeNull();
    expect(titleOf({}, "name")).toBeNull();
    expect(titleOf({ name: 3 }, "name")).toBeNull();
  });

  it("answers null when there is no title field or it is the id", () => {
    expect(titleOf({ id: "a", name: "About" }, undefined)).toBeNull();
    expect(titleOf({ id: "a" }, "id")).toBeNull();
  });
});
