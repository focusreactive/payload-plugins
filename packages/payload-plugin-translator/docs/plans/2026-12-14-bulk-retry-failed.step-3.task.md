Build step: ./2026-12-14-bulk-retry-failed.design.md #3

## Task — step 3: server inside — port, store, rule and plan

## Requirements / Task restatement

Build sequence step 3 of the bulk retry design, covering R2, R3, R5, R6, R7 and R8. It builds everything the route of step 4 stands on and nothing that is reachable from a request: no route, no status field, no client, no README.

One contract, built in two passes. Each pass is reviewed on its own before the next starts.

**Pass 1 — moves that change no behaviour.** The existing tests are the baseline and are not edited.

- `payload-jobs-runner/store/findOwnJobs.ts` takes `findRawJobs` and `ownJobs` out of `PayloadJobsTaskRunner.ts`; `store/reclaimStaleJobs.ts` takes the body of `reclaimStaleJobs`. The class keeps one-statement calls into them.
- The row mapping (`toRecord`, `text`, `moment`) leaves `RunRecord.store.ts` for a sibling file, so the store has room for three new members and stays under both ceilings (71 of 80 statements, 7 of 8 functions today).
- The helpers at the top of `testing/TaskRunner.invariants.ts` move to a sibling file. The file has no slack (226 statements, frozen at 226), and pass 2 must call the reopen checks from it.
- `modules/runs/progressColumns.ts` and `modules/runs/retryableOutcomes.ts` are introduced, and the existing readers switch to them: `recordQueued` (`noProgressYet`), `recordStarted`, and `findLiveOrUndeliveredSince` (the `["failed", "abandoned"]` list). Same columns and same list in the same order as today, which `store.test.ts` already pins.

**Pass 2 — new logic.**

- Port: `TaskRunner.reopen?`, `RunnerCapabilities.reopen?`, `ReopenAnswer`; `model/reopenVerdict.ts`; `reopenJobs.ts`; the provider declares `reopen: true`; `testing/reopen.invariants.ts`; the real-database tests of `reopenJob` and `reopenJobs` that step 2 handed over.
- Store: `findByDocuments`, `findRetryCandidates`, `recordRequeued`.
- Guard: `payload-jobs-runner/__tests__/every-jobs-store-call-has-a-reason.test.ts`, the scan of the `JobsStore` slice calls (owner decision 2026-12-15).
- Rule and plan: `modules/runs/retryableRuns.ts`, `modules/runs/runsOfDocuments.ts`, `features/_lib/retryableForCaller.ts`.

What step 2 handed over, and where it lands:

- `reopenJob` answers `reopened | gone | still-stopped | moved`, and `moved` carries the job read again after a guarded miss. `reopenVerdict` classifies `moved.job`.
- The real-database test of `reopenJob` is written here, through `reopenJobs`.
- Step 2's AC17 (the security checker cannot see Local API calls made through the `JobsStore` slice) is answered by the owner (Decisions by the owner, 2026-12-15): keep the slice, and add one in-package scan test, AC32.

Out of scope: the route, `putBackChunk`, `chunkVerdict`, the status field, the wire types, the client, the README and docs. Nothing in this step is reachable from an HTTP request, so no behaviour changes for a host. The provider declares `reopen: true`, but `createTranslationRoutes.ts` reads only `stop` and `run`, so no route is registered.

The seam-trace scenarios that fall inside this step, and what each one asks of it:

| Scenario | What this step must provide | Criterion |
|---|---|---|
| T2, round 2 (a fast re-failure with an abandoned sibling) | `recordRequeued` writes a stale sibling on its own and reports the partial match; a row settled after the bound is left alone | AC17 |
| R2 (two clickers) | a requeue whose rows all settled after the bound answers `[]`; a second reopen of an open job writes nothing and answers `already_open` | AC17, AC10 |
| T3 (a new run admitted after the plan) | the rule, applied again to fresh rows, answers `live` | AC20 |
| F3 (discovery crowded by superseded failures) | paged discovery past rejected documents, and past other editors' runs for a caller without `manageJobs` | AC22 |
| finding 3 (the run was delivered before the requeue) | `reopen` answers a completed job `already_completed`, a deleted one `not_found`, and writes neither | AC8, AC9 |
| finding 4 (the recheck read is cut at 500 rows) | one reader with the per-document fallback, usable by the plan now and by the recheck in step 4; a document with no rows is `not_retryable` | AC21, AC20 |
| finding 5, job side (a throw in one handle) | `reopen` answers `error` for that handle, logs it, and goes on | AC11 |
| finding 6 (`more` when a read comes back full) | the plan sets `more` for the cap, the budget and a full fallback read | AC22 |
| finding 7 (two lists kept in several places) | one exhaustive owner for the outcomes, one for the progress columns | AC4 |
| N1 and T2b (a chunk cut off; a requeue inside the give-up tail) | route level, step 4 | — |

## What already exists — platform · installed · project · verdict

- **Installed (Payload 3.90.1).**
  - `db.updateMany` with `returning: true` answers the changed rows, and `[]` when nothing matches, on SQLite and Postgres (spike V6). Mongo is not verified.
  - `payload.find` answers `hasNextPage` with `page` and `limit`; that is what `truncated` and the paging read.
  - The security checker is type-aware and reports only members declared on `BasePayload`; a structural slice such as `JobsStore` is invisible to it (`packages/security-check/src/rules.ts`, `isBasePayloadSymbol`).
