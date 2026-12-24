import { scheduled, scheduledTargets } from "@focus-reactive/payload-plugin-admin-kit";
import type { Access, GlobalConfig, PayloadRequest, WidgetServerProps } from "payload";
import type { ReactElement } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type AdminKitBoot, bootAdminKit } from "./boot";

// Imported by path so these mocks apply: via the package export Node loads @payloadcms/ui's CSS and fails.
vi.mock("@payloadcms/ui", () => ({}));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: () => null,
}));

const { KitWidget } =
  await import("../../../../../packages/payload-plugin-admin-kit/dist/dashboard/KitWidget.js");

const NOW = new Date(Date.now() + 60 * 60 * 1000);
const MINUTE = 60 * 1000;

let kit: AdminKitBoot;
let editor: PayloadRequest;

const isAdmin = ({ req }: { req: PayloadRequest }) =>
  (req.user as { role?: string } | null)?.role === "admin";

const readUnlessHidden: Access = (args) => isAdmin(args) || { hidden: { not_equals: true } };
const updateUnlessLocked: Access = (args) => isAdmin(args) || { locked: { not_equals: true } };

const scheduledDrafts = { drafts: { schedulePublish: true } };

const global = (slug: string, access: GlobalConfig["access"]): GlobalConfig => ({
  slug,
  access,
  versions: scheduledDrafts,
  fields: [{ name: "text", type: "text" }],
});

const at = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE).toISOString();

const createPage = async (title: string, data: Record<string, unknown> = {}) =>
  kit.payload.create({ collection: "pages", data: { title, ...data } as never });

const schedule = async (
  minutes: number,
  input: Record<string, unknown>,
  extra: { queue?: string } = {}
) =>
  kit.payload.jobs.queue({
    task: "schedulePublish",
    input: { type: "publish", ...input } as never,
    waitUntil: new Date(at(minutes)),
    ...extra,
  });

const pageJob = (minutes: number, id: string | number, extra?: { queue?: string }) =>
  schedule(minutes, { doc: { relationTo: "pages", value: String(id) } }, extra);

const clearJobs = () =>
  kit.payload.delete({ collection: "payload-jobs", where: { id: { exists: true } } });

const widgetData = async () => {
  const view = (await KitWidget({
    req: editor,
    widgetSlug: "admin-kit-upcoming",
  } as unknown as WidgetServerProps)) as ReactElement<{ data: Promise<unknown> }>;
  return view.props.data;
};

const targets = (spec: Parameters<typeof scheduledTargets>[1] = {}) =>
  scheduledTargets(editor, spec, { now: NOW });

beforeAll(async () => {
  kit = await bootAdminKit({
    collections: [
      {
        slug: "pages",
        admin: { useAsTitle: "title" },
        access: { read: readUnlessHidden, update: updateUnlessLocked, create: () => true },
        versions: scheduledDrafts,
        fields: [
          { name: "title", type: "text" },
          { name: "hidden", type: "checkbox" },
          { name: "locked", type: "checkbox" },
        ],
      },
      {
        slug: "playground",
        admin: { useAsTitle: "title" },
        access: { read: isAdmin, update: isAdmin },
        versions: scheduledDrafts,
        fields: [{ name: "title", type: "text" }],
      },
    ],
    plugins: [
      (config) => ({
        ...config,
        globals: [
          ...(config.globals ?? []),
          global("header", { read: () => true, update: () => true }),
          global("footer", { read: isAdmin, update: isAdmin }),
          global("banner", { read: () => true, update: isAdmin }),
        ],
      }),
    ],
    adminKit: {
      dashboard: {
        widgets: { upcoming: scheduled({ label: "Scheduled publishing" }) },
        layouts: { default: [{ widget: "upcoming", width: "medium" }] },
      },
    },
  });
  editor = await kit.asUser(kit.users.editor);
}, 120_000);

afterAll(async () => {
  await kit?.teardown();
});

