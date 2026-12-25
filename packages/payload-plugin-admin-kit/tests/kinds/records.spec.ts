import type { FlattenedField } from "payload";
import { describe, expect, it, vi } from "vitest";

import { contentHealth, photoCard, recordList } from "../../src/dashboard/factories";
import type { RowItem, RowSpec } from "../../src/types";
import {
  daysBefore,
  type Doc,
  forbidden,
  matches,
  memoryContext,
  memoryHref,
} from "../viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadRecords } = await import("../../src/dashboard/kinds/records");
const { loadPhoto } = await import("../../src/dashboard/kinds/photo");
const { loadHealth } = await import("../../src/dashboard/kinds/health");

const statusField = {
  name: "_status",
  type: "select",
  options: [
    { value: "draft", label: "Draft" },
    { value: "published", label: "Published" },
  ],
} as unknown as FlattenedField;

const context = (rows: Record<string, Doc[]> = {}, fail?: Record<string, () => unknown>) =>
  memoryContext({
    rows,
    fail,
    collections: {
      page: { useAsTitle: "title", drafts: true, fields: [statusField], label: "Page" },
      resourceLeads: { useAsTitle: "company" },
      articles: { useAsTitle: "title", drafts: true, label: "Story" },
      media: { label: "Image" },
    },
    key: "records",
  });

const window = {
  field: "createdAt",
  from: "2026-11-03T00:00:00.000Z",
  to: "2026-12-03T00:00:00.000Z",
};

