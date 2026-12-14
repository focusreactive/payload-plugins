## Architecture Design — provider failures say what happened

### The ask (ground truth)
A provider failure tells the editor and the developer what happened. It has a classified reason (429, 401/403, 5xx, timeout, unreachable, the two advice failures) and safe details (status, request id, retry-after; never the vendor message). The editor gets a reference to pass on, every attempt is logged, a failure a retry cannot fix is not retried, and the reason's text reaches the editor in production.
The constraints that shaped it:
- The core imports no vendor SDK.
- `TranslationFailureCode`, `TaskHandlerInput` and `RunResult` are public.
- Payload 3.90.1 has no per-error "do not retry".
- The plugin does not wait out retry-after.
- A SQL migration is needed for any new run-record field.
- Two runner files may not grow (`PayloadJobsRunnerProvider.ts`, `PayloadJobsTaskRunner.ts`, frozen in `src/__tests__/a-file-stays-small-enough-to-read.test.ts:15-22`).

This revision answers the seam-trace findings 1–6:
- 1: a job Payload marks cancelled is reopened by a second write when the first leaves it stopped (D4).
- 2: on a failed row, a non-null `error` means an older release settled it last, and its `failure` is ignored (D3, D7).
- 3: facts are attached at the advice sites and found through `cause` (D1).
- 4: only the runner states "last attempt", and the retry verdict is a separate log field (D6).
- 5: the log marks the first attempt after a Retry. The Retry budget is kept as it is and documented, and the owner is to confirm (D4, D6).
- 6: the edge reads foreign errors from an append-only table of access paths, and hosts get a documented error shape but no public reason API (D1, D2).

Requirements: 2026-12-14-provider-failures-say-what-happened.md
**Vectors:** structure + concurrency + contract (leading: concurrency). Why each:
- concurrency: two rows have more than one writer. The Payload job row is written by Payload, the Retry endpoint and the stop. The run-record row is written by two plugin releases when a host rolls back. Retry also decides from a read.
- contract: the foreign provider error crosses a trust boundary. `TaskHandlerInput`, `RunResult`, the wire `RunState` and the public failure codes are contracts, and Payload's job queue is a dependency the plugin does not control.
- data-model is not loaded in this revision. Its checks from the first revision stand for D3, and D3 is re-decided on its writers across releases.

Stack pack: headless-cms. HC1 refines DM3, which is not loaded here, so it is applied as advice; existing rows are answered under D3.

### Decision points
- D4 [load-bearing] Futile stop, what makes a stopped job runnable again, and the attempt budget a Retry gets (axis: failure-retry · reversible)
- D3 [load-bearing] What the run record stores for a failure, and the rule when two plugin releases write one row (axis: writers-ordering · irreversible)
- D7 [load-bearing] Where the editor text is derived, and which row generation wins (axis: dataflow-state · reversible)
- D1 [load-bearing] Where provider facts are read so that advice failures and wrapped failures keep them; whether hosts can name a reason (axis: trust-boundary · reversible)
- D6 [load-bearing] Who states "last attempt", whether the verdict is a separate field, and how the log tells Retry rounds apart (axis: writers-ordering · irreversible)
- D2 [load-bearing] Public `TranslationFailureCode` values vs internal reasons only — standing (axis: versioning-compat · irreversible)
- D5 [load-bearing] The editor's reference on the wire — standing (axis: contract-shape · reversible)
- D8 [minor] Editor text catalogue rewrite — standing (axis: placement · reversible)

### How it lands on the system
All plugin paths are under `src/`. The codebase map is in the definition.

Reused:
- `translation-providers/shared/errors/asTranslatorError.ts`, with two existing callers: `AskModel.provider.ts:135` and `server/features/translate-document/translateOrWrap.ts:39`.
- The marker pattern of `core/errors/failureReason.ts`.
- The total `REASON_TEXT` in `server/shared/http/toClientErrorMessage.ts`.
- `RunRecord.{collection,store,types}.ts`, whose `writeColumns` writes only the named columns.
- `recordThenNotify.ts`, which ignores a settled row (`:73-74`).
- `payload-jobs-runner/model/owedIfGaveUp.ts`, `isLastAttempt.ts` and `attemptsBefore.ts`.
- `translateFromRecord` in `wireTranslateRunner.ts`, which reads the row before `recordStarted` (`:55-60`).
- `PayloadJobsTaskRunner.run`, and the handler's existing "no job" answer (`run-translation/handler.ts:100-101, 111-124`).

Facts this revision rests on, read in Payload 3.90.1:
- The `payload-jobs` `beforeChange` hook (`queues/config/collection.js:258-266`) forces `hasError: true` while the stored row has `error.cancelled`. It never touches `data.error`, so a first update stores `error: null`, and only a second update can lower `hasError`.
- A task whose log holds a `succeeded` entry is restored, not run again (`runJob/getRunTaskFunction.js:28-45`), and `deliveredLocales` reads the same entries. The succeeded entries are what keeps work that already landed from being done twice.
- The run's attempt count is a stored column, `totalTried` on the job row (`errors/handleTaskError.js:64,117`). The workflow limit (`getWorkflowRetryBehavior.js:8`) and `owedIfGaveUp.ts:24` read it, not the log.
- A `JobCancelledError` writes no log entry and does not raise `totalTried` (`operations/runJobs/index.js:356-377`).
- On SQL adapters, `db.updateMany` selects ids and then updates each one by id (`@payloadcms/drizzle/dist/updateMany.js:21-69`). Payload claims a job the same way (`updateJobs.js:42-76`). Neither is a compare-and-set.

Facts from the plugin's own code:
- An older release's settle always writes a non-empty `error` on a failed row (`recordThenNotify.ts:83`, `toClientErrorMessage.ts:48-56`), and `null` on every other outcome.
- `queuedAt` has one writer: row creation in `recordQueued` (`RunRecord.store.ts:108-134`, which returns early for an existing row at `:111`). Its readers include the bar's "no news since", the locale row's "queued … ago", `newestRun`, `latestPerTargetLocale` and `get-document-status` `created_at`.

Touched readers of the stored failure:
- `server/modules/runs/runStateOf.ts:41-43`.
- `server/features/get-document-status/model.ts:62` (`runToStatusItem`).

