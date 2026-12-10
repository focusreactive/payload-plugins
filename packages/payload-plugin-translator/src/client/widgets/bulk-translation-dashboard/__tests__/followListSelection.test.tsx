// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Abilities } from "../../../../types/wire/TranslateKitConfig.js";
import { InMemoryBulkSelectionRepository } from "../../../entities/bulk-selection/__tests__/InMemoryBulkSelectionRepository.fixture.js";
import {
  BulkSelectionProvider,
  useBulkSelectionWrites,
} from "../../../entities/bulk-selection/index.js";
import { InMemoryCollectionDocumentsRepository } from "../../../entities/collection-documents/__tests__/InMemoryCollectionDocumentsRepository.fixture.js";
import type { CollectionDocumentsRepository } from "../../../entities/collection-documents/model/CollectionDocumentsRepository.interface.js";
import { CollectionDocumentsProvider } from "../../../entities/collection-documents/index.js";
import { translationKeys } from "../../../entities/translation/queries/translationKeys.js";
import { REQUEST_TIMEOUT_MS } from "../../../shared/api/createRequest.js";
import { TranslateKitConfigProvider } from "../../../shared/config/index.js";

type Doc = { id: number; title: string; _isLocked?: boolean; _userEditing?: { id: number } };

const LIST = vi.hoisted(() => ({
  query: {} as object,
  docs: [] as Doc[],
  totalDocs: 0,
  grouping: false,
}));

vi.mock("@payloadcms/ui/providers/Auth", () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock("@payloadcms/ui/providers/ListQuery", () => ({
  useListQuery: () => ({ query: LIST.query }),
}));
vi.mock("@payloadcms/ui/providers/Locale", () => ({ useLocale: () => ({ code: "de" }) }));
vi.mock("next/navigation.js", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@payloadcms/ui", async () => {
  const selection = await import("@payloadcms/ui/providers/Selection");
  return {
    useSelection: selection.useSelection,
    useListQuery: () => ({
      collectionSlug: "pages",
      data: { docs: LIST.docs },
      query: LIST.query,
      isGroupingBy: LIST.grouping,
    }),
    useLocale: () => ({ code: "de" }),
    useConfig: () => ({ getEntityConfig: () => ({ admin: { useAsTitle: "title" } }) }),
  };
});

const { SelectionProvider } = await import("@payloadcms/ui/providers/Selection");
const { useSelection } = await import("@payloadcms/ui");
const { useFollowEditorTicks } = await import("../ui/useFollowEditorTicks.js");
const { useFreezeView } = await import("../ui/useFreezeView.js");
const { overLimitLine } = await import("../model/overLimitLine.js");

const ABILITIES: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
  listState: true,
};
const LIMIT = 500;
const WHOLE_VIEW = Array.from({ length: 40 }, (_, index) => ({
  id: String(index + 1),
  title: `Doc ${index + 1}`,
}));

type Api = {
  selection: ReturnType<typeof useSelection>;
  writes: ReturnType<typeof useBulkSelectionWrites>;
  freeze: ReturnType<typeof useFreezeView>;
};
const api: { current: Api | null } = { current: null };
const live = (): Api => {
  if (api.current === null) throw new Error("the harness has not rendered");
  return api.current;
};

function Follower({ enabled }: { enabled: boolean }) {
  const freeze = useFreezeView("pages");
  useFollowEditorTicks({ collection: "pages", enabled, freeze });
  const selection = useSelection();
  const writes = useBulkSelectionWrites("pages");
  api.current = { selection, writes, freeze };
  return (
    <output
      data-line={
        overLimitLine({
          selectAll: selection.selectAll ?? "none",
          totalDocs: selection.totalDocs,
          limit: LIMIT,
        }) ?? ""
      }
    />
  );
}

type TreeProps = {
  client: QueryClient;
  selectionStore: InMemoryBulkSelectionRepository;
  userId: string | null;
  documents: CollectionDocumentsRepository;
  enabled?: boolean;
};

function Tree({ client, selectionStore, userId, documents, enabled = true }: TreeProps): ReactNode {
  return (
    <TranslateKitConfigProvider
      config={{
        basePath: "/translator",
        maxDocumentsPerRequest: LIMIT,
        rights: { translate: true, manageJobs: true },
        abilities: ABILITIES,
        collections: {},
        globals: {},
      }}
    >
      <QueryClientProvider client={client}>
        <BulkSelectionProvider repository={selectionStore} userId={userId}>
          <CollectionDocumentsProvider repository={documents}>
            <SelectionProvider docs={LIST.docs} totalDocs={LIST.totalDocs}>
              <Follower enabled={enabled} />
            </SelectionProvider>
          </CollectionDocumentsProvider>
        </BulkSelectionProvider>
      </QueryClientProvider>
    </TranslateKitConfigProvider>
  );
}

