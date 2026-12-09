import { describe, expect, it } from "vitest";

import { readable } from "../../src/mcp/readable";

describe("readable", () => {
  it("drops scripts, styles and comments and collapses blank lines", () => {
    const html = "<p>a</p>\n\n\n<script>x()</script><STYLE>p{}</STYLE><!-- c --><p>b</p>";
    expect(readable(html)).toBe("<p>a</p>\n<p>b</p>");
  });

  it("keeps tags that only start like a block", () => {
    expect(readable("<scripty>a</scripty><styles>b</styles>")).toBe(
      "<scripty>a</scripty><styles>b</styles>"
    );
  });

  it.each([
    "<scr<script></script>ipt>alert(1)</scr<script></script>ipt>",
    "<!-<!--- -->- evil -->",
    "<sty<style></style>le>p{}</sty<style></style>le>",
    "a<script>never closed",
    "a<!-- never closed",
  ])("leaves no block opener from %j", (input) => {
    expect(readable(input)).not.toMatch(/<(script|style|!--)/iu);
  });

  it("leaves no opener from deeply nested input", () => {
    const nested = `${"<scr<script></script>".repeat(30)}ipt>`;
    expect(readable(nested)).not.toMatch(/<(script|style|!--)/iu);
  });

  it("is fast on unclosed openers", () => {
    const started = performance.now();
    readable("<script ".repeat(100_000));
    expect(performance.now() - started).toBeLessThan(500);
  });
});
