# Bulk panel retries every failed translation of the collection

Date: 2026-12-14. Status: research — task definition.

Source: 2026-12-14-bulk-retry-failed.source.local.md

## Problem statement

When many translations of a collection fail (for example a bulk run that hit a provider rate limit), the
editor can retry them only one document at a time: Retry exists only in the document panel. The
collection bulk panel has no notion of a failed run at all. The editor needs one action in the bulk
panel that retries every failed translation of the collection, with the same meaning as the document
panel's Retry.

## Requirements

- R1 (in) The collection bulk panel has a button that retries all failed translations.
- R2 (in) A bulk retry means the same as the document panel's Retry: it retries each document's newest run, and only the locales that run did not deliver. Locales the run already delivered are not translated again, and the run keeps its stored settings (source locale, filters, lists, publish flag).
- R3 (in) The scope is every document of the collection whose newest run failed, not only the ticked documents and not only the current list page.
- R4 (in) [inferred] The button shows how many documents it will retry, and it is not shown when there are none — rests on: the "Cancel queued" toolbar button (`CancelQueued.tsx:92-149`) hides itself when nothing is live and names its count; the document bar's Retry names its count (`failedRunText.ts:8-10`).
- R5 (in) [inferred] A failure that a later run of the same document has replaced is not retried — rests on: `GET /collection/:slug` (`get-collection-status/handler.ts:38-62`) returns superseded failures, while the list and document reads drop them (`_lib/stateReads.ts:31-57`); retrying a superseded run would overwrite newer work.
- R6 (in) [inferred] A run is retried only if the editor could retry it from its document panel: the editor holds the bulk-translate right, may update the document, and is the run's requester or holds `manageJobs`. Runs the editor may not retry are skipped and counted in the answer — rests on: `authorisedToStart.ts:12-23` gates the document Retry; `translateInBulk` gates every collection-wide action (`enqueue-translation/route.ts:37-50`, cancel).
- R7 (in) [inferred] A document with a live (queued or running) run is skipped — rests on: the 2026-11-24 decision not to offer retry beside a live sibling run (`2026-11-24-a-failure-is-visible-and-has-a-way-out.task.md:86-116`).
- R8 (in) [inferred] The bulk retry puts the runs back on the queue and does not execute them inside the HTTP request, so the queue's own limits (autorun limit, one translation at a time) pace the provider calls — rests on: the document route runs the job inline (`PayloadJobsTaskRunner.ts:150-174`), which for N runs would hold the request open, and under `oneAtATime` every call after the first answers `already_running`.
- R9 (in) [inferred] After the action the panel tells the editor how many runs were put back, and how many were skipped and why (no right, live run, no longer retryable) — rests on: Cancel queued reports refused counts (`CancelViewStep.tsx:75-90`); the document route has a "can no longer be retried" answer (`run-translation/handler.ts:33`).
- R10 (in) [inferred] The README access table and the scenarios describe the bulk retry — rests on: the repo rule that behaviour visible to a host project updates the package README in the same change; `README.md:115-124` names what `translateInBulk` allows.
- R11 (out) [inferred] Retrying one locale on its own; Retry stays per run, as in the document panel — rests on: there is no per-locale retry today (`types/wire/RunState.ts:5`).
- R12 (out) [inferred] Retrying failures older than the failed window (`failedWindowMs`, default 3 days) — rests on: no read shows them as failed after the window (`_lib/stateReads.ts:31`).
- R13 (out) [inferred] A failed-runs filter or a failed status on the panel's document rows — rests on: the request asks only for the button; the rows know only live or unavailable (`DocumentRows.types.ts:4`).

## Codebase map

All paths under `packages/payload-plugin-translator/src/` unless they start with `apps/` or `docs/`.

**Bulk panel (client)**

- Mount: `composition/components/bulkTranslationDashboard.ts` → `client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server.tsx` → `BulkTranslationDashboard.tsx:17` → `BulkPanelHost.tsx:31`.
- Toolbar: `BulkPanelHost.tsx:53-62` — `CancelQueued` (when `abilities.cancel`) and `PanelToggle` (when `abilities.translate`). The new button sits here.
- Drawer: `CollectionPanel.tsx:30-97`; bar `CollectionRunBar.tsx:16-68` (`Translate · N`, Rebuild behind the menu), wiring `useCollectionRunBar.ts:29-75`, body `useCollectionBatch.ts:38-81`, send `useQueueSelection.ts:19-40` → `POST /enqueue-list`.
- Template for a collection-wide action: `CancelQueued.tsx:92-149`, `CancelViewStep.tsx:40-81` (hidden when nothing to act on, count in the label, refused counts).
- Failed runs already reach the client and are dropped: `useCollectionLiveDocuments` (`entities/translation/queries/useCollectionLiveDocuments.ts:9-19`) reads `GET /collection/:slug`, whose answer carries `failed` entries (`types/wire/CollectionStatus.ts:3-16`), but `model/collectionStatus.ts:7-14` keeps only live ids. Query key `translationKeys.collection(slug)`.
- List chip already shows failed per document: `entities/translation/model/listChip.ts:6-30`.

