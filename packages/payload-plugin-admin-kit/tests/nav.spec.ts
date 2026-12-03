import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));
vi.mock("@payloadcms/ui", () => ({}));
vi.mock("../src/payload-compat.js", async (importOriginal) => ({
  viewerReq: (await importOriginal<typeof import("../src/payload-compat.js")>()).viewerReq,
  DefaultNav: () => null,
  getNavPrefs: async () => ({ groups: { Site: { open: false } } }),
  Logout: () => null,
  NavHamburger: () => null,
}));
vi.mock("../src/sidebar/ShellNav.js", () => ({
  ShellNav: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("payload", () => ({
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
vi.mock("../src/payload-compat.client.js", () => ({ SettingsMenuButton: () => null }));
vi.mock("../src/sidebar/SidebarClient.js", () => ({ SidebarClient: () => null }));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: ({ Component }: { Component?: unknown }) =>
    Component ? `rendered:${String(Component)}` : null,
}));
vi.mock("../src/data.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/data.js")>()),
  countAsViewer: vi.fn(async (_req: unknown, { where }: { where?: unknown }) => (where ? 3 : 12)),
  resolveQueue: vi.fn(async () => ({ presetId: 7, where: { _status: { equals: "draft" } } })),
}));

const { DefaultNav } = await import("../src/payload-compat.js");
const { ShellNav } = await import("../src/sidebar/ShellNav.js");
const { SidebarClient } = await import("../src/sidebar/SidebarClient.js");
const { countAsViewer, resolveQueue } = await import("../src/data.js");
const { createLocalReq } = await import("payload");
const { AdminKitNav } = await import("../src/sidebar/AdminKitNav.js");

type Props = Parameters<typeof AdminKitNav>[0];

const findElement = (node: ReactNode, type: unknown): ReactElement | undefined => {
  for (const child of Children.toArray(node)) {
    if (!isValidElement(child)) {
      continue;
    }
    if (child.type === type) {
      return child;
    }
    const found = findElement((child.props as { children?: ReactNode }).children, type);
    if (found) {
      return found;
    }
  }
  return undefined;
};

const props = (custom: Record<string, unknown>) =>
  ({
    i18n: { language: "en", fallbackLanguage: "en", t: (key: string) => key },
    payload: {
      config: {
        custom,
        routes: { admin: "/admin" },
        admin: { components: {} },
        collections: [{ slug: "pages", labels: { plural: "Pages" } }],
        globals: [],
      },
      importMap: {},
      logger: { error: vi.fn() },
    },
    permissions: { collections: { pages: { read: true, fields: {} } }, globals: {} },
    req: { user: { id: 1, role: "editor" } },
    visibleEntities: { collections: ["pages"], globals: [] },
    viewType: "list",
  }) as unknown as Props;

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

    const client = findElement(element, SidebarClient)?.props as unknown as {
      navPreferences: unknown;
      sidebar: Promise<unknown>;
    };
    expect(client.navPreferences).toEqual({ groups: { Site: { open: false } } });
    expect(client.sidebar).toBeInstanceOf(Promise);
    expect(await client.sidebar).toMatchObject({
      sections: [
        {
          groups: [
            {
              label: "Site",
              icon: "rendered:./icons#Site",
              entries: [
                { id: "nav-pages", href: "/admin/collections/pages?preset=", count: 12 },
                { id: "nav-queue-review", href: "/admin/collections/pages?preset=7", count: 3 },
              ],
            },
          ],
        },
      ],
    });
    expect(countAsViewer).toHaveBeenCalledWith(expect.anything(), {
      collection: "pages",
      where: { _status: { equals: "draft" } },
    });
  });

  it("reads each entry by position, and looks a shared queue up once", async () => {
    vi.mocked(resolveQueue).mockClear();
    vi.mocked(countAsViewer).mockClear();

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
                      { collection: "pages", count: { _status: { equals: "draft" } } },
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

    const client = findElement(element, SidebarClient)?.props as unknown as {
      sidebar: Promise<{ sections: { groups: { entries: { id: string; count?: number }[] }[] }[] }>;
    };
    const resolved = (await client.sidebar).sections[0]?.groups[0]?.entries;
    expect(resolved?.map((entry) => [entry.id, entry.count])).toEqual([
      ["nav-pages", 12],
      ["nav-pages-2", 3],
      ["nav-queue-review", 3],
      ["nav-queue-review-2", undefined],
    ]);
    expect(resolveQueue).toHaveBeenCalledTimes(1);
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
      user: { id: 1, role: "editor" },
    } as unknown as Props;

    const element = await AdminKitNav(given);

    const client = findElement(element, SidebarClient)?.props as unknown as {
      sidebar: Promise<unknown>;
    };
    await client.sidebar;
    expect(createLocalReq).toHaveBeenCalledWith(
      expect.objectContaining({ user: { id: 1, role: "editor" } }),
      given.payload
    );
    const built = vi.mocked(countAsViewer).mock.calls.at(-1)?.[0] as unknown as {
      headers: Headers;
    };
    expect(built.headers.get("cookie")).toBe("payload-tenant=tenant-2");
    expect(countAsViewer).toHaveBeenCalledWith(expect.objectContaining({ built: true }), {
      collection: "pages",
      where: undefined,
    });
  });

  it("renders the sidebar inside the kit's ShellNav instead of Payload's NavWrapper", async () => {
    const element = (await AdminKitNav(
      props({
        adminKit: {
          sidebar: {
            sections: [{ groups: [{ label: "Site", entries: [{ collection: "pages" }] }] }],
          },
        },
      })
    )) as ReactElement;

    expect(element.type).toBe(ShellNav);
    expect(findElement(element, SidebarClient)).toBeDefined();
  });

  it("shows the brand logo and hands the client no pinned links", async () => {
    const element = (await AdminKitNav(props(branded))) as ReactElement;

    expect(Object.keys(findElement(element, SidebarClient)?.props ?? {}).sort()).toEqual([
      "navPreferences",
      "sidebar",
    ]);
    const nav = findElement(element, "nav")?.props as { children: ReactNode[] };
    const brand = Children.toArray(nav.children).find(
      (child) => isValidElement(child) && "logo" in (child.props as object)
    ) as ReactElement<{ logo: unknown }>;
    expect(brand.props.logo).toEqual({ src: "/logo.svg", alt: "Brewline" });
  });
});
