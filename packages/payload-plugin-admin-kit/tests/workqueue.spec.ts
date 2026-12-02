import type { WidgetServerProps } from "payload";
import { describe, expect, it, vi } from "vitest";

import { queueHref } from "../src/data.js";
import { calls, fakeReq } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null, Pill: () => null }));

const { WorkQueueWidget, loadWorkQueue } = await import("../src/dashboard/WorkQueueWidget.js");

const options = {
  queues: { review: { collection: "pages", preset: "Pages in review", label: "In review" } },
};

const reqWith = (rows: { docs: unknown[]; totalDocs: number }) =>
  fakeReq({
    collections: { pages: { useAsTitle: "title", drafts: true } },
    options,
    find: ({ collection }) =>
      collection === "payload-query-presets"
        ? { docs: [{ id: 7, where: { _status: { equals: "draft" } } }] }
        : rows,
  });

describe("work queue widget", () => {
  it.each([
    ["no queue", {}],
    ["an unknown key", { queue: "nope" }],
    ["an inherited key", { queue: "toString" }],
    ["a non-string value", { queue: { review: true } }],
    ["a number", { queue: 1 }],
  ])("shows the pick-one state and reads nothing for %s", async (_, widgetData) => {
    const req = reqWith({ docs: [], totalDocs: 0 });
    expect(await loadWorkQueue(req, widgetData)).toEqual({ kind: "pick" });
    expect(req.payload.find).not.toHaveBeenCalled();
  });

  it("counts the rows read's totalDocs and links the list with the preset", async () => {
    const req = reqWith({
      docs: [
        { id: "a", title: "About" },
        { id: "b", title: "" },
      ],
      totalDocs: 12,
    });
    const state = await loadWorkQueue(req, { queue: "review" });
    expect(state).toMatchObject({
      kind: "rows",
      totalDocs: 12,
      href: queueHref("/admin", "pages", 7),
      rows: [
        { key: "a", title: "About", href: "/admin/collections/pages/a" },
        { key: "b", title: "b", href: "/admin/collections/pages/b" },
      ],
    });
    const rowsRead = calls(req).find((args) => args.collection === "pages");
    expect(rowsRead).toMatchObject({
      where: { _status: { equals: "draft" } },
      draft: true,
      limit: 5,
      overrideAccess: false,
      user: req.user,
    });
    expect(req.payload.count).not.toHaveBeenCalled();
  });

  it("says which preset is missing", async () => {
    const req = fakeReq({ collections: { pages: {} }, options });
    expect(await loadWorkQueue(req, { queue: "review" })).toMatchObject({ kind: "missing" });
    expect(calls(req).map((args) => args.collection)).toEqual(["payload-query-presets"]);
  });

  it("renders the pick-one state in the frame", async () => {
    const req = reqWith({ docs: [], totalDocs: 0 });
    const element = await WorkQueueWidget({
      req,
      widgetData: { queue: 3 },
    } as unknown as WidgetServerProps);
    expect(element.props).toMatchObject({ empty: "adminKit:workQueuePick" });
  });

  it("turns a failed read into the frame's error state", async () => {
    const req = fakeReq({
      options,
      find: () => {
        throw new Error("db down");
      },
    });
    const element = await WorkQueueWidget({
      req,
      widgetData: { queue: "review" },
    } as unknown as WidgetServerProps);
    expect(element.props).toMatchObject({ error: "adminKit:widgetError" });
    expect(req.payload.logger.error).toHaveBeenCalled();
  });
});
