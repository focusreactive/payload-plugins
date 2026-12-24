# Provider failure reason

Date: 2026-12-15. Status: research, task definition.

Source: 2026-12-15-provider-failure-reason.source.local.md

Base: commit `fb3533f96` (local only). It is revised by this task (R11).

## Problem statement

A production run hit an OpenAI rate limit (HTTP 429). The plugin turned every provider error into "service unreachable", so editors read it as a broken connection, and the provider's answer was stored nowhere; it was found only in the gateway's own log. The task: when a provider call fails, keep the reason, turn it into an editor text, and show that text. An editor sees a reason of its own only when the editor can act on it (wait and retry); every failure the editor cannot influence shows the generic text.

## Requirements

- R1 (in) A failed provider call keeps a reason, the reason maps to an editor text, and the editor sees that text.
- R2 (in) Three provider reasons are shown to the editor: rate limited (429), service error (5xx), service timed out (a timeout with no status). Any other provider failure is not marked and reads the generic text.
- R3 (in) A failure the editor cannot influence (a rejected key, a model or schema setting, plugin configuration) shows the generic text, including the two advice failures of the OpenAI adapter.
- R4 (in) Classification of a foreign provider error into a reason is one table of `{ reason, when(facts) }` rows in `asTranslatorError`. Adding a reason costs one table row, one entry in `REASONS` and one text in `REASON_TEXT`; the total `Record` makes a missing text a type error. Texts stay in the server http layer, classification at the provider edge.
- R5 (in) Facts are read from the provider error by one function: `status` (a number on the error), `request_id` on the error or the `x-request-id` header, and a timeout shape. One `try/catch` around the read. No per-vendor layouts, no `retry-after`.
- R6 (in) `TranslatorError.facts` and `factsOf` carry the facts through the error chain: walk `cause` while it is an `Error`, no depth limit, no `Set`, no `try/catch`. `ProviderFacts` has no `undefined` form; `{}` means nothing was read. Facts are used only for the log line.
- R7 (in) The reason code is stored in the existing `error` column. No new column, no migration; status and request id are not stored.
- R8 (in) The editor text is derived from the stored reason when read (`runStateOf`, `get-document-status`), in production too. A row whose `error` is not a known reason (old rows) reads the generic text.
- R9 (in) When a run settles failed, `recordThenNotify` writes one `logger.error` line with reason, status, request id, document and locale; never the error object or its cause.
- R10 (in) The notifier's old log line that carries `{err}` is removed.
- R11 (in) `key-rejected`, `schema-rejected` and `model-no-structured-output` are removed from the catalogue and their texts dropped; the rewritten editor texts of the remaining reasons are kept.
- R12 (out) A per-attempt log, `lastAttempt` / `startsRetry`, the run reference in the locale row, and reasons for the two advice failures of `askOpenAI`.
- R13 (out) Anything about retries: stopping futile retries, reopening jobs, a retry budget.
- R14 (in) The plan files of `2026-12-14-provider-failures-say-what-happened` (definition, design, seam trace, step contracts, local review notes) are removed in this change; this task's own short plan files replace them.
- R15 (in) [inferred] The README of the plugin says what an editor now sees for a rate limit, a provider error and a timeout, and that any other provider failure reads the generic text — rests on: CLAUDE.md "When behaviour changes for a project that uses the plugin, update the package README.md in the same change". The owner edits README text; the step proposes it.

## Task steps

1. Catalogue and facts: remove the three reasons and texts (R11); one-table classification with facts reading (R4, R5); facts through the error chain (R6); `askOpenAI` advice failures stay unmarked (R3). The stage maps a classified transport failure to its reason. — covers: R2, R3, R4, R5, R6, R11
2. Storage, reading and log: store the reason code in `error`, derive the text at read in `runStateOf` and `get-document-status`, one log line in `recordThenNotify`, remove the notifier's `{err}` log (R1, R7-R10); remove old plan files, README proposal (R14, R15). — covers: R1, R7, R8, R9, R10, R14, R15

## Acceptance criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R2, R4 | A provider error with status 429 is classified `rate-limited`, status 500-599 `service-error`, a timeout shape with no status `service-timed-out` | unit test on `asTranslatorError` |
| AC2 | R2, R3 | A 401, a 400, an unknown error and an error with no readable facts are not marked; the editor reads the generic text | unit test on `asTranslatorError` and `reasonText` |
| AC3 | R3 | The two `askOpenAI` advice failures reach the editor as the generic text | unit test on `askOpenAI` plus the stage |
| AC4 | R4 | `REASON_TEXT` has an entry for every entry of `REASONS` and a missing text fails the type check | `check-types` with a temporary extra reason |
| AC5 | R5 | A throwing getter on the foreign error does not throw out of the facts read; `{}` results | unit test |
| AC6 | R6 | Facts of a `cause` three or more levels deep are reachable from the outer error; a non-`Error` cause ends the walk | unit test on `factsOf` |
| AC7 | R7 | A run that fails with 429 stores exactly `rate-limited` in `error`; no new field exists on the run record | integration test on `recordThenNotify` and the store |
| AC8 | R8 | Given a row with `error` = `rate-limited`, the document state and the document status show the rate-limit text with `NODE_ENV=production` | unit tests on `runStateOf`, `get-document-status` |
| AC9 | R8 | Given an old row whose `error` holds a sentence, both read paths show the generic text | unit tests |
| AC10 | R9 | A failed run writes one `logger.error` line with reason, status, request id, document, locale, and the line contains neither the error object nor its message | test with a fake logger |
| AC11 | R10 | A failed run with no `onFailed` callback writes no log line carrying `err` | test on `LifecycleNotifier` |
| AC12 | R11 | `REASONS` has none of the three removed names, and no source or test refers to them | grep, `check-types` |
| AC13 | R14 | No file of the 2026-12-14 plan set remains under `docs/plans/` | `ls` |
| AC14 | R1 | End to end on `apps/dev` with a provider that answers 429: the locale row shows the rate-limit text | walked by hand on the stand, after a build |
| AC15 | R15 | A README paragraph is proposed to the owner and the README is not edited by the agent | owner review |

## Codebase map

Paths under `packages/payload-plugin-translator/src/`. State of `fb3533f96`.

- Provider edge: `translation-providers/shared/errors/asTranslatorError.ts` (today wraps any foreign error into `TransportError`, code `transport`, original on `cause`), `shared/errors/TransportError.ts`, `shared/AskModel.provider.ts` (calls it), `openai/askOpenAI.ts` (marks `model-unavailable`; the schema and format advice failures are unmarked `ProviderConfigurationError`).
- Error base: `core/errors/TranslatorError.ts` (no `facts` there yet), `core/errors/failureReason.ts` (`REASONS`, marker `[translator:<reason>] detail` in the message, `readFailureReason`, `markFailureReason`).
- Stage: `core/translation-pipeline/stages/translation/TranslationFailed.ts` (`REASON_FOR_CODE`: `transport` becomes `service-unreachable`) and `Translation.stage.ts`. A classified reason has to reach this mapping from the transport error.
- Texts: `server/shared/http/toClientErrorMessage.ts` (`REASON_TEXT`, `reasonText`, `failureReasonText`, `toClientErrorMessage`, `GENERIC_TRANSLATION_ERROR`), used by `withErrorHandler.ts`.
- Storage: `server/features/translate-document/recordThenNotify.ts:82-84` stores `toClientErrorMessage(messageOf(event.error))`, the finished sentence; run record `server/modules/runs/RunRecord.collection.ts`, `RunRecord.store.ts`.
- Read paths: `server/modules/runs/runStateOf.ts:41-43` (`failureOf`, passes the stored text through `toClientErrorMessage` again), `server/features/get-document-status/model.ts:48-62` (passes the stored text through unchanged), `get-document-state`, `get-list-state` handlers.
- Log: `server/modules/lifecycle/LifecycleNotifier.ts:32-46` logs `{err}` only when the host has no `onFailed`.
- Tests that pin the touched behaviour: `core/errors/__tests__/failureReason.test.ts`, `server/shared/http/__tests__/{reasonText,toClientErrorMessage,withErrorHandler}.test.ts`, `translation-providers/shared/errors/__tests__/taxonomy.test.ts`, `openai/__tests__/askOpenAI.test.ts`, `server/modules/runs/__tests__/runStateOf.test.ts`, `stages/translation/__tests__/reasonReachesAPerson.test.ts`.
- Reuse: the reason catalogue, the marker format and `REASON_TEXT` already exist; only the table, facts and stored-code read are new.

Architectural constraints: `UserFacingFailureReason`/`REASONS` are internal (not a public change); `TranslationFailureCode` is public (`/provider` subpath), so its codes stay. A vendor error can carry an API key: nothing from the error's message or cause may reach storage, the log line or the wire. The generic `createTranslationProvider({ askModel })` sends any host-written `askModel` through the same `asTranslatorError`, so classification works from the shape of a foreign error, not from OpenAI classes. Swc package: relative imports end in `.js`.

Prior art: `docs/plans/2026-12-14-provider-failures-say-what-happened*` (the plan set this task replaces; its step 1 is `fb3533f96`). Its step 2 work is uncommitted elsewhere and is reference only, not the base. Rejected there and not rebuilt here: new run-record column, per-attempt log, retry changes.

