// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BlockExample } from "../BlockExample.js";

const rowText = (container: HTMLElement, row: string) => {
  const term = [...container.querySelectorAll("dt")].find((dt) => dt.textContent === row);
  const blocks = term?.nextElementSibling?.children ?? [];
  return [...blocks].map((block) => ({
    text: block.textContent,
    hand: block.hasAttribute("data-hand"),
    gone: block.tagName === "S" || block.querySelector("s") !== null,
  }));
};

afterEach(cleanup);

describe("the example diagram", () => {
  it("is captioned For example and hidden from screen readers", () => {
    const { container } = render(<BlockExample answer="append" />);

    const root = container.firstElementChild;
    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.textContent).toContain("For example");
  });

  it("shows the original's blocks and the hand-made ones whatever the answer", () => {
    for (const answer of ["append", "replace"] as const) {
      const { container } = render(<BlockExample answer={answer} />);
      expect(rowText(container, "Original").map(({ text }) => text)).toEqual([
        "Hero",
        "Features",
        "CTA",
      ]);
      expect(rowText(container, "Translation now")).toEqual([
        { text: "Quote", hand: true, gone: false },
        { text: "FAQ", hand: true, gone: false },
      ]);
      cleanup();
    }
  });

  it("adds the original's blocks after the hand-made ones", () => {
    const { container } = render(<BlockExample answer="append" />);

    expect(rowText(container, "After")).toEqual([
      { text: "Quote", hand: true, gone: false },
      { text: "FAQ", hand: true, gone: false },
      { text: "Hero", hand: false, gone: false },
      { text: "Features", hand: false, gone: false },
      { text: "CTA", hand: false, gone: false },
    ]);
  });

  it("strikes the hand-made blocks through when they are replaced", () => {
    const { container } = render(<BlockExample answer="replace" />);

    expect(rowText(container, "After")).toEqual([
      { text: "Quote", hand: true, gone: true },
      { text: "FAQ", hand: true, gone: true },
      { text: "Hero", hand: false, gone: false },
      { text: "Features", hand: false, gone: false },
      { text: "CTA", hand: false, gone: false },
    ]);
  });
});
