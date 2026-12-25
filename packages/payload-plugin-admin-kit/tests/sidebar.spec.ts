import type { I18nClient } from "@payloadcms/translations";
import type { Config, SanitizedConfig, SanitizedPermissions } from "payload";
import { describe, expect, it, vi } from "vitest";

import { activeEntries, isCurrentPage, needsReload, openPreset } from "../src/sidebar/active";
import { applySidebar, sidebarWarnings } from "../src/sidebar/config";
import { parsePersonalIntent } from "../src/sidebar/endpoint";
import {
  entriesOf,
  HOME,
  type LiveSidebar,
  pinsOf,
  withPersonal,
  withReading,
} from "../src/sidebar/live";
import { type EntryRead, resolveSections, type ResolveArgs } from "../src/sidebar/resolve";
import type {
  AdminKitOptions,
  PersonalSidebar,
  RecentDocument,
  ResolvedSidebar,
  SidebarEntry,
} from "../src/types";

vi.mock("@payloadcms/ui/shared", () => ({ getVisibleEntities: () => ({}) }));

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
): ResolvedSidebar => ({
  readAt: 0,
  sections: resolveSections({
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
  }),
});

const queueRead = (id: number): EntryRead => ({
  href: `/admin/collections/pages?preset=${id}`,
  preset: String(id),
});

const entries = ({ sections }: ResolvedSidebar) => entriesOf(sections);

const queues = {
  review: { collection: "pages", preset: "Pages in review", label: "Pages in review" },
  drafts: { collection: "pages", preset: "Draft pages", label: "Draft pages" },
};

describe("resolveSections", () => {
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

  it("names what each entry pins and where its documents belong, a queue neither", () => {
    const sidebar = resolve(
      {
        queues,
        views: { team: { path: "/team", Component: "./Team#Team", label: "Team" } },
        sidebar: {
          sections: [
            {
              groups: [
                { label: "Work", entries: [{ queue: "review" }, { collection: "pages" }] },
                { label: "Site", entries: [{ global: "header" }, { view: "team" }] },
              ],
            },
          ],
        },
      },
      {},
      [queueRead(7)]
    );

    expect(entries(sidebar).map(({ pin, collection }) => [pin, collection])).toEqual([
      [undefined, undefined],
      ["collection:pages", "pages"],
      ["global:header", undefined],
      ["view:team", undefined],
    ]);
    expect(sidebar.sections[0]?.groups.map(({ id }) => id)).toEqual(["0-0", "0-1"]);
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
    expect(openPreset(current, "/admin/collections/pages", "")).toBe("7");
    expect(openPreset({ ...current, preset: "" }, "/admin/collections/pages", "9")).toBe("");
  });

  it("falls back to the URL preset on any other page", () => {
    expect(openPreset(current, "/admin/collections/posts", "5")).toBe("5");
    expect(openPreset(undefined, "/admin/collections/pages", "")).toBe("");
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

describe("live sidebar", () => {
  const { sections } = resolve({
    queues,
    sidebar: {
      sections: [
        {
          groups: [
            { label: "Pages", entries: [{ collection: "pages" }] },
            { label: "Posts", entries: [{ collection: "posts" }, { global: "header" }] },
          ],
        },
      ],
    },
  });
  const opened = (id: string, collection = "pages"): RecentDocument => ({
    collection,
    id,
    title: `${collection} ${id}`,
    href: `/admin/collections/${collection}/${id}`,
  });
  const personal = (readAt: number, recents: RecentDocument[] = [], pins: string[] = []) =>
    ({ readAt, pins, recents }) satisfies PersonalSidebar;
  const reading = (readAt: number, own?: PersonalSidebar) =>
    withReading(undefined, { readAt, sections, personal: own });
  const shown = ({ recents }: LiveSidebar, area = HOME) =>
    recents[area]?.map(({ collection, id }) => `${collection}/${id}`);

  it("shows five documents, in Home of every area and in an area of its own", () => {
    const documents = [
      opened("9", "posts"),
      ...["1", "2", "3", "4", "5", "6"].map((id) => opened(id)),
    ];
    const live = reading(1, personal(1, documents));

    expect(shown(live)).toEqual(["posts/9", "pages/1", "pages/2", "pages/3", "pages/4"]);
    expect(shown(live, "0-0")).toEqual(["pages/1", "pages/2", "pages/3", "pages/4", "pages/5"]);
    expect(shown(live, "0-1")).toEqual(["posts/9"]);
  });

  it("puts a new document first and leaves the ones already shown in their places", () => {
    const live = reading(1, personal(1, [opened("1"), opened("2"), opened("3")]));
    const reopened = withPersonal(live, personal(2, [opened("3"), opened("1"), opened("2")]));
    const added = withPersonal(reopened, personal(3, [opened("4"), opened("3"), opened("1")]));

    expect(shown(reopened)).toEqual(["pages/1", "pages/2", "pages/3"]);
    expect(shown(added)).toEqual(["pages/4", "pages/1", "pages/3"]);
  });

  it("takes the newer of two readings, whichever arrives last", () => {
    const saved = withPersonal(reading(5, personal(5)), personal(7, [], ["global:header"]));
    const late = withReading(saved, { readAt: 6, sections: [], personal: personal(6) });

    expect(late.sections).toEqual([]);
    expect(pinsOf(late)).toEqual(["global:header"]);
    expect(withReading(late, { readAt: 4, sections, personal: personal(4) })).toMatchObject({
      sections: [],
      personal: { readAt: 7 },
    });
  });

  it("applies the changes still on their way over the saved pins", () => {
    const live = reading(1, personal(1, [], ["collection:pages", "collection:posts"]));
    const changes = [
      { pin: "collection:pages", pinned: false },
      { pin: "global:header", pinned: true },
    ];

    expect(pinsOf({ ...live, changes })).toEqual(["collection:posts", "global:header"]);
    expect(pinsOf(reading(1))).toEqual([]);
  });
});

describe("parsePersonalIntent", () => {
  const long = "x".repeat(201);

  it.each([
    { intent: "pin", pin: "collection:pages" },
    { intent: "unpin", pin: "collection:pages" },
    { intent: "opened", collection: "pages", id: "1" },
  ])("takes $intent with nothing else of the body", (intent) => {
    expect(parsePersonalIntent({ ...intent, user: 2 })).toEqual(intent);
  });

  it.each([
    undefined,
    null,
    "pin",
    {},
    { intent: "pin" },
    { intent: "pin", pin: "" },
    { intent: "pin", pin: long },
    { intent: "unpin", pin: { equals: "x" } },
    { intent: "opened", collection: "pages" },
    { intent: "opened", collection: "pages", id: 1 },
    { intent: "opened", collection: long, id: "1" },
    { intent: "opened", collection: "pages", id: long },
    { intent: "reset" },
  ])("refuses %j", (body) => {
    expect(() => parsePersonalIntent(body)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
