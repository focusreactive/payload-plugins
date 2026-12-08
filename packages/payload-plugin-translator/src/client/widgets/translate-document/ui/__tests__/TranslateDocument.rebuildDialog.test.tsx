// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DocumentTranslationState } from "../../../../../types/wire/DocumentTranslationState.js";
import type { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture.js";
import { DOCUMENT, barOf, loadedPanel, rowOf, show } from "./panel.fixture.js";

const saved = vi.hoisted(() => ({ time: 0 }));

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: saved.time }) }));

const QUESTION = "Rebuild Nederlands from English?";
const LOSS =
  "The whole document is translated anew, even where only some fields are ticked, and its blocks are replaced by the English blocks. Nederlands was written by hand and is replaced.";
const WAIT = "Wait until the current run finishes.";

const arrow = (panel: HTMLElement) => {
  return barOf(panel).getByRole("button", { name: "More ways to translate" });
};
const tick = (panel: HTMLElement, label: string) => {
  fireEvent.click(
    rowOf(panel, label).getByRole("checkbox", { name: `Include ${label} in the run` })
  );
};
const alert = () => {
  return screen.getByRole("alertdialog");
};
const keep = () => {
  return within(alert()).getByRole("button", { name: "Keep" });
};
const rebuild = () => {
  return within(alert()).getByRole("button", { name: "Rebuild Nederlands" });
};
const nextTick = () => {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
};

async function openRebuild(panel: HTMLElement, item: string) {
  const trigger = arrow(panel);
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("button", { name: item }));
  await screen.findByRole("alertdialog");
}

async function askRebuild() {
  const scene = show();
  const panel = await loadedPanel();
  tick(panel, "Français");
  tick(panel, "Français");
  tick(panel, "Español");
  tick(panel, "Nederlands");
  await openRebuild(panel, "Rebuild Nederlands from English…");
  return { ...scene, panel };
}

async function save(rerender: () => void) {
  saved.time += 1;
  await act(async () => rerender());
}

function readsWith(
  repository: InMemoryTranslationRepository,
  change: (state: DocumentTranslationState) => DocumentTranslationState
) {
  const read = repository.getDocumentState.bind(repository);
  return vi
    .spyOn(repository, "getDocumentState")
    .mockImplementation(async (document) => change(await read(document)));
}

afterEach(() => {
  cleanup();
  saved.time = 0;
  vi.restoreAllMocks();
});

describe("the rebuild dialog", () => {
  it("asks, names what is lost, and sends nothing on Keep, focus back on the arrow", async () => {
    const { repository, panel } = await askRebuild();
    const enqueue = vi.spyOn(repository, "enqueueDocument");

    expect(screen.getByRole("alertdialog", { name: QUESTION, description: LOSS })).toBeTruthy();
    expect(document.activeElement).not.toBe(arrow(panel));
    fireEvent.click(keep());

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(arrow(panel));
  });

  it("rebuilds the ticked locale with one enqueue that carries nothing beside the rebuild", async () => {
    const { repository, panel } = await askRebuild();
    const enqueue = vi.spyOn(repository, "enqueueDocument");

    fireEvent.click(rebuild());

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        collection_slug: "pages",
        collection_id: [DOCUMENT.id],
        target_lng: ["nl"],
        rebuild: true,
      })
    );
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(await rowOf(panel, "Nederlands").findByText("Queued")).toBeTruthy();
  });

  it("rebuilds several ticked locales whole, also one with only some fields ticked", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const panel = await loadedPanel();
    tick(panel, "Español");
    tick(panel, "Nederlands");
    fireEvent.click(within(panel).getByRole("button", { name: "Show Français fields" }));
    expect(
      rowOf(panel, "Français").getByRole("checkbox", { name: "Include Français in the run" })
    ).toHaveProperty("indeterminate", true);

    await openRebuild(panel, "Rebuild 2 locales from English…");
    fireEvent.click(within(alert()).getByRole("button", { name: "Rebuild 2 locales" }));

    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(1));
    expect(enqueue).toHaveBeenCalledWith({
      collection_slug: "pages",
      collection_id: [DOCUMENT.id],
      target_lng: ["fr", "nl"],
      rebuild: true,
    });
  });

  it("shows a refused rebuild on the bar's line, with no dialog and focus on the arrow", async () => {
    const { repository, panel } = await askRebuild();
    vi.spyOn(repository, "enqueueDocument").mockRejectedValue(new Error("The server said no"));

    fireEvent.click(rebuild());

    expect((await barOf(panel).findByRole("alert")).textContent).toBe("The server said no");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(arrow(panel));
  });

  it("sits inside the drawer's panel, in its last child, outside the rows", async () => {
    const { panel } = await askRebuild();

    expect(panel.lastElementChild?.contains(alert())).toBe(true);
    expect(alert().closest("li")).toBeNull();
  });
});

