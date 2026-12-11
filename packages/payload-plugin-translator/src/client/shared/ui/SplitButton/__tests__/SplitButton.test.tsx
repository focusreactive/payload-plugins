// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MenuItem } from "../../MoreMenu/index.js";
import { SplitButton } from "../SplitButton.js";

const ARROW = "More ways to translate";

const renderSplit = (items: readonly MenuItem[], disabled = false) => {
  return render(
    <SplitButton
      main={<button type="button">Translate</button>}
      menu={{ label: ARROW, items, disabled }}
    />
  );
};

const arrow = () => {
  return screen.getByRole("button", { name: ARROW });
};

const openMenu = () => {
  const trigger = arrow();
  trigger.focus();
  fireEvent.click(trigger);
};

afterEach(cleanup);

describe("the two faces", () => {
  it("renders the main face", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }]);

    expect(screen.getByRole("button", { name: "Translate" })).toBeTruthy();
  });

  it("renders an arrow named by the menu label", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }]);

    expect(arrow()).toBeTruthy();
  });

  it("marks the arrow as opening a popup", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }]);

    expect(arrow().hasAttribute("aria-haspopup")).toBe(true);
  });

  it("reports the arrow collapsed while closed", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }]);

    expect(arrow().getAttribute("aria-expanded")).toBe("false");
  });

  it("reports the arrow expanded while open", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }]);

    openMenu();

    expect(arrow().getAttribute("aria-expanded")).toBe("true");
  });
});

describe("the main face", () => {
  it("opens nothing when clicked", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }]);

    fireEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(screen.queryByRole("button", { name: "Rebuild" })).toBeNull();
  });
});

describe("opening the menu", () => {
  it("lists every item as a button named by its label", () => {
    renderSplit([
      { label: "Rebuild", reason: null, onSelect: () => undefined },
      { label: "Keep the current translation", reason: null, onSelect: () => undefined },
    ]);

    openMenu();

    expect(screen.getByRole("button", { name: "Rebuild" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Keep the current translation" })).toBeTruthy();
  });
});

describe("choosing an operable item", () => {
  it("runs it with focus on the arrow", () => {
    let focusedDuringSelect: Element | null = null;
    renderSplit([
      {
        label: "Rebuild",
        reason: null,
        onSelect: () => (focusedDuringSelect = document.activeElement),
      },
    ]);

    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Rebuild" }));

    expect(focusedDuringSelect).toBe(arrow());
  });

  it("closes the menu", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }]);

    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Rebuild" }));

    expect(screen.queryByRole("button", { name: "Rebuild" })).toBeNull();
  });
});

describe("an item that cannot act", () => {
  const REASON = "Tick a locale to rebuild";

  it("is marked disabled", () => {
    renderSplit([{ label: "Rebuild", reason: REASON, onSelect: () => undefined }]);

    openMenu();

    expect(screen.getByRole("button", { name: "Rebuild" }).getAttribute("aria-disabled")).toBe(
      "true"
    );
  });

  it("shows its reason inside the item", () => {
    renderSplit([{ label: "Rebuild", reason: REASON, onSelect: () => undefined }]);

    openMenu();

    expect(screen.getByText(REASON).closest("button")).toBe(
      screen.getByRole("button", { name: "Rebuild" })
    );
  });

  it("is described by its reason", () => {
    renderSplit([{ label: "Rebuild", reason: REASON, onSelect: () => undefined }]);

    openMenu();

    expect(screen.getByRole("button", { name: "Rebuild", description: REASON })).toBeTruthy();
  });

  it("runs nothing when clicked", () => {
    const onSelect = vi.fn();
    renderSplit([{ label: "Rebuild", reason: REASON, onSelect }]);

    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Rebuild" }));

    expect(onSelect).not.toHaveBeenCalled();
  });

  it("leaves the menu open when clicked", () => {
    renderSplit([{ label: "Rebuild", reason: REASON, onSelect: () => undefined }]);

    openMenu();
    const item = screen.getByRole("button", { name: "Rebuild" });
    fireEvent.click(item);

    expect(screen.getByRole("button", { name: "Rebuild" })).toBe(item);
  });
});

describe("a disabled menu", () => {
  it("marks the arrow disabled", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }], true);

    expect(arrow().getAttribute("aria-disabled")).toBe("true");
  });

  it("opens nothing when the arrow is clicked", () => {
    renderSplit([{ label: "Rebuild", reason: null, onSelect: () => undefined }], true);

    openMenu();

    expect(screen.queryByRole("button", { name: "Rebuild" })).toBeNull();
  });
});
