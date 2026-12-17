## Architecture Design — the bulk panel puts every failed translation of the collection back on the queue

Date: 2026-12-14, revised 2026-12-15 after the seam trace. Status: steps 1 and 2 built; steps 3 to 5 superseded on 2026-12-15 by `2026-12-15-bulk-retry-failed-server.design.md`.

### The ask (ground truth)

The collection bulk panel gets one button that puts every failed translation of the collection back on the queue. It means the same as the document panel's Retry: the same run, only the locales it did not deliver, its stored settings kept. The work is not executed inside the HTTP request, and the button always acts on the whole collection.

Constraints that shaped it:

- Payload Jobs has no compare-and-set. A Local API update writes back the whole row it read. `db.updateMany` and `db.updateJobs` on SQL adapters select the ids first, then update each row by id (`@payloadcms/drizzle/dist/updateMany.js:21-69`, `updateJobs.js:42-77`).
- The `TaskRunner` port is public through `/testing`.
- `reopenJob` is designed by the provider-failures work (its D4) and is not written yet. Decided by the owner on 2026-12-14: this work writes it, from `main`, to that D4's contract; the provider-failures work adopts it in its own build step that replaces `clearPickerBlockers`.
- Three files may not grow: `PayloadJobsTaskRunner.ts`, `PayloadJobsRunnerProvider.ts` and `testing/TaskRunner.invariants.ts`. `RunRecord.store.ts` is close to the 80-statement ceiling.

Requirements: 2026-12-14-bulk-retry-failed.md

**Vectors:** structure + concurrency + security (leading: concurrency).

- concurrency: many jobs are reopened at once, while autorun, the document Retry and other editors can write the same job rows and run records.
- security: a write action across a whole collection, with a per-run rule for whose run it is.

**This revision.** The seam trace (`2026-12-14-bulk-retry-failed.seam-trace.md`) reopened D2, D3 and D4. D1, D5 and D6 stand unchanged. The revision answers:

