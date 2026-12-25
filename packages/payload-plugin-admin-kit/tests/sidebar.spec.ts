// @vitest-environment jsdom
import type { I18nClient } from "@payloadcms/translations";
import { act, cleanup, fireEvent, render, type RenderResult, screen } from "@testing-library/react";
import type { Config, SanitizedConfig, SanitizedPermissions } from "payload";
import { createElement } from "react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { activeEntries, isCurrentPage, needsReload, openPreset } from "../src/sidebar/active";
import { applySidebar, sidebarWarnings } from "../src/sidebar/config";
import { type EntryRead, resolveSidebar, type ResolveArgs } from "../src/sidebar/resolve";
import type { AdminKitOptions, ResolvedSidebar, SidebarEntry } from "../src/types";

const navigation = { pathname: "/admin", preset: "" };
const ui = { folders: false };
const setPreference = vi.fn(async () => undefined);
const nav = { hydrated: true, navOpen: true, navRef: { current: null }, shouldAnimate: false };

vi.mock("next/navigation.js", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () =>
    new URLSearchParams(navigation.preset ? { preset: navigation.preset } : {}),
}));
vi.mock("@payloadcms/ui", () => ({
  ChevronIcon: () => null,
  useConfig: () => ({
    config: {
      routes: { admin: "/admin" },
      admin: { routes: { browseByFolder: "/browse-by-folder" } },
      folders: { browseByFolder: ui.folders },
    },
  }),
  useNav: () => nav,
  usePreferences: () => ({ setPreference }),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../src/payload-compat.client", () => ({
  Link: ({ children, prefetch: _prefetch, ...props }: Record<string, unknown>) =>
    createElement("a", props, children as never),
}));

const { SidebarClient } = await import("../src/sidebar/SidebarClient");
const { ShellNav } = await import("../src/sidebar/ShellNav");

const config = {
  routes: { admin: "/admin" },
  collections: [
    { slug: "pages", labels: { plural: "Pages", singular: "Page" } },
    { slug: "posts", labels: { plural: "Posts", singular: "Post" } },
    { slug: "playground", labels: { plural: "Playground", singular: "Playground" } },
  ],
  globals: [{ slug: "header", label: "Header" }],
} as unknown as SanitizedConfig;

const readAll = {
  collections: {
    pages: { read: true, fields: {} },
    posts: { read: true, fields: {} },
    playground: { read: true, fields: {} },
  },
  globals: { header: { read: true, fields: {} } },
} as SanitizedPermissions;

const i18n = {
  language: "en",
  fallbackLanguage: "en",
  t: (key: string) => key,
} as unknown as I18nClient;

const configured = (options: AdminKitOptions): SidebarEntry[] =>
  (options.sidebar?.sections ?? []).flatMap((section) =>
    section.groups.flatMap((group) => group.entries)
  );

const resolve = (
  options: AdminKitOptions,
  overrides: Partial<ResolveArgs> = {},
  reads: (EntryRead | undefined)[] = []
): ResolvedSidebar =>
  resolveSidebar({
    options,
    config,
    permissions: readAll,
    visibleEntities: { collections: ["pages", "posts", "playground"], globals: ["header"] },
    roles: ["editor"],
    openViews: new Set(["team"]),
    i18n,
    reads: new Map(
      configured(options).flatMap((entry, index) => {
        const read = reads[index];
        return read ? [[entry, read] as const] : [];
      })
    ),
    renderIcon: (icon) => (icon ? `icon:${String(icon)}` : null),
    ...overrides,
  });

const queueRead = (id: number): EntryRead => ({
  href: `/admin/collections/pages?preset=${id}`,
  preset: String(id),
});

const entries = (sidebar: ResolvedSidebar) =>
  sidebar.sections.flatMap((section) => section.groups.flatMap((group) => group.entries));

const queues = {
  review: { collection: "pages", preset: "Pages in review", label: "Pages in review" },
  drafts: { collection: "pages", preset: "Draft pages", label: "Draft pages" },
};

