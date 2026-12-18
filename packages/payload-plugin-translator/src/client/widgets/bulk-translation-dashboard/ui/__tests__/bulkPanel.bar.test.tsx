// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { hintOf } from "../../../../shared/ui/Hint/__tests__/hint.fixture";
import type { DocumentSeed } from "../../../../entities/translation/__tests__/stub-world/model/index";
import {
  CHOICES,
  EVERY_ABILITY,
  LABELS,
  QUEUED,
  type BulkWorld,
  entriesOf,
  renderBulkWorld,
} from "./bulkWorld.fixture";

const PAYLOAD = vi.hoisted(() => ({
  query: { search: "", where: {} },
  totalDocs: 3,
}));

vi.mock("@payloadcms/ui", async () => ({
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
    isGroupingBy: false,
  }),
  useListDrawerContext: () => ({}),
  useConfig: () => ({
    config: { routes: { api: "/api" } },
    getEntityConfig: () => ({ slug: "pages", admin: { useAsTitle: "title" } }),
  }),
  useSelection: () => ({
    count: 0,
    selectedIDs: [],
    selectAll: "none",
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

const UNMATCHED = (blocks: number): DocumentSeed => ({
  contents: { de: { kind: "filled" }, fr: { kind: "filled" } },
  run: null,
  rows: {
    de: {
      unlinkedLists: Array.from({ length: blocks }, (_, index) => ({
        address: `sections.${index}`,
        sourceRows: 3,
        targetRows: 2,
      })),
      missingRows: [],
    },
  },
});
const MATCHING: DocumentSeed = { contents: { de: { kind: "filled" } }, run: null };

function show({ stored = [], ...world }: Omit<BulkWorld, "stored"> & { stored?: string[] } = {}) {
  return renderBulkWorld(
    { ...world, stored: entriesOf(stored) },
    <BulkTranslationDashboard
      collection="pages"
      labels={LABELS}
      locales={CHOICES}
      defaultLocale="en"
    />
  );
}

async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: /^Translate( · \d+)?$/u }));
  return within(await screen.findByRole("dialog"));
}

const translateName = /^Translate · \d+$/u;
const spinnerOf = (button: HTMLElement) => {
  return button.querySelector('[class*="spinner"]');
};

async function ready(panel: ReturnType<typeof within>) {
  const button = await panel.findByRole("button", { name: translateName });
  await waitFor(() => expect(button.getAttribute("aria-disabled")).not.toBe("true"));
  return button;
}

const BASE = { target_lng: ["de", "fr", "es"], collection_slug: "pages", collection_id: ["3"] };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
  PAYLOAD.totalDocs = 3;
});

