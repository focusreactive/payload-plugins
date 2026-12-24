# Implementation

*Loaded at step 4, after the session owner approved a prototype direction. Build exactly what was approved; a new idea goes to the session owner as a question, not into the code.*

## Contents

- Order of work
- Installing the kit
- The access policy
- The options
- A dashboard of another shape
- Queues and chips need query presets
- Fonts
- List parts
- Client widgets and views
- The local demo seed
- Placement for a live client
- The "What's new in your admin" note

## Order of work

1. The kit installed and granted in the project's access policy (below), so the app boots with it before anything is built on it.
2. Kit options: everything the approved direction needs that `adminKitPlugin` options can express, with the catalog in `docs/admin-widgets.md` as `dashboard.widgets`.
3. Query presets for every queue and every list chip (below).
4. Fonts and list parts (below).
5. Client widgets and views, only for what the options cannot express.
6. `payload generate:importmap`, then `payload generate:types`, through the project's own scripts.
7. The local demo seed, when the prototype used `docs/admin-demo-data.json`.
8. Start the dev server and sign in as each role and as a user without a role, then run the project's type check or `next build`. Done when the server log has no import-map error, every role reaches `/admin`, and the type check or build passes, because some mistakes (a layout `width` below a widget's `minWidth`) run in dev and fail only in the type check or build.

## Installing the kit

The kit needs Payload 3.90 or later. Check `payload` and every `@payloadcms/*` version first. On an older version, stop and ask the session owner whether to upgrade now, because the upgrade touches the whole project and not just its admin.

Add `@focus-reactive/payload-plugin-admin-kit` with the project's package manager. If the package manager cannot resolve it (the kit is not published yet), stop and ask the session owner where the kit comes from (a packed tarball, a workspace path), because a guessed source installs a different kit from the one the session owner tested. Add `@focus-reactive/payload-plugin-guard` beside it, because the project writes its access policy with it.

Add the plugin to `plugins` in `payload.config.ts`. Its place in the array does not matter: it carries `order: 100`, so Payload applies it after the workflows and audit-log plugins. Adding it twice stops the boot.

**Pilot from a packed tarball** (the kit is unpublished; the session owner names the paths):

1. In the kit's package: `bun run build && npm pack --pack-destination <packs folder>`.
2. In the client repo: add the tarball with its package manager (`pnpm add <packs folder>/focus-reactive-payload-plugin-admin-kit-<version>.tgz --filter <app>` in a pnpm workspace).
3. Check that `node_modules/@focus-reactive/payload-plugin-admin-kit/dist` in the app holds the new code (grep for a name you just changed), because a repack under the same file name can leave the old build installed.
4. Run `generate:importmap`, `generate:types`, the migrations and the local demo seed, then restart the dev server on the port the session owner uses, never on a port another app holds.

## The access policy

The kit refuses to start without `access`: one gate for each thing it lets a user do. The gates live in `src/access.policy.ts`, the one file that holds every access rule of the project, and the config is wrapped in `withAccessPolicy`. Read the guard's README (`node_modules/@focus-reactive/payload-plugin-guard/README.md`) before writing it.

| Capability | Lets a user | Usual holders |
| --- | --- | --- |
| `search` | open ⌘K search | every role that works in the admin |
| `customizeDashboard` | show, hide and reset their own widgets in the settings modal | every role that has a dashboard |
| `openView:<key>`, one per entry of `views` | open that view and see its sidebar entries | the roles whose job the view serves |

```ts
// src/access.policy.ts
const holds = (...allowed: string[]) =>
  gate(({ req }) => req.user?.collection === "users" && allowed.includes(req.user.role ?? ""));

plugins: {
  "admin-kit": {
    search: holds("admin", "sales", "editor"),
    customizeDashboard: holds("admin", "sales", "editor"),
    "openView:team": holds("admin"), // one per key of `views`, none without views
  },
},
```

```ts
// payload.config.ts
export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [adminKitPlugin({ access: accessPolicy.plugins["admin-kit"], ...adminKitOptions })],
  })
);
```