describe("resolveSidebar", () => {
  it("keeps the configured order of sections, groups and entries, with section titles", () => {
    const sidebar = resolve({
      sidebar: {
        sections: [
          {
            title: "Content",
            groups: [
              { label: "Site", entries: [{ collection: "posts" }, { collection: "pages" }] },
              { label: "Settings", entries: [{ global: "header" }] },
            ],
          },
          { groups: [{ label: "Lab", entries: [{ collection: "playground" }] }] },
        ],
      },
    });

    expect(sidebar.sections.map((section) => section.title)).toEqual(["Content", undefined]);
    expect(sidebar.sections[0]?.groups.map((group) => group.label)).toEqual(["Site", "Settings"]);
    expect(entries(sidebar).map((entry) => entry.label)).toEqual([
      "Posts",
      "Pages",
      "Header",
      "Playground",
    ]);
  });

  it("renders icons for groups and entries", () => {
    const sidebar = resolve({
      sidebar: {
        sections: [
          {
            groups: [
              {
                label: "Site",
                icon: "./icons#Site",
                entries: [{ collection: "pages", icon: "./icons#Page" }],
              },
            ],
          },
        ],
      },
    });

    expect(sidebar.sections[0]?.groups[0]?.icon).toBe("icon:./icons#Site");
    expect(entries(sidebar)[0]?.icon).toBe("icon:./icons#Page");
  });

  it("filters sections, groups and entries by the viewer's roles", () => {
    const options: AdminKitOptions = {
      sidebar: {
        sections: [
          {
            title: "Admin",
            roles: ["admin"],
            groups: [{ label: "A", entries: [{ collection: "posts" }] }],
          },
          {
            groups: [
              { label: "Admin group", roles: ["admin"], entries: [{ collection: "posts" }] },
              {
                label: "Mixed",
                entries: [{ collection: "pages" }, { collection: "posts", roles: ["admin"] }],
              },
            ],
          },
        ],
      },
    };

    const editor = resolve(options);
    expect(editor.sections.map((section) => section.title)).toEqual([undefined]);
    expect(editor.sections[0]?.groups.map((group) => group.label)).toEqual(["Mixed"]);
    expect(entries(editor).map((entry) => entry.id)).toEqual(["nav-pages"]);

    const admin = resolve(options, { roles: ["admin"] });
    expect(admin.sections.map((section) => section.title)).toEqual(["Admin", undefined]);
    expect(entries(admin).map((entry) => entry.id)).toEqual([
      "nav-posts",
      "nav-posts-2",
      "nav-pages",
      "nav-posts-3",
    ]);
  });

  it("drops a collection the viewer cannot read, even when placed for their role", () => {
    const sidebar = resolve(
      {
        sidebar: {
          sections: [
            {
              groups: [
                {
                  label: "Site",
                  roles: ["editor"],
                  entries: [{ collection: "pages" }, { collection: "playground" }],
                },
              ],
            },
          ],
        },
      },
      {
        permissions: {
          ...readAll,
          collections: { ...readAll.collections, playground: { fields: {} } },
        } as SanitizedPermissions,
      }
    );

    expect(entries(sidebar).map((entry) => entry.id)).toEqual(["nav-pages"]);
  });

  it("drops an entity that is not among the visible entities", () => {
    const sidebar = resolve(
      {
        sidebar: {
          sections: [
            {
              groups: [{ label: "Site", entries: [{ collection: "pages" }, { global: "header" }] }],
            },
          ],
        },
      },
      { visibleEntities: { collections: ["pages"], globals: [] } }
    );

    expect(entries(sidebar).map((entry) => entry.id)).toEqual(["nav-pages"]);
  });

  it("links a global as its document with the stock element id", () => {
    const [header] = entries(
      resolve({
        sidebar: {
          sections: [{ groups: [{ label: "Settings", entries: [{ global: "header" }] }] }],
        },
      })
    );

    expect(header).toMatchObject({
      id: "nav-global-header",
      href: "/admin/globals/header",
      active: "path",
    });
  });

  it("keeps the stock element id and link for a plain collection", () => {
    const [pages] = entries(
      resolve({
        sidebar: {
          sections: [{ groups: [{ label: "Site", entries: [{ collection: "pages" }] }] }],
        },
      })
    );

    expect(pages).toMatchObject({
      id: "nav-pages",
      href: "/admin/collections/pages",
      label: "Pages",
    });
  });

  it("links a queue to its list with the preset id, and drops it when the preset is missing", () => {
    const options: AdminKitOptions = {
      queues,
      sidebar: {
        sections: [
          {
            groups: [
              { label: "Work", entries: [{ queue: "review", count: true }, { queue: "drafts" }] },
            ],
          },
        ],
      },
    };

    const sidebar = resolve(options, {}, [{ ...queueRead(7), count: 3 }]);

    expect(entries(sidebar)).toEqual([
      expect.objectContaining({
        id: "nav-queue-review",
        href: "/admin/collections/pages?preset=7",
        label: "Pages in review",
        count: 3,
        active: { preset: "7" },
      }),
    ]);
  });

  it("drops a queue whose collection the viewer cannot read", () => {
    const sidebar = resolve(
      {
        queues,
        sidebar: { sections: [{ groups: [{ label: "Work", entries: [{ queue: "review" }] }] }] },
      },
      {
        permissions: {
          ...readAll,
          collections: { ...readAll.collections, pages: { fields: {} } },
        } as SanitizedPermissions,
      },
      [queueRead(7)]
    );

    expect(entries(sidebar)).toEqual([]);
  });

  it("shows a count only when the entry asks for one", () => {
    const sidebar = resolve(
      {
        sidebar: {
          sections: [
            {
              groups: [
                {
                  label: "Site",
                  entries: [{ collection: "pages", count: true }, { collection: "posts" }],
                },
              ],
            },
          ],
        },
      },
      {},
      [{ count: 12 }, { count: 4 }]
    );

    expect(entries(sidebar).map((entry) => entry.count)).toEqual([12, undefined]);
  });

  it("links a view to its path and hides it from a viewer without its capability", () => {
    const options: AdminKitOptions = {
      views: {
        team: { path: "/team-overview", Component: "./Team#Team", label: "Team" },
      },
      sidebar: {
        sections: [
          {
            groups: [
              { label: "Team", entries: [{ view: "team" }, { view: "team", roles: ["editor"] }] },
            ],
          },
        ],
      },
    };

    expect(entries(resolve(options, { roles: ["admin"] }))).toEqual([
      expect.objectContaining({ id: "nav-view-team", href: "/admin/team-overview", label: "Team" }),
    ]);
    expect(entries(resolve(options, { openViews: new Set(["reports"]) }))).toEqual([]);
  });

  it("clears the queue's preset and order on the plain entry of a collection with a queue", () => {
    const sidebar = resolve(
      {
        queues,
        sidebar: {
          sections: [
            { groups: [{ label: "Work", entries: [{ queue: "review" }] }] },
            {
              groups: [
                { label: "Site", entries: [{ collection: "pages" }, { collection: "posts" }] },
              ],
            },
          ],
        },
      },
      {},
      [queueRead(7)]
    );

    expect(entries(sidebar).map((entry) => entry.href)).toEqual([
      "/admin/collections/pages?preset=7",
      "/admin/collections/pages?preset=&sort=",
      "/admin/collections/posts",
    ]);
  });

  it("takes no filtered count on a collection entry: that is a queue", () => {
    const filtered: SidebarEntry = {
      collection: "pages",
      // @ts-expect-error A filtered count belongs to a queue, whose list shows the same rows.
      count: { _status: { equals: "draft" } },
    };
    expect(filtered).toBeDefined();
  });

  it("keeps two entries for one collection apart: own count, own element id", () => {
    const sidebar = resolve(
      {
        sidebar: {
          sections: [
            {
              groups: [
                {
                  label: "Pages",
                  entries: [
                    { collection: "pages", count: true },
                    { collection: "pages", label: "Drafts", count: true },
                    { collection: "pages" },
                  ],
                },
              ],
            },
          ],
        },
      },
      {},
      [{ count: 12 }, { count: 3 }]
    );

    expect(entries(sidebar).map((entry) => [entry.id, entry.count])).toEqual([
      ["nav-pages", 12],
      ["nav-pages-2", 3],
      ["nav-pages-3", undefined],
    ]);
  });

  it("reserves the icon slot in a group where some entry has an icon", () => {
    const group = (icons: [string | undefined, string | undefined], groupIcon?: string) =>
      resolve({
        sidebar: {
          sections: [
            {
              groups: [
                {
                  label: "Site",
                  icon: groupIcon,
                  entries: [
                    { collection: "pages", icon: icons[0] },
                    { collection: "posts", icon: icons[1] },
                  ],
                },
              ],
            },
          ],
        },
      }).sections[0]?.groups[0]?.reserveIcon;

    expect(group(["./icons#Page", undefined])).toBe(true);
    expect(group([undefined, undefined])).toBe(false);
    expect(group([undefined, undefined], "./icons#Site")).toBe(false);
  });

  it("leaves out the collections and globals listed in settings.entries", () => {
    const sidebar = resolve({
      sidebar: {
        sections: [
          {
            title: "Admin",
            groups: [
              { label: "Team", entries: [{ collection: "playground" }, { global: "header" }] },
            ],
          },
          {
            groups: [
              { label: "Site", entries: [{ collection: "pages" }, { collection: "posts" }] },
            ],
          },
        ],
      },
      settings: {
        entries: [{ collection: "playground" }, { global: "header" }, { collection: "posts" }],
      },
    });

    expect(sidebar.sections.map((section) => section.title)).toEqual([undefined]);
    expect(entries(sidebar).map((entry) => entry.id)).toEqual(["nav-pages"]);
  });

  it("drops groups and sections left empty", () => {
    const sidebar = resolve({
      sidebar: {
        sections: [
          { title: "Gone", groups: [{ label: "Nothing", entries: [{ collection: "missing" }] }] },
          {
            groups: [
              { label: "Site", entries: [{ collection: "pages" }] },
              { label: "Empty", entries: [] },
            ],
          },
        ],
      },
    });

    expect(sidebar.sections).toHaveLength(1);
    expect(sidebar.sections[0]?.groups.map((group) => group.label)).toEqual(["Site"]);
  });
});

