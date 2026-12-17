// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReasonedButton } from "../ReasonedButton";

const spinnerOf = (button: HTMLElement) => {
  return button.querySelector('[class*="spinner"]');
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("a busy button", () => {
  it("is inert and marked busy from the first moment, and shows no spinner yet", () => {
    const onClick = vi.fn();
    render(
      <ReasonedButton reason={null} busy icon={<svg data-icon />} onClick={onClick}>
        Save
      </ReasonedButton>
    );
    const button = screen.getByRole("button", { name: "Save" });

    act(() => vi.advanceTimersByTime(299));
    fireEvent.click(button);

    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(spinnerOf(button)).toBeNull();
    expect(button.querySelector("[data-icon]")).not.toBeNull();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("puts the spinner where the icon was once the delay has passed, and keeps its text", () => {
    render(
      <ReasonedButton reason={null} busy icon={<svg data-icon />}>
        Save
      </ReasonedButton>
    );
    const button = screen.getByRole("button", { name: "Save" });

    act(() => vi.advanceTimersByTime(300));

    expect(spinnerOf(button)).not.toBeNull();
    expect(button.querySelector("[data-icon]")).toBeNull();
    expect(button.firstElementChild).toBe(spinnerOf(button));
    expect(button.textContent).toBe("Save");
  });

  it("shows the spinner before the text of a button with no icon", () => {
    render(
      <ReasonedButton reason={null} busy>
        Save
      </ReasonedButton>
    );
    const button = screen.getByRole("button", { name: "Save" });

    act(() => vi.advanceTimersByTime(300));

    expect(button.firstElementChild).toBe(spinnerOf(button));
    expect(button.textContent).toBe("Save");
  });

  it("brings the icon back at once when the wait ends", () => {
    const { rerender } = render(
      <ReasonedButton reason={null} busy icon={<svg data-icon />}>
        Save
      </ReasonedButton>
    );
    act(() => vi.advanceTimersByTime(300));

    rerender(
      <ReasonedButton reason={null} busy={false} icon={<svg data-icon />}>
        Save
      </ReasonedButton>
    );
    const button = screen.getByRole("button", { name: "Save" });

    expect(spinnerOf(button)).toBeNull();
    expect(button.querySelector("[data-icon]")).not.toBeNull();
  });

  it("leaves no timer running when the wait ends before the delay or the button goes away", () => {
    const { rerender, unmount } = render(
      <ReasonedButton reason={null} busy>
        Save
      </ReasonedButton>
    );
    expect(vi.getTimerCount()).toBe(1);

    rerender(
      <ReasonedButton reason={null} busy={false}>
        Save
      </ReasonedButton>
    );
    expect(vi.getTimerCount()).toBe(0);

    rerender(
      <ReasonedButton reason={null} busy>
        Save
      </ReasonedButton>
    );
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("a button that is not busy", () => {
  it("shows no spinner when idle", () => {
    render(
      <ReasonedButton reason={null} icon={<svg data-icon />}>
        Save
      </ReasonedButton>
    );
    act(() => vi.advanceTimersByTime(1000));
    const button = screen.getByRole("button", { name: "Save" });

    expect(spinnerOf(button)).toBeNull();
    expect(button.querySelector("[data-icon]")).not.toBeNull();
  });

  it("shows no spinner when disabled with a reason", () => {
    render(
      <ReasonedButton reason="Pick a locale" icon={<svg data-icon />}>
        Save
      </ReasonedButton>
    );
    act(() => vi.advanceTimersByTime(1000));

    expect(spinnerOf(screen.getByRole("button", { name: "Save" }))).toBeNull();
  });
});