### The design
- **Abstractions:**
  - `ProviderFacts` is `{ status?, requestId?, retryAfterSeconds?, timedOut? }`, in `core/domain/translation-providers/ProviderFacts.types.ts`.
    - Invariant: every value passed a bounded parse, and no field holds message text.
  - `readProviderFacts(foreign)` is total, never throws, and reads from an append-only table of access paths:
    - status from `status`, `statusCode`, `response.status`, `$metadata.httpStatusCode`;
    - headers as a record or through `.get`, also under `response.headers`;
    - request id from the error's `request_id`, then the `x-request-id`, `apim-request-id` and `x-ms-request-id` headers;
    - `retry-after` as digits or an HTTP date, clamped to 0–86400 s;
    - timeout shapes;
    - the bounds and the `sk-` rejection of the first revision.
    - Callers: `asTranslatorError` and the advice sites of `askOpenAI` (ST1). A new provider layout is one appended row.
  - `TranslatorError` gains an optional readonly `facts: ProviderFacts`. It is set only from `readProviderFacts`.
  - `factsOf(error)` is in `core/errors/factsOf.ts`.
    - It walks `cause` at most 3 levels and returns the first `facts` of a `TranslatorError`. It never reads a foreign `facts` property.
    - Callers: the settle and the attempt log.
  - The reasons are unchanged from the first revision: six new internal reasons in `REASONS`, a stored-value validator beside them, and `reasonText(reason | null)` beside the catalogue. `reasonText` has two callers: `runStateOf` and `runToStatusItem`.
  - `RETRY_CAN_HELP: Record<UserFacingFailureReason, boolean>` and `retryCanHelp(reason)` are in `core/errors/retryCanHelp.ts`.
    - Callers: the Payload workflow catch (R12) and the attempt log's separate `retryCanHelp` field.
    - Nothing ORs the verdict into `lastAttempt`.
  - `TaskHandlerInput.lastAttempt?: boolean` (standing). Only a runner sets it.
  - `RunState` `failed` gains `reference?: string` (standing).
  - `reopenJob` is in `payload-jobs-runner/store/reopenJob.ts`. It replaces `clearPickerBlockers`.
    - It clears the picker's flags with the Local API update and reads `hasError` on the row that update returns.
    - If the row is still stopped, it writes once more.
    - It answers `reopened`, `gone` or `still-stopped`.
    - It lives in its own file because `PayloadJobsTaskRunner.ts` may not grow.
- **Dependency direction:**
  - The existing edges stay: `client → types/wire`, `server/features → server/modules → server/shared → core`, `translation-providers → core`, and `server/features/translate-document → translation-providers`.
  - New edges, all pointing down:
    - `server/features/translate-document → core/errors` (`factsOf`, `retryCanHelp`);
    - `payload-jobs-runner → core/errors` (`retryCanHelp`);
    - `server/modules/runs → core/errors` (the stored-reason validator);
    - `translation-providers → core/domain` (`ProviderFacts`).
  - There are no cycles. The core reads nothing from `translation-providers`. The oxlint core zone and `no-payload-boundary.test.ts` keep the SDK out of core.
- **Placement:**

| Responsibility | File |
|---|---|
| Foreign error → facts (access-path table) | `translation-providers/shared/errors/readProviderFacts.ts` |
| Classification and reason mark | `translation-providers/shared/errors/asTranslatorError.ts` |
| Advice marks, with facts attached | `translation-providers/openai/askOpenAI.ts` |
| `ProviderFacts` type | `core/domain/translation-providers/ProviderFacts.types.ts` |
| `facts` on the plugin's errors | `core/errors/TranslatorError.ts` |
| Facts found through `cause` | `core/errors/factsOf.ts` |
| Reasons and stored-value validator | `core/errors/failureReason.ts` |
| Retry verdict | `core/errors/retryCanHelp.ts` |
| Text catalogue and `reasonText` | `server/shared/http/toClientErrorMessage.ts` |
| Column `failure` | `server/modules/runs/RunRecord.collection.ts` |
| Writes, and the generation rule in `toRecord` | `server/modules/runs/RunRecord.store.ts`, `RunRecord.types.ts` |
| Settle write | `server/features/translate-document/recordThenNotify.ts` |
| Read derivation | `server/modules/runs/runStateOf.ts`, `server/features/get-document-status/model.ts` |
| Attempt log | `server/features/translate-document/wireTranslateRunner.ts` (`translateFromRecord`) |
| `lastAttempt` on the handler input | `server/modules/task-runner/TaskRunnerProvider.interface.ts` |
| Payload runner's `lastAttempt` | a pure file in `payload-jobs-runner/model/`, called from `PayloadJobsRunnerProvider.ts` without growing it |
| Sync runner's `lastAttempt` | `sync-runner/SyncTaskRunner.ts` |
| Futile stop | `PayloadJobsRunnerProvider.ts` workflow catch, plus `model/owedIfGaveUp.ts` taking the verdict |
| Reopen a stopped job | `payload-jobs-runner/store/reopenJob.ts`, used by `PayloadJobsTaskRunner.run` |
| Notifier's `{err}` log removed | `server/modules/lifecycle/LifecycleNotifier.ts` |
| Wire | `types/wire/RunState.ts` |
| UI | `client/entities/translation/model/localeRow.ts`, `ui/LocaleStatus/LocaleStatus.tsx` |

- **Data flow & ownership:**
  - During an attempt, the live error is the only source of truth. Its reason is in the plugin-written message, and its facts are on the plugin's own errors.
  - After settle, the one nullable json column `failure` holds `{ reason, status?, requestId?, retryAfterSeconds?, timedOut? }`.
    - It is set only by `recordSettled` for a `failed` outcome.
    - Every other settle, `recordStarted`, and the `recordQueued` resets (create and id reuse) write it as `null`.
    - `recordSettled` writes `error: null` in the same statement.
  - `toRecord` is the one place a stored row becomes a `RunRecord`. It projects `failureReason: UserFacingFailureReason | null`, which is non-null only when:
    - `outcome` is `failed`;
    - `error` is null;
    - `failure.reason` passes the validator.
    - `RunRecord` carries no `error` field and no facts. The facts are write-only, for a developer who reads the row by its handle.
  - The editor text is derived once, at read, by `reasonText`, and only for failed rows.
  - The attempt log is derived per attempt from the live error and the row already read. It is output, not state.
  - The job row is owned by Payload. The plugin writes only the picker's flags (`processing`, `hasError`, `error`, `waitUntil`), never `log` or `totalTried`.
  - `queuedAt` keeps its one writer.
