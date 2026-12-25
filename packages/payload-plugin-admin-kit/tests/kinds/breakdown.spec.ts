import type { FlattenedField } from "payload";
import { describe, expect, it, vi } from "vitest";

import { breakdown, rankedList } from "../../src/dashboard/factories";
import { daysBefore, type Doc, memoryContext, memoryHref } from "../viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadBreakdown } = await import("../../src/dashboard/kinds/breakdown");
const { loadRanked } = await import("../../src/dashboard/kinds/ranked");

const status = {
  name: "status",
  type: "select",
  options: [
    { value: "new", label: "New" },
    { value: "inProgress", label: "In progress" },
    { value: "quoted", label: "Quoted" },
    { value: "closed", label: "Closed" },
  ],
} as unknown as FlattenedField;

const country = { name: "country", type: "text" } as unknown as FlattenedField;

const items = {
  name: "items",
  type: "array",
  flattenedFields: [{ name: "product", type: "relationship", relationTo: "products" }],
} as unknown as FlattenedField;

const quote = (id: number, values: Record<string, unknown>) => ({
  id,
  createdAt: daysBefore(2),
  ...values,
});

const context = (docs: Doc[], related: Doc[] = []) =>
  memoryContext({
    rows: { quoteRequests: docs, products: related },
    collections: {
      quoteRequests: { fields: [status, country, items] },
      products: { useAsTitle: "name" },
    },
    key: "pipeline",
  });

const window = {
  field: "createdAt",
  from: "2026-11-03T00:00:00.000Z",
  to: "2026-12-03T00:00:00.000Z",
};

describe("breakdown", () => {
  const pipeline = breakdown({
    label: "Quote pipeline",
    collection: "quoteRequests",
    date: "createdAt",
    groupBy: "status",
    order: ["new", "inProgress", "quoted", "closed"],
  });

  it("groups in the configured order, empty ones included, with option labels and list links that keep the window", async () => {
    const result = await loadBreakdown(
      context([
        quote(1, { status: "quoted" }),
        quote(2, { status: "new" }),
        quote(3, { status: "quoted" }),
        quote(4, { status: "closed" }),
      ]),
      pipeline
    );
    expect(result).toEqual({
      state: "ready",
      model: {
        total: 4,
        groups: [
          {
            key: "new",
            label: "New",
            value: 1,
            href: expect.stringMatching(/^memory:quoteRequests/u),
          },
          expect.objectContaining({ key: "inProgress", label: "In progress", value: 0 }),
          expect.objectContaining({ key: "quoted", label: "Quoted", value: 2 }),
          expect.objectContaining({ key: "closed", value: 1 }),
        ],
      },
    });
  });

  it("links each group to the list narrowed to it, inside the widget's where and window", async () => {
    const where = { country: { equals: "DE" } };
    const result = await loadBreakdown(context([quote(1, { status: "new", country: "DE" })]), {
      ...pipeline,
      where,
    });
    const [group] = (result as { model: { groups: { href?: string }[] } }).model.groups;
    expect(memoryHref(group?.href)).toEqual({
      path: "memory:quoteRequests",
      collection: "quoteRequests",
      where: { and: [where, { status: { equals: "new" } }] },
      window,
    });
  });

  it("shows the empty state when the project's load finds nothing", async () => {
    const none = breakdown({ label: "Pipeline", load: async () => undefined });
    expect(await loadBreakdown(context([]), none)).toEqual({ state: "empty" });
    const zero = breakdown({ label: "Pipeline", load: async () => ({ total: 0, groups: [] }) });
    expect(await loadBreakdown(context([]), zero)).toEqual({ state: "empty" });
  });

  it("keeps the top groups and folds the rest into other", async () => {
    const docs = ["DE", "DE", "DE", "ES", "ES", "FR", "IT", "PL"].map((code, index) =>
      quote(index, { country: code })
    );
    const markets = breakdown({
      label: "Requests by country",
      collection: "quoteRequests",
      date: "createdAt",
      groupBy: "country",
      top: 2,
      rest: true,
    });
    const result = await loadBreakdown(context(docs), markets);
    expect(result).toMatchObject({
      state: "ready",
      model: {
        total: 8,
        other: 3,
        groups: [
          { key: "DE", value: 3 },
          { key: "ES", value: 2 },
        ],
      },
    });
    const dropped = await loadBreakdown(context(docs), { ...markets, rest: false });
    expect(dropped).toMatchObject({ model: { total: 8 } });
    expect((dropped as { model: { other?: number } }).model.other).toBeUndefined();
  });

  it("is empty when nothing falls in the window", async () => {
    expect(await loadBreakdown(context([]), pipeline)).toEqual({ state: "empty" });
  });
});

describe("ranked list", () => {
  const products = [
    { id: "m3", name: "Meridian 3", stageImage: { image: { url: "/m3.png", alt: "Meridian 3" } } },
    {
      id: "t54",
      name: "Tessel 54",
      stageImage: { image: { url: "/t.png", thumbnailURL: "/t-thumb.png" } },
    },
  ];
  const demand = rankedList({
    label: "Most requested products",
    collection: "quoteRequests",
    date: "createdAt",
    groupBy: "items.product",
    image: "stageImage.image",
    top: 2,
  });
  const docs = [
    quote(1, { items: [{ product: "m3" }, { product: "m3" }, { product: "t54" }] }),
    quote(2, { items: [{ product: "m3" }] }),
    quote(3, { items: [{ product: "x" }] }),
  ];

  it("ranks related documents once per request, with titles, thumbnails and edit links", async () => {
    const ctx = context(docs, products);
    const result = await loadRanked(ctx, demand);
    expect(result).toEqual({
      state: "ready",
      model: {
        total: 4,
        rows: [
          {
            key: "m3",
            label: "Meridian 3",
            value: 2,
            image: { src: "/m3.png", alt: "Meridian 3" },
            href: "/admin/collections/products/m3",
          },
          {
            key: "t54",
            label: "Tessel 54",
            value: 1,
            image: { src: "/t-thumb.png", alt: "Tessel 54" },
            href: "/admin/collections/products/t54",
          },
        ],
      },
    });
    const imageRead = ctx.req.payload.find.mock.calls
      .map(([args]) => args as Record<string, unknown>)
      .filter((args) => args.collection === "products")
      .at(-1);
    expect(imageRead).toMatchObject({ depth: 2, overrideAccess: false });
  });

  it("counts every row with countBy row", async () => {
    const result = await loadRanked(context(docs, products), { ...demand, countBy: "row" });
    expect(result).toMatchObject({ model: { rows: [{ key: "m3", value: 3 }, { key: "t54" }] } });
  });

  it("is empty when nothing falls in the window", async () => {
    expect(await loadRanked(context([], products), demand)).toEqual({ state: "empty" });
  });
});
