<div align="center">

# Payload Translator

**Translate localized [Payload CMS](https://payloadcms.com/) content with an AI provider, without leaving the admin panel**

<p align="center">
  <a href="https://www.npmjs.com/package/@focus-reactive/payload-plugin-translator"><img src="https://img.shields.io/npm/v/@focus-reactive/payload-plugin-translator" alt="npm version" /></a>
  <a href="https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT" /></a>
</p>

</div>

Payload localizes your content but does not translate it. This plugin translates every localized `text`, `textarea` and `richText` field — at any depth inside groups, arrays, blocks and tabs — from your default locale into the others, with a translation service you choose. A localized field of any other type keeps its target value, and is filled from the default locale only when empty.

This README describes 1.0. Anything added later carries a _Since_ note.

## Install

```bash
npm install @focus-reactive/payload-plugin-translator openai
```

Requires `payload`, `@payloadcms/ui` and `@payloadcms/richtext-lexical` `^3.76.0` and `react` 18 or 19. `openai` is optional: the plugin never loads it, you construct the client and pass it to the adapter used below.

Your Payload config needs [localization](https://payloadcms.com/docs/configuration/localization) enabled. Translations are always made **from `localization.defaultLocale`** into the other locales.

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
          client: new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
          params: { model: 'gpt-5.4-mini' },
        }),
      }),
      runner: createPayloadJobsRunner(),
      // Unsafe, for this first run only: every signed-in user, from any auth
      // collection, by any strategy. Decide each right before you ship — see Access control.
      access: {
        translate: () => true,
        translateInBulk: () => true,
        publish: () => true,
        manageJobs: () => true,
      },
      modules: [documentTranslation()],
      components: [translateDocumentControl(), bulkTranslationDashboard()],
    }),
  ],
})
```

Then regenerate the import map, and on SQL create the plugin's tables:

```bash
npx payload generate:importmap
npx payload migrate:create && npx payload migrate   # dev push works in development
```

Open a `posts` document, open **Translations** beside the document controls and translate `de`. The German locale is filled in within a minute.

> [!IMPORTANT]
> Pass `collections` the same objects you give `buildConfig`, not the sanitized ones from `payload.collections`, and mark each **leaf** field `localized: true` itself. A field that only inherits `localized` from a group, array, blocks or tabs wrapper is left alone.

## What you can do

- **Translate one document** — the Translations panel lists every target locale with its state (not translated, queued, translating, behind the source, failed). Open a locale's field tree and tick the fields it gets; the locale's own checkbox ticks or unticks all of them, shows a dash when only some are ticked, and the locale joins the run when at least one field is ticked. A behind locale starts with its changed fields ticked and an untranslated one with the whole document. One bar under the panel's header starts the run and, while it is queued, translating or failed, offers Run now, Cancel or Retry for the whole run; after a failure it names the locale that failed, and that locale's row says why. The bar's Translate stays in place: when it cannot act it says why on its own face ("Up to date", "Tick a locale", "Answer for <locale>"), with the full next step on the line beside it. The arrow next to Translate rebuilds the ticked locales from the original: the whole document is translated anew, and a dialog over the panel names each locale and what it loses before anything starts; Escape closes the dialog before the panel. A locale row's menu only keeps the current translation of a behind locale. The header button shows a dot only when something needs attention: amber for out of date, red for failed, pulsing while a run is in progress.
- **Translate a collection** — a dashboard above the list translates the selected documents, or everything the view shows, into the locales you pick. The bulk toolbar's Cancel stops the queued or running runs of the ticked documents. With nothing ticked, it first names how many runs the current view holds and stops them only after you confirm. A locale already being translated finishes.
- **See status in the list** — `translationStatusColumn()` adds a Translations column showing each row's state per locale.
- **Translate a single field** — a control on the field translates it in place, without a job.
- **Auto-translate on publish** — `withAutoTranslate` queues translations whenever the default locale's content changes.
- **Spot stale translations** — with `provenance` on, a locale whose source moved since it was translated is flagged, and can be updated or kept as it is.
- **Steer the wording** — `systemPrompt` adds tone, register, a glossary or terms to keep.
- **Bring any model** — an OpenAI-compatible adapter ships; anything else is one function.

Rich text keeps its structure and block types. Each paragraph travels as one string with its formatting marked, so the target language can reorder words and bold or links stay on the right word.

## Configuration

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `collections` | `CollectionConfig[]` | — | **Required.** The original collection configs to translate. |
| `translationProvider` | `TranslationProvider` | — | **Required.** What translates the text. |
| `runner` | `TaskRunnerProvider` | — | **Required.** What runs a translation — in the background, or inline. |
| `access` | `TranslatorAccess` | — | **Required.** Four named rights, all of them answered. See [Access control](#access-control). |
| `modules` | `TranslationModule[]` | — | **Required.** Server features to enable. `[]` is allowed. |
| `components` | `TranslationComponent[]` | — | **Required.** Admin controls to attach. `[]` is allowed. |
| `embeds` | `Block[]` | — | Blocks declared inside a rich-text editor's own config, which the plugin cannot otherwise see. Blocks from `buildConfig({ blocks })` need not be repeated. As everywhere, mark each leaf inside such a block `localized: true` for it to be translated. A block the plugin was not given is left untranslated and logged once as a warning. |
| `provenance` | `boolean \| { slug?: string }` | `false` | Record what each locale was translated from, to flag stale ones. Adds a `translator-provenance` collection. |
| `runs` | `{ slug?: string }` | `{ slug: 'translator-runs' }` | The plugin's record of runs. Always added; change the slug only to avoid a collision. |
| `lifecycle` | `TranslationLifecycleCallbacks` | `{}` | Callbacks around each locale's translation. |
| `basePath` | `string` | `'/translator'` | Where the plugin's routes mount, under your API route. |
| `maxDocumentsPerRequest` | `number` | `500` | The most documents one request may queue. Above it the request is refused and nothing is queued. |
| `failedWindowMs` | `number` | 3 days | How far back the collection panel counts failures. |

`runs` always adds a collection and `provenance` adds another: on a SQL database each is a table, so run a migration after enabling them. MongoDB needs none.

### Modules and components

A **module** is server wiring. A **component** is an admin control that calls a module, so list the module too.

| Factory | Kind | Adds |
| --- | --- | --- |
| `documentTranslation()` | module | The job routes: queue, run now, cancel, read state. |
| `fieldTranslation()` | module | `POST /field`, translating one field at once. Its control appears on fields wrapped with `withFieldTranslation`. |
| `translateDocumentControl()` | component | The Translations panel on the edit view. |
| `bulkTranslationDashboard()` | component | The dashboard above the list. |
| `translationStatusColumn()` | component | A Translations column in the list. |

All three components call `documentTranslation()`.

### Per-field control and exclusion

```ts
import { withFieldTranslation } from '@focus-reactive/payload-plugin-translator'

export const Posts: CollectionConfig = {
  slug: 'posts',
  fields: [
    // A Translate control appears above this input (text, textarea, richText)
    withFieldTranslation({ name: 'title', type: 'text', localized: true }),

    // Never sent to the translation provider (any field type)
    withFieldTranslation({ name: 'sku', type: 'text', localized: true }, { exclude: true }),
  ],
}
```

The control translates the **saved** value of the default locale into the locale you are editing. Unsaved edits in the form are invisible to it. It needs a saved collection document, so it does not appear while you create one, or on a global. The result lands in the form unsaved, and Undo restores the previous value. The control sits on its own row between the field's label and its input. It reads the direction as the two locale codes (`EN → ES`), and its tooltip names the field and both locales. When a block in the translation has no pair in the original, the control shows why in place of the button. A translation that finishes after you switch locale is dropped. `withFieldTranslation` accepts `text`, `textarea` and `richText`; any other type is a compile error unless you pass `{ exclude: true }`. Fields inside blocks are supported.

> [!WARNING]
> **A localized `blocks` or `array` container has no per-field translation.** Wrap the leaves, not the container. When the container itself is localized, each locale holds its own rows, so there is no single field to translate across them: translate the whole document instead.

`{ exclude: true }` means *never send this field to the provider*. An excluded field keeps its target value when it has one, and is copied from the default locale when the target is empty, so a required field does not fail validation. Exclusion wins over any filter.

### Auto-translate

```ts
import { withAutoTranslate } from '@focus-reactive/payload-plugin-translator'