describe("activeEntries", () => {
  const sidebar = resolve(
    {
      queues,
      sidebar: {
        sections: [
          {
            groups: [
              {
                label: "Pages",
                entries: [{ collection: "pages" }, { queue: "review" }, { queue: "drafts" }],
              },
            ],
          },
        ],
      },
    },
    {},
    [undefined, queueRead(7), queueRead(9)]
  );
  const all = entries(sidebar);
  const activeIds = (pathname: string, preset = "") =>
    [...activeEntries(all, pathname, preset)].map((entry) => entry.id);

  it("gives two queues on one collection different hrefs", () => {
    expect(all[1]?.href).not.toBe(all[2]?.href);
  });

  it("marks only the queue whose preset id is in the URL, and not the plain entry", () => {
    expect(activeIds("/admin/collections/pages", "9")).toEqual(["nav-queue-drafts"]);
    expect(activeIds("/admin/collections/pages", "7")).toEqual(["nav-queue-review"]);
  });

  it("marks the plain entry when no queue preset is in the URL, including its documents", () => {
    expect(activeIds("/admin/collections/pages")).toEqual(["nav-pages"]);
    expect(activeIds("/admin/collections/pages/12", "7")).toEqual(["nav-pages"]);
  });

  it("does not mark a collection whose slug only starts the same way", () => {
    expect(activeIds("/admin/collections/pages-archive")).toEqual([]);
  });
});

