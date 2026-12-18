# JSON form builder for Payload CMS

`@focus-reactive/payload-plugin-json-form-builder`

This Payload 3 plugin turns an ordinary `json` field into real admin fields: text, numbers, Media uploads, rich text, lists and nested groups.
Users with the `build` capability build the form itself in the admin, so adding, renaming or reordering fields needs no deploy and no database migration.
Your site reads the field as a plain object of keys.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-json-form-builder/AI_SETUP.md).

![The form a json field becomes](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-json-form-builder/docs/form.png)

## Features

- `jsonField()` draws a `json` field as Payload components that editors fill in, hide, drag and delete like ordinary fields.
- A builder drawer in the admin adds, renames and reorders fields, with 14 kinds: text, textarea, rich text, number, date, color, checkbox, select, radio, upload, group, collapsible, tabs and array, nested to any depth.
- The shape lives in the field value, so the database keeps one `json` column however many fields you add.
- The site receives plain values by key, without the shape.
- The `build` capability in your access policy decides who may change a form's shape.
  The server refuses a shape change from anyone else with 403 over REST, GraphQL and the Local API with a user.
- Rich text is stored and returned as sanitized HTML.
- An optional library holds shared sections.
  A json field that points at a section keeps its own values and takes its form from the library.
- In a json field inside an array, every row offers the sections the other rows already have, and a change to a section's fields in the builder reaches every row that holds it.

## Requirements

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md) installed next to the plugin.
- `@payloadcms/richtext-lexical` only if you use the rich text kind.

| Payload | Plugin |
| --- | --- |
| 3.90+ | 2.x |
| 3.84+ | 1.x |

## Quick start

```bash
pnpm add @focus-reactive/payload-plugin-json-form-builder @focus-reactive/payload-plugin-guard
pnpm payload generate:importmap
```

The plugin is built on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
The project's access policy file says who may build forms, and who may read and edit the plugin's global.

```ts
// src/access.policy.ts, the entries for this plugin
globals: {
  "json-form": { read: isStaff, update: isEditor },
},
plugins: {
  "json-form-builder": { build: isAdmin },
},
```

```ts
// payload.config.ts
export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      jsonFormPlugin({
        richText: { editor: lexicalEditor() },
        access: accessPolicy.plugins["json-form-builder"],
      }),
    ],
  })
);

// any collection or global
fields: [jsonField({ name: "settings" })];
```

`isAdmin`, `isEditor` and `isStaff` stand for gates on your own roles; the guard README shows how to write them.

## How is it different from a plain Payload json field?

A plain `json` field shows editors raw JSON, while this plugin draws the same value as Payload fields built from a shape that lives inside the value.

- Editors fill in inputs, pick images from Media and write rich text instead of editing JSON by hand.
- Compared with fields defined in code, a new field needs no deploy and no migration.

## How it works

Building a section describes it much like a schema in code: every node has a kind, a key and a value.
That description lives in the field, not in your repository.
The plugin reads it and draws real Payload components.

However many fields you add and however deeply you nest them, the database still holds one `json` field, and your site receives a plain object of keys.

```jsonc
// what is stored                            // what your site receives
[                                            {
  { "name": "hero",                            "hero": {
    "type": "collapsible",                       "title": "Hackathon",
    "fields": [                                  "live": true
      { "name": "title", "type": "text",       }
        "value": "Hackathon" },              }
      { "name": "live", "type": "checkbox",
        "value": true } ] }
]
```

You build the form in the builder: sections on the left, the palette of kinds on the right.

![The builder](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-json-form-builder/docs/builder.png)

## Options

```ts
jsonFormPlugin({
  // who may build and change forms: the gates from your access policy; required
  access: accessPolicy.plugins["json-form-builder"],

  // the library of reusable sections; off by default
  library: true,

  // the editor rich text is written with; without it the kind stays out of the palette
  richText: { editor: lexicalEditor() },

  // the collection the upload kind picks files from; media by default
  uploads: "media",

  // the global the plugin adds itself: it holds the rich text anchor and the library
  global: { slug: "json-form" },
});
```

## Access

| Capability | Lets a user | Also needs |
| --- | --- | --- |
| `build` | change the shape of a form: add, rename and remove fields, change kinds and settings (`readOnly`, `required`, options, limits, conditions), attach and detach shared sections, and write into read-only fields | update access to the document that holds the form |

Without `build`, a user who may update the document can do what the form itself offers:

- fill in values of fields that are not read-only;
- hide, reorder and delete sections that are not read-only;
- add, duplicate, hide, reorder and delete list rows, where a new row is a blank or exact copy of an existing one;
- in a json field inside an array, attach a section that another row of that array already has, blank or as a copy, under *Add section*.

On a document the user may not update, or one locked by another user, the form is read-only for everyone.
Inputs cannot be edited, sections and rows have no menu, and the gear, *Add field* and the builder drawer are not offered.
A user with `build` can still switch between the Fields and JSON views there, and the JSON is read-only.

The server refuses anything else in the request with 403, whether it comes from the admin, REST, GraphQL or the Local API with a user.
The Local API with `overrideAccess: true`, which is its default, is trusted and not checked; with `overrideAccess: false` it is checked even when no user is passed.
A new document may only carry the field's `defaultValue`, and restoring a version with another shape needs `build`.

Reads:

- A user of the admin user collection gets the typed form; anyone else, including users of other auth collections, gets plain values without hidden fields and rows.
- Rich text values are stored and returned as sanitized HTML.
  The plugin keeps only formatting, headings, lists, quotes, rules and links with `http`, `https`, `mailto`, `tel` or relative addresses, so your site can render them as HTML.
