# @focus-reactive/payload-plugin-admin-kit

Tailor the [Payload CMS](https://payloadcms.com/) admin to how a project's editors work, from one option object: a branded shell (a permanent dark sidebar with icons, counts, saved queues and collapsible groups; a top bar with search, a theme toggle and a Create menu), brand tokens and fonts for light and dark, per-role dashboards built from widget kinds with a shared date range, saved-view chips and status cells for lists, and protected custom views in the nav.

Lists and forms stay Payload's own views, restyled through Payload's theme variables. Every number, row, search result and link is read with the viewer's own access.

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
import {
  type AdminKitOptions,
  metric,
  metrics,
  queue,
  quickActions,
  recent,
  timeSeries,
} from "@focus-reactive/payload-plugin-admin-kit";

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
              { collection: "pages", count: true, icon: "/components/admin/icons#PageIcon" },
              { global: "header", label: "Site header" },
            ],
          },
        ],
      },
      {
        title: "Administration",
        roles: ["admin"],
        groups: [
          { label: "Team", collapsible: false, entries: [{ collection: "users" }, { view: "team" }] },
        ],
      },
    ],
    hidden: ["media"],
  },
  branding: {
    titleSuffix: "– Client",
    favicon: "/brand/favicon.svg",
    logo: { src: "/brand/logo-light.svg", alt: "Client" },
    icon: { src: "/brand/icon.svg", alt: "Client" },
    login: { image: { src: "/brand/login.jpg", alt: "" }, tagline: "Welcome back" },
    tokens: { light: lightTokens, dark: darkTokens },
    fonts: { display: "Newsreader, serif", body: "Inter, sans-serif", mono: "IBM Plex Mono, monospace" },
    radius: { s: 8, m: 12, l: 18 },
  },
  search: {
    sources: [
      { collection: "pages", fields: ["title", "slug"], subtitle: "slug" },
      { collection: "products", fields: ["name"], image: "image", roles: ["admin", "sales"] },
    ],
  },
  create: { collections: ["pages", { collection: "users", roles: ["admin"] }] },
  lists: { pages: { chips: { presets: ["Pages in review", "Published"] } } },
  dashboard: {
    header: { default: { eyebrow: "Client", title: "Today", description: "What needs you now." } },
    widgets: {
      pagesUpdated: metric({ label: "Pages updated", collection: "pages", date: "updatedAt", compare: "previous-period" }),
      band: metrics({ label: "At a glance", items: ["pagesUpdated"] }),
      updates: timeSeries({ label: "Updates over time", collection: "pages", date: "updatedAt", compare: "previous-period" }),
      review: queue({ label: "In review", queue: "review", linkLabel: "View queue", row: { title: "title" } }),
      create: quickActions({ label: "Quick create" }),
      recent: recent({ label: "Recent activity", collections: ["pages"], limit: 8 }),
    },
    layouts: {
      default: [
        { widget: "band", width: "full" },
        { widget: "updates", width: "large" },
        { widget: "create", width: "small" },
      ],
      editor: [
        { widget: "band", width: "full" },
        { widget: "review", width: "medium" },
        { widget: "recent", width: "medium" },
        { payloadWidget: "workflows-plugin", width: "full" },
      ],
    },
    gallery: { roles: ["admin"] },
  },
};
```

### Roles

`roles(user)` maps a user to role strings. Without it the kit reads `user.roles` when it is a string array, else `user.role` when it is a string. Every `roles` list in the options shows the item to a user holding any of the roles; no list means everyone.

### Sidebar

- `sections` replace Payload's groups: sections in order, each with an optional `title`, groups in order inside them, entries in order inside groups. The Dashboard link sits above them.
- Entries: `{ collection, count? }` (`count` is `true` or a `where`), `{ global }` (opens the global's document), `{ queue }` and `{ view }` (below). Each takes an optional `label`, `icon` and `roles`.
- `icon` on a group or an entry is a Payload component path; the kit adds it to the import map. A collection entry's icon is also used on that collection's Quick create tile.
- Groups collapse. The toggle carries `aria-expanded`, the open state is Payload's own per-user nav preference (kept by label), and the group holding the current page is always open. `collapsible: false` makes a group a plain heading.
- From 1024 px the sidebar stays open and clickable (220 px wide, 200 px up to 1280 px), and Payload's hamburger is hidden; below that Payload's own toggle returns.
- With `dashboard.gallery` set, a "Widget gallery" link is pinned at the bottom for the gallery's roles.
- An entry the viewer cannot read never shows, whatever `roles` says. A `{ view }` entry shows to the view's own `roles`.
- Group labels must be unique across the tree, because Payload keeps a group's open state by its label. The kit throws at startup on a duplicate.
- Entity entries keep Payload's element ids (`nav-<slug>`, `nav-global-<slug>`); a queue is `nav-queue-<key>`, a view `nav-view-<key>`.
- With `sidebar` set, a collection or global that is neither placed nor in `hidden` is not in the nav. See [Drift check](#drift-check).
- Only `sidebar` makes the kit set `admin.components.Nav`. It then replaces a Nav the project already has, and the development startup log names the replaced component. Without `sidebar` the kit leaves `admin.components.Nav` as it found it: the project's own Nav, or Payload's.
- The nav renders at once and its entries stream in when their counts and queue lookups finish.
- The sidebar's colours come from `branding.tokens`; without tokens it falls back to Payload's theme. `branding.logo` sits on the dark sidebar, so give it a variant that reads on `sidebar`.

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
- `favicon`, `logo` (login and sidebar) and `icon` (the small mark in the step nav) take URLs. `logo` and `icon` replace a project's own `admin.components.graphics.Logo` and `Icon`, and the development startup log names the replaced component; leave them unset to keep a project component, for example one that reads a logo from the editors' settings.
- `login` adds an image banner and a tagline above Payload's login form. The tagline takes a string or a `{ en, de }` object.
- `tokens` is `{ light, dark }`, one `ThemeTokens` object per theme (the type lists every key: `canvas`, `surface`, `input`, `ink`, `accent`, `accentHover`, `accentInk`, `accentSoft`, the `sidebar*`, `chip*`, `feature*` and `chart*` colours, `breakdown` (a list), `thumb`, `overlay`, `photoOverlay`, `positive`, `warning`, `negative`, `shadowCard`, `shadowOverlay`). `muted` and `line` are derived when left out. `elevation` takes optional anchors (`{ 50: "#…", 100: "#…" }`); Payload's 21 elevation steps are mixed in OKLab between them, from `surface` at 0 to `ink` at 1000.
  - The kit writes one `<style>` with `--ak-*` variables and maps them onto Payload's own: `--theme-bg`, `--theme-elevation-*`, `--theme-input-bg`, `--theme-text`, `--theme-border-color`, `--theme-overlay`, the `--theme-success-*`, `--theme-warning-*` and `--theme-error-*` ramps, primary buttons (a disabled button stays grey), the focus ring and the active nav mark. Lists and edit forms pick these up without any change to their views.
  - Colours must be `#rgb`, `#rrggbb` or `#rrggbbaa`; shadows `none` or up to four px lengths and a hex colour (`0 2px 3px #241b1308`). Anything else throws at startup, naming the option.
  - In development the kit warns when, in either theme, ink on canvas or surface, accent text, sidebar ink on the sidebar or feature ink on the feature card falls below 4.5:1, or a chart line colour on the feature card below 3:1. Breakdown colours are exempt: every breakdown prints its labels and values as text.