describe("openPreset", () => {
  const current = { path: "/admin/collections/pages", preset: "7" };

  it("takes the server's preset on the list it was worked out for, whatever the URL says", () => {
    expect(openPreset(current, "/admin/collections/pages", null)).toBe("7");
    expect(openPreset({ ...current, preset: "" }, "/admin/collections/pages", "9")).toBe("");
  });

  it("falls back to the URL preset on any other page", () => {
    expect(openPreset(current, "/admin/collections/posts", "5")).toBe("5");
    expect(openPreset(undefined, "/admin/collections/pages", null)).toBe("");
  });
});

describe("collection entry links", () => {
  it("uses the link read for a counted entry, so the count and its list agree", () => {
    const sidebar = resolve(
      {
        sidebar: {
          sections: [
            {
              groups: [
                {
                  label: "Site",
                  entries: [{ collection: "posts", count: true }, { collection: "pages" }],
                },
              ],
            },
          ],
        },
      },
      {},
      [{ count: 4, href: "/admin/collections/posts?preset=" }]
    );

    expect(entries(sidebar).map((entry) => [entry.href, entry.count])).toEqual([
      ["/admin/collections/posts?preset=", 4],
      ["/admin/collections/pages", undefined],
    ]);
  });
});

describe("same-list navigation", () => {
  const sidebar = resolve(
    {
      queues,
      sidebar: {
        sections: [
          {
            groups: [
              {
                label: "Pages",
                entries: [{ collection: "pages" }, { queue: "review" }, { collection: "posts" }],
              },
            ],
          },
        ],
      },
    },
    {},
    [undefined, queueRead(7)]
  );
  const [plain, queue, posts] = entries(sidebar);

  it("renders the plain entry as the current page only on the unfiltered list", () => {
    expect(plain && isCurrentPage(plain, "/admin/collections/pages", "")).toBe(true);
    expect(plain && isCurrentPage(plain, "/admin/collections/pages", "7")).toBe(false);
    expect(plain && isCurrentPage(plain, "/admin/collections/pages/12", "")).toBe(false);
    expect(queue && isCurrentPage(queue, "/admin/collections/pages", "7")).toBe(false);
  });

  it("keeps an entry without a preset in its link the current page whatever the list shows", () => {
    expect(posts && isCurrentPage(posts, "/admin/collections/posts", "")).toBe(true);
    expect(posts && isCurrentPage(posts, "/admin/collections/posts", "5")).toBe(true);
  });

  it("asks for a full page load to leave a queue for the plain list, and between queues", () => {
    expect(plain && needsReload(plain, "/admin/collections/pages", "7")).toBe(true);
    expect(queue && needsReload(queue, "/admin/collections/pages", "9")).toBe(true);
  });

  it("navigates in the app when the list changes, the preset is unchanged or none is open", () => {
    expect(plain && needsReload(plain, "/admin/collections/posts", "7")).toBe(false);
    expect(plain && needsReload(plain, "/admin/collections/pages", "")).toBe(false);
    expect(queue && needsReload(queue, "/admin/collections/pages", "")).toBe(false);
    expect(plain && needsReload(plain, "/admin/collections/pages/12", "7")).toBe(false);
    expect(queue && needsReload(queue, "/admin/collections/pages", "7")).toBe(false);
    expect(posts && needsReload(posts, "/admin/collections/posts", "5")).toBe(false);
  });
});

