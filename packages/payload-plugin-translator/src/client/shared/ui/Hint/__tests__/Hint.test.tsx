// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@payloadcms/ui", () => ({
  Tooltip: ({ children, show }: { children: ReactNode; show?: boolean }) => (
    <aside role="tooltip" className={show ? "tooltip tooltip--show" : "tooltip"}>
      {children}
    </aside>
  ),
}));

const { Hint } = await import("../Hint");

afterEach(cleanup);

function mount() {
  render(
    <Hint text="3 documents queued">
      <button type="button">Target</button>
    </Hint>
  );
  return screen.getByRole("button", { name: "Target" });
}

function isShown() {
  return screen.getByRole("tooltip").classList.contains("tooltip--show");
}

describe("Hint", () => {
  it("keeps its text in the page but does not show it until the target is hovered", () => {
    mount();

    expect(screen.getByRole("tooltip").textContent).toBe("3 documents queued");
    expect(isShown()).toBe(false);
  });

  it("shows its text while hovered and hides it on leave", () => {
    const target = mount();

    fireEvent.mouseEnter(target);
    expect(isShown()).toBe(true);
    expect(screen.getByRole("tooltip").textContent).toBe("3 documents queued");

    fireEvent.mouseLeave(target);
    expect(isShown()).toBe(false);
  });

  it("shows its text while the target has focus and hides it on blur", () => {
    const target = mount();

    fireEvent.focus(target);
    expect(isShown()).toBe(true);
    expect(screen.getByRole("tooltip").textContent).toBe("3 documents queued");

    fireEvent.blur(target);
    expect(isShown()).toBe(false);
  });
});