- A rich text value longer than 100,000 characters is refused with 400 when it is saved.
- An upload value is resolved to the file's document only when the reader may read that document; otherwise it stays its url.
- A section that follows the library takes the library's shape only for a reader who may read the library's global; anyone else gets the copy the document holds.

### What the plugin owns

| Slug | Kind | Written by | Read by |
| --- | --- | --- | --- |
| `json-form` (or `global.slug`) | global | your policy's `update` | your policy's `read` |

`global: false` leaves the global out, and with it the policy entry.

### Reusable sections (`library`)

Without the library, the plugin still gives you a global where you build sections that render on the site.
The library is for sections that repeat across many pages.

It works as a reference.
In the library you build a section: its form and, where it helps, default values.
Any json field can then point at it.
The values there are its own and are edited as usual, while the form comes from the library.
The form can only be changed in the library.
A field added there appears on every page that points at the section.

```ts
// the library: either in the plugin's own global
jsonFormPlugin({ library: true })

// or as a field of your own, beside what it shares with
fields: [
  { type: 'group', label: 'Components', fields: [jsonField({ name: 'components' })] },
  { type: 'group', label: 'Shared sections', fields: [jsonLibraryField()] },
]

// a field that may point at them
jsonField({ name: 'settings', shares: true })
```

In that field's builder, two groups appear under *Add section*: **Attached sections**, each with a `×`, and **Shared sections**, each with a `+`.
In the form, an attached section carries a `global` chip.

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grant:

```ts
plugins: {
  "json-form-builder": { build: isAdmin, mcp: { build: isAdmin } },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds these tools to its MCP server.
Each tool acts as the user the MCP API key belongs to, whom the `mcp.build` gate must admit.

| Tool | Capability | What it does |
| --- | --- | --- |
| `json-form-builder_validateForm` | `build` | checks a form definition the way the admin builder does: unknown keys and kinds, missing names, duplicate names, empty options, and required, range and row-count problems; takes `{ "form": [...] }` with at most 200 top-level nodes, 2,000 nodes in all, 16 levels deep and 400,000 characters |
| `json-form-builder_listShapes` | `build` | the named field sets from the `shapes` option |

The plugin has no endpoints, so there is no tool that saves a form.
An agent saves the json field with Payload's own collection or global update tools, as a user would over REST.
Those saves keep the checks above: the server refuses a change of shape from a user who lacks `build` with 403, and cleans rich text.
The field hook checks the `build` gate of your policy for the user behind the key, so a user who passes it can change a form's shape through those tools whenever your policy lets that key update the collection.
Grant collection updates to MCP keys with that in mind.

The `json-form-builder` skill gives agents short instructions: the node format, how to change a form, validate it and save it.
The MCP server instructions tell agents to read it with `getSkill` before they use a tool.

Each MCP API key has a switch for every tool and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

## Migrating from 1.x

Version 2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
You now write every access rule by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option with no default.
- The `build` option of `jsonFormPlugin` and of `jsonField` is gone, and so is the `BuildGate` type.
  The rule is now the `build` gate in the policy, and it applies to every json field.
- `global.access` is gone.
  The global's access comes from the policy entry for its slug.
- The server refuses a request that changes the shape of a form without `build` with 403, over REST, GraphQL and the Local API as a user.
- Rich text values are sanitized when they are saved and when they are read.
- Users of other auth collections get plain values instead of the typed form, uploads are resolved only when the reader may read them, and the library is followed only for readers who may read its global.
- `jsonField()` needs the plugin.
  A json field read or written without it throws.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-json-form-builder`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles; if the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   globals: {
     "json-form": { read: panelUser, update: isEditor },
   },
   plugins: {
     "json-form-builder": { build: isAdmin },
   },
   ```

   - `build`: change the shape of a form and write into read-only fields.
     The shape covers the fields, their kinds and settings, and the attached shared sections.
     The user also needs update access to the document.
   - `json-form`, or the slug in `global.slug`: the library of shared sections.
     `read` decides who may use them in forms, and `update` decides who edits the library.
3. Pass `access: accessPolicy.plugins["json-form-builder"]` to `jsonFormPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. The database needs no migration.
   The global and the json fields keep their columns.
5. Re-test: as a user without `build`, a REST `PATCH` that adds a field to a form answers 403 while one that only fills in values succeeds.
   A stored rich text value with a `<script>` comes back sanitized.
   Then build a form as a user with `build` and fill it in as an editor.

## FAQ

### Can I add fields to a Payload collection without a deploy?

Yes, inside a `jsonField()`.
Users with the `build` capability add, rename and reorder its fields in the admin builder.
See [How it works](#how-it-works).

### Do I need a database migration when I add a field to the form?

No.
The database holds one `json` field however many fields you add or nest.
See [How it works](#how-it-works).

### Can different documents have different fields in the same json field?

Yes.
The shape is stored in each document's value, and a field with `shares: true` can also point at shared sections from the library.

### Can editors change the form, or only fill it in?

Editors who may update the document fill in values, hide, reorder and delete sections, and edit list rows.
Changing the shape needs `build`, and the server refuses it with 403 for everyone else.

### Is the rich text safe to render as HTML on my site?

Yes.
The plugin stores and returns rich text as sanitized HTML.
See [Access](#access) for what it keeps.

### How do I reuse one section across many pages?

Turn on `library: true`, or add `jsonLibraryField()` to a collection or global of your own.
Build the section there, and give the json field `shares: true`.
Each page keeps its own values, and a field added in the library appears on every page that points at the section.

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT
