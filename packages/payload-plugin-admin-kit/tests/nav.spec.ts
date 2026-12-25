import type { PayloadRequest } from "payload";
import type { ComponentProps, ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { kitOptions } from "../src/options";
import type { ResolvedSidebar } from "../src/types";
import type { ViewerListArgs } from "../src/viewer-list";
import { memoryLists } from "./viewer-list-memory";

const own = { readAt: 1, pins: ["collection:pages"], recents: [] };

vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));
vi.mock("@payloadcms/ui", () => ({}));
vi.mock("../src/payload-compat", async (importOriginal) => ({
  viewerReq: (await importOriginal<typeof import("../src/payload-compat")>()).viewerReq,
  DefaultNav: () => null,
  startsCollapsed: vi.fn(async () => true),
  listPreset: vi.fn(async () => undefined),
}));
vi.mock("../src/capabilities", () => ({
  holds: vi.fn(async () => true),
  openViewsOf: async () => new Set(),
}));
vi.mock("../src/sidebar/personal", () => ({ readPersonal: vi.fn(async () => own) }));
vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  createLocalReq: vi.fn(
    async ({ user, req }: { user: unknown; req?: object }, payload: unknown) => ({
      ...req,
      user,
      payload,
      built: true,
    })
  ),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "payload-tenant=tenant-2" }),
}));
vi.mock("../src/sidebar/SidebarNav", () => ({ SidebarNav: () => null }));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: ({ Component }: { Component?: unknown }) =>
    Component ? `rendered:${String(Component)}` : null,
}));

const pages = [
  ...Array.from({ length: 9 }, (_, index) => ({ id: index + 1, _status: "published" })),
  ...Array.from({ length: 3 }, (_, index) => ({ id: index + 10, _status: "draft" })),
];
const presets = [
  {
    id: 7,
    title: "Pages in review",
    relatedCollection: "pages",
    isShared: true,
    createdAt: "2026-11-01",
    where: { _status: { equals: "draft" } },
  },
];
const memories = new WeakMap<object, ReturnType<typeof memoryLists>>();
const memoryOf = (req: PayloadRequest) => {
  const known = memories.get(req);
  if (known) {
    return known;
  }
  const memory = memoryLists(
    { pages, "payload-query-presets": presets },
    { options: kitOptions(req.payload.config) }
  );
  memories.set(req, memory);
  return memory;
};

vi.mock("../src/viewer-list", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/viewer-list")>()),
  viewerList: vi.fn((req: PayloadRequest, args: ViewerListArgs) => memoryOf(req).open(args)),
}));
vi.mock("../src/saved-view", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/saved-view")>()),
  savedViews: (req: PayloadRequest) => memoryOf(req).savedViews,
}));

const { DefaultNav } = await import("../src/payload-compat");
const { SidebarNav } = await import("../src/sidebar/SidebarNav");
const { holds } = await import("../src/capabilities");
const { readPersonal } = await import("../src/sidebar/personal");
const { viewerList } = await import("../src/viewer-list");
const { listPreset, startsCollapsed } = await import("../src/payload-compat");
const { createLocalReq } = await import("payload");
const { AdminKitNav } = await import("../src/sidebar/AdminKitNav");

type Props = Parameters<typeof AdminKitNav>[0];

type ClientProps = Omit<ComponentProps<typeof SidebarNav>, "sidebar"> & {
  sidebar: Promise<ResolvedSidebar>;
};

const clientOf = (element: unknown): ClientProps => {
  const { type, props: given } = element as ReactElement<ClientProps>;
  expect(type).toBe(SidebarNav);
  return given;
};

const viewer = { id: 1, collection: "users", email: "ann@kit.test", role: "editor" };

