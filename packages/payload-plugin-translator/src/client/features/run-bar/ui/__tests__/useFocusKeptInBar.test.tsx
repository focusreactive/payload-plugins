// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useFocusKeptInBar } from "../useFocusKeptInBar.js";

type BarProps = { withButton: boolean; line: "status" | "alert" };

function Bar({ withButton, line }: BarProps) {
  const { ref, onFocus, onBlur } = useFocusKeptInBar();
  return (
    <>
      <section ref={ref} onFocus={onFocus} onBlur={onBlur} aria-label="Translation run">
        <p role={line} tabIndex={-1}>
          Translating 2 locales
        </p>
        {withButton ? <button type="button">Cancel</button> : null}
      </section>
      <input type="checkbox" aria-label="Deutsch" />
    </>
  );
}

const shown = (line: BarProps["line"] = "status") => {
  const view = render(<Bar withButton line={line} />);
  const button = screen.getByRole("button", { name: "Cancel" });
  const checkbox = screen.getByRole("checkbox", { name: "Deutsch" });
  const removeButton = () => {
    view.rerender(<Bar withButton={false} line={line} />);
  };
  return { button, checkbox, removeButton };
};

afterEach(cleanup);

describe("focus when the bar's controls change under it", () => {
  it("moves to the status line when the focused control is removed", () => {
    const { button, removeButton } = shown();
    button.focus();

    removeButton();

    expect(document.activeElement).toBe(screen.getByRole("status"));
  });

  it("moves to the alert line when the focused control is removed", () => {
    const { button, removeButton } = shown("alert");
    button.focus();

    removeButton();

    expect(document.activeElement).toBe(screen.getByRole("alert"));
  });

  it("stays on a control in the bar that the change left in place", () => {
    const view = render(<Bar withButton line="status" />);
    const button = screen.getByRole("button", { name: "Cancel" });
    button.focus();

    view.rerender(<Bar withButton line="alert" />);

    expect(document.activeElement).toBe(button);
  });

  it("is not pulled back after the person moved it out of the bar and it fell to the page", () => {
    const { button, checkbox, removeButton } = shown();
    button.focus();
    checkbox.focus();
    checkbox.blur();
    expect(document.activeElement).toBe(document.body);

    removeButton();

    expect(document.activeElement).toBe(document.body);
  });

  it("is not taken from a control outside the bar that still holds it", () => {
    const { button, checkbox, removeButton } = shown();
    button.focus();
    checkbox.focus();

    removeButton();

    expect(document.activeElement).toBe(checkbox);
  });

  it("moves to the line when the window lost focus while it was in the bar", () => {
    const { button, removeButton } = shown();
    button.focus();
    fireEvent.focusOut(button, { relatedTarget: null });
    expect(document.activeElement).toBe(button);

    removeButton();

    expect(document.activeElement).toBe(screen.getByRole("status"));
  });
});