describe("applySidebar", () => {
  it("sets the kit's Nav only with a sidebar, and adds group, entry and queue icons to admin.dependencies", () => {
    expect(applySidebar({} as Config, {}).admin?.components?.Nav).toBeUndefined();

    const applied = applySidebar({} as Config, {
      queues: { review: { ...queues.review, icon: { path: "./icons", exportName: "Review" } } },
      sidebar: {
        sections: [
          {
            groups: [
              {
                label: "Site",
                icon: "./icons#Site",
                entries: [{ collection: "pages", icon: "./icons#Page" }],
              },
            ],
          },
        ],
      },
    });

    expect(applied.admin?.components?.Nav).toBe(
      "@focus-reactive/payload-plugin-admin-kit/rsc#AdminKitNav"
    );
    expect(Object.keys(applied.admin?.dependencies ?? {})).toEqual([
      "admin-kit:./icons#Site",
      "admin-kit:./icons#Page",
      "admin-kit:./icons#Review",
    ]);
  });

  it("throws on two groups with one label", () => {
    expect(() =>
      applySidebar({} as Config, {
        sidebar: {
          sections: [
            { groups: [{ label: "Site", entries: [] }] },
            { groups: [{ label: "Site", entries: [] }] },
          ],
        },
      })
    ).toThrow(/two sidebar groups are labelled "Site"/u);
  });
});