describe("the rebuild dialog and Escape", () => {
  it("closes on Escape before the drawer does", async () => {
    await askRebuild();

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes only itself when focus sits on the drawer's panel", async () => {
    const { panel } = await askRebuild();

    panel.focus();
    fireEvent.keyDown(panel, { key: "Escape" });

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("dialog")).toBe(panel);
  });

  it("hides its Escape from listeners on the page that came first", async () => {
    const seen: string[] = [];
    const handled = (event: KeyboardEvent) => {
      seen.push("capture");
      event.preventDefault();
    };
    const bubbled = () => seen.push("bubble");
    document.addEventListener("keydown", handled, { capture: true });
    document.addEventListener("keydown", bubbled);
    try {
      await askRebuild();

      fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });

      expect(seen).toEqual([]);
      expect(screen.queryByRole("alertdialog")).toBeNull();
    } finally {
      document.removeEventListener("keydown", handled, { capture: true });
      document.removeEventListener("keydown", bubbled);
    }
  });
});

describe("the rebuild dialog and focus", () => {
  it("takes focus on Keep, and keeps it after a tick", async () => {
    const { panel } = await askRebuild();

    expect(document.activeElement).not.toBe(arrow(panel));
    expect(document.activeElement).toBe(keep());
    await nextTick();
    expect(document.activeElement).toBe(keep());
  });

  it("moves focus from Keep straight to the arrow, never through the bar's line", async () => {
    const { panel } = await askRebuild();
    const focused: Element[] = [];
    const record = (event: FocusEvent) => {
      if (event.target instanceof Element) focused.push(event.target);
    };
    document.addEventListener("focusin", record);

    fireEvent.click(keep());
    document.removeEventListener("focusin", record);

    expect(focused).toEqual([arrow(panel)]);
  });

  it("gives focus back to the arrow on Escape", async () => {
    const { panel } = await askRebuild();
    expect(document.activeElement).toBe(keep());

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });

    expect(document.activeElement).toBe(arrow(panel));
  });

  it("gives focus to the arrow on Rebuild, then to the bar's line once the run is queued", async () => {
    const { panel } = await askRebuild();
    expect(document.activeElement).toBe(keep());

    fireEvent.click(rebuild());
    expect(document.activeElement).toBe(arrow(panel));
    await rowOf(panel, "Nederlands").findByText("Queued");

    await waitFor(() => expect(document.activeElement?.textContent).toBe("Queued: Nederlands"));
    expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
  });

  it("holds Tab on its two buttons", async () => {
    const { panel } = await askRebuild();

    rebuild().focus();
    fireEvent.keyDown(document.activeElement ?? document, { key: "Tab" });
    expect(document.activeElement).toBe(keep());

    fireEvent.keyDown(keep(), { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(rebuild());

    panel.focus();
    fireEvent.keyDown(panel, { key: "Tab" });
    expect(document.activeElement).toBe(keep());
  });
});

describe("the rebuild dialog while the drawer changes under it", () => {
  it("keeps focus on Keep when the panel re-renders", async () => {
    const { rerender } = await askRebuild();

    await act(async () => rerender());
    expect(document.activeElement).toBe(keep());

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("keeps focus on Keep when a changed read arrives", async () => {
    const { repository, rerender } = await askRebuild();
    readsWith(repository, (state) => ({
      ...state,
      locales: state.locales.map((locale) =>
        locale.locale === "de" ? { ...locale, content: { kind: "untracked" } } : locale
      ),
    }));

    await save(rerender);
    await waitFor(() => expect(repository.getDocumentState).toHaveBeenCalled());
    await nextTick();

    expect(document.activeElement).toBe(keep());
  });

  it("stays open with Rebuild blocked when a run goes live elsewhere, and Keep still works", async () => {
    const { repository, rerender, panel } = await askRebuild();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    await repository.enqueueDocument({
      collection_slug: "pages",
      collection_id: [DOCUMENT.id],
      target_lng: ["de"],
    });
    enqueue.mockClear();

    await save(rerender);
    await waitFor(() => expect(rebuild().getAttribute("aria-disabled")).toBe("true"));
    expect(screen.getByRole("alertdialog", { name: QUESTION })).toBe(alert());
    fireEvent.click(rebuild());

    expect(enqueue).not.toHaveBeenCalled();
    expect(
      within(alert())
        .getAllByText(WAIT)
        .some((node) => node.closest("[hidden]") === null)
    ).toBe(true);
    expect(screen.getByRole("button", { name: "Rebuild Nederlands", description: WAIT })).toBe(
      rebuild()
    );
    expect(document.activeElement).toBe(keep());
    expect(alert().closest("li")).toBeNull();

    fireEvent.click(keep());
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(panel);
  });

  it("leaves nothing listening once the panel unmounts with it open", async () => {
    const onEscape = vi.fn();
    await askRebuild();

    expect(() => cleanup()).not.toThrow();
    window.addEventListener("keydown", onEscape);
    fireEvent.keyDown(window, { key: "Escape" });
    window.removeEventListener("keydown", onEscape);

    expect(onEscape).toHaveBeenCalledTimes(1);
  });
});