- Finding 1 (a late requeue brings back an abandoned sibling of a run that has just failed again): D2.
- Finding 2 (the plan's verdict is not checked again at write time; T3 and R2): D3 for T3, D2 for R2.
- Finding 3 (the discovery read is crowded out before the rule and the access check run): D4.
- Findings 4 to 7 (contract notes): answered under "Seam-trace findings" below.

Two questions the seam trace left open, answered from the code:

- **The second write of `reopenJob` carries the same guard as the first.** The provider-failures contract writes it unguarded. Between the two writes the job still reads `hasError: true` (the `payload-jobs` beforeChange hook, `payload/dist/queues/config/collection.js:258-266`), and neither the picker nor `run()` claims such a job: `run()` calls `payload.jobs.run({ where: { id } })` (`PayloadJobsTaskRunner.ts:163-167`), which goes through the picker's filter `hasError ≠ true, processing = false` (`runJobs/index.js:24-54`, `:159-172`). The claim by id with no filter (`runJobs/index.js:128-144`) is reached only through `payload.jobs.runByID`, which the plugin does not call. What can move the job between our two writes is `run()`'s own unguarded `clearPickerBlockers`, which is then followed by its claim. An unguarded second write would write `processing: false` over that claim. So on the bulk path both writes are guarded.
- **Auto-translate-on-save runs always carry a requester.** `tasksForTheSaver.ts:32-36` skips a save that carries no user, or a user the project cannot name, so no run without a requester is queued from a save. A run without a requester is refused by `authorisedToStart` (`authorisedToStart.ts:12-23`) for everyone, the same as for the document Retry.

### Decision points

- D1 [load-bearing] How the runner puts a run back on the queue without running it: port method, capability, per-run answer (axis: abstractions · irreversible)
- D2 [load-bearing] Whether the run record is written back to queued, by whom, in which order, under which guard, and how the whole run is kept consistent (axis: writers-ordering · reversible) — reopened by findings 1 and 2
- D3 [load-bearing] The plan's verdict checked again at write time, and the reopen racing a claim: mechanism, window, the loser's outcome (axis: atomicity · reversible) — reopened by finding 2
- D4 [load-bearing] Which runs are retryable, how discovery reaches them past rows it rejects, and how the button's count comes from the same computation (axis: dataflow-state · reversible) — reopened by finding 3
- D5 [load-bearing] Authorization: route right, per-run rule, what the answer reveals (axis: authz-placement · reversible)
- D6 [minor] Caps, chunking and the answer's shape (axis: contention-cost · reversible)

### How it lands on the system

**Reused:**

- Run reads and rules from `server/modules/runs`: `findByDocument`, `newestRun`, `reportedRuns`, `documentRunStatusOf`, `assignmentsFromRows`, and the store's `writeColumns` and `rows()`.
- `server/shared/access/authorisedToStart.ts`, which is the document Retry's rule.
- `visibleIds`.
- The Cancel feature as the template for a collection-wide action, on the server and in the client (`CancelQueued`, `ConfirmDialog`).
- `GET /collection/:slug`, which is already polled.
- The `ENQUEUE_CONCURRENCY` precedent.

**New:** `store/reopenJob.ts` (sanctioned, written by this work), `store/findOwnJobs.ts`, `reopenJobs.ts`, `model/reopenVerdict.ts`, `modules/runs/{retryableRuns, retryableOutcomes, progressColumns}.ts`, `features/_lib/retryableForCaller.ts`, `features/retry-failed/**`.

**Touched:**

- `server/modules/task-runner/{TaskRunner.interface.ts, RunnerCapabilities.ts, types.ts}`
- `payload-jobs-runner/` (new files; the runner class only delegates)
- `server/modules/runs/{RunRecordStore.interface.ts, RunRecord.store.ts}`, with the row mapping (`toRecord`, `text`, `moment`) moved to a sibling file first, because the store is near the statement ceiling
- `server/features/{retry-failed (new), get-collection-status, _lib, createTranslationRoutes.ts}`
- `types/wire/{endpoints, CollectionStatus, RetryFailed (new), deriveAbilities, TranslateKitConfig}`
- `client/entities/translation`
- `client/widgets/bulk-translation-dashboard/ui`
- `src/testing`

**Fit:**

- A new server feature `retry-failed`.
- A shared plan in `features/_lib`, because two features need one computation.
- A new optional port method next to `stop` and `run`.
- A widget button next to Cancel queued.

### The design

- **Abstractions:**
  - **`TaskRunner.reopen?(handles: AuthorisedHandle[]): Promise<ReopenAnswer[]>`** and **`RunnerCapabilities.reopen?`** (D1, unchanged).
    - It puts runs back on the queue and never executes them.
    - It gives one answer per handle: `reopened | already_open | already_running | already_completed | not_found | still_stopped | error`.
    - It never writes a job it saw open or processing. A claim that has gone stale counts as `already_running`, so taking it over stays with `run()`.
    - It accepts only `AuthorisedHandle`.
  - **`reopenJob`** (sanctioned, `payload-jobs-runner/store/reopenJob.ts`) gains an optional `onlyIfStopped` guard.
    - With it, **both** writes carry `where { id, hasError: true, processing: false }`.
    - A guarded write that matches nothing gets the job read once more and classified again (`already_open`, `already_running`, `gone`). There is never a third write.
    - It answers `reopened` only when our write matched and the returned row reads `hasError: false`.
    - Callers: `reopenJobs` (guarded), and `run()` (unguarded, as provider-failures D4 decided) once the provider-failures work switches it from `clearPickerBlockers`.
  - **`RunRecordStore`** (an existing internal port, not exported) gains three members:
    - `findByDocuments(slug, ids)`: every row of the named documents.
    - `findRetryCandidates(slug, since, page) → { rows, hasNextPage }`: `collectionSlug`, `outcome in RETRYABLE_OUTCOMES`, `settledAt > since`, sorted `-settledAt` (indexed), 500 rows per page.
    - `recordRequeued(handle, bound) → RunRecordKey[]`: one run per call, `returning` on, so it reports which rows matched. Where: `outcome in RETRYABLE_OUTCOMES AND handle = h AND settledAt <= bound`. Data: `clearedByRequeue`.
  - **`modules/runs/retryableOutcomes.ts`** is the one owner of "outcomes a retry reopens". It is an exhaustive `Record<RunOutcome, boolean>`, so a new outcome does not compile until someone decides it; the list `RETRYABLE_OUTCOMES` is derived from it. Readers: `retryableRuns`, `findRetryCandidates`, `recordRequeued` and the existing `findLiveOrUndeliveredSince`.
  - **`modules/runs/progressColumns.ts`** is the one owner of the progress columns.
    - `clearedByRestart` = `settledAt`, `outcome`, `error`, plus `failure` once provider-failures adds it.
    - `clearedByRequeue` = `clearedByRestart` + `startedAt` + `attempts`. It replaces today's `noProgressYet`.
    - `recordStarted` spreads `clearedByRestart`; `recordQueued` and `recordRequeued` spread `clearedByRequeue`.
  - **`features/_lib/retryableForCaller.ts`** computes `{ toReopen: {handle, bound}[], skipped, more }` by paged discovery (D4). Two callers: `get-collection-status/handler.ts` and `retry-failed/handler.ts`. Invariant: the count and the action come from one computation with one budget.
  - **`modules/runs/retryableRuns.ts`** is a pure rule. It decides per document and returns `{ handle, bound }`:
    - It takes `newestRun` over all rows, cancelled ones included, as the document Retry does.
    - Retryable when the newest run has no live row, no cancelled row, at least one `failed` or `abandoned` row, and settled inside `failedWindowMs`.
    - `bound` is the maximum `settledAt` over the run's failed and abandoned rows.
    - Two callers: the plan and the per-chunk recheck.
  - **`features/retry-failed/model/putBackChunk.ts`** runs one chunk: recheck, reopen, requeue each handle, verify, at most one heal per handle. A pure **`model/chunkVerdict.ts`** holds the verdict per handle. Both are splits forced by the file-size ceiling, not seams.
  - **`model/reopenVerdict.ts`** (pure) classifies a job as not found, completed, processing (stale or not), open, or stopped.
- **Dependency direction:**
  - Client: `widgets/bulk-translation-dashboard/ui` → `entities/translation` (api, mutations, model) → `client/shared/api` → `types/wire`.
  - Server: `features/retry-failed` and `features/get-collection-status` → `features/_lib/retryableForCaller` → `modules/runs`, `modules/task-runner` (port only), `shared/access` → `core`.
  - `features/retry-failed` → `modules/runs` and the `modules/task-runner` port. The verify step uses only the port (`reopen`) and the store; the feature never reads job rows.
  - In the runner: `payload-jobs-runner/reopenJobs.ts` (module root) → `model/reopenVerdict.ts` → `store/{reopenJob, findOwnJobs}.ts`.
  - No feature imports another feature, no cycle, every edge points down (ST2, ST3).
- **Placement:**
  - **Route:** `server/features/retry-failed/{route,handler,index}.ts` and `model/{putBackChunk, chunkVerdict}.ts`. A `POST` on `ENDPOINTS.retryFailed`, carrying `:collection_slug` only. It is registered in `createTranslationRoutes.ts` only when the runner declares `reopen`.
  - **Plan:** `server/features/_lib/retryableForCaller.ts`.
  - **Rule and lists:** `server/modules/runs/{retryableRuns, retryableOutcomes, progressColumns}.ts`.
  - **Store:** `RunRecordStore.interface.ts`, `RunRecord.store.ts` (row mapping moved to a sibling file first), and the stub stores in tests.
  - **Port:** `server/modules/task-runner/{TaskRunner.interface.ts, RunnerCapabilities.ts, types.ts}`, with `@since` the next minor.
  - **Contract checks:** a new `src/testing/reopen.invariants.ts`, called from `assertTaskRunnerContract` when `capabilities.reopen` is declared.
  - **Payload implementation:** `payload-jobs-runner/reopenJobs.ts`. It finds jobs in chunks of 100 handles, reopens at concurrency 10, and turns a throw on one handle into `error`, which it logs.
  - **Room in the runner class:**
    - `findRawJobs`/`ownJobs` move to `store/findOwnJobs.ts`.
    - The `reclaimStaleJobs` body moves to `store/`.
    - `PayloadJobsTaskRunner.reopen` becomes a one-statement call into `reopenJobs`.
    - The provider adds `reopen: true` to its capabilities literal. The sync runner declares nothing.
  - **Wire:**
    - `types/wire/endpoints.ts`: the key `retryFailed`.
    - `types/wire/RetryFailed.ts`: the answer.
    - `CollectionStatus.retry?: { documents: number; more: boolean }`.
    - `deriveAbilities`: `retryFailed`.
  - **Client:**
    - `entities/translation`: `TranslationRepository.retryFailed`, `HttpTranslationRepository`, a selector `retryOf`, and the mutation `useRetryFailedTranslations`, which invalidates `translationKeys.collection(slug)` and the list and document keys.
    - The stub route in `createStubRoutes.ts`.
    - `widgets/bulk-translation-dashboard/ui/{RetryFailed.tsx, RetryFailedStep.tsx}`, mounted in `BulkPanelHost.tsx` next to `CancelQueued` when `abilities.retryFailed && retry.documents > 0`, with a `ConfirmDialog`.
- **Data flow & ownership:**
  - The run record is the single authority for whether a run is live. Admission (`liveRunsOf`/`admitWork`, also used by auto-translate on save), Cancel queued, the panels, the list chip and the count all read it (ST4).
  - The job row belongs to Payload. The plugin writes only the picker's flags, through `reopenJob`.
  - The count is derived from the record on each status read. Nothing is stored.
  - The record decides whether a run is eligible, at the recheck. The job's answer decides whether the record is written (`reopened` or `already_open`). The verify step settles any disagreement, and it only moves state forward: job open, rows queued. It never writes a settlement.
  - One click runs in this order:
    1. Plan (paged discovery, D4).
    2. Split `toReopen` into chunks of 25.
    3. For each chunk: recheck (`findByDocuments` + `retryableRuns`, fresh `bound`) → `runner.reopen(chunk)` → `recordRequeued(h, bound_h)` for each handle answered `reopened` or `already_open` → verify each handle, with at most one heal.
    4. Answer `{ put_back, skipped: { no_right, live, not_retryable, could_not }, more }`.
- **Concurrency:**
  - **Atomicity unit:**
    - **Job reopen.** One guarded Local API update by id, two for a job Payload marked cancelled; both guarded on `hasError: true, processing: false`.
    - **Requeue.** One `db.updateMany` per run, guarded per row by `outcome in RETRYABLE_OUTCOMES AND settledAt <= bound_h`, with `returning`. Per run rather than per chunk, so the gap between the adapter's select and its update covers only the 1 to 3 rows of one run.
    - **The run as a whole.** Payload cannot express "no other row of this run has moved" in one `where`. The route checks it right after the write, by comparing the rows that matched with every failed and abandoned row of the run seen at the recheck.
  - **Writers and ordering (CC3):**
    - **Job flags** are written by Payload's claim, `stop`, `reclaimStaleJobs`, `run()` (unguarded) and the bulk path (guarded). The bulk path writes only stopped → open.
    - **The record** keeps its life order: queue, start, settle, then requeue. The bulk path writes only settled-undelivered → queued. The workflow (`recordStarted`, then settle) and Cancel are the only writers that move rows toward settled or cancelled; a heal never writes a settlement.
    - **The order is job first, then record.** Writing the record first could leave a live row with a stopped job, which blocks the document until Cancel queued.
  - **Collision outcome:**
    - A losing reopener answers `already_open` or `already_running` and writes nothing (CC2).
    - A losing requeue matches nothing or part of the run. Verify then requeues with a fresh bound, or leaves the rows to a workflow that is already running; that workflow settles every row the requeue touched, because the give-up loop settles every locale not delivered in the job log (`stillOwed.ts`, `PayloadJobsRunnerProvider.ts:213-219`).
    - Repeating a click converges (CC4).
    - The residuals are named in D2 and D3.
- **Security:**
  - **The access decision.**
    - The route right is `TRANSLATE_IN_BULK`, checked by the route guard before the handler. It answers 401 with no user and 403 without the right.
    - Per run, `authorisedToStart` runs unchanged and is called only inside `retryableForCaller`. It requires that the run has a requester, that the caller is the requester or holds `manageJobs`, and that the caller may update the document (SC1, SC2). Discovery reads every editor's runs, so another editor's run reaches `authorisedToStart` and is counted in `no_right`.
    - Rights are checked on each request, not again for each chunk.
    - The status field `retry` is present only when the runner declares `reopen` and `mayTranslateInBulk(req)` passes. That check is the same `rightCheck(TRANSLATE_IN_BULK)` the route uses.
  - **Isolation.** The request carries only the slug, checked by `isCollectionAvailable`; it takes no id or handle. Documents the caller cannot read are dropped by `visibleIds` before counting (SC3).
  - **What leaves the server.** Counts and a boolean only; no ids, handles or error text (SC4).
  - **Attribution.** One `logger.info` per click, with the user id, the collection and the counts. Reopened runs execute as their recorded requester, as the document Retry already does (SC6).

### Requirement coverage

| R | Design element |
|---|---|
| R1 | `RetryFailed.tsx` in the bulk toolbar (`BulkPanelHost`), calling `POST /retry-failed/:collection_slug` |
| R2 | `reopen` keeps the handle, the stored input and the job log; delivered locales are restored from the log. `recordRequeued` touches only failed and abandoned rows. The rule takes `newestRun` over all rows. Futile-stopped jobs reopen through the two guarded writes of `reopenJob`. |
| R3 | The route takes only the slug. Paged discovery over the whole collection inside the window, past rows the rule or access check rejects. `more` when the cap or the budget stops it. |
| R4 | `CollectionStatus.retry.documents` comes from the same `retryableForCaller` with the same budget as the click. The button is hidden at 0. |
| R5 | `retryableRuns` at plan time, and again at the per-chunk recheck just before the write |
| R6 | The `TRANSLATE_IN_BULK` route right plus `authorisedToStart` per run. Refused runs are counted in `skipped.no_right`. |
| R7 | A live newest run, at plan time or at the recheck, or a processing job (`already_running`), is counted in `skipped.live` |
| R8 | `reopen` never executes. The queue (autorun limit, `oneAtATime`) paces the provider calls. With autorun off, runs wait for the host's own driver. |
| R9 | The answer `{ put_back, skipped: { no_right, live, not_retryable, could_not }, more }` and the result text "N put back on the queue". `put_back` counts handles whose final state after verify is consistent. |
| R10 | Proposed to the owner: the README access-table text, a new scenario file and its row in `scenarios/README.md` |

### Vector gates

- **structure:** no gate beyond ST1–ST6, re-checked over the merged design. One authority for liveness, one owner for each list, no cycle, no feature imports another, the verify step goes through the port and does not read job rows, and the store is split for the ceiling (ST6).
- **concurrency:** the ask is not defect-driven, but the seam trace's breaking traces are replayed:
  - **T2** (a fast re-failure with an abandoned sibling). Start: `de` delivered, `fr` failed at .100, `it` abandoned at .140.
    1. The recheck sets bound = .140, the maximum.
    2. The guarded reopen of J1 lands.
    3. A document Retry or an autorun tick claims J1. `fr` starts and fails again at .200. The give-up loop finds `it` already settled and leaves it.
    4. The requeue matches only `it`: a partial match.
    5. **Verify catches the partial match; the observed outcome is prevented here.** It re-reads the document (newest run R1, no other live run), calls `reopen([R1])` → `reopened`, and requeues with the fresh bound .200. End state: J1 open, R1 queued.
    - Cost: R1 runs once more. Residual: a crash between steps 4 and 5 leaves `it` live with J1 stopped; Cancel queued releases it.
  - **T3** (a new run admitted between the plan and the write).
    1. The plan, at 12:00:00, lists R1 for document A.
    2. Another editor's Translate · N admits R5 for A at :03.
    3. **Chunk 14's recheck at :05 sees R5 as newest and live and drops A as `live`; the observed outcome is prevented here.** Nothing is written for A.
    - Remaining window: from the recheck to that handle's requeue, about one chunk's reopen time (30–300 ms; the step 1 spike measures it). It is the same kind of window as admission's own unlocked read before write.
  - **R2** (two clickers and a fast re-failure).
    1. Clicker 2 rechecks with the old bound before clicker 1's retry fails again at .200.
    2. Clicker 2's guarded reopen finds J1 stopped → `reopened`. Its requeue matches nothing.
    3. **Clicker 2's verify sees no match, calls `reopen` → `already_open`, and requeues with the fresh bound .200; the observed outcome (job open, record failed) is prevented here.**
    - If clicker 2's recheck came after .200, it retries the run that failed again, which is a valid second retry.
- **security:** the wrong-caller gate.
  - (a) No session: 401 from the route guard. The status field is not computed.
  - (b) A valid user without the bulk right: 403, and no `retry` field. With the bulk right but neither the requester nor holding `manageJobs`, or without update rights on the document: the run is counted in `no_right` and nothing is written.
  - (c) Another tenant guessing an id: no id is accepted, and unreadable documents are dropped before counting.
  - (d) A right revoked a minute ago: every right is checked again on each request. A revocation inside one click (20 s at most) is not seen.

### Decisions (ADRs)

#### D1. Put a run back on the queue through a new optional batch port method `reopen`

- **Context:**
  - R8 forbids running jobs inside the request. `run()` runs them inline (`PayloadJobsTaskRunner.ts:150-174`), and under `oneAtATime` every call after the first answers `already_running`.
  - One click covers up to 500 runs.
  - The port is public through `/testing`, and capabilities are declared at config time.
- **Options considered:**
  - `run(handle, { execute: false })` (min-contention). A flag argument flips the method's purpose on a public port. A runner that ignores the argument would run 500 jobs inline. It also needs one job lookup per handle (CC5).
  - `reopen(handles[], { dryRun })` (strict-atomicity). The dry run serves only a count read from job state, which D2 and D4 reject, so it is surface with no caller (ST1).
  - `reopen(handles[])` (detect-and-recover).
- **Decision:**
  - `reopen(handles[])`, with strict-atomicity's per-handle `error` answer and its contract checks.
  - The answers mirror `RunResult`'s names.
  - It never executes, never writes a job it saw open or processing, and accepts only `AuthorisedHandle`.
  - Justified against: ST1 (an existing seam; `reopenJob` gains its second caller), ST5 (a batch, because one click is 500 runs and one lookup per 100 handles replaces 500), CC4 (a second call answers `already_open`) and SC1 (branded handles).
- **Consequences:**
  - A runner that declares `reopen` must honour "never executes".
  - The sync runner declares nothing, so the route is not registered and no button appears.
  - `ReopenAnswer` is exported from `src/index.ts` only if a scratch consumer fails to type-check without it.
- **Reversible:** no — removing a method or capability from the public port is a major release.
- **Guarded by:** the reopen contract checks in `src/testing/reopen.invariants.ts` and the type conformance test (step 3):
  - `src/testing/reopen.invariants.ts`, run by `assertTaskRunnerContract` when `reopen` is declared. It checks that the declared capability is implemented, an unknown handle answers `not_found`, the task handler is never called, and a second reopen does not answer `reopened`.
  - `TaskRunner.conformance.types.ts`.
  - Built in step 3.


#### D2. Job first, then record; requeue each run under a per-row bound, check the whole run by the rows that matched, and heal forward once

- **Context:**
  - The run record is the plugin's authority. Admission (`liveRunsOf`/`admitWork`, in `enqueue-translation/handler.ts:171-178` and `auto-translate/enqueueAfterSave.ts:86-101`), Cancel queued, the panels and the list chip read liveness from it.
  - `recordThenNotify.ts:73-74` refuses to settle a row that is already settled. So when a reopened run fails again at once, a sibling settled `abandoned` by an earlier attempt keeps its old `settledAt`, and a per-row bound lets a late requeue bring it back with no job to run it (seam-trace finding 1).
  - Payload cannot express a condition over all rows of a run in one `where`, and its `updateMany` selects the ids first and then updates each row.
  - The give-up loop sits in `PayloadJobsRunnerProvider.ts`, which has no room to grow.
- **Options considered:**
  - The first pass: one requeue per chunk, guarded per row by the `settledAt` read at plan time. Fails finding 1 and R2.
  - Requeue per row, then compare the rows that matched with the rows expected for the whole run, and heal forward with at most two retries (min-contention). Taken as the base.
  - A per-handle bound plus a closing re-read of the rows (strict-atomicity). Its mismatch test treats "all rows failed, job stopped" as a mismatch, although that state is consistent (our retry ran and failed fast), so it runs the job again for nothing; and it misses "all rows live, job stopped".
  - A verify read, then healing by settling our rows again through the unguarded `recordSettled` (detect-and-recover). Disqualified, CC1 and CC2: a row started in that gap is settled wrongly, and when its work lands the delivered report is refused (`recordThenNotify.ts:74`), so a delivered translation stays recorded as failed.
  - Record first, used as the gate for the job reopen, with a compensating write when the job cannot be opened. Rejected: its half state, live rows with a stopped job, blocks the document until Cancel queued, while the job-first half state (job open, record failed) heals at pickup; it needs a compensating write at every click for runs whose job is gone; and a document Retry between its requeue and its reopen still needs the same verify.
  - Make the give-up loop re-settle siblings that are already settled. Rejected: the file is frozen, and the refusal to settle a settled row protects a cancelled locale from being overwritten.
  - A run-level marker column. Rejected: a schema change, not needed.
- **Decision:**
  - Order per chunk: recheck (D3) → `reopen(chunk)` → for each handle answered `reopened` or `already_open`, `recordRequeued(h, bound_h)` with `returning`.
  - `bound_h` is the maximum `settledAt` over the run's failed and abandoned rows from the recheck read (finding 4).
  - Requeue per run, not per chunk.
  - When the rows that matched are not every failed and abandoned row of the run seen at the recheck, the run gets **one** heal:
    1. Re-read the document.
    2. Check the rule again: newest run is h, no live row of another run, no cancelled row in h.
    3. Call `reopen([h])`: `reopened` or `already_open` → requeue again with a fresh bound; `already_running` → done, because the workflow settles every owed row; anything else → `could_not`, with a warning log naming the document.
  - A second mismatch → `could_not`.
  - Justified against: CC1 (every write is checked again at write time against values just read, and the run-wide condition is checked by the rows that matched), CC2 and CC3 (only forward moves; the workflow alone settles), CC4 (guarded writes converge), ST4 (one authority), CC5 (one select per run, about 500 extra queries per 500-run click).
- **Consequences:**
  - The panels read `queued` straight after the click. A second click finds nothing to do, and the next click reaches older failures.
  - Under the T2 race a run executes once more: at most one extra execution per run per click.
  - Residuals: a crash between a requeue and its verify, during a T2 race, leaves a live row with a stopped job until Cancel queued (Open question 10); a gap of a few ms between the adapter's select and update for one run's rows, into which a start and a settle, with a provider call between them, would have to fit.
  - The host's `queued` lifecycle callback does not fire on a requeue, the same as for the document Retry.
  - No new column, no migration.
- **Reversible:** yes — code only; a requeued row is an ordinary live row that settles normally.
- **Guarded by:** integration tests on `recordRequeued` (step 3) and a T2 route test (step 4):
  - Integration tests in `apps/dev` on `recordRequeued`: a stale sibling matches on its own and is reported as a partial match; a row settled after the bound, a started row and a delivered row stay untouched.
  - A route integration test replaying T2 (a fake provider that fails fast, and a document Retry between the reopen and the requeue). It asserts that no live row is left beside a stopped job.
  - An integration test: Translate on a document just bulk-retried answers busy.
  - The exhaustive `Record<RunOutcome, boolean>` in `retryableOutcomes.ts`, checked by the type check.
  - Built in steps 3 and 4.

#### D3. Recheck the rule for each chunk just before the job write; guard both `reopenJob` writes; never a third write

- **Context:**
  - The plan's verdict ages over the seconds one click takes. A new run admitted in between was put back beside it (seam-trace finding 2, T3).
  - Payload has no compare-and-set. A Local API `update` reads the original row and fills every field missing from `data` with its stored value, then writes the whole result (`payload/dist/collections/operations/utilities/update.js:54-66, 284-318`).
  - The `payload-jobs` beforeChange hook forces the second write for a cancelled job. Between the two writes the job reads `hasError: true`, so neither the picker nor `run()`'s claim (which uses the picker's filter) can take it; only `run()`'s unguarded clear can move it.
  - Auto-translate runs always carry a requester, so the recheck needs no case for runs without one.
