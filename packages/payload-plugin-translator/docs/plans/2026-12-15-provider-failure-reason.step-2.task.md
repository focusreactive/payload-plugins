Build step: 2026-12-15-provider-failure-reason.md #2

# Provider failure reason - step 2 contract: storage, reading, log

Date: 2026-12-15. Base: commit `0e3e9c124` (step 1 built). The owner's decisions in the definition are adopted and not reopened here.

## Requirements / Task restatement

Step 2 of the definition. When a run settles failed, the reason code of the failure (one of `REASONS`, or nothing) is stored in the existing `error` column instead of a finished sentence. The two read paths, `runStateOf` (document and list state) and `get-document-status`, turn the stored code into the editor text when they read, in every environment. A stored value that is not a known reason (an old row holding a sentence, or nothing) reads the generic text. `recordThenNotify` writes one `logger.error` line when a run settles failed, carrying reason, status, request id, document and locale and never the error object, its cause or its message. The notifier's old failure log, the one that carries `{ err }`, is removed. The plan files of `2026-12-14-provider-failures-say-what-happened` are removed, and the step proposes the README text without editing it.

Out of this step: classification, facts reading and the catalogue (step 1, built), any new column or migration, retries.

## What already exists

- Platform: nothing relevant.
- Installed libraries: nothing relevant; a Payload `text` column already holds the value.
- Project: `readFailureReason` reads the marker of a message and is the only reader of a reason from a thrown error; `reasonText(reason | null)` already answers the generic text for `null`; `factsOf` (built in step 1, tested, not exported from `core/errors/index.ts`) is the reader of status and request id for the log line; `RunRecord.error` is `string | null` and the `error` column is `text`; `recordThenNotify` already has the run, the row and the settled event in one place; the store test doubles and `recordTheRun.test.ts` already carry a fake `payload.logger`.
- Verdict: nothing new is built except one function that turns a stored value into a reason, and the log line. Both read paths use the existing `reasonText`.

## Decisions

1. **The stored value is the reason code, or `null` when the failure carries none.** `recordThenNotify` stores `readFailureReason(messageOf(event.error))`, which already returns `null` for an unmarked message. Lost: a second storage format for the three new reasons only (open question 2 of the definition: one column would hold codes for some failures and sentences for others); a sentinel string for "no reason" (`null` already reads as generic, and `outcome` says the row failed). Cites: R7, R8, definition open questions 2 and 3.
2. **One function reads a stored value: `storedReasonOf(stored: string | null): UserFacingFailureReason | null` in `core/errors/failureReason.ts`, beside `readFailureReason`.** It answers a reason only when the value is exactly a member of `REASONS`, else `null`. Both read paths call `reasonText(storedReasonOf(row.error))`. Lost: a check in each read path (two copies of the membership test), and exporting the private `isUserFacingFailureReason` (it would leave the guard to the callers). Cites: R8; the two read paths are the two callers.
3. **The stored-row read path shows the generic text in every environment, including `development` and `test`.** `toClientErrorMessage` and its raw-message branch stay for the error handler of routes (`withErrorHandler`, `TranslationRefused`, `RouterDispatch`) and are no longer used on stored rows. Lost: showing the raw provider text to a developer in the panel (it is kept in the log line facts and in `onFailed`, the definition's open question 4). Cites: R8, security (a stored row can be read by many people, and a vendor message can carry a key).
4. **`get-document-status` fills `error` for every failed row.** The item carries `error: { message }` when `status === "failed"`, where the message is `reasonText(storedReasonOf(row.error))`, and no `error` for any other status. Before, a failed row always held a sentence, so `row.error === null` meant "not failed"; with `null` now a valid stored value for a failed row, the old test would drop the error of an unmarked failure. The comment above `runToStatusItem` (error passed through, "a second pass would collapse") describes behaviour that no longer exists and is removed with the change. Lost: keying on `row.error`. Cites: R8.
5. **The log line is written by `recordThenNotify` in its `failed` case, after the row is settled, once per settlement.** It sits after the early return for a row already settled, so a repeated report writes nothing. It is built from named fields only: `reason` (the stored value), `status` and `requestId` from `factsOf(event.error)`, the document (`collection` and `id`, or `global`) and `targetLng` from the row, and a fixed `msg`. The error object, its cause and its message never enter the object. A row that cannot be found still logs, with the document fields left out. Lost: logging in `LifecycleNotifier` (it has no run row and fires only when a host sets no `onFailed`, which was the gap that hid the 429 in production); a per-attempt line (R12). `factsOf` is exported from `core/errors/index.ts` for this caller, as step 1 said it would be. Cites: R9, R6.
6. **`LifecycleNotifier.failed` with no `onFailed` configured does nothing; the log of a callback that throws stays.** Its `{ err: error }` line is removed (R10). The `logger` it holds is still used by the callback-throw log, so the constructor does not change. Lost: keeping the log under another shape (the new line already covers it, for every host).
7. **The old plan files are deleted from the working tree: the seven files that begin with `2026-12-14-provider-failures-say-what-happened`.** Four are tracked, three are local sidecars. The two committed plan files that link to the removed definition (`2026-12-14-one-translation-at-a-time.md` line 48 and `.task.md` line 22) are repointed to `2026-12-15-provider-failure-reason.md`; see open question 3. Staging is left to the owner.
8. **The README is not edited; the proposal below is the deliverable (R15).** The package rule says the README gets at most one short entry and detail goes to `docs/CONFIGURATION.md`, so the proposal is one Notes bullet and one paragraph for the lifecycle section of `docs/CONFIGURATION.md`.
9. **A stand mode `TRANSLATOR_DRY_RUN=rate-limit` is added to `apps/dev` so AC14 can be walked.** `rateLimitedAsk` in `apps/dev/src/lib/translator/fakeAsk.ts` throws an error with `status: 429`; `resolveTranslationProvider` picks it for that value. Lost: walking the 429 against the paid API (cannot be triggered on demand). Cites: the existing `fail` mode is the precedent, same file, same shape.

New surface: `storedReasonOf` (two callers, the two read paths), `factsOf` exported inside the package (one caller, the log line; a test is not a consumer, so the export rests on that caller), `rateLimitedAsk` (stand only). Nothing is added to `src/index.ts` (checked by `a-barrel-publishes-only-what-is-taken.test.ts`). Shape check: no new field on a published type, no new parameter on an exported function; `RunRecord` is unchanged; the log line carries six values together but is an object literal at one call site, not a signature. Written contract: `storedReasonOf` owes callers "never throws, only an exact reason, else `null`", tested from the criteria with the function stubbed to return `null` first. Escalate: no; one seam (settled event to stored value to read path) and it is a small change.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC7 | R7 | A run that fails with a `TransportError` marked `rate-limited` is settled with `error` exactly `"rate-limited"`, in `production` and in `development`; a failure with no marker settles with `error` `null`; a `TranslationFailed` of code `no-content` settles with `"service-no-answer"` | `src/server/features/translate-document/__tests__/recordTheRun.test.ts`, `bunx vitest run` on the file | exit 0, each case runs |
| AC7b | R7 | No new field, column or migration: `RunRecord.types.ts`, `RunRecord.collection.ts` and `RunRecord.store.ts` are unchanged and no file is added under a migrations directory | `git diff --stat HEAD -- src/server/modules/runs/RunRecord.types.ts src/server/modules/runs/RunRecord.collection.ts src/server/modules/runs/RunRecord.store.ts` and `git status --short` | the diff names none of the three; no new migration file |
| AC8 | R8 | A failed row with `error` `"rate-limited"` gives the rate-limit text from `runStateOf` and from the document-status item, with `NODE_ENV=production`, and the same text with `NODE_ENV=development` | `src/server/modules/runs/__tests__/runStateOf.test.ts` and `src/server/features/get-document-status/__tests__/handler.test.ts` | exit 0 |
| AC8b | R8 | A failed row with `error` `null` gives the generic text from both read paths, and the document-status item has an `error` (it is not dropped); a non-failed row has no `error` | the same two files | exit 0 |
| AC9 | R8 | A failed row whose `error` holds an old sentence, the old marker form `[translator:service-no-answer] detail`, an empty string, or a reason with a different case, gives the generic text from both read paths, and the text does not contain the stored value | the same two files, plus `storedReasonOf` cases in `src/core/errors/__tests__/failureReason.test.ts` | exit 0 |
| AC10 | R9 | A failed settlement writes exactly one `logger.error` call whose object holds `reason`, `status`, `requestId`, the document, `targetLng` and a `msg`, taken from a `TransportError` with facts reached through a `TranslationFailed` cause; the serialised line contains neither the vendor message (a message holding `sk-proj-`) nor a `cause` or `err` key; a repeated `failed` report for the settled row writes nothing; a delivered, cancelled or abandoned run writes no such line | `recordTheRun.test.ts` with a fake logger | exit 0 |
| AC10b | R9 | A failed settlement whose row is not found still writes the line, without document fields, and does not throw | `recordTheRun.test.ts` | exit 0 |
| AC11 | R10 | `LifecycleNotifier.failed` with no `onFailed` writes no log call; with `onFailed` it calls it with the task and the live error; a callback that throws is still logged with `err` | `src/server/modules/lifecycle/__tests__/LifecycleNotifier.test.ts` | exit 0; the two tests that asserted the old line are replaced |
| AC13 | R14 | No file of the 2026-12-14 provider-failures plan set remains, and no committed file links to one | `ls docs/plans \| grep -c "2026-12-14-provider-failures-say-what-happened"` and `grep -rln "provider-failures-say-what-happened" /Users/FocusReactive/Documents/Projects/payload-plugins-provider-failures --exclude-dir=node_modules --exclude-dir=.git` | the count is 0; the grep prints only files of this task that describe the removal (the definition and the source) |
| AC14 | R1 | End to end on `apps/dev` with `TRANSLATOR_DRY_RUN=rate-limit`, after building the plugin: running a translation into one locale leaves that locale's row showing the rate-limit text, in the panel and in the Pages list title; the server log has one line with `reason: "rate-limited"` and `status: 429` | walked by hand on the stand (a running app and a browser are named because the text on screen and the real log line are what the criterion is about; no lower check sees them together) | the panel and the list show the rate-limit text; one log line seen |
| AC15 | R15 | The README text is proposed to the owner in the report and in the section below, and `README.md` and `docs/CONFIGURATION.md` are unchanged by the build | owner review; `git diff --stat HEAD -- README.md docs/CONFIGURATION.md` | the diff is empty |
| AC19 | - | The package type-checks, lints with no new finding in changed files, the whole package suite passes, and the barrel test still passes | `bun run check-types`; `bunx ultracite check` on the changed files; `bunx vitest run`; `a-barrel-publishes-only-what-is-taken.test.ts` | exit 0; no finding in a changed file; all tests pass |
| AC20 | R8, R9 | A stored reason never carries vendor text: no test fixture, log object or read path result contains `sk-proj` after a run whose provider error holds it | assertions in AC10 and in `recordTheRun.test.ts` (the existing "keeps provider detail out of the row" case is rewritten to assert `null`) | exit 0 |

## Pre-flight

Run against the tree at `0e3e9c124` in `packages/payload-plugin-translator`.

- AC7: `recordTheRun.test.ts` today stores a finished sentence (`error: "the model refused"` in development, a generic sentence in production); the new cases fail on a stored code. Classification: change.
- AC7b: the three files are unchanged now and must stay so. Classification: invariant, holds now (`git status` clean at the start).
- AC8: `runStateOf` today passes `row.error` through `toClientErrorMessage`, which reads a bare code `"rate-limited"` as an unknown message and answers the generic text in production and the raw string in development; the rate-limit text is not produced. Classification: change.
- AC8b: the null-row case in `runStateOf.test.ts` ("says the generic line where the row kept no reason at all") passes today; the document-status part (an item with `error` for a failed row with `null`) fails today, because the item drops the error. Classification: change for the document-status half, invariant for `runStateOf`.
- AC9: an old sentence reads through `toClientErrorMessage`, which in `development` shows it raw, so the generic text is not answered there; `storedReasonOf` does not exist. Classification: change.
- AC10, AC10b: the log line does not exist; today the notifier logs `{ err }` only without `onFailed`. Classification: change.
- AC11: the two tests that assert `{ err: error }` and the document fields on the old line pass today; their replacement (no call) fails today. Classification: change.
- AC13: `ls docs/plans | grep -c ...` prints 7 today; the grep finds 8 files (7 of the set that is removed are among them, plus `2026-12-14-one-translation-at-a-time.md` and its `.task.md`, the definition and the source of this task). Classification: change.
- AC14: not run in this phase. It needs the plugin built and a browser on the stand; the stand mode does not exist yet. The criterion starts `not-verified` and is checked after the build.
- AC15: README and `docs/CONFIGURATION.md` unchanged now. Classification: invariant, holds now.
- AC19: `bun run check-types` exit 0 and `bunx vitest run src/server src/core/errors` 216 files, 2426 passed, 9 skipped at the base. Classification: invariant, holds now (the whole-package run was not made at the base; the scoped run is the baseline).
- AC20: no fixture asserts it today for stored rows; the existing case asserts the old sentence does not contain the key. Classification: change.

## Risk notes

- Risk: high. It changes what is persisted for every failed run and what two read paths answer, and a stored value written by this version is read by older code of the same column only as a short unknown string (shown there as generic text in production). A test is required for each criterion before the code, and the regression sweep over every reader of `RunRecord.error` and every caller of `toClientErrorMessage` is mandatory: the readers found are `runStateOf` (`failureOf`), `get-document-status/model.ts`, the store mapper, and the test fixtures; `get-document-state` and `get-list-state` read through `runStateOf`.
- Size: normal (a stored-value contract read by two paths, a log line, a stand mode).
- Old rows hold sentences and read the generic text after this change, so an editor who saw a specific old reason sees the generic line for a run settled before. Accepted by the owner's decision (R8: the generic fallback is the migration).
- Security: the stored value is a member of a fixed list; the log object is built from named fields; the request id is the provider's string and is logged as given. `plugin-security` is loaded before the build.
- A failed row has `error` `null` for any unmarked failure, so `error === null` no longer means "no failure"; any reader added later must key on `outcome` or `status`. The two existing readers are changed here.
- `factsOf` has no cycle guard (owner's decision, step 1); the log line walks a `cause` chain that this package and the OpenAI SDK build without loops.
- Dangling links: removing the plan set leaves two committed links dead; decision 7 repoints them.

## Open questions

1. [non-blocking] After step 1 the reasons `service-unreachable` and `translation-not-configured` have no producer (step 1 contract, open question 1). Matters here because stored rows can no longer hold them and their texts are dead copy. Recommended: remove both from `REASONS` and `REASON_TEXT` in this step; default until the owner answers: leave them (the definition lists three removals).
2. [non-blocking] Should the stand also get a scenario file `scenarios/provider-rate-limited.md` beside `failed-run.md`, so the walk is repeatable? Recommended: yes, as a follow-up, not in this step; default: not added.
3. [non-blocking] The two committed plan files that link to the removed definition are edited to point at `2026-12-15-provider-failure-reason.md`. Recommended: do it (a dead link in a committed record is worse than a one-word edit); default: do it.
4. [non-blocking] The log line carries the request id exactly as the provider sent it. Recommended: keep (it is the key to the gateway log, the reason the field exists); a header can be long, so no truncation is added unless the owner wants one.

## Proposed README text (for the owner to edit; not applied)

A Notes bullet in `README.md`, one line, next to the 429 bullet:

> - **A locale shows "too many requests", "had a problem" or "took too long":** the provider answered 429, answered with a 5xx, or did not answer in time; wait and run it again. Any other provider failure shows one generic text and is named in the server log; see [lifecycle callbacks](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-translator/docs/CONFIGURATION.md#lifecycle-callbacks).

A paragraph for `docs/CONFIGURATION.md`, after the lifecycle paragraph:

> When a locale's run fails, the plugin writes one error line to `payload.logger`, whether or not `onFailed` is set. It names the document, the locale, the reason (`rate-limited`, `service-error`, `service-timed-out`, another named reason, or `null` when the failure has none), and the provider's HTTP status and request id when the error carried them. It never contains the provider's message. The panel shows a reason of its own only for the three provider reasons above, which an editor can wait out; every other failure reads the generic text. A run that failed before this version shows the generic text, because only the reason code is stored now.

## Decisions by the owner

2026-12-15 - decided by the owner (definition): the reasons shown are `rate-limited`, `service-error` and `service-timed-out`; classification is one table; the reason is stored in the existing `error` column with no new column or migration; the text is derived at read; one log line in `recordThenNotify`; the notifier's `{err}` log is removed; the old plan files are removed; nothing about retries.
2026-12-15 - decided by the owner (step 1 contract): the two reasons without a producer stay in the catalogue until the owner says otherwise.
2026-12-15 — approved by the owner: build as written.
