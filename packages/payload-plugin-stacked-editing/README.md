# Stacked editing for Payload CMS

`@focus-reactive/payload-plugin-stacked-editing`

[stacked editing demo](https://github.com/user-attachments/assets/17bc6f54-fabc-46b0-881a-1fa95bf9d42b)

Stacked editing opens each array or blocks row of a Payload CMS document in its own panel, layered on top of the previous one, with breadcrumbs to jump between levels.
It works the same for page-builder blocks, arrays, blocks inside arrays and blocks inside blocks, at any depth.
The panels are Payload's own drawers and render Payload's own fields, so validation, permissions, drafts and Live Preview keep working.

```
Deep nest sample  /  Layout  /  Deep Nest 01  /  Items  /  Item one label  /  Callouts  /  Callout 01
```

## Features

- A click on a row header opens the row in a panel, and a click on a row inside that panel stacks another panel on top.
- Breadcrumbs (`Document / Field / Row / Field / Row …`) jump back to any level, and fold the middle levels into a `…` menu when the trail is too wide.
- In `panel` mode every row starts as a collapsed card, so a long page reads as a list of cards instead of an open accordion.
- Row preview cards show a thumbnail, a title and a subtitle, updated live from the form and configurable per block or array with `definePreview`.
- With Live Preview open, the panels stay in the editor column and every keystroke in a panel reaches the preview.
- With `@focus-reactive/payload-plugin-visual-editing`, a click in the preview opens the chain of panels down to the clicked field and focuses it.
- The plugin adds no fields, hooks, endpoints or collections.

## Requirements

- `payload` and `@payloadcms/ui` `^3.90.0`.
- `react` `^19.0.1`, `^19.1.2` or `^19.2.1`.
- No access policy entry, because the plugin takes no access option, as [Security](#security) explains.

## Quick start

Install the package:

```bash
npm install @focus-reactive/payload-plugin-stacked-editing
yarn add @focus-reactive/payload-plugin-stacked-editing
pnpm add @focus-reactive/payload-plugin-stacked-editing
bun add @focus-reactive/payload-plugin-stacked-editing
```

Register the plugin:

```ts
// payload.config.ts
import { stackedEditing } from "@focus-reactive/payload-plugin-stacked-editing";

export default buildConfig({
  plugins: [
    stackedEditing(), // every collection and global
    // or: stackedEditing({ collections: ["pages"], globals: [] })
  ],
});
```

Then regenerate the import map: `payload generate:importmap`.

## How is it different from Payload's inline rows?

Payload shows nested array and blocks rows as inline collapsibles, so three levels down an editor scrolls through a long accordion and loses track of where they are.
Stacked editing keeps Payload's fields, validation, permissions, drawers and styling, and changes only where a row's fields are shown.

- Inline rows expand every level inside the page.
  Stacked editing opens each row in its own panel on top of the previous one.
- Inline rows have no trail back to the parent level.
  Stacked editing has breadcrumbs that jump to any level, and the document crumb closes every panel.
- Inline rows are labelled `Item 01` or `Untitled`.
  Stacked editing shows a preview card with a thumbnail, a title and a subtitle.
- The chevron still expands a row inline, and `defaultMode: "inline"` keeps Payload's behaviour with an "open in panel" icon on each header.

## Options

| Option        | Type       | Default          | Description                                         |
| ------------- | ---------- | ---------------- | --------------------------------------------------- |
| `collections` | `string[]` | all collections  | Collection slugs that get stacked editing.          |
| `globals`     | `string[]` | all globals      | Global slugs that get stacked editing.              |
| `enabled`     | `boolean`  | `true`           | `false` leaves the config untouched (inline rows).  |
| `defaultMode` | `"panel" \| "inline"` | `"panel"` | How rows behave (see below).               |
| `cards`       | `boolean`  | `true`           | Row preview cards in row headers (see [Row preview cards](#row-preview-cards)). |

**`defaultMode: "panel"`** (default): every array or blocks row, in the document and in each panel, starts as a collapsed card, rows added later included.
A click on the card's header opens it in a panel.
The chevron on the right still expands it inline, as in plain Payload.
The plugin collapses rows in form state only.
It writes no preferences, changes no data and does not mark the document modified.
Rows the editor expands themselves (chevron, "Show All") stay expanded.
Rows that Payload expands again after a save are collapsed back into cards.

To avoid a flash of expanded rows before the admin hydrates, `panel` mode also sets Payload's own `admin.initCollapsed: true` on every array and blocks field that doesn't set it, so the server already renders rows collapsed.
An explicit `initCollapsed` on a field is kept.
Payload still prefers an editor's saved collapse preferences over `initCollapsed`, and the client-side collapse covers that case.

**`defaultMode: "inline"`**: rows behave as in plain Payload.
They keep their saved expanded or collapsed state, and a header click toggles them inline.
A row opens in a panel only through the "open in panel" icon in its header, shown faintly next to the `…` menu.

## Using it

- **Click a row card's header** (blocks or array) to open the row in a panel.
  A click on a row inside a panel stacks another panel on top.
  Hovering a header shows the "open in panel" icon.
- **Click the chevron** to expand or collapse the row inline instead.
  Alt/Option-click anywhere on the header does the same.
- **Breadcrumbs** read `Document / Field / Row / Field / Row …`.
  A row crumb goes back to that row's panel.
  A field crumb goes back to the panel that contains the field.
  The document crumb closes every panel.
  The trail always stays on one line.
  When it is too wide for the panel, the middle folds into a `…` button: `Document / … / parent / current`, or `Document / … / current` in a very narrow panel.
  If even that does not fit, the plugin cuts the current crumb with an ellipsis and shows its full text on hover.
  Hovering, clicking or pressing Enter on the `…` button opens a menu of the hidden levels, indented by depth and labelled with their type (Blocks, Array, or the block or item label).
  Escape closes the menu without closing the panel.
  The fold follows the measured width of the real labels, not a fixed number of levels.
- **Escape**, the close button or the strip to the left closes the top panel.
- Row actions (the `…` menu, drag handle, block name input) work as before.
- Panel titles, breadcrumbs and the `…` menu use the title of the row's preview card (see below), next to Payload's own row label, for example `Hero 01`.

## Row preview cards

Rows show as cards instead of `Item 01` / `Untitled`: a 34px thumbnail, a title and a muted subtitle, all updated live from the form.
The plugin sets its `CardLabel` as the `admin.components.RowLabel` of every managed array field and the `admin.components.Label` of every managed block, including config-level `blocks` used through `blockReferences`.
It never replaces a label you set yourself.
Turn the cards off with `stackedEditing({ cards: false })`.

Configure a card on the block, or on the array field, with `admin.custom.preview`.
This is plain data, so it reaches the admin through the client config:

```ts
import { definePreview } from '@focus-reactive/payload-plugin-stacked-editing'

const Features: Block = {
  slug: 'features',
  fields: [
    {
      name: 'items',
      type: 'array',
      admin: {
        custom: {
          preview: definePreview({ title: 'title', subtitle: 'points.length', media: 'image' }),
        },
      },
      fields: [/* title, image, points … */],
    },
  ],
}

const Hero: Block = {
  slug: 'hero',
  admin: { custom: { preview: definePreview({ subtitle: 'description' }) } },
  fields: [/* … */],
}
```

`select` paths are relative to the row.
Dot paths reach into groups (`cta.label`).
A path ending in `.length` counts the rows of an array or blocks field and uses its labels (`2 Points`).
Select fields show their option label, dates are formatted, and rich text shows its first paragraph.

Without a config, or when a selected value is empty:

| Part | Default |
| --- | --- |
| title | the block's `blockName` if the editor set one; else the first `text`, `textarea`, `email`, `select` or `radio` field with a value at the row's own level (rows, collapsibles, unnamed groups and unnamed tabs are seen through); else the first paragraph of a rich text field; else Payload's label (`Hero 01`) |
| subtitle | the block label or the array's item label |
| media | the first `upload` field into an upload collection; else the block's `imageURL`; else a neutral icon |

The card resolves an upload given as an id once per page through the REST API (`/api/<collection>/<id>?depth=0`).
It shows `sizes.thumbnail` when the collection has that size, and the file itself otherwise.
Files that are not images get the icon.

To show the same card in a custom label, render `CardLabel` from `@focus-reactive/payload-plugin-stacked-editing/client` inside it.
It reads Payload's row label context.

**Plugin order.** Put `stackedEditing` before plugins that wrap existing block labels, such as `@focus-reactive/payload-plugin-presets`.
Those plugins then keep the card and add their own actions next to it.

## How it works

1. **Server**: the plugin adds one client component, `StackedEditing`, to each selected collection's `admin.components.edit.beforeDocumentControls` (`elements.beforeDocumentControls` for globals).
   That slot renders inside the document's `<Form>`, and the rest of the design depends on that.
2. **Trigger**: a capture-phase click listener catches clicks on `button.collapsible__toggle` of a `.blocks-field__row` / `.array-field__row`.
   That button takes the clicks on the header.
   Actions, the drag handle and the block name input sit above it, so their clicks never reach it.
   The listener resolves the row's data path from Payload's DOM.
   The field path comes from the field wrapper id (`field-layout__0__items`), and the index comes from the row container id (`layout-0-items-row-2`).
   The listener cross-checks the two ids, because the row id alone is ambiguous for names that contain dashes.
   It then stops the inline toggle.
   It handles clicks only for the plugin's own form and panels, so document drawers opened from a panel keep their own instance.
3. **Schema**: `resolveRowChain` walks the client collection or global config the way `RenderFields` renders it.
   It uses Payload's own `getFieldPaths` and `getFieldPermissions`.
   It sees through `row`, `collapsible`, unnamed groups and unnamed tabs, and descends into named groups and tabs.
   It resolves `blocks` rows by the row's `blockType` from form state, including `blockReferences` and config-level `blocks` (`config.blocksMap`).
   Each level yields the fields, `schemaPath` and permissions that Payload's `BlockRow` / `ArrayRow` would pass.
   Missing permissions fall back to `true`.
4. **Panels**: one Payload `Drawer` per level, each rendered inside the previous one, so Payload's `DrawerDepthProvider` offsets and narrows every new drawer.
   Each drawer body renders the row with Payload's `RenderFields` (`parentPath = rowPath`, `parentIndexPath = ""`, `parentSchemaPath`, `permissions`, `readOnly`), as `BlockRow` does.
   React context passes through the portal, so the fields stay bound to the document's form.
   There is no second form and no data copy.
   Save, autosave, drafts, validation and live preview work as usual.
5. **Reactivity**: a panel is bound to its row by the row's `id`, not by its index.
   If the row is moved while its panel is open, by the editor, by another plugin or from the Live Preview page, the panel follows it and keeps showing the same row.
   If the row is deleted or changes block type, that panel and every panel above it close.

### Live Preview

When Live Preview is open beside the editor (`useLivePreviewContext()`: previewing, iframe mode), the panels stay in the editor column.
They run from the column's left edge to the preview's left edge, start below the document controls, and get a smaller `--gutter-h`, so each level is offset by about one `--base` instead of a full gutter.
The modal container stops catching pointer events, so the editor can still scroll and click the preview.
The plugin measures the column from Payload's DOM (`.collection-edit__main` / `.global-edit__main`, `.live-preview-window`), measures it again on resize and scroll, and publishes it as CSS variables on `<html>`.

The panels' fields belong to the document form, so Live Preview's form-state subscription sends every keystroke typed in a panel to the preview.
This works at any depth.
With the preview closed, or in popup mode, the panels are the usual full-height drawers.

### Click in the Live Preview (with visual editing)

The plugin works with `@focus-reactive/payload-plugin-visual-editing` without either package depending on the other.
When the editor clicks an element in the preview, the visual-editing bridge dispatches a cancelable `payload:open-field` event on `window`, with `detail: { path, collectionSlug | globalSlug, docId?, locale? }`.

If the event is about the document this edit view has open and the path lies inside an array or blocks row (for example `sections.2.items.0.points.1.text`), stacked editing cancels the event and opens one panel per row on the way down.
It then scrolls to the field in the top panel, focuses it and flashes a highlight ring.
A later click replaces the open stack with the new chain.
Levels both chains share stay mounted, so they do not flicker.
For a top-level field the plugin closes its panels and leaves the event alone, so the bridge focuses the field inline as before.

### Fields mounted twice

Payload keeps collapsed rows mounted, so while a panel is open its fields also exist, hidden, in the inline row and in a parent panel.
The plugin handles that as follows:

- **Opening** a panel collapses the inline row in form state, so only the panel copy is visible and focusable.
  The plugin writes no collapse preferences.
- **Text inputs, selects and other controlled fields** read form state and stay in sync.
- **Lexical rich text** reads the value only on mount.
  Without help, the hidden copy would show stale content after the panel closes, and editing it would overwrite the panel's edit.
  Testing with the fix disabled showed this.
  When a panel closes, the plugin points `initialValue` of every rich text under that row that changed at its current `value`.
  That is Lexical's own remount trigger.
  The pass runs again after Lexical's idle write window (about 0.5 s).
  The plugin never touches `value`, which is what gets saved, and does not mark the form modified.
- **Duplicate DOM ids**: a `<label for>` in a panel would focus the hidden twin.
  The plugin redirects those clicks to the panel's own input.

## Limitations

- Before the admin has hydrated, a click on a row header expands it inline (Payload's default).
- Duplicate element ids exist while a panel is open, as [Fields mounted twice](#fields-mounted-twice) describes.
  Anything that looks fields up by id with `document.getElementById` finds the hidden inline copy first.
- The plugin does not re-sync other editors that keep internal state and ignore form updates, such as custom fields and possibly code or JSON editors, the way it re-syncs Lexical.
  Close the panel before editing the same field inline.
- The plugin matches rows by DOM class names and ids from Payload 3.90 (`collapsible__toggle`, `blocks-field__row`, `array-field__row`, `field-…`, `…-row-N`).
  A Payload release that changes them disables the plugin, and clicks fall through to the inline behaviour.
  It does not break editing.
- Blocks inside Lexical rich text (the Lexical `BlocksFeature`) do not open in panels.
- The card replaces Payload's whole block header label, including the inline `blockName` input.
  A block name you set still shows as the card's title, but the editor can no longer change it from the header.
  A custom label that needs it can render Payload's `SectionTitle` next to `CardLabel`.
- A card's title follows the form live.
  Its thumbnail follows a changed upload as soon as the new id is in the form.
  Text in the panel titles and breadcrumbs only updates when it comes from a text or number field directly in the row.
- In `panel` mode, a newly added row appears as a collapsed card.
  It does not open in a panel by itself.
- The header is a single Payload button, so the plugin tells "label" from "chevron" from "open icon" by where the click lands.
  The icon is drawn with CSS on `.collapsible__actions-wrap`.

## Security

The plugin only changes how the admin shows array and blocks rows.
It registers no endpoints, hooks, jobs or collections, makes no Local API calls and takes no access option, so it needs no entry in an access policy.
Every read and write still goes through Payload's own form and REST API with the editor's session, so the project's access rules apply unchanged.
A row card's thumbnail is read from `GET /api/<collection>/<id>` with the editor's session, so an editor who may not read that upload sees no thumbnail.

## Upgrading to 2.0

Version 2.0 raises the `payload` and `@payloadcms/ui` peer dependencies to `^3.90.0`, and `react` to the versions Payload 3.90 requires (`^19.0.1`).
The other plugins of this repository moved onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), which relies on the access behaviour of Payload 3.90.
This one follows so a project upgrades them together.
[Upgrading to the guard](../../docs/upgrading-to-guard.md) describes that upgrade.

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later.
2. Keep the plugin options as they are.
   The plugin takes no `access` option and needs no entry in the access policy.
3. The database needs no migration.
4. Open a document with nested arrays and blocks, open a row in its panel and go back through the breadcrumbs.

## FAQ

### Can I edit Payload blocks in a drawer or modal instead of inline?

Yes.
A click on a blocks or array row header opens the row in a Payload drawer, and the chevron still expands it inline.
See [Using it](#using-it).

### How do I keep deeply nested blocks and arrays manageable in the Payload admin?

Keep the default `defaultMode: "panel"`.
Every row starts as a collapsed card that opens in its own panel, and breadcrumbs take you back to any level.
See [Options](#options).

### Does it work with Payload Live Preview?

Yes.
The panels stay in the editor column, and every keystroke in a panel reaches the preview.
See [Live Preview](#live-preview).

### Does it change my schema or my data?

No.
The plugin adds no fields, hooks, endpoints or collections, and needs no migration.
It collapses rows in form state only, so it writes no preferences and does not mark the document modified.
In `panel` mode it sets `admin.initCollapsed: true` on array and blocks fields that do not set it.

### Does it open blocks inside Lexical rich text?

No.
Blocks of the Lexical `BlocksFeature` do not open in panels.
See [Limitations](#limitations).

## Development

```bash
bun run build        # tsup + d.ts
bun run test         # vitest: DOM path parsing, schema walking, breadcrumbs, editor re-sync
bun run check-types
bun run lint
```

`apps/cms` uses the plugin on `page` and `posts`.

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.
