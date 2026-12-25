# @focus-reactive/payload-plugin-admin-kit

Tailor the [Payload CMS](https://payloadcms.com/) admin to how a project's editors work, from one option object: a branded shell (a sidebar with a rail of labelled areas and one panel for the picked area, with counts, saved queues, pinned links and recent documents, that folds down to the rail; a top bar with search, a theme toggle and a Create menu), brand tokens and fonts for light and dark, per-role dashboards built from widget kinds with a shared date range, saved-view chips and status cells for lists, and protected custom views in the nav.

Lists and forms stay Payload's own views, restyled through Payload's theme variables. Every number, row, search result and link is read with the viewer's own access.

The [`tailor-payload-admin`](../../.agents/skills/tailor-payload-admin/SKILL.md) agent skill helps you work out what to put in these options for a client, starting from how their editors work.

## Setup

Requires `payload`, `@payloadcms/ui`, `@payloadcms/next` and `@payloadcms/translations` 3.90+, a Next.js version Payload 3.90 supports (see `peerDependencies`), `react` 19, and [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md) with the config wrapped in `withAccessPolicy`.

```ts
// src/access.policy.ts
import { type AccessPolicy, defineAccessPolicy, gate } from "@focus-reactive/payload-plugin-guard";

import type { Config } from "./payload-types";

const holds = (...allowed: string[]) =>
  gate(({ req }) => req.user?.collection === "users" && allowed.includes(req.user.role ?? ""));

const isAdmin = holds("admin");
const isStaff = holds("admin", "editor");

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...an entry for every collection of the project
    "payload-query-presets": "payload-default", // with `enableQueryPresets` on any collection
  },
  plugins: {
    "admin-kit": {
      search: isStaff,
      customizeDashboard: isStaff,
      personalizeSidebar: isStaff,
      "openView:team": isAdmin,
    },
  },
}) satisfies AccessPolicy<Config>;
```

```ts
// payload.config.ts
import { adminKitPlugin } from "@focus-reactive/payload-plugin-admin-kit";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";

import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...
    plugins: [adminKitPlugin({ access: accessPolicy.plugins["admin-kit"], ...adminKitOptions })],
  })
);
```

Then run `payload generate:importmap`. With only `access` the kit changes nothing you can see and leaves `admin.components.Nav` alone.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-admin-kit/AI_SETUP.md).

The plugin carries `order: 100`, so Payload applies it after the workflows, MCP and audit-log plugins wherever it sits in `plugins`.

## Access and capabilities

`access` is a required option with one gate per capability. A gate you leave out stops the boot.

| Capability | Lets a user | Also needs |
| --- | --- | --- |
| `search` | open ⌘K search and call `GET /api/admin-kit/search` | read access to each searched collection, and the source's `roles` |
| `customizeDashboard` | show, hide and reset their own widgets in the settings dialog, and call `/api/admin-kit/dashboard-settings`. It gates the kit's settings only: Payload lets every signed-in user write their own preferences, the stored layout included | the [access the widget needs](#dashboard), and the widget's `roles` |
| `personalizeSidebar` | pin links, and have the documents they open remembered, through `POST /api/admin-kit/sidebar`. It gates the kit's settings only, like `customizeDashboard` | read access to the pinned link or the document |
| `openView:<key>`, one per entry of `views` | open that custom view and see its sidebar entries | nothing: the component reads its data as the viewer |

- A gate says who may use the feature at all. The `roles` lists in the options narrow it per source, widget or entry. Both must hold.
- A user without a capability does not see its control: no search button, no Dashboard section in the settings dialog, no pins and no recent documents in the sidebar, no view entries.
- A user without a role holds no role, so a gate that names a role refuses them and every item with a `roles` list is hidden from them.
- The kit owns no collection, so the policy needs no other entry for it. The dashboard layout is stored in Payload's own `payload-preferences`, one row per user, pins and recent documents there too, one row each, and queues and chips read `payload-query-presets`.
- Widget keys and labels are not secret. Payload sends them to every signed-in user, along with every collection and field name. Only what a widget reads is protected.
- The endpoints take a signed-in admin panel session. An anonymous request gets 401. A user of another auth collection, an API key, and a user without the capability get 403.
- `GET /api/admin-kit/capabilities` answers which of them the caller holds. Check it first when an entry or a widget that should show does not.

## Options

The options below go beside `access`:

```ts
import {
  type AdminKitOptions,
  kitIcon,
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
    },
  },
  sidebar: {
    sections: [
      {
        title: "Content",
        groups: [
          {
            label: "Pages",
            icon: kitIcon("Files"),
            entries: [
              { queue: "review", count: true },
              { collection: "pages", count: true, icon: kitIcon("FileText") },
              { global: "header", label: "Site header" },
            ],
          },
        ],
      },
      {
        title: "Team",
        roles: ["admin"],
        groups: [{ label: "People", icon: kitIcon("Users"), entries: [{ view: "team" }] }],
      },
    ],
    hidden: ["media"],
  },
  settings: {
    entries: [
      { collection: "users", description: "Accounts and roles", roles: ["admin"] },
      { global: "site-settings", icon: kitIcon("Settings") },
    ],
  },
  branding: {
    titleSuffix: "– Client",
    favicon: "/brand/favicon.svg",
    logo: { src: "/brand/logo.svg", srcDark: "/brand/logo-on-dark.svg", alt: "Client" },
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
        { widget: "band" },
        { widget: "updates", span: 3 },
        { widget: "create" },
      ],
      editor: [
        { widget: "band" },
        { widget: "review" },
        { widget: "recent" },
        { payloadWidget: "workflows-plugin" },
      ],
    },
  },
};
```

### Roles

`roles(user)` maps a user to role strings. Without it the kit reads `user.roles` when it is a string array, else `user.role` when it is a string. Every `roles` list in the options shows the item to a user holding any of the roles; no list means everyone. Return `[]` for a user without a role. A fallback to an admin role would show new accounts the items you reserved for admins.