translatorPlugin({
  collections: [withAutoTranslate(Posts, { targets: ['de', 'fr'], debounceMs: 2000 })],
  // …
})
```

`targets` (required) are the locales to translate into; `debounceMs` (default `0`) delays the run, merging rapid edits into one. A save that changes the default locale's translatable content queues a run for the whole document. With drafts it waits for a publish; without drafts every save counts. It only queues: something must run the queue — see [Task runners](#task-runners). The plugin refuses to start when a collection's targets name nothing but the default locale or locales the project does not declare; such a locale beside valid ones is dropped with a warning. An empty `targets` list is a valid way to keep it off.

> [!WARNING]
> **Auto-translate publishes what it writes** when it was triggered by a publish. If translations need review first, translate from the admin, which saves drafts.

## Drafts and publishing

On a collection with drafts, a translation is written as a **draft** of the target locale and the published document is untouched. The admin always works this way; publish with Payload's own Publish. `POST /enqueue` with `publish_on_translation: true`, and auto-translate, publish the target locale after writing it. That publishes the current draft, whatever is in it, including non-localized fields and edits nobody made for the translation. Without drafts there is nothing to stage: a translation is written live. The source is the default locale's own current content — the newer draft if there is one, otherwise the published version. An empty source field translates to nothing. `versions.drafts.localizeStatus` is not supported: a collection that enables it makes the plugin refuse to start.

## Translation providers

A provider receives the values of one document and returns them translated. Build one from a single function that asks a model:

```ts
import { createTranslationProvider } from '@focus-reactive/payload-plugin-translator'

const provider = createTranslationProvider({
  askModel: async ({ systemPrompt, userContent, responseSchema }) => {
    const reply = await myService.chat({ systemPrompt, userContent, schema: responseSchema })
    return reply.text // the raw reply; the plugin parses and checks it
  },
  systemPrompt: ({ sourceLang, targetLang, defaultPrompt }) =>
    `${defaultPrompt}\nUse formal register. Keep product names in ${sourceLang}.`,
})
```

Send the request as given: the prompt and schema are already built. `systemPrompt` replaces the instruction sent with every request (the plugin still appends its formatting instruction when rich text travels); `defaultPrompt` is the one the plugin would have sent, so you can extend it. Implement `TranslationProvider` directly only when you need full control.

### OpenAI and compatible gateways

`askOpenAI` takes a client you construct — the OpenAI SDK, Azure OpenAI, OpenRouter, a proxy — so the SDK version is yours.

```ts
createTranslationProvider({
  askModel: askOpenAI({
    client: new OpenAI({ apiKey: process.env.OPENROUTER_API_KEY, baseURL: 'https://openrouter.ai/api/v1' }),
    params: { model: 'anthropic/claude-sonnet-4.5', temperature: 0 },
    structuredOutput: 'json_object',
  }),
})
```

`params` is the request body minus messages and response format. Nothing is defaulted, since several models reject sampling parameters. `structuredOutput: 'json_schema'` (default) makes a compliant model unable to drop a value, but older models and some gateways reject it, and a very large document can exceed the schema's size limit. `'json_object'` has no limit; a dropped value then surfaces as a failure.

### Provider errors

Failures arrive as subclasses of `TranslationProviderError`, each with a `code` (`TranslationFailureCode`); transport and configuration errors carry the original on `cause`: `NoContentError` (`no-content`), `UnparseableReplyError` (`unparseable-reply`), `KeySetMismatchError` (`key-set-mismatch`), `TransportError` (`transport`) and `ProviderConfigurationError` (`config`).

### Testing without a network

A provider that answers with its own request translates nothing, reaches nothing and needs no key:

```ts
import { createTranslationProvider } from '@focus-reactive/payload-plugin-translator'

