import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queue } from "../src/dashboard/factories.js";
import { queueHref } from "../src/data.js";
import { calls, daysBefore, fakeReq, range, readable } from "./dashboard-fakes.js";

type FakeArgs = NonNullable<Parameters<typeof fakeReq>[0]>;

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { loadQueue } = await import("../src/dashboard/kinds/queue.js");

const options = {
  queues: { review: { collection: "pages", preset: "Pages in review", label: "In review" } },
};

const context = (find: FakeArgs["find"]) => ({
  req: fakeReq({ collections: { pages: { useAsTitle: "title", drafts: true } }, options, find }),
  permissions: readable("pages"),
  range: range(30),
  options,
  key: "review",
});

const withRows = (rows: { docs: unknown[]; totalDocs: number }) =>
  context(({ collection }) =>
    collection === "payload-query-presets"
      ? { docs: [{ id: 7, where: { _status: { equals: "draft" } } }] }
      : rows
  );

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
    const ctx = withRows({ docs: [], totalDocs: 0 });
    expect(await loadQueue(ctx, { ...review, queue: key })).toMatchObject({ state: "error" });
    expect(ctx.req.payload.find).not.toHaveBeenCalled();
  });

  it("reads the preset's rows oldest first, counts the read's totalDocs and links the list with the preset", async () => {
    const ctx = withRows({
      docs: [
        { id: "a", title: "About", createdAt: daysBefore(3) },
        { id: "b", title: "", createdAt: daysBefore(0) },
      ],
      totalDocs: 12,
    });
    expect(await loadQueue(ctx, review)).toEqual({
      state: "ready",
      model: {
        total: 12,
        href: queueHref("/admin", "pages", 7),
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
    const rowsRead = calls(ctx.req).find((args) => args.collection === "pages");
    expect(rowsRead).toMatchObject({
      where: { _status: { equals: "draft" } },
      sort: "createdAt",
      draft: true,
      limit: 5,
      overrideAccess: false,
      user: ctx.req.user,
    });
    expect(ctx.req.payload.count).not.toHaveBeenCalled();
  });

  it("takes the row fields and limit from the spec", async () => {
    const ctx = withRows({ docs: [{ id: "a", title: "About", slug: "/about" }], totalDocs: 1 });
    const result = await loadQueue(ctx, {
      ...review,
      limit: 3,
      row: { title: "title", meta: "slug" },
    });
    expect(result).toMatchObject({ model: { rows: [{ title: "About", meta: "/about" }] } });
    expect(calls(ctx.req).find((args) => args.collection === "pages")).toMatchObject({ limit: 3 });
  });

  it("is empty when the queue has no rows", async () => {
    expect(await loadQueue(withRows({ docs: [], totalDocs: 0 }), review)).toEqual({
      state: "empty",
    });
  });

  it("says which preset is missing", async () => {
    const ctx = context(() => ({ docs: [] }));
    expect(await loadQueue(ctx, review)).toEqual({
      state: "error",
      message: 'adminKit:workQueueMissing {"preset":"Pages in review","collection":"pagess"}',
    });
    expect(calls(ctx.req).map((args) => args.collection)).toEqual(["payload-query-presets"]);
  });

  it("turns a failed read into the error state", async () => {
    const ctx = context(() => {
      throw new Error("db down");
    });
    expect(await loadQueue(ctx, review)).toEqual({ state: "error" });
    expect(ctx.req.payload.logger.error).toHaveBeenCalled();
  });
});
