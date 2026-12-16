// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryBulkSelectionRepository } from "../../../../entities/bulk-selection/__tests__/InMemoryBulkSelectionRepository.fixture";
import { SessionStorageBulkSelectionRepository } from "../../../../entities/bulk-selection/index";
import { CHOICES, LABELS, type BulkWorld, entriesOf, renderBulkWorld } from "./bulkWorld.fixture";

const PAYLOAD = vi.hoisted(() => ({
  query: { search: "", where: { _status: { equals: "published" } } },
  selected: [] as (string | number)[],
  selectAll: "none",
  totalDocs: 3,
  grouping: false,
}));

vi.mock("@payloadcms/ui", async () => ({
  Tooltip: (await import("./payloadTooltip.mock")).Tooltip,
  useListQuery: () => ({
    collectionSlug: "pages",
    data: {
      docs: [
        { id: 1, title: "Summer festival" },
        { id: 2, title: "Pricing" },
        { id: 3, title: "Contact" },
      ],
    },
    query: PAYLOAD.query,
    isGroupingBy: PAYLOAD.grouping,
  }),
  useListDrawerContext: () => ({}),
  useConfig: () => ({
    config: { routes: { api: "/api" } },
    getEntityConfig: () => ({ slug: "pages", admin: { useAsTitle: "title" } }),
  }),
  useSelection: () => ({
    count: PAYLOAD.selected.length,
    selectedIDs: PAYLOAD.selected,
    selectAll: PAYLOAD.selectAll,
    totalDocs: PAYLOAD.totalDocs,
  }),
  useLocale: () => ({ code: "en" }),
}));
vi.mock("@payloadcms/ui/providers/Selection", () => ({
  SelectAllStatus: {
    AllAvailable: "allAvailable",
    AllInPage: "allInPage",
    None: "none",
    Some: "some",
  },
}));

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

const BulkTranslationDashboard = (await import("../BulkTranslationDashboard")).default;

type ShowOptions = Omit<BulkWorld, "stored"> & {
  stored?: BulkWorld["stored"];
  labels?: { singular: string | null; plural: string | null };
};

function show({ stored = [], labels = LABELS, ...world }: ShowOptions = {}) {
  const inTheList = vi.fn();
  const rendered = renderBulkWorld(
    { ...world, stored },
    <>
      <button type="button" onClick={inTheList}>
        In the list
      </button>
      <BulkTranslationDashboard
        collection="pages"
        labels={labels}
        locales={CHOICES}
        defaultLocale="en"
      />
    </>
  );
  return { ...rendered, inTheList };
}

const toggle = () => screen.findByRole("button", { name: /^Translate( · \d+)?$/u });

async function openPanel() {
  fireEvent.click(await toggle());
  return within(await screen.findByRole("dialog"));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
  PAYLOAD.grouping = false;
  PAYLOAD.selectAll = "none";
  PAYLOAD.totalDocs = 3;
  PAYLOAD.selected = [];
});

describe("the panel beside the list", () => {
  it("has no list of its own, no search and no filters, and leaves the list behind it clickable", async () => {
    const { inTheList } = show({ stored: entriesOf(["1"]) });
    const panel = await openPanel();

    expect(panel.queryByRole("searchbox")).toBeNull();
    expect(panel.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("dialog").hasAttribute("aria-modal")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "In the list" }));

    expect(inTheList).toHaveBeenCalledTimes(1);
  });

  it("is named by the collection's own labels, never its slug", async () => {
    show({ stored: entriesOf(["1", "3"]) });
    const panel = await openPanel();

    expect(await panel.findByRole("heading", { name: "Translate 2 pages" })).toBeTruthy();
    expect(await panel.findByText("2 pages · 3 locales")).toBeTruthy();
    expect(panel.queryByText("Translate pages-lab")).toBeNull();
  });

  it("is named for the collection's plural without a count when nothing is selected", async () => {
    show();
    const panel = await openPanel();

    expect(panel.getByRole("heading", { name: "Translate pages" })).toBeTruthy();
  });

  it("says documents only when the collection has no label", async () => {
    show({ labels: { singular: null, plural: null }, stored: entriesOf(["1"]) });
    const panel = await openPanel();

    expect(await panel.findByRole("heading", { name: "Translate 1 document" })).toBeTruthy();
  });
});

describe("the toolbar toggle", () => {
  it("counts the selection and toggles the panel, with aria-expanded true while it is open", async () => {
    show({ stored: entriesOf(["1", "2"]) });
    const button = await screen.findByRole("button", { name: "Translate · 2" });
    expect(button.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(button);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(button.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("is plain 'Translate' with nothing selected", async () => {
    show();

    expect(await toggle()).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Translate · /u })).toBeNull();
  });

  it("closes a tucked panel in one press", async () => {
    show({ stored: entriesOf(["1"]) });
    const button = await screen.findByRole("button", { name: "Translate · 1" });
    fireEvent.click(button);
    await screen.findByRole("dialog");

    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));
    await screen.findByRole("button", { name: "Show · 1 selected" });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    fireEvent.pointerDown(button);
    fireEvent.click(button);

    expect(screen.queryByRole("button", { name: "Show · 1 selected" })).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });
});

describe("tucking the panel aside", () => {
  it("slides aside when the list is used, leaving one button that shows it again", async () => {
    show({ stored: entriesOf(["1", "2"]) });
    await openPanel();

    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));

    const restore = await screen.findByRole("button", { name: "Show · 2 selected" });
    expect(screen.getByRole("dialog").querySelector("[inert]")).not.toBeNull();
    fireEvent.click(restore);
    expect(screen.queryByRole("button", { name: "Show · 2 selected" })).toBeNull();
    expect(screen.getByRole("dialog").querySelector("[inert]")).toBeNull();
  });

  it("slides aside from its own button, and focus lands on the button that shows it", async () => {
    show({ stored: entriesOf(["1"]) });
    const panel = await openPanel();
    panel.getByRole("button", { name: "Move panel aside" }).focus();

    fireEvent.click(panel.getByRole("button", { name: "Move panel aside" }));

    const restore = await screen.findByRole("button", { name: "Show · 1 selected" });
    expect(document.activeElement).toBe(restore);
  });

  it("does not slide aside for a press inside a help popup the panel opens", async () => {
    show({ stored: entriesOf(["1"]) });
    const panel = await openPanel();

    fireEvent.click(panel.getByRole("button", { name: "How a translation works" }));
    const help = await screen.findByText(/^Only what is behind the original is translated\./u);
    fireEvent.pointerDown(help);
    fireEvent.focusIn(help);

    expect(screen.queryByRole("button", { name: /^Show · /u })).toBeNull();
  });

  it("closes on Escape from inside, and gives focus back to the toggle", async () => {
    show({ stored: entriesOf(["1"]) });
    const button = await screen.findByRole("button", { name: "Translate · 1" });
    fireEvent.click(button);
    const panel = within(await screen.findByRole("dialog"));

    fireEvent.keyDown(panel.getByRole("button", { name: "Close panel" }), { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("offers a Close button beside the restore button, other than the panel's own close", async () => {
    show({ stored: entriesOf(["1"]) });
    const panel = await openPanel();
    expect(panel.queryByRole("button", { name: "Close" })).toBeNull();

    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));

    await screen.findByRole("button", { name: "Show · 1 selected" });
    const strip = screen.getByRole("button", { name: "Close" });
    const own = screen.getByRole("button", { name: "Close panel", hidden: true });
    expect(strip).not.toBe(own);
  });

  it("closes a tucked panel from its Close button, and gives focus back to the toggle", async () => {
    show({ stored: entriesOf(["1"]) });
    const button = await screen.findByRole("button", { name: "Translate · 1" });
    fireEvent.click(button);
    await screen.findByRole("dialog");
    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));
    await screen.findByRole("button", { name: "Show · 1 selected" });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("closes a tucked panel on Escape pressed in the list, and gives focus back to the toggle", async () => {
    show({ stored: entriesOf(["1"]) });
    const button = await screen.findByRole("button", { name: "Translate · 1" });
    fireEvent.click(button);
    await screen.findByRole("dialog");
    fireEvent.pointerDown(screen.getByRole("button", { name: "In the list" }));
    await screen.findByRole("button", { name: "Show · 1 selected" });

    fireEvent.keyDown(screen.getByRole("button", { name: "In the list" }), { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("stays open on Escape pressed in the list", async () => {
    show({ stored: entriesOf(["1"]) });
    await openPanel();

    fireEvent.keyDown(screen.getByRole("button", { name: "In the list" }), { key: "Escape" });

    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("the documents in the panel", () => {
  it("offers to add everything the list shows with nothing selected, in one sentence", async () => {
    show();
    const panel = await openPanel();

    expect(
      panel.getByText("Tick rows in the list, or add everything the list shows.")
    ).toBeTruthy();
    expect(panel.getByRole("button", { name: "Add all 3 the list shows" })).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Clear selection" })).toBeNull();
  });

  it("offers it beside a selection too, with the counts and a way to clear", async () => {
    show({ stored: entriesOf(["1", "3", "5"]) });
    const panel = await openPanel();

    expect(await panel.findByText("3 selected — 2 on this page")).toBeTruthy();
    expect(panel.getByRole("button", { name: "Add all 3 the list shows" })).toBeTruthy();
    fireEvent.click(panel.getByRole("button", { name: "Clear selection" }));
    expect(
      await panel.findByText("Tick rows in the list, or add everything the list shows.")
    ).toBeTruthy();
  });

  it("marks the rows that are on this page", async () => {
    show({ stored: entriesOf(["1", "7"]) });
    const panel = await openPanel();

    const rows = await panel.findAllByRole("listitem");
    expect(within(rows[0]!).getByText("this page")).toBeTruthy();
    expect(within(rows[1]!).queryByText("this page")).toBeNull();
  });

  it("adds what the list shows when asked, naming nothing else as added", async () => {
    const { view } = show({ viewIds: ["1", "2", "3"] });
    const panel = await openPanel();

    fireEvent.click(panel.getByRole("button", { name: "Add all 3 the list shows" }));

    expect(await panel.findByText("3 selected — 3 on this page")).toBeTruthy();
    expect(view.requests[0]).toMatchObject({
      collection: "pages",
      query: { where: PAYLOAD.query.where, search: "", locale: "en" },
    });
  });

  it("is not operable above the limit, naming it, and sends nothing", async () => {
    PAYLOAD.totalDocs = 2000;
    const { view } = show({ most: 500 });
    const panel = await openPanel();

    const button = panel.getByRole("button", {
      name: "Add all 2000 the list shows",
      description:
        "2000 documents match; a translation takes at most 500 at a time — narrow the filter",
    });
    fireEvent.click(button);

    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(view.requests).toEqual([]);
  });

  it("is not operable in a grouped list, asking to ungroup it", async () => {
    PAYLOAD.grouping = true;
    show();
    const panel = await openPanel();

    const button = panel.getByRole("button", {
      name: "Add all 3 the list shows",
      description: "Ungroup the list to add all",
    });

    expect(button.getAttribute("aria-disabled")).toBe("true");
  });

  it("says so while the whole list is being read, and when that failed", async () => {
    const { view } = show();
    view.holdNextMatching();
    const panel = await openPanel();

    const button = panel.getByRole("button", { name: "Add all 3 the list shows" });
    fireEvent.click(button);

    expect(await panel.findByText("Adding…")).toBeTruthy();
    expect(button.getAttribute("aria-disabled")).toBe("true");
  });

  it("says why the whole list was not added when the read failed", async () => {
    const { view } = show();
    view.failNextMatching(new Error("down"));
    const panel = await openPanel();

    fireEvent.click(panel.getByRole("button", { name: "Add all 3 the list shows" }));

    expect(await panel.findByText("Couldn't add all 3")).toBeTruthy();
  });

  it("names the limit while 'select all' stands over more than one translation takes", async () => {
    PAYLOAD.selectAll = "allAvailable";
    PAYLOAD.totalDocs = 900;
    show({ most: 500 });
    const panel = await openPanel();

    expect(
      panel
        .getAllByRole("status")
        .some(
          ({ textContent }) =>
            textContent ===
            "900 documents match; a translation takes at most 500 at a time — narrow the filter"
        )
    ).toBe(true);
  });
});

describe("the names of the documents", () => {
  it("shows an empty stored title by the default-locale title when that answers", async () => {
    show({ stored: [{ id: "2", title: null }] });
    const panel = await openPanel();

    expect(await panel.findByText("Pricing")).toBeTruthy();
  });

  it("shows 'Untitled · id' for an empty title, never the bare id, also while the read fails", async () => {
    const { view } = show({ stored: [{ id: "2", title: null }] });
    vi.spyOn(view, "titles").mockRejectedValue(new Error("down"));
    const panel = await openPanel();

    expect(await panel.findByText("Untitled · 2")).toBeTruthy();
    expect(panel.queryByText("2")).toBeNull();
  });

  it("keeps a deleted document by its stored title, marked not available, with a way to remove it", async () => {
    show({ stored: [{ id: "9", title: "Old page" }] });
    const panel = await openPanel();

    expect(await panel.findByText("Old page")).toBeTruthy();
    expect(await panel.findByText("Not available")).toBeTruthy();
    fireEvent.click(panel.getByRole("button", { name: "Remove Old page from the selection" }));
    await waitFor(() => expect(panel.queryByText("Old page")).toBeNull());
  });
});

describe("a selection whose state cannot be read", () => {
  it("still opens, names the documents by their stored titles, says so with Try again, and cannot translate", async () => {
    const { repository } = show({ stored: entriesOf(["1", "3"]) });
    const read = vi.spyOn(repository, "getListState").mockRejectedValue(new Error("down"));
    const panel = await openPanel();

    expect(
      await panel.findByText(/Couldn’t read the translations of 2 selected documents\./u)
    ).toBeTruthy();
    expect(panel.getByText("Summer festival")).toBeTruthy();
    expect(panel.getByText("Contact")).toBeTruthy();
    expect(
      panel.getByRole("button", {
        name: /^Translate/u,
        description: "The translations of some selected documents could not be read",
      })
    ).toBeTruthy();

    read.mockRestore();
    fireEvent.click(panel.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(panel.queryByText(/Couldn’t read the translations/u)).toBeNull());
    await waitFor(() =>
      expect(
        panel.getByRole("button", { name: /^Translate · /u }).getAttribute("aria-disabled")
      ).not.toBe("true")
    );
  });

  it("cannot translate while that state is still being read", async () => {
    const { repository } = show({ stored: entriesOf(["1"]) });
    vi.spyOn(repository, "getListState").mockReturnValue(new Promise(() => undefined));
    const panel = await openPanel();

    expect(
      await panel.findByRole("button", {
        name: /^Translate · /u,
        description: "Reading the translations…",
      })
    ).toBeTruthy();
  });

  it("asks for the counts only while the selection fits one translation", async () => {
    const { repository } = show({ stored: entriesOf(["1", "2"]), most: 2 });
    const read = vi.spyOn(repository, "getListState");
    await openPanel();
    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(read.mock.calls[0]?.[0].countUnmatched).toBe(true);
  });

  it("does not ask for the counts of a selection over the limit", async () => {
    const { repository } = show({ stored: entriesOf(["1", "2", "3"]), most: 2 });
    const read = vi.spyOn(repository, "getListState");
    await openPanel();
    await waitFor(() => expect(read).toHaveBeenCalled());
    expect(read.mock.calls.every(([request]) => !request.countUnmatched)).toBe(true);
  });
});

describe("where the selection is kept", () => {
  it("says it is kept only until the page reloads when it cannot be stored", async () => {
    show({ stored: entriesOf(["1"]) });
    const panel = await openPanel();

    expect(panel.getByText("The selection is kept only until this page reloads")).toBeTruthy();
  });

  it("says nothing of the kind when it is stored in the tab", async () => {
    show({ stored: entriesOf(["1"]), selection: undefined });
    cleanup();
    const stored = new SessionStorageBulkSelectionRepository("u1");
    stored.add("pages", entriesOf(["1"]));
    renderBulkWorld(
      { selection: stored as unknown as InMemoryBulkSelectionRepository },
      <BulkTranslationDashboard
        collection="pages"
        labels={LABELS}
        locales={CHOICES}
        defaultLocale="en"
      />
    );
    const panel = await openPanel();

    expect(await panel.findByText("Summer festival")).toBeTruthy();
    expect(panel.queryByText("The selection is kept only until this page reloads")).toBeNull();
  });

  it("says the selection was not saved when storage has no room, and keeps what was selected", async () => {
    const stored = new SessionStorageBulkSelectionRepository("u1");
    stored.add("pages", entriesOf(["1", "3"]));
    renderBulkWorld(
      { selection: stored as unknown as InMemoryBulkSelectionRepository },
      <BulkTranslationDashboard
        collection="pages"
        labels={LABELS}
        locales={CHOICES}
        defaultLocale="en"
      />
    );
    const panel = await openPanel();
    await panel.findByText("Summer festival");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    fireEvent.click(panel.getByRole("button", { name: "Remove Contact from the selection" }));

    expect(await panel.findByText(/^The selection was not saved/u)).toBeTruthy();
    expect(panel.getByText("Contact")).toBeTruthy();
  });
});

describe("the footer", () => {
  it("holds the drafts sentence", async () => {
    show({ stored: entriesOf(["1"]) });
    const panel = await openPanel();

    expect(panel.getByText("Saved as drafts — publish with Payload’s Publish.")).toBeTruthy();
  });
});

describe("the cancel step's words", () => {
  it("names the collection by its label there too", async () => {
    show({
      labels: { singular: "Article", plural: "Articles" },
      seeds: { "2": { contents: {}, run: { status: "queued", locales: ["de"] } } },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (1)" }));

    expect(
      await screen.findByRole("heading", { name: "Cancel queued runs in articles" })
    ).toBeTruthy();
  });
});

describe("switching to another collection's list", () => {
  it("does not read the old list's cleared ticks as unticks in the new one", async () => {
    PAYLOAD.selected = [1];
    const selection = new InMemoryBulkSelectionRepository("u1");
    selection.add("posts", entriesOf(["1"]));
    const { rerender } = renderBulkWorld(
      { selection },
      <BulkTranslationDashboard
        collection="pages"
        labels={LABELS}
        locales={CHOICES}
        defaultLocale="en"
      />
    );
    await toggle();

    PAYLOAD.selected = [];
    rerender(
      <BulkTranslationDashboard
        collection="posts"
        labels={LABELS}
        locales={CHOICES}
        defaultLocale="en"
      />
    );
    await toggle();

    expect(selection.read("posts")).toEqual(entriesOf(["1"]));
  });
});