- `fonts` takes CSS `font-family` lists for `display` (titles and figures), `body` and `mono`. Values may hold letters, digits, spaces, commas, quotes and hyphens only. The kit does not load fonts: self-host them with `@font-face` in the project's `(payload)/custom.scss`, for example from the `@fontsource` packages.
- `radius` is `{ s, m, l }` in px, integers 0–32, mapped to Payload's `--style-radius-*`.

### Search

`search.sources` adds a ⌘K (Ctrl+K) button to the top bar. Each source is `{ collection, fields, title?, subtitle?, image?, label?, roles?, limit? }`.

- The dialog queries `GET /api/admin-kit/search?q=`. A query is trimmed and must be 2–80 characters; anything shorter returns no groups. A request without a signed-in admin user gets 401.
- Each source matches `like` on its own `fields` only, reads with the viewer's access (`overrideAccess: false`) and returns at most `limit` results, 10 at most. A source whose collection the viewer cannot read is dropped from the results, as is a source whose `roles` exclude the viewer.
- Results show `title` (default: the collection's `useAsTitle`), `subtitle` and an `image` (an upload field) and open the document. Two more groups come from the browser: "Go to" (the viewer's sidebar entries) and "Create" (the viewer's create menu).
- In development the kit warns about a source that names no collection or a field the collection does not have.

### Create

`create.collections` adds "+ Create" to the top bar. Entries are slugs or `{ collection, label?, roles? }`. The menu lists the collections the viewer may create; each opens Payload's own document drawer, with its fields, validation, drafts and access. After a save a toast offers to open the document. The same list is the default for the `quickActions` widget.

### Theme toggle

With `sidebar`, `search` or `create` set, a light/dark toggle sits in the top bar. It uses Payload's own theme setting, so the choice is the user's admin preference.

### Lists

What theme variables cannot reach in Payload's list and edit views, the kit adds through Payload's component slots:

- `lists.<collection>.chips.presets` puts saved views as chips above the list table, each with its count read with the viewer's access. Chips name shared query presets by title (see [Queues](#queues)), so the collection needs `enableQueryPresets: true`; the kit throws at startup without it. A chip does a full page load, because Payload's list keeps its query in client state.
- Three components a project wires itself, in a field's `admin.components`:

| Component | Slot | `clientProps` |
| --- | --- | --- |
| `@focus-reactive/payload-plugin-admin-kit/rsc#StatusCell` | `Cell` of a select field | `tones?: Record<value, "neutral" \| "accent" \| "positive" \| "warning" \| "negative">`: a coloured dot and the option label |
| `@focus-reactive/payload-plugin-admin-kit/rsc#StackedCell` | `Cell` of any field | `secondary`: comma-separated field paths (`"fullName,country"`) shown as a second line; `mono?: true` sets the first line in the mono font |
| `@focus-reactive/payload-plugin-admin-kit/rsc#StatusSteps` | `Field` of a select field | `tones?` as above; `dates?`: field names (`createdAt`, `updatedAt`, …) listed under the steps. It renders Payload's own select underneath, so keyboard use and form state are Payload's |

```ts
{
  name: "status",
  type: "select",
  options: [/* … */],
  admin: {
    position: "sidebar",
    components: {
      Cell: { path: "@focus-reactive/payload-plugin-admin-kit/rsc#StatusCell", clientProps: { tones: { new: "accent" } } },
      Field: { path: "@focus-reactive/payload-plugin-admin-kit/rsc#StatusSteps", clientProps: { dates: ["createdAt", "updatedAt"] } },
    },
  },
}
```

Override a kit string in your own translations, for example `i18n.translations.en.adminKit.listCreatedAt: "Received"`.

### Dashboard

The dashboard is Payload's modular dashboard. Every entry in `dashboard.widgets` is registered as a Payload widget with the slug `admin-kit-<key>`, and `layouts` give each role its default: the first of the viewer's roles with a key, else `default`. A layout item is `{ widget: "<key>", width }`, or `{ payloadWidget: "<slug>", width, data? }` for another plugin's widget (`workflows-plugin`) or Payload's own `collections`. Widths are Payload's: `x-small` 25 %, `small` 33 %, `medium` 50 %, `large` 66 %, `x-large` 75 %, `full`.

The default layout leaves out widgets whose collection the viewer cannot read and widgets whose `roles` exclude the viewer. A widget a user adds anyway shows a "You can't open …" frame.

`header` sets the page heading per role (`{ default: { eyebrow?, title, description? }, <role>: … }`), with a date range control. The range is `?range=<days>`, one of `ranges` (default `[7, 30, 90]`, default `defaultRange` 30); any other value falls back to the default. Every widget on the page reads it.

Widgets are built with factories from the package root. Every kind takes `label`, `description?`, `empty?` (the empty-state text), `linkLabel?` (the list link, default "View all"), `minWidth?` and `roles?`. Data kinds also take `where?`, `draft?` and `load({ req, range })`, which replaces the kit's query and keeps its presentation.

| Kind | Spec | Shows |
| --- | --- | --- |
| `metric` | `collection, date?, compare?: "previous-period", sum?, icon?, link?, spark?` | a figure with its change on the previous period |
| `metrics` | `items`: keys of `metric` entries | up to four metrics as one band of divided tiles |
| `timeSeries` | `collection, date, bucket?, compare?, sum?, mark?: "line" \| "columns", tone?` | counts or sums per day (7 and 30 days) or week (90), the previous period dashed |
| `breakdown` | `collection, groupBy, date?, order?, top?, rest?, form?: "segmented" \| "bars", sum?` | shares per group; `rest` adds an "Other" total |
| `rankedList` | `collection, groupBy, date?, image?, top?, sum?, countBy?, compare?` | top groups as bars, with an optional thumbnail |
| `recordList` | `collection, sort, row, date?, limit?` | rows with title, meta, status badge, date or age, image or glyph |
| `queue` | `queue, row?, limit?, lateAfterHours?` | the rows of a [queue](#queues), oldest first, with "N waiting" |
| `contentHealth` | `checks: { label, collection, where, link? }[]` | counts of documents that need attention |
| `quickActions` | `collections?` (default `create.collections`) | create tiles that open Payload's drawer |
| `photoCard` | `collection, image, sort?, title?, eyebrow?` | the newest document with its photo |
| `heatmap` | `collection, date` | records by weekday and hour |
| `recent` | `collections, limit?, range?` | the latest change per document; who changed it with [`payload-plugin-audit-log`](../payload-plugin-audit-log), else from `updatedAt` |
| `scheduled` | `collections?, globals?, queue?` | upcoming scheduled publishes the viewer may update or publish, as Payload's Schedule drawer shows them |
| `stale` | `collections, days` | documents not updated in `days`, oldest first |
| `custom` | `Component, fields?, maxWidth?` | your own server component (below) |

`row` is `{ title, glyph?: "document" \| "person" \| "calendar", meta?, status?, aside?: { field } \| "age" \| "date", image? }`; paths may be dotted (`items.name`). `link` is `"list"`, `{ preset: "<title>" }` or `{ href }`.

Every widget shows a skeleton while it loads, then its content, an empty state, a no-access state or an error state with a retry. Charts carry a visually hidden table of their values and can be inspected with the pointer or the arrow keys.

Aggregations read rows with the viewer's access, at most 10 000 per window. Above that a count falls back to one count per bucket or group, and a sum shows "Too many records to chart here".

`gallery: { roles?, path? }` adds a protected view (default `/widget-gallery`, roles default `["admin"]`) that renders every catalog widget live, marked "On by default for <roles>" or "Available", and every kind in each state. Use it to choose widgets per role.

A layout naming an unknown key is a development warning, not an error. A user who saved their own layout keeps it: a new role default reaches them only after they press **Reset** in the dashboard's edit mode.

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

There are two ways to add a client's own widget:

1. **A kit kind with its own `load`.** The kit keeps the frame, states and chart; `load({ req, range })` returns the kind's model type (`MetricModel`, `SeriesModel`, `BreakdownModel`, `RankedModel`, `RowsModel`, … from the package root).

   ```ts
   rankedList({
     label: "Most requested products",
     load: async ({ req, range }) => ({ rows: await topProducts(req, range) }),
   });
   ```

2. **`custom({ Component })`.** A server component that gets Payload's widget props plus `range` and its `spec`. Payload 3.84 passes no `user`: read the viewer from `req.user`.

   ```tsx
   import { aggregate, readRange } from "@focus-reactive/payload-plugin-admin-kit";
   import { Columns, WidgetFrame } from "@focus-reactive/payload-plugin-admin-kit/ui";
   import type { WidgetServerProps } from "payload";

   export const PagesPerDay = async ({ req }: WidgetServerProps) => {
     const range = readRange(req);
     const { total, buckets = [] } = await aggregate(req, {
       collection: "pages",
       date: "createdAt",
       range,
       bucket: "day",
     });
     const points = buckets.map((bucket) => ({ start: bucket.start, current: bucket.value }));
     return (
       <WidgetFrame state={total > 0 ? "ready" : "empty"} title="Pages per day">
         <Columns bucket="day" points={points} title="Pages per day" />
       </WidgetFrame>
     );
   };
   ```

- Read through `aggregate`, `findAsViewer` and `countAsViewer` from the package root. They force `overrideAccess: false` with the viewer, add the collection's list base filter, count drafts the way the list does, and leave the request's locale as they found it. `aggregate` buckets by day or week (`bucketFor(days)`), compares with the previous period, groups (select labels, relation titles; unreadable keys fold into "Other") and sums; it throws `AggregateLimitError` above `maxRows`.
- `readRange(req)` gives the page's range `{ days, from, to, previous }`. `scheduledTargets(req, spec)` lists the scheduled publishes the `scheduled` kind shows.
- From `@focus-reactive/payload-plugin-admin-kit/ui`: `WidgetFrame` (`state`: `ready`, `loading`, `empty`, `no-access`, `error`), `WidgetBody` (streams a promise of `WidgetState` into the frame from a client component), the charts `LineChart`, `ChartLegend`, `Columns` (also stacked), `Sparkline`, `SegmentedBar`, `RankedBars`, `Heatmap`, and `CreateLauncher`. Charts use only the `--ak-chart-*`, `--ak-feature*` and `--ak-breakdown-*` colours.
- The option types (`AdminKitOptions`, `WidgetSpec`, `ThemeTokens`, `SearchSource`, `LayoutItem`, …) are exported from the package root.
- `widgetData` is whatever the browser sent: check it against your config before using it.

## Known limits

- Counts and queue lookups are plain reads on every admin page render: one per counted entry and two per queue. A chip list reads one count per chip.
- Recent activity without the audit-log plugin cannot say who made a change.
- A saved dashboard layout hides new role defaults until the user resets it (Payload).
- Payload's "add widget" list in edit mode offers every registered widget, not only the viewer's role's; a widget the viewer may not read shows the no-access frame.
- A widget re-rendered by edit mode shows the default range until the page reloads.
- Widths are Payload's fixed percentages, so a wide screen gets a centred content column, not more columns.
- `src/branding/views.css` (list and document titles, table card, document bar) and `src/sidebar/Shell.css` (the permanent sidebar on `.template-default` and the nav toggler) target Payload's class names, and a Payload upgrade can need them updated. Payload 4 drops `--theme-elevation-*`; the mapping lives in `src/branding/tokens.ts`.
- The kit copies two pieces of Payload's nav that 3.x does not export (`getNavPrefs`, the settings menu button); a Payload upgrade can need them updated.

## License

MIT
