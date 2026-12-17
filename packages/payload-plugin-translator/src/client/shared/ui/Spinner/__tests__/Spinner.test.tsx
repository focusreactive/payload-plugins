// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

import { Spinner } from "../Spinner";

const STYLESHEET = readFileSync("src/client/shared/ui/Spinner/styles.module.scss", "utf-8");

afterEach(cleanup);

describe("the spinner", () => {
  it("is decorative", () => {
    const { container } = render(<Spinner />);

    expect((container.firstElementChild as HTMLElement).getAttribute("aria-hidden")).toBe("true");
  });

  it("stops turning under reduced motion", () => {
    const start = STYLESHEET.indexOf("@media (prefers-reduced-motion: reduce)");

    expect(start).toBeGreaterThan(-1);
    expect(STYLESHEET.slice(start)).toMatch(/animation:\s*none/u);
  });
});