const fake = createTranslationProvider({
  askModel: async ({ userContent }) => userContent,
})
```

## Task runners

`createPayloadJobsRunner(options?)` translates in the background through Payload Jobs — the normal choice. `createSyncRunner()` translates before the request answers, for development, tests and scripts; it has no cancel or run-now.

| `PayloadJobsRunnerOptions` | Default |
| --- | --- |
| `taskName` | `'translate_document'` |
| `queueName` | `'translations'` |
| `jobsCollection` | `'payload-jobs'` |
| `autoRun` — `false \| { cron?, limit? }` | `{ cron: '* * * * *', limit: 50 }` |
| `staleJobTimeoutMs` | `300000` |
| `retries` — `{ attempts?, backoff? }` | `{ attempts: 3, backoff: { type: 'exponential', delay: 5000 } }` |

> [!IMPORTANT]
> Cron autorun does not fire on serverless hosts such as Vercel. Pass `autoRun: false` and drive the queue from your own cron or worker, or call `POST {basePath}/run/:collection_slug/:collection_id`.

> [!WARNING]
> `staleJobTimeoutMs` must exceed the longest a single document can take. Set too low, a running translation is started again and billed twice.

## Access control

The host grants four named rights. All four are answered, so a right added in a later release is never inherited silently, and there is no default: an installation that wants its routes open says so one right at a time.

| Right | Asked when |
| --- | --- |
| `translate` | every route but `/enqueue-list`: translating one document or one field, reading state, running a queued translation, cancelling. |
| `translateInBulk` | a request queues a list of documents, or cancels a whole collection instead of naming the documents to stop. |
| `publish` | a request asks for `publish_on_translation`, before anything is queued. |
| `manageJobs` | the run being acted on was queued by somebody else. |

Each right is a function of `{ req, channel }`, may be async, and `false` answers `403`. `channel` says how the caller signed in: `'session'` for the admin panel, `'api-key'`, `'mcp'`, or `'other'` for any strategy this package does not recognise — including one a host or a later release adds, so a rule written as `channel === 'session'` never widens by itself.

```ts
import type { PayloadRequest } from 'payload'
import type { TranslatorAccess, TranslatorGate } from '@focus-reactive/payload-plugin-translator'

// isStaff, isEditor and isAdmin are your own role checks
const fromThePanel = (holds: (req: PayloadRequest) => boolean): TranslatorGate => {
  return ({ req, channel }) =>
    channel === 'session' && req.user?.collection === 'users' && holds(req)
}

