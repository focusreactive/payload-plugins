// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadedPanel, rowOf, show } from "./panel.fixture.js";

const saved = vi.hoisted(() => ({ time: 0 }));

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: saved.time }) }));

const MENU_ITEM = "Keep the current translation";
const LEGEND = "What the tags mean";

async function openMenu() {
  const scene = show();
  const panel = await loadedPanel();
  const trigger = rowOf(panel, "Français").getByRole("button", {
    name: "More actions for Français",
  });
  trigger.focus();
  fireEvent.click(trigger);
  await screen.findByRole("button", { name: MENU_ITEM });
  return { ...scene, panel };
}

async function openLegend() {
  const scene = show();
  const panel = await loadedPanel();
  fireEvent.click(within(panel).getByRole("button", { name: LEGEND }));
  await screen.findByText("The source changed since the translation");
  return { ...scene, panel };
}

const legendOpen = () => {
  return screen.queryByText("The source changed since the translation") !== null;
};

afterEach(() => {
  cleanup();
  saved.time = 0;
  vi.restoreAllMocks();
});

describe("Escape with a popover open in the drawer", () => {
  it("closes only the More menu, then the drawer", async () => {
    await openMenu();

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("button", { name: MENU_ITEM })).toBeNull());
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes only the tags Help, then the drawer", async () => {
    await openLegend();

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });
    await waitFor(() => expect(legendOpen()).toBe(false));
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("a popover while the drawer reads again", () => {
  const changedRead = (repository: ReturnType<typeof show>["repository"]) => {
    const read = repository.getDocumentState.bind(repository);
    return vi.spyOn(repository, "getDocumentState").mockImplementation(async (document) => {
      const state = await read(document);
      return {
        ...state,
        locales: state.locales.map((locale) =>
          locale.locale === "de" ? { ...locale, content: { kind: "untracked" } } : locale
        ),
      };
    });
  };

  const refetchOnFocus = async () => {
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
  };

  it("keeps the More menu open with focus in it through a changed read", async () => {
    const { repository, panel } = await openMenu();
    const read = changedRead(repository);

    await refetchOnFocus();
    await waitFor(() => expect(read).toHaveBeenCalled());
    await waitFor(() => expect(rowOf(panel, "Deutsch").getByText("Written by hand")).toBeTruthy());

    const item = screen.getByRole("button", { name: MENU_ITEM });
    expect(item.parentElement?.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(panel);
  });

  it("keeps the tags Help open through a changed read and a save", async () => {
    const { repository, panel, rerender } = await openLegend();
    const read = changedRead(repository);

    await refetchOnFocus();
    await waitFor(() => expect(read).toHaveBeenCalled());
    saved.time = 1;
    await act(async () => rerender());

    expect(legendOpen()).toBe(true);
    expect(document.activeElement).not.toBe(panel);
  });
});