describe("sidebarWarnings", () => {
  it("names each entry that points at nothing", () => {
    const project = {
      collections: [{ slug: "pages" }],
      globals: [{ slug: "header" }],
    } as unknown as SanitizedConfig;
    const placed: SidebarEntry[] = [
      { collection: "pages" },
      { global: "header" },
      { queue: "review" },
      { view: "team" },
      { collection: "header" },
      { global: "pages" },
      { queue: "reveiw" },
      { view: "taem" },
    ];
    const warnings = sidebarWarnings(project, {
      queues: { review: { collection: "pages", preset: "In review", label: "In review" } },
      views: { team: { path: "/team", Component: "./Team#Team", label: "Team" } },
      sidebar: { sections: [{ groups: [{ label: "All", icon: "./icons#All", entries: placed }] }] },
    });
    expect(warnings).toEqual([
      expect.stringContaining('the collection "header"'),
      expect.stringContaining('the global "pages"'),
      expect.stringContaining('the queue "reveiw"'),
      expect.stringContaining('the view "taem"'),
    ]);
    expect(sidebarWarnings(project, {})).toEqual([]);
  });

  it("names a group without an icon", () => {
    const project = { collections: [{ slug: "pages" }], globals: [] } as unknown as SanitizedConfig;
    const groups = [
      { label: "Site", icon: "./icons#Site", entries: [{ collection: "pages" }] },
      { label: { en: "Lab", de: "Labor" }, entries: [{ collection: "pages" }] },
    ];

    expect(sidebarWarnings(project, { sidebar: { sections: [{ groups }] } })).toEqual([
      expect.stringContaining('the sidebar group {"en":"Lab","de":"Labor"} has no icon'),
    ]);
  });
});

describe("resolveSidebar groups", () => {
  it("makes a group collapsible unless it says otherwise", () => {
    const sidebar = resolve({
      sidebar: {
        sections: [
          {
            groups: [
              { label: "Site", entries: [{ collection: "pages" }] },
              { label: "Settings", collapsible: false, entries: [{ global: "header" }] },
            ],
          },
        ],
      },
    });

    expect(sidebar.sections[0]?.groups.map((group) => group.collapsible)).toEqual([true, false]);
  });
});

