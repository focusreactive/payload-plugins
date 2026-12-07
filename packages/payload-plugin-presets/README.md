# @focus-reactive/payload-plugin-presets

A plugin for [Payload CMS](https://payloadcms.com/) that enables saving and applying reusable block presets in the admin panel.

## Features

- Save block configurations as reusable presets
- Apply presets to blocks with one click
- Preview images for presets in admin panel
- Custom blocks drawer with preset selection
- Auto-discovers blocks - no block or collection modifications needed
- Multi-language support (EN/ES)

## AI Integration Prompt

> Copy and paste this prompt into your AI assistant (Cursor, Claude, etc.) to add the plugin to an existing Payload project.

```
I want reusable block presets in my Payload CMS v3 admin with
@focus-reactive/payload-plugin-presets. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me who may use, save and delete presets.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not pass `overrides.access` to the plugin.

## How the plugin works

The plugin adds a `presets` collection that stores one block's field values per preset, a "Save as preset"
action on every block, and a blocks drawer that offers the saved presets. Editors save, apply, rename and
delete presets through Payload's own REST API for that collection, so the collection's access in the
project's access policy decides who may do what. The plugin has no capabilities of its own; its policy
entry under `plugins` is empty.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-presets @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may see and apply presets?", "Which roles may save and rename presets?" and
"Which roles may delete presets?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, `anyone`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

collections: {
  presets: {
    read: <the gate from my first answer>,
    create: <the gate from my second answer>,
    update: <the gate from my second answer>,
    delete: <the gate from my third answer>,
  },
},
plugins: {
  "presets-plugin": {},
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { presetsPlugin } from '@focus-reactive/payload-plugin-presets'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      presetsPlugin({ access: accessPolicy.plugins['presets-plugin'] }),
    ],
  })
)

Run `pnpm payload generate:importmap` and `pnpm payload generate:types`, and with a SQL adapter create and run a migration.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous preset creation, expect 403:
   curl -i -X POST http://localhost:3000/api/presets -H 'Content-Type: application/json' -d '{"name":"x","presetBlock":[]}'
2. The same request with the session cookie of a user whose role may not save presets, expect 403.
3. DELETE /api/presets/<id> with the session cookie of a user whose role may not delete presets, expect 403.

Then, as a user who may save presets, use "Save as preset" on a block and check that the preset appears in the blocks drawer.
```

## Installation

```bash
pnpm add @focus-reactive/payload-plugin-presets @focus-reactive/payload-plugin-guard
```

Payload 3.90 or later is required.

## Usage

### 1. Register the Plugin

The plugin is built on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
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

### 2. Regenerate the Import Map

```bash
npx payload generate:importmap
# or: pnpm payload generate:importmap / bunx payload generate:importmap
```

### 3. SQL adapters only - run a migration

```bash
npx payload migrate:create create_presets
npx payload migrate
```

Skip if you use the MongoDB adapter.

---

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

## Visual editing

With [`@focus-reactive/payload-plugin-visual-editing`](https://www.npmjs.com/package/@focus-reactive/payload-plugin-visual-editing) installed and its `inlineEditing` on, the picker that adds a block on the preview page gets a **Presets** tab with the presets of the blocks the field takes. Nothing has to be configured, and the order of the two plugins does not matter.

`presetsPlugin()` registers a function at `config.custom.visualEditing.blockTemplates`, the key that plugin reads. A function another plugin or the project already registered under that key is kept. Without visual editing the key is never read.

The presets are found as the drawer of the admin finds them:

- with the access of the signed-in editor (`overrideAccess: false`), only those of the blocks the field takes, at most 100;
- in the locale of the page with no fallback to another locale, and without the presets that have no name in that locale;
- in a project whose presets have a `tenant` field, only those of the tenant of the document being edited, else of the tenant of the user (`user.tenant`), as the drawer filters.

Each preset is given as a template: its name, its block type, the URL and `alt` of its preview image when the editor may read that media document, and the values of its block as stored (`depth: 0`: an upload or a relationship is an id), without `id` and `blockName` at any depth. A block inside the block keeps its `blockType`, which says what that row is.

---

## API Reference

### `presetsPlugin(options)`

Main plugin function. `access` is required; the other options are optional.

| Option            | Type           | Default                                    | Description                                                               |
| ----------------- | -------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| `access`          | `{}`           | required                                   | `accessPolicy.plugins["presets-plugin"]` from your access policy        |
| `presetTypes`     | `PresetType[]` | `[]`                                       | Per-block overrides for label and fields - both fall back automatically   |
| `slug`            | `string`       | `'presets'`                                | Collection slug for presets                                               |
| `labels`          | `object`       | -                                          | Collection labels                                                         |
| `enabled`         | `boolean`      | `true`                                     | Enable/disable plugin                                                     |
| `packageName`     | `string`       | `'@focus-reactive/payload-plugin-presets'` | Override for component resolution (set to local path for dev without npm) |
| `mediaCollection` | `string`       | `'media'`                                  | Media collection for preview images                                       |
| `overrides`       | `object`       | -                                          | Collection overrides (fields, hooks, admin)                       |

### `PresetType`

```typescript
interface PresetType {
  slug: string; // Block slug to target - must match block.slug exactly
  label?: string | { en: string; es?: string }; // Falls back to block.labels.singular or slug
  fields?: Field[]; // Falls back to block.fields automatically
}
```

## Access

The plugin declares no capabilities: saving, applying, renaming and deleting presets are plain reads and writes of the `presets` collection, made with the user's own rights.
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

The plugin includes built-in translations for English and Spanish. Keys are under `presetsPlugin`:

- `presetsPlugin.presetActions.*` - Save preset modal
- `presetsPlugin.applyPreset.*` - Apply preset messages
- `presetsPlugin.blocksDrawer.*` - Blocks drawer labels

## Notes

- The plugin automatically strips internal keys (`id`, `blockType`, `blockName`, `experiment`) when saving presets
- Preview images are optional but recommended for better UX in the blocks drawer
- The plugin also transforms blocks fields inside globals

## Migrating from 0.x

1.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md); [Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default: an entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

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

## License

MIT
