import type { I18nClient } from "@payloadcms/translations";
import type { Config, SanitizedConfig, SanitizedPermissions } from "payload";
import { describe, expect, it } from "vitest";

import { activeEntries, isCurrentPage, needsReload } from "../src/sidebar/active.js";
import { queueHref } from "../src/data.js";
import { applySidebar } from "../src/sidebar/config.js";
import { resolveSidebar, type ResolveArgs } from "../src/sidebar/resolve.js";
import type { AdminKitOptions, ResolvedSidebar } from "../src/types.js";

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

const resolve = (options: AdminKitOptions, overrides: Partial<ResolveArgs> = {}): ResolvedSidebar =>
  resolveSidebar({
    options,
    config,
    permissions: readAll,
    visibleEntities: { collections: ["pages", "posts", "playground"], globals: ["header"] },
    roles: ["editor"],
    i18n,
    counts: {},
    presets: {},
    renderIcon: (icon) => (icon ? `icon:${String(icon)}` : null),
    ...overrides,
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

    const sidebar = resolve(options, {
      presets: { review: 7, drafts: undefined },
      counts: { "0.0.0": 3 },
    });

    expect(entries(sidebar)).toEqual([
      expect.objectContaining({
        id: "nav-queue-review",
        href: queueHref("/admin", "pages", 7),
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
        presets: { review: 7 },
        permissions: {
          ...readAll,
          collections: { ...readAll.collections, pages: { fields: {} } },
        } as SanitizedPermissions,
      }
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
      { counts: { "0.0.0": 12, "0.0.1": 4 } }
    );

    expect(entries(sidebar).map((entry) => entry.count)).toEqual([12, undefined]);
  });

  it("links a view to its path and hides it from a role outside the view's roles", () => {
    const options: AdminKitOptions = {
      views: {
        team: { path: "/team-overview", Component: "./Team#Team", label: "Team", roles: ["admin"] },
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

    expect(entries(resolve(options, { roles: ["editor"] }))).toEqual([]);
    expect(entries(resolve(options, { roles: ["admin"] }))).toEqual([
      expect.objectContaining({ id: "nav-view-team", href: "/admin/team-overview", label: "Team" }),
    ]);
  });

  it("links a plain entry beside a queue entry of the same collection with an empty preset", () => {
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
      { presets: { review: 7 } }
    );

    expect(entries(sidebar).map((entry) => entry.href)).toEqual([
      "/admin/collections/pages?preset=7",
      "/admin/collections/pages?preset=",
      "/admin/collections/posts",
    ]);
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
                    {
                      collection: "pages",
                      label: "Drafts",
                      count: { _status: { equals: "draft" } },
                    },
                    { collection: "pages" },
                  ],
                },
              ],
            },
          ],
        },
      },
      { counts: { "0.0.0": 12, "0.0.1": 3 } }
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
    { presets: { review: 7, drafts: 9 } }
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
    { presets: { review: 7 } }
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
