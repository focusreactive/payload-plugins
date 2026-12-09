// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useTextCut } from "../useTextCut.js";

type Watch = { target: Element; callback: ResizeObserverCallback; observer: ResizeObserver };

let watches: Watch[] = [];

class FakeResizeObserver {
  readonly #callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.#callback = callback;
  }

  observe(target: Element): void {
    watches.push({ target, callback: this.#callback, observer: this });
  }

  unobserve(target: Element): void {
    watches = watches.filter((watch) => watch.target !== target || watch.observer !== this);
  }

  disconnect(): void {
    watches = watches.filter((watch) => watch.observer !== this);
  }
}

const setWidths = (element: HTMLElement, scrollWidth: number, clientWidth: number) => {
  Object.defineProperty(element, "scrollWidth", { configurable: true, value: scrollWidth });
  Object.defineProperty(element, "clientWidth", { configurable: true, value: clientWidth });
};

const resize = (element: HTMLElement) => {
  act(() => {
    for (const watch of watches.filter((entry) => entry.target === element)) {
      watch.callback([], watch.observer);
    }
  });
};

const measured = (scrollWidth: number, clientWidth: number) => {
  const element = document.createElement("p");
  setWidths(element, scrollWidth, clientWidth);
  const node = { current: element };
  const view = renderHook(() => useTextCut(node, "Translate 3 locales"));
  return { element, view };
};

beforeEach(() => {
  watches = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a line's text, measured", () => {
  it("is not cut on mount when it fits", () => {
    const { view } = measured(120, 200);

    expect(view.result.current).toBe(false);
  });

  it("is cut on mount when it overflows", () => {
    const { view } = measured(240, 200);

    expect(view.result.current).toBe(true);
  });

  it("is not cut when its width exactly fits the text", () => {
    const { view } = measured(200, 200);

    expect(view.result.current).toBe(false);
  });

  it("turns cut when the element narrows and resizes", () => {
    const { element, view } = measured(120, 200);

    setWidths(element, 120, 80);
    resize(element);

    expect(view.result.current).toBe(true);
  });

  it("turns uncut again when the element widens back and resizes", () => {
    const { element, view } = measured(120, 200);
    setWidths(element, 120, 80);
    resize(element);

    setWidths(element, 120, 200);
    resize(element);

    expect(view.result.current).toBe(false);
  });
});