const props = (
  custom: Record<string, unknown>,
  open: Record<string, unknown> = {},
  components: Record<string, unknown> = {}
) => {
  const payload = {
    config: {
      custom,
      routes: { admin: "/admin", api: "/api" },
      admin: { components },
      collections: [{ slug: "pages", labels: { plural: "Pages" } }],
      globals: [],
    },
    collections: { users: { config: { admin: { useAsTitle: "email" } } } },
    importMap: {},
    logger: { error: vi.fn() },
  };
  return {
    i18n: { language: "en", fallbackLanguage: "en", t: (key: string) => key },
    payload,
    permissions: { collections: { pages: { read: true, fields: {} } }, globals: {} },
    req: { user: viewer, payload },
    visibleEntities: { collections: ["pages"], globals: [] },
    viewType: "list",
    user: viewer,
    ...open,
  } as unknown as Props;
};

const branded = {
  adminKit: {
    branding: { logo: { src: "/logo.svg", alt: "Brewline" } },
    sidebar: { sections: [{ groups: [{ label: "Site", entries: [{ collection: "pages" }] }] }] },
  },
};

describe("AdminKitNav", () => {
  it("returns Payload's DefaultNav with the props it was given when there is no sidebar option", async () => {
    const given = props({ adminKit: {} });

    const element = (await AdminKitNav(given)) as ReactElement;

    expect(element.type).toBe(DefaultNav);
    expect(element.props).toEqual(given);
  });

  it("resolves a configured sidebar as the viewer and hands it to the client", async () => {
    const element = await AdminKitNav(
      props({
        adminKit: {
          queues: {
            review: { collection: "pages", preset: "Pages in review", label: "Pages in review" },
          },
          sidebar: {
            sections: [
              {
                groups: [
                  {
                    label: "Site",
                    icon: "./icons#Site",
                    entries: [
                      { collection: "pages", count: true },
                      { queue: "review", count: true },
                    ],
                  },
                ],
              },
            ],
          },
        },
      })
    );

    const client = clientOf(element);
    expect(client.startCollapsed).toBe(true);
    expect(client.sidebar).toBeInstanceOf(Promise);
    expect(await client.sidebar).toMatchObject({
      personal: own,
      sections: [
        {
          groups: [
            {
              label: "Site",
              icon: "rendered:./icons#Site",
              entries: [
                { id: "nav-pages", href: 'memory:pages?{"collection":"pages"}', count: 12 },
                {
                  id: "nav-queue-review",
                  href: 'memory:pages?{"collection":"pages","savedView":{"id":7,"where":{"_status":{"equals":"draft"}},"sort":"createdAt"}}',
                  count: 3,
                  active: { preset: "7" },
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("reads each entry by itself, and looks a shared queue up once", async () => {
    const element = await AdminKitNav(
      props({
        adminKit: {
          queues: {
            review: { collection: "pages", preset: "Pages in review", label: "Pages in review" },
          },
          sidebar: {
            sections: [
              {
                groups: [
                  {
                    label: "Site",
                    entries: [
                      { collection: "pages", count: true },
                      { collection: "pages" },
                      { queue: "review", count: true },
                      { queue: "review" },
                    ],
                  },
                ],
              },
            ],
          },
        },
      })
    );

    const client = clientOf(element);
    const resolved = (await client.sidebar).sections[0]?.groups[0]?.entries;
    expect(resolved?.map((entry) => [entry.id, entry.count])).toEqual([
      ["nav-pages", 12],
      ["nav-pages-2", undefined],
      ["nav-queue-review", 3],
      ["nav-queue-review-2", undefined],
    ]);
    const req = vi.mocked(viewerList).mock.calls.at(-1)?.[0] as PayloadRequest;
    expect(memoryOf(req).lookups).toEqual([{ collection: "pages", title: "Pages in review" }]);
  });

  describe("when a read fails or never answers", () => {
    const counted = {
      adminKit: {
        queues: {
          review: { collection: "pages", preset: "Pages in review", label: "Pages in review" },
        },
        sidebar: {
          sections: [
            {
              groups: [
                {
                  label: "Site",
                  entries: [
                    { collection: "pages", count: true },
                    { queue: "review", count: true },
                    { global: "header" },
                  ],
                },
              ],
            },
          ],
        },
      },
    };
    const given = () => {
      const base = props(counted, {
        params: { segments: ["collections", "pages"] },
        searchParams: {},
      });
      Object.assign(base.permissions as object, { globals: { header: { read: true } } });
      Object.assign(base.visibleEntities as object, { globals: ["header"] });
      return base;
    };
    const down = () => Promise.reject(new Error("database is down"));
    const hangs = () => new Promise<never>(() => undefined);
    const shown = async (nav: Props) => {
      const rendered = AdminKitNav(nav);
      await vi.advanceTimersByTimeAsync(60_000);
      const client = clientOf(await rendered);
      await vi.advanceTimersByTimeAsync(60_000);
      return { ...client, sidebar: await client.sidebar };
    };
    const entriesOf = ({ sidebar }: { sidebar: ResolvedSidebar }) =>
      sidebar.sections[0]?.groups[0]?.entries.map(({ id, count }) => [id, count]);
    const logged = (nav: Props) =>
      vi
        .mocked(nav.payload.logger.error)
        .mock.calls.map(([entry]) => (entry as { msg: string }).msg);

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      expect(vi.getTimerCount()).toBe(0);
      vi.useRealTimers();
    });

    it.each([
      ["fails", down],
      ["never answers", hangs],
    ])("keeps every entry, without its number, when a count %s", async (_, count) => {
      const nav = given();
      const { open } = memoryOf(nav.req as PayloadRequest);
      memoryOf(nav.req as PayloadRequest).open = (args) => ({ ...open(args), count });
      vi.mocked(viewerList).mockImplementationOnce((_req, args) => ({ ...open(args), count }));

      expect(entriesOf(await shown(nav))).toEqual([
        ["nav-pages", undefined],
        ["nav-queue-review", 3],
        ["nav-global-header", undefined],
      ]);
      expect(logged(nav)).toEqual(['admin-kit: sidebar read failed for collection "pages"']);
    });

    it("keeps a queue's entry when only its count never answers", async () => {
      const nav = given();
      const { savedViews } = memoryOf(nav.req as PayloadRequest);
      const { queue } = savedViews;
      savedViews.queue = async (key) => {
        const view = await queue(key);
        return view && { ...view, list: { ...view.list, count: hangs } };
      };

      expect(entriesOf(await shown(nav))?.[1]).toEqual(["nav-queue-review", undefined]);
    });

    it.each([
      ["fails", down],
      ["never answers", hangs],
    ])(
      "shows the sidebar without pins and recent documents when their read %s",
      async (_, read) => {
        vi.mocked(readPersonal).mockImplementationOnce(read);

        const nav = given();
        const { sidebar } = await shown(nav);
        expect(sidebar.personal).toBeUndefined();
        expect(sidebar.sections).toHaveLength(1);
        expect(logged(nav)).toEqual([
          "admin-kit: sidebar read failed for the viewer's pins and recent documents",
        ]);
      }
    );

    it.each([
      ["fails", down],
      ["never answers", hangs],
    ])("shows the sidebar when a preference read %s", async (_, read) => {
      vi.mocked(startsCollapsed).mockImplementationOnce(read);
      vi.mocked(listPreset).mockImplementationOnce(read);

      const nav = given();
      const { startCollapsed, sidebar } = await shown(nav);
      expect(startCollapsed).toBeUndefined();
      expect(sidebar.sections).toHaveLength(1);
      expect(sidebar).toMatchObject({ current: { preset: "" } });
      expect(logged(nav)).toHaveLength(2);
    });
  });

  it("builds the viewer's request from the user when Payload passes none (not-found page)", async () => {
    const options = {
      adminKit: {
        sidebar: {
          sections: [
            { groups: [{ label: "Site", entries: [{ collection: "pages", count: true }] }] },
          ],
        },
      },
    };
    const given = {
      ...props(options),
      req: undefined,
    } as unknown as Props;

    const client = clientOf(await AdminKitNav(given));
    await client.sidebar;
    expect(createLocalReq).toHaveBeenCalledWith(
      expect.objectContaining({ user: viewer }),
      given.payload
    );
    const [built, args] = vi.mocked(viewerList).mock.calls.at(-1) ?? [];
    expect((built as unknown as { headers: Headers }).headers.get("cookie")).toBe(
      "payload-tenant=tenant-2"
    );
    expect(built).toMatchObject({ built: true });
    expect(args).toEqual({ collection: "pages" });
  });

  describe("the open list's saved view", () => {
    const queued = {
      adminKit: {
        queues: {
          review: { collection: "pages", preset: "Pages in review", label: "Pages in review" },
        },
        sidebar: { sections: [{ groups: [{ label: "Site", entries: [{ queue: "review" }] }] }] },
      },
    };
    const currentOf = async (open: Record<string, unknown>) => {
      const { sidebar } = clientOf(await AdminKitNav(props(queued, open)));
      return (await sidebar).current;
    };
    const pagesList = { params: { segments: ["collections", "pages"] } };

    it("takes the stored preset when the URL has none", async () => {
      vi.mocked(listPreset).mockResolvedValueOnce(7);

      expect(await currentOf({ ...pagesList, searchParams: {} })).toEqual({
        path: "/admin/collections/pages",
        preset: "7",
      });
    });

    it("takes the URL preset over the stored one, an empty one meaning none", async () => {
      vi.mocked(listPreset).mockClear();

      expect(await currentOf({ ...pagesList, searchParams: { preset: "" } })).toEqual({
        path: "/admin/collections/pages",
        preset: "",
      });
      expect(listPreset).not.toHaveBeenCalled();
    });

    it("drops a stored preset the viewer can no longer read", async () => {
      vi.mocked(listPreset).mockResolvedValueOnce(99);

      expect(await currentOf({ ...pagesList, searchParams: {} })).toEqual({
        path: "/admin/collections/pages",
        preset: "",
      });
    });

    it("reads no preference off a collection's list", async () => {
      vi.mocked(listPreset).mockClear();

      expect(
        await currentOf({ params: { segments: ["collections", "pages", "4"] }, searchParams: {} })
      ).toBeUndefined();
      expect(listPreset).not.toHaveBeenCalled();
    });
  });

  it("reads no pins or recent documents for a viewer without the capability", async () => {
    vi.mocked(readPersonal).mockClear();
    vi.mocked(holds).mockResolvedValueOnce(false);

    expect((await clientOf(await AdminKitNav(props(branded))).sidebar).personal).toBeUndefined();
    expect(readPersonal).not.toHaveBeenCalled();
  });

  it("hands the client the logo, the viewer and the project's own nav components", async () => {
    const components = {
      afterNav: ["./nav#After"],
      afterNavLinks: ["./nav#AfterLinks"],
      beforeNav: ["./nav#Before"],
      beforeNavLinks: ["./nav#BeforeLinks"],
      logout: { Button: "./nav#Bye" },
      settingsMenu: ["./nav#Item"],
    };
    const given = props(branded, { locale: { code: "de" } }, components);

    expect(clientOf(await AdminKitNav(given))).toMatchObject({
      afterLinks: ["rendered:./nav#AfterLinks", "rendered:./nav#After"],
      beforeLinks: ["rendered:./nav#Before", "rendered:./nav#BeforeLinks"],
      endpoint: "/api/admin-kit/sidebar?locale=de",
      logo: { src: "/logo.svg", alt: "Brewline" },
      logoutButton: "rendered:./nav#Bye",
      settingsMenu: ["rendered:./nav#Item"],
      viewer: { key: "users:1", name: "ann@kit.test" },
    });
    expect(clientOf(await AdminKitNav(props(branded))).logoutButton).toBeNull();
  });

  it("hands over the links the viewer sees before their numbers are read", async () => {
    const { outline } = clientOf(await AdminKitNav(props(branded)));

    expect(outline[0]?.groups[0]?.entries).toMatchObject([
      { id: "nav-pages", label: "Pages", count: undefined },
    ]);
  });
});
