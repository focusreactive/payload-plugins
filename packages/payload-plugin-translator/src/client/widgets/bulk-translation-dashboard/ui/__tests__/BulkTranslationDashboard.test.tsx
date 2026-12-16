// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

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
  selection: { selected: [] as (string | number)[], selectAll: "none", totalDocs: 3 },
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock("@payloadcms/ui", async () => ({
  Tooltip: (await import("./payloadTooltip.mock")).Tooltip,
  useListQuery: () => ({
    collectionSlug: "pages",
    data: PAYLOAD.list.data,
    query: PAYLOAD.list.query,
    isGroupingBy: false,
  }),
  useListDrawerContext: () => ({}),
  useConfig: () => ({
    config: { routes: { api: "/api" } },
    getEntityConfig: () => ({ slug: "pages", admin: { useAsTitle: "title" } }),
  }),
  useSelection: () => ({
    count: PAYLOAD.selection.selected.length,
    selectedIDs: PAYLOAD.selection.selected,
    selectAll: PAYLOAD.selection.selectAll,
    totalDocs: PAYLOAD.selection.totalDocs,
  }),
  useLocale: () => ({ code: "en" }),
  toast: PAYLOAD.toast,
}));
vi.mock("@payloadcms/ui/providers/Selection", () => ({
  SelectAllStatus: {
    AllAvailable: "allAvailable",
    AllInPage: "allInPage",
    None: "none",
    Some: "some",
  },
}));

const BulkTranslationDashboard = (await import("../BulkTranslationDashboard")).default;

type ShowOptions = Omit<BulkWorld, "stored"> & {
  tickedInList?: (string | number)[];
  panelSelectionIds?: readonly string[];
};

function show({
  tickedInList = [],
  panelSelectionIds = [],
  seeds = { "2": QUEUED },
  ...world
}: ShowOptions = {}) {
  PAYLOAD.selection.selected = tickedInList;
  return renderBulkWorld(
    { ...world, seeds, stored: entriesOf(panelSelectionIds) },
    <BulkTranslationDashboard
      collection="pages"
      labels={LABELS}
      locales={CHOICES}
      defaultLocale="en"
    />
  );
}

async function stopThroughStep(cancelName: string, stopName: string) {
  fireEvent.click(await screen.findByRole("button", { name: cancelName }));
  const step = within(await screen.findByRole("dialog"));
  fireEvent.click(await step.findByRole("button", { name: stopName }));
}

afterEach(() => {
  cleanup();
  Object.values(PAYLOAD.toast).forEach((fn) => fn.mockClear());
  vi.unstubAllGlobals();
  PAYLOAD.selection.selectAll = "none";
});

