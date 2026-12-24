// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Hint } from "../../Hint";
import SideDrawer from "../SideDrawer";
import { useDrawerOverlay } from "../useDrawerOverlay";

const drawer = (open: boolean, onClose: () => void) => {
  return (
    <SideDrawer open={open} onClose={onClose} labelledBy="heading">
      <h2 id="heading">Translations</h2>
      <button type="button">Inside</button>
    </SideDrawer>
  );
};

const handled = (event: KeyboardEvent) => {
  if (event.key === "Escape") event.preventDefault();
};

afterEach(cleanup);

describe("the drawer and Escape", () => {
  it("closes once on a plain Escape", () => {
    const onClose = vi.fn();
    render(drawer(true, onClose));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores an Escape whose default a capture listener prevented", () => {
    const onClose = vi.fn();
    document.addEventListener("keydown", handled, { capture: true });
    try {
      render(drawer(true, onClose));

      fireEvent.keyDown(document, { key: "Escape" });

      expect(onClose).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", handled, { capture: true });
    }
  });
});

describe("the drawer and a hint inside it", () => {
  it("closes the hint on the first Escape and the drawer on the second", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    );
    const onClose = vi.fn();
    render(
      <SideDrawer open onClose={onClose} labelledBy="heading">
        <h2 id="heading">Translations</h2>
        <Hint text="Queued">
          <button type="button">Target</button>
        </Hint>
      </SideDrawer>
    );
    const target = screen.getByRole("button", { name: "Target" });
    act(() => {
      target.focus();
    });
    expect(screen.getByRole("tooltip")).toBeTruthy();

    fireEvent.keyDown(target, { key: "Escape" });

    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(target, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

function OwnerThatRendersOnEveryKey() {
  const [open, setOpen] = useState(false);
  const [, setPresses] = useState(0);
  useEffect(() => {
    const press = () => flushSync(() => setPresses((presses) => presses + 1));
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <SideDrawer open={open} onClose={() => setOpen(false)} labelledBy="heading">
        <h2 id="heading">Translations</h2>
      </SideDrawer>
    </>
  );
}

describe("the drawer and a keypress that re-renders its owner", () => {
  it("closes on an Escape after a document listener re-rendered its owner", () => {
    render(<OwnerThatRendersOnEveryKey />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("listens to the document once per opening, whatever its owner passes", () => {
    const listen = vi.spyOn(document, "addEventListener");
    const view = render(drawer(true, () => undefined));
    for (let pass = 0; pass < 3; pass += 1) view.rerender(drawer(true, () => undefined));

    expect(listen.mock.calls.filter(([type]) => type === "keydown")).toHaveLength(1);
    listen.mockRestore();
  });
});

describe("the drawer and focus", () => {
  it("leaves focus where it is when it re-renders with a new close handler", () => {
    const view = render(drawer(true, () => undefined));
    const inside = screen.getByRole("button", { name: "Inside" });
    inside.focus();

    view.rerender(drawer(true, () => undefined));

    expect(document.activeElement).toBe(inside);
  });

  it("focuses its panel each time it opens", () => {
    const view = render(drawer(true, () => undefined));
    screen.getByRole("button", { name: "Inside" }).focus();

    view.rerender(drawer(false, () => undefined));
    view.rerender(drawer(true, () => undefined));

    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });
});

function OverlayOwner() {
  const slot = useDrawerOverlay();
  return <span data-slot={slot === null ? "none" : "attached"} />;
}

describe("the drawer's overlay slot", () => {
  it("is the panel's last child, offered to the drawer's content", () => {
    render(
      <SideDrawer open onClose={() => undefined} labelledBy="heading">
        <OverlayOwner />
      </SideDrawer>
    );

    const panel = screen.getByRole("dialog");
    expect(panel.querySelector("[data-slot]")?.getAttribute("data-slot")).toBe("attached");
    expect(panel.lastElementChild?.childElementCount).toBe(0);
    expect(panel.lastElementChild?.hasAttribute("data-slot")).toBe(false);
  });

  it("cannot be asked for outside a drawer", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() => render(<OverlayOwner />)).toThrow("outside a SideDrawer");
  });
});
