import type { FlattenedField } from "payload";
import { describe, expect, it, vi } from "vitest";

import { contentHealth, photoCard, recordList } from "../../src/dashboard/factories.js";
import { calls, daysBefore, fakeReq, forbidden, range, readable } from "../dashboard-fakes.js";

type FakeArgs = NonNullable<Parameters<typeof fakeReq>[0]>;

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadRecords } = await import("../../src/dashboard/kinds/records.js");
const { loadPhoto } = await import("../../src/dashboard/kinds/photo.js");
const { loadHealth } = await import("../../src/dashboard/kinds/health.js");

const statusField = {
  name: "_status",
  type: "select",
  options: [
    { value: "draft", label: "Draft" },
    { value: "published", label: "Published" },
  ],
} as unknown as FlattenedField;

const context = (find: FakeArgs["find"], count: FakeArgs["count"] = () => 0) => ({
  req: fakeReq({
    collections: {
      page: { useAsTitle: "title", drafts: true, fields: [statusField], label: "Page" },
      resourceLeads: { useAsTitle: "company" },
      articles: { useAsTitle: "title", drafts: true, label: "Story" },
      media: { label: "Image" },
    },
    find,
    count,
  }),
  permissions: readable("page", "resourceLeads", "articles", "media"),
  range: range(30),
  options: {},
  key: "records",
});

describe("record list", () => {
  const pages = recordList({
    label: "Pages at a glance",
    collection: "page",
    sort: "title",
    row: { title: "title", meta: "slug", status: "_status", aside: "date" },
  });

  it("maps rows to titles, meta, status labels and dates, newest drafts included", async () => {
    const ctx = context(() => ({
      docs: [
        {
          id: 1,
          title: "Catalog",
          slug: "/catalog",
          _status: "published",
          updatedAt: daysBefore(2),
        },
        { id: 2, title: "", slug: "/contact", _status: "draft", updatedAt: daysBefore(1) },
      ],
      totalDocs: 7,
    }));
    const result = await loadRecords(ctx, pages);
    expect(result).toEqual({
      state: "ready",
      model: {
        total: 7,
        href: "/admin/collections/page",
        rows: [
          {
            id: "1",
            title: "Catalog",
            href: "/admin/collections/page/1",
            meta: "/catalog",
            status: { value: "published", label: "Published", tone: "positive" },
            aside: { kind: "date", date: daysBefore(2) },
          },
          expect.objectContaining({
            id: "2",
            title: "2",
            status: { value: "draft", label: "Draft", tone: "accent" },
          }),
        ],
      },
    });
    expect(calls(ctx.req)[0]).toMatchObject({
      collection: "page",
      sort: "title",
      limit: 5,
      draft: true,
      depth: 0,
      overrideAccess: false,
    });
  });

  it("limits to the window on its date field, joins meta paths and reads relations one level deep", async () => {
    const ctx = context(() => ({
      docs: [
        {
          id: 3,
          company: "Second Light",
          download: { title: "Tessel guide" },
          country: "DE",
          createdAt: daysBefore(0),
        },
      ],
    }));
    const leads = recordList({
      label: "Latest resource leads",
      collection: "resourceLeads",
      date: "createdAt",
      sort: "-createdAt",
      limit: 3,
      row: { title: "company", meta: ["download.title", "country"], aside: { field: "country" } },
    });
    const result = await loadRecords(ctx, leads);
    expect(result).toMatchObject({
      model: {
        rows: [
          { title: "Second Light", meta: "Tessel guide · DE", aside: { kind: "text", text: "DE" } },
        ],
      },
    });
    expect(calls(ctx.req)[0]).toMatchObject({
      where: {
        createdAt: {
          greater_than_equal: "2026-11-03T00:00:00.000Z",
          less_than: "2026-12-03T00:00:00.000Z",
        },
      },
      sort: "-createdAt",
      limit: 3,
      depth: 1,
    });
  });

  it("reads published documents only when draft is false", async () => {
    const ctx = context(() => ({ docs: [] }));
    await loadRecords(ctx, { ...pages, draft: false });
    expect(calls(ctx.req)[0]).toMatchObject({ draft: false });
  });

  it("is empty without rows and shows no access when the read is refused", async () => {
    expect(
      await loadRecords(
        context(() => ({ docs: [] })),
        pages
      )
    ).toEqual({ state: "empty" });
    const refused = context(() => {
      throw forbidden();
    });
    expect(await loadRecords(refused, pages)).toEqual({ state: "no-access", label: "Pages" });
  });
});

describe("photo card", () => {
  const featured = photoCard({
    label: "Featured story",
    collection: "articles",
    where: { featured: { equals: true } },
    sort: "-publishedAt",
    image: "coverImage.image",
    eyebrow: "Featured story",
  });

  it("shows the first matching document with its image and edit link", async () => {
    const ctx = context(() => ({
      docs: [
        {
          id: 5,
          title: "Harbor & Pine",
          coverImage: { image: { url: "/harbor.jpg", alt: "A bar" } },
        },
      ],
    }));
    expect(await loadPhoto(ctx, featured)).toEqual({
      state: "ready",
      model: {
        title: "Harbor & Pine",
        href: "/admin/collections/articles/5",
        eyebrow: "Featured story",
        image: { src: "/harbor.jpg", alt: "A bar" },
      },
    });
    expect(calls(ctx.req)[0]).toMatchObject({
      where: { featured: { equals: true } },
      sort: "-publishedAt",
      limit: 1,
      depth: 2,
    });
  });

  it("is empty when nothing matches", async () => {
    expect(
      await loadPhoto(
        context(() => ({ docs: [] })),
        featured
      )
    ).toEqual({ state: "empty" });
  });
});

describe("content health", () => {
  const health = contentHealth({
    label: "Content health",
    checks: [
      { label: "Images without alt", collection: "media", where: { alt: { exists: false } } },
      { label: "Secret", collection: "secrets", where: {} },
    ],
  });

  it("counts each readable check as the viewer and leaves out the others", async () => {
    const ctx = context(
      () => ({ docs: [] }),
      () => 4
    );
    expect(await loadHealth(ctx, health)).toEqual({
      state: "ready",
      model: {
        checks: [
          {
            label: "Images without alt",
            count: 4,
            href: "/admin/collections/media?where%5Balt%5D%5Bexists%5D=false",
          },
        ],
      },
    });
    expect(ctx.req.payload.count).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "media", overrideAccess: false })
    );
  });
});
