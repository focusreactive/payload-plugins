# Fixes — retry of failed translations, server wiring

Date: 2026-12-15. Applies to the staged, uncommitted work of [the contract](./2026-12-15-bulk-retry-failed-server.task.md) on branch `feat/translator-bulk-retry-failed`.
Source: four deep reviews of the staged change (runner and kit; store and selection; routes, transaction and count; the seams between them). Each fix below is decided by the owner; build them, then review and finalize again.

## Defect

1. **An abandoned-only run is never selected for the bulk retry or the count.**
   - `retryableForCaller` takes its candidates from `findRecentlyFailedInCollection`, which matches `outcome = "failed"` only (`src/server/modules/runs/RunRecord.store.ts:153`). The owner decision of 2026-12-14 says a run with only abandoned locales counts as failed and is retried.
   - The in-memory store double filters on `"failed"` too, and `retryableForCaller.test.ts` seeds an older failed run beside the abandoned one, so no test sees it.
   - Fix: candidates are rows whose outcome is in `RETRYABLE_OUTCOMES` (the status count shares the read, so decide whether the count's read widens too or a new read is added; the count and the route must keep using one selection). Update the double. Add a case: a document whose only row in the window is abandoned is taken and counted.

## Tests that cannot fail

2. **The count is gated by `capabilities.retry`, untested** (`src/server/features/createTranslationRoutes.ts:80`). Build the routes with the capability off and on, call the collection status route, assert `retry` absent and present.
3. **The operator right is untested on the bulk path.** The `authorisedToStart` mock in `retry-translation/__tests__/collectionHandler.test.ts` and `features/__tests__/theReadAndTheRoutesAgree.test.ts` (via `_lib/__tests__/fixtures.retryPlan.ts:65`) decides from the world and ignores `mayManageJobs`. Make the mock call `mayManageJobs(req)`, or use the real function, so a wrong right fails a test.
4. **The conformance kit does not check answer order** (`src/testing/retry.invariants.ts:33-40`, published through `./testing`). Retry `[live, spent]` and expect `[success, not_found]` in that order; add a reversing runner to `theKitCatchesARunnerThatLies.test.ts`. `putBackOnTheQueue` maps answers to handles by position.

## Behaviour

6. **A throw inside a held transaction loses the transaction for the writes after it.** Payload rolls back and drops the session on a thrown operation; the remaining concurrent writes of the batch, and later chunks, carry the dead transaction id and autocommit. The route then answers every handle `could_not_retry` while some jobs are open.
7. **MongoDB.** Concurrent operations on one session are not safe there.
   - Fix for both: when `scope.transactionID` is set, `retryJobs` writes jobs one at a time and stops at the first `could_not_retry`, answering the rest `could_not_retry`. Without a transaction, keep today's concurrency of 10.
   - Test double: `aJobsCollection` gains a mode in which a throw drops the transaction, so the stop is tested.

5. **Not changed (owner decision 2026-12-15).** Without a transaction the record is written before the job; a job that cannot be reopened leaves its rows queued with no job, the document answers the lost-job conflict, and the run leaves the bulk selection. Kept as decided in D6: the editor's way out is cancel, and rolling the record back would risk overwriting a fresh "running".

## Minor

- `retry-translation/model.ts` exports constants and types together: move `RetryConfig` and `CollectionRetryConfig` to a `.types.ts` file.
- `PayloadJobsTaskRunner.ts:171` `clearPickerBlockers` repeats the open-job data of `store/reopenJob.ts:9`; use one source.
- The kit's empty-retry check (`retry.invariants.ts:29`) is killed by no lying runner; add one, or drop the check.
- `_lib/__tests__/putBackOnTheQueue.test.ts:143` ("not a delivered one") tests the store double's filter, not `putBackOnTheQueue`; remove it or move it to the store's tests (the real guard is in `record-requeued.int.test.ts`).

## After the fixes

- Package suite, `check-types`, the declaration build, lint; the integration files of the contract on SQLite and Postgres.
- `/sp-finalize` on the staged set (the reading measures now run on every file).
