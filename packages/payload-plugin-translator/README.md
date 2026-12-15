<div align="center">

# Payload Translator

**Translate localized [Payload CMS](https://payloadcms.com/) content with AI, from the admin panel**

Pick the target locales, and a background job fills every localized text, textarea and rich-text field from your default locale.

<p align="center">
  <a href="https://www.npmjs.com/package/@focus-reactive/payload-plugin-translator"><img src="https://img.shields.io/npm/v/@focus-reactive/payload-plugin-translator" alt="npm version" /></a>
  <a href="https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT" /></a>
</p>

</div>

[![Payload Translator in 68 seconds](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-translator/docs/promo.png)](https://github.com/user-attachments/assets/c27f3563-fab3-4e15-986a-eaeb6f989fd7)

Translations run as background jobs you can cancel and retry, a whole collection can be translated in one go, and the admin shows which locale has fallen behind its source, so only the changed fields are sent again. Your content goes only to the model you configure, with your own key.

This README describes 2.0, which is in prerelease: install `@next` until it is released.

## Install

```bash
npm install @focus-reactive/payload-plugin-translator@next openai
```

Requires `payload`, `@payloadcms/ui` and `@payloadcms/richtext-lexical` `^3.76.0`, `react` 18 or 19, and [localization](https://payloadcms.com/docs/configuration/localization) enabled. Translations always go from `localization.defaultLocale` into the other locales. `openai` is optional: you construct the client, the plugin never loads it.

## Quickstart

```ts
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import OpenAI from 'openai'
import { buildConfig } from 'payload'
import type { CollectionConfig } from 'payload'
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

const Posts: CollectionConfig = {
  slug: 'posts',
  fields: [
    { name: 'title', type: 'text', localized: true },
    { name: 'summary', type: 'textarea', localized: true },
  ],
}

// Unsafe, for this first run only: every signed-in user, from any auth collection.
// Decide each right before you ship, see Access control below.
const anyone = () => true

export default buildConfig({
  collections: [Posts],
  db: sqliteAdapter({ client: { url: 'file:./payload.db' } }),
  localization: { defaultLocale: 'en', locales: ['en', 'de', 'fr'] },
  secret: process.env.PAYLOAD_SECRET ?? '',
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
      access: { translate: anyone },
      modules: [
        documentTranslation({
          access: { translateInBulk: anyone, publish: anyone, manageJobs: anyone },
        }),
      ],
      components: [translateDocumentControl(), bulkTranslationDashboard()],
    }),
  ],
})
```

Regenerate the import map and, on SQL, create the plugin's tables:

```bash
npx payload generate:importmap
npx payload migrate:create && npx payload migrate
```

Open a `posts` document, open **Translations** beside the document controls and translate `de`. The German locale is filled within a minute.

> [!IMPORTANT]
> Pass `collections` and `globals` the same objects you give `buildConfig`, and mark each **leaf** field `localized: true` itself. A field that only inherits `localized` from a group, array, blocks or tabs wrapper is left alone.

## What you can do

- **Translate a document:** the Translations panel picks the locales and fields, then runs, cancels or retries the translation.
- **Translate a collection:** a dashboard above the list translates the selected documents, or the whole view, into the locales you pick.
- **Translate a global:** list it in `globals` and the Translations panel appears on its edit view.
- **See status in the list:** `translationStatusColumn()` adds a column with each row's state per locale.
- **Translate one field:** `withFieldTranslation(field)` puts a control on the field that translates it in place, without a job.
- **Keep a field out:** `withFieldTranslation(field, { exclude: true })` never sends it to the model.
- **Translate on publish:** `withAutoTranslate(collection or global, { targets })` queues a run whenever the default locale changes and the saver passes the `translate` right; a global must also be in `globals`. A save with no user queues nothing: a script or seed saves as a user of your admin auth collection whose role passes `translate`, and `publish` when the translations should be published, passed as `user` to the Local API (or that user's API key over REST). The run publishes only when the saver also passes the `publish` right of `documentTranslation({ access })`; without that module it writes drafts.
- **Spot stale translations:** with `provenance: true` a locale whose source moved is flagged, and only the changed fields are translated again.
- **Steer the wording:** `systemPrompt` adds tone, register, a glossary or terms to keep.
- **Bring any model:** the OpenAI adapter takes any compatible client, and another service is one function.

Rich text keeps its structure and blocks. Each paragraph travels whole with its formatting marked, so the target language can reorder words and bold or links stay on the right word.

## Access control

Four rights, each a function you write. There is no default: a right you leave unanswered stops the plugin at startup.

| Right | Answered at | Asked when |
| --- | --- | --- |
| `translate` | `translatorPlugin({ access })` | translating a document or a field, reading state, running or cancelling a run |
| `translateInBulk` | `documentTranslation({ access })` | queueing a list of documents, or cancelling a whole collection |
| `publish` | `documentTranslation({ access })` | a request asks to publish what it translates |
| `manageJobs` | `documentTranslation({ access })` | acting on a run somebody else queued, or cancelling one nobody queued |

A right receives `{ req, channel }` and returns a boolean, sync or async. `channel` is how the caller signed in: `'session'`, `'api-key'`, `'mcp'` or `'other'`. A right that only reads `req.user` also admits API keys and users of every other auth collection, so pin it to the panel:

```ts
import type { PayloadRequest } from 'payload'
import type { TranslatorGate } from '@focus-reactive/payload-plugin-translator'

// isStaff, isEditor and isAdmin are your own role checks
const fromThePanel = (holds: (req: PayloadRequest) => boolean): TranslatorGate => {
  return ({ req, channel }) => channel === 'session' && req.user?.collection === 'users' && holds(req)
}

translatorPlugin({
  access: { translate: fromThePanel(isStaff) },
  modules: [
    documentTranslation({
      access: {
        translateInBulk: fromThePanel(isEditor),
        publish: fromThePanel(isEditor),
        manageJobs: fromThePanel(isAdmin),
      },
    }),
  ],
  // …
})
```

A request without a signed-in user is refused with `401` before any right is asked. A right that throws is logged and read as a refusal.

Auto-translate asks `translate` and `publish` when the save happens, about the user who saved, and stores the answer in the run. A refusal leaves the editor's save untouched and queues nothing. A later save by someone who cannot publish turns a still-queued auto-translate run into a draft run. A save through the Local API arrives on channel `'other'`, so a right pinned to `'session'`, like `fromThePanel` above, refuses a script's user.

Rights are also asked when an admin page renders, to decide which controls to draw; there `req` carries no route params, query or body.

## Notes

- **Reference:** [configuration](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/CONFIGURATION.md) (options, drafts, auto-translate, runners, lifecycle callbacks), [translation providers](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/PROVIDERS.md), [HTTP routes and entry points](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/API.md).
- **Upgrading from 1.x:** [`docs/UPGRADING.md`](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/UPGRADING.md) walks through every change, before and after. Access moves off the guard plugin, the provider takes `askModel`, `levels` become `modules` and `components`, and the MCP tools are gone.
- **The Translations panel does not appear:** run `payload generate:importmap` and restart. A component also needs its module in `modules`, and the signed-in user needs the right the control asks (`translate`; the dashboard asks `translateInBulk`).
- **Jobs stay queued:** nothing runs the queue. Cron autorun does not fire on serverless hosts such as Vercel; see [task runners](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/CONFIGURATION.md#task-runners).
- **The model provider answers 429 during a bulk run:** `createPayloadJobsRunner({ oneAtATime: true })` runs one translation job of the queue at a time and the next waits its turn. *Since v2.1.0.* It needs `jobs.enableConcurrencyControl: true` in your Payload config and a database migration (the flag adds a `concurrencyKey` column to `payload-jobs` and applies to every queue of your app); without the flag the plugin stops at startup and says so. Jobs queued before the flag was on are not limited. It cuts the burst, it is not a lock: two workers that wake at the same moment can each start a job. Do not start a queue drain from `lifecycle.onQueued`: it fires once per document and target locale, so a bulk run calls it many times.

## License

MIT © [Focus Reactive](https://focusreactive.com/)
