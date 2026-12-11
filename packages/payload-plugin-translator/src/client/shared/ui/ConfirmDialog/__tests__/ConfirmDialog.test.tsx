// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SideDrawer from "../../SideDrawer/SideDrawer.js";
import { ConfirmDialog } from "../ConfirmDialog.js";
import type { ConfirmDialogProps } from "../ConfirmDialog.types.js";

type Handlers = {
  onConfirm: ReturnType<typeof vi.fn>;
  onCancel: ReturnType<typeof vi.fn>;
  onClose: ReturnType<typeof vi.fn>;
};

type Scene = {
  dialog: Partial<ConfirmDialogProps> | null;
  nested?: boolean;
  onClose?: () => void;
};

function handlers(): Handlers {
  return { onConfirm: vi.fn(), onCancel: vi.fn(), onClose: vi.fn() };
}

function scene(spies: Handlers, { dialog, nested = true, onClose = spies.onClose }: Scene) {
  return (
    <SideDrawer open onClose={onClose} labelledBy="heading">
      <h2 id="heading">Translations</h2>
      <section>
        <div>{nested ? <button type="button">Nested</button> : null}</div>
      </section>
      {dialog === null ? null : (
        <ConfirmDialog
          question="Delete the German translation?"
          consequence="The text you edited by hand is lost."
          confirmLabel="Delete"
          confirmReason={null}
          onConfirm={spies.onConfirm}
          onCancel={spies.onCancel}
          {...dialog}
        />
      )}
    </SideDrawer>
  );
}

function open(dialog: Partial<ConfirmDialogProps> = {}) {
  const spies = handlers();
  const view = render(scene(spies, { dialog }));
  return { spies, view };
}

function box() {
  return screen.getByRole("alertdialog");
}

function keep() {
  return within(box()).getByRole("button", { name: "Keep" });
}

function confirmButton(label = "Delete") {
  return within(box()).getByRole("button", { name: label });
}

function panel() {
  return screen.getByRole("dialog");
}