const rowsOf = (from: number, to: number): Doc[] =>
  Array.from({ length: to - from + 1 }, (_, index) => ({
    id: from + index,
    title: `Doc ${from + index}`,
  }));

const idsOf = (store: InMemoryBulkSelectionRepository) => store.read("pages").map(({ id }) => id);

function setUp(options: { totalDocs?: number; docs?: Doc[]; limit?: number } = {}) {
  LIST.query = { page: 1 };
  LIST.docs = options.docs ?? rowsOf(1, 10);
  LIST.totalDocs = options.totalDocs ?? 40;
  LIST.grouping = false;
  const selectionStore = new InMemoryBulkSelectionRepository("u7");
  const documents = new InMemoryCollectionDocumentsRepository(
    { pages: WHOLE_VIEW },
    options.limit ?? LIMIT
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props: TreeProps = { client, selectionStore, userId: "u7", documents };
  const view = render(<Tree {...props} />);
  const show = (next: Partial<TreeProps> = {}) => view.rerender(<Tree {...props} {...next} />);
  const toNewView = (query: object, docs: Doc[], totalDocs = LIST.totalDocs) => {
    LIST.query = query;
    LIST.docs = docs;
    LIST.totalDocs = totalDocs;
    act(() => show());
  };
  return { selectionStore, documents, show, toNewView, props, view };
}

const tick = async (id: number) => {
  await act(async () => live().selection.setSelection(id));
};
const selectAll = async () => {
  await act(async () => live().selection.toggleAll(true));
};
const clearAll = async () => {
  await act(async () => live().selection.toggleAll(false));
};
const removeInPanel = async (ids: string[]) => {
  await act(async () => live().writes.remove(ids));
};

beforeEach(() => {
  api.current = null;
});
afterEach(cleanup);

describe("following the editor's ticks in Payload's list", () => {
  it("adds a ticked row with its title and removes it when the editor unticks it on the same page", async () => {
    const { selectionStore } = setUp();

    await tick(1);
    await tick(2);
    expect(selectionStore.read("pages")).toEqual([
      { id: "1", title: "Doc 1" },
      { id: "2", title: "Doc 2" },
    ]);

    await tick(1);
    expect(idsOf(selectionStore)).toEqual(["2"]);
  });

  it("keeps the selection when a page, search, filter or sort changes and Payload clears its ticks", async () => {
    const { selectionStore, toNewView } = setUp();
    await tick(1);
    await tick(2);

    toNewView({ page: 2 }, rowsOf(11, 20));

    expect(idsOf(selectionStore)).toEqual(["1", "2"]);
    expect(live().selection.selectedIDs).toEqual([]);
  });

  it("keeps the selection when the new query object has the same content", async () => {
    const { selectionStore, toNewView } = setUp();
    await tick(1);

    toNewView({ page: 1 }, rowsOf(1, 10));

    expect(idsOf(selectionStore)).toEqual(["1"]);
    expect(live().selection.selectedIDs).toEqual([]);
  });

  it("removes a row the editor unticks after a view change and a tick on it", async () => {
    const { selectionStore, toNewView } = setUp();
    await tick(1);
    toNewView({ page: 2 }, rowsOf(11, 20));
    await tick(11);
    expect(idsOf(selectionStore)).toEqual(["1", "11"]);

    await tick(11);
    expect(idsOf(selectionStore)).toEqual(["1"]);
  });

  it("leaves the row ticked when the document is removed in the panel, and a page change does not add it again", async () => {
    const { selectionStore, toNewView } = setUp();
    await tick(1);
    await tick(2);

    await removeInPanel(["1"]);

    expect(idsOf(selectionStore)).toEqual(["2"]);
    expect(live().selection.selectedIDs).toEqual([1, 2]);
    toNewView({ page: 2 }, rowsOf(11, 20));
    expect(idsOf(selectionStore)).toEqual(["2"]);
  });

  it("holds a selection that spans two pages and lists it again on returning to the first", async () => {
    const { selectionStore, toNewView } = setUp();
    await tick(1);
    toNewView({ page: 2 }, rowsOf(11, 20));
    await tick(11);

    toNewView({ page: 1 }, rowsOf(1, 10));

    expect(idsOf(selectionStore)).toEqual(["1", "11"]);
  });

  it("does not follow the list when it is off", async () => {
    const { selectionStore } = setUp();
    LIST.grouping = true;
    cleanup();
    const view = render(
      <Tree
        client={new QueryClient()}
        selectionStore={selectionStore}
        userId="u7"
        documents={new InMemoryCollectionDocumentsRepository({ pages: [] }, LIMIT)}
        enabled={false}
      />
    );

    await tick(1);

    expect(idsOf(selectionStore)).toEqual([]);
    view.unmount();
  });
});

describe("'select all' freezes what the list shows", () => {
  it("puts every matching id into the selection, and a later view change does not alter it", async () => {
    const { selectionStore, toNewView } = setUp();

    await selectAll();
    await waitFor(() => expect(selectionStore.read("pages")).toHaveLength(40));

    toNewView({ page: 2 }, rowsOf(11, 20));
    expect(selectionStore.read("pages")).toHaveLength(40);
  });

  it("sends the captured view and the content locale", async () => {
    const { documents, toNewView } = setUp();
    LIST.query = { page: 1, search: "cat" };
    toNewView(LIST.query, rowsOf(1, 10));

    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));

    expect(documents.requests[0]?.query).toMatchObject({ search: "cat", locale: "de" });
  });

  it("adds nothing from a read the editor withdrew by unticking before it answered, and re-ticking starts a second", async () => {
    const { selectionStore, documents } = setUp();
    const release = documents.holdNextMatching();

    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));
    await clearAll();
    release();
    await act(async () => {
      await Promise.resolve();
    });
    expect(idsOf(selectionStore)).toEqual([]);

    await selectAll();
    await waitFor(() => expect(selectionStore.read("pages")).toHaveLength(40));
    expect(documents.requests).toHaveLength(2);
  });

  it("adds nothing when the editor withdrew the freeze and the answer arrived all the same", async () => {
    const { selectionStore, documents, show } = setUp();
    const release = documents.holdNextMatching();
    const deaf = {
      matching: (request: Parameters<typeof documents.matching>[0]) =>
        documents.matching({ ...request, signal: undefined }),
      titles: documents.titles.bind(documents),
    };
    await act(async () => show({ documents: deaf as typeof documents }));

    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));
    await clearAll();
    release();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(idsOf(selectionStore)).toEqual([]);
  });

  it("withdraws only the freeze started from the current view", async () => {
    const { selectionStore, documents, toNewView } = setUp();
    const releaseFirst = documents.holdNextMatching();
    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));
    toNewView({ page: 2 }, rowsOf(11, 20));
    const releaseSecond = documents.holdNextMatching();
    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(2));

    await clearAll();
    releaseSecond();
    releaseFirst();

    await waitFor(() => expect(selectionStore.read("pages")).toHaveLength(40));
  });

  it("keeps a freeze across a page change during its read, and Payload's reset is not an untick", async () => {
    const { selectionStore, documents, toNewView } = setUp();
    const release = documents.holdNextMatching();
    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));

    toNewView({ page: 2 }, rowsOf(11, 20));
    expect(live().selection.selectedIDs).toEqual([]);
    release();

    await waitFor(() => expect(selectionStore.read("pages")).toHaveLength(40));
  });

  it("keeps the freeze when every row on the page is locked and the page then changes", async () => {
    const locked = rowsOf(1, 10).map((doc) => ({
      ...doc,
      _isLocked: true,
      _userEditing: { id: 99 },
    }));
    const { selectionStore, documents, toNewView } = setUp({ docs: locked });
    const release = documents.holdNextMatching();

    await selectAll();
    expect(live().selection.selectAll).toBe("allAvailable");
    expect(live().selection.selectedIDs).toEqual([]);
    await waitFor(() => expect(documents.requests).toHaveLength(1));
    toNewView({ page: 2 }, rowsOf(11, 20));
    release();

    await waitFor(() => expect(selectionStore.read("pages")).toHaveLength(40));
  });

  it("starts no read while a translation is being queued, and the next select-all starts one", async () => {
    const { documents, props } = setUp();
    const gate = { open: () => undefined as void };
    const held = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    const queueing = props.client
      .getMutationCache()
      .build(props.client, {
        mutationKey: translationKeys.enqueueList,
        mutationFn: () => held,
      })
      .execute(undefined);
    await waitFor(() => expect(props.client.isMutating()).toBe(1));

    await selectAll();
    expect(documents.requests).toEqual([]);

    gate.open();
    await queueing;
    await clearAll();
    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));
  });

  it("ends as failed, with the page's rows added, when the read never answers within the request timeout", async () => {
    const { selectionStore, show } = setUp();
    const stalled: CollectionDocumentsRepository = {
      matching: ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason));
        }),
      titles: async () => new Map(),
    };
    await act(async () => show({ documents: stalled }));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    try {
      await selectAll();
      expect(live().freeze.pending).toBe(true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
        await vi.advanceTimersByTimeAsync(50);
      });

      expect(live().freeze.pending).toBe(false);
      expect(live().freeze.line).toBe("Couldn't add all 40 — the 10 on this page were added");
      expect(selectionStore.read("pages")).toHaveLength(10);
    } finally {
      vi.useRealTimers();
    }
  });

  it("is not withdrawn by an untick when it was started by 'add all'", async () => {
    const { selectionStore, documents } = setUp();
    const release = documents.holdNextMatching();
    act(() =>
      live().freeze.start({
        view: { locale: "de", page: 1 },
        totalDocs: 40,
        pageCount: 0,
        withdrawableBy: null,
      })
    );
    await waitFor(() => expect(documents.requests).toHaveLength(1));

    await selectAll();
    await clearAll();
    release();

    await waitFor(() => expect(selectionStore.read("pages")).toHaveLength(40));
  });
});

describe("'select all' over what one request may name", async () => {
  it("sends no request, shows the refusal and still adds the page's ticks, though the count has not caught up", async () => {
    const { selectionStore, documents } = setUp({ totalDocs: 2000 });

    await selectAll();

    expect(documents.requests).toEqual([]);
    expect(idsOf(selectionStore)).toEqual(rowsOf(1, 10).map(({ id }) => String(id)));
    expect(document.querySelector("output")?.getAttribute("data-line")).toBe(
      "2000 documents match; a translation takes at most 500 at a time — narrow the filter"
    );
  });

  it("shows the refusal only while 'select all' stands", async () => {
    setUp({ totalDocs: 2000 });
    await selectAll();

    await clearAll();

    expect(document.querySelector("output")?.getAttribute("data-line")).toBe("");
  });
});

describe("a freeze across a user change", () => {
  it("writes nothing under either user's key when another user signs in before it answers", async () => {
    const { selectionStore, documents, show } = setUp();
    const nextUser = new InMemoryBulkSelectionRepository("u8");
    const release = documents.holdNextMatching();
    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));
    const writtenBefore = idsOf(selectionStore);

    act(() => show({ selectionStore: nextUser, userId: "u8" }));
    release();
    await act(async () => {
      await Promise.resolve();
    });

    expect(idsOf(selectionStore)).toEqual(writtenBefore);
    expect(nextUser.read("pages")).toEqual([]);
  });

  it("still lands when the user becomes null with no new sign-in", async () => {
    const { selectionStore, documents, show } = setUp();
    const release = documents.holdNextMatching();
    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));

    act(() => show());
    release();

    await waitFor(() => expect(selectionStore.read("pages")).toHaveLength(40));
  });

  it("shows no line of a freeze that belonged to the previous user", async () => {
    const { documents, show } = setUp({ limit: 5 });
    await selectAll();
    await waitFor(() => expect(documents.requests).toHaveLength(1));
    await waitFor(() => expect(live().freeze.line).toMatch(/narrow the filter/u));

    act(() => show({ selectionStore: new InMemoryBulkSelectionRepository("u8"), userId: "u8" }));

    expect(live().freeze.line).toBeNull();
  });
});

describe("the freeze's own line", async () => {
  it("says adding while pending, then names the over-limit answer of the server", async () => {
    const { documents } = setUp({ limit: 5 });
    const release = documents.holdNextMatching();

    await selectAll();
    await waitFor(() => expect(live().freeze.line).toBe("Adding…"));
    release();

    await waitFor(() =>
      expect(live().freeze.line).toBe(
        "40 documents match; a translation takes at most 500 at a time — narrow the filter"
      )
    );
  });

  it("names a failed read with the rows of the page that were added", async () => {
    const { selectionStore, documents } = setUp();
    documents.failNextMatching(new Error("down"));

    await selectAll();

    await waitFor(() =>
      expect(live().freeze.line).toBe("Couldn't add all 40 — the 10 on this page were added")
    );
    expect(selectionStore.read("pages")).toHaveLength(10);
  });
});