- **Options considered:**
  - Re-read the chunk's documents and apply the rule afresh with a fresh bound; guard both writes on the flags (strict-atomicity, detect-and-recover).
  - Require a fingerprint equal to the plan's, and also guard the writes on the job's `updatedAt` (min-contention). The fingerprint drops a run that failed again after the plan, although the rule still calls it retryable; the precision of `updatedAt` equality is unverified across SQLite, Postgres and Mongo, and it buys nothing once the flags guard holds and D2's verify reconciles the record.
  - Heal a newer live run seen at verify with `runner.stop([h])` (detect-and-recover). Rejected: it fires host `cancelled` callbacks for runs nobody cancelled, deletes a job the picker may be claiming, and still misses a run admitted after the verify read.
  - A column-only `payload.db.updateJobs` (first pass, strict-atomicity). It reverses the sanctioned provider-failures D4 and skips hooks a host adds to `payload-jobs`; it stays Open question 1.
- **Decision:**
  - Recheck: `findByDocuments` for the chunk's documents → `retryableRuns`. Newest run changed, or a live row → `live`. No longer retryable → `not_retryable`. Otherwise a fresh `bound_h`.
  - Then `reopen(chunk)`, with `onlyIfStopped` guarding **both** writes (`where { id, hasError: true, processing: false }`).
  - A guarded write that matches nothing gets the job read once more and classified again. There is never a third write.
  - `reopened` only when our write matched and the returned row reads `hasError: false`.
  - `run()` keeps its unguarded call and its stale-claim takeover.
  - Justified against: CC1 (the verdict is checked again at write time; the residual is named), CC2 (the loser writes nothing), and the sanctioned two-write contract of provider-failures D4.