- **Concurrency:**
  - *Atomicity unit.* The run-record unit is one write to one row: `db.updateMany` writes the named columns of the row in one statement. A settlement's `settledAt`, `outcome`, `failure` and `error: null` therefore land together or not at all.
    - The job row has no atomic unit the plugin can use. Payload's own claim of a job is a read and then a write on SQL, and this design claims no compare-and-set it does not have.
    - Reopening is two writes at most. The second is decided from the row the first write returned, not from the earlier read.
  - *Writer set and ordering rule:*
    - `failure`: settle, start and queue resets in the current release. Within a release they are ordered by the run's life (queue, start, settle), and a second settle of a settled row is skipped.
    - Across releases, an older release writes `error` and never `failure`. The rule: on a failed row, a non-null `error` means the older release settled last, so `failure` belongs to an earlier run and is ignored. It is cleared by the next start of the current release.
    - `lastAttempt`: the runner only.
    - Job flags: Payload, `stop`, `reclaimStaleJobs` and `reopenJob`. Payload's hook keeps a cancelled job stopped against any single write, and `reopenJob` is the only writer that writes twice.
  - *Collision outcome:*
    - Two settles of one row race (a read check, then a write): the later write wins all four columns together, so the row is never torn. Both lifecycle callbacks may fire, as today.
    - `stop` deletes the job between the two reopen writes: the second write matches nothing, `reopenJob` answers `gone`, and the endpoint answers through its existing "no job" branch.
    - Two Retry clicks: both write the same flags, which converges. Both then ask Payload to run the job, and Payload's claim on SQL can let both run it. This predates the change and is listed as open.
  - *Cost on the hot path.*
    - No extra round trip on settle.
    - One extra write, only for a cancelled job, only on a person's Retry click.
    - One logger call per failed attempt.
    - The `cause` walk is three in-memory steps.
- **Contract:**
  - *Shape:*
    - `TranslationFailureCode` is unchanged (D2).
    - `TaskHandlerInput` gains the optional `lastAttempt` (D6).
    - `RunResult` is unchanged: a job that stays stopped answers with the existing `already_completed`, which the endpoint already turns into "This run can no longer be retried — start the translation again."
    - `RunState` `failed` gains the optional `reference` (D5).
    - `get-document-status` keeps `error.message` on failed rows only, now derived from the reason.
    - Hosts are told one input shape: an `askModel` error with a numeric `status` and `headers` is classified, and its safe facts are kept.
  - *Version story.* Every change is an optional field or an internal addition (CT1).
    - Rows from older releases keep reading. They have no `failure`, or a `failure` that the `error` rule hides, and both show the fallback.
    - Older releases ignore `failure`.
  - *Failure behaviour at the seam:*
    - Provider. Timeout: the host client's. Retry: the SDK's `maxRetries` plus the queue's 3 attempts at 5/10/20 s, minus the reasons a retry cannot fix. Fallback: the reason is shown to the editor and every attempt is logged.
    - Payload queue: a cancelled job reopened by a second write; a job that will not reopen gets an honest refusal.
    - Isolation (CT6): one locale settles failed, its siblings are abandoned, and other jobs are untouched.

### Requirement coverage
| R | Design element |
|---|---|
| R1 | `readProviderFacts` reads 429; `asTranslatorError` marks `rate-limited`, with its own wait-and-try-again text |
| R2 | `readProviderFacts` plus `TranslatorError.facts`, attached at both edge sites; `factsOf` finds them through `cause`; settle stores them in `failure`; the vendor message is never read into a stored or logged field |
| R4 | `toRecord` projects `failureReason`; `runStateOf` derives the text with `reasonText` → `RunState.message` → `localeRow`, `listChip`, `LocaleStatus` |
| R5 | Rewritten `REASON_TEXT` and fallback, guarded by the banned-word test (D8) |
| R6 | `RunState.failed.reference` = run handle; the same handle is in the run record and in every attempt log line |
| R7 | One `logger.error` per failed attempt in `translateFromRecord` with reference, document, locale, attempt, runner-owned `lastAttempt`, `startsRetry`, reason, safe facts; the separate `retryCanHelp` field is added with the verdict |
| R8 | 401/403 → `key-rejected`, ≥500 → `service-error`, timeout → `service-timed-out`, no status → `service-unreachable`, including nested status layouts |
| R9 | `askOpenAI` marks `model-no-structured-output` and `schema-rejected` and attaches the SDK error's facts |
| R12 | `retryCanHelp` in the workflow catch; report, then `JobCancelledError`; `reopenJob` so the first Retry after a fix runs; gated by the spike in build step 7 |
| R13 | README text proposed to the owner in build step 10 |
| R14 | Settle stores the reason, not text; the text is derived once at read; `RunSettlement` has no text field |

R3, R10 and R11 are out of scope.

