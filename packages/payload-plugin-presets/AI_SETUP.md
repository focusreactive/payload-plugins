# AI integration prompt for @focus-reactive/payload-plugin-presets

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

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

## Step 4b: page templates, only if I ask for them

Page templates store every blocks field of a saved document, so editors can start a new document from one.
Ask me which collections should have them, then:

1. Pass `pageTemplates: { collections: [<the slugs I name>] }` to `presetsPlugin`.
2. Ask me who may see, save, overwrite and delete page templates, and add the entry to the policy file:
   collections: { 'page-templates': { read: <gate>, create: <gate>, update: <gate>, delete: <gate> } }
3. If the project uses `@payloadcms/plugin-multi-tenant`, add `'page-templates'` to its `collections`,
   and make sure `presetsPlugin(...)` comes before `multiTenantPlugin(...)` in `plugins`.
4. Run `pnpm payload generate:importmap` and `pnpm payload generate:types` again, and with a SQL adapter create and run a migration.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous preset creation, expect 403:
   curl -i -X POST http://localhost:3000/api/presets -H 'Content-Type: application/json' -d '{"name":"x","presetBlock":[]}'
2. The same request with the session cookie of a user whose role may not save presets, expect 403.
3. DELETE /api/presets/<id> with the session cookie of a user whose role may not delete presets, expect 403.

Then, as a user who may save presets, use "Save as preset" on a block and check that the preset appears in the blocks drawer.
```