describe("scheduled publishing on real SQLite", () => {
  it("lists pending schedulePublish jobs only, soonest first", async () => {
    await clearJobs();
    const later = await createPage("Later");
    const sooner = await createPage("Sooner");
    const done = await createPage("Done");
    const failed = await createPage("Failed");
    const past = await createPage("Past");

    await pageJob(20, later.id);
    await pageJob(10, sooner.id);
    const completed = await pageJob(5, done.id);
    const errored = await pageJob(6, failed.id);
    await pageJob(-5, past.id);
    await kit.payload.update({
      collection: "payload-jobs",
      id: completed.id,
      data: { completedAt: new Date().toISOString() } as never,
    });
    await kit.payload.update({
      collection: "payload-jobs",
      id: errored.id,
      data: { hasError: true } as never,
    });

    const { items, incomplete } = await targets();

    expect(items.map((item) => item.title)).toEqual(["Sooner", "Later"]);
    expect(incomplete).toBe(false);
    expect(items[0]).toMatchObject({
      href: `/admin/collections/pages/${sooner.id}`,
      type: "publish",
      when: new Date(at(10)),
    });
  });

  it("titles a document from its latest draft, read as the viewer", async () => {
    await clearJobs();
    const page = await createPage("Published title", { _status: "published" });
    await kit.payload.update({
      collection: "pages",
      id: page.id,
      draft: true,
      data: { title: "Draft title" } as never,
    });
    await pageJob(1, page.id);

    const { items } = await targets();

    expect(items.map((item) => item.title)).toEqual(["Draft title"]);
  });

  it("lists all eleven scheduled documents of one collection", async () => {
    await clearJobs();
    const pages = [];
    for (let index = 1; index <= 11; index += 1) {
      pages.push(await createPage(`Page ${index}`));
    }
    for (const [index, page] of pages.entries()) {
      await pageJob(index + 1, page.id);
    }

    const { items, incomplete } = await targets();

    expect(items.map((item) => item.title)).toEqual(pages.map((page) => page.title));
    expect(incomplete).toBe(false);
  });

  it("drops a document the viewer cannot read and a collection they may not read", async () => {
    await clearJobs();
    const seen = await createPage("Seen");
    const hidden = await createPage("Hidden", { hidden: true });
    const play = await kit.payload.create({
      collection: "playground",
      data: { title: "Play" } as never,
    });
    await pageJob(1, seen.id);
    await pageJob(2, hidden.id);
    await schedule(3, { doc: { relationTo: "playground", value: String(play.id) } });

    expect((await targets()).items.map((item) => item.title)).toEqual(["Seen"]);

    const admin = await scheduledTargets(await kit.asUser(kit.users.admin), {}, { now: NOW });
    expect(admin.items.map((item) => item.title)).toEqual(["Seen", "Hidden", "Play"]);
  });

  it("lists a document only when the viewer may publish it, as Payload's Schedule drawer does", async () => {
    await clearJobs();
    const mine = await createPage("Mine");
    const locked = await createPage("Locked", { locked: true });
    await pageJob(1, mine.id);
    await pageJob(2, locked.id);

    expect((await targets()).items.map((item) => item.title)).toEqual(["Mine"]);
  });

  it("checks globals by reading them as the viewer, and keeps those the viewer may publish", async () => {
    await clearJobs();
    await schedule(1, { type: "unpublish", global: "header" });
    await schedule(2, { global: "footer" });
    await schedule(3, { global: "banner" });

    const { items } = await targets();

    expect(items).toEqual([
      expect.objectContaining({
        title: "Header",
        href: "/admin/globals/header",
        type: "unpublish",
      }),
    ]);
  });

  it("finds a readable job behind fifty unreadable ones", async () => {
    await clearJobs();
    const hidden = await createPage("Hidden behind", { hidden: true });
    const seen = await createPage("Seen behind");
    for (let minute = 1; minute <= 50; minute += 1) {
      await pageJob(minute, hidden.id);
    }
    await pageJob(51, seen.id);

    const { items, incomplete } = await targets();

    expect(items.map((item) => item.title)).toEqual(["Seen behind"]);
    expect(incomplete).toBe(false);
  });

  it("stops after five batches and says the list may be longer", async () => {
    await clearJobs();
    const hidden = await createPage("Hidden many", { hidden: true });
    for (let minute = 1; minute <= 251; minute += 1) {
      await pageJob(minute, hidden.id);
    }
    const seen = await createPage("Past the fifth batch");
    await pageJob(252, seen.id);

    const { items, incomplete } = await targets();

    expect(items).toEqual([]);
    expect(incomplete).toBe(true);
  });

  it("shows fifty rows and flags a longer list only when there are more than fifty", async () => {
    await clearJobs();
    const page = await createPage("Repeated");
    for (let minute = 1; minute <= 50; minute += 1) {
      await pageJob(minute, page.id);
    }
    const exact = await targets();
    expect(exact.items).toHaveLength(50);
    expect(exact.incomplete).toBe(false);

    await pageJob(51, page.id);
    const more = await targets();
    expect(more.items).toHaveLength(50);
    expect(more.incomplete).toBe(true);
  });

  it("narrows to the listed collections, globals and job queue", async () => {
    await clearJobs();
    const inQueue = await createPage("In queue");
    const otherQueue = await createPage("Other queue");
    await pageJob(1, inQueue.id, { queue: "scheduled-publish" });
    await pageJob(2, otherQueue.id);
    await schedule(3, { global: "header" }, { queue: "scheduled-publish" });

    const { items } = await targets({
      collections: ["pages"],
      globals: [],
      queue: "scheduled-publish",
    });

    expect(items.map((item) => item.title)).toEqual(["In queue"]);
  });

  it("gives the widget the moment of each publish, for the browser to show in the viewer's time zone", async () => {
    await clearJobs();
    const page = await createPage("Evening");
    await pageJob(90, page.id);

    expect(await widgetData()).toMatchObject({
      state: "ready",
      model: {
        rows: [{ title: "Evening", meta: "Publish", aside: { kind: "dateTime", date: at(90) } }],
      },
    });
  });

  it("does not say nothing is scheduled when it stopped before the end of the list", async () => {
    await clearJobs();
    expect(await widgetData()).toEqual({ state: "empty" });

    const hidden = await createPage("Hidden from the widget", { hidden: true });
    for (let minute = 1; minute <= 251; minute += 1) {
      await pageJob(minute, hidden.id);
    }
    expect(await widgetData()).toEqual({
      state: "empty",
      message: expect.stringContaining("more scheduled changes than this list can check"),
    });
  });
});