describe("Cancel queued", () => {
  it("is not offered without the cancel ability", () => {
    show({ panelSelectionIds: ["3"], abilities: { ...EVERY_ABILITY, cancel: false } });

    expect(screen.queryByRole("button", { name: /^Cancel/u })).toBeNull();
  });

  const SEVEN = ["1", "2", "3", "4", "5", "6", "7"].map((id) => ({
    kind: "collection" as const,
    collection: "pages",
    id,
  }));
  const SIX_LIVE = Object.fromEntries(["1", "2", "3", "4", "5", "6"].map((id) => [id, QUEUED]));
  const VIEW = ["1", "2", "3", "4", "7"];

  it("with rows ticked, still names the whole collection and stops the view's runs once confirmed", async () => {
    const { repository } = show({ tickedInList: [1], seeds: { "1": QUEUED, "2": QUEUED } });
    const cancel = vi.spyOn(repository, "cancel");

    const button = await screen.findByRole("button", { name: "Cancel queued and running (2)" });
    expect(button.getAttribute("aria-disabled")).not.toBe("true");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    fireEvent.click(button);
    const step = within(await screen.findByRole("dialog"));
    expect(step.queryByRole("heading", { name: "Pick them in the list" })).toBeNull();
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(await step.findByRole("button", { name: "Stop 2 runs" }));

    await waitFor(() =>
      expect(cancel).toHaveBeenCalledWith({ collection: "pages", ids: ["1", "2"] })
    );
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("stays enabled when none of the ticked rows is live", async () => {
    show({ tickedInList: [1] });

    const button = await screen.findByRole("button", { name: "Cancel queued and running (1)" });

    expect(button.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.click(button);
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("with nothing ticked, names the view's live runs and stops them only once confirmed", async () => {
    const { repository } = show({ documents: SEVEN, seeds: SIX_LIVE, viewIds: VIEW });
    const cancel = vi.spyOn(repository, "cancel");

    const button = await screen.findByRole("button", { name: "Cancel queued and running (6)" });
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

  it("with every row ticked across pages, takes the view through the same step", async () => {
    PAYLOAD.selection.selectAll = "allAvailable";
    const { repository } = show({
      tickedInList: [1, 2, 3],
      documents: SEVEN,
      seeds: SIX_LIVE,
      viewIds: VIEW,
    });
    const cancel = vi.spyOn(repository, "cancel");

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (6)" }));
    const step = within(await screen.findByRole("dialog"));

    expect(step.queryByRole("heading", { name: "Pick them in the list" })).toBeNull();
    fireEvent.click(await step.findByRole("button", { name: "Stop 4 runs" }));

    await waitFor(() =>
      expect(cancel).toHaveBeenCalledWith({ collection: "pages", ids: ["1", "2", "3", "4"] })
    );
  });

  it("reads the view narrowed to the live documents, beside the list's own filter", async () => {
    const { view } = show({ documents: SEVEN, seeds: SIX_LIVE, viewIds: VIEW });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (6)" }));
    const step = within(await screen.findByRole("dialog"));
    await step.findByRole("button", { name: "Stop 4 runs" });

    expect(view.requests.at(-1)?.query.where).toEqual({
      and: [PAYLOAD.list.query.where, { id: { in: ["1", "2", "3", "4", "5", "6"] } }],
    });
  });

  it("refuses before confirming when the view holds more runs than one cancel takes", async () => {
    show({ documents: SEVEN, seeds: SIX_LIVE, viewIds: VIEW, most: 3 });

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (6)" }));
    const step = within(await screen.findByRole("dialog"));

    expect((await step.findByRole("alert")).textContent).toBe(
      "4 runs are queued or running in this view; a cancel takes at most 3 at a time — narrow the filter."
    );
    expect(step.queryByRole("button", { name: /^Stop/u })).toBeNull();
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

    expect(
      await screen.findByRole("button", { name: "Cancel queued and running (1)" })
    ).toBeTruthy();
  });

  it("keeps the open step, at nothing to stop, when every run settles before the confirm", async () => {
    const { repository, client, view } = show({ documents: SEVEN, seeds: SIX_LIVE, viewIds: VIEW });
    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (6)" }));
    const step = within(await screen.findByRole("dialog"));
    expect(await step.findByRole("button", { name: "Stop 4 runs" })).toBeTruthy();

    await repository.cancel({ collection: "pages", ids: ["1", "2", "3", "4", "5", "6"] });
    await client.invalidateQueries();

    expect(await step.findByText(/^Nothing queued or running in this view/u)).toBeTruthy();
    expect(
      view.requests.filter(({ query }) => JSON.stringify(query.where).includes('"in":[]'))
    ).toEqual([]);
    fireEvent.click(step.getByRole("button", { name: "Close panel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Cancel/u })).toBeNull();
  });

  it("says how many documents were stopped when the server refused none", async () => {
    const { repository } = show({ seeds: { "1": QUEUED, "2": QUEUED } });
    vi.spyOn(repository, "cancel").mockResolvedValue({ refused: [] });

    await stopThroughStep("Cancel queued and running (2)", "Stop 2 runs");

    await waitFor(() => expect(PAYLOAD.toast.success).toHaveBeenCalledWith("2 documents stopped."));
    expect(PAYLOAD.toast.warning).not.toHaveBeenCalled();
    expect(PAYLOAD.toast.error).not.toHaveBeenCalled();
  });

  it("warns with the stopped count and the refusal when the server refused some", async () => {
    const { repository } = show({ seeds: { "1": QUEUED, "2": QUEUED } });
    vi.spyOn(repository, "cancel").mockResolvedValue({ refused: ["2"] });

    await stopThroughStep("Cancel queued and running (2)", "Stop 2 runs");

    await waitFor(() =>
      expect(PAYLOAD.toast.warning).toHaveBeenCalledWith(
        "1 document stopped. 1 document not stopped: you may not cancel runs another user queued."
      )
    );
    expect(PAYLOAD.toast.success).not.toHaveBeenCalled();
    expect(PAYLOAD.toast.error).not.toHaveBeenCalled();
  });

  it("errors with the refusal when the server refused every document", async () => {
    const { repository } = show();
    vi.spyOn(repository, "cancel").mockResolvedValue({ refused: ["2"] });

    await stopThroughStep("Cancel queued and running (1)", "Stop 1 run");

    await waitFor(() =>
      expect(PAYLOAD.toast.error).toHaveBeenCalledWith(
        "1 document not stopped: you may not cancel runs another user queued."
      )
    );
    expect(PAYLOAD.toast.error).toHaveBeenCalledTimes(1);
    expect(PAYLOAD.toast.success).not.toHaveBeenCalled();
    expect(PAYLOAD.toast.warning).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("offers no confirm when the view cannot be counted, and Try again", async () => {
    const { view } = show({ documents: SEVEN, seeds: SIX_LIVE, viewIds: VIEW });
    view.failNextMatching(new Error("down"));

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (6)" }));
    const step = within(await screen.findByRole("dialog"));

    expect(await step.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(step.queryByRole("button", { name: /^Stop/u })).toBeNull();
  });

  it("offers no confirm when the collection read fails while the step is open", async () => {
    const { repository, client } = show({ documents: SEVEN, seeds: SIX_LIVE, viewIds: VIEW });
    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (6)" }));
    const step = within(await screen.findByRole("dialog"));
    expect(await step.findByRole("button", { name: "Stop 4 runs" })).toBeTruthy();

    vi.spyOn(repository, "getCollectionStatus").mockRejectedValue(new Error("down"));
    await client.invalidateQueries();

    expect(await step.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(step.queryByRole("button", { name: /^Stop/u })).toBeNull();
  });

  it("shows the server's message when the cancel fails, and keeps the count", async () => {
    const { repository } = show();
    vi.spyOn(repository, "cancel").mockRejectedValue(new Error("The runner is unreachable."));

    await stopThroughStep("Cancel queued and running (1)", "Stop 1 run");

    await waitFor(() =>
      expect(PAYLOAD.toast.error).toHaveBeenCalledWith("The runner is unreachable.")
    );
    expect(PAYLOAD.toast.error).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      await screen.findByRole("button", { name: "Cancel queued and running (1)" })
    ).toBeTruthy();
  });
});
