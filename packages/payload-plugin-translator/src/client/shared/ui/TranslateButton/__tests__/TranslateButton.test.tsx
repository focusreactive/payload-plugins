// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TranslateButton } from "../TranslateButton";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

const hasIcon = (button: HTMLElement) => {
  return button.querySelector("svg") !== null;
};

const hasSpinner = (button: HTMLElement) => {
  return button.querySelector('[class*="spinner"]') !== null;
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the translate button", () => {
  it("carries the icon and its words when it can be used", () => {
    const onClick = vi.fn();
    render(
      <TranslateButton size="sm" reason={null} aria-label="Translate Title" onClick={onClick}>
        EN → ES
      </TranslateButton>
    );
    const button = screen.getByRole("button", { name: "Translate Title" });

    fireEvent.click(button);

    expect(hasIcon(button)).toBe(true);
    expect(button.textContent).toBe("EN → ES");
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("button")).toEqual([button]);
  });

  it("keeps the icon, swallows its click and carries its reason as its description, alone", () => {
    const onClick = vi.fn();
    render(
      <TranslateButton size="md" reason="Tick a locale to translate" onClick={onClick}>
        Translate
      </TranslateButton>
    );
    const button = screen.getByRole("button", {
      name: "Translate",
      description: "Tick a locale to translate",
    });

    fireEvent.click(button);

    expect(screen.getAllByRole("button")).toEqual([button]);
    expect(hasIcon(button)).toBe(true);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("shows the shared spinner in the icon's place while busy and keeps its words", () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(
      <TranslateButton size="sm" reason={null} busy aria-label="Translating" onClick={onClick}>
        EN → ES
      </TranslateButton>
    );
    const button = screen.getByRole("button", { name: "Translating" });

    act(() => vi.advanceTimersByTime(300));
    fireEvent.click(button);

    expect(hasIcon(button)).toBe(false);
    expect(hasSpinner(button)).toBe(true);
    expect(button.textContent).toBe("EN → ES");
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button")).toEqual([button]);
  });

  it("has no spinner rule of its own", () => {
    const stylesheet = readFileSync(
      "src/client/shared/ui/TranslateButton/styles.module.scss",
      "utf-8"
    );

    expect(stylesheet).not.toMatch(/spinner:|@keyframes/u);
  });

  it("draws only the icon and its adornment when icon only", () => {
    render(
      <TranslateButton
        size="md"
        reason={null}
        iconOnly
        aria-label="Open translations"
        adornment={<i data-dot />}
      />
    );
    const button = screen.getByRole("button", { name: "Open translations" });

    expect(hasIcon(button)).toBe(true);
    expect(button.querySelector("[data-dot]")).not.toBeNull();
    expect(button.textContent).toBe("");
  });
});

export const typeChecks = [
  // @ts-expect-error an icon-only button must be named
  <TranslateButton key="unnamed" size="md" reason={null} iconOnly />,
  // @ts-expect-error an icon-only button holds no words
  <TranslateButton key="worded" size="md" reason={null} iconOnly aria-label="Open">
    Translate
  </TranslateButton>,
];
