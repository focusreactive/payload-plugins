# Block presets for Payload CMS

`@focus-reactive/payload-plugin-presets`

Editors save a configured block as a preset and insert it again from the blocks drawer in any document of a Payload CMS v3 admin.
The plugin stores presets in a `presets` collection and finds blocks fields on its own, so your blocks and collections stay unchanged.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-presets/AI_SETUP.md).

## Features

- Adds a "Save as preset" action to every block, which stores that block's field values as one preset.
- Replaces the blocks drawer with one that lists the saved presets of each block type, with optional preview images from your media collection.
- Applies a preset to the open form with one click; the document is saved only when the editor saves it.
- Finds blocks fields in collections and globals itself, with no change to block or collection configs.
- Strips the internal keys `id`, `blockType`, `blockName` and `experiment` when it saves a preset.
- Takes per-block overrides of the preset label and fields with `presetTypes`.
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

## How it works

The plugin adds a `presets` collection that stores one block's field values per preset.
It adds a "Save as preset" action to every block, and a blocks drawer that offers the saved presets.
Editors save, apply, rename and delete presets through Payload's own REST API for that collection, so the collection's access in the access policy decides who may do what.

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
Saving, applying, renaming and deleting presets are plain reads and writes of the `presets` collection, made with the user's own rights.
The collection's entry in the access policy decides who may do each of them.

- `read`: who sees presets in the blocks drawer and in the collection.
- `create` and `update`: who saves and renames presets. "Save as preset" and the create button of the preset picker are shown only to a user with `create`, and the edit button of a preset in the blocks drawer only to a user with `update`.
- `delete`: who deletes presets from the drawer or the collection. The delete button of a preset in the blocks drawer is shown only to a user with `delete`, and a delete the server refuses is reported in a toast.

Applying a preset changes only the form of the document being edited; saving that document needs the user's own update right on it.
The collection is created through the guard, so it takes no `access` from the plugin or from `overrides`, and the boot fails while the policy has no entry for it.
`access` is a required option; pass `accessPolicy.plugins["presets-plugin"]`, which is an empty object.

### What the plugin owns

| Slug | Kind | Written by | Read by |
| --- | --- | --- | --- |
| `presets` (or `slug`) | collection | your policy's `create`, `update` and `delete` | your policy's `read` |

With `enabled: false` the collection is left out, and so is its policy entry.

## Translations

The plugin includes built-in translations for English and Spanish.
Keys are under `presetsPlugin`:

- `presetsPlugin.presetActions.*`: save preset modal
- `presetsPlugin.applyPreset.*`: apply preset messages
- `presetsPlugin.blocksDrawer.*`: blocks drawer labels

## Notes

- The plugin strips internal keys (`id`, `blockType`, `blockName`, `experiment`) when saving presets.
- Preview images are optional.
  The blocks drawer shows them next to each preset.
- The plugin also transforms blocks fields inside globals.

## Migrating from 0.x

1.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md); [Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option; the plugin declares no capabilities, so it is the empty `presets-plugin` entry of the policy.
- `overrides.access` is refused at boot: the rules move into the policy entry for the presets collection.
  In 0.x a project that left `overrides.access` out let every logged-in user of any auth collection read, save and delete presets.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-presets`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles; if the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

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
4. Database: no migration; the presets collection keeps its columns.
5. Re-test: an anonymous `GET /api/presets` answers 403, and a user of another auth collection or without `create` cannot save a preset; then save, apply, rename and delete a preset as an editor.

## FAQ

### How do I save a block as a reusable template in Payload CMS?

Add the plugin, and every block gets a "Save as preset" action.
The preset stores that block's field values in the `presets` collection, and the blocks drawer lists it under its block type.

### Can editors reuse a configured block on another page?

Yes.
Presets live in a collection, so any editor with `read` access sees them in the blocks drawer of any document that has that block type.
Applying a preset fills the open form, and the editor saves the document as usual.

### Do I have to change my blocks or collections?

No.
The plugin finds blocks fields in your collections and globals on its own.
Use `presetTypes` only to change the label or the fields of a preset for one block type.

### Who can save or delete presets?

The access of the `presets` collection in your access policy decides it: `read` to see presets, `create` and `update` to save and rename them, `delete` to delete them.
The admin hides the buttons a user has no right to use.

### Does the plugin need a database migration?

With a SQL adapter, yes: create and run a migration after you add the plugin, because it adds the `presets` collection.
With the MongoDB adapter, no migration is needed.

## License

MIT
