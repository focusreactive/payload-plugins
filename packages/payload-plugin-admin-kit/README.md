# @focus-reactive/payload-plugin-admin-kit

Tailor the [Payload CMS](https://payloadcms.com/) admin to how a project's editors work, from one option object: an ordered sidebar with icons, titled sections, counts and saved queues; branding; per-role dashboards with generic widgets; and protected custom views in the nav.

Everything is built from Payload's own admin parts, so the admin still looks and behaves like Payload. Every number, row and link is read with the viewer's own access.

The [`tailor-payload-admin`](../../.agents/skills/tailor-payload-admin/SKILL.md) agent skill decides what to put in these options for a client, from evidence about their editors.

## Setup

Requires `payload`, `@payloadcms/ui`, `@payloadcms/next` and `@payloadcms/translations` 3.84+, `next` 15.2.9+ or 16.2.2+, and `react` 19.

```ts
// payload.config.ts
import { adminKitPlugin } from "@focus-reactive/payload-plugin-admin-kit";

export default buildConfig({
  // ...
  plugins: [adminKitPlugin(adminKitOptions)],
});
```

Then run `payload generate:importmap`. With no options the kit changes nothing you can see and leaves `admin.components.Nav` alone.

The plugin carries `order: 100`, so Payload applies it after the workflows, MCP and audit-log plugins wherever it sits in `plugins`.

## Options

```ts
import type { AdminKitOptions } from "@focus-reactive/payload-plugin-admin-kit";

export const adminKitOptions: AdminKitOptions = {
  roles: (user) => (user?.role ? [user.role] : []),
  queues: {
    review: { collection: "pages", preset: "Pages in review", label: "In review" },
  },
  views: {
    team: {
      path: "/team-overview",
      Component: "/components/admin/TeamOverview#TeamOverview",
      label: "Team overview",
      roles: ["admin"],
    },
  },
  sidebar: {
    sections: [
      {
        title: "Content",
        groups: [
          {
            label: "Pages",
            icon: "/components/admin/icons#PagesIcon",
            entries: [
              { queue: "review", count: true },
              { collection: "pages", count: true },
              { global: "header", label: "Site header" },
            ],
          },
        ],
      },
      {
        title: "Administration",
        roles: ["admin"],
        groups: [{ label: "Team", entries: [{ collection: "users" }, { view: "team" }] }],
      },
    ],
    hidden: ["media"],
  },
  branding: {
    titleSuffix: "– Client",
    favicon: "/brand/favicon.svg",
    logo: { src: "/brand/logo.svg", alt: "Client" },
    icon: { src: "/brand/icon.svg", alt: "Client" },
    login: { image: { src: "/brand/login.jpg", alt: "" }, tagline: "Welcome back" },
    accent: { light: "#1a56db", dark: "#76a9fa" },
  },
  dashboard: {
    layouts: {
      default: [{ widgetSlug: "admin-kit-recent", width: "full" }],
      editor: [
        { widgetSlug: "admin-kit-work-queue", width: "medium", data: { queue: "review" } },
        { widgetSlug: "admin-kit-quick-create", width: "small" },
        { widgetSlug: "workflows-plugin", width: "full" },
      ],
    },
    quickCreate: ["pages"],
    stale: { collections: ["pages"], days: 90 },
    recent: { collections: ["pages"], limit: 8 },
  },
};
```

### Roles

`roles(user)` maps a user to role strings. Without it the kit reads `user.roles` when it is a string array, else `user.role` when it is a string. Every `roles` list in the options shows the item to a user holding any of the roles; no list means everyone.

### Sidebar

- `sections` replace Payload's groups: sections in order, each with an optional `title`, groups in order inside them, entries in order inside groups.
- Entries: `{ collection, count? }` (`count` is `true` or a `where`), `{ global }` (opens the global's document), `{ queue }` and `{ view }` (below). Each takes an optional `label`, `icon` and `roles`.
- `icon` on a group or an entry is a Payload component path; the kit adds it to the import map.
- An entry the viewer cannot read never shows, whatever `roles` says. A `{ view }` entry shows to the view's own `roles`.
- Group labels must be unique across the tree, because Payload keeps a group's open state by its label. The kit throws at startup on a duplicate.
- Entity entries keep Payload's element ids (`nav-<slug>`, `nav-global-<slug>`); a queue is `nav-queue-<key>`, a view `nav-view-<key>`.
- With `sidebar` set, a collection or global that is neither placed nor in `hidden` is not in the nav. See [Drift check](#drift-check).
- Only `sidebar` makes the kit set `admin.components.Nav`. It then replaces a Nav the project already has, and the development startup log names the replaced component. Without `sidebar` the kit leaves `admin.components.Nav` as it found it: the project's own Nav, or Payload's.
- The nav renders at once and its entries stream in when their counts and queue lookups finish.

### Queues

A queue names a shared [query preset](https://payloadcms.com/docs/query-presets/overview) by its title on a collection. Its entry links to the list with that preset applied, and its count is the number of rows that list shows.

1. Set `enableQueryPresets: true` on the collection, and run a migration if the database does not push its schema.
2. Create the preset in a migration or the seed, readable by everyone, so every database has it:

   ```ts
   await payload.create({
     collection: "payload-query-presets",
     user: admin,
     overrideAccess: false,
     data: {
       title: "Pages in review",
       relatedCollection: "pages",
       where: { _status: { equals: "draft" } },
       access: {
         read: { constraint: "everyone" },
         update: { constraint: "onlyMe" },
         delete: { constraint: "onlyMe" },
       },
     },
   });
   ```

A queue takes an optional `icon` (a Payload component path), used by its sidebar entries unless the entry sets its own.

Only shared presets count, and the oldest wins when two share a title. A queue whose preset is missing is hidden, and the development startup log says so, as it does for a queue on a collection without `enableQueryPresets`.

Payload keeps the last `?preset=` of a list in the viewer's preferences. When a collection has a queue entry, its plain entry links `?preset=` (empty), which clears that, so "Pages" always opens every page.

### Views

Each view becomes an admin route at `path`, inside Payload's frame, with a nav entry for `{ view: key }`.

- A visitor who is not signed in is sent to the login and back. A user Payload denies the admin gets Payload's unauthorized screen. A user without one of the view's `roles` gets a not-found.
- `Component` is a server component. It receives the server props Payload gives an admin view (`initPageResult`, `params`, `searchParams`, …). `icon` is an optional Payload component path, used by the view's sidebar entries unless the entry sets its own.
- A view reaches the nav only through a `{ view: key }` entry in `sidebar.sections`. With `sidebar` set, a view no entry uses fails the [drift check](#drift-check) and is named in the startup warning; without `sidebar` the startup log warns that the view has no nav link.
- A path may not be `/`, be or start with `/collections` or `/globals`, or equal one of Payload's admin routes. The kit throws at startup on such a path, on two views with one path, and on a path or generated key (`admin-kit-<key>`) that another entry of `admin.components.views` already holds.

### Branding

Each key sets one thing and leaves the rest of the host's config alone:

- `titleSuffix` is appended to every admin page title after a space, as Payload's `meta.titleSuffix`; write the separator yourself (`"– Client"`).
- `favicon`, `logo` (login and nav) and `icon` (the small mark in the step nav) take URLs. `logo` and `icon` replace a project's own `admin.components.graphics.Logo` and `Icon`, and the development startup log names the replaced component; leave them unset to keep a project component, for example one that reads a logo from the editors' settings.
- `login` adds an image banner and a tagline above Payload's login form. The tagline takes a string or a `{ en, de }` object.
- `accent` is `#rrggbb`, or one per theme. It colours primary buttons (text in black or white, whichever reads better), their hover, focus rings and the active nav mark. A disabled button stays grey. In development the kit warns when the text on the accent falls below 4.5:1 or the accent against the page background below 3:1, naming the theme and the ratio.

### Dashboard

`layouts` give each role its default dashboard: the first of the viewer's roles with a key, else `default`. They name widgets by slug: the kit's, Payload's own `collections`, other plugins' (`workflows-plugin`) and your own from `widgets`.

| slug | shows |
| --- | --- |
| `admin-kit-work-queue` | the rows of a queue, its count and "View all". Choose the queue with `data: { queue: "<key>" }` in the layout or in the widget's settings |
| `admin-kit-quick-create` | a create button per collection in `quickCreate` (default: every visible collection) the viewer may both read and create |
| `admin-kit-scheduled` | upcoming scheduled publishes and unpublishes of documents the viewer may read and update, as Payload's Schedule drawer shows them. Shows 50 rows at most, with a count like `50+` when the list may be longer. Registered only when a collection or global has `versions.drafts.schedulePublish` |
| `admin-kit-stale` | documents not updated in `stale.days` (default 90) across `stale.collections` (default every visible collection with timestamps), oldest first |
| `admin-kit-recent` | the latest changes, one row per document, newest first: `recent.limit` rows (default 8) across `recent.collections` (default every visible collection with timestamps). With [`payload-plugin-audit-log`](../payload-plugin-audit-log) installed and readable, from its events with who and when; otherwise the latest `updatedAt`, with when but not who |

A layout naming an unknown slug is a development warning, not an error, because plugins register widgets after the kit runs.

A user who saved their own layout keeps it: a new role default reaches them only after they press **Reset** in the dashboard's edit mode. Payload marks the modular dashboard experimental in 3.x.

## Drift check

With `sidebar` set, the kit warns at development startup about every collection or global that is not placed and not in `hidden`. Entities with `admin.hidden: true` (Payload's own system collections) are skipped. To fail CI instead, add a test:

```ts
// @vitest-environment node
import { assertSidebarPlacement } from "@focus-reactive/payload-plugin-admin-kit";
import { it } from "vitest";

import config from "./payload.config";

it("places every collection and global in the admin sidebar", async () => {
  assertSidebarPlacement(await config);
});
```

`checkSidebarPlacement(config)` returns `{ unplaced }` without throwing: slugs, and `view:<key>` for a configured view that no `{ view }` entry places.

## Your own widgets and views

A widget is a server component registered in `dashboard.widgets` and placed in `layouts`. Payload 3.84 passes it `req` but no `user`: read the viewer from `req.user`.

- The package root also exports the option types (`AdminKitOptions`, `SidebarSection`, `SidebarGroup`, `SidebarEntry`, `QueueOptions`, `ViewOptions`, `BrandingOptions`, `DashboardOptions`), for a widget that walks the same options.
- Read through `findAsViewer`, `countAsViewer` and `countsByDay` from the package root. They force `overrideAccess: false` with the viewer, add the collection's list base filter, count drafts the way the list does, and leave the request's locale as they found it.
- Frame the widget with `WidgetFrame` and draw charts with `BarChart` and `CountsOverTime` from `@focus-reactive/payload-plugin-admin-kit/ui`. The charts carry a visually hidden table of their values.
- `widgetData` is whatever the browser sent: check it against your config before using it.

```tsx
import { countsByDay } from "@focus-reactive/payload-plugin-admin-kit";
import { CountsOverTime, WidgetFrame } from "@focus-reactive/payload-plugin-admin-kit/ui";
import type { WidgetServerProps } from "payload";

export const PagesPerDay = async ({ req }: WidgetServerProps) => {
  const data = await countsByDay(req, { collection: "pages", days: 14 });
  const total = data.reduce((sum, day) => sum + day.count, 0);
  return (
    <WidgetFrame count={total} empty="No pages in this period." title="Pages per day">
      {total > 0 ? <CountsOverTime data={data} title="Pages per day" /> : null}
    </WidgetFrame>
  );
};
```

## Known limits

- Counts and queue lookups are plain reads on every admin page render: one per counted entry and two per queue.
- Recent activity without the audit-log plugin cannot say who made a change.
- The kit copies two pieces of Payload's nav that 3.x does not export (`getNavPrefs`, the settings menu button) and styles Payload's nav group label for the group icon; a Payload upgrade can need them updated.

## License

MIT
