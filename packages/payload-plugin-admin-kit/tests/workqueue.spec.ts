import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queue } from "../src/dashboard/factories";
import { daysBefore, type Doc, memoryContext } from "./viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadQueue } = await import("../src/dashboard/kinds/queue");

const options = {
  queues: { review: { collection: "pages", preset: "Pages in review", label: "In review" } },
};

const preset = {
  id: 7,
  title: "Pages in review",
  relatedCollection: "pages",
  isShared: true,
  where: { _status: { equals: "draft" } },
};

const context = (pages: Doc[], presets: Doc[] = [preset], fail?: Record<string, () => unknown>) =>
  memoryContext({
    rows: { pages, "payload-query-presets": presets },
    collections: { pages: { useAsTitle: "title", drafts: true } },
    options,
    key: "review",
    fail,
  });

const withRows = (pages: Doc[]) => context(pages);

const review = queue({ label: "In review", queue: "review", lateAfterHours: 48 });

describe("work queue", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["an unknown key", "nope"],
    ["an inherited key", "toString"],
  ])("names the missing queue and reads nothing for %s", async (_, key) => {
    const ctx = withRows([]);
    expect(await loadQueue(ctx, { ...review, queue: key })).toMatchObject({ state: "error" });
    expect(ctx.asked).toEqual([]);
    expect(ctx.req.payload.find).not.toHaveBeenCalled();
  });

  it("reads the saved view's rows oldest first, counts the read's totalDocs and links its list", async () => {
    const ctx = withRows([
      { id: "a", title: "About", createdAt: daysBefore(3), _status: "draft" },
      { id: "b", title: "", createdAt: daysBefore(0), _status: "draft" },
      { id: "c", title: "Live", createdAt: daysBefore(1), _status: "published" },
    ]);
    const savedView = { id: 7, where: { _status: { equals: "draft" } } };
    expect(await loadQueue(ctx, review)).toEqual({
      state: "ready",
      model: {
        total: 2,
        href: ctx.lists.open({
          collection: "pages",
          savedView: { ...savedView, sort: "createdAt" },
        }).href,
        rows: [
          {
            id: "a",
            title: "About",
            href: "/admin/collections/pages/a",
            aside: { kind: "age", date: daysBefore(3) },
            late: true,
          },
          {
            id: "b",
            title: "b",
            href: "/admin/collections/pages/b",
            aside: { kind: "age", date: daysBefore(0) },
            late: false,
          },
        ],
      },
    });
    expect(ctx.asked).toEqual([
      {
        op: "rows",
        args: { collection: "pages", savedView },
        read: { sort: "createdAt", limit: 5, depth: 0 },
      },
    ]);
  });

  it("asks for the drafts the spec names instead of the collection's rule", async () => {
    const ctx = withRows([]);
    await loadQueue(ctx, { ...review, draft: false });
    expect(ctx.asked[0]?.args.draft).toBe(false);
  });

  it("takes the row fields and limit from the spec", async () => {
    const ctx = withRows([{ id: "a", title: "About", slug: "/about", _status: "draft" }]);
    const result = await loadQueue(ctx, {
      ...review,
      limit: 3,
      row: { title: "title", meta: "slug" },
    });
    expect(result).toMatchObject({ model: { rows: [{ title: "About", meta: "/about" }] } });
    expect(ctx.asked[0]?.read).toMatchObject({ limit: 3 });
  });

  it("tells a published page with changes from a page never published", async () => {
    const ctx = withRows([
      { id: "a", title: "Live", createdAt: daysBefore(2), _status: "draft" },
      { id: "b", title: "New", createdAt: daysBefore(1), _status: "draft" },
    ]);
    const { open } = ctx.lists;
    ctx.lists.open = (args) =>
      args.draft === false
        ? withRows([{ id: "a", _status: "published" }]).lists.open(args)
        : open(args);

    const result = await loadQueue(ctx, { ...review, row: { title: "title", status: "_status" } });
    expect(result).toMatchObject({
      model: {
        rows: [
          { status: { label: "adminKit:rowUnpublishedChanges" } },
          { status: { label: "draft" } },
        ],
      },
    });
  });

  it("is empty when the queue has no rows", async () => {
    expect(await loadQueue(withRows([]), review)).toEqual({
      state: "empty",
    });
  });

  it("says which preset is missing", async () => {
    const ctx = context([], []);
    expect(await loadQueue(ctx, review)).toEqual({
      state: "error",
      message: 'adminKit:workQueueMissing {"preset":"Pages in review","collection":"pagess"}',
    });
    expect(ctx.asked).toEqual([]);
  });

  it("turns a failed read into the error state", async () => {
    const ctx = context([], [preset], { pages: () => new Error("db down") });
    expect(await loadQueue(ctx, review)).toEqual({ state: "error" });
    expect(ctx.req.payload.logger.error).toHaveBeenCalled();
  });
});
