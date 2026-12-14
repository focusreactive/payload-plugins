// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, createRef } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import SideDrawer from "../SideDrawer.js";

type Setup = { tucked?: boolean; extra?: ReactNode };

function sideDrawer({ tucked = false, extra }: Setup = {}) {
  const toggle = createRef<HTMLButtonElement>();
  const calls = { onTuck: vi.fn(), onRestore: vi.fn(), onClose: vi.fn() };
  const element = (state: Setup) => (
    <>
      <button type="button" ref={toggle}>
        Toggle
      </button>
      <button type="button">In the list</button>
      <SideDrawer
        open
        onClose={calls.onClose}
        labelledBy="heading"
        variant="side"
        tucked={state.tucked ?? false}
        onTuck={calls.onTuck}
        onRestore={calls.onRestore}
        restoreLabel="Show · 2 selected"
        toggle={toggle}
      >
        <h2 id="heading">Translate pages</h2>
        <button type="button">Inside</button>
        {state.extra}
      </SideDrawer>
    </>
  );
  const view = render(element({ tucked, extra }));
  return { ...calls, rerender: (state: Setup) => view.rerender(element(state)) };
}

afterEach(cleanup);

describe("the side drawer's shape", () => {
  it("has no backdrop and does not claim to be modal, so the list behind stays reachable", () => {
    sideDrawer();

    const panel = screen.getByRole("dialog");
    expect(panel.hasAttribute("aria-modal")).toBe(false);
    expect(document.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(panel.getAttribute("aria-labelledby")).toBe("heading");
  });

  it("offers no restore button and no close button of its own while it is open", () => {
    sideDrawer();

    expect(screen.queryByRole("button", { name: "Show · 2 selected" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});

describe("the side drawer and a pointer or focus outside it", () => {
  it("tucks on a pointer press outside", () => {
    const { onTuck } = sideDrawer();

    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));

    expect(onTuck).toHaveBeenCalledTimes(1);
  });

  it("tucks when focus moves outside", () => {
    const { onTuck } = sideDrawer();

    fireEvent.focusIn(screen.getByRole("button", { name: "In the list" }));

    expect(onTuck).toHaveBeenCalledTimes(1);
  });

  it("does not tuck on a press or focus inside", () => {
    const { onTuck } = sideDrawer();
    const inside = screen.getByRole("button", { name: "Inside" });

    fireEvent.pointerDown(inside);
    fireEvent.focusIn(inside);

    expect(onTuck).not.toHaveBeenCalled();
  });

  it("does not tuck on a press inside a popup its content portals to the page body", () => {
    const { onTuck } = sideDrawer({
      extra: createPortal(<button type="button">Menu item</button>, document.body),
    });

    const item = screen.getByRole("button", { name: "Menu item" });
    fireEvent.pointerDown(item);
    fireEvent.focusIn(item);

    expect(onTuck).not.toHaveBeenCalled();
  });

  it("does not tuck on a press of the element it is told to keep open for", () => {
    const { onTuck } = sideDrawer();

    fireEvent.pointerDown(screen.getByRole("button", { name: "Toggle" }));
    fireEvent.focusIn(screen.getByRole("button", { name: "Toggle" }));

    expect(onTuck).not.toHaveBeenCalled();
  });

  it("tucks on the press after one inside", () => {
    const { onTuck } = sideDrawer();

    fireEvent.pointerDown(screen.getByRole("button", { name: "Inside" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));

    expect(onTuck).toHaveBeenCalledTimes(1);
  });
});

describe("the tucked side drawer", () => {
  it("makes its content inert and offers a button that brings it back", () => {
    const { onRestore } = sideDrawer({ tucked: true });

    expect(
      screen.getByRole("heading", { name: "Translate pages", hidden: true }).closest("[inert]")
    ).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show · 2 selected" }));

    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it("keeps the restore button itself out of the inert part", () => {
    sideDrawer({ tucked: true });

    expect(screen.getByRole("button", { name: "Show · 2 selected" }).closest("[inert]")).toBeNull();
  });

  it("puts the restore label on its own chip, apart from the cover", () => {
    sideDrawer({ tucked: true });

    const label = screen.getByText("Show · 2 selected");
    expect(label.tagName).toBe("SPAN");
    expect(label.closest("button")).not.toBeNull();
  });

  it("does not tuck again on a press outside, and does not close", () => {
    const { onTuck, onClose } = sideDrawer({ tucked: true });

    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));
    fireEvent.focusIn(screen.getByRole("button", { name: "In the list" }));

    expect(onTuck).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("offers a Close button beside the restore button, outside the inert part", () => {
    sideDrawer({ tucked: true });

    const close = screen.getByRole("button", { name: "Close" });
    expect(close).not.toBe(screen.getByRole("button", { name: "Show · 2 selected" }));
    expect(close.closest("[inert]")).toBeNull();
  });

  it("closes from the Close button without restoring", () => {
    const { onClose, onRestore } = sideDrawer({ tucked: true });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onRestore).not.toHaveBeenCalled();
  });

  it("is not inert once restored", () => {
    const { rerender } = sideDrawer({ tucked: true });

    rerender({ tucked: false });

    expect(document.querySelector("[inert]")).toBeNull();
  });
});

describe("the side drawer and Escape", () => {
  it("closes when Escape is pressed with focus inside", () => {
    const { onClose } = sideDrawer();

    fireEvent.keyDown(screen.getByRole("button", { name: "Inside" }), { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close when Escape is pressed with focus in the list", () => {
    const { onClose } = sideDrawer();

    fireEvent.keyDown(screen.getByRole("button", { name: "In the list" }), { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on Escape pressed in the list while tucked", () => {
    const { onClose } = sideDrawer({ tucked: true });

    fireEvent.keyDown(screen.getByRole("button", { name: "In the list" }), { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("leaves an Escape that something else already handled alone while tucked", () => {
    const { onClose } = sideDrawer({ tucked: true });
    const handled = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();

    screen.getByRole("button", { name: "In the list" }).dispatchEvent(handled);

    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    ["a dialog element", "dialog"],
    ["an element with the dialog role", "div"],
  ])("leaves an Escape pressed in another modal, %s, to that modal while tucked", (_, tag) => {
    const { onClose } = sideDrawer({ tucked: true });
    const modal = document.createElement(tag);
    if (tag === "dialog") modal.setAttribute("open", "");
    else modal.setAttribute("role", "dialog");
    const confirm = document.createElement("button");
    confirm.textContent = "Delete";
    modal.append(confirm);
    document.body.append(modal);

    fireEvent.keyDown(confirm, { key: "Escape" });
    modal.remove();

    expect(onClose).not.toHaveBeenCalled();
  });

  it("still closes from the restore button while tucked", () => {
    const { onClose } = sideDrawer({ tucked: true });

    fireEvent.keyDown(screen.getByRole("button", { name: "Show · 2 selected" }), {
      key: "Escape",
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("the side drawer and focus", () => {
  it("focuses the restore button when it is tucked from inside", () => {
    const { rerender } = sideDrawer();
    screen.getByRole("button", { name: "Inside" }).focus();

    rerender({ tucked: true });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Show · 2 selected" }));
  });

  it("leaves focus alone when it is tucked by a press outside", () => {
    const { rerender } = sideDrawer();
    const outside = screen.getByRole("button", { name: "In the list" });
    outside.focus();

    rerender({ tucked: true });

    expect(document.activeElement).toBe(outside);
  });

  it("moves focus into the panel when restored", () => {
    const { rerender } = sideDrawer({ tucked: true });
    screen.getByRole("button", { name: "Show · 2 selected" }).focus();

    rerender({ tucked: false });

    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });
});
