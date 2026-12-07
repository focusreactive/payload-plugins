// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  DocumentSeed,
  WorldRules,
} from "../../../../entities/translation/__tests__/stub-world/model/index.js";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index.js";
import type { Abilities } from "../../../../../types/wire/TranslateKitConfig.js";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture.js";
import { TranslationRepositoryProvider } from "../../../../entities/translation/index.js";
import { TranslateKitConfigProvider } from "../../../../shared/config/index.js";

const PAYLOAD = vi.hoisted(() => ({
  list: {
    data: {
      docs: [
        { id: 1, title: "Summer festival" },
        { id: 2, title: "Pricing" },
        { id: 3, title: "Contact" },
      ],
    },
    query: { search: "", where: { _status: { equals: "published" } } },
  },
  selection: { selected: [] as (string | number)[], selectAll: "none" },
}));

vi.mock("@payloadcms/ui", () => ({
  useListQuery: () => ({
    collectionSlug: "pages",
    data: PAYLOAD.list.data,
    query: PAYLOAD.list.query,
  }),
  useConfig: () => ({
    config: { routes: { api: "/api" } },
    getEntityConfig: () => ({ slug: "pages", admin: { useAsTitle: "title" } }),
  }),
  useSelection: () => ({
    count: PAYLOAD.selection.selected.length,
    selectedIDs: PAYLOAD.selection.selected,
    selectAll: PAYLOAD.selection.selectAll,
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

const BulkTranslationDashboard = (await import("../BulkTranslationDashboard.js")).default;

const LOCALES = { source: "en", targets: ["de", "fr", "es"] };
const CHOICES = [
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
];
const DOCUMENTS = ["1", "2", "3"].map((id) => ({ collection: "pages", id }));
const EVERY_ABILITY: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
};

const QUEUED: DocumentSeed = { contents: {}, run: { status: "queued", locales: ["de"] } };
const SEEDS: Readonly<Record<string, DocumentSeed>> = { "2": QUEUED };
const rulesOf = (seeds: Readonly<Record<string, DocumentSeed>>): WorldRules => ({
  ...SCENARIOS.empty,
  seed: ({ id }) => seeds[id] ?? { contents: {}, run: null },
});

function freezeFirstListRead(repository: InMemoryTranslationRepository): void {
  const read = repository.getListState.bind(repository);
  let first: ReturnType<typeof read> | undefined;
  vi.spyOn(repository, "getListState").mockImplementation((request) => {
    first ??= read(request);
    return first;
  });
}

function show({
  selected = [],
  abilities = EVERY_ABILITY,
  documents = DOCUMENTS,
  seeds = SEEDS,
  frozenList = false,
}: {
  selected?: (string | number)[];
  abilities?: Abilities;
  documents?: typeof DOCUMENTS;
  seeds?: Readonly<Record<string, DocumentSeed>>;
  frozenList?: boolean;
} = {}) {
  PAYLOAD.selection.selected = selected;
  const repository = new InMemoryTranslationRepository(documents, LOCALES, rulesOf(seeds));
  if (frozenList) freezeFirstListRead(repository);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <TranslateKitConfigProvider
      config={{
        basePath: "/translator",
        abilities,
        collections: { pages: { autoTranslate: null } },
      }}
    >
      <TranslationRepositoryProvider repository={repository}>
        <QueryClientProvider client={client}>
          <BulkTranslationDashboard collection="pages" locales={CHOICES} defaultLocale="en" />
        </QueryClientProvider>
      </TranslationRepositoryProvider>
    </TranslateKitConfigProvider>
  );
  return { repository, client, enqueue: vi.spyOn(repository, "enqueueList") };
}

async function openPanel(name: string) {
  fireEvent.click(await screen.findByRole("button", { name }));
  return within(await screen.findByRole("dialog"));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  PAYLOAD.selection.selectAll = "none";
});

describe("the collection panel", () => {
  it("counts the ticked rows and queues them, skipping one with a live run", async () => {
    const { enqueue } = show({ selected: [1, 2] });
    const panel = await openPanel("Translate · 2");

    expect(panel.getByRole("heading", { name: "Translate 2 documents" })).toBeTruthy();
    expect(await panel.findByText("queued or translating — skipped")).toBeTruthy();
    fireEvent.click(panel.getByRole("checkbox", { name: "Español" }));
    expect(
      panel.getByText(
        /2 translations will be queued — 1 document into 2 locales\. A document already/u
      )
    ).toBeTruthy();

    fireEvent.click(panel.getByRole("button", { name: "Translate" }));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        target_lng: ["de", "fr"],
        collection_slug: "pages",
        collection_id: ["1"],
      })
    );
  });

  it("translates from the original, named as text, with no other source to choose", async () => {
    show({ selected: [3] });
    const panel = await openPanel("Translate · 1");

    expect(panel.queryByRole("combobox")).toBeNull();
    expect(panel.getByText("From English")).toBeTruthy();
    expect(panel.queryByRole("checkbox", { name: "English" })).toBeNull();
  });

  it("drops a document removed from the selection", async () => {
    show({ selected: [1, 3] });
    const panel = await openPanel("Translate · 2");

    fireEvent.click(
      panel.getByRole("button", { name: "Remove Summer festival from the selection" })
    );

    expect(panel.getByRole("heading", { name: "Translate 1 document" })).toBeTruthy();
    expect(panel.queryByText("Summer festival")).toBeNull();
    expect(
      panel.getByText("3 translations will be queued — 1 document into 3 locales", { exact: false })
    ).toBeTruthy();
  });

  it("asks for only what is behind the source when that is ticked", async () => {
    const { enqueue } = show({ selected: [3] });
    const panel = await openPanel("Translate · 1");

    fireEvent.click(panel.getByRole("checkbox", { name: "Only what is behind the source" }));
    fireEvent.click(panel.getByRole("button", { name: "Translate" }));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ filters: [{ kind: "rule", name: "stale" }] })
      )
    );
  });

  it("offers neither Cancel queued nor the behind option without the abilities", async () => {
    show({ selected: [3], abilities: { ...EVERY_ABILITY, cancel: false, staleness: false } });

    expect(screen.queryByRole("button", { name: "Cancel queued" })).toBeNull();
    const panel = await openPanel("Translate · 1");
    expect(panel.queryByRole("checkbox", { name: "Only what is behind the source" })).toBeNull();
  });

  it("shows a busy answer as the error", async () => {
    const { repository } = show({ selected: [1] });
    const panel = await openPanel("Translate · 1");
    await repository.enqueueList({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1"],
    });

    fireEvent.click(panel.getByRole("button", { name: "Translate" }));

    expect((await panel.findByRole("alert")).textContent).toContain("Already translating");
  });
});