### Vector gates
- **concurrency — trace gate:**
  - T2 (401, futile stop, key fixed, Retry):
    - Steps 1–9 are as traced: one provider call, the row settled `key-rejected`, job J1 stored `{error.cancelled, hasError}`.
    - Step 10: Retry → `run(h)` → `reopenJob` first write; the hook forces `hasError: true` and stores `error: null`.
    - **Step 11 is where the observed outcome is now prevented.** `reopenJob` reads `hasError: true` on the returned row and writes again; the hook is quiet, so `hasError: false` is stored.
    - Step 12: `jobs.run` picks J1 on the first click.
    - If the second write also comes back stopped (a Payload version with a different rule), `run` answers `already_completed`. The editor reads "can no longer be retried — start the translation again", not "already in progress".
  - Finding 5:
    - After an exhausted rate-limit run, Retry runs one attempt. It is logged with `attempt: 5, lastAttempt: true, startsRetry: true, retryCanHelp: true`.
    - After a futile stop, Retry runs the attempts the run had not used, logged from `attempt: 1` with `startsRetry: true`.
    - **The prevented outcome is the log that cannot tell rounds apart:** `startsRetry` marks each round's first attempt. The budget difference is kept on purpose and documented. A fresh budget is an owner decision (open questions).
  - T5 (rollback, Retry under the older release, re-upgrade):
    - The older `recordStarted` leaves `failure` set, and the older settle writes `outcome: failed, error: "…"`.
    - **Prevented at the read after the re-upgrade:** `toRecord` sees a failed row with a non-null `error` and projects `failureReason: null`, so the editor reads the fallback, not "key rejected".
    - The stale `failure` stays in the row until the next start of the current release clears it. UPGRADING says so.
  - T3:
    - (A) `askOpenAI` builds `ProviderConfigurationError` and attaches `readProviderFacts(sdkError)` = `{400, "req_s9"}`. **Prevented at the edge:** the facts are on the error before `asTranslatorError` passes it through.
    - (B) A 422 becomes an unmarked `TransportError` with `{422, "req_g2"}`, and the stage wraps it in `TranslationFailed`. **Prevented at `factsOf`:** it finds the facts one `cause` down. The log and `failure` both carry them.
  - T7 (a host runner retries a 401 four times and omits `lastAttempt`):
    - Every line logs `lastAttempt: null, retryCanHelp: false`. **Prevented at the log:** the handler never folds the verdict into `lastAttempt`, so no line claims "last".
    - On the Payload runner, if the spike fails, the same holds: `lastAttempt` is true only on attempt 4.
- **contract — other side misbehaves:**
  - Provider:
    - (a) Slow: the SDK timeout → `service-timed-out`; it is retried and logged per attempt.
    - (b) Down: no status → unmarked → `service-unreachable`.
    - (c) Unpromised shape: each value outside its bounds is dropped, a nested status is read only through a listed path, a non-object gives no facts, the reader never throws, and a foreign `facts` property is never trusted.
    - (d) Twice: the settle skips a settled row, and a futile failure is reported once, before `JobCancelledError`.
  - Payload queue:
    - (a) Slow: the reopen is two awaited writes on a person's click; Payload's own claim decides who runs.
    - (b) Down: a database error on reopen propagates to the endpoint's error handler, and nothing is half-cleared that a later Retry cannot clear.
    - (c) Unpromised shape: a returned row that is still stopped after two writes → `already_completed` → the honest refusal; no rows returned → `gone` → the existing "no job" answer.
    - (d) Twice:
      - A job run twice by Payload gives two log lines with the same attempt, and the second settle is skipped.
      - A Retry posted twice writes the same flags twice, and both requests may run the job; this predates the change (open questions).
  - Host runner:
    - (a) and (b) are the runner's own.
    - (c) It omits `lastAttempt`, which is logged as `null`.
    - (d) It calls the handler twice for one attempt: two log lines, one settle.
  - Older plugin release writing the same row: the generation rule (D3).
- **structure:**
  - ST1–ST6 were re-checked over the merged whole.
  - Each new function has two callers named in in-scope steps: `readProviderFacts`, `factsOf`, `retryCanHelp`, `reasonText`.
  - `reopenJob` is a split forced by the frozen file ceiling, not a seam.
- **headless-cms HC1 (advice, since DM3 is not loaded):**
  - Every `translator-runs` row gains a nullable `failure`.
  - Existing rows read it as null and show the fallback.
  - Rows written by an older release mid-rollout are handled by the `error` rule.

### Decisions (ADRs)

#### D4. Futile stop through `JobCancelledError`; a stopped job is reopened by a second write; a Retry keeps the run's own budget
- **Context:**
  - Payload 3.90.1 makes a failure final only on the attempt count, and the only public per-error escape is `JobCancelledError`, accepted by the owner on 2026-12-14.
  - A cancelled job cannot be reopened by one update, because the `beforeChange` hook re-raises `hasError` from the stored row. This is finding 1.
  - What a Retry gets depends on Payload's log and its `totalTried` column, both owned by Payload. The log's succeeded entries are what keeps landed work from being redone. This is finding 5.
  - Payload's job-claim write is not a compare-and-set on SQL.
- **Options considered:**
  - strict-atomicity: one direct database write on the job row that skips the hook. Its `where` holds the observed state, and it also empties `log` and zeroes `totalTried` to give every Retry a fresh budget.
  - min-contention: keep the Local API update and write once more when the returned row is still stopped. The budget is unchanged and documented.
  - detect-and-recover: a guarded restart (`where hasError: true, processing: false`) that drops the failed log entries, keeps the succeeded ones, and gives an honest error if the job stays stopped.
  - Delete the job and queue a fresh one for the run. strict-atomicity considered and rejected it, because a window with no job reads as a lost job.
- **Decision:**
  - The verdict is the total `RETRY_CAN_HELP` (standing). The unfixable reasons are `key-rejected`, `model-unavailable`, `translation-not-configured`, `schema-rejected` and `model-no-structured-output`.
  - The stop: report `failed` (owed siblings `abandoned`), then `JobCancelledError`. The decision sits in `model/`, so the frozen workflow file does not grow.
  - The reopen comes from min-contention: `reopenJob` writes the picker's flags by id, reads `hasError` on the returned row, and writes once more if it is still true.
  - The honest answer comes from detect-and-recover, mapped onto the existing `already_completed` so that public `RunResult` does not change.
  - The budget is unchanged: a Retry gets the attempts the run had not used, a run that used them all gets one more, and an attempt stopped as futile is not counted.
  - The stop and the reopen ship together, because the reopen exists only for jobs the stop cancels.
  - Clears:
    - CC1: the second write is decided from the first write's result, and no compare-and-set is claimed that the adapter does not give.
    - CC2: no Payload-owned data is removed, so landed work stays restored.
    - CC4: repeated reopen writes converge.
    - CT3: the plugin writes only the picker's flags through the Local API and depends on an observed result, not on the hook's code.
    - ST2.
- **Consequences:**
  - The job row reads `cancelled` while the run record says `failed`. The run record is the plugin's authority.
  - A Retry after an exhausted run still gets one attempt with no backoff, as today. A Retry after a futile stop gets more. README states the rule, pending the owner's confirmation.
  - The double Retry click race predates this change and stays open.
  - The hook rule is read on 3.90.1 only. The spike checks the peer floor 3.76.
- **Reversible:** yes. The stop and the reopen are internal. Job rows already marked cancelled stay so, which is cosmetic.
- **Guarded by:** checks built in build steps 7–9:
  - the AC5 integration test counting provider calls (a 401 makes 1 call; a 429 or 503 makes 4);
  - an integration test, red first, that the first Retry after a futile stop answers 204 and runs the job;
  - an integration test that a Retry after a futile stop makes no provider call for a locale already delivered;
  - unit tests on `reopenJob` with a fake update that re-raises `hasError` once (`reopened`) and twice (`still-stopped` → `already_completed`);
  - the total `Record`, which forces a verdict for every new reason.

#### D3. One json column `failure`; on a failed row, a non-null `error` means an older release settled it last
- **Context:**
  - The first revision planned two columns, `failureReason` and `failureDetails`. Nothing is built or released, so the shape is still free.
  - Finding 2: an older release's `recordStarted` never clears the new data, and its settle writes `error`, so after a rollback and a re-upgrade a row can carry a reason from an earlier run.
  - An older release always writes a non-empty `error` on a failed row (`recordThenNotify.ts:83`) and `null` on every other outcome.
  - On SQL, `db.updateMany` is a read and then a write, not a compare-and-set.
- **Options considered:**
  - The first revision: two columns, `failureReason` (text) and `failureDetails` (json).
  - strict-atomicity: one json `failure` with a shape version and its own copy of `settledAt`, trusted only when that copy equals the row's `settledAt`; settle as a compare-and-set.
  - min-contention: one json `failure`, with `error` kept as the older release's mark, so `failure` counts on a failed row only while `error` is null.
  - detect-and-recover: the two first-revision columns with the same `error` rule.
- **Decision:**
  - One nullable json column `failure` = `{ reason, status?, requestId?, retryAfterSeconds?, timedOut? }`, from min-contention.
  - The `error` rule, applied in `toRecord`.
  - `recordSettled` always writes `error: null` in the same statement as `settledAt`, `outcome` and `failure`, grafted from strict-atomicity. The new writer therefore holds the rule; it does not rest on an assumption.
  - CC3: the ordering rule between the two releases is written down and needs no new data.
  - CC2: the losing value is kept, ignored, and cleared by the next start; nothing a reader needs is overwritten.
  - ST4: one stored value per failure, with reason and facts never apart.
  - One column means every writer names one field, and build step 4 needs no second migration.
  - The `settledAt` binding is rejected:
    - it stores a second copy of `settledAt` (ST4);
    - it compares dates across adapters at millisecond precision;
    - it gives the same answer as the `error` rule.
  - The settle compare-and-set is rejected under CC1, because the adapter does not make it atomic on SQL.
  - DM checks from the first revision stand: one writer per release, `json` keeps new facts free of migrations, and the down migration drops the column.
- **Consequences:**
  - SQL hosts run one generated migration before deploying.
  - After a rollback and a re-upgrade, a stale `failure` can sit on a row until its next start; UPGRADING says so (proposed to the owner).
  - Nobody can query by reason; no consumer does.
  - `error` stays a dead column until the next major, written only as `null` by the current release.
- **Reversible:** no. Once released, the column is in hosts' databases, and removing it takes a major and a host migration. Rolling the plugin back stays safe: older releases ignore the column, and the rule hides what they leave behind.
- **Guarded by:** tests built in build step 3:
  - a collection test that `failure` exists, is optional, and is `json`;
  - a store test that `recordSettled` writes `error: null` in the same write, with `RunSettlement` having no `error` or text field;
  - store tests that `recordQueued` (create and id reuse) and `recordStarted` write `failure: null`;
  - a `toRecord` test that a failed row with a non-null `error` reads `failureReason: null` even when `failure` is set (T5), and that an unknown stored reason reads as null.

#### D7. The generation rule lives in `toRecord`; the text is derived once, at read, for failed rows only
- **Context:**
  - `recordThenNotify.ts:83` stored sanitised text, and `runStateOf.ts:41-43` sanitised it again (R14).
  - Two readers put the text on a response: `runStateOf` and `runToStatusItem`.
  - Finding 2 needs one rule for which generation of a row wins.
  - Seam-trace assumption A4: an abandoned or delivered row must not gain an `error`.
- **Options considered:**
  - strict-atomicity: a `failedMessageOf(row)` helper over a validating failure reader, called by both readers.
  - min-contention: the rule in `toRecord`, which projects `RunRecord.failureReason`, with the text derived at the readers.
  - detect-and-recover: a `failureOf(row)` helper that the readers apply to failed rows.
- **Decision:**
  - min-contention's: `toRecord` is the one place every stored row passes, so no reader can skip the rule.
  - `RunRecord` drops `error` and carries `failureReason` only, which keeps readers off the retired column.
  - `reasonText` is called only for failed rows, as all three priorities agreed. `runToStatusItem` puts `error` only on a failed row.
  - Old rows show the fallback (first revision), and the comment at `toClientErrorMessage.ts:39-40` is corrected.
  - Clears ST4 (one stored fact, one derivation, one rule) and ST1 (no helper with one caller).
- **Consequences:**
  - Old failed rows lose their reason; in production they already showed the generic text.
  - `toClientErrorMessage` stays, for HTTP errors only.
- **Reversible:** yes. The derivation is internal, and stored data is untouched.
- **Guarded by:** checks built in build steps 1 and 3:
  - `RunRecord` has `failureReason` and no `error` (type-check);
  - AC13 under `NODE_ENV=production`, red first;
  - an old-row test;
  - a `runToStatusItem` test that a non-failed row has no `error`;
  - the banned-word test.

#### D1. Facts are read at both edge sites by one table-driven reader, and found through `cause` by one function in core
- **Context:**
  - `asTranslatorError` passes any `TranslatorError` through unchanged, so the advice failures built in `askOpenAI` never met the reader (finding 3 A).
  - The stage wraps an unmarked `TransportError` in `TranslationFailed`, so the facts end up one level down (finding 3 B).
  - Some SDKs nest the status (finding 6).
  - D2 forbids new public codes.
  - `cause` is non-enumerable but readable in code.
- **Options considered:**
  - The first revision: a reader private to `asTranslatorError`, with facts read only from the top-level error.
  - strict-atomicity: an own-file reader with nested status paths and gateway header names, and `TranslationFailed` copying `facts` from its cause, so consumers read the top level only.
  - min-contention: an own-file reader plus `core/errors/factsOf.ts` walking `cause` up to 3 levels.
  - detect-and-recover: the same, with a walk of 4 levels.
- **Decision:**
  - `readProviderFacts.ts` with the append-only access-path table from strict-atomicity and detect-and-recover. It has two callers: `asTranslatorError` and the `askOpenAI` advice sites.
  - `factsOf` walks `cause` up to 3 levels (min-contention), reading only `TranslatorError.facts`.
  - Copying in `TranslationFailed` is rejected: every wrapper, present and future, would have to know to copy, and it adds a property to a class that `onFailed` hands to hosts.
  - Hosts get no public way to name a reason (D2 stands). `docs/PROVIDERS.md` states the shape the edge reads: a numeric `status` and `headers` on the thrown error (proposed to the owner).
  - Clears:
    - CT2: the foreign shape is parsed once, at the edge, and `factsOf` only locates values already parsed;
    - CT3: no foreign field name passes the edge;
    - ST1;
    - ST2: the core reads nothing from `translation-providers`.
- **Consequences:**
  - A new provider layout is one appended row, not a change to existing logic.
  - A host's direct `TranslationProvider` that throws `{code: "transport", status: 429}` is still unclassified (open question).
  - Gateway header names are unconfirmed.
- **Reversible:** yes. The reader and the walk are internal, and the documented input shape is additive.
- **Guarded by:** checks built in build steps 2 and 4:
  - unit tests with the real `openai` classes, with plain objects, and with the nested layouts (`statusCode`, `response.status`, `$metadata.httpStatusCode`);
  - T3 tests: a `schema-rejected` failure carries 400 and its request id into the row and the log, and a 422 wrapped by the stage keeps its facts;
  - the AC12 planted-`sk-` test;
  - the oxlint core zone and `no-payload-boundary.test.ts`.

#### D6. Only the runner states "last attempt"; the verdict is its own field; `startsRetry` marks a Retry round
- **Context:**
  - Finding 4: when the handler ORs the verdict into `lastAttempt`, the log says "last" on attempts that are followed by another, whenever the runner does not enforce the verdict (a host runner, or a failed spike).
  - Finding 5: the log repeats attempt numbers under one reference.
  - `TaskHandlerInput` is public.
  - `queuedAt` has one writer, and many readers that show it.
- **Options considered:**
  - The first revision: the handler ORs `!retryCanHelp` into `lastAttempt`.
  - strict-atomicity: a runner-owned `lastAttempt`, a separate `retryCanHelp`, and the run row's `queuedAt` as the round key, restamped by Retry.
  - min-contention: a runner-owned `lastAttempt`, a separate `retryCanHelp`, and `startsRetry` derived from the row the handler already reads.
  - detect-and-recover: the runner value copied verbatim with the key omitted, and `queuedAt` as the round key.
- **Decision:**
  - min-contention's:
    - the runner alone sets `lastAttempt` (Payload: `isLastAttempt` by locale or by run; sync: `true`), and the log writes `input.lastAttempt ?? null`;
    - `retryCanHelp` is a separate field, added with the verdict in build step 8;
    - `startsRetry` is true when the row read before `recordStarted` was already settled.
  - Each failed attempt gets one `logger.error` in a try/catch in `translateFromRecord`, with:
    - `reference`, `document`, `locale`;
    - `attempt` = the runner's `previousAttempts + 1`;
    - `lastAttempt`, `startsRetry`, `retryCanHelp`, `reason`;
    - `message` only from a `TranslatorError`;
    - `facts` from `factsOf`.
  - It never logs `err` or `cause`, and the notifier's `{err}` branch is removed (standing).
  - The `queuedAt` round key is rejected:
    - no existing write restamps it;
    - restamping adds a second writer (CC3);
    - it changes "queued … ago", "no news since", the newest-run order and `created_at` on `get-document-status`, whose consumers are unknown (CT1).
  - Clears CC3 (one owner of `lastAttempt`), ST4 (`startsRetry` is derived, not stored) and CT1 (an optional field).
- **Consequences:**
  - Attempt numbers follow the runner's count and can repeat across rounds; `startsRetry` marks the boundary.
  - A host runner that omits `lastAttempt` logs `null`.
  - If a start write fails (it predates this change), the next attempt can read `startsRetry: true` wrongly.
- **Reversible:** no. The placement is, but the optional field on a public type is not: removing it needs a major.
- **Guarded by:** tests built in build steps 5 and 8:
  - AC11 and AC12 with a capturing logger;
  - a T7 test: a runner that omits `lastAttempt` logs `null` on every attempt and never `true`;
  - a `startsRetry` test: true on the first attempt after a settled row, false on later attempts;
  - a test that no log line holds `err` or `cause`.

#### D2. Internal reasons only; `TranslationFailureCode` unchanged
- **Context:**
  - `TranslationFailureCode` is public (`provider/index.ts:9`) and reaches hosts through `onFailed`.
  - The public-consumer scenario at `src/__tests__/public-surface/access-and-lifecycle.scenario.ts:37` branches on `code === "transport"`.
  - No requirement needs a new public code.
- **Options considered:**
  - Internal reasons only (thin-contract).
  - Four new public codes, `rate-limited`, `auth-rejected`, `provider-error` and `timeout`, with new error classes (anti-corruption-layer, event-decoupled).
  - Keep `transport` and add an optional public field that names the finer kind (raised when the options were compared).
- **Decision:** internal reasons only.
  - New codes break CT1. The union grows, but the meaning of `transport` shrinks: a 429, 401/403, 5xx or timeout would no longer carry it, and a host that branches on `transport` would silently stop matching. That is a breaking change presented as an addition.
  - They also break ST5: no requirement asks for them.
- **Consequences:**
  - A host cannot branch on 429 by code. The finer kind is in the log and the run record.
  - A public field later is additive.
- **Reversible:** yes. Adding codes or a field later is additive; adding the codes now would have been the one-way door.
- **Guarded by:** two checks, built in build step 2:
  - a type-level test that fails unless `TranslationFailureCode` is exactly the five current literals;
  - a test that every classified provider failure keeps the code it had before.

#### D5. Reference = run handle, on `RunState` `failed` only
- **Context:**
  - The sanctioned note keeps the handle off the wire because cancel and retry act on the run.
  - No route accepts a handle as input: cancel takes the collection address (`cancel/handler.ts:70-75`), and run takes the document address and finds the handle on the server (`run-translation/handler.ts:79-91`).
  - The handle already leaves the server in the enqueue response (`enqueue-translation/model.ts:163-184`).
  - It is a 36-character UUID.
- **Options considered:**
  - `RunState` `failed` only (thin-contract).
  - `RunState` and `DocumentRun` `failed` (anti-corruption-layer, event-decoupled).
  - The Payload job id. Rejected: the sync runner has none.
- **Decision:** `RunState` `failed` only (ST1); R6 asks only for the locale row.
  - The note is revisited for a stated reason: the reference grants nothing, because no endpoint takes a handle, and the handle is already sent at enqueue.
  - The comment at `runStateOf.ts:51-54` is corrected.
- **Consequences:** the document bar shows the reason without a reference. Adding one to `DocumentRun` later is additive.
- **Reversible:** yes. The client and the server ship together.
- **Guarded by:** two checks:
  - a test over every feature's request schema (the set `features/__tests__/everyBodyRouteChecksTheBody.test.ts` lists) asserting that none declares `handle`, built in build step 6;
  - `layersHold.test.ts`, which keeps the client reading only `types/wire`.

D8, minor: the catalogue and the fallback are rewritten. A banned-word test covers "server log", "config", "settings", "`access`" and backticks. The fallback stays its own constant, not a reason.

### Build sequence
2026-12-14 — decided by the owner: the remaining work is built in two runs, not eight, and one pull request opens only when the whole task is built; each run ends in a local commit. A run therefore spans more than one task step. Former build step numbers stay in the parts below, and the ADRs' "built in build step N" refer to those former numbers.

1. Catalogue (task step 1): the six internal reasons, the rewritten total `REASON_TEXT`, the new fallback and `reasonText`, plus the banned-word test. Tests that pin the old texts are updated. · covers: R5 · incremental

2. **Run A (task steps 1 and 2)** — the plugin names what went wrong and a failure can be traced: classification at the edge, the stored reason and the text derived once, safe details, the per-attempt log, the reference · covers: R1, R8, R9, R14, R4, R2, R7, R6 · big-bang for SQL hosts where a part says so
   - (former build step 2) Edge classification (task step 1):
        - `readProviderFacts.ts` with the access-path table, read for status and timeout;
        - `asTranslatorError` marks the reason;
        - `askOpenAI` marks the two advice failures;
        - tests with the real SDK classes, plain objects and nested layouts;
        - the D2 type pin and the "codes unchanged" test;
        - the `docs/PROVIDERS.md` line about the error shape the edge reads, proposed to the owner.

        · covers: R1, R8, R9 · incremental
   - (former build step 3) Store the reason and derive the text once (task step 1):
        - the `failure` json column (collection, types, `noProgressYet`, `recordStarted`);
        - `recordSettled` writing `error: null` in the same write;
        - `RunSettlement` with no text field;
        - `toRecord` projecting `failureReason` under the generation rule;
        - `recordThenNotify` writing the reason;
        - `runStateOf` and `runToStatusItem` deriving through `reasonText` for failed rows only;
        - the comment fix at `toClientErrorMessage.ts:39-40`;
        - tests: AC13 red first, AC7, the old-row test, the T5 rollback-row test;
        - UPGRADING text (the migration; a stale `failure` after a rollback) and README text, proposed to the owner.

        · covers: R14, R4 · big-bang (SQL hosts run the migration before deploying; the down migration drops the column)
   - (former build step 4) Details kept (task step 2):
        - `ProviderFacts` and `TranslatorError.facts`;
        - the reader widened to the request id (charset, length, `sk-` rejection, header names) and retry-after (clamped);
        - the `askOpenAI` advice sites attach facts;
        - `factsOf`;
        - settle stores the facts inside `failure`, with no schema change;
        - tests: AC4, the T3 tests, and AC12 for the run record and the job record.

        · covers: R2 · incremental
   - (former build step 5) Every attempt logged (task step 2):
        - optional `TaskHandlerInput.lastAttempt`, set by the Payload runner (through a `model/` file, so the frozen file does not grow) and the sync runner;
        - a try/catch and the safe projection in `translateFromRecord`, with `startsRetry`;
        - the notifier's `{err}` branch removed;
        - tests: AC11, AC12 for the log, the T7 test, the `startsRetry` test.

        · covers: R7 · incremental
   - (former build step 6) Reference (task step 2):
        - `RunState.failed.reference`;
        - `runStateOf` mapping the handle;
        - `LocaleStatus` showing it as selectable text;
        - the handle comment fixed;
        - tests: the "no route accepts `handle`" guard and AC10.

        · covers: R6 · incremental

3. **Run B (task step 3)** — retries spent only where they help: the spike first, the retry verdict, the futile stop and reopen if the spike passes, the README text · covers: R12, R7, R13 · big-bang for SQL hosts where a part says so
   - (former build step 7) Spike (task step 3), red first, in apps/dev on payload 3.90.1 and on the peer floor 3.76. It checks:
        - AC5 call counts;
        - the first Retry after a futile stop runs the job with the two-write reopen;
        - a Retry after a futile stop makes no provider call for a locale already delivered;
        - the hook rule on 3.76.

        It decides whether build step 9 is built. · covers: R12 · incremental
   - (former build step 8) Retry verdict (task step 3), built whatever the spike shows:
        - `core/errors/retryCanHelp.ts` with the total `Record`;
        - the log's separate `retryCanHelp` field.

        · covers: R7, R12 · incremental
   - (former build step 9) Futile stop and reopen (task step 3), only if the spike passes:
        - the verdict passed into `owedIfGaveUp`;
        - report, then `JobCancelledError`, with the frozen workflow file kept at its size;
        - `store/reopenJob.ts` replacing `clearPickerBlockers`, with `still-stopped` answered as `already_completed`;
        - tests: AC5, the first-click Retry test, the no-redo test, the `reopenJob` unit tests.

        · covers: R12 · incremental
   - (former build step 10) README text proposed to the owner (task step 3):
         - the client's `maxRetries` is what waits out a rate limit, and `0` turns it off;
         - the call-volume note (50 jobs × 4 calls);
         - the Retry budget rule from D4, as the owner confirms it.

         · covers: R13 · incremental

### Open questions / unresolved
- **Retry budget.** Assumed: unchanged — a Retry gets the attempts the run had not used, and a run that used them all gets one more. Owner to confirm.
  - A fresh budget per Retry would need a mechanism this design rejects. Emptying Payload's log redoes landed work (CC2), and trimming only failed entries leaves the run-level `totalTried` column, so it does not reset the budget. Deleting and re-queuing the job leaves a window with no job.
  - If the owner wants a fresh budget, D4 is reopened.
  - Blocks: only the budget sentence of build step 10.
- **The D4 mechanism on the peer floor.** `JobCancelledError` from the workflow catch, and the hook rule behind the reopen, are read on 3.90.1 only. Blocks: build step 9 waits for build step 7. If the spike fails, only build step 8 ships, and R12 returns here.
- **Rollback is supported, with a known trace.**
  - While rolled back, the older `get-document-status` returns a failed row without `error` if the current release settled it.
  - After a re-upgrade, a stale `failure` can sit on a row until its next start, hidden by the `error` rule.
  - Owner to confirm the UPGRADING wording. Blocks: none.
- **Two Retry clicks, or a job claimed twice.** Payload's job claim is a read and then a write on SQL, so both can run one job. This predates the change. Owner to decide whether it is in scope. Blocks: none.
- **A failed start or settle write.** It predates the change. On the futile path a failed settle leaves the row "running" while the job is cancelled; a Retry reopens and reruns it. Blocks: none.
- **Request ids through the gateway.** `apim-request-id` and `x-ms-request-id` are read, but the gateway's header names and its retry-after are unconfirmed. Affects build step 4.
- **A 429 with `insufficient_quota`** — decided by the owner (2026-12-14): not told apart for now; it reads and retries as a rate limit.
- **Permission reasons** (`permission-denied`, `requester-missing`, `source-unreadable`) — decided by the owner (2026-12-14): they stay retried.
- **Other 4xx statuses** (400, 404, 409, 422) still read as `service-unreachable`; their status and request id are now kept. A "request refused" reason is possible, but no requirement asks for one.
- **A direct `TranslationProvider`** that throws `{code: "transport", status: 429}` is not classified (D1).
- **Old development databases** keep raw messages in `error`. These are never shown again, and scrubbing them is the owner's call.
- **The consumers of the `get-document-status` HTTP route** are unknown, so its behaviour is kept: `error.message` stays on failed rows.

### Accepted deviations (if any)
None.

### Rejected / grafted (for the record)
- Every priority met the in-scope requirements and walked the traces. Scored against the ask:
  - min-contention: high on placement, ownership, writer ordering and contract;
  - detect-and-recover: low on retry behaviour and ownership, because it edits Payload's log and restamps `queuedAt`;
  - strict-atomicity: low on atomicity, retry behaviour and ownership, because its compare-and-set does not hold on SQL and it empties Payload's log.
  - min-contention is the spine.
- Rejected:
  - Emptying the job log and zeroing `totalTried` on Retry (strict-atomicity): CC2 and CT3. It removes the succeeded entries that keep landed work from being redone, and Payload's own job update refuses to write an empty log.
  - The direct database write on the job row as a compare-and-set (strict-atomicity): CC1, because the SQL adapter reads ids and then writes each by id.
  - The settle as a compare-and-set (strict-atomicity, and min-contention's optional one): CC1, for the same reason.
  - The `failure.settledAt` binding (strict-atomicity): ST4, a second copy of `settledAt`; the `error` rule gives the same answer with no new data.
  - Trimming failed log entries for a fresh budget (detect-and-recover). The run-level `totalTried` column is untouched, so the budget does not reset. The edit relies on how Payload derives task status from its log (CT3).
  - The guard `hasError: true, processing: false` on the reopen (detect-and-recover): it would refuse the stale-processing Retry that `run` supports today.
  - `queuedAt` as the round key (strict-atomicity, detect-and-recover): CC3 and CT1.
  - Copying facts in `TranslationFailed` (strict-atomicity): every wrapper must know to copy.
  - "If the stop spike fails, ship the reopen and the budget" (strict-atomicity): the reopen exists only for jobs the stop cancels.
- Grafted:
  - from strict-atomicity: the settle writing `error: null` in the same write; nested status paths and gateway header names in the reader;
  - from detect-and-recover: the reopen in its own `store/` file; the honest answer for a job that stays stopped, mapped to `already_completed`; the build split into spike, verdict and stop;
  - from min-contention: the reopen by a second write; the unchanged budget; one json `failure` with the `error` rule in `toRecord`; `factsOf` with a 3-level walk; a runner-owned `lastAttempt` logged as `null` when absent; `startsRetry`.
- Missed-shape check: no form that none of the three priorities proposed is both tied to a decision point and forced by a named constraint.
- The first revision's record stands for D2, D5 and D8:
  - new public codes and classes rejected under CT1 and ST5;
  - required handler-input fields rejected under CT1;
  - a reference on `DocumentRun` trimmed under ST1;
  - old rows shown as the fallback.

### Next
No new seam is added, so a full seam trace is not needed again. Concurrency is loaded and three seams change behaviour, so a seam walk of those seams is recommended before build step 1:
- the Retry reopen: retry endpoint → queue, with the hook and `stop`;
- the settle: settle → run record, with two releases;
- the rollback read: run record → readers through `toRecord`.

## Progress

- Step 1 — built 2026-12-14 · contract: 2026-12-14-provider-failures-say-what-happened.step-1.task.md · the catalogue: six new internal reasons, every editor text and the fallback rewritten, `reasonText(reason | null)`; all criteria met.
  For the next step: build in a worktree of its own; the main checkout is shared with other sessions, and their uncommitted work there broke six tests and the type-check of this package that pass on a clean tree. The duplicate-import lint warning in `toClientErrorMessage.ts` predates this task.