- **Project.**
  - Step 2: `store/reopenJob.ts`, `JobsStore.shapes.ts`, the fake jobs collection and `matchesWhere` in `payload-jobs-runner/__tests__/fixtures/`.
  - Reused unchanged: `authorisedToStart`, `assignmentsFromRows`, `newestRun`, `reportedRuns`, `visibleIds`, `ofHandles`, `pointerOf`, the `Payload`-typed reads in the runner.
  - The kit: `assertTaskRunnerContract` and the lying-runner fixtures (`testing/__tests__/fixtures/runnerClaims.fixture.ts`), already called against the real runner in `apps/dev/src/integration/translator/task-runner-contract.int.test.ts`.
  - The published-surface guards: `an-implementer-can-name-every-type.test.ts` fails when a type named in a published signature is not published, and `the-published-set-is-written-down.test.ts` lists each entry point's names.
  - The size test and its frozen list (`a-file-stays-small-enough-to-read.test.ts`). Measured today: `TaskRunner.invariants.ts` 226 (frozen 226), `PayloadJobsRunnerProvider.ts` 97 (frozen 97), `PayloadJobsTaskRunner.ts` 86 (frozen 88), `RunRecord.store.ts` 71 and 7 functions.
  - The step 1 prototypes (`apps/dev/src/integration/translator/spike/{reopenJobs,requeue,retryable}.ts`) are drafts of this logic and are scheduled for deletion; the production code is written from the design's contract, not copied.
- **Verdict.** Every piece of logic here is new; its data, reads and writes are the existing ones. The stub run-record store and the fake jobs collection cannot express the scenarios above today (see Decisions), so both are extended.

## Decisions

- **Two passes, one contract, a review between them.**
  - Chosen: pass 1 holds only changes whose observable behaviour is fixed by tests that already exist, with those test files left unedited; pass 2 holds everything that adds a behaviour.
  - Lost: moving and building in one diff, which hides a behaviour change inside a move; and a separate step for the moves, which the design rejects because both halves serve one contract.
  - Constraint: the frozen size ceilings force three of the moves before the new members have a place to go (design step 3 text).
- **`ReopenAnswer` is a published type.**
  - Chosen: `ReopenAnswer = "reopened" | "already_open" | "already_running" | "already_completed" | "not_found" | "still_stopped" | "error"`, defined in `task-runner/types.ts` beside `RunResult`, re-exported from `runner/index.ts`, and added to the written list of `runner/index.ts` in the published-set test. `TaskRunner.reopen?(handles: AuthorisedHandle[]): Promise<ReopenAnswer[]>` answers one value per handle, in the order of the input; the contract says so in its comment.
  - Lost: keeping it internal until a scratch consumer fails (design D1). The existing guard `an-implementer-can-name-every-type` is that consumer, run mechanically: a published method signature that names an unpublished type fails it, so the code settles the question. An inline literal union was the other way out; it loses the name a runner author writes in a class.
  - Lost: an answer keyed by handle. A handle is never parsed and only compared, so positional order would do, but positional answers cost the runner author nothing and keep `RunResult`'s plain shape; the kit asserts the length.
  - `@since 2.2.0`: the latest tag is 2.1.0 and a new optional port member is a minor. Confirmed with a release dry run when the step finishes.
  - Constraint: package guide, "What goes into `src/index.ts`", and the published-surface guards.
- **`reopenVerdict` has no stale branch, and it is used twice.**
  - Chosen: a pure `(job: PayloadJob | undefined) → "not_found" | "already_completed" | "already_running" | "already_open" | "stopped"`. Completed wins over everything (`completedAt` set). A job that reads `processing` is `already_running` whether or not its claim is stale. Open is `hasError` false and not processing. Stopped is `hasError` true, not processing, not completed. It classifies a job found before any write (a job seen open or processing is never written) and `moved.job` after a guarded miss.
  - Lost: a stale-claim branch in the verdict. D1 keeps taking over a stale claim with `run()`, so `reopen` never acts on one; the verdict then needs no `staleJobTimeoutMs` and `reopenJobs` takes no config beyond the workflow name.
  - Constraint: D1 ("a claim that has gone stale counts as `already_running`"); step 2 (`model/` classifies, `store/` does not import `model/`).
- **`reopenJobs` always answers, and never throws.**
  - Chosen: `reopenJobs(payload, workflowName, handles)`. It drops duplicate handles before doing anything and answers each position from the one operation. It reads jobs in chunks of 100 handles through `findOwnJobs`, classifies each, writes only the ones that read stopped (`reopenJob` with `onlyIfStopped`), at concurrency 10 (a local constant; the one in the frozen runner file is not imported). A throw while reading a chunk answers every handle of that chunk `error`; a throw on one handle's write answers that handle `error`; each is logged through `payload.logger?.error?.` with the handle. A handle with no job, or whose job has no readable pointer, is `not_found`. `reopenJob`'s `gone` is `not_found`, `still-stopped` is `still_stopped`, `moved` goes through `reopenVerdict`.
  - Lost: letting a throw out and having the route sort it out. Finding 5 of the design states one handle's throw is `could_not` and the click goes on, and a port that rejects for one of 25 handles would take the other 24 answers with it.
  - Lost: one read per handle (CC5 in the design, 500 reads for 500 runs).
