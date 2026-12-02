import { describe, it, expect } from "vitest";

import {
  DEFAULT_FAILED_WINDOW_MS,
  DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
  resolveSettings,
} from "./settings.js";

describe("resolveSettings", () => {
  it("fills every setting from nothing", () => {
    expect(resolveSettings({})).toEqual({
      maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
      failedWindowMs: DEFAULT_FAILED_WINDOW_MS,
      targetSelection: "single",
      inlineMarks: false,
    });
  });

  it.each([0, -5, 1.5, Number.NaN])(
    "refuses %p as a per-request document cap, which would leave the bulk translation unbounded or unusable",
    (maxDocumentsPerRequest) => {
      expect(() => resolveSettings({ maxDocumentsPerRequest })).toThrow(/maxDocumentsPerRequest/u);
    }
  );

  it("keeps a window of zero instead of reading it as unset", () => {
    expect(
      resolveSettings({ failedWindowMs: 0 }).failedWindowMs,
      "zero means report no failures at all — a real choice, not an omission"
    ).toBe(0);
  });

  it.each([
    [undefined, false],
    [{}, false],
    [{ inlineMarks: false }, false],
    [{ inlineMarks: true }, true],
  ])("reads experimental %j as inlineMarks=%s", (experimental, expected) => {
    expect(resolveSettings({ experimental }).inlineMarks).toBe(expected);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])(
    "refuses %p as a failure window instead of carrying it to the query",
    (failedWindowMs) => {
      expect(() => resolveSettings({ failedWindowMs })).toThrow(/failedWindowMs/u);
    }
  );

  it("passes a chosen target-selection mode through", () => {
    expect(resolveSettings({ targetSelection: "multi" }).targetSelection).toBe("multi");
  });
});
