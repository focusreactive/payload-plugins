# Implementation

*Loaded at step 4, after the session owner approved a prototype direction. Build exactly what was approved; a new idea goes to the session owner as a question, not into the code.*

## Contents

- Order of work
- Installing the kit
- The options
- Queues need query presets
- Client widgets and views
- Placement for a live client
- The "What's new in your admin" note

## Order of work

1. Kit options first: everything the approved direction needs that `adminKitPlugin` options can express.
2. Query presets for every queue (below).
3. Client widgets and views, only for what the options cannot express.
4. `payload generate:importmap`, then `payload generate:types`, through the project's own scripts.
5. Start the dev server and sign in as each role, then run the project's type check or `next build`. Done when the server log has no import-map error, every role reaches `/admin`, and the type check or build passes, because some mistakes (a layout `width` below a widget's `minWidth`) run in dev and fail only in the type check or build.

## Installing the kit

Add `@focus-reactive/payload-plugin-admin-kit` with the project's package manager. If the package manager cannot resolve it (the kit is not published yet), stop and ask the session owner where the kit comes from (a packed tarball, a workspace path), because a guessed source installs a different kit from the one the session owner tested.

Add the plugin to `plugins` in `payload.config.ts`. Its place in the array does not matter: it carries `order: 100`, so Payload applies it after the workflows and audit-log plugins.

## The options

One object, passed as `adminKitPlugin(options)`. The type is `AdminKitOptions`, exported from the package; read it from `node_modules/@focus-reactive/payload-plugin-admin-kit/dist/types.d.ts` before writing, and use only the names it has.

```ts
import { adminKitPlugin, type AdminKitOptions } from "@focus-reactive/payload-plugin-admin-kit";

export const adminKitOptions: AdminKitOptions = {
  roles: (user) => (user?.role ? [user.role] : []),
  queues: {
    newQuotes: { collection: "quoteRequests", preset: "New requests", label: "New requests" },
  },
  views: {
    pipeline: {
      path: "/pipeline",
      Component: "/components/admin/PipelineView#PipelineView",
      label: "Pipeline",
      roles: ["admin", "sales"],
    },
  },
  sidebar: {
    sections: [
      {
        title: "Sales",
        roles: ["admin", "sales"],
        groups: [
          {
            label: "Quotes",
            icon: "/components/admin/icons#QuoteIcon",
            entries: [{ queue: "newQuotes", count: true }, { collection: "quoteRequests" }, { view: "pipeline" }],
          },
        ],
      },
      {
        title: "Publish",
        groups: [{ label: "Content", entries: [{ collection: "pages" }, { collection: "articles", count: { _status: { equals: "draft" } } }] }],
      },
      {
        title: "Set up",
        roles: ["admin"],
        groups: [{ label: "Site", entries: [{ global: "site-settings", label: "Site settings" }, { collection: "users" }] }],
      },
    ],
    hidden: ["media"],
  },
  branding: {
    titleSuffix: "- Client admin",
    favicon: "/favicon.svg",
    logo: { src: "/brand/logo.svg", alt: "Client" },
    icon: { src: "/brand/icon.svg", alt: "Client" },
    login: { image: { src: "/brand/login.jpg", alt: "" }, tagline: "Welcome back" },
    accent: { light: "#0b6e4f", dark: "#3ccf91" },
  },
  dashboard: {
    layouts: {
      default: [{ widgetSlug: "admin-kit-recent", width: "full" }],
      sales: [
        { widgetSlug: "admin-kit-work-queue", width: "medium", data: { queue: "newQuotes" } },
        { widgetSlug: "admin-kit-quick-create", width: "small" },
      ],
    },
    quickCreate: ["quoteRequests", "pages"],
    stale: { collections: ["pages"], days: 180 },
    recent: { collections: ["pages", "quoteRequests"], limit: 10 },
  },
};
```

What each part does, and the rules for it:

- **`roles(user)`** maps a signed-in user to role strings. Without it the kit reads `user.roles` (an array) or `user.role` (a string). Every `roles` list in the options shows an item to a user holding any listed role; no `roles` means everyone.
- **`sidebar.sections`** replace Payload's groups. Sections render in order under their `title`; groups in order inside them; entries in order inside groups.
  - Entry kinds: `{ collection }` (optionally `count`: `true` or a `where`), `{ global }` (a singleton opens as its document), `{ queue }` (a named queue, below), `{ view }` (a named view).
  - `icon` on a group or an entry is a Payload component path; the kit registers it in the import map.
  - Group labels must be unique across the whole tree, because Payload keys each group's open or closed state by its label; the kit throws at startup on a duplicate.
  - An entry the viewer cannot read never shows, whatever `roles` says.
  - A `{ view }` entry shows to the view's own `roles`; an entry's `roles` can only narrow that.