describe("the run bar of the collection panel", () => {
  it("has no 'Only what is behind' control and asks for only what is behind by default", async () => {
    const { enqueue } = show({ stored: ["3"] });
    const panel = await openPanel();

    expect(panel.queryByRole("checkbox", { name: /behind/u })).toBeNull();
    fireEvent.click(await ready(panel));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        ...BASE,
        filters: [{ kind: "rule", name: "stale" }],
      })
    );
  });

  it("translates the whole documents where the plugin cannot tell what is behind", async () => {
    const { enqueue } = show({
      stored: ["3"],
      abilities: { ...EVERY_ABILITY, staleness: false },
    });
    const panel = await openPanel();

    fireEvent.click(await ready(panel));

    await waitFor(() => expect(enqueue).toHaveBeenCalledWith(BASE));
  });

  it("holds the documents, the locales and the translations on one line, notes behind a Help", async () => {
    show({ stored: ["1", "3"] });
    const panel = await openPanel();

    const line = await panel.findByText("2 pages · 3 locales");
    expect(line.tagName).toBe("P");
    expect(panel.getByRole("button", { name: "Translate · 6" })).toBeTruthy();
    expect(panel.queryByText(/Only what is behind the original/u)).toBeNull();
    fireEvent.click(panel.getByRole("button", { name: "How a translation works" }));
    expect(
      await screen.findByText(/^Only what is behind the original is translated\./u)
    ).toBeTruthy();
  });

  it("keeps the drafts sentence in the footer, not in the bar", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();

    const note = panel.getByText("Saved as drafts — publish with Payload’s Publish.");
    const bar = (await panel.findByText("1 page · 3 locales")).closest("div")?.parentElement;
    expect(note.closest("footer")).not.toBeNull();
    expect(bar?.contains(note)).toBe(false);
  });

  it("puts the bar under the header, before the body, as the document panel does", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();

    const bar = (await panel.findByText("1 page · 3 locales")).closest("div")?.parentElement;
    const header = panel.getByRole("heading", { level: 2 }).closest("header");
    const footer = panel
      .getByText("Saved as drafts — publish with Payload’s Publish.")
      .closest("footer");
    expect(header?.compareDocumentPosition(bar as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(bar?.compareDocumentPosition(footer as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(footer?.contains(bar as Node)).toBe(false);
  });

  it("names a document already translating as skipped in the notes", async () => {
    show({
      stored: ["1", "3"],
      seeds: { "1": { contents: {}, run: { status: "queued", locales: ["de"] } } },
    });
    const panel = await openPanel();

    await panel.findByText("1 page · 3 locales");
    fireEvent.click(panel.getByRole("button", { name: "How a translation works" }));
    expect(
      await screen.findByText(/A document already queued or translating is skipped\./u)
    ).toBeTruthy();
  });

  it("is not operable, naming why, with no locale ticked", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();
    await ready(panel);

    for (const name of ["Deutsch", "Français", "Español"]) {
      fireEvent.click(panel.getByRole("checkbox", { name }));
    }

    const button = panel.getByRole("button", { name: /^Translate/u, description: "Tick a locale" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-disabled")).toBe("true");
  });

  it("is not operable above the limit, naming it", async () => {
    show({ stored: ["1", "2", "3"], most: 2 });
    const panel = await openPanel();

    const button = await panel.findByRole("button", {
      name: translateName,
      description: "Translate at most 2 documents at a time",
    });
    expect(button.getAttribute("aria-disabled")).toBe("true");
  });

  it("is not operable while the translations are read", async () => {
    const { repository } = show({ stored: ["3"] });
    vi.spyOn(repository, "getListState").mockReturnValue(new Promise(() => undefined));
    const panel = await openPanel();

    expect(
      await panel.findByRole("button", {
        name: /^Translate/u,
        description: "Reading the translations…",
      })
    ).toBeTruthy();
  });

  it("is not operable when the translations could not be read", async () => {
    const { repository } = show({ stored: ["3"] });
    vi.spyOn(repository, "getListState").mockRejectedValue(new Error("down"));
    const panel = await openPanel();

    expect(
      await panel.findByRole("button", {
        name: /^Translate/u,
        description: "The translations of some selected documents could not be read",
      })
    ).toBeTruthy();
  });

  it("is not operable while the documents the list shows are being added, and operable after", async () => {
    const { view } = show({ stored: ["1"] });
    const panel = await openPanel();
    await ready(panel);
    const release = view.holdNextMatching();

    fireEvent.click(panel.getByRole("button", { name: "Add all 3 the list shows" }));

    expect(
      await panel.findByRole("button", {
        name: translateName,
        description: "Adding the documents the list shows…",
      })
    ).toBeTruthy();
    expect(panel.getByText("Adding…")).toBeTruthy();
    const adding = panel.getByRole("button", { name: "Add all 3 the list shows" });
    await waitFor(() => expect(spinnerOf(adding)).not.toBeNull());
    release();
    await ready(panel);
  });

  it("does not add the documents the list shows while the translation is being queued", async () => {
    const { enqueue, view } = show({ stored: ["3"] });
    enqueue.mockReturnValueOnce(new Promise(() => undefined));
    const panel = await openPanel();
    fireEvent.click(await ready(panel));

    const addAll = await panel.findByRole("button", {
      name: "Add all 3 the list shows",
      description: "Translating the selected documents…",
    });
    fireEvent.click(addAll);
    const translating = panel.getByRole("button", { name: translateName });
    await waitFor(() => expect(spinnerOf(translating)).not.toBeNull());

    expect(addAll.getAttribute("aria-disabled")).toBe("true");
    expect(view.requests).toEqual([]);
  });

  it("takes no second press, and offers no rebuild, while the translation is being queued", async () => {
    const { enqueue } = show({ stored: ["3"] });
    enqueue.mockReturnValueOnce(new Promise(() => undefined));
    const panel = await openPanel();

    fireEvent.click(await ready(panel));

    const arrow = await panel.findByRole("button", { name: "More ways to translate" });
    await waitFor(() => expect(arrow.getAttribute("aria-disabled")).toBe("true"));
    fireEvent.click(arrow);
    expect(screen.queryByRole("button", { name: "Rebuild from the source…" })).toBeNull();
  });

  it("shows the server's refusal in the bar and keeps the selection", async () => {
    const { repository, selection } = show({ stored: ["1"] });
    const panel = await openPanel();
    const button = await ready(panel);
    await repository.enqueueList({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1"],
    });

    fireEvent.click(button);

    expect((await panel.findByRole("alert")).textContent).toContain("Already translating");
    expect(selection.read("pages")).toHaveLength(1);
  });
});

const rowOf = async (panel: ReturnType<typeof within>, title: string) =>
  (await panel.findByText(title)).closest("li") as HTMLElement;
const dotOf = (row: HTMLElement) => row.querySelector('[class*="indicator"]');

describe("a selected document that already has a live run", () => {
  it("shows an animated dot and Translating while a run is translating now", async () => {
    show({
      frozenList: true,
      stored: ["1", "3"],
      seeds: { "1": { contents: {}, run: { status: "running", locales: ["de"] } } },
    });
    const panel = await openPanel();

    const row = await rowOf(panel, "Summer festival");
    expect(within(row).getByText("Translating")).toBeTruthy();
    expect(dotOf(row)?.className).toContain("animated");
    expect(dotOf(row)?.className).toContain("blue-indicator");
    expect(row.textContent).not.toContain("queued or translating");
  });

  it("shows the same dot, still, and Queued while a run only waits", async () => {
    show({
      frozenList: true,
      stored: ["2", "3"],
      seeds: { "2": { contents: {}, run: { status: "queued", locales: ["de"] } } },
    });
    const panel = await openPanel();

    const row = await rowOf(panel, "Pricing");
    expect(within(row).getByText("Queued")).toBeTruthy();
    expect(dotOf(row)?.className).not.toContain("animated");
    expect(dotOf(row)?.className).toContain("ring-indicator");
  });

  it("keeps the skip in the row's accessible text, and leaves a document with no run plain", async () => {
    show({
      frozenList: true,
      stored: ["1", "2", "3"],
      seeds: {
        "1": { contents: {}, run: { status: "running", locales: ["de"] } },
        "2": { contents: {}, run: { status: "queued", locales: ["de"] } },
      },
    });
    const panel = await openPanel();

    expect((await rowOf(panel, "Summer festival")).textContent).toContain(
      "— skipped, already translating"
    );
    expect((await rowOf(panel, "Pricing")).textContent).toContain("— skipped, already queued");
    const plain = await rowOf(panel, "Contact");
    expect(plain.textContent).not.toContain("skipped");
    expect(dotOf(plain)).toBeNull();
  });
});

describe("the documents the bar translates", () => {
  it("queues the picked documents, skipping one with a live run, into the ticked locales", async () => {
    const { enqueue } = show({
      frozenList: true,
      stored: ["1", "2"],
      seeds: { "2": { contents: {}, run: { status: "queued", locales: ["de"] } } },
    });
    const panel = await openPanel();

    expect(await panel.findByText("Queued")).toBeTruthy();
    fireEvent.click(panel.getByRole("checkbox", { name: "Español" }));
    expect(await panel.findByText("1 page · 2 locales")).toBeTruthy();
    fireEvent.click(await ready(panel));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        target_lng: ["de", "fr"],
        collection_slug: "pages",
        collection_id: ["1"],
        filters: [{ kind: "rule", name: "stale" }],
      })
    );
  });

  it("drops a document removed from the selection", async () => {
    show({ stored: ["1", "3"] });
    const panel = await openPanel();
    expect(await panel.findByText("2 pages · 3 locales")).toBeTruthy();

    fireEvent.click(
      panel.getByRole("button", { name: "Remove Summer festival from the selection" })
    );

    expect(await panel.findByText("1 page · 3 locales")).toBeTruthy();
    expect(panel.queryByText("Summer festival")).toBeNull();
  });

  it("translates from the original, named as text, with no other source to choose", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();

    expect(panel.queryByRole("combobox")).toBeNull();
    expect(panel.getByText("From English")).toBeTruthy();
    expect(panel.queryByRole("checkbox", { name: "English" })).toBeNull();
  });
});