## External dependencies

- OpenAI SDK error shape (`status` on `APIError`, `APIConnectionTimeoutError` for timeouts): installed `openai` 4.104.0, `node_modules/openai/error.d.ts:5` (`status`), `:30` (timeout class). Confirmed. A host-written `askModel` may throw other shapes; those read as unclassified and show the generic text (accepted by R2).
- Other providers (Bedrock, Anthropic, a gateway): not read on purpose (R5); an unrecognised shape means generic text.

## Non-functional scan

- Performance: N/A, one table lookup per failed call.
- Security / access control: relevant — the vendor error can hold secrets; the stored value is a fixed code, the log line never takes the error object or its cause (AC7, AC10). Load `plugin-security` before building.
- Accessibility: N/A, only the text changes.
- i18n: relevant — the texts are English only today, like all existing texts; no change in approach.
- Observability: relevant — R9 and R10 are the observability change.

## Open questions

1. **Base has no facts code** *[non-blocking]* — the source says `TranslatorError.facts` and `factsOf` "stay", but at `fb3533f96` they do not exist (they came with the uncommitted step-2 work, reference only). Matters because: reading "stay" as "already there" sends the build looking for code that is absent. Recommended: build them new, in the simplified form of R6.
2. **Other marked reasons in storage** *[non-blocking]* — R7 says the reason code goes into `error`. Reasons such as `permission-denied` or `service-no-answer` are also marked today. Matters because: storing a code only for the three new reasons leaves two storage formats for one column. Recommended: store the code for every marked reason, and the generic marker (null) for an unmarked failure; old sentence rows read generic.
3. **What an unmarked failure stores** *[non-blocking]* — with `error` holding a code, an unmarked failure needs a value that is not a sentence. Matters because: `null` also means "no error" on delivered rows. Recommended: store null in `error` on a failed row and read it as generic; the `outcome` column already says failed.
4. **Development environment** *[non-blocking]* — `toClientErrorMessage` today shows the raw message in `development`/`test`. R8 says an unknown stored value reads the generic text. Matters because: a dev who relies on seeing the raw provider text loses it. Recommended: follow R8 (generic everywhere on the stored-row read path); the raw error stays in the log line facts and `onFailed`.
5. **Timeout shape** *[non-blocking]* — "a timeout with no status" is not defined. Recommended: the OpenAI `APIConnectionTimeoutError` name or code `ETIMEDOUT`/`ECONNABORTED`/`AbortError` name, nothing wider.
6. **Restate check** — "service error (5xx)": every status 500-599 including 501; "rate-limited": 429 only. Confirmed by the source, no question.

## Risks and constraints

- Reasons must stay inside the Record-and-table pattern; an `if` chain regrowing is the failure the source names.
- Old rows hold sentences; the generic fallback is the migration.
- Plan 2026-12-14 files are removed in the same change; commit `fb3533f96` is not rewritten.

## Readiness

Unresolved `[blocking]` questions: 0. IN requirements with no acceptance criterion: 0. Soft: the reason's path from the transport error to the stage mapping (today code `transport` maps to one reason) is a small design choice, stated for the build.

## Decisions by the owner

2026-12-15 — decided by the owner: the decisions of the source are final (rate-limited, service-error, service-timed-out only; one classification table; no new column; text derived at read; one log line; old plan files removed).

## Suggested next step

Next: sp-task

Two steps, structure only, no architecture vector beyond a small contract at the provider edge. The seam to watch while building is the reason's path from `asTranslatorError` through `TranslationFailed` to the stored code and back to the text.

## Progress

- Step 1 — built 2026-12-15 · contract: 2026-12-15-provider-failure-reason.step-1.task.md · catalogue trimmed, one-table classification, facts read and carried; 10 of 10 criteria met
  For the next step: `factsOf` is built and tested but not exported; the log line is its first consumer. The OpenAI SDK timeout error has `name` "Error", so the timeout shape also reads the constructor name. `service-unreachable` and `translation-not-configured` stay in the catalogue with no producer (contract open question 1, owner kept the default).
- Step 2 — built 2026-12-15 · contract: 2026-12-15-provider-failure-reason.step-2.task.md · reason code stored in `error`, text derived at read, one failure log line; 12 of 13 criteria met, AC14 not verified
  For the next step: AC14 (walk on `apps/dev` with `TRANSLATOR_DRY_RUN=rate-limit`) is still owed; the owner chose to go on without it. `toClientErrorMessage` left the http barrel and `reasonText` entered it, an edit the owner accepted into the task. The README proposal is in the step 2 contract, not applied.
