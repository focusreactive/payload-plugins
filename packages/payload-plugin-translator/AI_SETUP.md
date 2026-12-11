# AI integration prompt for @focus-reactive/payload-plugin-translator

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add AI translation of localized content to my Payload CMS v3 project using
@focus-reactive/payload-plugin-translator 2.0. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write a right that admits every signed-in user: no `() => true`, no `Boolean(req.user)`,
  no `({ req }) => !!req.user`. A right names a role and the auth collection, or returns `false`.
- Do not invent roles. Ask me which roles get each right in step 2.
- Do not add `overrideAccess: true` anywhere, and do not change the `access` of the plugin's own
  collections.
- Never put an API key in code. The provider key comes from an environment variable.

## How it works

The plugin translates every localized text, textarea and rich-text field of the collections and globals I
name, from the default locale, through a model I configure. Editors start a translation from the document
edit view or the collection list. Translations run as Payload jobs in the `translations` queue.
Each translation reads the source and writes the target with the requesting user's own Payload
rights, so a user cannot translate a document they may not update.
There are four rights, each a function `({ req, channel }) => boolean` that the project writes:
- `translate`, answered at `translatorPlugin({ access })`: translate one document or one field,
  read translation state, run or cancel your own runs.
- `translateInBulk`, answered at `documentTranslation({ access })`: queue a list of documents, or
  cancel a whole collection.
- `publish`, answered at `documentTranslation({ access })`: publish the target locale after writing it.
- `manageJobs`, answered at `documentTranslation({ access })`: run or cancel runs other users queued.
A right left unanswered stops the plugin at startup. A right is asked when the request is made.

## Step 1: install

npm install @focus-reactive/payload-plugin-translator@next openai

Check that `payload` is 3.76 or later; if it is not, upgrade it first.
Check that `localization` is enabled in the Payload config and that every leaf field to translate is
marked `localized: true` itself. A field that only inherits `localized` from a group, array, blocks
or tabs wrapper is not translated.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may translate a document?", "Which roles may translate many documents at once?",
"Which roles may publish translations?" and "Which roles may run or cancel other people's translation runs?"
Wait for my answers. Write each answer as a role check in step 3.

## Step 3: register the plugin

`channel` says how the caller signed in: 'session', 'api-key', 'mcp' or 'other'. 'session' is
every auth collection, so pin each right to the panel's own collection as well as the role.

// payload.config.ts
import OpenAI from 'openai'
import type { PayloadRequest } from 'payload'
import { buildConfig } from 'payload'
import {
  askOpenAI,
  bulkTranslationDashboard,
  createPayloadJobsRunner,
  createTranslationProvider,
  documentTranslation,
  OPENAI_CALL_BUDGET,
  translateDocumentControl,
  translatorPlugin,
} from '@focus-reactive/payload-plugin-translator'
import type { TranslatorGate } from '@focus-reactive/payload-plugin-translator'

// <admin.user collection slug> and the role checks come from step 2
const fromThePanel = (holds: (req: PayloadRequest) => boolean): TranslatorGate => {
  return ({ req, channel }) =>
    channel === 'session' && req.user?.collection === '<admin.user collection slug>' && holds(req)
}

export default buildConfig({
  // ...the existing config
  plugins: [
    translatorPlugin({
      collections: [Posts],
      translationProvider: createTranslationProvider({
        askModel: askOpenAI({
          client: new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 60_000 }),
          params: { model: 'gpt-5.4-mini' },
        }),
        capabilities: { callBudget: OPENAI_CALL_BUDGET.json_schema },
      }),
      runner: createPayloadJobsRunner(),
      access: { translate: fromThePanel(<the check from my first answer>) },
      modules: [
        documentTranslation({
          access: {
            translateInBulk: fromThePanel(<the check from my second answer>),
            publish: fromThePanel(<the check from my third answer>),
            manageJobs: fromThePanel(<the check from my fourth answer>),
          },
        }),
      ],
      components: [translateDocumentControl(), bulkTranslationDashboard()],
    }),
  ],
})

Pass `collections` the same collection objects that `buildConfig` receives, not sanitized ones.
If I name globals, pass them in `globals` the same way; each gets the panel on its edit view.
If the project uses another model provider, ask me before writing a provider; do not guess its API.
Run `payload generate:importmap` and `payload generate:types`, create a migration if the database is
SQL (`payload migrate:create`, then `payload migrate`), then start the app.
A startup error names what to fix. Fix each item; never loosen a right to make an error go away.

## Step 4: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, a right is wrong: stop and tell me.

1. Anonymous enqueue, expect 401:
   curl -i -X POST http://localhost:3000/api/translator/enqueue -H 'Content-Type: application/json' -d '{"collection_slug":"posts","collection_id":["<post id>"],"target_lng":"de"}'
2. The same request with the session cookie of a user whose role may not translate, expect 403.
3. The same request by a translator for a post that user may not update: the run must not write the
   German locale.
4. Anonymous queue run, expect 401 or 403:
   curl -i http://localhost:3000/api/payload-jobs/run?queue=translations

Then, as a user who may translate, open a post, open Translations beside the document controls,
translate it into `de`, and check the German locale.
```
