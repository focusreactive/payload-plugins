# HTTP routes and entry points

## HTTP routes

Mounted under your API route plus `basePath` (`/api/translator/...` by default), each behind its right (see [Access control](../README.md#access-control)). Routes not listed here serve the admin and may change in any release.

| Method | Path | Use |
| --- | --- | --- |
| `POST` | `/enqueue` | Translate one document. |
| `POST` | `/enqueue-list` | Translate a list of documents. |
| `POST` | `/run/:collection_slug/:collection_id` | Run a document's queued translation now. Payload Jobs runner only. |
| `POST` | `/field` | Translate one field and get the value back. With `fieldTranslation()` only. |
| `POST` | `/global/:global_slug/enqueue` | Translate a global. Same body as `/enqueue` without `collection_slug` and `collection_id`. |
| `POST` | `/global/:global_slug/run` | Run a global's queued translation now. Payload Jobs runner only. |
| `POST` | `/global/:global_slug/field` | Translate one field of a global. |

The global routes are registered only when `globals` is not empty; their answer has `refused: true` or `busy: true` instead of id lists.

Field names in bodies are snake_case. Both enqueue routes take:

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `collection_slug` | `string` | | **Required.** |
| `collection_id` | `id[]` | | **Required.** Exactly one on `/enqueue`. |
| `target_lng` | `locale \| locale[]` | | **Required.** |
| `publish_on_translation` | `boolean` | `false` | Publish the target locale after writing it. Asks the `publish` right. |
| `filters` | `filter[]` | | Narrow what the run translates; the run takes the leaves every filter accepts. |
| `rebuild` | `boolean` | `false` | Translate the whole document anew from the source. Cannot be sent with any field that narrows the run. |
| `unlinked_lists` | `'skip' \| 'append' \| 'replace' \| 'rebuild'` | `'skip'` | What to do with an array or blocks list whose rows no longer match the source's. |

A filter is `{ kind: 'rule', name: 'stale' }`, which takes only the leaves whose source moved, or `{ kind: 'leaves', addresses: ['title'] }`, which names leaves and is accepted on `/enqueue` only. A rule nothing answers to fails the run rather than translating everything.

`/enqueue` also takes `unlinked_list_answers`, an answer per list address, and `locale_scopes`, an object keyed by target locale whose entries are `{ filters?, unlinked_list_answers? }`, so one run gives each locale its own scope. `locale_scopes` cannot be sent with the top-level `filters` or `unlinked_list_answers`. `/enqueue-list` takes `select_all` and refuses both.

A body must be JSON and must declare no more than 64 KB: another content type is refused with `415`, a larger declared length with `413`. A request that would queue more than `maxDocumentsPerRequest` documents is refused with `400` and nothing is queued; `select_all` is counted after it is resolved to ids.

The enqueue routes answer `{ data: { success, queued, refused?, busy?, assignments? } }`.

`/field` takes `{ collection_slug, doc_id, field_path, target_lng }`, the global variant `{ field_path, target_lng }`; `source_lng` is optional and must be the default locale. It answers `{ data: { status: 'translated', value } }` or `{ data: { status: 'noop', notice } }`.

## Entry points

| Import from | For | Holds |
| --- | --- | --- |
| `@focus-reactive/payload-plugin-translator` | a project using the plugin | the plugin, its modules and components, `withFieldTranslation`, `withAutoTranslate`, the access types, `createTranslationProvider`, `askOpenAI`, `OPENAI_CALL_BUDGET`, the runners |
| `…/provider` | a provider written by hand | `TranslationRequest`, `TranslationInput`, `TranslationOutput`, `TranslationFailureCode`, `encodeSegments`, `decodeSegments`, `canEncodeSegments` |
| `…/runner` | a task runner written by hand | `TaskRunner`, `TaskRunnerContext`, `RunnerCapabilities`, `RequestScope` and the shapes of the work a runner receives |
| `…/testing` | tests of your own runner or call budget | `assertTaskRunnerContract`, `assertCallBudgetIsHonest`; needs `vitest` (optional peer) |