describe("record list", () => {
  const pages = recordList({
    label: "Pages at a glance",
    collection: "page",
    sort: "title",
    row: { title: "title", meta: "slug", status: "_status", aside: "date" },
  });

  it("shows every value of a select with several, and nothing for an empty one", async () => {
    const roles = {
      name: "roles",
      type: "select",
      hasMany: true,
      options: [
        { label: "Editor", value: "editor" },
        { label: "Author", value: "author" },
      ],
    };
    const usersContext = memoryContext({
      collections: { users: { useAsTitle: "email", fields: [roles as never] } },
      rows: {
        users: [
          { id: 1, email: "both@kit.test", roles: ["editor", "author"] },
          { id: 2, email: "none@kit.test", roles: [] },
        ],
      },
    });
    const people = recordList({
      label: "People",
      collection: "users",
      sort: "email",
      row: { title: "email", status: "roles" },
    });

    const result = await loadRecords(usersContext, people);

    const rows = (result as { model: { rows: { title: string; status?: unknown }[] } }).model.rows;
    expect(rows.map(({ title, status }) => [title, status])).toEqual([
      ["both@kit.test", { value: "editor", label: "Editor, Author", tone: "neutral" }],
      ["none@kit.test", undefined],
    ]);
  });

  it("colours a status with the project's tones, and only draft and published by itself", async () => {
    const quotes = ["new", "won", "draft", "published"];
    const ctx = memoryContext({
      collections: { quotes: {} },
      rows: { quotes: quotes.map((stage, id) => ({ id, stage })) },
    });
    const tonesOf = async (status: RowSpec["status"]) => {
      const list = recordList({
        label: "Quotes",
        collection: "quotes",
        sort: "id",
        row: { title: "stage", status },
      });
      const { model } = (await loadRecords(ctx, list)) as { model: { rows: RowItem[] } };
      return model.rows.map((row) => row.status?.tone);
    };

    expect(await tonesOf("stage")).toEqual(["neutral", "neutral", "accent", "positive"]);
    expect(
      await tonesOf({
        field: "stage",
        tones: { new: "warning", won: "positive", draft: "negative" },
      })
    ).toEqual(["warning", "positive", "negative", "positive"]);
  });

  it("shows an upload's own admin thumbnail first", async () => {
    const sizes = { thumbnail: { url: "/small.png" } };
    const ctx = memoryContext({
      collections: { machines: {} },
      rows: {
        machines: [
          { id: 1, photo: { url: "/1.png", thumbnailURL: "/admin.png", sizes } },
          { id: 2, photo: { url: "/2.png", thumbnailURL: null, sizes } },
          { id: 3, photo: { url: "/3.png" } },
        ],
      },
    });
    const list = recordList({
      label: "Machines",
      collection: "machines",
      sort: "id",
      row: { title: "id", image: "photo" },
    });
    const { model } = (await loadRecords(ctx, list)) as { model: { rows: RowItem[] } };
    expect(model.rows.map((row) => row.image?.src)).toEqual(["/admin.png", "/small.png", "/3.png"]);
  });

  it("maps rows to titles, meta, status labels and dates, newest drafts included", async () => {
    const more = Array.from({ length: 5 }, (_, index) => ({ id: 10 + index, title: `Z${index}` }));
    const ctx = context({
      page: [
        {
          id: 1,
          title: "Catalog",
          slug: "/catalog",
          _status: "published",
          updatedAt: daysBefore(2),
        },
        { id: 2, title: "", slug: "/contact", _status: "draft", updatedAt: daysBefore(1) },
        ...more,
      ],
    });
    const result = await loadRecords(ctx, pages);
    expect(result).toEqual({
      state: "ready",
      model: {
        total: 7,
        href: ctx.lists.open({ collection: "page" }).href,
        rows: [
          expect.objectContaining({
            id: "2",
            title: "2",
            status: { value: "draft", label: "Draft", tone: "accent" },
          }),
          {
            id: "1",
            title: "Catalog",
            href: "/admin/collections/page/1",
            meta: "/catalog",
            status: { value: "published", label: "Published", tone: "positive" },
            aside: { kind: "date", date: daysBefore(2) },
          },
          ...Array.from({ length: 3 }, () => expect.anything()),
        ],
      },
    });
    expect(ctx.asked[0]).toEqual({
      op: "rows",
      args: { collection: "page" },
      read: { sort: "title", limit: 5, depth: 0 },
    });
  });

  describe("the status of a page with drafts", () => {
    const live = { id: 1, title: "Live, edited", _status: "draft" };
    const never = { id: 2, title: "Never published", _status: "draft" };
    const published = { id: 3, title: "Published", _status: "published" };

    const withPublished = (latest: Doc[], publishedIds: unknown[]) => {
      const ctx = context({ page: latest });
      const asked = ctx.req.payload.find.mockImplementation(async ({ where }) => {
        const docs = latest
          .map((doc) => ({
            ...doc,
            _status: publishedIds.includes(doc.id) ? "published" : "draft",
          }))
          .filter((doc) => matches(doc, where));
        return { docs, totalDocs: docs.length };
      });
      return { ctx, asked };
    };
    const rowsOf = async (ctx: ReturnType<typeof context>, spec = pages) =>
      ((await loadRecords(ctx, spec)) as { model: { rows: RowItem[] } }).model.rows;

    it("reads Unpublished changes over a published version, and Draft without one", async () => {
      const { ctx, asked } = withPublished([live, never, published], [1, 3]);
      const rows = await rowsOf(ctx);

      expect(rows.map(({ title, status }) => [title, status?.label, status?.value])).toEqual([
        ["Live, edited", "adminKit:rowUnpublishedChanges", "draft"],
        ["Never published", "Draft", "draft"],
        ["Published", "Published", "published"],
      ]);
      expect(asked).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          collection: "page",
          where: { id: { in: [1, 2] }, _status: { equals: "published" } },
          overrideAccess: false,
        })
      );
    });

    it("says so where the status is a row's meta or aside", async () => {
      const { ctx } = withPublished([live], [1]);
      const row = { title: "title", meta: ["_status"], aside: { field: "_status" } };
      const [first] = await rowsOf(ctx, { ...pages, row });
      expect(first).toMatchObject({
        meta: "adminKit:rowUnpublishedChanges",
        aside: { kind: "text", text: "adminKit:rowUnpublishedChanges" },
      });
    });

    it("asks nothing more when no row is a draft, or the status is not shown", async () => {
      const none = withPublished([published], [3]);
      await rowsOf(none.ctx);
      expect(none.asked).not.toHaveBeenCalled();

      const hidden = withPublished([live], [1]);
      await rowsOf(hidden.ctx, { ...pages, row: { title: "title" } });
      expect(hidden.asked).not.toHaveBeenCalled();
    });
  });

  it("limits to the window on its date field, joins meta paths and reads relations one level deep", async () => {
    const ctx = context({
      resourceLeads: [
        {
          id: 3,
          company: "Second Light",
          download: { title: "Tessel guide" },
          country: "DE",
          createdAt: daysBefore(0),
        },
      ],
    });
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
    expect(ctx.asked[0]?.read).toEqual({ sort: "-createdAt", limit: 3, depth: 1 });
    const { model } = result as { model: { href: string } };
    expect(memoryHref(model.href)).toEqual({
      path: "memory:resourceLeads",
      collection: "resourceLeads",
      window,
    });
  });

  it("asks for published documents only when draft is false", async () => {
    const ctx = context();
    await loadRecords(ctx, { ...pages, draft: false });
    expect(ctx.asked[0]?.args).toEqual({ collection: "page", draft: false });
  });

  it("shows the empty state when the project's load finds nothing", async () => {
    const none = recordList({ label: "Rows", load: async () => undefined });
    expect(await loadRecords(context(), none)).toEqual({ state: "empty" });
    const zero = recordList({ label: "Rows", load: async () => ({ rows: [] }) });
    expect(await loadRecords(context(), zero)).toEqual({ state: "empty" });
  });

  it("is empty without rows and shows no access when the read is refused", async () => {
    expect(await loadRecords(context(), pages)).toEqual({ state: "empty" });
    const refused = context({}, { page: forbidden });
    expect(await loadRecords(refused, pages)).toEqual({
      state: "no-access",
      label: "Pages at a glance",
    });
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
    const ctx = context({
      articles: [
        {
          id: 5,
          title: "Harbor & Pine",
          featured: true,
          coverImage: { image: { url: "/harbor.jpg", alt: "A bar" } },
        },
      ],
    });
    expect(await loadPhoto(ctx, featured)).toEqual({
      state: "ready",
      model: {
        title: "Harbor & Pine",
        href: "memory:articles/5",
        eyebrow: "Featured story",
        image: { src: "/harbor.jpg", alt: "A bar" },
      },
    });
    expect(ctx.asked).toEqual([
      {
        op: "rows",
        args: { collection: "articles", where: { featured: { equals: true } } },
        read: { sort: "-publishedAt", limit: 1, depth: 2 },
      },
    ]);
  });

  it("is empty when nothing matches or the project's load returns nothing", async () => {
    expect(await loadPhoto(context(), featured)).toEqual({ state: "empty" });
    const none = photoCard({ label: "Latest", load: async () => undefined });
    expect(await loadPhoto(context(), none)).toEqual({ state: "empty" });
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
    const ctx = context({
      media: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5, alt: "Bar" }],
    });
    const where = { alt: { exists: false } };
    expect(await loadHealth(ctx, health)).toEqual({
      state: "ready",
      model: {
        checks: [
          {
            label: "Images without alt",
            count: 4,
            href: ctx.lists.open({ collection: "media", where }).href,
          },
        ],
      },
    });
    expect(ctx.asked).toEqual([{ op: "count", args: { collection: "media", where } }]);
  });
});
