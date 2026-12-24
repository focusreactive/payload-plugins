import { describe, expect, it } from "vitest";
import { getPagePath } from "../../../src/utils/page/getPagePath";

describe("getPagePath", () => {
  it("returns pathname when search is empty", () => {
    expect(getPagePath("/about", "")).toBe("/about");
  });

  it("appends only the campaign parameters of the search", () => {
    expect(getPagePath("/blog", "tag=foo&page=2")).toBe("/blog");
    expect(getPagePath("/search", "q=a%40b.c&utm_medium=cpc")).toBe("/search?utm_medium=cpc");
  });

  it("returns empty string under SSR (no window)", () => {
    const originalWindow = globalThis.window;
    // @ts-expect-error - simulate SSR
    delete globalThis.window;
    try {
      expect(getPagePath("/about", "")).toBe("");
    } finally {
      globalThis.window = originalWindow;
    }
  });
});
