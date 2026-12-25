import type { PayloadRequest } from "payload";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ActionProps } from "../src/payload-compat";
import type { AdminKitOptions } from "../src/types";
import type { ViewerListArgs } from "../src/viewer-list";
import { configReq, memoryLists, readable } from "./viewer-list-memory";

const memory = vi.hoisted(() => ({ lists: undefined as unknown }));
const lists = () => memory.lists as ReturnType<typeof memoryLists>;

vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));
vi.mock("@payloadcms/ui", () => ({}));
vi.mock("../src/capabilities", () => ({
  holds: async () => true,
  openViewsOf: async () => new Set(),
}));
vi.mock("../src/topbar/SearchDialog", () => ({ SearchDialog: () => null }));
vi.mock("../src/viewer-list", async (original) => ({
  ...(await original<typeof import("../src/viewer-list")>()),
  viewerList: (_req: PayloadRequest, args: ViewerListArgs) => lists().open(args),
}));
vi.mock("../src/saved-view", async (original) => ({
  ...(await original<typeof import("../src/saved-view")>()),
  savedViews: () => lists().savedViews,
}));

const { SearchAction } = await import("../src/topbar/SearchAction");

const preset = {
  id: 7,
  title: "Pages in review",
  relatedCollection: "pages",
  isShared: true,
  where: { _status: { equals: "draft" } },
};

const options: AdminKitOptions = {
  queues: { review: { collection: "pages", preset: "Pages in review", label: "In review" } },
  sidebar: {
    sections: [
      {
        groups: [
          {
            label: "Content",
            entries: [
              { queue: "review", count: true },
              { collection: "pages", count: true },
            ],
          },
        ],
      },
    ],
  },
};

const goTo = async (presets: (typeof preset)[], kit = options) => {
  memory.lists = memoryLists({ "payload-query-presets": presets }, { options: kit });
  const req = configReq({ collections: { pages: { label: "Page" } }, options: kit });
  Object.assign(req.payload.config.routes, { api: "/api" });
  const dialog = (await SearchAction({
    i18n: req.i18n,
    payload: req.payload,
    permissions: readable("pages"),
    req,
    user: req.user,
    visibleEntities: { collections: ["pages"], globals: [] },
  } as unknown as ActionProps)) as ReactElement<{ goTo: { label: string; href: string }[] }>;
  return dialog.props.goTo;
};

describe("the Go to entries of ⌘K", () => {
  it("open a queue with its saved view, and count nothing", async () => {
    const [, queue, pages] = await goTo([preset]);

    expect(queue).toMatchObject({ label: "In review" });
    expect(queue?.href).toContain('"savedView":{"id":7');
    expect(pages).toEqual({ label: "Pages", href: "/admin/collections/pages?preset=&sort=" });
    expect(lists().asked).toEqual([]);
  });

  it("open a plain list, not its queue, in a kit without a sidebar", async () => {
    const [, pages] = await goTo([preset], { queues: options.queues });

    expect(pages).toEqual({ label: "Pages", href: "/admin/collections/pages?preset=&sort=" });
  });

  it("leave out a queue whose preset is missing, as the sidebar does", async () => {
    expect((await goTo([])).map(({ label }) => label)).toEqual(["general:dashboard", "Pages"]);
  });
});