- **`findByDocuments` answers `{ rows, truncated }`, not bare rows.**
  - Chosen: the store knows its read ceiling (500 rows) and `result.hasNextPage` says whether it cut; a caller that has to fall back, or to report `more`, needs that fact, and a caller outside the store cannot recompute it. `truncated` is true when Payload reports a next page.
  - Lost: bare rows as the design text reads, which leaves "a fallback read came back full" (finding 6) undecidable from outside, and forces every test double to share the store's constant.
  - Constraint: design D4 (the fallback and `more`); a stub store can then set its own tiny ceiling.
- **`runsOfDocuments` is the one reader with the fallback.**
  - Chosen: `modules/runs/runsOfDocuments.ts`, `(store, slug, ids) → { rows, truncated }`. It reads chunks of 50 ids through `findByDocuments`; a truncated chunk is read again one document at a time; a document read that is still truncated sets `truncated` and its rows (the newest 500 by `queuedAt`, which always include the newest run) are used.
  - Callers: `retryableForCaller` now, and step 4's recheck and heal, which the seam trace (finding 4) requires to read the same way. A document with no rows comes back with no rows, and the rule answers `not_retryable` for it.
  - Lost: the fallback inside `retryableForCaller`, which step 4 could not reach without importing another feature.
- **`retryableRuns` answers a verdict, and carries what the verify step compares against.**
  - Chosen: pure, per document, `(rows, since) → { verdict: "retry"; handle; bound; owed } | { verdict: "live" } | { verdict: "not_retryable" }`.
    - Any live row of the document, in any run, is `live` (R7; admission refuses new work on such a document, so a live row beside a failed newest run means something else is in flight).
    - The newest run is `newestRun(rows)` over every row, cancelled ones included, as the document Retry does.
    - A cancelled row in the newest run, no row of the newest run in `RETRYABLE_OUTCOMES`, or none of them settled after `since`: `not_retryable`. An empty `rows`: `not_retryable`.
    - Otherwise `retry`, with `bound` the maximum `settledAt` over all the run's failed and abandoned rows, and `owed` their keys (`handle` and `targetLng`), which is the set the verify step of step 4 compares the matched rows with.
    - A run with only abandoned rows counts as failed (owner decision 2026-12-14).
  - Lost: returning only `{ handle, bound }` as the design text does. The recheck in step 4 needs the expected rows from the same read that produced the bound; a second derivation of them would be a second copy of the rule.
