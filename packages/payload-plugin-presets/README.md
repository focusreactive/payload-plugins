# Block presets for Payload CMS

`@focus-reactive/payload-plugin-presets`

[presets demo](https://github.com/user-attachments/assets/949530c8-8382-482f-af3e-77ee6490cc18)

Editors save a configured block as a preset and insert it again from the blocks drawer in any document of a Payload CMS v3 admin.
The plugin stores presets in a `presets` collection and finds blocks fields on its own, so your blocks and collections stay unchanged.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-presets/AI_SETUP.md).

## Features

- Adds a "Save as preset" action to every block, which stores that block's field values as one preset.
- Replaces the blocks drawer with one that lists the saved presets of each block type, with optional preview images from your media collection.
  A preview whose file can not be loaded, for example one deleted from storage, shows the empty placeholder instead of a broken image.
- Applies a preset to the open form with one click.
  The document is saved only when the editor saves it.
- Finds blocks fields in collections and globals itself, with no change to block or collection configs.
- Strips the internal keys `id`, `blockType`, `blockName` and `experiment` when it saves a preset.
- Takes per-block overrides of the preset label and fields with `presetTypes`.
- Saves the blocks of a whole document as a page template, and starts a new document from one, with `pageTemplates`.
  See [Page templates](#page-templates).
- Ships English and Spanish translations of its admin UI.

## Requirements

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.

## Quick start

### 1. Install

```bash
pnpm add @focus-reactive/payload-plugin-presets @focus-reactive/payload-plugin-guard
```

### 2. Register the plugin

Who may see, save and delete presets is written in the project's access policy file, as the access of the `presets` collection.

```typescript
// src/access.policy.ts, the entries for this plugin
collections: {
  presets: { read: isStaff, create: isEditor, update: isEditor, delete: isEditor },
},
plugins: {
  "presets-plugin": {},
},
```

```typescript
// payload.config.ts
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { presetsPlugin } from "@focus-reactive/payload-plugin-presets";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [presetsPlugin({ access: accessPolicy.plugins["presets-plugin"] })],
  })
);
```

`isStaff` and `isEditor` stand for gates on your own roles; the guard README shows how to write them.

### 3. Regenerate the import map

```bash
npx payload generate:importmap
# or: pnpm payload generate:importmap / bunx payload generate:importmap
```

### 4. Run a migration (SQL adapters only)

```bash
npx payload migrate:create create_presets
npx payload migrate
```

Skip this step if you use the MongoDB adapter.

## Configuration

```typescript
presetsPlugin({
  // Optional: override label or fields for specific block types
  presetTypes: [
    {
      slug: "hero", // must match block.slug exactly
      label: { en: "Hero", es: "Hero" }, // optional, falls back to block.labels.singular
      fields: heroPresetFields, // optional, falls back to block.fields
    },
  ],

  // Optional: defaults shown
  slug: "presets",
  labels: {
    singular: { en: "Preset", es: "Preset" },
    plural: { en: "Presets", es: "Presets" },
  },
  mediaCollection: "media",
  enabled: true,

  // Required: the plugin's entry in your access policy
  access: accessPolicy.plugins["presets-plugin"],

  // Optional: collection overrides; access comes from the policy
  overrides: {
    fields: (defaultFields) => [...defaultFields, customField],
    hooks: {
      beforeChange: [myHook],
    },
    admin: {
      defaultColumns: ["name", "type", "updatedAt"],
    },
  },
});
```

## Page templates

A page template stores every blocks field of a saved document, so an editor can start a new document from it.
Turn it on for the collections that should have it:

```typescript
presetsPlugin({
  access: accessPolicy.plugins["presets-plugin"],
  pageTemplates: {
    collections: ["pages"], // required: the collections to save templates of and create from

    // Optional: defaults shown
    slug: "page-templates",
    labels: {
      singular: { en: "Page template", es: "Plantilla de página" },
      plural: { en: "Page templates", es: "Plantillas de página" },
    },

    // Optional: collection overrides; access comes from the policy
    overrides: {
      fields: (defaultFields) => defaultFields,
      hooks: {},
      admin: {},
    },
  },
});
```

| Option        | Type                   | Default            | Description                                              |
| ------------- | ---------------------- | ------------------ | -------------------------------------------------------- |
| `collections` | `CollectionSlug[]`     | required           | Collections that get the template actions                |
| `slug`        | `string`               | `'page-templates'` | Collection slug for page templates                       |
| `labels`      | `{ singular, plural }` | shown above        | Collection labels                                        |
| `overrides`   | `object`               | none               | Collection overrides (fields, hooks, admin); no `access` |

Every collection named in `collections` must exist when `presetsPlugin` runs, or the boot stops.
`overrides.access` stops the boot too.

### The collection

The plugin adds a `page-templates` collection (or `slug`) with these fields:

- `name`: the template's name, localized when the config has localization.
  In a locale it was not saved in, the admin shows the template as "<No Name>".
- `preview`: an optional image from the media collection (`mediaCollection`).
- `collection`: the collection the template belongs to, read-only.
- `content`: the stored rows, a hidden JSON field.

`content` maps the data path of each blocks field to its rows: `{ "layout": [ ...rows ] }`.
A localized field, or one in a localized group or tab, keeps its rows per locale: `{ "layout": { "en": [ ...rows ], "es": [ ...rows ] } }`.
On every save of a template, a hook keeps only the blocks fields of its collection and the locales of the config, and drops row ids.
A template of a collection outside `collections` is refused with a 400.

### Which fields a template takes

- Every blocks field reachable through unnamed tabs, rows, collapsibles and groups, and through named groups and named tabs.
  The path of such a field is its data path, such as `layout` or `content.sections`.
- Not a blocks field inside an array or a block on its own.
  One inside a block travels inside the rows of the outer blocks field.
- No other field.
  Title, slug and other required fields stay the editor's job.

### Save a document as a template

"Save as page template" is in the menu of the document's edit view, once the document is saved.
It is shown to a user with `create` on `page-templates`.
The editor names a new template, or, with `update`, picks a template of the same collection to overwrite.
The name is saved in the editor's current locale.
Overwriting replaces only the content of the template; its name, preview and tenant stay.

The template is taken from the last saved version of the document, a draft included, in every locale.
Unsaved changes in the form are not included.
With page templates registered in multi-tenant, a new template keeps the tenant of the document.

### Create a document from a template

"New from template" is in the menu of the collection's list view.
It is shown to a user with `create` on the collection and `read` on `page-templates`.
It lists the templates of that collection and opens `/collections/<slug>/create?pageTemplate=<id>`.

The document is filled in one of two ways:

- In a collection with drafts and autosave, and without `versions.drafts.validate`, Payload creates the draft on the server when the create view opens.
  A `beforeOperation` hook the plugin adds to the collection fills that draft from the template, before Payload runs the fields.
- In any other collection, including one with `versions.drafts.validate`, a hidden `ui` field named `pageTemplateOnCreate` fills the create form.
  The plugin appends it to each collection in `collections`.
  It stores no data, adds no column and no type, and is left out of list columns and bulk edit.

The same hook fills any create through the REST API that carries `?pageTemplate=<id>`, such as `POST /api/pages?draft=true&pageTemplate=<id>`.
Only the first create in a collection with page templates in a request takes the template; creates that hooks make during it, and duplicates, are left alone.
A create in every locale at once (`locale=all`) is left alone.
The hook reports a template it does not apply, and rows it leaves out, only in the server log; the create form reports them in toasts.

Either way:

- The rows of the editor's locale are used, else those of the default locale.
- Every row gets a new id.
- Rows of a block the field no longer takes are left out, at any depth, and counted in the toast or the server warning.
- The field access, default values and field hooks of the collection apply to the template rows: a field the user may not create is left out of the document.
- A template of another collection, or of another tenant, is not applied, and the rows of the document stay as they were.
  The tenant of the document is the one the create sends, else the default value of its `tenant` field.
- The template is read with the user's own rights; a template the user may not read is not applied.

A template can leave required fields inside its blocks empty.
Such a template fills a draft, but a create without drafts fails validation until the editor fills them.

### Access

Who may see, save and overwrite templates is the access of the `page-templates` collection in your policy:

```typescript
// src/access.policy.ts
collections: {
  presets: { read: isStaff, create: isEditor, update: isEditor, delete: isEditor },
  "page-templates": { read: isStaff, create: isEditor, update: isEditor, delete: isEditor },
},
```

- `read`: who sees the templates in "New from template" and in the collection.
- `create`: who sees "Save as page template" and saves new templates.
- `update`: who overwrites a template.
- `delete`: who deletes templates from the collection.

The boot fails while the policy has no entry for the collection.

### Multi-tenant

The plugin adds no tenant field to `page-templates`.
With `@payloadcms/plugin-multi-tenant`, register the collection there, and put `presetsPlugin(...)` before `multiTenantPlugin(...)` in `plugins`:

```typescript
plugins: [
  presetsPlugin({ access: accessPolicy.plugins["presets-plugin"], pageTemplates: { collections: ["pages"] } }),
  multiTenantPlugin({
    collections: { pages: {}, "page-templates": {} },
  }),
],
```

With `presetsPlugin` after `multiTenantPlugin`, the collection does not exist yet when multi-tenant runs: multi-tenant only logs a "missing collections" warning, and page templates get no tenant field and no tenant isolation.
The tenant field must be named `tenant`; a `tenantField` renamed in multi-tenant is not supported.
With `page-templates` not registered in multi-tenant, the templates are shared by every tenant, and the list of templates to overwrite shows them all.
"New from template" relies on the list filter of multi-tenant to show only the templates of the current tenant.

### After turning it on

Regenerate the import map, and with a SQL adapter create and run a migration for the new collection:

```bash
npx payload generate:importmap
npx payload migrate:create page_templates
npx payload migrate
```

The import map gets `@focus-reactive/payload-plugin-presets/client#NewFromPageTemplate`, `@focus-reactive/payload-plugin-presets/client#SaveAsPageTemplate` and `@focus-reactive/payload-plugin-presets/rsc#ApplyPageTemplateOnCreate`.

## Visual editing

With [`@focus-reactive/payload-plugin-visual-editing`](https://www.npmjs.com/package/@focus-reactive/payload-plugin-visual-editing) installed and its `inlineEditing` on, the picker that adds a block on the preview page gets a **Presets** tab with the presets of the blocks the field takes. Nothing has to be configured, and the order of the two plugins does not matter.

`presetsPlugin()` registers a function at `config.custom.visualEditing.blockTemplates`, the key that plugin reads. A function another plugin or the project already registered under that key is kept. Without visual editing the key is never read.

The presets are found as the drawer of the admin finds them:

- with the access of the signed-in editor (`overrideAccess: false`), only those of the blocks the field takes, at most 100;
- in the locale of the page with no fallback to another locale, and without the presets that have no name in that locale;
- in a project whose presets have a `tenant` field, only those of the tenant of the document being edited, else of the tenant of the user (`user.tenant`), as the drawer filters.

Each preset is given as a template: its name, its block type, the URL and `alt` of its preview image when the editor may read that media document, and the values of its block as stored (`depth: 0`: an upload or a relationship is an id), without `id` and `blockName` at any depth. A block inside the block keeps its `blockType`, which says what that row is.

## API reference

### `presetsPlugin(options)`

Main plugin function. `access` is required; the other options are optional.

| Option            | Type           | Default                                    | Description                                                               |
| ----------------- | -------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| `access`          | `{}`           | required                                   | `accessPolicy.plugins["presets-plugin"]` from your access policy        |
| `presetTypes`     | `PresetType[]` | `[]`                                       | Per-block overrides for label and fields; both fall back automatically   |
| `slug`            | `string`       | `'presets'`                                | Collection slug for presets                                               |
| `labels`          | `object`       | none                                       | Collection labels                                                         |
| `enabled`         | `boolean`      | `true`                                     | Enable/disable plugin                                                     |
| `packageName`     | `string`       | `'@focus-reactive/payload-plugin-presets'` | Override for component resolution (set to local path for dev without npm) |
| `mediaCollection` | `string`       | `'media'`                                  | Media collection for preview images                                       |
| `overrides`       | `object`       | none                                       | Collection overrides (fields, hooks, admin)                       |
| `pageTemplates`   | `object`       | none                                       | Turns on page templates; see [Page templates](#page-templates)    |

### `PresetType`

```typescript
interface PresetType {
  slug: string; // Block slug to target - must match block.slug exactly
  label?: string | { en: string; es?: string }; // Falls back to block.labels.singular or slug
  fields?: Field[]; // Falls back to block.fields automatically
}
```

## Access

The plugin declares no capabilities.
Saving, applying, renaming and deleting presets are plain reads and writes of the `presets` collection through Payload's REST API, made with the user's own rights.
The collection's entry in the access policy decides who may do each of them.

- `read`: who sees presets in the blocks drawer and in the collection.
- `create` and `update`: who saves and renames presets.
  "Save as preset" and the create button of the preset picker are shown only to a user with `create`, and the edit button of a preset in the blocks drawer only to a user with `update`.
- `delete`: who deletes presets from the drawer or the collection.
  The delete button of a preset in the blocks drawer is shown only to a user with `delete`, and a delete the server refuses is reported in a toast.

Applying a preset changes only the form of the document being edited; saving that document needs the user's own update right on it.
The collection is created through the guard, so it takes no `access` from the plugin or from `overrides`, and the boot fails while the policy has no entry for it.
`access` is a required option; pass `accessPolicy.plugins["presets-plugin"]`, which is an empty object.

A preset stores a copy of a block, so a field-level policy on a field of your page collection does not cover the stored copy by itself.
For every gated block field, such as `"block.rawHtml.html"` on the pages collection, add the matching `"presetBlock.rawHtml.html"` entry to the `fields` of the `presets` collection.
Mirror every gated field this way, including one inside a named group or array in a block, using its full path.

### What the plugin owns

| Slug | Kind | Written by | Read by |
| --- | --- | --- | --- |
| `presets` (or `slug`) | collection | your policy's `create`, `update` and `delete` | your policy's `read` |
| `page-templates` (or `pageTemplates.slug`) | collection, only with `pageTemplates` | your policy's `create`, `update` and `delete` | your policy's `read` |

With `enabled: false` both collections are left out, and so are their policy entries.

## AI agents over MCP

Presets need no tool of their own: agents save, find and apply them with Payload's collection tools.
Grant the skill in the policy, and enable the collections in `mcpPlugin`:

```ts
// access.policy.ts
plugins: { "presets-plugin": { mcp: {} } },

// payload.config.ts
mcpPlugin({
  collections: {
    presets: { enabled: { find: true, create: true } },
    pages: { enabled: { find: true, update: true } },
  },
});
```

For page templates, also enable `page-templates` with `find` and `create`, and `create` on the page collection:

```ts
mcpPlugin({
  collections: {
    presets: { enabled: { find: true, create: true } },
    "page-templates": { enabled: { find: true, create: true } },
    pages: { enabled: { find: true, create: true, update: true } },
  },
});
```

- The `presets-plugin` skill teaches agents to find presets by block type, put one on a page, and save a page's block as a preset.
  It also teaches them to start a page from a page template and to save a page as one.
  Its text is the same with or without `pageTemplates`; those steps work only when page templates are on and their tools are enabled.
  The MCP server instructions tell agents to read it with `getSkill`.
  It is registered when the policy entry has `mcp`, even an empty one.
- The plugin adds no tool, so a key needs only the switch of `getSkill` and of the collection tools you enabled.
  Payload's per-key switches default to on for new keys.
- Agents act as the API key's user, with that user's rights on `presets`, on `page-templates` and on the page collection.

## Translations

The English and Spanish strings of the admin UI are under the `presetsPlugin` key:

- `presetsPlugin.presetActions.*`: save preset modal
- `presetsPlugin.applyPreset.*`: apply preset messages
- `presetsPlugin.blocksDrawer.*`: blocks drawer labels
- `presetsPlugin.pageTemplates.*`: page template menus, modal and messages

## Migrating from 0.x

1.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option; the plugin declares no capabilities, so it is the empty `presets-plugin` entry of the policy.
- `overrides.access` is refused at boot.
  The rules move into the policy entry for the presets collection.
  In 0.x a project that left `overrides.access` out let every logged-in user of any auth collection read, save and delete presets.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-presets`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles.
   If the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   collections: {
     presets: { create: isEditor, read: panelUser, update: isEditor, delete: isEditor },
   },
   plugins: {
     "presets-plugin": {},
   },
   ```

   - `presets` (or the slug in `slug`): `read` decides who sees presets in the blocks drawer, `create` and `update` who saves and renames them, `delete` who deletes them.
   - Applying a preset changes only the open form; saving the document still needs the user's own update right on it.
3. Pass `access: accessPolicy.plugins["presets-plugin"]` to `presetsPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. The database needs no migration, because the presets collection keeps its columns.
5. Check that an anonymous `GET /api/presets` answers 403, and that a user of another auth collection or without `create` cannot save a preset.
   Then save, apply, rename and delete a preset as an editor.

## FAQ

### How do I save a block as a reusable template in Payload CMS?

Add the plugin, and every block gets a "Save as preset" action.
The preset stores the block's field values, and the blocks drawer lists it under its block type.
See [Features](#features).

### Can editors reuse a configured block on another page?

Yes.
Presets live in a collection, so any editor with `read` access sees them in the blocks drawer of any document that has that block type.
Applying a preset fills the open form, and the editor saves the document as usual.

### Do I have to change my blocks or collections?

No.
The plugin finds blocks fields in your collections and globals on its own.
See [Configuration](#configuration) for per-block overrides.

### Who can save or delete presets?

The access of the `presets` collection in your access policy decides it.
The admin hides the buttons a user has no right to use.
See [Access](#access).

### Can editors start a new page from an existing one?

Yes, with `pageTemplates`.
"Save as page template" stores the blocks of a saved page, and "New from template" in the list view starts a new page with them.
See [Page templates](#page-templates).

### Why does my collection have a `pageTemplateOnCreate` field?

It is the hidden `ui` field that fills the create form from a page template.
It stores no data and adds no database column.
See [Create a document from a template](#create-a-document-from-a-template).

### Does the plugin need a database migration?

With a SQL adapter, yes.
With the MongoDB adapter, no migration is needed.
See [Run a migration](#4-run-a-migration-sql-adapters-only).

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT
