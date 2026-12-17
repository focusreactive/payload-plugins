# Task — fixes to the server wiring of "Retry failed"

## Requirements / Task restatement

Build the fixes listed in [the fixes list](./2026-12-15-bulk-retry-failed-server.fixes.md) on top of the staged, uncommitted work of [the server contract](./2026-12-15-bulk-retry-failed-server.task.md). Every fix there is decided by the owner; this file records the two choices the list leaves open and how each fix is checked.

- Fix 1: a document whose only rows in the failed window are abandoned is selected by the collection retry and counted by the collection status read.
- Fixes 2–4: tests that could not fail now can — the count's capability gate, the operator right on the bulk path, the order of the runner's answers in the conformance kit.
- Fixes 6–7: with a transaction, `retryJobs` writes one job at a time and stops at the first `could_not_retry`; without one, it keeps ten writes in flight.
- Minor: config types into a `.types.ts` file; one source for a job's open fields; the kit's empty-retry check; a misplaced test.
- Fix 5 is not changed (owner decision of 2026-12-15).

## What already exists

- The read `findLiveOrUndeliveredSince` already filters on `outcome in RETRYABLE_OUTCOMES` against the real database (`RunRecord.store.ts`), so the query shape of fix 1 is proven on SQLite and Postgres.
- `aJobsCollection` already counts writes in flight and fails a chosen write; the transaction-loss mode extends it.
- Verdict: nothing new is built beyond one test-double mode.

## Decisions

- **F1 — widen the shared read, not a second read.** `findRecentlyFailedInCollection` becomes `findRecentlyUndeliveredInCollection` and matches `outcome in RETRYABLE_OUTCOMES`. The status list then also carries abandoned entries, with status `abandoned`, which the wire type already names and the admin ignores (it reads only the live ids from this answer). Lost: a separate read for the selection — a third store call on every status read, and two reads that could drift apart. Constraint: the count and the route must use one selection.
- **F2 — the rights mock asks the right it is handed.** The `authorisedToStart` mock calls `mayManageJobs(req)` instead of reading the test's world; the agreement test gives the route the same right as the status read. Lost: the real function — it needs a Payload stand-in for the edit check that every test of these files would carry.
- **F3 — the order check uses a spent handle from a stopped run.** Queue, stop (spent), queue again (live), retry `[live, spent]`, expect `[success, not_found]`. The fixture runner hands out a fresh handle per enqueue so the two differ. Lost: a made-up handle — a real runner may reject an id of the wrong type before answering.
- **F4 — the empty-retry check is dropped.** Both retry routes return before calling the runner when nothing is selected, so no caller relies on the answer to `retry([])`; a lying runner for it would test the kit, not a promise anyone uses. Lost: adding a lying runner.
- **F5 — the stop crosses chunks.** With a transaction, the first `could_not_retry` (a failed read included) ends the call: no later read or write, and every handle not yet answered is `could_not_retry`. Lost: stopping only within a chunk — the next chunk's read would already run on a dead transaction.
- **F6 — one source for a job's open fields.** The store exports the open-job data; `clearPickerBlockers` uses it.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | Fix 1 | A document whose only row in the window is abandoned is selected | `retryableForCaller.test.ts` -t "only row in the window is abandoned" | the case runs, green |
| AC2 | Fix 1 | The status count and the collection route both take that document | `theReadAndTheRoutesAgree.test.ts` -t "abandoned" | green |
| AC3 | Fix 1 | The Payload store asks for failed and abandoned outcomes | `store.test.ts` -t "recent undelivered" | green |
| AC4 | Fix 2 | The collection status answer carries `retry` only when the runner declares retry | `createTranslationRoutes.test.ts` -t "count" | green; red when the route wiring ignores the capability |
| AC5 | Fix 3 | The collection route uses its configured operator right | `collectionHandler.test.ts` -t "operator right" | green; red when the route passes a right that always grants |
| AC6 | Fix 4 | The kit fails a runner that answers in reverse order, passes an honest one | `theKitCatchesARunnerThatLies.test.ts` | green |
| AC7 | Fixes 6–7 | With a transaction, a throw on one write leaves no later call on the dead transaction, answers the rest `could_not_retry`, and writes one at a time | `retryJobs.test.ts` -t "transaction" | green |
| AC8 | Fixes 6–7 | Without a transaction, ten writes stay in flight | `retryJobs.test.ts` -t "ten at a time" | green |
| AC9 | Minor | `retry-translation/model.ts` exports no type; `clearPickerBlockers` names no open-job field | `grep -n "export type" .../retry-translation/model.ts`; `grep -n "hasError: false" PayloadJobsTaskRunner.ts` | no match |
| AC10 | Minor | The store-filter case lives with the store double's tests | `putBackOnTheQueue.test.ts` has no "not a delivered one"; the double's test leaves a delivered row as it is | as stated |
| AC11 | — | Package suite, type check, declaration build, lint | `bunx vitest run`; `bun run check-types`; `bun run build`; `bun run lint` | exit 0, no new lint finding in a changed file |
| AC12 | — | The contract's integration files on a real database | `DB_ADAPTER=sqlite` and `DB_ADAPTER=postgres` `vitest run -c vitest.integration.config.ts` over the translator retry and record files | green on both |

## Pre-flight

Recorded against the untouched staged tree before the first edit.

- AC1, AC2, AC3, AC6, AC7: new cases; each must fail before the fix (change).
- AC4, AC5: new cases over existing behaviour (invariant); each is proven by one mutation that turns it red.
- AC8: existing case, passes now (invariant).
- AC9: both greps match now (change).
- AC10: the case is in `putBackOnTheQueue.test.ts` now (change).
- AC11, AC12: baseline in the review log.

## Risk notes

- Risk: high. The change touches the shared run-record read the status route uses, the transaction path of the queue write, and a published test kit.
- Size: normal. A changed store interface and a published kit check.
- The status answer gains abandoned entries for the window; the admin reads only live ids from it today, and the wire type already allows the status.

## Open questions

None.

## Decisions by the owner

- 2026-12-15 — fixes 1–4, 6, 7 and the minor list decided by the owner; fix 5 kept as decided in D6 of the server design.
- 2026-12-15 — decided by the owner: F1, widen the shared read rather than add a second one.
- 2026-12-15 — decided by the owner: F4, drop the kit's empty-retry check.
- 2026-12-15 — approved by the owner: build the fixes as this contract states.
