import { describe, expect, it } from "vitest";

import { safeHtml } from "../../src/field/richHtml";

const SMALL = 10_000;
const LARGE = 160_000;
const MAX_RATIO = 64;

const SMALL_RUNS_PER_LARGE_RUN = LARGE / SMALL;
const ROUNDS = 15;

const timeOf = (html: string, runs: number) => {
  const start = performance.now();
  for (let run = 0; run < runs; run++) safeHtml(html);
  return performance.now() - start;
};

const median = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

const growth = (build: (size: number) => string) => {
  const small = build(SMALL);
  const large = build(LARGE);
  const growthInARound = () => {
    const timeOfOneSmallRun = timeOf(small, SMALL_RUNS_PER_LARGE_RUN) / SMALL_RUNS_PER_LARGE_RUN;
    return timeOf(large, 1) / timeOfOneSmallRun;
  };
  growthInARound();
  return median(Array.from({ length: ROUNDS }, growthInARound));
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