**Document Retry (prior behaviour to match)**

- Client: `client/features/run-bar/ui/FailedControls.tsx:29-63`, `useRunCommands.ts:74,111-112`, mutation `entities/translation/mutations/useRunDocumentTranslation.ts:9-17`; text `entities/translation/model/failedRunText.ts:8-10`.
- Server: `POST /run/:collection_slug/:collection_id` (`types/wire/endpoints.ts:15`), `server/features/run-translation/{route,handler}.ts`; `startNewestRun` (`handler.ts:79-109`) → `newestRun` → `authorisedToStart` → `runner.run(handle)`.
- Runner: `server/modules/task-runner/payload-jobs-runner/PayloadJobsTaskRunner.ts:150-174` — `clearPickerBlockers` (`:195-203`) reopens the job, then `payload.jobs.run` inline. The run record reopens on start (`RunRecordStore.interface.ts:22-27`). Route registered only with the `run` capability (`createTranslationRoutes.ts:62-68`); the sync runner has none.

**Finding the failed runs**

- `server/modules/runs/RunRecord.collection.ts:14-48` — one row per (handle, targetLng), with `collectionSlug`, `collectionId`, `outcome`, `settledAt`; index (collectionSlug, collectionId).
- `RunRecord.store.ts`: `findRecentlyFailedInCollection` (`:182-193`, failed only, not abandoned), `findLiveOrUndeliveredSince` (`:195-218`), `findLiveInCollection` (`:162`); every read capped at 500 rows (`:22`, `rows()` `:262-273`), no paging.
- Reduction to each document's newest run: `modules/runs/newestRun.ts:3-9`, `runStateOf.ts:77` (`documentRunStatusOf`), `server/features/_lib/stateReads.ts:32-57`.
- Limits: `maxDocumentsPerRequest` default 500 (`settings.ts:40`, `_lib/tooManyDocuments.ts`); `failedWindowMs` default 3 days (`settings.ts:23`).

**Queue and pacing**

- Autorun `{cron: '* * * * *', limit: 50}` (`payload-jobs-runner/config.ts:6-23`); job attempts 3 (`PayloadJobsRunnerProvider.ts:47-48`); `providerCallConcurrency` 4 per run.
- `oneAtATime` (uncommitted, this branch): `payload-jobs-runner/model/oneAtATime.ts`, plan `2026-12-14-one-translation-at-a-time.md`.
- Provider failure work in progress (`2026-12-14-provider-failures-say-what-happened.design.md`): D4 reopens a job stopped with `JobCancelledError` by a second write (`reopenJob`). A bulk retry must reopen the same way, or futile-stopped runs stay stopped.

**Tests**

- Panel: `client/widgets/bulk-translation-dashboard/ui/__tests__/` (`bulkPanel.bar.test.tsx`, fixture `bulkWorld.fixture.tsx`); stub HTTP world `client/entities/translation/__tests__/stub-world/http/createStubRoutes.ts`.
- Server templates: `server/features/cancel/__tests__/{handler,handler.access,handler.wholeCollectionRight,route}.test.ts`, `server/features/run-translation/__tests__/`.
- Route guards: `server/modules/plugin-config/__tests__/builtInRoutes.pin.test.ts`, `server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts`.
- Integration: `apps/dev/src/integration/translator/retry-after-a-final-failure.int.test.ts`, `list-state-after-a-failure.int.test.ts`.

**Docs**

- `README.md:18`, `:115-124`; `docs/API.md:11`; `docs/CONFIGURATION.md:24` (`failedWindowMs` already says "how far back the collection dashboard counts failures"); `docs/UPGRADING.md:376`; `scenarios/retry-a-failed-run.md`, `scenarios/README.md`.

**Prior art**

- No bulk retry decided or tried before. `2026-12-07-cancel-queued-follows-translate.{design,task}.md` is the pattern for a collection-wide action; `2026-11-24-a-failure-is-visible-and-has-a-way-out.task.md` decided that Retry keeps the handle and reopens the record.

## External dependencies

| System | Capability needed | Evidence |
|---|---|---|
| Payload Jobs 3.90.1 | reopen a finished-with-error job so autorun picks it up | the plugin already does it for one job: `PayloadJobsTaskRunner.ts:195-203` (`clearPickerBlockers`) |