- Take the role of each gate from the findings' Roles table, and confirm every list with the session owner, because a gate decides who gets in and the prototype only shows what they see.
- **A user without a role gets nothing.** Never write a fallback that reads a missing role as an admin, in a gate or in the kit's `roles(user)`: a new account or one whose role was cleared would then get the whole admin. If the project has such a fallback, name it in the hand-over with the number of users it covers, and ask before removing it, because those users lose access the same day.
- Never write a gate that admits any signed-in user (`Boolean(req.user)`, `() => true`), and never loosen a gate or add `overrideAccess` to make a boot error or a 403 go away.
- A project without a policy file needs one entry for every collection and global. Move each existing `access` function into the file unchanged, and ask the session owner for every rule the code does not state. Show them the finished file before going on, because it is a change to who can read and write content, not to the look of the admin.
- With `enableQueryPresets` on any collection, add `"payload-query-presets": "payload-default"` to `collections`, and limit who may share a view (see "Queues and chips need query presets").
- The `roles` lists in the options narrow what a gate grants and never add to it. An entry or widget that should show and does not is often a missing capability: `GET /api/admin-kit/capabilities`, called as that user, says which they hold.
- Done when the app boots, each role holds the capabilities you listed, a user without a role holds none of them, and an anonymous `GET /api/admin-kit/search?q=test` answers 401.

## The options

One object, passed as `adminKitPlugin({ access, ...options })`. The type is `AdminKitOptions`, exported from the package; read it from `node_modules/@focus-reactive/payload-plugin-admin-kit/dist/types.d.ts` before writing, and use only the names it has.

```ts
import type { AdminKitOptions } from "@focus-reactive/payload-plugin-admin-kit";

export const adminKitOptions: AdminKitOptions = {
  roles: (user) => (user?.role ? [user.role] : []),
  queues: {
    newQuotes: { collection: "quoteRequests", preset: "New requests", label: "New requests" },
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
            entries: [{ queue: "newQuotes", count: true }, { collection: "quoteRequests" }],
          },
        ],
      },
    ],
    hidden: ["media"],
  },
  search: {
    sources: [
      { collection: "quoteRequests", fields: ["company", "email"], title: "company", subtitle: "country", roles: ["admin", "sales"] },
      { collection: "products", fields: ["name"], title: "name", image: "image" },
    ],
  },
  create: { collections: ["pages", { collection: "quoteRequests", roles: ["admin", "sales"] }] },
  lists: { quoteRequests: { chips: { presets: ["New requests", "In progress", "Quoted", "Closed"] } } },
  settings: {
    entries: [
      { collection: "users", description: "Accounts and roles of the people who use this admin", roles: ["admin"] },
      { global: "site-settings", label: "Site settings", description: "Site name, SEO defaults and the 404 page", roles: ["admin"] },
    ],
  },
  branding: {
    titleSuffix: "- Client admin",
    favicon: "/favicon.svg",
    logo: { src: "/brand/logo.svg", alt: "Client" },
    login: { image: { src: "/brand/login.jpg", alt: "" }, tagline: "Welcome back" },
    tokens: { light: lightTokens, dark: darkTokens },
    fonts: siteFonts,
    radius: siteRadii,
  },
  dashboard: {
    header: { default: { title: "Today at Client" }, sales: { eyebrow: "Sales", title: "Quotes and leads" } },
    widgets: {
      quotes: { kind: "metric", label: "Quote requests", collection: "quoteRequests", date: "createdAt", compare: "previous-period" },
      leads: { kind: "metric", label: "Resource leads", collection: "resourceLeads", date: "createdAt", compare: "previous-period" },
      numbers: { kind: "metrics", label: "This period", items: ["quotes", "leads"] },
      overTime: { kind: "timeSeries", label: "Requests over time", collection: "quoteRequests", date: "createdAt", compare: "previous-period", tone: "feature" },
      waiting: { kind: "queue", label: "New quote requests", queue: "newQuotes", limit: 3, empty: "All caught up. New requests will appear here." },
      pipeline: { kind: "breakdown", label: "Quote pipeline", collection: "quoteRequests", date: "createdAt", groupBy: "status", form: "segmented" },
      start: { kind: "quickActions", label: "Quick create" },
    },
    layouts: {
      default: [{ widget: "start", width: "full" }],
      sales: salesLayout,
    },
  },
};
```

The example shows how each option is written, not what to choose. These names stand for the client's own values:

- `lightTokens`, `darkTokens`: `ThemeTokens` objects with the prototype's palette, one value per key.
- `siteFonts`: `{ display, body, mono }`, each the site's own family with a generic fallback. `siteRadii`: `{ s, m, l }` in pixels, from the site's own corners.
- `salesLayout`: the rows the session owner approved for that role, in `docs/admin-widgets.md`. The next section shows a whole layout.

What each part does, and the rules for it:

- **`roles(user)`** maps a signed-in user to role strings. Without it the kit reads `user.roles` (an array) or `user.role` (a string). A user without a role maps to `[]`, never to an admin. Every `roles` list in the options shows an item to a user holding any listed role; no `roles` means everyone.
- **`sidebar.sections`** replace Payload's groups, and the sidebar stays open on desktop (1024 pixels and wider). Sections render in order under their `title`; groups in order inside them; entries in order inside groups.
  - Entry kinds: `{ collection }` (optionally `count: true`; a filtered count is a queue), `{ global }` (a singleton opens as its document), `{ queue }` (a named queue, below), `{ view }` (a named view).
  - Groups collapse by default; the group holding the current page is always open, and each editor's open or closed state is kept per user. Set `collapsible: false` on a group that must never close.
  - `icon` on a group or an entry is a Payload component path; the kit registers it in the import map.
  - Group labels must be unique across the whole tree, because Payload keys each group's open or closed state by its label; the kit throws at startup on a duplicate.
  - An entry the viewer cannot read never shows, whatever `roles` says.
  - A `{ view }` entry shows to a viewer who holds the view's `openView:<key>`; an entry's `roles` can only narrow that.
