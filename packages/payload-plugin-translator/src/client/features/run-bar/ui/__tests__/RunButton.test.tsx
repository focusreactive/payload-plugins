// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RunButton } from "../RunButton";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a run command while another is pending", () => {
  it("is busy with its pending word when it was pressed", () => {
    vi.useFakeTimers();
    const onPress = vi.fn();
    render(
      <RunButton
        command="start"
        pending="start"
        text="Translate 3 locales"
        name="Translate Deutsch"
        primary
        onPress={onPress}
      />
    );
    const button = screen.getByRole("button", { name: "Starting…" });

    act(() => vi.advanceTimersByTime(300));
    fireEvent.click(button);

    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.querySelector("svg")).toBeNull();
    expect(button.querySelector('[class*="spinner"]')).not.toBeNull();
    expect(onPress).not.toHaveBeenCalled();
  });

  it("carries the waiting reason and swallows its click when another was pressed", () => {
    const onPress = vi.fn();
    render(
      <RunButton
        command="cancel"
        pending="start"
        text="Cancel · 2"
        name="Cancel the translation"
        onPress={onPress}
      />
    );
    const button = screen.getByRole("button", { name: "Cancel the translation" });

    fireEvent.click(button);

    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.getAttribute("aria-busy")).toBeNull();
    expect(screen.getByRole("button", { description: "Waiting for the server’s answer." })).toBe(
      button
    );
    expect(onPress).not.toHaveBeenCalled();
  });

  it("shows a spinner before the words of a button with no icon", () => {
    vi.useFakeTimers();
    render(
      <RunButton
        command="cancel"
        pending="cancel"
        text="Cancel · 2"
        name="Cancel"
        onPress={vi.fn()}
      />
    );
    const button = screen.getByRole("button", { name: "Cancelling…" });

    act(() => vi.advanceTimersByTime(300));

    expect(button.firstElementChild?.className).toContain("spinner");
    expect(button.textContent).toBe("Cancelling…");
  });
});