describe("with nothing ticked", () => {
  it("takes every document the view's query matches, and sends them by id", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ docs: [{ id: 1 }, { id: 3 }] })
    );
    vi.stubGlobal("fetch", fetch);
    const { enqueue } = show();
    const panel = await openPanel("Translate");

    fireEvent.click(await panel.findByRole("button", { name: "Continue with all 2" }));
    const url = new URL(String(fetch.mock.calls[0]?.[0]), "http://admin.test");
    expect(url.pathname).toBe("/api/pages");
    expect(JSON.parse(url.searchParams.get("where") ?? "")).toEqual(PAYLOAD.list.query.where);

    fireEvent.click(await panel.findByRole("button", { name: "Translate" }));
    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(expect.objectContaining({ collection_id: ["1", "3"] }))
    );
  });

  it("names the collection while it is still counting the view", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof globalThis.fetch>(() => new Promise(() => undefined))
    );
    show();
    const panel = await openPanel("Translate");

    expect(panel.getByText(/^Counting pages — the current search and filters/u)).toBeTruthy();
  });

  it("goes back to the list", async () => {
    show();
    const panel = await openPanel("Translate");

    fireEvent.click(panel.getByRole("button", { name: "Back to the list" }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the collection panel — lists with their own blocks in each locale", () => {
  const BASE = { target_lng: ["de", "fr", "es"], collection_slug: "pages", collection_id: ["3"] };

  it("sends no answer for lists without links unless the editor picks one", async () => {
    const { enqueue } = show({ selected: [3] });
    const panel = await openPanel("Translate · 1");

    expect((panel.getByRole("radio", { name: "Skip them" }) as HTMLInputElement).checked).toBe(
      true
    );
    fireEvent.click(panel.getByRole("button", { name: "Translate" }));

    await waitFor(() => expect(enqueue).toHaveBeenCalledWith(BASE));
  });

  it("adds the original's blocks beside a document's own when the editor picks that", async () => {
    const { enqueue } = show({ selected: [3] });
    const panel = await openPanel("Translate · 1");

    fireEvent.click(panel.getByRole("radio", { name: "Add the original's blocks beside them" }));
    fireEvent.click(panel.getByRole("button", { name: "Translate" }));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({ ...BASE, unlinked_lists: "append" })
    );
  });

  it("rebuilds every document from the source locale, over the behind option, once the editor confirms", async () => {
    const { enqueue } = show({ selected: [3] });
    const panel = await openPanel("Translate · 1");

    fireEvent.click(panel.getByRole("checkbox", { name: "Only what is behind the source" }));
    fireEvent.click(panel.getByRole("checkbox", { name: "Rebuild from the source locale" }));

    expect(panel.queryByRole("radio", { name: "Skip them" })).toBeNull();
    fireEvent.click(panel.getByRole("button", { name: "Translate" }));

    expect(
      panel.getByText("blocks that exist only in a target locale are removed", { exact: false })
    ).toBeTruthy();
    expect(enqueue).not.toHaveBeenCalled();
    fireEvent.click(panel.getByRole("button", { name: "Confirm: rebuild" }));

    await waitFor(() => expect(enqueue).toHaveBeenCalledWith({ ...BASE, rebuild: true }));
  });

  it("sends nothing when the editor keeps the documents as they are", async () => {
    const { enqueue } = show({ selected: [3] });
    const panel = await openPanel("Translate · 1");

    fireEvent.click(panel.getByRole("checkbox", { name: "Rebuild from the source locale" }));
    fireEvent.click(panel.getByRole("button", { name: "Translate" }));
    fireEvent.click(panel.getByRole("button", { name: "Keep" }));

    expect(panel.queryByRole("button", { name: "Confirm: rebuild" })).toBeNull();
    expect(panel.getByRole("button", { name: "Translate" })).toBeTruthy();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("asks before rebuilding the documents whose blocks have no links", async () => {
    const { enqueue } = show({ selected: [3] });
    const panel = await openPanel("Translate · 1");

    fireEvent.click(panel.getByRole("radio", { name: "Rebuild them from the source locale" }));
    fireEvent.click(panel.getByRole("button", { name: "Translate" }));

    expect(
      panel.getByText("whose blocks have no links are rebuilt from the source locale", {
        exact: false,
      })
    ).toBeTruthy();
    expect(enqueue).not.toHaveBeenCalled();
    fireEvent.click(panel.getByRole("button", { name: "Confirm: rebuild" }));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({ ...BASE, unlinked_lists: "rebuild" })
    );
  });
});

describe("Cancel queued", () => {
  const SEVEN = ["1", "2", "3", "4", "5", "6", "7"].map((id) => ({ collection: "pages", id }));
  const SIX_LIVE = Object.fromEntries(["1", "2", "3", "4", "5", "6"].map((id) => [id, QUEUED]));
  const VIEW = [1, 2, 3, 4, 7];

  const viewAnswers = (ids: readonly number[]) => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ docs: ids.map((id) => ({ id })) })
    );
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("stops at once the live runs of the ticked rows, and only those", async () => {
    const { repository } = show({ selected: [1, 2, 3], seeds: { "1": QUEUED, "2": QUEUED } });
    const cancel = vi.spyOn(repository, "cancel");

    fireEvent.click(await screen.findByRole("button", { name: "Cancel 2 queued" }));

    await waitFor(() =>
      expect(cancel).toHaveBeenCalledWith({ collection: "pages", ids: ["1", "2"] })
    );
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is disabled, with the reason, when no ticked row is live", async () => {
    const { repository } = show({ selected: [1] });
    const cancel = vi.spyOn(repository, "cancel");

    const button = await screen.findByRole("button", {
      name: "Cancel queued",
      description: "None of the ticked documents has a queued or running run.",
    });
    fireEvent.click(button);

    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(cancel).not.toHaveBeenCalled();
  });

  it("with nothing ticked, names the view's live runs and stops them only once confirmed", async () => {
    viewAnswers(VIEW);
    const { repository } = show({ documents: SEVEN, seeds: SIX_LIVE });
    const cancel = vi.spyOn(repository, "cancel");

    const button = await screen.findByRole("button", { name: "Cancel queued" });
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    fireEvent.click(button);
    const step = within(await screen.findByRole("dialog", { name: "Cancel queued runs in pages" }));

    expect(
      await step.findByText(/^4 runs, queued or running, in this view of pages/u)
    ).toBeTruthy();
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(step.getByRole("button", { name: "Stop 4 runs" }));

    await waitFor(() =>
      expect(cancel).toHaveBeenCalledWith({ collection: "pages", ids: ["1", "2", "3", "4"] })
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("with every row ticked across pages, takes the whole view through the same step", async () => {
    viewAnswers(VIEW);
    PAYLOAD.selection.selectAll = "allAvailable";
    const { repository } = show({ selected: [1, 2, 3], documents: SEVEN, seeds: SIX_LIVE });
    const cancel = vi.spyOn(repository, "cancel");

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued" }));
    const step = within(await screen.findByRole("dialog"));

    expect(step.getByText("Every row is ticked, across all pages.")).toBeTruthy();
    expect(step.queryByRole("heading", { name: "Pick them in the list" })).toBeNull();
    fireEvent.click(await step.findByRole("button", { name: "Stop 4 runs" }));

    await waitFor(() =>
      expect(cancel).toHaveBeenCalledWith({ collection: "pages", ids: ["1", "2", "3", "4"] })
    );
  });

  it("is not shown while nothing in the collection is live, and appears once a run is queued", async () => {
    const { repository, client } = show({ seeds: {} });

    expect(await screen.findByRole("button", { name: "Translate" })).toBeTruthy();
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(screen.queryByRole("button", { name: /^Cancel/u })).toBeNull();

    await repository.enqueueList({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["3"],
    });
    await client.invalidateQueries();

    expect(await screen.findByRole("button", { name: "Cancel queued" })).toBeTruthy();
  });

  it("keeps the open step, at nothing to stop, when every run settles before the confirm", async () => {
    viewAnswers(VIEW);
    const { repository, client } = show({ documents: SEVEN, seeds: SIX_LIVE });
    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued" }));
    const step = within(await screen.findByRole("dialog"));
    expect(await step.findByRole("button", { name: "Stop 4 runs" })).toBeTruthy();

    await repository.cancel({ collection: "pages", ids: ["1", "2", "3", "4", "5", "6"] });
    await client.invalidateQueries();

    expect(await step.findByText(/^Nothing queued or running in this view/u)).toBeTruthy();
    fireEvent.click(step.getByRole("button", { name: "Close panel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel queued" })).toBeNull();
  });

  it("says how many documents the server refused to stop, and no success", async () => {
    const { repository } = show({ selected: [2], frozenList: true });
    vi.spyOn(repository, "cancel").mockResolvedValue({ refused: ["2"] });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel 1 queued" }));

    expect((await screen.findByRole("status")).textContent).toBe(
      "1 document not stopped: you may not cancel runs another user queued."
    );
  });

  it("offers no confirm when the view cannot be counted, and Try again", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof globalThis.fetch>(async () => Response.json({}, { status: 500 }))
    );
    show({ documents: SEVEN, seeds: SIX_LIVE });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued" }));
    const step = within(await screen.findByRole("dialog"));

    expect(await step.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(step.queryByRole("button", { name: /^Stop/u })).toBeNull();
  });

  it("offers no confirm when the collection read fails while the step is open", async () => {
    viewAnswers(VIEW);
    const { repository, client } = show({ documents: SEVEN, seeds: SIX_LIVE });
    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued" }));
    const step = within(await screen.findByRole("dialog"));
    expect(await step.findByRole("button", { name: "Stop 4 runs" })).toBeTruthy();

    vi.spyOn(repository, "getCollectionStatus").mockRejectedValue(new Error("down"));
    await client.invalidateQueries();

    expect(await step.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(step.queryByRole("button", { name: /^Stop/u })).toBeNull();
  });

  it("shows the server's message when the cancel fails, and keeps the count", async () => {
    const { repository } = show({ selected: [2], frozenList: true });
    vi.spyOn(repository, "cancel").mockRejectedValue(new Error("The runner is unreachable."));

    fireEvent.click(await screen.findByRole("button", { name: "Cancel 1 queued" }));

    expect((await screen.findByRole("alert")).textContent).toBe("The runner is unreachable.");
    expect(await screen.findByRole("button", { name: "Cancel 1 queued" })).toBeTruthy();
  });
});