- **Consequences:**
  - The T3 window shrinks from the length of the whole click (seconds) to one chunk's reopen time (30–300 ms; the spike measures it). The overlap left is the same kind as two Translates pressed at once, which admission already allows. Closing it needs a store constraint (Open question 9).
  - The first pass's residual stays: a Local API whole-row write can revert a claim landing inside its own read and write (a few ms), so a run can execute twice; the same translation is written twice and no content is lost. The document Retry has the same residual, wider because it is unguarded.
  - Rights are not checked again per chunk.
- **Reversible:** yes — internal to `reopenJob` and the route.
- **Guarded by:** unit tests on `reopenJob`, an integration race test and route tests for T3 and R2 (steps 1, 2 and 4):
  - Unit tests on `reopenJob` with a fake update: the guard matches nothing → classified again; the hook raises `hasError` again → second write; `hasError` flipped between the writes → the second write matches nothing.
  - An integration race test in `apps/dev`: a claim between classification and the guarded reopen survives.
  - Route integration tests replaying T3 (`live`, nothing written for the document) and R2 (job open and record queued at the end).
  - `bun run check-security` lists every `payload-db` exception, so a column-only write cannot slip in unreviewed.
  - Built in steps 1, 2 and 4.

#### D4. Paged discovery with one budget shared by the count and the click

