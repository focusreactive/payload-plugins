# AI integration prompt for @focus-reactive/payload-plugin-json-form-builder

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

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