describe("rebuilding from the source", () => {
  async function chooseRebuild(panel: ReturnType<typeof within>) {
    await ready(panel);
    fireEvent.click(panel.getByRole("button", { name: "More ways to translate" }));
    fireEvent.click(await screen.findByRole("button", { name: "Rebuild from the source…" }));
    return within(await screen.findByRole("alertdialog"));
  }

  it("asks in the shared dialog over the panel, naming what is lost, without tucking the panel", async () => {
    show({ stored: ["1", "3"] });
    const panel = await openPanel();

    const dialog = await chooseRebuild(panel);

    expect(dialog.getByRole("heading", { name: "Rebuild 2 pages from English?" })).toBeTruthy();
    expect(dialog.getByText(/Edits made in the translations are lost\./u)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Show · /u })).toBeNull();
    expect(screen.getByRole("dialog").contains(screen.getByRole("alertdialog"))).toBe(true);
  });

  it("sends the rebuild alone, and nothing else, once confirmed", async () => {
    const { enqueue } = show({ stored: ["3"] });
    const panel = await openPanel();
    const dialog = await chooseRebuild(panel);

    fireEvent.click(dialog.getByRole("button", { name: "Rebuild 1 page" }));

    await waitFor(() => expect(enqueue).toHaveBeenCalledWith({ ...BASE, rebuild: true }));
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when the editor keeps the documents, and returns focus to the arrow", async () => {
    const { enqueue } = show({ stored: ["3"] });
    const panel = await openPanel();
    const dialog = await chooseRebuild(panel);

    fireEvent.click(dialog.getByRole("button", { name: "Keep" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(
      panel.getByRole("button", { name: "More ways to translate" })
    );
  });

  it("closes only the dialog on Escape", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();
    const dialog = await chooseRebuild(panel);

    fireEvent.keyDown(dialog.getByRole("button", { name: "Keep" }), { key: "Escape" });

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("is offered only while the panel is not tucked", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();
    await ready(panel);
    fireEvent.click(panel.getByRole("button", { name: "Move panel aside" }));

    await screen.findByRole("button", { name: "Show · 1 selected" });
    const arrow = panel.getByRole("button", { name: "More ways to translate" });

    expect(arrow.closest("[inert]")).not.toBeNull();
  });

  it("offers no rebuild while Translate cannot be pressed", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();
    await ready(panel);
    for (const name of ["Deutsch", "Français", "Español"]) {
      fireEvent.click(panel.getByRole("checkbox", { name }));
    }

    fireEvent.click(panel.getByRole("button", { name: "More ways to translate" }));

    const item = await screen.findByRole("button", { name: "Rebuild from the source…" });
    expect(item.getAttribute("aria-disabled")).toBe("true");
  });
});