- **`retryableForCaller` and its budget.**
  - Chosen: `features/_lib/retryableForCaller.ts`, `({ req, collectionSlug, runs, mayManageJobs, since, cap }) → { toReopen: { handle; bound }[]; skipped: { no_right; live; not_retryable }; more }`. It takes only what it uses, not a route config.
    - Pages `findRetryCandidates` by `-settledAt`, 500 rows per page; per page it groups by document and drops documents already seen, reads their rows through `runsOfDocuments`, applies `retryableRuns`, drops documents the caller cannot read with `visibleIds` (not counted anywhere), then calls `authorisedToStart` once for the page's candidates (one call, not one per run).
    - It stops when accepted runs reach `cap + 1`, when 1500 documents have been examined (checked after each chunk of 50, so never more than 1500), or when the pages end.
    - `toReopen` holds at most `cap` runs. `more` is true when the cap dropped a run, when the budget stopped the read while rows remained, or when a fallback read came back truncated.
    - `no_right` counts runs `authorisedToStart` refused, other editors' runs included; there is no filter on the requester.
  - `cap` is the host's `maxDocumentsPerRequest` (default 500, the figure the spike measured), passed in by the caller. The design lists D6 (caps, chunking, the answer's shape) but gives it no decision text; this is the reading of it (Open question 2).
  - Lost: a requester filter on discovery (hides other editors' runs from the access check, so R6 would not be counted); separate budgets for the count and the click (they would disagree, R4).
- **The test doubles are extended so each scenario can be written.**
  - The in-memory run-record store (`runs/__tests__/fixtures/inMemoryRunRecordStore.ts`) takes options for a page size and a read ceiling; holds several runs per document and several rows per run with their own `settledAt`; sorts and pages `findRetryCandidates` like the real store; reports `truncated` from its ceiling; implements `recordRequeued` per row with the guard, returning the matched keys; counts every call; and offers a hook that runs between `recordRequeued`'s select and its write, so a concurrent settlement or start can land inside it.
  - The `vi.fn` store double (`storeDouble`) gains the three members (its type is derived from the interface, so the compiler requires it).
  - The fake jobs collection gains `in` on `id` and on the dotted `input.handle`, a stale and a fresh `updatedAt`, an `afterFind` hook (a claim or a deletion between the read and the write), a per-call failure for a given write or read, and records the largest number of calls in flight, so chunking and the concurrency bound are measurable.
  - The access and visibility stubs for the plan are literals with per-user data, so one world can hold runs of three requesters.
  - Constraint: a double that holds one run per document or answers every write with a fixed value cannot show T2, R2 or F3; AC19 tests the doubles themselves.
- **The slice stays, and one in-package test stands in for the checker's blind spot.**
  - Chosen: a test `payload-jobs-runner/__tests__/every-jobs-store-call-has-a-reason.test.ts` reads every `.ts` file of `payload-jobs-runner/store/` (the slice type's own file excluded), finds the names declared with the type `JobsStore`, and fails on any call on one of them (`name.method(`) whose line above does not carry `security-allow local-api:` followed by a reason. It mirrors the checker's rule for the one slice that exists. Owner decision 2026-12-15.
  - Lost: teaching the checker about slice types (another package's rule, and it needs a way to tell a Payload slice from an array's `find`); typing the parameter as a `Pick` of `Payload` (not verified, and the fake would need a cast of overloaded methods); accepting the blind spot as step 2 left it.
  - A second slice elsewhere needs its own entry or the checker change; this test names the one directory.
- **No call is added through the `JobsStore` slice.**
  - `findOwnJobs` and `reclaimStaleJobs` keep taking the real `Payload`, so the checker keeps seeing them; `reopenJobs` hands the same `Payload` to `reopenJob`, whose two slice calls (`jobs.update`, `jobs.find`) are the ones step 2 left. The count of slice calls stays 2.
- **Docs for runner authors are proposed, not written.** The `TaskRunner` interface comment, the `runner` entry of `docs/API.md` and the runner paragraph of `docs/UPGRADING.md` change with the port. The wording is proposed to the owner together with the README text in step 5 (R10).

## Acceptance Criteria

`P` means `cd packages/payload-plugin-translator`. `I` means `cd apps/dev`, with the plugin rebuilt first (`bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` from the repository root), and `IT` is `DB_ADAPTER=<db> bunx vitest run -c vitest.integration.config.ts` for `<db>` in `sqlite` and `postgres`; an integration criterion is met only when it passes on both. File names below name a role and may change in the build; every `-t` pattern must match at least one case (the run says `passed`, never `skipped`, never `No test found`).

Baselines recorded before the work (pre-flight): task-runner 20 files, 181 passed, 9 skipped; runs 12 files, 141 passed; testing 2 files, 11 passed; features 79 files, 709 passed; `src/__tests__` 52 files, 782 passed; `check-types` clean; integration `task-runner-contract` 25 passed on SQLite and on Postgres.

### Pass 1 — moves

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | — | The runner reads and writes through the moved code: `findOwnJobs.ts` and `reclaimStaleJobs.ts` exist under `payload-jobs-runner/store/`, and `PayloadJobsTaskRunner.ts` no longer defines `findRawJobs`, `ownJobs`, or the update inside `reclaimStaleJobs`. | `grep -cE "findRawJobs\(|ownJobs\(|collection: JOBS_COLLECTION, *depth: 0, *where: \{ *and: \[ *this" <PayloadJobsTaskRunner.ts>` and `ls <store>/findOwnJobs.ts <store>/reclaimStaleJobs.ts` | the grep count is `0` for definitions (calls into the moved functions are allowed and counted by the next AC); both files exist |
| AC2 | — | The moves change no behaviour: every test file that existed before pass 1 is unedited, and the suites give the same counts. | `git diff --name-status <pass-1 base> -- 'packages/payload-plugin-translator/src/**/__tests__/**' \| grep -v '^A'`; `P: bunx vitest run src/server/modules/task-runner src/server/modules/runs src/testing src/server/features src/__tests__` | the diff command prints nothing (only added files); counts are at least the baselines (181 + 9 skipped, 141, 11, 709, 782) and no test fails |
| AC3 | — | The size ratchet moves down: `PayloadJobsTaskRunner.ts` and `TaskRunner.invariants.ts` are measured below today's counts, their frozen entries are set to the measured values, `RunRecord.store.ts` measures at most 80 statements and 8 functions with no frozen entry, and no entry is added. | `P: bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts`; read the `FROZEN` entries of the two files | green; the two entries are lower than 88 and 226; the store has no entry |
| AC4 | R2 | One owner for each list. `progressColumns.ts` exports `clearedByRestart` (`settledAt`, `outcome`, `error`) and `clearedByRequeue` (those plus `startedAt`, `attempts`); `retryableOutcomes.ts` holds an exhaustive `Record<RunOutcome, boolean>` and `RETRYABLE_OUTCOMES` derived from it, in the order `["failed", "abandoned"]`. `recordQueued`, `recordStarted` and `findLiveOrUndeliveredSince` read from them, and the old `noProgressYet` and the literal list are gone. A new outcome does not compile until decided. | unit tests for both modules (`P: bunx vitest run src/server/modules/runs/__tests__/progressColumns.test.ts src/server/modules/runs/__tests__/retryableOutcomes.test.ts`); the unedited `store.test.ts` (it pins `attempts: null` and `outcome: { in: ["failed", "abandoned"] }`); `grep -c "noProgressYet" <RunRecord.store.ts>`; mutation: delete one key of the record, run `P: bun run check-types`, restore | tests green; the grep is `0`; the mutation makes `check-types` fail naming `retryableOutcomes.ts`; after the restore it is clean |

### Pass 2 — port and Payload implementation

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC5 | R8 | The port carries `reopen`: `TaskRunner.reopen?(handles: AuthorisedHandle[]): Promise<ReopenAnswer[]>` and `RunnerCapabilities.reopen?: boolean`, each with `@since 2.2.0`; `ReopenAnswer` is published from `runner/index.ts` and listed in the published-set test; a hand-written runner in the public-surface scenario implements `reopen` using only published names. | `P: bunx vitest run src/__tests__/public-surface`; `grep -c "reopen" src/__tests__/public-surface/own-runner.scenario.ts`; `P: bun run check-types` | the suite is green; the grep is at least `2` (today `0`); no type error |
| AC6 | R6, R8 | `reopen` takes only `AuthorisedHandle[]` and answers `ReopenAnswer[]`: a plain `string[]` does not compile and a handle that was not admitted cannot be passed. | `P: bunx vitest run src/__tests__/public-surface/the-runner-types-are-narrow.test.ts -t "reopen"` (a `@ts-expect-error` case and an `expectTypeOf` case) | exit 0, the cases run |
| AC7 | R8 | `reopenVerdict` classifies every state: `undefined` is `not_found`; `completedAt` set is `already_completed`, including when `hasError` is also true; `processing` true is `already_running` with a fresh and with a stale `updatedAt`; `hasError` false and not processing is `already_open`, with `processing` null or missing read as false; `hasError` true, not processing, not completed is `stopped`. | `P: bunx vitest run src/server/modules/task-runner/payload-jobs-runner/__tests__/reopenVerdict.test.ts` | exit 0, one case per state, at least 7 |
| AC8 | R2, R8 | `reopenJobs` answers one value per handle in input order for a mixed set: a stopped job `reopened`, a job Payload marked cancelled `reopened` after two writes, an open job `already_open`, a processing job `already_running`, a completed job `already_completed`, an unknown handle `not_found`. | `T -t "answers each handle"`, where `T` is `P: bunx vitest run src/server/modules/task-runner/payload-jobs-runner/__tests__/reopenJobs.test.ts`, on the fake jobs collection | exit 0, the case runs; the answers equal the expected list |
| AC9 | R2, R8 | `reopenJobs` writes only a job it saw stopped: the open, processing, completed and unknown cases of AC8 cause zero `update` calls; it never executes: `payload.jobs.run`, `runByID` and the task handler have zero calls in every case. A job deleted between the read and the write answers `not_found`; a job opened by another actor in that gap answers `already_open`; one claimed in that gap answers `already_running` and its claim is intact afterwards; both writes of a cancelled job are guarded. | `T -t "writes only a stopped job"`, `T -t "never executes"`, `T -t "changed between the read and the write"` (three cases: deleted, opened, claimed), `T -t "guards both writes"` | exit 0, every case runs |
| AC10 | R2 | A second `reopenJobs` call on the same handles does not answer `reopened`: the job it opened reads `already_open`, and no write is made. The same handle twice in one call causes one write and one answer, repeated at both positions. | `T -t "a second call"`, `T -t "a duplicated handle"` | exit 0, the cases run |
| AC11 | R8 | Errors are answered, not thrown. A throw on one handle's write: that handle `error`, the others answered as usual, one `logger.error` naming the handle. A write that answers `errors`: `error`. A throw while reading a chunk: each handle of that chunk `error`, other chunks answered. The call never rejects. | `T -t "a failure is an answer"` (three cases) | exit 0, three cases run |
| AC12 | R8 | Reads are chunked and writes bounded: 250 handles cause 3 reads of at most 100 handles each; at most 10 writes are ever in flight, and more than one is (the bound is reached, not just respected). | `T -t "reads in chunks"`, `T -t "writes at most ten at a time"`, using the fake's call and in-flight recording | exit 0, both cases run |
| AC13 | R6, R8 | `reopenJobs` touches only the plugin's own jobs: a job of another workflow whose `input.handle` equals the asked handle is not written and answers `not_found`; every read and write carries the workflow slug taken from the runner's config. | `T -t "another workflow's job"` | exit 0, the case runs |
| AC14 | R8 | The runner and provider wire it: `PayloadJobsTaskRunner.reopen` is one statement calling `reopenJobs`; the provider's capabilities literal declares `reopen: true` beside `stop` and `run`; the sync runner declares and implements no `reopen`. | `P: bunx vitest run src/server/modules/task-runner`; `grep -c "reopen" <SyncTaskRunner.ts> <SyncRunnerProvider.ts>` | green; the count is `0` for both sync files; a provider test asserts `capabilities` equals `{ stop: true, run: true, reopen: true }` and a runner test asserts `typeof runner.reopen === "function"` |
| AC15 | R8 | The conformance kit checks `reopen` when it is declared: one answer per handle, in order; a spent handle answers `not_found`; reopening a queued run reports no terminal event (it never executes) and a second reopen does not answer `reopened`; the existing check "implements every capability the provider declares, and nothing it denies" covers `reopen`. The kit is called from `assertTaskRunnerContract` without growing its frozen size. | `P: bunx vitest run src/testing src/server/modules/task-runner/sync-runner`; `I: IT src/integration/translator/task-runner-contract.int.test.ts` | green; the integration file passes on SQLite and Postgres with more than the 25 baseline cases, and no existing title is missing |
| AC16 | R8 | The kit discriminates. Fixture runners that lie are each failed on the right check: declares `reopen` without implementing it; implements it and declares nothing; answers the wrong number of answers; executes during `reopen` (reports `delivered`); answers `reopened` twice for one handle. The honest runner passes all five. | `P: bunx vitest run src/testing/__tests__/theKitCatchesARunnerThatLies.test.ts` | exit 0; each lying runner has its named check `failed`, the honest one `passed` |

### Pass 2 — store

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC17 | R2 | `recordRequeued(handle, bound)` clears the progress of exactly the run's rows that are failed or abandoned and settled at or before `bound` (`clearedByRequeue`), and answers their keys. Left alone: a row settled after the bound, a started (live) row, a delivered row, a cancelled row, another run's rows. Nothing matching answers `[]`, not `null`. T2: the stale abandoned sibling matches on its own and the answer is the partial set. R2: every row settled after the bound, so the answer is `[]`. | unit tests on the store with a mocked Payload pinning the `where` (handle, `outcome in RETRYABLE_OUTCOMES`, `settledAt <= bound`), the data and `returning: true`; and `I: IT src/integration/translator/record-requeued.int.test.ts` on a real run-record collection (Mongo is also run and reported, outside this criterion: design Open question 8) | both pass; the integration cases include one for each row kind above and the T2 and R2 shapes |
| AC18 | R3 | `findRetryCandidates(slug, since, page)` answers one page of at most 500 rows of the collection whose outcome is in `RETRYABLE_OUTCOMES` and `settledAt` is after `since`, sorted `-settledAt`, with `hasNextPage` true exactly when more rows exist. `findByDocuments(slug, ids)` answers every row of the named documents with `truncated` true exactly when Payload reports a next page. Both read through the existing `rows` bounds and carry the plugin's security reasons. | store unit tests with a mocked Payload (`where`, `sort`, `limit`, `page`, `hasNextPage` forwarded); `I: IT` on a real collection with 501 candidate rows (page 1 has 500 and `hasNextPage`, page 2 has 1) and a document with 501 rows (`truncated`) | both pass |
| AC19 | R3 | The doubles can express every scenario of this contract, read back from the doubles and not assumed: the in-memory store holds two runs for one document, pages with a small page size, truncates at a small ceiling, matches `recordRequeued` per row with the guard, runs a hook between select and write, and counts calls; the fake jobs collection evaluates `in` on `id` and `input.handle`, models a stale claim, runs a hook between its read and its write, fails the Nth call, and records the calls in flight; the `vi.fn` store double has the three new members. | the doubles' own test files, one case per capability (`P: bunx vitest run src/server/modules/runs/__tests__/fixtures src/server/modules/task-runner/payload-jobs-runner/__tests__/fixtures`) | exit 0, at least 12 cases run (none exist for the new capabilities today) |

### Pass 2 — rule and plan

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC20 | R2, R5, R7 | `retryableRuns` gives, for one document: a newest run with a failed row settled inside the window `retry` with `bound` the maximum `settledAt` of its failed and abandoned rows and `owed` their keys; an abandoned-only run `retry`; a failure followed by a later delivered run `not_retryable` (R5); any live row in any run `live` (R7, T3: rows read again after a new run is admitted); a cancelled row in the newest run `not_retryable`; the newest run's failures all older than `since` `not_retryable`; no rows `not_retryable`; a run delivered in full `not_retryable`; the newest run chosen over every row, cancelled included. | `P: bunx vitest run src/server/modules/runs/__tests__/retryableRuns.test.ts` | exit 0, at least one case per sentence |
| AC21 | R3 | `runsOfDocuments` reads chunks of 50 documents; a truncated chunk is read again one document at a time; a document whose own read is still truncated sets `truncated` and its rows are kept. The finding-4 shape: 25 documents with 24 rows each, 600 rows, over a ceiling of 500, come back whole through the fallback, so the newest run's `bound` and `owed` are complete. | `P: bunx vitest run src/server/modules/runs/__tests__/runsOfDocuments.test.ts` on the in-memory store with a small ceiling | exit 0, the cases run |
| AC22 | R3, R6, R7 | `retryableForCaller`, on the in-memory store and literal access stubs: (a) F3, 520 documents whose failures are superseded and one of the caller's own, older: `toReopen` has 1 run, `more` false, 521 documents examined; (b) 600 documents of another editor and one of the caller's own, caller without `manageJobs`: 1 run and `skipped.no_right` 600; (c) the same caller with `manageJobs`: all 601 are retried up to the cap; (d) a run with no requester is `no_right` even for a manager; (e) live, cancelled newest, abandoned-only and delivered-after-failure documents land in `live`, `not_retryable`, `toReopen`, `not_retryable`; (f) documents the caller cannot read are dropped and counted nowhere; (g) `cap` 3 with 5 retryable runs gives 3 and `more` true, with exactly 3 gives 3 and `more` false; (h) 1600 rejected documents newer than the caller's own failure: `toReopen` empty, `more` true, examined exactly 1500; (i) a truncated fallback read sets `more`. | `P: bunx vitest run src/server/features/_lib/__tests__/retryableForCaller.test.ts` (nine cases or more) | exit 0, every lettered case runs |
| AC23 | R3 | The plan's cost is bounded and written as a test: with no failed rows it makes one store call; with up to 50 failed documents, at most 5 calls in all (store reads plus the readability and access reads); with 500 retryable documents, at most 20. The numbers are the design's estimate; if the build measures higher, the criterion is reopened with the measurement, not loosened silently. | `P: bunx vitest run src/server/features/_lib/__tests__/retryableForCaller.queryBudget.test.ts` | exit 0, three cases run |
| AC24 | R6 | `authorisedToStart` is the only access rule the plan applies, called once per page of candidates and nowhere else in the new files; the plan accepts no id, handle or slug from a request (its inputs are the request, a slug already checked, a store, the rights callback, a date and a number). | `grep -rn "authorisedToStart" <the new files> \| wc -l`; type of `retryableForCaller`'s argument read in the file | the grep finds exactly the import and one call in `retryableForCaller.ts`, and none elsewhere |

### Whole step

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC25 | — | The security checker reports no violation in any file this step adds or changes, and each Local API or `payload.db` call it adds carries a reason. No call is added through the `JobsStore` slice; the calls already there are guarded by AC32. | `cd <repo root> && bun run check-security 2>&1 \| sed -n '/^Violations not in the baseline/,$p' \| grep -cE "task-runner\|modules/runs\|features/_lib\|src/testing"`; `grep -cE "payload\.db\." <RunRecord.store.ts>` against `grep -c "security-allow payload-db" <RunRecord.store.ts>`; `grep -cE "jobs\.(update\|find)\(" <store/reopenJob.ts> <the other new store files>` | the first count is `0` (the command exits 1 today because of the step 1 prototypes; that exit code is not the check); the two store counts are equal; the slice-call count is still `2` in total |
| AC26 | — | Nothing outside this step's scope changes: no route, handler, wire type, client file, `createTranslationRoutes.ts`, `README.md` or `docs/` file. | `git diff --name-only HEAD -- packages/payload-plugin-translator \| grep -cE "features/(retry-failed\|get-collection-status\|createTranslationRoutes)\|types/wire\|src/client\|README\|^packages/payload-plugin-translator/docs/[A-Z]"` | `0` |
| AC27 | — | The three frozen files do not grow and no file crosses a ceiling: `PayloadJobsTaskRunner.ts`, `PayloadJobsRunnerProvider.ts` (97, unchanged: a property added to a literal adds no statement) and `TaskRunner.invariants.ts` stay at or below their entries; every new or changed file is at most 80 statements and 8 functions; exported types of a subject sit in `.types.ts`. | `P: bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts src/__tests__/a-types-file-holds-only-types.test.ts` | exit 0 |
| AC28 | — | Types and the real build: the type check is clean, and the declaration build, which is what a host consumes, succeeds. | `P: bun run check-types`; `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` from the repository root | both exit 0 |
| AC29 | — | The whole package suite and the linter: no failure, and no new finding on any new or changed file. | `P: bunx vitest run`; `cd <repo root> && bunx ultracite check packages/payload-plugin-translator/src \| grep -cE "<the new and changed file names>"` | the suite exits 0; the count is `0` |
| AC30 | R2, R5, R6, R7, R8 | The tests that are the sole guard of a criterion fail when the guard goes. Mutations, each reverted after the run: (1) `reopenJobs` writes without `onlyIfStopped`; (2) `reopenJobs` writes a job it saw open or processing; (3) `recordRequeued` drops the `settledAt <= bound` condition; (4) `recordRequeued` drops the outcome condition; (5) `retryableRuns` ignores a cancelled row; (6) `retryableRuns` treats a live row of an older run as not live; (7) the plan reads only the first page; (8) the plan keeps only the caller's own runs; (9) `retryableOutcomes` lists `cancelled`. | edit, run the file named in the criterion it guards, restore | each mutation makes a named case fail on an assertion (not an import or type error); the fixtures are green again after each restore |
| AC31 | — | Review of the passes: the diff of pass 1 and the diff of pass 2 are each reviewed separately, and the second pass starts only after the first has no open finding. | the review log beside this file | two entries, one per pass |
| AC32 | — | A call on a `JobsStore` value in `payload-jobs-runner/store/` without a `security-allow local-api:` reason on the line above fails a test, so the checker's blind spot for the slice is closed in the package. The two calls in `reopenJob.ts` pass; a call with the line removed, or with an empty reason, fails; a file of the folder holding no `JobsStore` value passes. | `P: bunx vitest run src/server/modules/task-runner/payload-jobs-runner/__tests__/every-jobs-store-call-has-a-reason.test.ts`; mutation: delete the reason line above `jobs.update(` in `store/reopenJob.ts`, run the file, restore | the file exits 0 and its cases cover the passing calls, the missing line and the empty reason; with the reason line deleted it fails on an assertion naming `reopenJob.ts` and the line, not on an import or type error; green again after the restore |

## Pre-flight

Run on 2026-12-15 in the worktree, on the tree at `64adc5c68` with only the design file's progress notes modified.

- AC1: the definitions are in the runner today. change.
- AC2: invariant. `P: bunx vitest run` on the five areas passes with the counts listed under Acceptance Criteria (181 + 9 skipped, 141, 11, 709, 782); the diff against `HEAD` shows no test file changed. passes now.
- AC3: `PayloadJobsTaskRunner.ts` measures 86 (frozen 88), `TaskRunner.invariants.ts` 226 (226), `RunRecord.store.ts` 71 with 7 functions, no entry. The size test is green. The entries are not yet lowered. change.
- AC4: neither module exists; `noProgressYet` is in the store. Fails now. change. The mutation half is not runnable before the module exists: starts `not-verified`, run in the build.
- AC5: `grep -c reopen own-runner.scenario.ts` is `0`; the public-surface suite is green today (invariant half). change.
- AC6 to AC16: `bunx vitest run <the new files>` answers `No test files found`, exit 1 (checked for `reopenJobs.test.ts`). The kit's current suites pass (11 cases). The integration `task-runner-contract` file passes 25 cases on SQLite and on Postgres, which is the baseline AC15 grows. change.
- AC17, AC18: `RunRecordStore` has none of the three members; the integration files do not exist. Fails now. change.
- AC19 to AC24: the new files and test files do not exist. Fails now. change.
- AC25: the violation count for the four paths is `0` today; `RunRecord.store.ts` has 1 `payload.db.` call and 1 `security-allow payload-db`; `store/reopenJob.ts` has 2 slice calls. The whole command exits 1 today because of the step 1 prototypes. invariant, passes now.
- AC32: the test file does not exist; `bunx vitest run` on it answers `No test files found`. Fails now. change. `store/reopenJob.ts` has the two reasons (lines 24 and 51), so the test passes on the real folder once written. The mutation half starts `not-verified`, run in the build.
- AC26: the diff touches only the design file. invariant, passes now.
- AC27: the size and types tests are green. invariant, passes now.
- AC28: `bun run check-types` exits 0 and the build succeeds (5 s). invariant, passes now.
- AC29: the suite is green and the changed-file lint count is `0` (no new files); the whole `src/server/modules` check prints warnings in existing files only. invariant, passes now.
- AC30: needs the code and tests; starts `not-verified`, run in the build.
- AC31: starts `not-verified`, filled at the end of each pass.

## Risk notes

- **Risk: high. Size: normal.**
  - High because the step changes a public port (`TaskRunner`, `RunnerCapabilities`, a new published type), the run-record store that admission, Cancel and every panel read, and the rule that later decides which runs a click rewrites; and because the new store write is concurrent with workflow settlements by design.
  - Not small: a unit that owes callers a written contract (the answers of `reopen`, the verdict of the rule, the meaning of `more`), two passes, three frozen files and a new published type.
  - Three review angles for each pass: the guard conditions and answers of the writes (`reopenJobs`, `recordRequeued`), the rule and plan against the seam-trace scenarios, and the public surface and size ceilings.
- **Residual carried from the design, not closed here (D2, D3; spike V3, V4).** A whole-row Local API write can revert a claim that lands inside its own read and write; on Postgres a requeue's select-to-update gap lost a start in 22.6% of probes aimed at it. `recordRequeued` is the unit that carries the second; AC17 proves the guard on the columns it names, and the gap is a named residual of D2, not something this step removes.
- **The double is the weak point.** An in-memory store that matches `recordRequeued` more kindly than Postgres, or a fake that evaluates `in` more kindly than Payload, makes every green test meaningless. AC19 tests the doubles and AC17 and AC18 repeat the store's behaviour on real databases.
- **`TaskRunner.invariants.ts` has no slack.** The reopen hook-up adds a statement; the pass 1 move frees room for it. If the move frees less than needed, the frozen entry still may not rise, and the step stops for the owner rather than raising it.
- **A stale claim stays `already_running` for the bulk path.** The verdict has no stale branch (D1), so a job whose claim was never released is released only by `run()` or the boot sweep, and the step 4 click counts it as live. Accepted by D1.
- **Mongo is not verified.** AC17 and AC18 run on it as information. Design Open question 8 keeps it open.
- **The packaged build.** `tsgo` can pass while the declaration build fails on inferred types, so AC28 runs both.

## Open questions

1. [non-blocking] `findByDocuments` answers `{ rows, truncated }` where the design text says rows (Decisions). Recommended: yes; the fallback and `more` cannot be decided from outside without it.
2. [non-blocking] D6 (caps, chunking, the answer's shape) has no decision text in the design. This step reads it as: `cap` is `maxDocumentsPerRequest`, passed in; chunks of 50 documents for reads, 100 handles for job reads, 10 writes in flight; chunks of 25 for the route are step 4's. Recommended: confirm; a different cap is a one-line change in step 4's caller.
3. [non-blocking] `@since 2.2.0` assumes the next release is a minor. Recommended: confirm with the release dry run when the step finishes; the commit type is the owner's call.
4. [non-blocking] The proposed wording for runner authors (`docs/API.md`, `docs/UPGRADING.md`, the `TaskRunner` interface text) goes to the owner in step 5 with the README text. Recommended: yes.

## Decisions by the owner

- 2026-12-14 — decided by the owner: this work writes `store/reopenJob.ts` from `main`, to the contract of the provider-failures work's D4; the provider-failures work adopts it in its own build step that replaces `clearPickerBlockers`.
- 2026-12-14 — decided by the owner: a run with only abandoned locales counts as failed and is retried, so the button agrees with the list chip and the document Retry.
- 2026-12-15 — decided by the owner: build the design as it stands, with the windows of D2 as known risks.
- 2026-12-15 — decided by the owner (step 3, how the security checker sees the `JobsStore` slice): keep the slice; add one in-package test that scans `payload-jobs-runner/store/` for calls on a `JobsStore` value and fails on any without a `security-allow local-api` reason on the line above (AC32).
- 2026-12-15 — decided by the owner (step 2): the real-database test of `reopenJob` is written with step 3's `reopenJobs`; `moved` is the fourth answer of `reopenJob` and step 3's verdict classifies it; a write answering `errors` throws.
- 2026-12-15 — approved by the owner: build as written.
