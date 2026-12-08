import { describe, expect, it } from "vitest";

import { andList } from "../andList.js";

describe("a list joined for a sentence", () => {
  it("joins the last item with and, the rest with commas", () => {
    expect(andList(["Français"])).toBe("Français");
    expect(andList(["Français", "Español"])).toBe("Français and Español");
    expect(andList(["Français", "Español", "Deutsch"])).toBe("Français, Español, and Deutsch");
  });
});
