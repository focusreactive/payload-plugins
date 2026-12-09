// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const PAYLOAD = vi.hoisted(() => ({
  useAsTitle: "title" as string | null,
  data: { docs: [] as Record<string, unknown>[] },
  query: {} as Record<string, unknown>,
}));

vi.mock("@payloadcms/ui", () => ({
  useListQuery: () => ({
    collectionSlug: "pages",
    data: PAYLOAD.data,
    query: PAYLOAD.query,
  }),
  useConfig: () => ({
    getEntityConfig: () => ({
      slug: "pages",
      admin: { useAsTitle: PAYLOAD.useAsTitle ?? undefined },
    }),
  }),
}));

const { useListView } = await import("../useListView.js");

const view = (docs: Record<string, unknown>[], useAsTitle: string | null = "title") => {
  PAYLOAD.data = { docs };
  PAYLOAD.useAsTitle = useAsTitle;
  return renderHook(() => useListView()).result.current;
};

describe("the list on screen", () => {
  it("lists each row with its title, ids as text", () => {
    expect(
      view([
        { id: 1, title: "Home" },
        { id: "b", title: "Contact" },
      ]).rows
    ).toEqual([
      { id: "1", title: "Home" },
      { id: "b", title: "Contact" },
    ]);
  });

  it("gives an empty or missing title as null, not the id", () => {
    expect(view([{ id: 1, title: "" }, { id: 2 }, { id: 3, title: 7 }]).rows).toEqual([
      { id: "1", title: null },
      { id: "2", title: null },
      { id: "3", title: null },
    ]);
  });

  it("gives null for every row when the collection's title is its id", () => {
    expect(view([{ id: "abc", title: "Home" }], "id").rows).toEqual([{ id: "abc", title: null }]);
    expect(view([{ id: 1, title: "Home" }], null).rows).toEqual([{ id: "1", title: null }]);
  });

  it("skips a placeholder with no id", () => {
    expect(view([{ title: "Group header" }, { id: 4, title: "Real" }]).rows).toEqual([
      { id: "4", title: "Real" },
    ]);
  });

  it("hands the list's own query on as it is, unmerged, with a sort list joined", () => {
    PAYLOAD.query = {
      where: { _status: { equals: "published" } },
      search: "fest",
      sort: ["-title", "id"],
      page: 2,
      limit: 25,
      columns: [],
    };

    expect(view([]).query).toEqual({
      where: { _status: { equals: "published" } },
      search: "fest",
      sort: "-title,id",
      page: 2,
      limit: 25,
    });
  });
});
