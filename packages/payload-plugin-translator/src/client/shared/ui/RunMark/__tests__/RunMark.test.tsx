// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

import RunMark from "../RunMark";
import type { RunKind } from "../RunMark.types";

const STYLESHEET = readFileSync("src/client/shared/ui/ColorIndicator/styles.module.scss", "utf-8");

afterEach(cleanup);

describe("the run mark", () => {
  it.each<{ kind: RunKind; look: string; animated: boolean }>([
    { kind: "queued", look: "ring-indicator", animated: false },
    { kind: "translating", look: "blue-indicator", animated: true },
    { kind: "failed", look: "red-indicator", animated: false },
  ])("draws a $kind run as $look, decorative, animated: $animated", ({ kind, look, animated }) => {
    const { container } = render(<RunMark kind={kind} />);
    const mark = container.firstElementChild as HTMLElement;

    expect(mark.className).toContain(look);
    expect(mark.className.includes("animated")).toBe(animated);
    expect(mark.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("the ring look", () => {
  it("has no fill and a border", () => {
    const start = STYLESHEET.indexOf(".ring-indicator");
    expect(start).toBeGreaterThan(-1);
    const rule = STYLESHEET.slice(start, STYLESHEET.indexOf("}", start));
    expect(rule).toMatch(/background(-color)?:\s*transparent/u);
    expect(rule).toMatch(/border:/u);
  });
});

describe("the pulse under reduced motion", () => {
  it("is switched off", () => {
    const start = STYLESHEET.indexOf("@media (prefers-reduced-motion: reduce)");
    expect(start).toBeGreaterThan(-1);
    expect(STYLESHEET.slice(start)).toMatch(/animation:\s*none/u);
  });
});
