# Upgrading from 1.0 to 2.0

This guide is for a project that runs `@focus-reactive/payload-plugin-translator@1.0.0` today. It lists every change you make to run 2.0, in the order you meet them. Most of them fail the type-check or stop the boot with a message, so the compiler walks you through the rest.

Each item links to its entry in [`DEPRECATIONS.md`](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md) where one exists. That file also records changes made between 2.0 prereleases; you can ignore those.

## Before you upgrade

- **Let the translation queue drain.** 2.0 cannot read a job that 1.0 queued. Such a job is logged as "queued before 1.0" and skipped, and nothing is translated. Wait until the `translations` queue is empty, or queue the work again after the upgrade. See [jobs-input-collection-field](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#jobs-input-collection-field).
- **Decide about hidden staleness marks.** With `provenance` on, every out-of-date mark an editor hid in 1.0 comes back once in 2.0. To keep them hidden, copy `dismissedFingerprint` into `sourceFingerprint` in the `translator-provenance` table wherever the first is not null, before you run the migration below. Otherwise let editors hide them again. See [the-dismissed-fingerprint-leaves-the-receipt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-dismissed-fingerprint-leaves-the-receipt).

## Install and dependencies

```bash
npm install @focus-reactive/payload-plugin-translator@next openai
```

- The plugin no longer depends on `@focus-reactive/payload-plugin-guard`. Remove it unless another plugin still uses it (see [Keeping the guard for other plugins](#keeping-the-guard-for-other-plugins)).
- `openai` is no longer an optional dependency of the plugin. If you use the OpenAI adapter, install `openai` yourself and construct the client. See [openai-client-construction](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#openai-client-construction).
- The peer range for `payload`, `@payloadcms/ui` and `@payloadcms/richtext-lexical` is now `^3.76.0`, so your 3.90 install still fits.

## Plugin options

Before, in 1.0:

```ts
translatorPlugin({
  collections: [Posts],
  access: accessPolicy.plugins.translator,
  translationProvider: createTranslationProvider({
    complete: openAIComplete({ client: new OpenAI(), model: 'gpt-5.4-mini' }),
  }),
  runner: createPayloadJobsRunner(),
})
```

After, in 2.0:

```ts
translatorPlugin({
  collections: [Posts],
  access: { translate: isEditor },
  translationProvider: createTranslationProvider({
    askModel: askOpenAI({
      client: new OpenAI({ timeout: 60_000 }),
      params: { model: 'gpt-5.4-mini' },
    }),
    capabilities: { callBudget: OPENAI_CALL_BUDGET.json_schema },
  }),
  runner: createPayloadJobsRunner(),
  modules: [
    documentTranslation({
      access: { translateInBulk: isEditor, publish: isAdmin, manageJobs: isAdmin },
    }),
  ],
  components: [translateDocumentControl(), bulkTranslationDashboard()],
})
```

`isEditor` and `isAdmin` are your own rights; [Access](#access) shows how to write them.

| 1.0 option | 2.0 |
| --- | --- |
| `access: accessPolicy.plugins.translator` | `access: { translate }`, plus the other three rights on `documentTranslation({ access })`. See [Access](#access). |
| `levels` (default `[documentLevel(), collectionLevel()]`) | `modules` and `components`, both required, `[]` allowed. See the table below. [levels-become-modules-and-components](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#levels-become-modules-and-components) |
| `targetSelection` | Removed. Every target locale is its own row in the panel. Delete the option. [target-selection-removed](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#target-selection-removed) |
| `experimental: { inlineMarks }` | Removed. Rich text always travels one paragraph at a time with its formatting marked. Delete the option. [experimental-inline-marks](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#experimental-inline-marks) |
| `maxDocumentsPerRequest`, `failedWindowMs`, `provenance`, `lifecycle` | Unchanged. |
| | New and optional: `globals`, `basePath`, `embeds`, `runs`, `fieldTextLimit`, `providerCallConcurrency`. See [configuration](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/CONFIGURATION.md#options). |

| 1.0 `levels` | 2.0 |
| --- | --- |
| omitted (the default) | `modules: [documentTranslation({ access })]`, `components: [translateDocumentControl(), bulkTranslationDashboard()]` |
| `documentLevel()` | `documentTranslation({ access })` in `modules`, `translateDocumentControl()` in `components` |
| `collectionLevel()` | `documentTranslation({ access })` in `modules`, `bulkTranslationDashboard()` in `components` |
| `fieldLevel()` | `fieldTranslation()` in `modules` |

List `documentTranslation` once, even when you use both controls. `translationStatusColumn()` is a new optional component that adds a Translations column to the list view.

The routes still mount at `/api/translator/...` by default. The plugin now refuses to start when `basePath` starts with the slug of one of your collections or with `globals`, because Payload would answer those routes itself. See [a-route-payload-would-answer-elsewhere-is-refused](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#a-route-payload-would-answer-elsewhere-is-refused).

## Access

In 1.0 the guard's policy held four capability gates and the guard made sure only admin-panel users reached the plugin. In 2.0 you write the four rights as plain functions, and the plugin asks them itself. See [the-plugin-answers-translate-and-the-module-answers-the-rest](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-plugin-answers-translate-and-the-module-answers-the-rest).

| Right | 1.0 | 2.0 |
| --- | --- | --- |
| `translate` | `plugins.translator.translate` in the policy | `translatorPlugin({ access: { translate } })` |
| `translateInBulk` | `plugins.translator.translateInBulk` | `documentTranslation({ access: { translateInBulk } })` |
| `publish` | `plugins.translator.publish` | `documentTranslation({ access: { publish } })` |
| `manageJobs` | `plugins.translator.manageJobs` | `documentTranslation({ access: { manageJobs } })` |
| `mcp` grants | `plugins.translator.mcp` | Removed with the MCP tools. See [Removed features](#removed-features). |

There is no default. A missing `translate` stops the plugin at startup, and `documentTranslation()` without all three rights throws.

**The panel-only rule is now yours to write.** A request without a user still gets `401`. Every other request reaches your right, whatever collection the user signed in from and however: a session, an API key, or another strategy. A right receives `{ req, channel }`, so pin it to the panel when that is what you mean:

```ts
import type { TranslatorGate } from '@focus-reactive/payload-plugin-translator'

const panelRole = (...roles: string[]): TranslatorGate => {
  return ({ req, channel }) => {
    const user = req.user as { collection?: string; role?: string } | null
    return channel === 'session' && user?.collection === 'users' && roles.includes(user.role ?? '')
  }
}

const isEditor = panelRole('admin', 'editor')
const isAdmin = panelRole('admin')
```

A gate made with the guard's `gate()` is a function of `{ req }`, so it fits a 2.0 right as it is. It does not carry the guard's panel-only check, so add the `channel` and collection test yourself.

What stays the same: a translation reads and writes as the user who asked, with Payload's access control on. A right is asked when the request is made.

What changes for `POST /enqueue` with documents the caller may not update: 1.0 answered `403` and queued nothing; 2.0 queues the rest and names the others under `refused` in a `200` answer.

### Keeping the guard for other plugins

The translator is no longer a guarded plugin, so the guard's boot check sees its collections and routes as your own. In your policy:

- Remove `plugins.translator`. The guard refuses a plugin entry it does not know.
- Keep the `translator-provenance` entry, and add one for `translator-runs`, a collection 2.0 always adds.
- List the translator's routes under `allowedEndpoints`, each with a reason that names the right it asks.

The guard's boot message names every entry it still misses.

## Translation provider

The provider API was renamed around one function that asks a model. See [the-completion-vocabulary](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-completion-vocabulary).

Before, in 1.0:

```ts
createTranslationProvider({
  complete: openAIComplete({
    client,
    model: 'gpt-5.4-mini',
    sampling: { temperature: 0 },
    structuredOutput: 'json_object',
  }),
  systemPrompt: ({ sourceLang, targetLang, defaultPrompt }) => `${defaultPrompt}\nUse formal register.`,
  capabilities: { inlineMarks: true },
})
```

After, in 2.0:

```ts
createTranslationProvider({
  askModel: askOpenAI({
    client,
    params: { model: 'gpt-5.4-mini', temperature: 0 },
    structuredOutput: 'json_object',
  }),
  systemPrompt: ({ sourceLng, targetLng, defaultPrompt }) => `${defaultPrompt}\nUse formal register.`,
  capabilities: { callBudget: OPENAI_CALL_BUDGET.json_object },
})
```

- `complete` is `askModel`, and `openAIComplete` is `askOpenAI`. `model` and `sampling` merge into one `params` object, which is the OpenAI request body without `messages` and `response_format`.
- `systemPrompt` receives `sourceLng` and `targetLng` instead of `sourceLang` and `targetLang`, and the `document` being translated, a union on `kind`: read `collection` and `id` only after checking `kind === 'collection'`. [the-provider-and-lifecycle-shapes-change](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-provider-and-lifecycle-shapes-change)
- `capabilities.inlineMarks` is gone: every provider gets rich text with marks. `capabilities.callBudget` is new: it says how much one call can carry, and larger documents are split across calls. Without it a document goes in one call. `OPENAI_CALL_BUDGET` holds defaults measured against `gpt-5.4-mini`.
- Set the OpenAI client's `timeout`. The SDK's own default is ten minutes.
- `createOpenAIProvider`, `OpenAITranslationProvider` and the `dryRun` option are removed. Construct the client and pass it to `askOpenAI`. For a run without network, pass your own `askModel`. [provider-dry-run](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#provider-dry-run)

A hand-written `askModel` keeps its shape: it receives `{ systemPrompt, userContent, responseSchema }` and returns the reply as text. `userContent` is no longer a JSON map of strings you can parse and rewrite. Treat it as opaque. The simplest fake now answers with its own request:

```ts
const fake = createTranslationProvider({
  askModel: async ({ userContent }) => userContent,
})
```

**Errors are matched by `code`.** The error classes (`TranslationProviderError`, `NoContentError`, `UnparseableReplyError`, `KeySetMismatchError`, `TransportError`, `ProviderConfigurationError`) are no longer exported. The `code` values are the same. [eleven-names-leave-the-published-set](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#eleven-names-leave-the-published-set)

Before, in 1.0:

```ts
onFailed: (task, error) => {
  if (error instanceof TransportError) retryLater(task)
}
```

After, in 2.0:

```ts
onFailed: (task, error) => {
  if (error instanceof Error && 'code' in error && error.code === 'transport') retryLater(task)
}
```

**A provider that implements `TranslationProvider` by hand** must be rewritten. `translate(input, sourceLng, targetLng, options)` is now `translate(input, { sourceLng, targetLng, document })`, where `document` is `{ kind: 'collection', collection, id }` or `{ kind: 'global', global }`, and input and output values are objects such as `{ kind: 'text', text }` instead of strings. The types and the segment helpers come from `@focus-reactive/payload-plugin-translator/provider`. Prefer `createTranslationProvider` unless you need full control. See [providers](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/PROVIDERS.md).

## Task runners

Before, in 1.0:

```ts
createPayloadJobsRunner({ jobsCollection: 'payload-jobs', autoRun: false })
createSyncRunner({ maxSize: 100, ttlMs: 3_600_000 })
```

After, in 2.0:

```ts
createPayloadJobsRunner({ autoRun: false })
createSyncRunner()
```

- `jobsCollection` is removed: Payload always uses `payload-jobs`. [the-runner-takes-authorised-work](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-runner-takes-authorised-work)
- `createSyncRunner` takes no options. The plugin keeps its own record of every run in `translator-runs`, so status survives a restart and Payload's `deleteJobOnComplete`. [the-runner-only-accepts-work](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-runner-only-accepts-work)
- With `createSyncRunner()` the cancel and run-now routes are not registered, and the admin shows no control for them.
- `taskName`, `queueName`, `autoRun`, `staleJobTimeoutMs` and `retries` are unchanged.

**A runner you wrote yourself** must be rewritten against `@focus-reactive/payload-plugin-translator/runner`:

- The provider declares `capabilities: { stop?, run? }`.
- `TaskRunner` has `enqueue(work, scope?)`, which answers one `{ work, handle }` per item, and the optional `stop(handles)` and `run(handle)`. `cancel`, `findByIds` and `findByCollection` are gone, and so are `TaskFilter` and `toTaskFilter`.
- The handler input is `{ handle, targetLng, previousAttempts }`.
- `assertTaskRunnerContract(name, make, provider)` from `/testing` checks a runner against what its provider declares.

See [the-runner-takes-authorised-work](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-runner-takes-authorised-work) and [runner-context-carries-the-attempt-count](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#runner-context-carries-the-attempt-count).

## Fields and auto-translate

**Per-field control.** `withFieldTranslation(field)` and `{ exclude: true }` are unchanged. The control now needs `fieldTranslation()` in `modules`, where 1.0 needed `fieldLevel()` in `levels`. The `FieldTranslationConfig` type is no longer exported; write `{ exclude: true }` in the call.

**One source locale.** Every translation is made from `localization.defaultLocale`. The field control, the document panel and the bulk dashboard no longer offer a choice of source. If you translated from another locale, make it the default locale. [auto-translate-source-locale-removed](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#auto-translate-source-locale-removed)

**Auto-translate options.**

Before, in 1.0:

```ts
withAutoTranslate(Posts, {
  targets: ['de', 'fr'],
  strategy: 'skip_existing',
  sourceLocale: 'en',
  debounceMs: 2000,
})
```

After, in 2.0:

```ts
withAutoTranslate(Posts, { targets: ['de', 'fr'], debounceMs: 2000 })
```

- `sourceLocale` is removed. A value other than the default locale stops the plugin at startup; the default locale starts with a warning.
- `strategy` is removed, and the `AutoTranslateStrategy` type with it. A JavaScript config that still sets it starts with a warning, and the run translates the whole document. Use `withFieldTranslation(field, { exclude: true })` to protect a field from every run. [the-strategy-leaves-the-run](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-strategy-leaves-the-run)

**Auto-translate asks the saver's rights.** A save that changes the default locale's translatable content queues a run only when the saver passes your `translate` gate, and the run publishes only when the saver also passes the `publish` right of `documentTranslation({ access })`. The decision is made when the save happens and stored in the run. A refusal never fails the editor's save. A refused `translate` queues nothing and logs a warning; a gate that throws or answers late counts as a refusal and also logs an error.

- A save with no user, such as a seed, a script or a Local API call without `user`, queues nothing, and there is no option to turn that back on. For a script, pass a user of the auth collection whose role passes `translate`, and `publish` when the translations should be published, as `user` to the Local API, or authenticate with that user's API key over REST.
- Without `documentTranslation` in `modules` there is no `publish` right, so every auto-translate run writes drafts.
- A later save by someone who cannot publish takes the publish from every run of that document that has not settled, however it was queued, including one started from the admin or the enqueue route; those runs write drafts. A run that has already published is not undone, and a draft save withdraws nothing.
- Before you upgrade, cancel or let finish the runs queued before the requester was recorded. Such a run carries no user and still runs as before.
- On a database without transactions (SQLite by default, MongoDB without a replica set) the guarantee that a refused save withdraws a queued publish, and that two saves at the same moment settle one way, does not hold.
- Payload's scheduled publish arrives on channel `other`, so a gate that lets only `session` through refuses it.

If translations need review first, leave `documentTranslation` out, or turn auto-translate off for that collection and translate from the admin, which saves drafts.

**Drafts from the admin.** The "publish on translation" checkbox left the document and bulk panels: a translation started from the admin is always saved as a draft. `publish_on_translation` on the enqueue routes still works. [manual-translations-are-saved-as-drafts](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#manual-translations-are-saved-as-drafts)

**Draft status per locale is not supported.** A collection with `versions.drafts.localizeStatus` stops the plugin at startup.

## HTTP routes

Paths are under `/api/translator`, as before. Bodies must still be JSON; a body declaring more than 64 KB is now refused with `413`, and another content type with `415`.

| 1.0 | 2.0 |
| --- | --- |
| `POST /enqueue` with one or more documents | `POST /enqueue` takes exactly one id in `collection_id`. Send several to `POST /enqueue-list`. [enqueue-splits-into-two-routes](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#enqueue-splits-into-two-routes) |
| `select_all` on `/enqueue` | On `/enqueue-list` only. `/enqueue` refuses it at any value. |
| `source_lng` | Refused with `400` on both enqueue routes. Optional on `POST /field`, and must be the default locale when sent. |
| `strategy: 'overwrite'` | Leave it out. A run with no `filters` translates every leaf. |
| `strategy: 'skip_existing'` | `filters: [{ kind: 'rule', name: 'stale' }]`, which needs `provenance` on. Sending `strategy` is refused with `400`. |
| answer `{ success, queued, documents }` | `{ success, queued }`, plus `refused`, `busy` and `assignments` when they apply. A document that already has a run under way is listed under `busy` and not queued again. |
| `POST /run` with `{ "id": "<job id>" }` | `POST /run/:collection_slug/:collection_id`, no body. Payload Jobs runner only. |
| `DELETE /cancel` with `{ "ids": [...] }` | `DELETE /cancel` with `{ collection_slug, collection_id, select_all? }`. Payload Jobs runner only. |
| `DELETE /cancel-by-collection` | Removed. Use `DELETE /cancel` with `select_all: true`. [cancel-by-collection-route](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#cancel-by-collection-route) |
| `GET /capabilities` | Removed. It came from the guard. |
| `POST /field` | Unchanged path; needs `fieldTranslation()`. The text sent is capped by `fieldTextLimit` (24 000 characters by default). |

In 1.0, `POST /api/translator/enqueue`:

```json
{ "collection_slug": "posts", "collection_id": ["1", "2"], "source_lng": "en", "target_lng": ["de"], "strategy": "skip_existing" }
```

In 2.0, `POST /api/translator/enqueue-list`:

```json
{ "collection_slug": "posts", "collection_id": ["1", "2"], "target_lng": ["de"], "filters": [{ "kind": "rule", "name": "stale" }] }
```

`cancel`, the status reads and the staleness routes serve the admin and may change in any release. The routes you can rely on are listed in [HTTP routes](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/API.md#http-routes).

## Lifecycle callbacks

After, in 2.0:

```ts
translatorPlugin({
  // …
  lifecycle: {
    onFailed: (task, error) => log.error({ task, error }, 'translation failed'),
    onAbandoned: (task) => log.warn(task, 'not attempted: the run ended first'),
  },
})
```

- `onAbandoned` is new. When one locale fails and the run stops, 1.0 reported the locales it never reached through `onFailed` with the other locale's error. 2.0 reports them through `onAbandoned`, with no error. If you count or alert on unfinished locales, handle both. [on-failed-only-for-what-was-tried](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#on-failed-only-for-what-was-tried)
- `task.strategy` is gone.
- `task.handle` is always present. Delete any check that it exists.
- The task's document is a union on `kind`: check `task.kind === 'collection'` before reading `task.collection` and `task.id`.

## Imports

From the package root:

| 1.0 name | 2.0 |
| --- | --- |
| `documentLevel`, `collectionLevel`, `fieldLevel`, `TranslationLevel` | `documentTranslation`, `fieldTranslation`, `translateDocumentControl`, `bulkTranslationDashboard`, `translationStatusColumn` |
| `openAIComplete` | `askOpenAI` |
| `CompletionFn` | `AskModel` |
| `CompletionRequest` | `ModelRequest` |
| `OpenAISamplingParams` | `OpenAIParams` |
| `JsonSchemaObject` | `ModelRequest['responseSchema']` |
| `TranslationProviderError` and its five subclasses | Removed. Read `code` on the error. |
| `TranslationFailureCode` | `@focus-reactive/payload-plugin-translator/provider` |
| `TranslationInput`, `TranslationOutput` | `@focus-reactive/payload-plugin-translator/provider` |
| `RequestScope` | `@focus-reactive/payload-plugin-translator/runner` |
| `Requester`, `TaskFilter`, `toTaskFilter` | Removed. |
| `FieldTranslationConfig` | Removed. Write `{ exclude: true }` in the call. |
| `AutoTranslateStrategy` | Removed. |
| `TargetSelectionMode` | Removed. |
| `TranslationProvenanceRecord` | Removed. Use the type Payload generates for `translator-provenance` in your `payload-types.ts`. |
| `DryRunConfig`, `OpenAIProviderConfig` | Removed. |
| `createTranslatePlugin`, `TranslateCollectionPluginConfig` | `translatorPlugin`, `TranslatorPluginConfig` |
| `translateKitField`, `TranslateKitFieldConfig` | `withFieldTranslation` |
| `createOpenAIProvider`, `OpenAITranslationProvider` | `createTranslationProvider` with `askOpenAI` |

New at the root: `OPENAI_CALL_BUDGET`, `TranslatorAccess`, `TranslatorGate` and `TranslatorChannel`. Unchanged: `translatorPlugin`, `TranslatorPluginConfig`, `createTranslationProvider`, `TranslationProviderConfig`, `SystemPromptBuilder`, `OpenAIClientShape`, `OpenAIStructuredOutput`, `TranslationProvider`, `createPayloadJobsRunner`, `createSyncRunner`, `TaskRunnerProvider`, `PayloadJobsRunnerOptions`, `withFieldTranslation`, `withAutoTranslate`, `AutoTranslateConfig` and `TranslationLifecycleCallbacks`. Changed shape: `SystemPromptContext` and `TranslationTask`, whose document is now a union on `kind` (see [Translation provider](#translation-provider) and [Lifecycle callbacks](#lifecycle-callbacks)).

1.0 also resolved any file under `client/*`. 2.0 resolves only the admin component paths the plugin registers itself, so a deep import of anything else under `client/` fails. The new entry points are `/provider`, `/runner` and `/testing`. See [the-entry-points-are-named-by-who-reads-them](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#the-entry-points-are-named-by-who-reads-them) and [Entry points](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/API.md#entry-points).

## Database, migrations and the import map

After you change the config, regenerate the import map and, on SQL, create and run a migration:

```bash
npx payload generate:importmap
npx payload migrate:create && npx payload migrate
```

- **Import map.** The admin component paths changed. Commit the regenerated `importMap.js`. [two-admin-component-paths-change](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/DEPRECATIONS.md#two-admin-component-paths-change)
- **`translator-runs`.** A new collection, always added: the plugin's record of every run. Rename it with `runs: { slug }` only if the slug collides with one of yours.
- **`translator-provenance`.** The plugin no longer declares `dismissedFingerprint`, so the migration drops that column. Copy what you want to keep first, as [Before you upgrade](#before-you-upgrade) says.
- **`translatorKitSource`.** A hidden column on every row of a localized array or blocks list, new in 2.0. A field of yours with that name stops the plugin at startup.
- **MCP API keys.** If you used `@payloadcms/plugin-mcp`, 2.0 registers no translator tools. Read the migration Payload generates for columns it drops from `payload-mcp-api-keys` before you run it.

MongoDB needs no migration.

## Removed features

- **MCP tools.** The ten `translator_*` tools, the `translator` skill and the `mcp` grants are gone. An agent can no longer translate through the MCP server.
- **The capabilities route.** `GET /api/translator/capabilities` is gone with the guard.
- **Admin choices.** The source-locale select, the "Update mode" strategy select, single or multi target selection, and the "publish on translation" checkbox are gone from the admin. The document control is now a side panel with one row per target locale.

## Behaviour you will notice

- **Rich text keeps its formatting on the right word.** Each paragraph travels whole with its formatting marked, so the translation can reorder words. 1.0 did this only with `experimental.inlineMarks`.
- **Some locales read as out of date once.** A rich text holding an embedded block now includes the block's text in what it compares, so such a field reads as out of date one time after the upgrade.
- **Controls follow rights.** The field control needs `translate`; Run now, Retry and Cancel on someone else's run need `manageJobs`. Without the right they are not drawn.
- **Blocks inside rich text are translated.** 1.0 skipped the text of a block embedded in a rich-text field. 2.0 translates it when it knows the block: from `buildConfig({ blocks })`, or from the `embeds` option for a block declared inside an editor's own config.
