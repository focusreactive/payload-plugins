import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { savedViews } from "../src/saved-view";
import { viewerList } from "../src/viewer-list";
import { configReq } from "./viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));
vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));

const { loadChips } = await import("../src/list/PresetChips");

const preset = (id: number, title: string, relatedCollection: string, where: object) => ({
  id,
  title,
  relatedCollection,
  isShared: true,
  where,
});

const kitReq = (): PayloadRequest =>
  configReq({
    collections: { quotes: { drafts: true }, posts: {}, "payload-query-presets": {} },
    options: { queues: { new: { collection: "quotes", preset: "New", label: "New" } } },
    rows: {
      quotes: [{ id: 1, status: "new" }],
      posts: [],
      "payload-query-presets": [
        preset(7, "New", "quotes", { status: { equals: "new" } }),
        preset(8, "Quoted", "quotes", { status: { equals: "quoted" } }),
        preset(9, "Ours", "posts", {}),
      ],
    },
  });

const query = (href: string | undefined) => new URLSearchParams(href?.split("?")[1]);

describe("links to a queue's list", () => {
  it("opens the queue's saved view oldest first, by key and by title", async () => {
    const views = savedViews(kitReq());
    const byKey = await views.queue("new");
    const byTitle = await views.find({ collection: "quotes", title: "New" });
    expect(byKey?.list.href).toBe("/admin/collections/quotes?preset=7&sort=createdAt");
    expect(byTitle?.list.href).toBe(byKey?.list.href);
  });

  it("keeps the order on a link that narrows the queue", async () => {
    const view = await savedViews(kitReq()).queue("new");
    const narrowed = query(view?.list.narrow({ where: { country: { equals: "ES" } } }).href);
    expect(narrowed.get("sort")).toBe("createdAt");
    expect(narrowed.get("where[and][1][country][equals]")).toBe("ES");
  });

  it("clears the queue's order on every other link to the collection", async () => {
    const req = kitReq();
    const quoted = await savedViews(req).find({ collection: "quotes", title: "Quoted" });
    expect(quoted?.list.href).toBe("/admin/collections/quotes?preset=8&sort=");
    expect(viewerList(req, { collection: "quotes" }).href).toBe(
      "/admin/collections/quotes?preset=&sort="
    );
  });

  it("sends no sort to a collection without a queue", async () => {
    const req = kitReq();
    const ours = await savedViews(req).find({ collection: "posts", title: "Ours" });
    expect(ours?.list.href).toBe("/admin/collections/posts?preset=9");
    expect(viewerList(req, { collection: "posts" }).href).toBe("/admin/collections/posts?preset=");
  });
});

describe("the chips of a list with a queue", () => {
  const sorts = async (sort?: string) => {
    const chips = await loadChips(kitReq(), {
      collection: "quotes",
      presets: ["New", "Quoted"],
      sort,
    });
    return chips.map(({ href }) => query(href).get("sort"));
  };

  it("opens the queue's view oldest first and the others in the list's own order", async () => {
    expect(await sorts()).toEqual(["createdAt", "", ""]);
    expect(await sorts("createdAt")).toEqual(["createdAt", "", ""]);
  });

  it("keeps the sort a person chose in the list", async () => {
    expect(await sorts("-total")).toEqual(["-total", "-total", "-total"]);
  });

  it("builds a sorted link that keeps what the list is narrowed to", async () => {
    const view = await savedViews(kitReq()).queue("new");
    const spanish = view?.list.narrow({ where: { country: { equals: "ES" } } });
    const sorted = query(spanish?.hrefSortedBy("-total"));
    expect(sorted.get("sort")).toBe("-total");
    expect(sorted.get("where[and][1][country][equals]")).toBe("ES");
  });
});