describe("SidebarClient", () => {
  const sidebar = resolve({
    sidebar: {
      sections: [
        {
          title: "Content",
          groups: [
            { label: "Site", entries: [{ collection: "pages" }, { collection: "posts" }] },
            { label: "Lab", entries: [{ collection: "playground" }] },
            { label: "Settings", collapsible: false, entries: [{ global: "header" }] },
          ],
        },
      ],
    },
  });

  const show = async (navPreferences: { groups?: Record<string, { open?: boolean }> } | null) => {
    await act(async () => {
      render(createElement(SidebarClient, { sidebar: Promise.resolve(sidebar), navPreferences }));
    });
  };

  const toggle = (label: string) => screen.getByRole("button", { name: label });

  afterEach(() => {
    cleanup();
    setPreference.mockClear();
    navigation.pathname = "/admin";
  });

  it("puts Dashboard first, as the current page on the dashboard", async () => {
    await show(null);

    const links = screen.getAllByRole("link");
    expect(links[0]?.textContent).toContain("general:dashboard");
    expect(links[0]?.getAttribute("href")).toBe("/admin");
    expect(links[0]?.getAttribute("aria-current")).toBe("page");
  });

  it("opens groups by default and closes the ones the viewer's nav preference closed", async () => {
    await show({ groups: { Lab: { open: false } } });

    expect(toggle("Site").getAttribute("aria-expanded")).toBe("true");
    expect(toggle("Lab").getAttribute("aria-expanded")).toBe("false");
    const fold = document.querySelector(`[id="${toggle("Lab").getAttribute("aria-controls")}"]`);
    expect(fold?.textContent).toContain("Playground");
  });

  it("opens the group that holds the current page even when the preference closed it", async () => {
    navigation.pathname = "/admin/collections/playground/4";

    await show({ groups: { Lab: { open: false } } });

    expect(toggle("Lab").getAttribute("aria-expanded")).toBe("true");
  });

  it("marks the queue whose preset the open list applies from preferences", async () => {
    const queued = resolve(
      {
        queues,
        sidebar: {
          sections: [
            {
              groups: [{ label: "Pages", entries: [{ collection: "pages" }, { queue: "review" }] }],
            },
          ],
        },
      },
      {},
      [undefined, queueRead(7)]
    );
    navigation.pathname = "/admin/collections/pages";

    await act(async () => {
      render(
        createElement(SidebarClient, {
          sidebar: Promise.resolve({
            ...queued,
            current: { path: "/admin/collections/pages", preset: "7" },
          }),
          navPreferences: null,
        })
      );
    });

    const marked = [...document.querySelectorAll("[data-active]")].map((element) => element.id);
    expect(marked).toEqual(["nav-queue-review"]);
  });

  it("toggles a group and writes Payload's nav preference for its label", async () => {
    await show(null);

    await act(async () => {
      fireEvent.click(toggle("Site"));
    });

    expect(toggle("Site").getAttribute("aria-expanded")).toBe("false");
    expect(setPreference).toHaveBeenCalledWith("nav", { groups: { Site: { open: false } } }, true);
  });

  it("renders a non-collapsible group as a plain label with its entries", async () => {
    await show({ groups: { Settings: { open: false } } });

    expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
    expect(screen.getByText("Settings")).toBeTruthy();
    expect(screen.getByText("Header")).toBeTruthy();
  });

  it("renders a section title as its own parent-level element, apart from the group labels", async () => {
    await show(null);

    const title = screen.getByText("Content");
    expect(title.tagName).toBe("P");
    expect(title.className).toBe("admin-kit-nav__section");
    expect(title.closest(".admin-kit-nav__group-label")).toBeNull();
  });

  it("links only Dashboard and the sidebar entries, with no pinned link at the bottom", async () => {
    await show(null);

    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "general:dashboard",
      "Pages",
      "Posts",
      "Playground",
      "Header",
    ]);
    expect(document.querySelector(".admin-kit-nav__foot")).toBeNull();
  });

  it("puts Browse by Folder under Dashboard when the project has it", async () => {
    ui.folders = true;
    navigation.pathname = "/admin/browse-by-folder/3";
    await show(null);
    ui.folders = false;

    const folders = screen.getAllByRole("link")[1] as HTMLElement;
    expect(folders.id).toBe("browse-by-folder");
    expect(folders.getAttribute("href")).toBe("/admin/browse-by-folder");
    expect(folders.hasAttribute("data-active")).toBe(true);
    expect(folders.hasAttribute("aria-current")).toBe(false);
  });

  describe("collapsed", () => {
    const showCollapsed = async () => {
      window.matchMedia = vi.fn(() => ({
        matches: true,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      })) as unknown as typeof window.matchMedia;
      await act(async () => {
        render(
          createElement(
            ShellNav,
            { startCollapsed: true },
            createElement(SidebarClient, {
              sidebar: Promise.resolve(sidebar),
              navPreferences: null,
            })
          )
        );
      });
    };

    it("shows one button per group, named after it, and marks the one with the current page", async () => {
      navigation.pathname = "/admin/collections/playground";
      await showCollapsed();

      const buttons = screen.getAllByRole("button");
      expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
        "Site",
        "Lab",
        "Settings",
      ]);
      expect(buttons.map((button) => button.textContent)).toEqual(["S", "L", "S"]);
      expect(buttons.map((button) => button.hasAttribute("data-active"))).toEqual([
        false,
        true,
        false,
      ]);
      expect(screen.queryByText("Pages")).toBeNull();
    });

    it("opens a group's entries as a menu, and closes it on Tab", async () => {
      await showCollapsed();
      await act(async () => {
        fireEvent.keyDown(toggle("Site"), { key: "Enter" });
      });

      const items = screen.getAllByRole("menuitem");
      expect(items.map((item) => [item.textContent, item.getAttribute("href")])).toEqual([
        ["Pages", "/admin/collections/pages"],
        ["Posts", "/admin/collections/posts"],
      ]);

      await act(async () => {
        fireEvent.keyDown(items[0] as HTMLElement, { key: "Tab" });
      });
      expect(screen.queryByRole("menu")).toBeNull();
    });
  });
});