- **Context:**
  - R4 needs a count that agrees with the click. R2 and R5 need the document Retry's meaning.
  - Reads stop at 500 rows sorted by `-queuedAt`, with no paging and no truncation signal (`RunRecord.store.ts:262-273`).
  - Rows the rule rejects (superseded failures) and rows the access check rejects (other editors' runs) crowded the caller's own failures out of the first pass's single read, and the button could read 0 (seam-trace finding 3).
  - `GET /collection/:slug` is polled every 20 s while anything is live (`useCollectionLiveDocuments.ts:15-17`).
  - `settledAt` is indexed; `outcome`, `requesterId` and `queuedAt` are not.
- **Options considered:**
  - One examination budget of 1500 documents shared by the count and the click, plus a filter keeping only the caller's own runs for callers without `manageJobs` (strict-atomicity). The filter hides other editors' runs from `authorisedToStart`, so they are never counted in `no_right`: R6 and AC5 unmet.
  - Two pages for the status read and ten for the click; stop at cap + 1 so `more` is exact (min-contention). Different budgets break count == action.
  - Two and six pages; the button reads "N+" (detect-and-recover). "N+" is not in R4, and the budgets differ.
  - A read per document instead of per row. Payload has no group-by, so discovery cannot enumerate documents that way.
  - An index on `(collectionSlug, outcome, settledAt)`. A host migration, effectively irreversible; kept as the lever if a measurement asks for it.
- **Decision:**
  - `findRetryCandidates`, paged by `-settledAt`. Each page: group by document and drop documents already seen → `findByDocuments` in chunks of 50 (a full chunk falls back to one read per document) → `retryableRuns` → `visibleIds` → `authorisedToStart`.
  - Stop when accepted runs reach cap + 1, when 1500 documents have been examined, or when the pages end.
  - `more` is set when the cap dropped anything, when the budget stopped the read with `hasNextPage`, or when a fallback read came back full (finding 6).
  - The same function and the same budget serve the status read and the click. The button is hidden at 0, because a click would examine the same set.
  - No filter on the requester (R6).
  - `CollectionStatus.retry = { documents, more }`, only with the `reopen` capability and the bulk right.
  - Justified against: ST1 (two callers), ST4 (derived from the one authority), SC2 (`authorisedToStart` is the only rule).
- **Consequences:**
  - Status-poll cost, each 20 s while anything is live: no failures, 1 extra read; up to 50 failed documents, about 5 queries; at the cap, 15–20; budget spent, about 40.
  - One 500-run click: roughly 2,000–3,000 queries, an estimated 4–6 s; the spike measures it.
  - Residuals: more than 1500 rejected documents newer than the caller's own failure hide the button (1500 distinct documents with superseded or other editors' failures inside the window); offset paging over moving rows can skip a row, which only lowers the count until the next read.
  - A failed run whose job is gone or completed stays counted until the window passes, and each click answers it as `could_not`.
