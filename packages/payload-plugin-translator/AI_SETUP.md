# AI integration prompt for @focus-reactive/payload-plugin-translator

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add AI translation of localized content to my Payload CMS v3 project using
@focus-reactive/payload-plugin-translator. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles may do each thing listed in step 2.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the plugin's provenance collection.
- Never put an API key in code. The provider key comes from an environment variable.

## How it works

The plugin translates every localized text, textarea and rich-text field of the collections I name,
through a translation provider (an OpenAI-compatible adapter ships with it). Editors start a
translation from the document edit view, the collection list or a single field; a collection wrapped
in `withAutoTranslate` queues its own translations when its source locale is saved by an admin user.
Translations run as Payload jobs in the `translations` queue, or inline with `createSyncRunner()`.
Every translation reads the source and writes the target with the requesting user's own Payload
rights, and a queued job re-checks that user's rights when it runs.
It declares four capabilities that the project grants in its access policy:
- `translate`: translate one document or one field, see translation status, run or cancel your own jobs.
- `translateInBulk`: queue more than one document in one request, including "select all", and cancel
  your own jobs across a whole collection.
- `publish`: publish the target locale once it is translated.
- `manageJobs`: run or cancel jobs other users queued.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-translator @focus-reactive/payload-plugin-guard openai

Check that `payload` is 3.90 or later; if it is not, upgrade it first.
Check that `localization` is enabled in the Payload config and that the fields to translate are
marked `localized: true`.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may translate a document?", "Which roles may translate many documents at once?",
"Which roles may publish translations?" and "Which roles may run or cancel other people's translation jobs?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, `anyone`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

collections: {
  "translator-provenance": { create: nobody, read: nobody, update: nobody, delete: nobody },
  "payload-jobs": "payload-default",
},
jobs: { run: <an admin gate, or a cron-secret gate>, queue: <an admin gate>, cancel: <an admin gate> },
plugins: {
  translator: {
    translate: <the gate from my first answer>,
    translateInBulk: <the gate from my second answer>,
    publish: <the gate from my third answer>,
    manageJobs: <the gate from my fourth answer>,
  },
},

Keep the `translator-provenance` entry only if you turn `provenance` on in step 4.

## Step 4: register the plugin and wrap the config

// payload.config.ts
import OpenAI from 'openai'
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import {
  createPayloadJobsRunner,
  createTranslationProvider,
  openAIComplete,
  translatorPlugin,
} from '@focus-reactive/payload-plugin-translator'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      translatorPlugin({
        collections: [Posts],
        access: accessPolicy.plugins.translator,
        translationProvider: createTranslationProvider({
          complete: openAIComplete({
            client: new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
            model: 'gpt-5.4-mini',
          }),
        }),
        runner: createPayloadJobsRunner(),
        provenance: true,
      }),
    ],
  })
)

Pass the same collection objects that `buildConfig` receives, not sanitized ones.
Run `payload generate:importmap` and `payload generate:types`, create a migration if the database is
SQL (`payload migrate:create`), then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous enqueue, expect 401:
   curl -i -X POST http://localhost:3000/api/translator/enqueue -H 'Content-Type: application/json' -d '{"source_lng":"en","target_lng":"de","collection_slug":"posts","collection_id":["<post id>"]}'
2. The same request with the session cookie of a user whose role may not translate, expect 403.
3. The same request by a translator for a post that user may not update, expect 403.
4. Anonymous write to the provenance collection, expect 403:
   curl -i -X POST http://localhost:3000/api/translator-provenance -H 'Content-Type: application/json' -d '{}'
5. Anonymous queue run, expect 401:
   curl -i http://localhost:3000/api/payload-jobs/run?queue=translations

Then, as a user who may translate, open a post, translate it from `en` to `de`, and check the German locale.
```