const scroller = () => document.querySelector(".nav__scroll") as HTMLElement;

describe("sidebar scroll across navigation", () => {
  const sidebar = resolve({
    sidebar: {
      sections: [
        {
          groups: [{ label: "Site", entries: [{ collection: "pages" }, { collection: "posts" }] }],
        },
        { groups: [{ label: "Lab", entries: [{ collection: "playground" }] }] },
      ],
    },
  });

  const offsets = new WeakMap<Element, number>();
  const rowHeight = 40;
  const scrollTop = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");

  // jsdom has no layout: let scrollTop clamp to the links rendered so far, as a browser does.
  Object.defineProperty(Element.prototype, "scrollTop", {
    configurable: true,
    get() {
      return offsets.get(this) ?? 0;
    },
    set(value: number) {
      const max = this.querySelectorAll(".nav__link").length * rowHeight;
      offsets.set(this, Math.min(value, max));
    },
  });

  const shell = (pending: Promise<ResolvedSidebar>) =>
    createElement(
      ShellNav,
      null,
      createElement(SidebarClient, { sidebar: pending, navPreferences: null })
    );

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    navigation.pathname = "/admin";
  });

  afterAll(() => {
    if (scrollTop) {
      Object.defineProperty(Element.prototype, "scrollTop", scrollTop);
    }
  });

  const leaveScrolledTo = async (top: number) => {
    let page: RenderResult | undefined;
    await act(async () => {
      page = render(shell(Promise.resolve(sidebar)));
    });
    scroller().scrollTop = top;
    fireEvent.scroll(scroller());
    expect(scroller().scrollTop).toBe(top);
    page?.unmount();
    navigation.pathname = "/admin/collections/playground";
  };

  beforeEach(() => {
    window.matchMedia = vi.fn(() => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
  });

  it("comes back at the same scroll when the next page's nav renders with its list", async () => {
    await leaveScrolledTo(120);

    // React Flight hands over a promise that already settled in the payload as a fulfilled thenable.
    const settled = Object.assign(Promise.resolve(sidebar), {
      status: "fulfilled",
      value: sidebar,
    });
    await act(async () => {
      render(shell(settled));
    });

    expect(scroller().scrollTop).toBe(120);
  });

  it("comes back at the same scroll once a late list arrives, not clamped to the empty nav", async () => {
    await leaveScrolledTo(120);

    let arrive: ((value: ResolvedSidebar) => void) | undefined;
    const pending = new Promise<ResolvedSidebar>((_resolve) => {
      arrive = _resolve;
    });
    await act(async () => {
      render(shell(pending));
    });
    expect(scroller().scrollTop).toBe(0);
    await act(async () => {
      arrive?.(sidebar);
      await pending;
    });

    expect(scroller().scrollTop).toBe(120);
  });

  it("starts at the top in a tab that never scrolled the nav", async () => {
    await act(async () => {
      render(shell(Promise.resolve(sidebar)));
    });

    expect(scroller().scrollTop).toBe(0);
  });
});
