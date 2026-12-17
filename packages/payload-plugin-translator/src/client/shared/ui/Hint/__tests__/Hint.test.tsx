// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Hint } from "../Hint";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(text = "3 documents queued") {
  const view = render(
    <Hint text={text}>
      <button type="button">Target</button>
    </Hint>
  );
  return { ...view, target: screen.getByRole("button", { name: "Target" }) };
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("Hint", () => {
  it("shows nothing until the target is hovered", () => {
    mount();

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("shows its text only after the hover delay and hides it on leave", () => {
    const { target } = mount();

    fireEvent.pointerMove(target, { pointerType: "mouse" });
    advance(349);
    expect(screen.queryByRole("tooltip")).toBeNull();

    advance(1);
    expect(screen.getByRole("tooltip").textContent).toBe("3 documents queued");

    fireEvent.pointerLeave(target, { pointerType: "mouse" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("shows its text while the target has focus and hides it on blur", () => {
    const { target } = mount();

    act(() => {
      target.focus();
    });
    expect(screen.getByRole("tooltip").textContent).toBe("3 documents queued");

    act(() => {
      target.blur();
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("closes on Escape", () => {
    const { target } = mount();
    act(() => {
      target.focus();
    });

    fireEvent.keyDown(target, { key: "Escape" });

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("draws the bubble under the page body, outside the wrapper of its target", () => {
    const { container, target } = mount();
    act(() => {
      target.focus();
    });

    const bubble = screen.getByRole("tooltip");

    expect(document.body.contains(bubble)).toBe(true);
    expect(container.contains(bubble)).toBe(false);
  });

  it("never opens with empty text, and keeps the child node when the text changes", () => {
    const { target, rerender } = mount("");

    fireEvent.pointerMove(target, { pointerType: "mouse" });
    advance(1000);
    act(() => {
      target.focus();
    });
    expect(screen.queryByRole("tooltip")).toBeNull();

    rerender(
      <Hint text="Cut text">
        <button type="button">Target</button>
      </Hint>
    );

    expect(screen.getByRole("button", { name: "Target" })).toBe(target);
  });

  it("does not reopen by itself when the text returns after an empty spell", () => {
    const { target, rerender } = mount("Cut text");
    act(() => {
      target.focus();
    });
    expect(screen.getByRole("tooltip")).toBeTruthy();

    rerender(
      <Hint text="">
        <button type="button">Target</button>
      </Hint>
    );
    act(() => {
      target.blur();
    });
    rerender(
      <Hint text="Cut text">
        <button type="button">Target</button>
      </Hint>
    );

    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