- **Drift check.** With `sidebar` set, every collection and global must be placed in `sections` or listed in `hidden`, and every view in `views` needs a `{ view }` entry; an unplaced one is hidden from the sidebar and named in a warning at dev startup. Entities with `admin.hidden: true` are skipped. Add a test that calls `assertSidebarPlacement(await config)` (exported from the package) so CI fails on a new unplaced collection.
- **`queues`** (each with an optional `icon`, used by its entries) name a shared query preset by its title on a collection; the entry links to the list with that preset applied and its `count` matches the list. A queue whose preset is not found is hidden, and the dev startup log names it; so does a title that more than one shared preset carries (the oldest wins) and a queue on a collection without `enableQueryPresets`.
- **`views`** (each with an optional `icon`, used by its entries) register a root admin route at `path` (under the admin route), shown only to a signed-in user holding one of `roles`; others get the login, Payload's unauthorized screen, or a not-found. A path may not be `/`, be or start with `/collections` or `/globals`, or equal one of Payload's own admin routes; the kit throws at startup on such a path and on two views with one path.
- **`branding`** sets each key it is given and leaves the rest of the host's config alone. Before setting `logo` or `icon`, look for `admin.components.graphics.Logo` and `Icon` in the project's config: when the project's component reads something editors set (a logo field in site settings), keep it and leave `logo` and `icon` unset, because the kit's image replaces the component and that field silently stops doing anything. The kit names a replaced Logo or Icon in a dev startup warning. `accent` is `#rrggbb` (or one per theme); the kit maps it onto primary buttons, the focus ring and the active nav mark, and warns at dev startup when a theme's contrast falls below 4.5:1 for text or 3:1 against the background. Pick another shade until the warning is gone. Fonts and other colour changes are out by default.
- **`dashboard.layouts`** give each role its starting dashboard: the first role of the user with a key in `layouts`, else `default`. The kit's widget slugs are `admin-kit-work-queue` (its `data.queue` is a key of `queues`), `admin-kit-quick-create`, `admin-kit-stale`, `admin-kit-recent`, and `admin-kit-scheduled` (registered only when some collection or global has scheduled publishing). Payload's own `collections` widget and other plugins' widgets can be placed too; a slug no plugin registers is named in a dev startup warning. `recent.limit` (default 8) and `recent.collections` (default every visible collection with timestamps) shape the recent widget. Without `dashboard.stale` the stale widget looks at every visible collection with timestamps over 90 days; without `dashboard.quickCreate` quick-create offers every visible collection the viewer may create.
  - When `@focus-reactive/payload-plugin-workflows` is installed and a finding is about approval or review, place its widget `workflows-plugin` in the layouts of the roles that approve, instead of building an approval widget.
  - Recent activity reads audit-log events when `@focus-reactive/payload-plugin-audit-log` is installed, and the latest `updatedAt` otherwise, which shows what changed and when but not who.
  - A user who once saved their own layout keeps it and never sees a new role default; tell the session owner so editors use the dashboard's Reset after the change ships.

## Queues need query presets

A queue's preset is a row in `payload-query-presets`, so:

1. Set `enableQueryPresets: true` on the queue's collection.
2. If the project's database adapter runs with `push: false`, create and run a migration (`payload migrate:create`, then `payload migrate`, through the project's scripts), because the presets table does not exist until then.
3. Create each preset in a migration or the seed, never by hand in one database, because the sidebar is code and every database needs the row. Create it with `payload.create({ collection: "payload-query-presets", user: <an admin>, data: { title, relatedCollection, where, access: { read: { constraint: "everyone" } } } })`. The title must equal the queue's `preset`, and read `everyone` makes it shared, because the kit only looks up shared presets and a private preset is invisible to every other user.
4. Done when the queue's entry shows for each role it is placed for, and its count equals the row count of the list it opens.

Renaming a preset in the admin hides its queue entry until the options use the new title.

## Client widgets and views

A widget or view unique to this client lives in the client repo (for example `src/components/admin/`), not in the kit. A client widget that a second client needs later moves into the kit.

- Keep a one-click route on the dashboard for every main job, because Payload starts with the sidebar closed at 1440 pixels and narrower (agent-check.md, Clicks per job). One way is a client "Go to" widget that lists the sidebar's entries the viewer can read from the same options object; the package root exports `SidebarSection`, `SidebarGroup`, `SidebarEntry` and the other option types for it.
- Register a client widget with `dashboard.widgets` (Payload's `Widget`: `slug`, `Component`, optional `label`, `fields`, `minWidth`, `maxWidth`) and place it in `layouts`.
- A widget is a server component. Payload 3.84 passes it `req`, `widgetData`, `widgetSlug`, `cookies`, `locale`, `permissions` and no top-level `user`: read the viewer from `req.user`.
- Read data only through `findAsViewer`, `countAsViewer` and `countsByDay` from the package, because they force the viewer's access; a plain `payload.find` reads as an admin and shows editors rows they may not open.
- Frame it with `WidgetFrame` from `@focus-reactive/payload-plugin-admin-kit/ui`, and draw charts with `BarChart` or `CountsOverTime` from the same entry; read their props from `dist/ui/WidgetFrame.d.ts` and `dist/ui/charts/*.d.ts`.
- Treat `widgetData` as untrusted, because it is whatever the browser sent: check each value against what the config allows before using it.
- A view's `Component` is a server component, rendered inside Payload's own frame with the server props Payload gives a view; a client component there gets none of them.
- Strings an editor reads go through the project's translations when the admin has more than one language.
- A screen that is a workflow of its own (a calendar, a review board) is out of scope (SKILL.md, Rules, Scope).

## Placement for a live client

Keep where anything editors use daily already sits, unless a finding says that placement is the problem, because moving a daily destination costs every editor a search the next morning.
A project is live when its edit activity shows editors working in a deployed admin.

## The "What's new in your admin" note

For a live client, write the note after the agent check passes, in the client's words, for editors:

- one line per change: what is different and what it saves them ("New quote requests now open from the top of the sidebar, with how many are waiting");
- before and after screenshots per role from the agent check;
- what to do once: "Reset" on the dashboard if they had saved their own layout;
- who to ask, by role.

Done when the note is in `docs/` beside `admin-experience.md` and linked from it.