- **Reversible:** yes — the wire is private between the plugin's own client and server, which ship together, and no index is added.
- **Guarded by:** `theReadAndTheRoutesAgree.test.ts`, the handler tests and a query-count test (steps 3 and 4):
  - `theReadAndTheRoutesAgree.test.ts`, extended: for one world, `retry.documents` equals the route's `put_back` under the same budget.
  - Handler tests: 520 superseded documents plus 1 of the caller's own → 1; 600 documents of another editor plus 1 own, for a caller without `manageJobs` → 1, with `no_right` counted; budget spent → `more`; live, cancelled newest, abandoned-only.
  - A test that counts store calls on the status read and fails above the stated budget.
  - Built in steps 3 and 4.

#### D5. Authorization: `TRANSLATE_IN_BULK` on the route, `authorisedToStart` per run, counts only

- **Context:**
  - R6 asks for the document Retry's rule.
  - The translator keeps its own access layer.
  - Cancel is the collection-wide template.
- **Options considered:**
  - Cancel's form: right `TRANSLATE` on the route, with the bulk right checked inside the handler (`cancel/handler.ts:74`). That suits a route that is collection-wide only sometimes.
  - `TRANSLATE_IN_BULK` on the route, as enqueue does, for a route that is always collection-wide (all three candidates).
- **Decision:**
  - `TRANSLATE_IN_BULK` on the route.
  - `authorisedToStart` called once, inside the shared plan.
  - The answer and the status field carry counts over readable documents only.
  - One log line per click.
  - Justified against: SC1, SC2 (the gate and `mayTranslateInBulk` share `rightCheck(TRANSLATE_IN_BULK)`), SC4 and SC6.
- **Consequences:**
  - The count includes only runs the caller may retry. `no_right` appears only in the answer.
  - The record does not store who put a run back, the same as for the document Retry.
- **Reversible:** yes — a route right and a handler.
- **Guarded by:** the route guard and pin tests, a wrong-caller access test and `bun run check-security` (step 4):
  - `everyRegisteredRouteIsGuarded.test.ts`, `builtInRoutes.pin.test.ts` and `theAdminIsToldWhatRegistered.test.ts`.
  - `retry-failed/__tests__/handler.access.test.ts` covering cases (a) to (d).
  - `bun run check-security`.
  - Built in step 4.


### Seam-trace findings