## Acceptance criteria (draft)

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1, R4 | Given a collection with 3 documents whose newest run failed, the bulk panel toolbar shows a retry button naming 3; with none failed, no button is shown | component test on the panel toolbar with the stub world |
| AC2 | R2 | Given a failed run that delivered `de` and failed `fr`, after the bulk retry only `fr` is translated, and the run keeps its handle and stored filters | integration test in apps/dev with a stub provider counting calls |
| AC3 | R3 | Failed documents not ticked and not on the current list page are retried too | integration test with failures across two list pages and nothing ticked |
| AC4 | R5 | A document whose failed run was followed by a delivered run is not retried | server handler test |
| AC5 | R6 | Negative path: a run requested by another user, for an editor without `manageJobs`, is not retried and is counted as skipped; a caller without the bulk-translate right gets 403 | handler access test, route guard test |
| AC6 | R7 | A document with a queued or running run is skipped and counted | handler test |
| AC7 | R8 | The retry answers before any provider call is made; the runs are then run by the queue | integration test: provider call count is 0 when the request returns, and later equals the expected count after the queue drains |
| AC8 | R9 | After the retry the panel shows "N put back", and the skipped count with its reason when any were skipped | component test |
| AC9 | R2 | A run stopped as futile (provider failures D4) is reopened by the bulk retry and runs | integration test, once that work lands |
| AC10 | R10 | README access table names retrying under `translateInBulk`; a new scenario file and its row in `scenarios/README.md` exist | review of the diff |

## Non-functional scan

- **Performance** — relevant. N reopened runs drain through autorun (50 per tick) and can burst the provider; `oneAtATime` exists for that. Server reads are capped at 500 rows.
- **Security / access** — relevant, central: a collection-wide write action, per-run requester rule (R6).
- **Accessibility** — relevant, low: a toolbar button and a confirm step follow the `payload-plugin-ui` rules like Cancel queued.
- **i18n** — N/A: admin texts are English only.
- **Observability** — relevant, low: each reopened run is logged by the existing attempt log (provider failures R7).

## Decisions by the owner

- 2026-12-14 — decided by the owner: each failed run is put back on the queue as the same run, as the document Retry does (option (a)); only its undelivered locales are translated and its settings are kept. On a host with autorun off the runs wait for the host's own queue driver.
- 2026-12-14 — decided by the owner: the button always retries the whole collection, whatever is ticked, because the request is for every failed translation of the collection.
- 2026-12-14 — decided by the owner: a run with only abandoned locales counts as failed and is retried, so the button agrees with the list chip and the document Retry.
- 2026-12-14 — decided by the owner: this work writes `store/reopenJob.ts` from `main`; the provider-failures work adopts it instead of writing its own.

## Open questions

1. **What a bulk retry does to the runs** *[resolved]* — (a) reopen each failed run, as the document Retry does, and leave it to the queue; (b) start fresh runs through the bulk translate route for the failed documents. Matters because: (a) keeps "only the undelivered locales" and the run's settings, but on a host with autorun off nothing runs until its own driver does; (b) is simpler but translates with the current settings and drops the run's handle. Recommended: (a).
2. **Ticked documents** *[resolved]* — when the editor has ticked documents, does the button still retry the whole collection, or only the ticked failed ones (as Cancel queued does)? Matters because: the request says "all in this collection", while Cancel queued narrows to the ticked rows. Recommended: always the whole collection.
3. **Confirm step** *[non-blocking]* — a confirm dialog before retrying ("Retry 37 failed translations?"). Recommended: yes, like Rebuild and Cancel.
4. **Failures a retry cannot fix** *[non-blocking]* — a rejected key or an unavailable model will fail again unless the host fixed it. Recommended: retry them too; the editor presses the button after the fix.
5. **More than 500 failed documents** *[non-blocking]* — reads stop at 500 rows. Recommended: retry the first 500 and say how many remain.
6. **Abandoned runs** *[resolved]* — a run whose outcome is only `abandoned` (never `failed`) shows as failed in the list chip. Recommended: count it as failed, the same as the document panel's Retry.

Restate check: "failed translation" means a document whose newest run ended failed inside the failed window, not every failed run row. "Retry" means put the same run back on the queue, not start a new translation.

## Risks and constraints

- The provider-failures work (D4 `reopenJob`) changes how a stopped job is reopened; the bulk retry must use the same reopen path.
- The run route's handler is single-document; the bulk route must not copy its access rule but call the same `authorisedToStart`.
- A new route has to pass `everyRegisteredRouteIsGuarded` and be pinned in `builtInRoutes.pin.test.ts`.

## Readiness

- Unresolved `[blocking]` questions: 0
- IN requirements with no acceptance criterion: 0

## Suggested next step

Ready for `/sp-architect`: a new collection-wide route, reopening many jobs at once next to `oneAtATime` and the futile-stop work. Likely vectors: `concurrency` (reopening many jobs, live-run races, queue pacing), `security` (per-run rights in a collection-wide action), `ui-state` (count, confirm, result in the panel).

Next: sp-architect
