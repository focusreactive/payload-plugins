import { describe, expect, it } from "vitest";

import { safeHtml } from "../../src/field/richHtml";

const SMALL = 10_000;
const LARGE = 160_000;
const MAX_RATIO = 64;

const timeOf = (html: string) => {
  const start = performance.now();
  safeHtml(html);
  return performance.now() - start;
};

const RUNS = 9;

const best = (html: string) => Math.min(...Array.from({ length: RUNS }, () => timeOf(html)));

const growth = (build: (size: number) => string) => {
  best(build(2000));
  return best(build(LARGE)) / Math.max(best(build(SMALL)), 0.05);
};

describe("rich html parsing time", () => {
  it("grows linearly with unterminated tag starts", () => {
    expect(growth((size) => "<a".repeat(size))).toBeLessThan(MAX_RATIO);
  });

  it("grows linearly with unmatched closing tags", () => {
    expect(growth((size) => "<b>".repeat(size / 2) + "</z>".repeat(size / 2))).toBeLessThan(
      MAX_RATIO
    );
  });
});

describe("rich html structure limits", () => {
  it("survives deeply nested tags", () => {
    expect(() => safeHtml("<b>".repeat(50_000))).not.toThrow();
  });

  it("keeps tags that close in order", () => {
    expect(safeHtml("<p>a<b>b</b>c</p>")).toEqual([
      {
        tag: "p",
        attrs: {},
        children: [
          { text: "a" },
          { tag: "b", attrs: {}, children: [{ text: "b" }] },
          { text: "c" },
        ],
      },
    ]);
  });
});