const access: TranslatorAccess = {
  translate: fromThePanel(isStaff),
  translateInBulk: fromThePanel(isEditor),
  publish: fromThePanel(isEditor),
  manageJobs: fromThePanel(isAdmin),
}
```

The wrapper is what keeps the grant to the panel. A right that only reads `req.user` is also true for an API key, for an MCP agent, and for a user of another auth collection — a customer or a member — because every one of them is a signed-in caller.

A right that throws is logged and read as a refusal, except a framework navigation signal — a `redirect()` of your own — which is left to reach the framework.

## Lifecycle callbacks

```ts
translatorPlugin({
  // …
  lifecycle: {
    onCompleted: (task) => log.info(task, 'translation done'),
    onFailed: (task, error) => log.error({ task, error }, 'translation failed'),
    onAbandoned: (task) => log.warn(task, 'not attempted: the run ended first'),
  },
})
```

Each `task` is `{ collection, id, sourceLng, targetLng, handle? }`; `handle` names the run, and the built-in runners always set it. Each callback fires at most once per locale: `onQueued`, then one of `onCompleted`, `onFailed`, `onAbandoned` or `onCancelled` — except that a locale already in flight when its run is cancelled may still complete after `onCancelled`. `onFailed` means the locale will not be translated — retries are not reported. `onAbandoned` is a locale the run never attempted because another locale's failure ended it. A callback that throws is logged and never fails the translation.

## Provenance and staleness

With `provenance: true` the plugin records, per document and locale, what the source looked like when that locale was translated. The admin flags a locale whose source has moved since; an editor can update it, or keep the current translation of the fields whose source changed. Fields that came back empty, or were added to the source after the translation, stay flagged until a run translates them. The record type is `TranslationProvenanceRecord`. The `stale` rule — "Only what is behind the source" in the admin — translates only the leaves whose source moved, including over text someone corrected by hand. Use `{ exclude: true }` to keep a field out for good.

## HTTP routes

Mounted under your API route plus `basePath` (`/api/translator/...` by default), all behind `access`. Routes not listed here serve the admin and may change in any release.

| Method | Path | Use |
| --- | --- | --- |
| `POST` | `/enqueue` | Translate one document. |
| `POST` | `/enqueue-list` | Translate a list of documents. |
| `POST` | `/run/:collection_slug/:collection_id` | Run a document's queued translation now. Payload Jobs runner only. |
| `POST` | `/field` | Translate one field and get the value back. With `fieldTranslation()` only. |

Both enqueue routes take `collection_slug`, `collection_id` (a list — exactly one on `/enqueue`), `target_lng` (a locale or a list), and optionally `publish_on_translation` (default `false`) and `filters`. `/enqueue-list` also takes `select_all`. Field names are snake_case.

`filters` narrow what a run translates, and the run takes the leaves every filter accepts. `{ kind: 'leaves', addresses: ['title'] }` names leaves and is accepted on `/enqueue` only; `{ kind: 'rule', name: 'stale' }` names a rule and works on both. A rule nothing answers to fails the run rather than translating everything.

`/enqueue` also takes `locale_scopes` (Since v1.0.0): an object keyed by target locale, each entry `{ filters?, unlinked_list_answers? }`, so one run gives each locale its own scope. A locale with no entry, or with `{}`, is translated whole. Every key must be one of `target_lng`. `locale_scopes` cannot be sent with the top-level `filters` or `unlinked_list_answers`, nor with `rebuild: true`, and `/enqueue-list` refuses it.

A body must be JSON and must declare no more than 64 KB: another content type is refused with `415`, a larger declared length with `413`, and in both cases the route is never entered. A request that would queue more than `maxDocumentsPerRequest` documents is refused with `400` and nothing is queued — `select_all` is counted the same way as a named list, and the cancel route counts the documents it is asked to stop against the same limit.

## Exports

| Export | Purpose |
| --- | --- |
| `translatorPlugin`, `TranslatorPluginConfig` | The plugin and its config. |
| `documentTranslation`, `fieldTranslation` | Modules. |
| `translateDocumentControl`, `bulkTranslationDashboard`, `translationStatusColumn` | Components. |
| `withFieldTranslation`, `FieldTranslationConfig` | Per-field control and exclusion. |
| `withAutoTranslate`, `AutoTranslateConfig` | Auto-translate. |
| `TranslatorAccess`, `TranslatorGate`, `TranslatorChannel` | Access control. |
| `createTranslationProvider`, `TranslationProviderConfig`, `AskModel`, `ModelRequest` | Build a provider from one function. |
| `SystemPromptBuilder`, `SystemPromptContext`, `JsonSchemaObject` | Prompt and schema. |
| `askOpenAI`, `OpenAIClientShape`, `OpenAIParams`, `OpenAIStructuredOutput` | OpenAI adapter. |
| `TranslationProvider`, `TranslationRequest`, `TranslationInput`, `TranslationOutput`, `encodeSegments`, `decodeSegments`, `canEncodeSegments`, `inlineMarksInstruction` | Writing a provider by hand, including marked rich text. |
| `TranslationProviderError`, `NoContentError`, `UnparseableReplyError`, `KeySetMismatchError`, `TransportError`, `ProviderConfigurationError`, `TranslationFailureCode` | Provider errors. |
| `createPayloadJobsRunner`, `createSyncRunner`, `PayloadJobsRunnerOptions`, `TaskRunnerProvider`, `TaskRunner`, `TaskRunnerContext`, `RunnerCapabilities`, `RequestScope`, `Requester` | Runners, and writing your own. |
| `TranslationTask`, `TranslationLifecycleCallbacks`, `TranslationProvenanceRecord` | Lifecycle callbacks and the provenance record. |

## Upgrading from 0.x

1.0 removes a good deal; [`docs/DEPRECATIONS.md`](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md) lists every change with its migration. After upgrading, a locale whose provenance record was written before 0.15.0 may be flagged stale with nothing changed; translating it in full, or hiding the mark, clears it.

## Troubleshooting

**The Translations panel does not appear.** Run `payload generate:importmap` and restart. A component also needs its module in `modules`.

**Jobs stay queued.** Nothing runs the queue: enable autorun, or call the run route from your own cron.

**`ProviderConfigurationError` about the `json_schema` response format.** The model or gateway rejected the schema, or the document was too large for it. Use `structuredOutput: 'json_object'`.

## License

MIT © [Focus Reactive](https://focusreactive.com/)
