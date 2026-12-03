# Payload JSON Form Builder

This plugin turns an ordinary `json` field into Payload components. An editor fills in text, picks images from Media, writes rich text, builds lists - and all of it lands back in the same json value, which your site reads as plain keys. The form those components make is built in the admin panel too: the plugin brings its own builder, where fields are added, renamed and reordered without a deploy.

![The form a json field becomes](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-json-form-builder/docs/form.png)

## AI Integration Prompt

> Copy and paste this prompt into your AI assistant (Cursor, Claude, etc.) to add the plugin to an existing Payload project.

```
I want to edit Payload json fields as real admin forms with
@focus-reactive/payload-plugin-json-form-builder. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles may build forms and who may read and edit the plugin's global.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the plugin's global.

## How the plugin works

A `jsonField()` holds a form: its shape (which fields, their kinds and settings) and the values filled in.
Everyone who may update the document fills in values; only users with the `build` capability may change the shape.
The server enforces this on every write, over REST, GraphQL and the Local API as a user.
The plugin adds a global (`json-form` by default) that holds the library of shared sections and the rich text anchor.
Its read and update access come from the project's access policy.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-json-form-builder @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may build and change forms?", "Which roles may read the json-form global?" and
"Which roles may edit the json-form global?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, `anyone`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

globals: {
  "json-form": { read: <the gate from my second answer>, update: <the gate from my third answer> },
},
plugins: {
  "json-form-builder": { build: <the gate from my first answer> },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { jsonFormPlugin } from '@focus-reactive/payload-plugin-json-form-builder'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      jsonFormPlugin({ access: accessPolicy.plugins['json-form-builder'] }),
    ],
  })
)

Add `jsonField({ name: 'settings' })` to the collections or globals I name.
Run `pnpm payload generate:types` and `pnpm payload generate:importmap`.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous write to the plugin's global, expect 403:
   curl -i -X POST http://localhost:3000/api/globals/json-form -H 'Content-Type: application/json' -d '{}'
2. As a user who may update a document with a json field but may not build forms, PATCH that document
   with one more section in the field, for example
   {"settings":[...the current sections, {"name":"extra","type":"text","value":""}]}, expect 403.
3. As the same user, PATCH the value of a field marked `readOnly`, expect 403.

Then, as the same user, change a text value in the form and save: it must succeed.
As a user who may build forms, add a field in the builder and save: it must succeed.
```

## Installation

```bash
pnpm add @focus-reactive/payload-plugin-json-form-builder @focus-reactive/payload-plugin-guard
pnpm payload generate:importmap
```

The plugin is built on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
Who may build forms, and who may read and edit the plugin's global, is written in the project's access policy file.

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

## How it works

Building a section describes it much the way you would describe a schema in code: every node has a kind, a key and a value. That description just does not live in your repository - it lives in the field. The plugin reads it and draws real Payload components, which are far nicer to work with than json in a textarea: fields are filled in, hidden, dragged, deleted, nearly everything an ordinary field allows.

There is one difference, and it is in your favour: a new section needs no migration. However many fields you add and however deeply you nest them, the database still holds one `json` field, and what leaves it is a plain object of keys.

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

The form is built in the builder: sections on the left, the palette of kinds on the right. Thirteen kinds - text, number, date, select, checkbox, upload, rich text, list, group, accordion, tabs - nested as deep as you like.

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
- add, duplicate, hide, reorder and delete list rows, where a new row is a blank or exact copy of an existing one.

On a document the user may not update, or one locked by another user, the form is read-only for everyone: inputs cannot be edited, sections and rows have no menu, and the builder (gear, *Add field* and the builder drawer) is not offered.
A user with `build` can still switch between the Fields and JSON views there, and the JSON is read-only.

Anything else in the request is refused with 403, whether it comes from the admin, REST, GraphQL or the Local API with a user.
The Local API without a user, or with `overrideAccess: true` on an update, is trusted and not checked.
A new document may only carry the field's `defaultValue`, and restoring a version with another shape needs `build`.

Reads:

- A user of the admin user collection gets the typed form; anyone else, including users of other auth collections, gets plain values without hidden fields and rows.
- Rich text values are stored and returned as sanitized HTML.
  Only formatting, headings, lists, quotes, rules and links with `http`, `https`, `mailto`, `tel` or relative addresses are kept, so your site can render them as HTML.
- An upload value is resolved to the file's document only when the reader may read that document; otherwise it stays its url.
- A section that follows the library takes the library's shape only for a reader who may read the library's global; anyone else gets the copy the document holds.

### What the plugin owns

| Slug | Kind | Written by | Read by |
| --- | --- | --- | --- |
| `json-form` (or `global.slug`) | global | your policy's `update` | your policy's `read` |

`global: false` leaves the global out, and with it the policy entry.

### `library` - reusable sections

Even without it the plugin gives you a global where sections are built and rendered on the site. The library is about something else: sections that repeat across many pages.

It works as a reference. In the library you build a section - its form and, where it helps, default values. Any json field can then point at it: the values there are its own and are edited as usual, while the form comes from the library. The form can only be changed there - add a field and it appears in every page that points at the section.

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

In that field's builder, two groups appear under *Add section*: **Attached sections**, each with a `×`, and **Shared sections**, each with a `+`. In the form, an attached section carries a `global` chip.

## Migrating from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md); [Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default: an entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option with no default.
- The `build` option of `jsonFormPlugin` and of `jsonField` is gone, and so is the `BuildGate` type: the rule is the `build` gate in the policy, and it applies to every json field.
- `global.access` is gone: the global's access comes from the policy entry for its slug.
- Who may build is enforced on the server: a request that changes the shape of a form without `build` is refused with 403, over REST, GraphQL and the Local API as a user.
- Rich text values are sanitized when they are saved and when they are read.
- Users of other auth collections get plain values instead of the typed form, uploads are resolved only when the reader may read them, and the library is followed only for readers who may read its global.
- `jsonField()` needs the plugin: a json field read or written without it throws.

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

   - `build`: change the shape of a form (add, rename and remove fields, change kinds and settings, attach and detach shared sections) and write into read-only fields; the user also needs update access to the document.
   - `json-form` (or the slug in `global.slug`): the library of shared sections; `read` decides who may use them in forms, `update` who edits the library.
3. Pass `access: accessPolicy.plugins["json-form-builder"]` to `jsonFormPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. Database: no migration; the global and the json fields keep their columns.
5. Re-test: as a user without `build`, a REST `PATCH` that adds a field to a form answers 403 while one that only fills in values succeeds; a stored rich text value with a `<script>` comes back sanitized; then build a form as a user with `build` and fill it in as an editor.

## Compatibility

| Payload | Plugin |
| --- | --- |
| 3.90+ | 2.x |
| 3.84+ | 1.x |

## License

MIT
