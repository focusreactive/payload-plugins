// @vitest-environment jsdom
import { act, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CHOICES, LABELS, renderBulkWorld } from "./bulkWorld.fixture";

const LIST = vi.hoisted(() => ({
  query: { page: 1 } as object,
  docs: [
    { id: 1, title: "Summer festival" },
    { id: 2, title: "Pricing" },
    { id: 3, title: "Contact" },
  ],
  grouping: false,
}));

vi.mock("@payloadcms/ui/providers/Auth", () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock("@payloadcms/ui/providers/ListQuery", () => ({
  useListQuery: () => ({ query: LIST.query }),
}));
vi.mock("@payloadcms/ui/providers/Locale", () => ({ useLocale: () => ({ code: "en" }) }));
vi.mock("next/navigation.js", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@payloadcms/ui", async () => {
  const selection = await import("@payloadcms/ui/providers/Selection");
  return {
    Tooltip: (await import("./payloadTooltip.mock")).Tooltip,
    useSelection: selection.useSelection,
    useListQuery: () => ({
      collectionSlug: "pages",
      data: { docs: LIST.docs },
      query: LIST.query,
      isGroupingBy: LIST.grouping,
    }),
    useListDrawerContext: () => ({}),
    useConfig: () => ({
      config: { routes: { api: "/api" } },
      getEntityConfig: () => ({ slug: "pages", admin: { useAsTitle: "title" } }),
    }),
    useLocale: () => ({ code: "en" }),
  };
});

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

const { SelectionProvider } = await import("@payloadcms/ui/providers/Selection");
const { useSelection } = await import("@payloadcms/ui");
const { BulkPanelHost } = await import("../BulkPanelHost");

type Api = ReturnType<typeof useSelection>;
const api: { current: Api | null } = { current: null };

function ReadsSelection() {
  api.current = useSelection();
  return null;
}

const live = (): Api => {
  if (api.current === null) throw new Error("the harness has not rendered");
  return api.current;
};

function show() {
  const world = renderBulkWorld(
    { viewIds: ["1", "2", "3"] },
    <SelectionProvider docs={LIST.docs} totalDocs={LIST.docs.length}>
      <ReadsSelection />
      <BulkPanelHost collection="pages" labels={LABELS} locales={CHOICES} defaultLocale="en" />
    </SelectionProvider>
  );
  return {
    ...world,
    add: vi.spyOn(world.selection, "add"),
    remove: vi.spyOn(world.selection, "remove"),
  };
}

afterEach(() => {
  cleanup();
  api.current = null;
  LIST.grouping = false;
});

describe("the panel host over Payload's own selection", () => {
  it("follows a ticked row and a select-all of an ungrouped list", async () => {
    const { add, view } = show();

    await act(async () => live().setSelection(1));
    await act(async () => live().toggleAll(true));

    expect(add).toHaveBeenCalled();
    expect(view.requests).toHaveLength(1);
  });

  it("follows nothing in a grouped list: no write to the selection and no read of the view", async () => {
    LIST.grouping = true;
    const { add, remove, view } = show();

    await act(async () => live().setSelection(1));
    await act(async () => live().toggleAll(true));

    expect(add).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(view.requests).toEqual([]);
  });
});
