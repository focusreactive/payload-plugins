// @vitest-environment node
import { describe, expect, it } from "vitest";

import { stripHtml } from "@/blocks/RawHtml/extractText";

const SMALL = 10_000;
const LARGE = 160_000;
const MAX_RATIO = 64;

const timeOf = (html: string) => {
  const start = performance.now();
  stripHtml(html);
  return performance.now() - start;
};

const best = (html: string) => Math.min(timeOf(html), timeOf(html), timeOf(html));

const growth = (build: (size: number) => string) => {
  best(build(2000));
  return best(build(LARGE)) / Math.max(best(build(SMALL)), 0.05);
};

describe("raw html text extraction time", () => {
  it.each([
    ["unterminated tag starts", (size: number) => "<a".repeat(size)],
    ["unterminated script tags", (size: number) => "<script>x".repeat(size / 8)],
    ["unterminated comments", (size: number) => "<!--".repeat(size / 2)],
    ["unterminated quotes in tags", (size: number) => '<a "'.repeat(size / 2)],
    ["unmatched single quotes in tags", (size: number) => "<a '".repeat(size / 2)],
    ["script tags with unterminated attribute", (size: number) => '<script "'.repeat(size / 4)],
    [
      "closing tags with trailing blanks",
      (size: number) => `<style>${"</style ".repeat(size / 4)}`,
    ],
    ["entities", (size: number) => "&amp".repeat(size)],
  ])("grows linearly with %s", (_name, build) => {
    expect(growth(build)).toBeLessThan(MAX_RATIO);
  });
});

describe("raw html text extraction result", () => {
  it("keeps visible text and drops tags, scripts, styles and comments", () => {
    expect(
      stripHtml(
        '<div class="a>b"><h1>Title</h1><script>var a = "<b>";</script><style>p{}</style><!-- note --><p>One &amp; two</p></div>'
      )
    ).toBe("Title One & two");
  });

  it("closes script and style case-insensitively", () => {
    expect(stripHtml("a<SCRIPT type='x'>1</Script >b<Style>2</STYLE>c")).toBe("a b c");
  });

  it("strips only the tag when a script never closes", () => {
    expect(stripHtml("<script>text</div>")).toBe("text");
  });

  it("keeps a bare less-than sign", () => {
    expect(stripHtml("1 < 2 and 3 > 2")).toBe("1 < 2 and 3 > 2");
  });
});
