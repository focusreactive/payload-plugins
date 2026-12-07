// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StickyFooter } from "../StickyFooter.js";

type Report = (entries: { intersectionRatio: number }[]) => void;

const observing = () => {
  const reports: Report[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(report: Report) {
        reports.push(report);
      }
      observe(): void {}
      disconnect(): void {}
    }
  );
  return (intersectionRatio: number) => {
    act(() => {
      for (const report of reports) report([{ intersectionRatio }]);
    });
  };
};

const footer = () => {
  return screen.getByText("Translate · 2").parentElement as HTMLElement;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the sticky footer", () => {
  it("is marked stuck while part of it is cut off by the scroll edge", () => {
    const report = observing();
    render(
      <StickyFooter>
        <button type="button">Translate · 2</button>
      </StickyFooter>
    );

    report(0.9);
    expect(footer().hasAttribute("data-stuck")).toBe(true);

    report(1);
    expect(footer().hasAttribute("data-stuck")).toBe(false);
  });

  it("is not marked stuck once it has scrolled out of sight", () => {
    const report = observing();
    render(
      <StickyFooter>
        <button type="button">Translate · 2</button>
      </StickyFooter>
    );

    report(0);
    expect(footer().hasAttribute("data-stuck")).toBe(false);
  });

  it("renders unmarked where the browser has no intersection observer", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(
      <StickyFooter>
        <button type="button">Translate · 2</button>
      </StickyFooter>
    );

    expect(footer().hasAttribute("data-stuck")).toBe(false);
  });
});
