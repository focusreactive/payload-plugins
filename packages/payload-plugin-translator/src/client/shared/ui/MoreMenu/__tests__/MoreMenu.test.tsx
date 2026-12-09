// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MoreMenu } from "../MoreMenu.js";
import type { MenuItem } from "../MoreMenu.types.js";

const TRIGGER = "More actions for Deutsch";

const openMenu = () => {
  const trigger = screen.getByRole("button", { name: TRIGGER });
  trigger.focus();
  fireEvent.click(trigger);
};

const nextTick = () => {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
};

function TakesFocus() {
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);
  return (
    <button ref={keep} type="button">
      Keep
    </button>
  );
}

function AskingRow() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      {asking && <TakesFocus />}
      <MoreMenu
        disabled={false}
        label={TRIGGER}
        items={[{ label: "Rebuild", reason: null, onSelect: () => setAsking(true) }]}
      />
    </>
  );
}

afterEach(cleanup);

describe("a disabled More", () => {
  it("is not operable and keeps focus", () => {
    const onSelect = vi.fn();
    render(
      <MoreMenu disabled label={TRIGGER} items={[{ label: "Rebuild", reason: null, onSelect }]} />
    );
    const trigger = screen.getByRole("button", { name: TRIGGER });
    trigger.focus();

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-disabled")).toBe("true");
    expect(trigger.hasAttribute("disabled")).toBe(false);
    expect(screen.queryByRole("button", { name: "Rebuild" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("choosing an item", () => {
  it("runs the item with focus on the trigger", () => {
    let focusedDuringSelect: Element | null = null;
    render(
      <MoreMenu
        disabled={false}
        label={TRIGGER}
        items={[
          {
            label: "Rebuild",
            reason: null,
            onSelect: () => (focusedDuringSelect = document.activeElement),
          },
        ]}
      />
    );

    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Rebuild" }));

    expect(focusedDuringSelect).toBe(screen.getByRole("button", { name: TRIGGER }));
  });

  it("leaves focus where the item's effect put it, after the menu closed", async () => {
    render(<AskingRow />);

    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Rebuild" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep" }));
    await nextTick();

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep" }));
  });
});

describe("an item that cannot act", () => {
  it("shows its reason, is described by it, and runs nothing when clicked", () => {
    const onSelect = vi.fn();
    render(
      <MoreMenu
        disabled={false}
        label={TRIGGER}
        items={[{ label: "Rebuild from English…", reason: "Tick a locale to rebuild", onSelect }]}
      />
    );

    openMenu();
    const item = screen.getByRole("button", { name: "Rebuild from English…" });
    fireEvent.click(item);

    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Tick a locale to rebuild").closest("button")).toBe(item);
    expect(
      screen.getByRole("button", {
        name: "Rebuild from English…",
        description: "Tick a locale to rebuild",
      })
    ).toBe(item);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Rebuild from English…" })).toBe(item);
  });

  it("must say whether it can act", () => {
    // @ts-expect-error an item names its reason, or null when it can act
    const item: MenuItem = { label: "Rebuild", onSelect: () => undefined };
    expect(item.label).toBe("Rebuild");
  });
});