describe("the answers for blocks that don't match", () => {
  it("offers the three answers, Keep chosen, with the tag and the consequence", async () => {
    show({ stored: ["3"], seeds: { "3": UNMATCHED(2) } });
    const panel = await openPanel();

    expect(await panel.findByText("2 Don't match")).toBeTruthy();
    const keep = panel.getByRole("radio", { name: "Keep them as they are" }) as HTMLInputElement;
    expect(keep.checked).toBe(true);
    expect(panel.getByRole("radio", { name: "Add after them" })).toBeTruthy();
    expect(panel.getByRole("radio", { name: "Replace them" })).toBeTruthy();
    expect(
      panel.getByText(
        "Such blocks are in 1 of 1 page. They stay as they are, and translation skips them."
      )
    ).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Example of the result" })).toBeNull();
  });

  it("says 'Doesn't match' for a single list", async () => {
    show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    const panel = await openPanel();

    expect(await panel.findByText("Doesn't match")).toBeTruthy();
    expect(panel.queryByText("2 Don't match")).toBeNull();
  });

  it("drops the old answers", async () => {
    show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    const panel = await openPanel();
    await panel.findByText("Doesn't match");

    expect(panel.queryByRole("radio", { name: "Skip them" })).toBeNull();
    expect(
      panel.queryByRole("radio", { name: /Add the original's blocks beside them/u })
    ).toBeNull();
    expect(panel.queryByRole("radio", { name: /Rebuild them from the source locale/u })).toBeNull();
  });

  it("sends no answer for Keep, append for Add after and replace for Replace", async () => {
    const { enqueue } = show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    const panel = await openPanel();
    await panel.findByText("Doesn't match");
    const withFilter = { ...BASE, filters: [{ kind: "rule", name: "stale" }] };

    fireEvent.click(await ready(panel));
    await waitFor(() => expect(enqueue).toHaveBeenLastCalledWith(withFilter));
    cleanup();
    sessionStorage.clear();
    const second = show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    const again = await openPanel();
    await again.findByText("Doesn't match");
    fireEvent.click(again.getByRole("radio", { name: "Add after them" }));
    fireEvent.click(await ready(again));
    await waitFor(() =>
      expect(second.enqueue).toHaveBeenLastCalledWith({ ...withFilter, unlinked_lists: "append" })
    );
    cleanup();
    sessionStorage.clear();
    const third = show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    const last = await openPanel();
    await last.findByText("Doesn't match");
    fireEvent.click(last.getByRole("radio", { name: "Replace them" }));
    fireEvent.click(await ready(last));
    await waitFor(() =>
      expect(third.enqueue).toHaveBeenLastCalledWith({ ...withFilter, unlinked_lists: "replace" })
    );
  });

  it("shows the consequence and an example behind an info icon for Add after and Replace", async () => {
    show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    const panel = await openPanel();
    await panel.findByText("Doesn't match");

    fireEvent.click(panel.getByRole("radio", { name: "Add after them" }));

    expect(
      panel.getByText(
        "Such blocks are in 1 of 1 page. The English blocks are translated and added after them. Expect repeats."
      )
    ).toBeTruthy();
    expect(panel.getByRole("button", { name: "Example of the result" })).toBeTruthy();
    fireEvent.click(panel.getByRole("radio", { name: "Replace them" }));
    expect(panel.getByText(/They are replaced by the translated English blocks\./u)).toBeTruthy();
  });

  it("counts the pages that have such blocks among the picked ones", async () => {
    show({
      stored: ["1", "2", "3"],
      seeds: { "1": MATCHING, "2": MATCHING, "3": UNMATCHED(1) },
    });
    const panel = await openPanel();

    expect(await panel.findByText(/Such blocks are in 1 of 3 pages\./u)).toBeTruthy();
  });

  it("is absent when no picked page has such blocks in a ticked locale", async () => {
    show({ stored: ["3"], seeds: { "3": UNMATCHED(2) } });
    const panel = await openPanel();
    await panel.findByText("2 Don't match");

    fireEvent.click(panel.getByRole("checkbox", { name: "Deutsch" }));

    await waitFor(() => expect(panel.queryByText("2 Don't match")).toBeNull());
    expect(panel.queryByRole("radio", { name: "Keep them as they are" })).toBeNull();
  });

  it("is absent, with no failure line, when every ticked locale is empty", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();
    await ready(panel);

    expect(panel.queryByRole("radio", { name: "Keep them as they are" })).toBeNull();
    expect(panel.queryByText(/Couldn.t check which pages have such blocks/u)).toBeNull();
  });

  it("says it could not check when a filled locale comes back with no count, and still translates", async () => {
    const { repository, enqueue } = show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    repository.unmatchedCountFails = true;
    const panel = await openPanel();

    expect(await panel.findByText("Couldn't check which pages have such blocks")).toBeTruthy();
    const keep = panel.getByRole("radio", { name: "Keep them as they are" }) as HTMLInputElement;
    expect(keep.checked).toBe(true);
    fireEvent.click(await ready(panel));

    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(1));
  });

  it("sends the answer the editor picked beside a check that could not be made", async () => {
    const { repository, enqueue } = show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    repository.unmatchedCountFails = true;
    const panel = await openPanel();
    await panel.findByText("Couldn't check which pages have such blocks");

    fireEvent.click(panel.getByRole("radio", { name: "Add after them" }));
    fireEvent.click(await ready(panel));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ unlinked_lists: "append" }))
    );
  });

  it("says it is checking while the counts are read", async () => {
    const { repository } = show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    vi.spyOn(repository, "getListState").mockReturnValue(new Promise(() => undefined));
    const panel = await openPanel();

    expect(await panel.findByText("Checking blocks…")).toBeTruthy();
  });

  it("does not send an answer chosen earlier once no document has such blocks", async () => {
    const { enqueue } = show({ stored: ["3"], seeds: { "3": UNMATCHED(1) } });
    const panel = await openPanel();
    await panel.findByText("Doesn't match");
    fireEvent.click(panel.getByRole("radio", { name: "Replace them" }));
    fireEvent.click(panel.getByRole("checkbox", { name: "Deutsch" }));
    await waitFor(() => expect(panel.queryByText("Doesn't match")).toBeNull());

    fireEvent.click(await ready(panel));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        target_lng: ["fr", "es"],
        collection_slug: "pages",
        collection_id: ["3"],
        filters: [{ kind: "rule", name: "stale" }],
      })
    );
  });
});