- **Finding 1** (a stale abandoned sibling requeued with no job): answered by D2. Verify catches the partial match and heals forward once.
- **Finding 2** (the plan's verdict not checked again at write time): T3 answered by D3's recheck; R2 answered by D2's verify. The narrowed window is named in D3.
- **Finding 3** (discovery crowded out): answered by D4's paging and shared budget. The residual above 1500 documents is named.
- **Finding 4** (which `settledAt` is the bound): the maximum `settledAt` over the run's failed and abandoned rows, from the chunk's recheck read. A heal reads a fresh bound.
- **Finding 5** (a click that did part of its work):
  - A throw in one handle's reopen → `error` → `could_not`, and the click continues.
  - A throw in a chunk's recheck or in a requeue is retried once, which is safe because the writes are guarded.
  - On a second throw, that handle and the rest of its chunk count as `could_not`, the click stops and answers with `more: true`, and one warning log line names it. Jobs already reopened stay open; pickup or the next click heals their records (`already_open` → requeue).
  - No new chunk starts after 20 s; the answer then carries `more: true`.
- **Finding 6** (`more` when a read comes back full): answered by D4's meaning of `more`.
- **Finding 7** (two lists kept in several places): answered by `retryableOutcomes.ts` (an exhaustive record) and `progressColumns.ts` in `modules/runs`.

### Build sequence

1. **Spike in `apps/dev` on SQLite and Postgres.**
   - Time 500 guarded `reopenJob` calls at concurrency 10.
   - Measure one chunk's time from reopen to requeue, the gap between select and update of a per-run requeue, and the total time of a 500-run click.
   - Show that a claim landing between classification and the guarded reopen survives, while an unguarded reopen resets it, and that a guarded second write does not revert a claim.
   - Confirm the two writes for a cancelled job.
   - Establishes the evidence for D2, D3 and D6 · covers: R8 · via /sp-task · incremental
2. **`store/reopenJob.ts`.** Create it per provider-failures D4 (a second write when Payload's hook raises `hasError` again; answers `reopened | gone | still-stopped | moved`, where `moved` carries the job re-read after a guarded miss), add the `onlyIfStopped` guard on **both** writes, with unit tests on a fake update. `run()` keeps `clearPickerBlockers`; switching it is the provider-failures work's step.
   - Builds the D3 guard · covers: R2, R8 · via /sp-task · incremental
3. **Server inside: port, store, rule and plan.** One contract, built in two passes and reviewed per pass: first the moves that change no behaviour (the same tests before and after), then the new logic.
   - Moves: out of `PayloadJobsTaskRunner.ts`, `findOwnJobs` and the `reclaimStaleJobs` body, lowering its frozen size; out of `RunRecord.store.ts`, the row mapping, for the statement ceiling.
   - Port and Payload implementation: `TaskRunner.reopen?`, `RunnerCapabilities.reopen?` and `ReopenAnswer`, with `@since`; `model/reopenVerdict.ts` (classifies `moved.job`) and `reopenJobs.ts`, declaring `reopen: true`; `testing/reopen.invariants.ts`; the real-database test of `reopenJob`.
   - Store: `modules/runs/retryableOutcomes.ts` (the exhaustive record) and `progressColumns.ts`, with `recordQueued`, `recordStarted` and `findLiveOrUndeliveredSince` switched to them and regression tests (finding 7); `findByDocuments`, `findRetryCandidates` and `recordRequeued(h, bound)` returning the rows that matched; the stub stores updated; integration tests on the guard.
   - Rule and plan: `modules/runs/retryableRuns.ts` (`{ handle, bound }`) and the paged `features/_lib/retryableForCaller.ts` (cap + 1, the 1500-document budget, `more`), with tests for superseded, live, cancelled newest, abandoned-only, full chunk, cap and the two crowding cases.
   - Before this step: decide how the security checker sees Local API calls made through the `JobsStore` slice (step 2's AC17).
   - Builds the D1 and D2 guards and the D4 handler tests · covers: R2, R3, R5, R6, R7, R8 · via /sp-task · incremental
4. **Server outside: the route and the status read.** Both take the plan and the budget of step 3.
   - Route: `features/retry-failed`, `POST`, right `TRANSLATE_IN_BULK`, registered only with `reopen`; `model/putBackChunk.ts` (recheck → reopen → requeue per run → verify, at most one heal) and `model/chunkVerdict.ts`; the finding 5 handling; the 20 s deadline between chunks; the log line; the `ENDPOINTS.retryFailed` key, with the pins and baselines updated.
   - Status read: the optional `retry` field on `GET /collection/:slug` from the same plan and budget; `theReadAndTheRoutesAgree.test.ts` extended; the query-count test.
   - Integration tests: AC2, AC3, AC5, AC6, AC7, T2, T3, R2, and "Translate after a bulk retry answers busy". AC9 waits for the provider-failures futile stop.
   - Builds the D4 and D5 guards and the D2 and D3 route tests · covers: R1, R2, R3, R4, R6, R7, R8, R9 · via /sp-task · incremental
5. **Client and docs.**
   - Wire types, repository method, stub route, mutation with invalidation, the `retryOf` selector.
   - `RetryFailed.tsx` and `RetryFailedStep.tsx` with confirm and result, and the ability; follow the `payload-plugin-ui` skill. Tests AC1 and AC8.
   - Propose to the owner the README access-table text, a new scenario file and its row in `scenarios/README.md`.
   - covers: R1, R4, R9, R10 · via /sp-task · incremental

### Open questions / unresolved

1. **D3, the reopen mechanism (owner call; not blocking).**
   - Every Local API reopen, the document Retry's included, writes back the whole job row it read. It can therefore undo a claim committed in between.
   - Provider-failures D4 justifies the Local API by saying it "writes only the picker's flags". That is inaccurate at the storage level.
   - A column-only `db.updateJobs` would close the gap and drop the second write, but it skips the `payload-jobs` hooks and reverses D4.
   - Correction for that work: `run()` claims through the picker's filter (`hasError ≠ true`), so its unguarded reopen has a smaller hazard than its D4 states.
   - Kept out until the owner decides. The step 1 spike measures it.
2. **Timeout on serverless hosts.** The time one 500-run click takes is not measured, and the per-run requeue adds about 500 queries. Serverless hosts are exactly the autorun-off case. If the spike's p95 is above about 10 s, lower the per-click cap for this route. That is a reversible change to D6. Blocks nothing; it may change the defaults in steps 1 and 6.
3. **Abandoned-only runs are included** [resolved 2026-12-14: yes, decided by the owner].
4. **The answer says `more`, not how many remain.** The refreshed button count carries the number.
5. **Runs that cannot be put back stay counted until the window passes:** a run whose job is gone, completed or still stopped. Fixing it needs a marker on the record, or a job read during polling. Deferred.
6. **Other editors' failures crowding the discovery read** [closed by D4: discovery pages past them]. The residual above 1500 examined documents is named in D4.
7. **AC9 waits for the provider-failures futile stop.**
8. **Unverified on Mongo, and on hosts with `jobs.runHooks` or `depth` set.** The read-then-write behaviour of the mongoose adapter for the D2 and D3 guards, and `returning` on `updateMany`, are unverified. On hosts with `jobs.runHooks` or `depth` set, Payload's own claim is also a full-row write.
9. **The overlap left after the recheck (D3).** A partial unique index on live rows per `(collectionSlug, collectionId, targetLng)` is the only mechanism that closes it, and it would close the same gap admission has today. Payload's `indexes` cannot express a partial index, so it needs a host migration (irreversible) and changes how admission fails. It belongs to admission as a whole, not to this work. Not blocking.
10. **No durable note that a click still owes a record write.** A crash between a requeue and its verify, during a T2 race, leaves a document blocked until Cancel queued. Closing that needs an outbox-like marker, a schema change. Accepted as a residual. Not blocking.
11. **A heal can execute a run a second time in one click** (T2 only). The alternative, writing settlements back, was rejected under CC2 and CC3. The owner should know about the extra provider call. Not blocking.
12. **`oneAtATime` against a burst of up to 500 reopened jobs** (that work is uncommitted). Assumed: the picker paces them. Not blocking.

### Accepted deviations (if any)

None.

### Rejected / grafted (for the record)

First pass:

- **strict-atomicity:**
  - D2 "never write the record" — disqualified: CC3, ST4.
  - D3 column-only `db.updateJobs` — disqualified: it reopens the sanctioned provider-failures D4 with no override; carried to Open question 1.
  - D1 `dryRun` — disqualified: ST1, no caller once D2 and D4 were decided.
- **min-contention:**
  - D1 `run(handle, { execute: false })` — rejected: a flag inverts the purpose of a public port method, and one lookup per handle fails CC5.
  - D3 `keepProcessing` — disqualified: CC1, on a premise the code refutes.
- **detect-and-recover:**
  - D2 guard with no bound on `settledAt` — disqualified as stated: CC1, CC2. Fixed by a graft.
  - The single 500-row history read — rejected: it truncates.

Second pass (D2, D3, D4 reopened by the seam trace):

- **strict-atomicity:** disqualified as a whole at the coverage gate: its requester filter on the discovery read hides other editors' runs from `authorisedToStart`, so R6 and AC5 ("counted as skipped") are unmet. Its closing pass runs a fast-failing retry again for nothing and misses "all rows live, job stopped". Grafted where they won their decision point: the rule applied afresh at the recheck, the flags guard on both writes, one budget for the count and the click, "retry once, then stop" for finding 5, its meaning of `more` and its poll-cost figures.
- **min-contention:** the spine. Rejected: the guard on `updatedAt` (unverified precision, nothing to gain), fingerprint equality (drops a run the rule still calls retryable), different budgets for the count and the click (break count == action). Kept: the run-wide check by the rows that matched, the forward heal, the named progress columns, cap + 1.
- **detect-and-recover:** the heal that settles rows again through the unguarded `recordSettled` — disqualified: CC1, CC2 (it can record a delivered locale as failed). The `stop()` heal — rejected: host `cancelled` callbacks for runs nobody cancelled and a job deletion racing the picker, while it only narrows the window. The "N+" button — not in R4.
- **Record first, used as the gate for the job reopen** — rejected on its merits (D2 options).
- **Raised at adjudication:** the per-run requeue, the verify predicates comparing the record with the job's answer, the store split for the ceiling, the partial unique index (Open question 9).

### Next

`/sp-seam-trace 2026-12-14-bulk-retry-failed.design.md` — the concurrency vector is loaded and the design has more than three seams; the second pass changed the chunk's write path (recheck, per-run requeue, verify and heal), so those seams are walked again before `/sp-task` on build step 1.

## Progress

- Step 1 — built 2026-12-15 · contract: 2026-12-14-bulk-retry-failed.step-1.task.md · spike in apps/dev, 20 of 20 criteria met on SQLite and Postgres; report in 2026-12-14-bulk-retry-failed.spike.md
  For the next step: the second design review still reopened D2 (rows left queued with no job; a chunk cut between reopen and requeue); the owner chose to build as designed, so both are known risks the route step asserts as residuals. The spike found Payload's whole-row write reverts a claim on both databases and 371 of 2000 Postgres requeues overwrote a newer settlement — read V3 and V4 in the spike report before step 2. The prototype heal ends as could_not for a completed job; the route step (now step 4) checks for a remaining failed row first.
- Step 2 — built 2026-12-15 · contract: 2026-12-14-bulk-retry-failed.step-2.task.md · `store/reopenJob.ts` with a fake jobs collection that models Payload's cancel hook; 19 of 20 criteria met, AC17 not met
  For the next step: `reopenJob` has a fourth answer, `moved`, carrying the job re-read after a guarded miss; step 3's `reopenVerdict` classifies `moved.job` (added to the step 2 line). AC17 is open by the owner's choice: the security checker cannot see Local API calls made through the `JobsStore` slice (`jobs.update`/`jobs.find`), so the guarded writes have their `security-allow` reasons but no automatic check; decide before step 3 adds more such calls. The real-database test of `reopenJob` moves to step 3's `reopenJobs` tests. The write guard does not check `completedAt` (no path found to a completed row that reads stopped).
- Step 3 — built 2026-12-15 · contract: 2026-12-14-bulk-retry-failed.step-3.task.md · port `reopen`, `reopenVerdict`/`reopenJobs`, the three store members, `retryableRuns`, `runsOfDocuments`, `retryableForCaller`, the JobsStore scan test; 28 of 32 criteria met, 4 not verified separately, none failed; green on SQLite and Postgres
  For the next step: step 4's recheck and heal read through `runsOfDocuments` and compare with `retryableRuns`' `owed`. Open, not blocking: no `still_stopped` test at the `reopenJobs` level, no integration row exactly on `bound`, one integration test depends on a neighbour's data; on Mongo `recordRequeued` answers `[]`. The three folder `index.ts` files gained exports not named in the contract; the owner chose to keep them in the step.
- Server wiring — built 2026-12-15 · design: 2026-12-15-bulk-retry-failed-server.design.md · contracts: 2026-12-15-bulk-retry-failed-server.task.md, then 2026-12-15-bulk-retry-failed-server.fixes.task.md · runner `retry`, the document and collection retry routes, the retry count on the collection status read; green on SQLite and Postgres
  For the next step: the admin UI, the bulk-retry scenario, README, `docs/UPGRADING.md` and `docs/API.md` ship with the UI; the commit carrying the UI is a `feat` and releases 2.2.0 (the server commits are `chore`, so nothing releases before it). The collection status read is now `findRecentlyUndeliveredInCollection` (failed and abandoned); the server design's candidates line still names the old read. On a standalone MongoDB three integration tests fail independently of this work: no transactions, and an absent column reads `undefined`, not `null`. The release review of the whole set is still owed before the pull request.