### Sidebar

The sidebar is a rail of areas with one panel beside it.
Each group is an area on the rail, an icon with a caption. The panel shows the links of one area: the one the open page belongs to, until the viewer picks another.

- `sections` replace Payload's groups: sections in order, groups in order inside them, entries in order inside groups. A section leaves a gap on the rail. Its optional `title` is not shown; a screen reader announces it as the name of those areas.
- Entries: `{ collection, count? }` (`count: true` shows how many rows the collection's list shows; for a filtered count, use a [queue](#queues)), `{ global }` (opens the global's document), `{ queue }` and `{ view }` (below). Each takes an optional `label`, `icon` and `roles`.
- Plan four to eight areas and keep their labels short. A caption is 68 px wide and gets two lines; the rest is cut, and the full name is in the area's tooltip and the panel's title.
- Give every group an icon. A group without one shows a folder, and the development startup log names it. A link without one shows a page icon.
- `kitIcon("Files")` names one of the icons the kit ships, a set of [Lucide](https://lucide.dev) icons your editor completes as you type. For any other icon, pass the Payload component path of your own component. The kit adds both to the import map, so run `payload generate:importmap` after a change.
- A collection entry's icon is also used on that collection's Quick create tile and beside its recent documents; an icon in `settings.entries` is not.
- **Home** is the first area and needs no configuration. It opens the dashboard and shows its own panel at once: `branding.logo` (up to 32 px high) or, without a logo, the heading "Home"; the Dashboard link; every queue with its count; the viewer's pins; and their recent documents. When the project has folders with `browseByFolder`, Payload's Browse by Folder comes under Dashboard.
- **Pins and recent documents** belong to each person and need the [`personalizeSidebar`](#access-and-capabilities) capability. See [Pins and recent documents](#pins-and-recent-documents).
- **Counts.** A queue's count shows beside its link, and on its area while the link is out of sight. The rail stops at "99+".
- **Collapsed.** From 1024 px the sidebar is always on screen, and Payload's hamburger is hidden. The button at its top slides the panel away and leaves the rail, 80 px wide instead of 316 px. Clicking an area then opens its panel over the page. Escape, a click outside, a second click on the area or following a link closes it. The choice is kept per user, in the `open` value of Payload's own nav preference.
- **Phones and small tablets.** Below 1024 px Payload's own button opens the same rail and panel as a menu over the page, never collapsed.
- The bottom of the rail holds Payload's `settingsMenu`, the log out button (or the project's own `admin.components.logout.Button`) and a link to the viewer's account. Each has room for an icon, not for a wide button.
- The project's `beforeNav` and `beforeNavLinks` components show at the top of the panel under its heading, and `afterNavLinks` and `afterNav` at its end, in every area.
- The rail and the panel keep their scroll position from page to page, per browser tab (`sessionStorage`).
- An entity listed in `settings.entries` is left out of the sidebar and counts as placed. See [Settings](#settings).
- An entry the viewer cannot read never shows, whatever `roles` says, and an area without entries is not on the rail. A `{ view }` entry shows to a viewer who holds the view's `openView:<key>` capability.
- Entity entries keep Payload's element ids (`nav-<slug>`, `nav-global-<slug>`); a queue is `nav-queue-<key>`, a view `nav-view-<key>`. Only the links of the open panel are in the page.
- With `sidebar` set, a collection or global that is neither placed nor in `hidden` is not in the nav. See [Drift check](#drift-check). In development the kit also warns about an entry that names a collection, global, queue or view that does not exist.
- Only `sidebar` makes the kit set `admin.components.Nav`. It then replaces a Nav the project already has, and the development startup log names the replaced component. Without `sidebar` the kit leaves `admin.components.Nav` as it found it: the project's own Nav, or Payload's.
- The nav renders at once; counts, queues, pins and recent documents stream in when their reads finish. A count that fails, or takes longer than 10 seconds, leaves its entry without a number; a queue whose lookup does is left out of that page, and pins and recent documents that do are too. The server log names it.
- The sidebar takes its colours from `branding.tokens`: the rail is `canvas`, the panel `surface`, the current link `accent` on `accentSoft`. Without tokens it uses Payload's theme. It has no colours of its own to set.
- It has its own font. See [the sidebar's font](#the-sidebars-font).
- To show the project's own Logo component in the sidebar, for example one that reads a logo from the editors' settings, add it to Payload's `admin.components.beforeNavLinks`. It then shows in every area.

#### Pins and recent documents

- A pin is a link to a collection, a global or a view of the sidebar. Hovering, focusing or touching a link shows its pin button, and "Edit" on the Home panel lists every link to tick. Queues are always on Home, so they have no pin.
- Until someone changes a pin, the first two links they can see are pinned.
- Recent documents are the ones that person opened or saved in the admin, drawers included, newest first. A panel shows five: on Home of every collection in the sidebar, in an area of its own collections. Bulk edits and changes through the API are not recorded. The kit keeps the last 50 per person.
- Both are saved in Payload's own `payload-preferences`, one row for each pin and each document (`admin-kit-pin-…`, `admin-kit-recent-…`), so they follow a person to another browser, and two open tabs do not undo each other. There is no new collection and no migration.
- Only the collection and the id of a document are stored. Its title is read with the viewer's access on each page. A document they can no longer read, or that was deleted, is left out, and a pin whose link they lost comes back when their access does.
- `POST /api/admin-kit/sidebar` saves a change. It takes `{ intent: "pin" | "unpin", pin: "collection:<slug>" }` (also `global:<slug>` and `view:<key>`) or `{ intent: "opened", collection, id }`, and answers `{ readAt, pins, recents }`. A malformed body or a link that is not in the viewer's sidebar gets 400, a document they cannot read 404. Without `sidebar` it does not exist.
- When a pin cannot be saved, the link goes back to what it was and an error toast says so.

### Queues

A queue names a shared [query preset](https://payloadcms.com/docs/query-presets/overview) by its title on a collection. Its entry links to the list with that preset applied, and its count is the number of rows that list shows.

1. Set `enableQueryPresets: true` on the collection, and run a migration if the database does not push its schema.
2. Create the preset in a migration or the seed, readable by everyone, so every database has it. `admin` below is a user allowed to share views, such as the first one with the admin role. A new database has no users while its migrations run, so create the preset from the seed there. Run `payload generate:types` first, or the collection has no type yet:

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

3. Say who may share a view. The kit finds a queue's view by title, and Payload lets any admin user share one, so a user could share a view with the queue's title and replace its filter. Payload also accepts a `createdAt` from the client, so an older view does not protect the title. Nobody sees more than their own access allows, but the queue shows the wrong rows. The guard keeps Payload's own access for query presets, so the rule goes in `queryPresets`:

   ```ts
   // access.policy.ts
   export const savedViewSharing: NonNullable<PayloadConfig["queryPresets"]>["filterConstraints"] = ({
     options,
     req,
   }) =>
     req.user?.collection === "users" && req.user.role === "admin"
       ? options
       : options.filter((option) => typeof option !== "string" && option.value === "onlyMe");

   // payload.config.ts
   queryPresets: { access: {}, constraints: {}, filterConstraints: savedViewSharing },
   ```

   Everyone else can still save private views, which the kit never uses. The rule also runs on a migration or seed, even with `overrideAccess: true`, so pass `user` as in step 2. Without a rule the kit throws at startup as soon as a queue or a list chip is set. To let everyone share, return `options` unchanged. List chips find their views the same way.

A queue takes an optional `icon` (a Payload component path), used by its sidebar entries unless the entry sets its own.

Only shared presets count, and the oldest wins when two share a title. A queue whose preset is missing is hidden, and the development startup log says so. So renaming a preset in the admin hides its queue or chip until the options use the new title. A queue on a collection without `enableQueryPresets`, or on a collection the config does not have, throws at startup.

A queue opens its list oldest first from everywhere: the sidebar, the `queue` widget, a chip and any `{ preset }` link to its saved view. Sorting inside the list works as usual after that.

Payload keeps the last `?preset=` and `?sort=` of a list in the viewer's preferences. When a collection has a queue, its other links send both empty, so "Pages" always opens every page in the collection's own order, and a sort the viewer picked there lasts until they follow a link again (the chips keep it). On a collection without a queue, an entry that shows a count links `?preset=`, so the count matches the list, and no link touches the sort.

A queue entry is marked current when the open list has its preset: from the URL's `preset`, or, when the URL has none, from the preset the list stored for the viewer.

### Views

Each view becomes an admin route at `path`, inside Payload's frame, with a nav entry for `{ view: key }`.

- A visitor who is not signed in is sent to the login and back. A user Payload denies the admin gets Payload's unauthorized screen. A user without the view's `openView:<key>` capability gets a not-found.
- `Component` is a server component. It receives the server props Payload gives an admin view (`initPageResult`, `params`, `searchParams`, …). `icon` is an optional Payload component path, used by the view's sidebar entries unless the entry sets its own.
- A view reaches the nav only through a `{ view: key }` entry in `sidebar.sections`. With `sidebar` set, a view no entry uses fails the [drift check](#drift-check) and is named in the startup warning; without `sidebar` the startup log warns that the view has no nav link.
- A path may not be `/`, be or start with `/collections` or `/globals`, or equal one of Payload's admin routes. The kit throws at startup on such a path, on two views with one path, and on a path or generated key (`admin-kit-<key>`) that another entry of `admin.components.views` already holds.

### Branding

Each key sets one thing and leaves the rest of the host's config alone:

- `titleSuffix` is appended to every admin page title after a space, as Payload's `meta.titleSuffix`; write the separator yourself (`"– Client"`).
- `favicon`, `logo` (login and the sidebar's Home panel, optional) and `icon` (the small mark in the step nav) take URLs. `logo` and `icon` also take a `srcDark`, shown in the dark theme in place of `src`. They replace a project's own `admin.components.graphics.Logo` and `Icon`, and the development startup log names the replaced component; leave them unset to keep a project component, for example one that reads a logo from the editors' settings. Setting `icon` also turns off the link-preview image Payload draws for admin pages (`admin.meta.defaultOGImageType: "off"`), which cannot draw a brand icon; set `defaultOGImageType` yourself to keep one.
- `login` adds an image banner and a tagline above Payload's login form. The tagline takes a string or a `{ en, de }` object.
- `tokens` is `{ light, dark }`, one `ThemeTokens` object per theme. [Colour tokens](#colour-tokens) says what each one colours. `elevation` takes optional anchors (`{ 50: "#…", 100: "#…" }`); Payload's 21 elevation steps are mixed in OKLab between them, from `surface` at 0 to `ink` at 1000.
  - The kit writes one `<style>` with `--ak-*` variables and maps them onto Payload's own: `--theme-bg`, `--theme-elevation-*`, `--theme-input-bg`, `--theme-text`, `--theme-border-color`, `--theme-overlay`, the `--theme-success-*`, `--theme-warning-*` and `--theme-error-*` ramps, primary buttons (a disabled button stays grey), the focus ring and the active nav mark. Lists and edit forms pick these up without any change to their views.
  - With `tokens`, `fonts` or `radius` set, on desktop (from 1025 px) the kit sets Payload's `--gutter-h` to the spec gutter, 32 px (25 px up to 1280 px), so lists, documents and drawers share the dashboard's edges. The document bar stays full width, with its content on that gutter. It also puts an 8 px gap between a list's preset bar and its search bar.
  - Colours must be `#rgb`, `#rrggbb` or `#rrggbbaa`; shadows `none` or up to four px lengths and a hex colour (`0 2px 3px #241b1308`). Anything else throws at startup, naming the option.
  - In development the kit warns when, in either theme, ink on canvas or surface, secondary text (`muted`) on canvas or surface, `accentInk` on `accent` or `accentHover`, or `accent` on canvas, surface or `accentSoft` falls below 4.5:1, or a chart line colour on `surface` below 3:1. It also checks `positive`, `warning` and `negative` text (step 750 of their ramps) on `surface` at 4.5:1. Breakdown colours are exempt: every breakdown prints its labels and values as text.
- `fonts` takes CSS `font-family` lists for `display` (titles and figures), `body`, `mono` and `sidebar` ([below](#the-sidebars-font)). Values may hold letters, digits, spaces, commas, quotes and hyphens only. The kit loads no font but the sidebar's own: self-host the others with `@font-face` in the project's `(payload)/custom.scss`, for example from the `@fontsource` packages. Leave `(payload)/layout.tsx` alone: Payload generates it, and an edit there is lost on an upgrade.
- `radius` is `{ s, m, l }` in px, integers 0–32, mapped to Payload's `--style-radius-*`.

#### Colour tokens

| Token | Colours |
| --- | --- |
| `canvas`, `surface`, `input` | the page, cards and tables, form inputs |
| `ink` | main text |
| `muted` (optional) | secondary text, the sidebar's captions included. It sets step 500 of the grey ramp; `elevation: { 500 }` wins when both are set. Payload's field descriptions use step 400, so set `elevation: { 400 }` too if they are hard to read |
| `line` (optional) | borders |
| `accent`, `accentHover`, `accentInk` | primary buttons, links, focus rings, the current area and link of the sidebar; their hover; the text on them |
| `accentSoft` | the background of the current sidebar link, chip or step, accent badges and the change on a metric |
| `tint` | the dot of an `accent` status |
| `chartCurrent`, `chartPrevious`, `chartInspect` (all optional) | a line chart: this period (default `accent`), the previous one (default `muted`), the inspected point (default `line`) |
| `breakdown` | the list of colours for breakdown groups, up to eight |
| `thumb` | the background behind a small picture |
| `overlay` | the shade behind a dialog |
| `photoOverlay`, `photoCaption` (optional), `photoLink` (optional) | text over a `photoCard`: the shade under it, the caption, the link |
| `positive`, `warning`, `negative` | statuses and changes |
| `shadowCard`, `shadowOverlay` | shadows of cards and dialogs |

The sidebar has no tokens of its own. It takes `canvas`, `surface`, `ink`, `muted`, `accent`, `accentInk` and `accentSoft`, so it is light in the light theme and dark in the dark one.
A key the kit does not know fails the type check and is ignored at runtime.

#### The sidebar's font

The sidebar is set in [DM Sans](https://github.com/googlefonts/dm-fonts), whatever `fonts.body` says. The font files ship with the package under the SIL Open Font License (its text is in `dist/sidebar/fonts/DM-Sans-OFL.txt`), and the project's own Next.js app serves them, so the browser asks Google for nothing. They cover Latin scripts; Cyrillic, Greek and other scripts fall back to the system font.

To use another font, load it in the project's `(payload)/custom.scss` and name it:

```ts
branding: { fonts: { sidebar: "Inter, sans-serif" } },
```

To set the sidebar in the same font as the rest of the admin, give `sidebar` the value of `body`.

### Search

`search.sources` adds a ⌘K (Ctrl+K) button to the top bar. Each source is `{ collection, fields, title?, subtitle?, image?, label?, roles?, limit? }`.

- The dialog queries `GET /api/admin-kit/search?q=&locale=`, with the locale selected in the admin; an unknown locale searches the default one. A query is trimmed and cut to 80 characters; under 2 returns no groups. It needs the [`search`](#access-and-capabilities) capability.
- Each source searches what the collection's list shows the viewer: their access, the list's base filter and, on a collection with drafts, the latest draft. It matches `like` on its own `fields` only and returns at most `limit` results, 10 at most; a `limit` that is not a whole number from 1 throws at startup. A source whose collection the viewer cannot read is dropped from the results, as is a source whose `roles` exclude the viewer. So is one that fails or takes longer than 10 seconds, which the server log names.
- Results show `title` (default: the collection's `useAsTitle`), `subtitle` and an `image` (an upload field) and open the document. The picture is the upload's own `thumbnailURL` (its collection's `adminThumbnail`), else its `thumbnail` size, else the file. While the next results load, the last ones stay visible but cannot be opened. Two more groups come from the browser: "Go to" (the viewer's sidebar entries) and "Create" (the viewer's create menu).
- In development the kit warns about a source that names no collection or a field the collection does not have.

### Create

`create.collections` adds "+ Create" to the top bar. Entries are slugs or `{ collection, label?, roles? }`. The menu lists the collections the viewer may create; each opens Payload's own document drawer, with its fields, validation, drafts and access. After a create, Payload itself opens the new document, with its own success toast. The same list is the default for the `quickActions` widget.

### Settings

A gear in the top bar opens a settings dialog. It shows when `dashboard` is set, `settings` is set, or both, and only to a viewer who has something in it. The Dashboard section needs the [`customizeDashboard`](#access-and-capabilities) capability.

- **Administration** comes from `settings.entries`: `{ collection }` or `{ global }`, each with optional `label` (default: the plural or global label), `description` (default: the entity's `admin.description`), `icon` (a Payload component path, added to the import map) and `roles`. An entry shows by the same rule as a sidebar entry: `roles`, Payload's visible entities and read access. A link closes the dialog and opens the list or the global.
- Put configuration there (accounts, API keys, redirects, site-wide settings) and keep what editors compose pages with in the sidebar. With `sidebar` set, these entries leave the sidebar; the development startup log warns about an entry that is also placed in `sidebar.sections`, or that names an unknown slug. Without `sidebar`, Payload's own nav still lists them: hide them there with `admin.group: false`.
- **Dashboard** comes with `dashboard`. It lists the catalog widgets the viewer has the access for, plus the Payload widgets of the viewer's role layout, each with a switch. What is on the dashboard comes first, under "On your dashboard", then "Available"; the order is set when the dialog opens and its state arrives, so rows stay in place while the viewer switches. A metric that a band on the dashboard shows says so ("Shown in Sales metrics"): its own switch is for a separate card. A switch shows or hides that widget on the viewer's own dashboard at once; nobody else's dashboard changes. A widget turned on that is in the role layout returns to every place it has there, each after its nearest default neighbour, with the `span` and the `data` the layout gives it; any other is appended with its own `span`, or the default of its kind.
- **Reset to default** brings the role layout back. It is enabled once the viewer has saved a layout.
- The layout is Payload's own `dashboard-layout` preference, with one key Payload ignores: `{ layouts, adminKit: { defaults } }`, where `defaults` lists the role defaults the viewer has already seen. Reset writes `{ layouts: null, adminKit: { defaults } }`, which Payload reads as "use the default layout".
- `/api/admin-kit/dashboard-settings` serves the state and writes it, for users with the [`customizeDashboard`](#access-and-capabilities) capability. Without `dashboard` it does not exist (404). `GET` answers `{ widgets, customized }`: each widget the viewer may switch as `{ key, label, description?, items?, on, isNew }`, where `items` are the metrics a band shows, and whether the viewer has saved a layout of their own. `POST` takes one intent, `{ intent: "show" | "hide", widget: "<key>" }` or `{ intent: "reset" }`, writes the caller's own `dashboard-layout` preference with the caller's access, and answers the new state; a malformed body or a widget the viewer's catalog does not offer gets 400. The dialog flips a switch at once, sends its intents one after another, and gives each request 15 seconds. When a write fails or runs out of time, it shows an error toast and reads the state again, so the switches show what the server has. When one user writes from two tabs, the last write wins.
- When a project adds a widget to a role's layout, viewers with a saved layout see "New for your role" in the dialog, and a dot on the gear on the dashboard, until they switch it on or off. A layout saved before the kit's settings existed has no `defaults`, so every role default missing from it shows once as new.
- The dialog is a native modal `<dialog>`: focus moves into it and stays there, Escape or the close button closes it and focus returns to the gear. Switches are `role="switch"` buttons with their label and description.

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
| `@focus-reactive/payload-plugin-admin-kit/rsc#StatusSteps` | `Field` of a select field | `tones?` as above; `dates?`: field names (`createdAt`, `updatedAt`, …) listed under the steps, in the viewer's own time zone. It replaces Payload's select with radio buttons bound to the same form field, so it is for a select with one value (not `hasMany`) that never has to be cleared |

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

The dashboard is Payload's modular dashboard. Every entry in `dashboard.widgets` is registered as a Payload widget with the slug `admin-kit-<key>`, and `layouts` give each role its default: the first of the viewer's roles with a key, else `default`. A layout item is `{ widget: "<key>", span? }`, or `{ payloadWidget: "<slug>", span?, data? }` for another plugin's widget (`workflows-plugin`) or Payload's own `collections`. The kit throws at startup when a catalog key equals a `payloadWidget` in the layouts.

Widgets sit on a grid of equal columns, so their edges line up from row to row. `columns` sets how many there are (default 4), and with it how many widgets fit side by side: any whole number from 1. A widget takes `span` columns, or `"full"` for the whole row:

- The layout item's `span` wins, then the widget's own `span`, then the default of its kind. `metrics` and a `payloadWidget` take the full row, `timeSeries`, `heatmap`, `photoCard`, `recordList`, `queue`, `recent`, `scheduled` and `stale` half of it, and the other kinds a quarter.
- A widget that does not fit in what is left of a row starts the next one. When a row ends early, its narrowest widgets grow until it ends at the last column, so hiding a widget never leaves a gap.
- From 781 to 1100 px the grid has two columns, and a widget wider than half the row takes both. Up to 780 px it has one.
- A `span` or `columns` that does not work stops the boot, naming the widget.

The default layout and the settings dialog leave out widgets whose `roles` exclude the viewer and widgets the viewer lacks the access for. A widget needs read access to at least one collection it names; `quickActions` also needs create access there, and `scheduled` update access to a collection or global in its scope. A widget that names no collection is never left out for access. A widget that reaches a layout anyway shows a "You can't open …" frame. So does every widget, `custom` ones included, for a user who may not open the admin: Payload's own widget action asks only for a session.

Each user shows and hides widgets in the [settings dialog](#settings). Payload's own "Dashboard ▾" edit menu (edit mode, add widget, reset) is hidden, so its unfiltered widget list is out of reach.

`header` sets the page heading per role (`{ default: { eyebrow?, title, description? }, <role>: … }`), with a date range control. The range is `?range=<days>`, one of `ranges` (default `[7, 30, 90]`). Any other value falls back to the start range: `defaultRange` if `ranges` includes it, else 30 if offered, else the first range. Every widget on the page reads it. In development the kit warns when `ranges` is empty or holds anything but positive whole numbers, and when `defaultRange` is not in `ranges`.

In development the kit also warns about a widget that names a collection, global or queue that does not exist.

Days, weeks and hours are UTC: the start and end of the date range, the bars of a chart, the heatmap's hours and a row's date. The exceptions are the times of `scheduled` and `StatusSteps`, shown in the viewer's own time zone.

Widgets are built with factories from the package root. Every kind takes `label`, `description?`, `empty?` (the empty-state text), `span?` and `roles?`. `linkLabel?` names the list link of `timeSeries`, `rankedList`, `recordList` and `queue` (default "View all"). A `rankedList` and a `metric` have a link only when you set `link`. Data kinds also take `where?`, `draft?` and `load({ req, range })`, which replaces the kit's query and keeps its presentation. A `load` that resolves `undefined` shows the empty state, as does a model with nothing in it: a zero total for the period (whatever the previous period held), no rows, an empty heatmap. A metric at 0 still shows its figure.

| Kind | Answers | Spec | Shows |
| --- | --- | --- | --- |
| `metric` | How many, and is it more or less than before? | `collection, date?, compare?: "previous-period", sum?, icon?, link?, spark?` | a figure with its change on the previous period |
| `metrics` | The same, for several figures side by side | `items`: keys of `metric` entries | up to four metrics as one band of divided tiles |
| `timeSeries` | When does it rise and fall? | `collection, date, bucket?, compare?, sum?, mark?: "line" \| "columns"` | counts or sums per day (7 and 30 days) or week (90), the previous period dashed |
| `breakdown` | How does the total split by status, type or country? | `collection, groupBy, date?, order?, top?, rest?, form?: "segmented" \| "bars", sum?` | shares per group, `segmented` for the parts of one whole and `bars` otherwise; `order` fixes the rows, so a status keeps its place and colour and shows 0 when nothing has it; `rest` adds the groups past `top` as an "Other" row, without a link |
| `rankedList` | Which items come up most? | `collection, groupBy, date?, image?, top?, sum?, countBy?` | top groups as bars, with an optional thumbnail |
| `recordList` | Which records are newest, or come next? | `collection, sort, row, date?, limit?` | rows with title, meta, status badge, date or age, image or glyph |
| `queue` | What is waiting for someone? | `queue, row?, limit?, lateAfterHours?` | the rows of a [queue](#queues), oldest first, with "N waiting" |
| `contentHealth` | What is missing or incomplete? | `checks: { label, collection, where, link? }[]` | counts of documents that need attention |
| `quickActions` | What can I start? | `collections?` (default `create.collections`) | create tiles that open Payload's drawer |
| `photoCard` | Which photo or page is featured? | `collection, image, sort?, title?, eyebrow?` | the newest document with its photo: the smallest upload size at least 800 px wide, else the original |
| `heatmap` | On which days and hours is it busiest? | `collection, date` | records by weekday and hour |
| `recent` | What changed lately? | `collections, limit?, range?` | the latest change per document; who changed it with [`payload-plugin-audit-log`](../payload-plugin-audit-log), else from `updatedAt` |
| `scheduled` | What publishes next? | `collections?, globals?, queue?` | upcoming scheduled publishes the viewer may update or publish, as Payload's Schedule drawer shows them, with the time in the viewer's own time zone. It checks at most 250 scheduled changes, and says so when that turned up none |
| `stale` | What is out of date? | `collections, days` | documents not updated in `days`, oldest first |
| `custom` | Anything else | `Component` | your own server component (below) |

A few options need more words:

- `countBy` decides what a group counts when its field has several values, such as the products of an order: `"document"` (default) counts each order once per product, `"row"` counts every line.
- `lateAfterHours` on `queue` marks a row that has waited longer than that.
- `range: true` on `recent` limits it to the dashboard's date range.
- `queue` on `scheduled` reads one Payload job queue only. With [`payload-plugin-scheduling`](../payload-plugin-scheduling/README.md) that is `scheduled-publish` by default.
- `bins` on `heatmap` sets how many blocks a day is divided into, 24 at most.

Fields may be paths into groups and arrays, such as `items.product`. A kind groups and sums the collection's own fields. To group by a field of a related document, such as units sold by product category, give it a [`load`](#your-own-widgets-and-views).

`row` is `{ title, glyph?: "document" \| "person" \| "calendar", meta?, status?, aside?: { field } \| "age" \| "date", image? }`; paths may be dotted (`items.name`), and a field with several values shows them all. A `_status` path reads "Unpublished changes" on a draft whose document has a published version the viewer can read, and "Draft" on one without. `status` is a field, or `{ field, tones: { <value>: "accent" } }` with the tones of [`StatusCell`](#lists); without `tones` only `draft` and `published` have a colour. For the `aside`, use `"age"` (since `createdAt`) or `"date"` (the widget's `date` field, else `updatedAt`); `{ field }` prints the stored value, so a date there is not formatted. `image` takes the same picture as a [search result](#search). `link` is `"list"`, `{ preset: "<title>" }` or `{ href }`.

A link opens the rows its number counts, with one condition on a `{ preset }` link:

- A dated widget's links (`"list"`, a breakdown group, a ranked row, a record list's "View all", a time series) filter the list to the dashboard's range as well as the widget's `where`. A ranked row grouped by a relationship opens the related document instead.
- A `{ preset }` link opens the saved view narrowed by the widget's `where` and, on a dated widget, the range. It holds every counted row only when the widget's `where` selects within the saved view, so give the widget the saved view's `where` or a narrower one. A widget with no `where`, or a wider one, counts rows its link does not open.
- Every link to a list sends `preset`, and `sort` when the collection has a [queue](#queues). Without a saved view it is empty (`?preset=`), which clears a preset Payload stored for that list. With one it is the preset's id; when the link also filters, it repeats the preset's own `where`, because a `where` in the URL replaces the preset's. A `{ preset }` whose preset is missing links the widget's own list instead.
- Payload reads the list URL with qs, which keeps 10 levels and 20 items per list. A filter beyond either is left out, and the link opens the list with only its `preset`.

`draft` defaults to whether the collection has drafts, and then the latest draft of each document counts, as in Payload's list. `draft: false` reads published documents only, and its links filter the list to them. One difference is left: Payload's list always shows the latest draft, so a published document with unpublished changes is counted, but is not among the rows the link opens.

Every widget shows a skeleton while it loads, then its content, an empty state, a no-access state or an error state with a retry. A `custom` widget that throws gets the same error frame, and one that has not answered yet the same skeleton, so neither takes the page down; Next logs what it threw. A kit widget whose read fails or takes longer than 30 seconds, a `load` included, shows the error state, and the server log names the widget; in a band only that metric does. Charts carry a visually hidden table of their values and can be inspected with the pointer or the arrow keys.

Aggregations run with the viewer's access. A plain total is a count and reads no rows. Buckets, groups and sums read rows, at most 10 000 per window; above that a count falls back to one count per bucket or group, and a sum shows "Too many records to chart here", with a link to the widget's own list, filtered to the rows it would have read. A sum over a field the viewer may not read shows the no-access state.

A layout naming an unknown key is a development warning, not an error. A user who saved their own layout keeps it: a new role default shows as "New for your role" in the settings dialog until they switch it on or off, or press **Reset to default**.

### Motion

The kit animates page changes and needs no project setting:

- The view fades in and rises 8 px over 180 ms on every page change; the sidebar and the top bar stay still. A change of query only (pagination, `?range=`) does not replay it.
- Dashboard widgets fade in with a short stagger. The settings and search dialogs fade and scale in.
- Nothing moves with `prefers-reduced-motion: reduce`. Payload's drawers keep their own slide.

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

1. **A kit kind with its own `load`.** The kit keeps the frame, states and chart; `load({ req, range })` returns the kind's model type (`MetricModel`, `SeriesModel`, `BreakdownModel`, `RankedModel`, `RowsModel`, `PhotoModel`, … from the package root), or `undefined` for the empty state.

   ```ts
   import { recordList, viewerList } from "@focus-reactive/payload-plugin-admin-kit";

   recordList({
     label: "Coming up",
     empty: "Events with a future start date will appear here.",
     load: async ({ req }) => {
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
     },
   });
   ```

   A dated figure of your own: `const list = viewerList(req, { collection: "orders", where, window: { field: "createdAt", from: range.from, to: range.to } }); return { value: await list.count(), href: list.href };`.

2. **`custom({ Component })`.** A server component that gets Payload's widget props plus `range` and its `spec`. Payload passes the viewer as `user`, and the same user is on `req.user`.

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

- Read lists through `viewerList(req, { collection, where?, window?, draft? })` from the package root. It is the list the viewer would see in the admin: the viewer's access (`overrideAccess: false`), the collection's list base filter, drafts as the list counts them (`draft` defaults to whether the collection has drafts; `false` reads published documents only), and `window: { field, from, to }` as `from` ≤ field < `to`. It gives `count()`, `rows({ sort?, limit?, page?, depth?, select? })`, `capped({ select?, maxRows? })` (every matching row, or `undefined` above `maxRows`), `distinct(field, limit)` (sorted by the field when each document has one value, up to `limit` values, `null` for documents with none; on a list that reads drafts, the values of the latest drafts, read from at most 10 000 matching rows, and the published values above that), `narrow({ where?, window?, draft? })` for a sub-list, `href` (the list URL with the same filter, as for widget links above), `hrefSortedBy(sort)` (the same URL in that order) and `documentHref(id)`. Reads leave the request's locale as they found it.
- `findAsViewer(req, args)` is Payload's `find` with the viewer's access and nothing else: no base filter, no draft rule. Use it to read documents by id or from a collection that has no list.
- `aggregate(req, args)` reads a viewer list. It buckets by day or week (`bucketFor(days)`), compares with the previous period, groups (select labels, relation titles) and sums. `groups` holds the named groups; unreadable keys and documents with no value for the group fold into `result.other` (`{ label, value, previous? }`), and a bucket's share of them into `bucket.other`. Above `maxRows` a count falls back to one count per bucket or group, and `result.other` takes every counted document no named group holds, so for a field with one value per document the groups and Other add up to `total`. On a list that reads drafts with more than 10 000 matching rows, the groups of a field without options are its published values, and a document whose only values are draft-only is counted in Other. It throws Payload's `Forbidden` for a `sum` over a field the viewer may not read, and `AggregateLimitError` only for a sum, `countBy: "row"`, grouped buckets, or more than 25 values in a field without options.
- `readRange(req)` gives the page's range `{ days, from, to, previous }`. `scheduledTargets(req, spec)` gives the scheduled publishes the `scheduled` kind shows as `items`, and `incomplete` when it stopped before the end of the list.
- From `@focus-reactive/payload-plugin-admin-kit/ui`: `WidgetFrame` (`state`: `ready`, `loading`, `empty`, `no-access`, `error`), `WidgetBody` (streams a promise of `WidgetState` into the frame from a client component, with an error frame if the promise rejects; `decorate(model)` adds frame props from the model, `shell(model)` renders the ready state without the frame, `fallback` replaces the loading frame), the charts `LineChart`, `ChartLegend`, `Columns` (also stacked), `Sparkline`, `SegmentedBar`, `RankedBars`, `Heatmap`, and `CreateLauncher`. Charts take their colours from the `--ak-chart-*` and `--ak-breakdown-*` variables, or from Payload's theme without `branding.tokens`.
- The option types (`AdminKitOptions`, `WidgetSpec`, `ThemeTokens`, `SearchSource`, `LayoutItem`, …) are exported from the package root.
- `widgetData` is whatever the browser sent: check it against your config before using it.

## Upgrading from a build before the guard

Builds packed before the kit moved onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md) took no `access` option and ran on Payload 3.84.
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the policy file with a complete example.

What changes:

- Payload and every `@payloadcms/*` package must be 3.90 or later.
- `access` is required, and the config must be wrapped in `withAccessPolicy`.
- `adminKitPlugin(options)` returns a plugin that finishes asynchronously, as `plugins` allows. A test that calls it by hand must `await` the result.
- Adding the kit twice stops the boot.
- The endpoint paths are the same, but they answer 403 instead of 401 to a signed-in user of another auth collection. A `POST` that is not JSON gets 415.
- With `branding.icon`, Payload's link-preview image is off (see [Branding](#branding)).

Steps:

1. Upgrade Payload, then install the guard: `pnpm add @focus-reactive/payload-plugin-guard`.
2. Write `src/access.policy.ts`, or add the `"admin-kit"` entry from [Setup](#setup) to it, with gates for your own roles.
3. Pass `access: accessPolicy.plugins["admin-kit"]`, wrap the config, and run `payload generate:importmap`.
4. If your `roles(user)` treats a user without a role as an admin, remove that fallback and give those users a role.
5. Sign in as each role, and check that a user without a role sees no search, view or setting you did not grant them.

There is no database migration. Saved dashboard layouts keep working.

## Upgrading to the grid and the light sidebar

Builds packed before the dashboard had `columns` used Payload's widths, a sidebar of collapsible groups in its own colours, and a dark chart card. The type check names each option that is gone:

| Before | Now |
| --- | --- |
| `width` on a layout item | remove it, and look at the result before you add a `span`: `x-small` was about `span: 1`, `medium` 2, `x-large` 3 of 4 columns. `small` and `large` were thirds: use `columns: 3` or 6 |
| `minWidth`, `maxWidth` on a widget | `span` |
| `tone: "feature"` on `timeSeries` | nothing: every chart card looks like the other cards |
| `feature`, `featureInk`, `featureMuted`, `featureGrid` tokens | nothing: remove them |
| `sidebar`, `sidebarHover`, `sidebarCurrent`, `sidebarInk`, `sidebarRow`, `sidebarMuted`, `sidebarAccent`, `sidebarLine`, `sidebarRail` tokens | nothing: the sidebar takes the page's own colours |
| `chip`, `chipHover`, `chipInk` tokens | nothing |
| `collapsible` on a sidebar group | nothing: every group is an area of its own and nothing folds |

Then, by hand:

1. Add `personalizeSidebar` to the `"admin-kit"` entry of the access policy, with a gate for the roles that may pin links. The boot stops without it.
2. Remove `chartCurrent`, `chartPrevious` and `chartInspect`, or check them on `surface`: values picked for the dark card can be too pale. The development log names those below 3:1.
3. Give `branding.logo` a `src` that reads on `surface` and a `srcDark` for the dark theme. It is up to 32 px high on the Home panel. The logo is optional.
4. Give every sidebar group an icon, for example with `kitIcon`, and most links too. The development log names the groups without one.
5. Go through the groups. Each is now an area with a two-line caption: shorten long labels, split a group with too many links, and join groups with a single link. Labels no longer have to be unique.
6. Check the `accent` warnings in the development log: the sidebar sets `accent` on `surface` and on `accentSoft`.
7. The sidebar is set in DM Sans. Set `branding.fonts.sidebar` to keep the body font there.
8. Remove styles that target the old sidebar (the `.admin-kit-nav*` classes, Payload's `.nav` classes, the `--ak-sidebar*` and `--ak-chip*` variables). `--nav-width` is 316 px, or 80 px collapsed, and a project's own value no longer changes it.
9. Run `payload generate:importmap`.

Saved dashboard layouts keep working and take the new spans. Someone who had closed Payload's nav starts with the collapsed sidebar. Which groups a person had closed no longer matters.

## Known limits

- The date range shows on every dashboard that has a header, even when none of that role's widgets has a date.
- A sidebar entry opens a list or a global. It cannot open one document of a collection.
- On Next 16, `/admin` can fail at random in `next dev` with "This page couldn't load" (`chunk.reason.enqueueModel is not a function`), with or without the kit. Set `experimental.reactDebugChannel: false` in `next.config`. Production builds are not affected.
- Counts and queue lookups are plain reads on every admin page render: one per counted entry and two per queue. A dashboard list that shows `_status` adds one read for its draft rows. A preset is looked up once per request, however many entries, chips and widgets name it. A chip list reads one count per chip, plus one preset read when the user's stored preset is not one of the chips. On a collection list page without `preset` in the URL, the sidebar also reads the viewer's stored preset for that list. The collapsed state, the pins and the recent documents add one preference read each, and the recent documents one more read for each collection among them.
- On a collection without drafts, totals, chip counts and sidebar counts use Payload's `count` operation, so a collection hook that scopes reads only when `operation` is `"read"` does not apply to them, as it doesn't to Payload's own `/count` endpoint. Scope what a role sees with `access.read` or `admin.baseFilter`.
- Recent activity without the audit-log plugin cannot say who made a change.
- A saved dashboard layout gets new role defaults only by the user's choice in the settings dialog, never automatically.
- Every item in a stored `dashboard-layout` preference's `layouts` array needs a string `id`. Payload's own dashboard (3.90.1, `ModularDashboard`) returns 500 on anything else, before the kit runs. The kit never writes such items.
- Payload's dashboard edit menu is hidden by its class name (`.dashboard-breadcrumb-select`); a Payload upgrade that renames it brings the menu back.
- Drawers do not animate beyond Payload's own slide.
- The number of columns is the same on every screen above 1100 px, and the content column stops at 1450 px, so a wide screen gets margins, not more columns.
- Payload stores a width with every item of a saved dashboard layout. The kit writes `full` there and takes the real width from `span` when it renders, so a later change of `span` reaches saved layouts too.
- `src/branding/views.css` (list and document titles, the table card, the document bar's band, the place of the locale picker in the top bar), `src/sidebar/Sidebar.css` (the sidebar on `.template-default`, the nav toggler and the settings menu button) and `src/dashboard/dashboard.css` (`.dashboard`, `.modular-dashboard > .widget` and `.step-nav:has(.dashboard-breadcrumb-select)`) target Payload's class names, and a Payload upgrade can need them updated. Payload 4 drops `--theme-elevation-*`; the mapping lives in `src/branding/tokens.ts`.
- The kit copies Payload's settings menu button, which 3.x does not export, and reads the nav preference by its key; a Payload upgrade can need them updated.
- Recent documents cover collections that are in the sidebar. Opening a global or a custom view is not recorded.

## License

MIT