const rowsOf = (panel: ReturnType<typeof within>) => {
  return panel.getAllByRole("button", { name: /^Remove .* from the selection$/u });
};

describe("what happens to the selection after Translate", () => {
  it("keeps every document selected, naming how many were not queued", async () => {
    const { enqueue, selection } = show({ stored: ["1", "2", "3"] });
    enqueue.mockResolvedValueOnce({ success: true, queued: 1, refused: ["2"], busy: ["3"] });
    const panel = await openPanel();

    fireEvent.click(await ready(panel));

    expect(
      await panel.findByText(
        "2 pages not queued — already translating, or refused. They stay selected."
      )
    ).toBeTruthy();
    expect(selection.read("pages").map(({ id }) => id)).toEqual(["1", "2", "3"]);
    expect(rowsOf(panel)).toHaveLength(3);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("stays open with its rows and its selection when every document was queued", async () => {
    const { enqueue, selection } = show({ stored: ["1", "3"], holdsRuns: true });
    const panel = await openPanel();

    fireEvent.click(await ready(panel));

    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(1));
    expect(await panel.findAllByText("Queued")).toHaveLength(2);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(selection.read("pages").map(({ id }) => id)).toEqual(["1", "3"]);
    expect(rowsOf(panel)).toHaveLength(2);
  });

  it("clears nothing when the server fails", async () => {
    const { enqueue, selection } = show({ stored: ["1", "3"] });
    enqueue.mockRejectedValueOnce(new Error("The server is down"));
    const panel = await openPanel();

    fireEvent.click(await ready(panel));

    expect((await panel.findByRole("alert")).textContent).toContain("The server is down");
    expect(selection.read("pages")).toHaveLength(2);
  });

  it("keeps the documents selected after a rebuild too", async () => {
    const { selection } = show({ stored: ["3"], holdsRuns: true });
    const panel = await openPanel();
    await ready(panel);
    fireEvent.click(panel.getByRole("button", { name: "More ways to translate" }));
    fireEvent.click(await screen.findByRole("button", { name: "Rebuild from the source…" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Rebuild 1 page" })
    );

    expect(await panel.findByText("Queued")).toBeTruthy();
    expect(selection.read("pages").map(({ id }) => id)).toEqual(["3"]);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("says the same about a document that is up to date, since every row is still listed", async () => {
    const { enqueue } = show({ stored: ["1", "2"] });
    enqueue.mockResolvedValueOnce({
      success: true,
      queued: 0,
      refused: [],
      busy: ["2"],
      up_to_date: [{ collection_id: "1", target_lng: "de" }],
    });
    const panel = await openPanel();

    fireEvent.click(await ready(panel));

    expect(
      await panel.findByText(
        /1 page not queued — already translating, or refused\. It stays selected\./u
      )
    ).toBeTruthy();
    expect(panel.getByText(/1 up to date — not queued\./u)).toBeTruthy();
    expect(rowsOf(panel)).toHaveLength(2);
  });
});

describe("the rows after Translate", () => {
  const LAST = { collection: "pages", id: "3" } as const;

  it("moves a queued row to Translating and to Failed with its lines, without a reload", async () => {
    const { repository, client } = show({ stored: ["3"], holdsRuns: true });
    const panel = await openPanel();
    fireEvent.click(await ready(panel));

    const queued = await rowOf(panel, "Contact");
    await within(queued).findByText("Queued");
    expect(dotOf(queued)?.className).toContain("ring-indicator");
    expect(queued.textContent).not.toContain("skipped");
    expect(queued.textContent).toContain("— queued");

    repository.world.settle(LAST, "running");
    await client.invalidateQueries();
    await within(await rowOf(panel, "Contact")).findByText("Translating");
    expect(dotOf(await rowOf(panel, "Contact"))?.className).toContain("animated");

    repository.world.settle(LAST, "failed");
    await client.invalidateQueries();
    const failed = await rowOf(panel, "Contact");
    await within(failed).findByText("Failed");
    expect(dotOf(failed)?.className).toContain("red-indicator");
    expect(failed.textContent).toContain("de — ");
    expect(failed.textContent).toContain("fr — Not started: de failed first");
  });

  it("shows the lines of a failed document, one per locale, in the hint", async () => {
    show({
      stored: ["3"],
      seeds: { "3": { contents: {}, run: { status: "failed", locales: ["de", "fr"] } } },
    });
    const panel = await openPanel();

    const failed = await within(await rowOf(panel, "Contact")).findByText("Failed");

    const text = (await hintOf(failed)) ?? "";
    expect(text.split("\n")).toHaveLength(2);
    expect(text).toContain("fr — Not started: de failed first");
  });

  it("shows no mark and no Failed on a document with no run", async () => {
    show({ stored: ["3"] });
    const panel = await openPanel();

    const row = await rowOf(panel, "Contact");
    expect(row.textContent).not.toContain("Failed");
    expect(dotOf(row)).toBeNull();
  });

  it("sends a failed document again with the selection, and not the one already queued", async () => {
    const { enqueue } = show({
      stored: ["1", "2", "3"],
      seeds: {
        "1": { contents: {}, run: { status: "failed", locales: ["de"] } },
        "2": QUEUED,
      },
    });
    const panel = await openPanel();

    expect(await panel.findByText("2 pages · 3 locales")).toBeTruthy();
    fireEvent.click(await ready(panel));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ collection_id: ["1", "3"] }))
    );
  });

  it("blocks Translate, with a reason and no request, when every kept document is live", async () => {
    const { enqueue } = show({ stored: ["1", "2"], seeds: { "1": QUEUED, "2": QUEUED } });
    const panel = await openPanel();

    const button = await panel.findByRole("button", { name: /^Translate/u });
    await waitFor(() => expect(button.getAttribute("aria-disabled")).toBe("true"));
    expect(await panel.findByText("0 pages · 3 locales")).toBeTruthy();
    fireEvent.click(button);

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("counts only what is still to queue on the bar, and every kept document in the title", async () => {
    const { repository, client } = show({ stored: ["1", "2", "3"], holdsRuns: true });
    const panel = await openPanel();
    await panel.findByText("3 pages · 3 locales");

    await repository.enqueueList({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1", "2"],
    });
    await client.invalidateQueries();

    expect(await panel.findByText("1 page · 3 locales")).toBeTruthy();
    expect(panel.getByRole("heading", { level: 2 }).textContent).toContain("3 pages");
  });
});
