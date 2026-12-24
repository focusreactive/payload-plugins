# Configuration

Everything `translatorPlugin` takes, and the features it wires. Start from the [Quickstart](../README.md#quickstart).

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `collections` | `CollectionConfig[]` | | **Required.** The original collection configs to translate, not the sanitized ones from `payload.collections`. |
| `globals` | `GlobalConfig[]` | `[]` | The original global configs to translate, as with `collections`. Each gets the panel and its own routes. A global missing from `buildConfig` is skipped. |
| `translationProvider` | `TranslationProvider` | | **Required.** What translates the text. See [providers](./PROVIDERS.md). |
| `runner` | `TaskRunnerProvider` | | **Required.** What runs a translation. See [task runners](#task-runners). |
| `access` | `{ translate }` | | **Required.** See [Access control](../README.md#access-control). |
| `modules` | `TranslationModule[]` | | **Required.** Server features to enable. `[]` is allowed. |
| `components` | `TranslationComponent[]` | | **Required.** Admin controls to attach. `[]` is allowed. |
| `embeds` | `Block[]` | | Blocks declared inside a rich-text editor's own config, which the plugin cannot otherwise see. Blocks from `buildConfig({ blocks })` need not be repeated. A block the plugin was not given is left untranslated and logged once as a warning. |
| `provenance` | `boolean \| { slug?: string }` | `false` | Record what each locale was translated from, to flag stale ones. Adds a `translator-provenance` collection. |
| `runs` | `{ slug?: string }` | `{ slug: 'translator-runs' }` | The plugin's record of runs. Always added; change the slug only to avoid a collision. |
| `lifecycle` | `TranslationLifecycleCallbacks` | `{}` | Callbacks around each locale's translation. See [lifecycle callbacks](#lifecycle-callbacks). |
| `basePath` | `string` | `'/translator'` | Where the plugin's routes mount, under your API route. |
| `maxDocumentsPerRequest` | `number` | `500` | The most documents one request may queue. Above it the request is refused and nothing is queued. |
| `fieldTextLimit` | `number` | `24000` | The most characters of text one field translation takes. It runs inside the HTTP request, so the limit is what your platform will wait for. |
| `providerCallConcurrency` | `number` | `4` | How many provider calls one document run may have in flight, when its call budget splits it. The cap is per run, so concurrent runs multiply it. |
| `failedWindowMs` | `number` | 3 days | How far back the collection dashboard counts failures. |

`runs` always adds a collection and `provenance` adds another: on a SQL database each is a table, so run a migration after enabling them. A localized array or blocks list gains a hidden `translatorKitSource` column, so migrate after adding such a field too. MongoDB needs none.

## Modules and components

A **module** is server wiring. A **component** is an admin control that calls a module, so list the module too.

| Factory | Kind | Adds |
| --- | --- | --- |
| `documentTranslation({ access })` | module | The job routes: queue, run now, cancel, read state. Answers `translateInBulk`, `publish` and `manageJobs`. |
| `fieldTranslation()` | module | `POST /field` and its global variant, translating one field at once. |
| `translateDocumentControl()` | component | The Translations panel on a collection document's or listed global's edit view. |
| `bulkTranslationDashboard()` | component | The dashboard above the list. |
| `translationStatusColumn()` | component | A Translations column in the list. |

All three components call `documentTranslation`. The field control appears on fields wrapped with `withFieldTranslation` and calls `fieldTranslation`.

## Per-field control and exclusion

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

The control translates the **saved** value of the default locale into the locale you are editing; unsaved edits are invisible to it. It needs a saved document, so it does not appear while you create one, and on a global it needs the global listed in `globals`. The result lands in the form unsaved, and Undo restores the previous value. Fields inside blocks are supported. Any field type other than `text`, `textarea` and `richText` is a compile error unless you pass `{ exclude: true }`.

A localized `blocks` or `array` container has no per-field translation: each locale holds its own rows, so wrap the leaves and translate the whole document.

An excluded field keeps its target value when it has one, and is copied from the default locale when the target is empty, so a required field does not fail validation. Exclusion wins over any filter.

## Auto-translate

```ts
import { withAutoTranslate } from '@focus-reactive/payload-plugin-translator'

translatorPlugin({
  collections: [withAutoTranslate(Posts, { targets: ['de', 'fr'], debounceMs: 2000 })],
  // …
})
```

`targets` (required) are the locales to translate into. `debounceMs` (default `0`) delays the run, merging rapid edits into one. A save that changes the default locale's translatable content queues a run for the whole document when the user who saved passes the `translate` right: with drafts on a publish, without drafts on every save. A save with no user queues nothing; a script or seed that needs translations saves as a user whose role passes `translate`. It only queues, so something must run the queue (see [task runners](#task-runners)). The plugin refuses to start when a collection's targets name nothing but the default locale or undeclared locales; an empty `targets` list keeps it off. A global takes it the same way, and only when it is also in `globals`.

**Auto-translate publishes what it writes** only when a publish triggered it and the user who saved passes the `publish` right of `documentTranslation({ access })`; otherwise, and when that module is not configured, it writes drafts. If translations need review first, translate from the admin, which saves drafts.

## Drafts and publishing

On a collection with drafts, a translation is written as a **draft** of the target locale and the published document is untouched; publish with Payload's own Publish. `publish_on_translation: true` on `POST /enqueue`, and auto-translate, publish the target locale after writing it. That publishes the current draft whatever is in it, including non-localized fields. Without drafts a translation is written live.

The source is the default locale's current content: the newer draft if there is one, otherwise the published version. `versions.drafts.localizeStatus` is not supported: a collection that enables it stops the plugin at startup.

## Task runners

`createPayloadJobsRunner(options?)` translates in the background through Payload Jobs, the normal choice. `createSyncRunner()` translates before the request answers, for development, tests and scripts; it has no cancel or run now.

| `PayloadJobsRunnerOptions` | Default |
| --- | --- |
| `taskName` | `'translate_document'` |
| `queueName` | `'translations'` |
| `autoRun`: `false \| { cron?, limit? }` | `{ cron: '* * * * *', limit: 50 }` |
| `staleJobTimeoutMs` | `300000` |
| `oneAtATime`: `boolean` (*Since v2.1.0*, needs `jobs.enableConcurrencyControl`, see below) | `false` |
| `retries`: `{ attempts?, backoff? }` | `{ attempts: 3, backoff: { type: 'exponential', delay: 5000 } }` |

Cron autorun does not fire on serverless hosts such as Vercel. Pass `autoRun: false` and drive the queue from your own cron or worker, or call `POST {basePath}/run/:collection_slug/:collection_id` (`POST {basePath}/global/:global_slug/run` for a global).

`staleJobTimeoutMs` must exceed the longest a single document can take. Set too low, a running translation is started again and billed twice.

`oneAtATime: true` runs one translation job of the queue at a time; the next waits its turn. It needs `jobs.enableConcurrencyControl: true` in your Payload config and a database migration: the flag adds a `concurrencyKey` column to `payload-jobs` and applies to every queue of your app. Without the flag the plugin stops at startup and says so. Jobs queued before the flag was on are not limited. It cuts the burst, it is not a lock: two workers that wake at the same moment can each start a job. Do not start a queue drain from `lifecycle.onQueued`: it fires once per document and target locale.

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

Each `task` is `{ kind, sourceLng, targetLng, handle }` plus `collection` and `id` when `kind` is `'collection'`, or `global` when it is `'global'`; `handle` names the run. `onQueued` fires once per document and target locale, so a bulk run calls it once for each. Each callback fires at most once per locale: `onQueued`, then usually one of `onCompleted`, `onFailed`, `onAbandoned` or `onCancelled`. A locale already in flight when its run is cancelled may still complete after `onCancelled`, and a queue failure on Payload Jobs reports `onQueued` and nothing after it. `onFailed` means the locale will not be translated; retries are not reported. `onAbandoned` is a locale the run never attempted because another locale's failure ended it. Callbacks run before the caller's transaction commits, so a slow one blocks the run; one that throws is logged and never fails the translation.

## Provenance and staleness

With `provenance: true` the plugin records, per document and locale, what the source looked like when that locale was translated. The admin flags a locale whose source has moved since; an editor can update it, or keep the current translation of the fields whose source changed. Fields that came back empty, or were added to the source after the translation, stay flagged until a run translates them. Updating translates only the leaves whose source moved, including over text someone corrected by hand; use `{ exclude: true }` to keep a field out for good.

## Running beside the guard

The guard plugin refuses to start when a route is missing from your policy's `allowedEndpoints`, and the translator's routes are your own to list (see [upgrading](UPGRADING.md#keeping-the-guard-for-other-plugins)). The guard's start-up message names each route that is missing.

*Since v2.2.0* the translator adds the retry routes. They are mounted only with a runner that can retry, such as `createPayloadJobsRunner`:

| Route | Right it asks |
|---|---|
| `POST /translator/retry/:collection_slug/:collection_id` | `translate`, update access on the document, and the caller's own run or `manageJobs` |
| `POST /translator/retry/:collection_slug` | `translateInBulk`; each run is then checked like the document route |
| `POST /translator/global/:global_slug/retry` | `translate`, checked like the document route; mounted only when globals are configured |

```ts
allowedEndpoints: [
  // ...
  {
    method: "post",
    path: "/translator/retry/:collection_slug/:collection_id",
    reason: "The translator checks the translate right and document access before it retries",
  },
  {
    method: "post",
    path: "/translator/retry/:collection_slug",
    reason: "The translator checks the translateInBulk right before it retries a collection",
  },
  {
    method: "post",
    path: "/translator/global/:global_slug/retry",
    reason: "The translator checks the translate right and global access before it retries",
  },
],
```