function catcher() {
  const found = [...(box().parentElement?.children ?? [])].find((sibling) => {
    return sibling !== box() && sibling.getAttribute("aria-hidden") === "true";
  });
  if (found === undefined) throw new Error("no catcher beside the box");
  return found;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("where the dialog renders", () => {
  it("sits inside the drawer's panel", () => {
    open();

    expect(box().closest('[role="dialog"]')).toBe(panel());
  });

  it("sits inside the panel's last child", () => {
    open();

    expect(panel().lastElementChild?.contains(box())).toBe(true);
  });

  it("throws outside a drawer, where inside one it renders", () => {
    open();
    expect(box()).toBeTruthy();
    cleanup();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const spies = handlers();

    expect(() => {
      render(
        <ConfirmDialog
          question="Delete?"
          consequence="Lost."
          confirmLabel="Delete"
          confirmReason={null}
          onConfirm={spies.onConfirm}
          onCancel={spies.onCancel}
        />
      );
    }).toThrow();
  });
});

describe("what the dialog says", () => {
  it("is a modal alertdialog", () => {
    open();

    expect(box().getAttribute("aria-modal")).toBe("true");
  });

  it("is named by the question", () => {
    open({ question: "Replace the French text?" });

    expect(screen.getByRole("alertdialog", { name: "Replace the French text?" })).toBe(box());
  });

  it("is described by the consequence", () => {
    open({ consequence: "Edits made since the last run are overwritten." });

    expect(
      screen.getByRole("alertdialog", {
        description: "Edits made since the last run are overwritten.",
      })
    ).toBe(box());

    const textOnly: ConfirmDialogProps = {
      question: "Q",
      // @ts-expect-error the consequence is plain text, never markup
      consequence: <strong>Lost</strong>,
      confirmLabel: "Delete",
      confirmReason: null,
      onConfirm: () => undefined,
      onCancel: () => undefined,
    };
    expect(textOnly.question).toBe("Q");
  });

  it("shows Keep before the confirm", () => {
    open({ confirmLabel: "Overwrite" });

    const names = within(box())
      .getAllByRole("button")
      .map((button) => button.textContent?.trim());
    expect(names).toEqual(["Keep", "Overwrite"]);
  });
});

describe("the two buttons", () => {
  it("Keep calls onCancel once", () => {
    const { spies } = open();

    fireEvent.click(keep());

    expect(spies.onCancel).toHaveBeenCalledTimes(1);
  });

  it("Keep calls neither onConfirm nor the drawer's onClose", () => {
    const { spies } = open();

    fireEvent.click(keep());

    expect(spies.onCancel).toHaveBeenCalledTimes(1);
    expect(spies.onConfirm).not.toHaveBeenCalled();
    expect(spies.onClose).not.toHaveBeenCalled();
  });

  it("the confirm calls onConfirm once", () => {
    const { spies } = open({ confirmLabel: "Discard" });

    fireEvent.click(confirmButton("Discard"));

    expect(spies.onConfirm).toHaveBeenCalledTimes(1);
  });

  it("the confirm calls neither onCancel nor the drawer's onClose", () => {
    const { spies } = open({ confirmLabel: "Discard" });

    fireEvent.click(confirmButton("Discard"));

    expect(spies.onConfirm).toHaveBeenCalledTimes(1);
    expect(spies.onCancel).not.toHaveBeenCalled();
    expect(spies.onClose).not.toHaveBeenCalled();
  });
});

describe("a blocked confirm", () => {
  it("is aria-disabled", () => {
    open({ confirmReason: "A run is still writing this locale." });

    expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
  });

  it("keeps no native disabled attribute", () => {
    open({ confirmReason: "A run is still writing this locale." });

    const confirm = confirmButton();
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    expect(confirm.hasAttribute("disabled")).toBe(false);
  });

  it("calls nothing on a click while Keep still works", () => {
    const { spies } = open({ confirmReason: "A run is still writing this locale." });

    fireEvent.click(confirmButton());
    fireEvent.click(keep());

    expect(spies.onConfirm).not.toHaveBeenCalled();
    expect(spies.onClose).not.toHaveBeenCalled();
    expect(spies.onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows its reason inside the box", () => {
    open({ confirmReason: "The source locale has no text yet." });

    const shown = within(box())
      .getAllByText("The source locale has no text yet.")
      .filter((node) => node.closest("[hidden]") === null);
    expect(shown).toHaveLength(1);
  });

  it("is described by its reason", () => {
    open({ confirmLabel: "Replace", confirmReason: "Nothing has changed since the last run." });

    expect(
      within(box()).getByRole("button", {
        name: "Replace",
        description: "Nothing has changed since the last run.",
      })
    ).toBe(confirmButton("Replace"));
  });
});

describe("an operable confirm", () => {
  it("calls onConfirm on a click", () => {
    const { spies } = open({ confirmReason: null });

    fireEvent.click(confirmButton());

    expect(spies.onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows no reason text", () => {
    const question = "Delete the German translation?";
    const consequence = "The text you edited by hand is lost.";
    open({ question, consequence, confirmLabel: "Delete", confirmReason: null });

    const leftover = (box().textContent ?? "")
      .replace(question, "")
      .replace(consequence, "")
      .replace("Keep", "")
      .replace("Delete", "");
    expect(leftover.trim()).toBe("");
    expect(confirmButton().getAttribute("aria-disabled")).not.toBe("true");
  });
});

describe("focus", () => {
  it("moves to Keep on mount", () => {
    open();

    expect(document.activeElement).toBe(keep());
  });

  it("returns on unmount to the nested element that held it", () => {
    const spies = handlers();
    const view = render(scene(spies, { dialog: null }));
    const nested = screen.getByRole("button", { name: "Nested" });
    nested.focus();

    view.rerender(scene(spies, { dialog: {} }));
    expect(document.activeElement).toBe(keep());
    view.rerender(scene(spies, { dialog: null }));

    expect(document.activeElement).toBe(nested);
  });

  it("falls back to the panel when the element that held it was removed", () => {
    const spies = handlers();
    const view = render(scene(spies, { dialog: null }));
    screen.getByRole("button", { name: "Nested" }).focus();

    view.rerender(scene(spies, { dialog: {} }));
    view.rerender(scene(spies, { dialog: {}, nested: false }));
    expect(document.activeElement).toBe(keep());
    view.rerender(scene(spies, { dialog: null, nested: false }));

    expect(document.activeElement).toBe(panel());
  });

  it("falls back to the panel when the element that held it is outside the panel", () => {
    const spies = handlers();
    const outside = document.createElement("button");
    document.body.append(outside);
    try {
      const view = render(scene(spies, { dialog: null }));
      outside.focus();

      view.rerender(scene(spies, { dialog: {} }));
      expect(document.activeElement).toBe(keep());
      view.rerender(scene(spies, { dialog: null }));

      expect(document.activeElement).toBe(panel());
    } finally {
      outside.remove();
    }
  });
});

describe("Escape while the dialog is mounted", () => {
  it("calls onCancel", () => {
    const { spies } = open();

    fireEvent.keyDown(keep(), { key: "Escape" });

    expect(spies.onCancel).toHaveBeenCalledTimes(1);
  });

  it("does not close the drawer", () => {
    const { spies } = open();

    fireEvent.keyDown(keep(), { key: "Escape" });

    expect(spies.onCancel).toHaveBeenCalledTimes(1);
    expect(spies.onClose).not.toHaveBeenCalled();
  });

  it("is prevented", () => {
    open();

    const notPrevented = fireEvent.keyDown(keep(), { key: "Escape" });

    expect(notPrevented).toBe(false);
  });

  it("reaches no document listener registered before the drawer opened", () => {
    const captured = vi.fn();
    const bubbled = vi.fn();
    document.addEventListener("keydown", captured, { capture: true });
    document.addEventListener("keydown", bubbled);
    try {
      const { spies } = open();

      fireEvent.keyDown(keep(), { key: "Escape" });

      expect(spies.onCancel).toHaveBeenCalledTimes(1);
      expect(captured).not.toHaveBeenCalled();
      expect(bubbled).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", captured, { capture: true });
      document.removeEventListener("keydown", bubbled);
    }
  });

  it("still belongs to the dialog after the drawer re-renders with a new onClose", () => {
    const spies = handlers();
    const view = render(scene(spies, { dialog: {} }));
    const nextClose = vi.fn();

    view.rerender(scene(spies, { dialog: {}, onClose: nextClose }));
    fireEvent.keyDown(keep(), { key: "Escape" });

    expect(spies.onCancel).toHaveBeenCalledTimes(1);
    expect(nextClose).not.toHaveBeenCalled();
    expect(spies.onClose).not.toHaveBeenCalled();
  });
});

describe("Escape after the dialog unmounts", () => {
  it("calls no handler of the dialog and closes the drawer", () => {
    const { spies, view } = open();
    expect(document.activeElement).toBe(keep());

    view.rerender(scene(spies, { dialog: null }));
    fireEvent.keyDown(panel(), { key: "Escape" });

    expect(spies.onCancel).not.toHaveBeenCalled();
    expect(spies.onConfirm).not.toHaveBeenCalled();
    expect(spies.onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Tab inside the dialog", () => {
  it("moves from the confirm to Keep", () => {
    open();
    confirmButton().focus();

    fireEvent.keyDown(confirmButton(), { key: "Tab" });

    expect(document.activeElement).toBe(keep());
  });

  it("moves back from Keep to the confirm on Shift+Tab", () => {
    open({ confirmLabel: "Overwrite" });
    keep().focus();

    fireEvent.keyDown(keep(), { key: "Tab", shiftKey: true });

    expect(document.activeElement).toBe(confirmButton("Overwrite"));
  });

  it("moves from the panel to Keep", () => {
    open();
    panel().focus();

    fireEvent.keyDown(panel(), { key: "Tab" });

    expect(document.activeElement).toBe(keep());
  });
});

describe("clicks outside the box", () => {
  it("a mousedown on the ground is prevented", () => {
    open();

    expect(fireEvent.mouseDown(box().parentElement as HTMLElement)).toBe(false);
  });

  it("a mousedown on the catcher is prevented", () => {
    open();

    expect(fireEvent.mouseDown(catcher())).toBe(false);
  });

  it("a click on the ground calls nothing", () => {
    const { spies } = open();

    fireEvent.click(box().parentElement as HTMLElement);

    expect(box()).toBeTruthy();
    expect(spies.onCancel).not.toHaveBeenCalled();
    expect(spies.onConfirm).not.toHaveBeenCalled();
    expect(spies.onClose).not.toHaveBeenCalled();
  });

  it("a click on the catcher calls nothing", () => {
    const { spies } = open();

    fireEvent.click(catcher());

    expect(catcher().parentElement).toBe(box().parentElement);
    expect(spies.onCancel).not.toHaveBeenCalled();
    expect(spies.onConfirm).not.toHaveBeenCalled();
    expect(spies.onClose).not.toHaveBeenCalled();
  });
});