- **Drift check.** With `sidebar` set, every collection and global must be placed in `sections` or listed in `hidden`, and every view in `views` needs a `{ view }` entry; an unplaced one is hidden from the sidebar and named in a warning at dev startup. Entities with `admin.hidden: true` are skipped. Add a test that calls `assertSidebarPlacement(await config)` (exported from the package) so CI fails on a new unplaced collection.
- **`queues`** (each with an optional `icon`, used by its entries) name a shared query preset by its title on a collection; the entry links to the list with that preset applied and its `count` matches the list. Every link to that saved view opens it oldest first, and the kit's other links to the collection clear that order. A queue whose preset is not found is hidden, and the dev startup log names it; so does a title that more than one shared preset carries (the oldest wins). A queue on a collection without `enableQueryPresets`, or on an unknown collection, throws at startup.
- **`views`** (each with an optional `icon`, used by its entries) register a root admin route at `path` (under the admin route), shown only to a signed-in user who holds the view's `openView:<key>` capability; others get the login, Payload's unauthorized screen, or a not-found. The kit throws at startup on a path Payload uses itself and on two views with one path.
- **`search.sources`** feed ⌘K: per source the `collection`, the text `fields` matched, and the fields shown as `title`, `subtitle` and `image`; `limit` is 1 to 10. Every search reads what the collection's list shows the viewer, in the admin's locale, so a source the viewer cannot read drops out; `roles` narrows further. Search also offers Go to (the viewer's sidebar entries) and Create (the `create` list), which need no options of their own.
- **`create.collections`** list what "+ Create" and the `quickActions` widget offer, in order; each opens Payload's own create drawer. A collection the viewer may not create never shows.
- **`lists.<collection>.chips.presets`** put saved views as chips with counts above that list, by shared preset title (below).
- **`branding`** sets each key it is given and leaves the rest of the host's config alone.
  - `tokens` takes one `ThemeTokens` per theme: every colour key from the prototype, `breakdown` (the chart palette), `shadowCard`, `shadowOverlay`, and optional `elevation` anchors for Payload's grey ramp. Colours are `#rgb`, `#rrggbb` or `#rrggbbaa`; the kit throws at startup on anything else, naming the key. The kit maps them onto Payload's theme variables, so list and edit views follow without CSS of your own.
  - The kit warns at dev startup when ink, accent text or sidebar ink falls below 4.5:1, or a chart line colour below 3:1 on the feature card. Pick another shade until the warning is gone. Links on that card need no check: the kit lightens or darkens the accent there until it reads.
  - `fonts` name families; the project loads the files (Fonts, below).
  - Before setting `logo` or `icon`, look for `admin.components.graphics.Logo` and `Icon` in the project's config: when the project's component reads something editors set (a logo field in site settings), keep it and leave `logo` and `icon` unset, because the kit's image replaces the component and that field silently stops doing anything. The kit names a replaced Logo or Icon in a dev startup warning.
- **`dashboard.widgets`** is the catalog: one entry per row of `docs/admin-widgets.md`, keyed by a stable name, each with its `kind` and that kind's fields ([`widgets.md`](widgets.md), Pick the kind). Every entry becomes one Payload widget with the slug `admin-kit-<key>`, which each user can show or hide in the settings modal.
  - `empty` holds the catalog's empty text; `linkLabel` names the list link of a `timeSeries`, `rankedList`, `recordList` or `queue` ("View queue", "View leads"; default "View all"); `roles` limits who may see the widget; `draft: false` reads only published documents on a collection with drafts.
  - A `recordList` or `queue` row takes `glyph: "document" | "person" | "calendar"` when it has no image; a `_status` in a row reads "Unpublished changes" when the page is live with a newer draft; `status: { field, tones }` colours the client's own statuses, because only `draft` and `published` have a colour of their own; a `metric` takes an `icon` component. Quick create tiles reuse the sidebar icon of each collection entry.
  - A `metrics` band lists the keys of `metric` entries in `items`, at most four.
  - A widget on a collection the viewer cannot read is left out of their default layout; in a saved layout it shows "You can't open <collection>".
- **`dashboard.layouts`** give each role its starting dashboard: the first role of the user with a key in `layouts`, else `default`. Items are `{ widget: "<key>", width }` or `{ payloadWidget: "<slug>", width, data? }` for another plugin's widget; widths are Payload's (`x-small` to `full`, [`widgets.md`](widgets.md), Default dashboards).
  - When `@focus-reactive/payload-plugin-workflows` is installed and a finding is about approval or review, place its widget `{ payloadWidget: "workflows-plugin" }` in the layouts of the roles that approve, instead of building an approval widget.
  - A user's show and hide choices are saved as their own layout and kept. A widget later added to their role's layout appears in their settings modal as "New for your role", with a dot on the gear on the dashboard, until they switch it on or off; it is never inserted for them. "Reset to default" in the modal returns a user to their role's layout. Clear the test users' saved layouts before the agent check.
- **`dashboard.header`** sets the eyebrow, title and description above the dashboard per role, with `default`. **`ranges`** (default 7, 30, 90 days) and **`defaultRange`** (30) shape the date range, which sits in the URL as `?range=`.
- **Settings modal.** A gear in the top bar opens it for anyone who has at least one of its two sections.
  - Dashboard: whenever `dashboard` is set, each user with the `customizeDashboard` capability switches the widgets their role may see on or off for themselves, and resets to their role's layout. What is on comes first, under "On your dashboard", and the rest under "Available"; a metric that a band already shows says "Shown in" with the band's name. Payload's own "Dashboard ▾" edit menu is hidden, so this modal is the only way to change a dashboard.
  - Administration: **`settings.entries`** list the collections and globals that configure the site rather than hold its content: accounts, API keys, redirects, site-wide settings. Each takes an optional `label` and `description` (defaults: the entity's label and its `admin.description`), `icon` and `roles`, and shows only to a viewer who may read it. An entity in `settings.entries` leaves the sidebar and counts as placed for the drift check; the kit warns at dev startup when it is listed in both. Keep in the sidebar what editors compose content with (headers, footers, block templates), even when it is a global.
  - Without `sidebar`, Payload's own nav still lists settings entries; set `admin.group: false` on them there.
- **Next 16 in dev:** `/admin` can fail at random with "This page couldn't load" (`chunk.reason.enqueueModel is not a function`), with or without the kit. Set `experimental.reactDebugChannel: false` in the project's `next.config`; it only affects dev, and production builds never show it.
- **Motion** ships with the shell and needs no project setting.
- Recent activity reads audit-log events when `@focus-reactive/payload-plugin-audit-log` is installed, and the latest `updatedAt` otherwise, which shows what changed and when but not who.

## A dashboard of another shape

The widgets above suit a sales desk. An events team starts its day with what is coming up, so its dashboard opens with a list and has no chart:

```ts
import { type Loader, type RowsModel, viewerList } from "@focus-reactive/payload-plugin-admin-kit";

const upcoming: Loader<RowsModel> = async ({ req }) => {
  const events = viewerList(req, {
    collection: "events",
    where: { startsAt: { greater_than: new Date().toISOString() } },
  });
  const { docs, totalDocs } = await events.rows({ sort: "startsAt", limit: 8, depth: 0 });

  return {
    total: totalDocs,
    href: events.href,
    rows: docs.map((doc) => ({
      id: String(doc.id),
      title: String(doc.name),
      href: events.documentHref(String(doc.id)),
      meta: String(doc.city),
      aside: { kind: "date", date: String(doc.startsAt) },
    })),
  };
};

const eventsDashboard: AdminKitOptions["dashboard"] = {
  widgets: {
    comingUp: { kind: "recordList", label: "Coming up", load: upcoming, empty: "Events with a future start date will appear here." },
    gaps: {
      kind: "contentHealth",
      label: "Not ready to announce",
      checks: [{ label: "No venue yet", collection: "events", where: { venue: { exists: false } } }],
    },
    talks: { kind: "queue", label: "Talk proposals to answer", queue: "proposals", empty: "Every proposal has an answer." },
  },
  layouts: {
    default: [
      { widget: "comingUp", width: "large" },
      { widget: "gaps", width: "small" },
      { widget: "talks", width: "full" },
    ],
  },
};
```

Copy neither layout: take each role's first row from its most frequent job ([`widgets.md`](widgets.md), Default dashboards).

## Queues and chips need query presets

A queue's preset and a list chip's preset are rows in `payload-query-presets`, so:

1. Set `enableQueryPresets: true` on the collection.
2. If the project's database adapter runs with `push: false`, create and run a migration (`payload migrate:create`, then `payload migrate`, through the project's scripts), because the presets table does not exist until then.
3. Create each preset in a migration or the seed, never by hand in one database, because the sidebar is code and every database needs the row. Create it with `payload.create({ collection: "payload-query-presets", user: <an admin>, overrideAccess: false, data: { title, relatedCollection, where, access: { read: { constraint: "everyone" } } } })`. The title must equal the queue's `preset` or the chip's entry, and read `everyone` makes it shared, because the kit only looks up shared presets and a private preset is invisible to every other user.
4. Limit who may share a view: export a `filterConstraints` function from `src/access.policy.ts` and set it in `queryPresets` of the Payload config, as step 3 of "Queues" in the kit's README shows. Without it any admin user could share a view with a queue's title and replace the queue's filter, so the kit throws at startup. Take the roles from the session owner; everyone else keeps private views.
5. Done when a role that may not share gets an error on saving a shared view, the queue's entry and each chip show for each role they are placed for, each count equals the row count of the list it opens, and the first row of a queue's list is the record that has waited longest.

Renaming a preset in the admin hides its queue entry and chip until the options use the new title.

## Fonts

The project loads the font files; the kit only names the families. Add `@font-face` rules to the admin's own stylesheet (`app/(payload)/custom.scss`) for the files in `public/` (taken from the site, or from the `@fontsource` package of each family), because Payload marks its generated `(payload)/layout.tsx` "do not modify" and an edit there is lost on the next upgrade. Name the font source in `docs/admin-experience.md`.

## List parts

One list view and one edit view are restyled when the session owner approved them at stop 3 (SKILL.md, Rules). Theme variables carry the colours and fonts; these parts carry the rest:

- **Chips** come from `lists` (above).
- **`StatusCell`** (a dot and the option's label) and **`StackedCell`** (two lines: the value and a `secondary` field) go on a field's `admin.components.Cell`, with their props in `clientProps`.
- **`StatusSteps`** goes on a select field's `admin.components.Field` and shows the steps as radio buttons in the side panel, so use it only for a select with one value that never has to be cleared; `dates` names the date fields to show beside them, in the viewer's time zone.
- Read each part's component path and props from the kit's README and `dist`, then run `generate:importmap`.
- Two fields side by side use Payload's own `type: "row"` with `admin.width`; collapsed array rows use `admin.components.RowLabel` (admin-rules.md, Row titles).

## Client widgets and views

A widget or view unique to this client lives in the client repo (for example `src/components/admin/`), not in the kit. A client widget that a second client needs later moves into the kit.

- **First choice: a kit kind with `load`.** `load({ req, range })` returns the kind's model type from the package (`MetricModel`, `SeriesModel`, `BreakdownModel`, `RankedModel`, `RowsModel` and so on), or `undefined` for the empty state, as `upcoming` does above. The kit keeps the frame, the four states, the chart and the settings switch; the query is yours.
- **Then: `{ kind: "custom", Component }`**, a server component placed like any catalog entry. Read the date range with `readRange(req)`, and data with `viewerList(req, { collection, where?, window?, draft? })` (`count()`, `rows()`, and an `href` that opens the same rows) or `aggregate` from the package root; `findAsViewer` applies the viewer's access only, with no base filter or draft rule, so keep it for reads by id. Frame the component with `WidgetFrame` and draw with the chart primitives from `@focus-reactive/payload-plugin-admin-kit/ui`. Read their props from `dist/*.d.ts`. On a collection without drafts, counts go through Payload's `count`, which skips hooks keyed on the `read` operation: if the project scopes a role's rows in such a hook, move that scope into `access.read` or `admin.baseFilter`.
- Read data only through the package's readers, because they force the viewer's access; a plain `payload.find` reads as an admin and shows editors rows they may not open.
- A widget is a server component. Payload passes it `req`, `widgetData`, `widgetSlug`, `cookies`, `locale`, `permissions` and `user`, the signed-in viewer.
- Take every menu, popover, picker, combobox and drag and drop in a client widget from Payload UI (`@payloadcms/ui`) or Radix, never hand-written, because a hand-written one misses keyboard use, focus return and screen reader roles.
- Treat `widgetData` as untrusted, because it is whatever the browser sent: check each value against what the config allows before using it.
- A view's `Component` is a server component, rendered inside Payload's own frame with the server props Payload gives a view; a client component there gets none of them.
- Strings an editor reads go through the project's translations when the admin has more than one language.
- A screen that is a workflow of its own (a calendar, a review board) is out of scope (SKILL.md, Rules, Scope).

## The local demo seed

When the prototype used `docs/admin-demo-data.json`, load it into the local database with its own script, so the agent check sees what the session owner approved.

- Keep it apart from the project's seed: its own file and script (`seed:demo`), never called by `seed`, because the main seed may run against a shared or deployed database.
- Guard it before anything connects. Parse `DATABASE_URL` with the driver's own parser (for Postgres, `pg-connection-string`), because the driver takes `?host=` and `?port=` over the URL's authority. Accept only the driver's TCP schemes (`postgres:`, `postgresql:`), and refuse unless the parsed host is `localhost`, `127.0.0.1` or `::1` (not a socket path), the URL has no `sslmode`, `NODE_ENV` is not `production`, and `--local` was passed. Import the Payload config only after the guard passes, so a refused run never opens a pool. Print the parsed host and port it will write to.
- Make it idempotent: upsert by a natural key (email plus company, a slug), so a second run adds nothing.
- Store dates in `docs/admin-demo-data.json` as days before or after the seeding day, and let a second run move them, because fixed dates leave the 7-day range empty a week later. Seed again on the day of a demo.
- Insert through the Local API, then set historical `createdAt` and `updatedAt` with `payload.db.updateOne`, because the Local API stamps the current time. On a collection with drafts, also patch the latest version row (`payload.db.updateVersion`), because draft reads come from the versions table.
- Patch existing seed records by slug instead of creating twins; queue future publish jobs through `payload.jobs.queue`.
- Section and block pictures (`imageURL`, `admin.images`) are captures of the client's own sections, kept in the repo's `public/`. Never use a placeholder image or a third-party image host, because an editor picks a section by its picture and the host sees every admin visit.
- Copy no users or credentials into the data; the test users come from the local setup.
- Done when two runs in a row leave the same row counts, the newest demo record is dated today, and a run with a non-local `DATABASE_URL` refuses before connecting.

## Placement for a live client

Keep where anything editors use daily already sits, unless a finding says that placement is the problem, because moving a daily destination costs every editor a search the next morning.
A project is live when its edit activity shows editors working in a deployed admin.

## The "What's new in your admin" note

For a live client, write the note after the agent check passes, in the client's words, for editors:

- one line per change: what is different and what it saves them ("New quote requests now open from the top of the sidebar, with how many are waiting");
- before and after screenshots per role from the agent check;
- where their dashboard settings live: the gear in the top bar, where they show or hide widgets and "Reset to default" brings back their role's layout;
- who to ask, by role.

Done when the note is in `docs/` beside `admin-experience.md` and linked from it.
