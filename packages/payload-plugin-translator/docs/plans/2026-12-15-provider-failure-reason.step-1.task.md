Build step: 2026-12-15-provider-failure-reason.md #1

# Provider failure reason - step 1 contract: catalogue, facts, classification

Date: 2026-12-15. Base: commit `fb3533f96`. The owner's decisions in the definition are adopted and not reopened here.

## Requirements / Task restatement

Step 1 of the definition. The catalogue loses three reasons (`key-rejected`, `schema-rejected`, `model-no-structured-output`) and their texts. A provider error is read for three facts (status, request id, timeout shape) by one function, and classified into a reason by one table of `{ reason, when(facts) }` rows in `asTranslatorError`; the three reasons that survive classification are `rate-limited`, `service-error` and `service-timed-out`. The facts travel on `TranslatorError.facts` and are reachable from an outer error through `factsOf`. The translation stage lets a classified reason through, and a transport or configuration failure that was not classified reads the generic text, including the two advice failures of `askOpenAI`.

Out of this step: storing the reason, reading the text from the stored row, the log line, removing the notifier's `{err}` log, plan-file removal and the README proposal (step 2). After this step the reason exists on the thrown error and nothing yet stores it.

## What already exists

- Platform: nothing relevant.
- Installed libraries: `openai` 4.104.0 gives `status` on `APIError` and `APIConnectionTimeoutError` (`node_modules/openai/error.d.ts:5`, `:30`). The plugin never imports the SDK in `asTranslatorError`: it reads the shape, because a host-written `askModel` sends any error through the same function.
- Project: `core/errors/failureReason.ts` (`REASONS`, marker format, `markFailureReason`, `readFailureReason`); `TranslationFailed.ts` and `Translation.stage.ts` already pass an error whose message carries a marker through unchanged (`alreadyNamesItsReason`); `REASON_TEXT` is a total `Record`, so a reason without a text already fails the type check (checked: an extra reason fails `check-types`).
- Verdict: reuse the marker as the one carrier of a reason; new code is the facts reader, the table, `facts` on the base error and `factsOf`. The old facts code from the earlier plan does not exist at the base and is built new in the simplified form of R6.

## Decisions

1. **A classified reason travels as the marker in the message of the `TransportError` that `asTranslatorError` returns.** The stage already passes a marked error through, so the stage needs no new reading. Lost: a `reason` field on `TransportError` (a second carrier next to the marker, which `model-unavailable` and the permission errors already use, so the stage and the store would have to read two things). Cites: `Translation.stage.ts` `alreadyNamesItsReason`.
2. **`REASON_FOR_CODE` becomes `Record<TranslationFailureCode, UserFacingFailureReason | null>`; `transport` and `config` map to `null`, and `TranslationFailed` then carries an unmarked message.** An unclassified provider failure reads the generic text (R2), and the two advice failures of `askOpenAI` are `ProviderConfigurationError` (code `config`), which must also read generic (R3). Lost: keeping `transport -> service-unreachable` (contradicts R2: it is the very label that read a 429 as a broken connection) and keeping `config -> translation-not-configured` (contradicts R3). Cites: `TranslationFailureCode` is public, so no code is removed or renamed. Consequence in open question 1.
3. **Classification is one table in `asTranslatorError.ts`**, rows `{ reason, when(facts) }`, first match wins, `rate-limited` for status 429, `service-error` for 500 to 599, `service-timed-out` for a timeout shape with no status. A row that matches marks the message; no match leaves the message unmarked. Lost: an `if` chain (the failure the owner names); one table per vendor (R5). Cites: R4.
4. **`readProviderFacts(error: unknown): ProviderFacts` is one function in `translation-providers/shared/errors/readProviderFacts.ts`, one `try/catch` around the whole read, `{}` on a throw or on a non-object.** It reads `status` when it is a number, `requestId` from `request_id` on the error or the `x-request-id` header (a plain object or a `Headers`), and `timedOut` for the shape: name `APIConnectionTimeoutError`, code `ETIMEDOUT` or `ECONNABORTED`, name `AbortError`, nothing wider. It never reads `message`. Lost: per-vendor layouts, `retry-after`. Cites: R5.
5. **Facts live on the base error.** `core/errors/ProviderFacts.types.ts` holds `ProviderFacts = { status?: number; requestId?: string; timedOut?: true }`; `TranslatorError` takes an optional `facts` in its options and keeps `readonly facts: ProviderFacts`, default `{}`; `factsOf(error: unknown): ProviderFacts` in `core/errors/factsOf.ts` walks `cause` while it is an `Error` and returns the first non-empty `facts` of a `TranslatorError`, else `{}`. No depth limit, no `Set`, no `try/catch` (R6). Shape check fired (a new optional option on a base class, an all-optional type, three values that travel together); compared: a bag of optional keys (chosen: the three facts are independent observations and any subset can be read), a `ProviderFacts | null` form (R6 forbids an undefined form), one discriminated union (nothing says which facts exclude which). `ProviderFacts` is exported from the `core/errors` barrel, which `translation-providers` imports; `factsOf` is not exported until step 2 names its consumer (the log line).
6. **`askOpenAI` changes only by a rename.** Its two advice failures stay unmarked `ProviderConfigurationError` and reach the generic text through decision 2. The local label `"schema-rejected"` of its private `SchemaRejection` type is the same string as a removed reason; it is renamed so the removed name occurs nowhere, rather than weakening the grep. Lost: leaving two meanings of one string.
7. **The three reasons leave `REASONS` and `REASON_TEXT`; the existing reason lists in the two tests are updated.** The type check enforces the text side.

New surface: `readProviderFacts`, `factsOf`, `ProviderFacts`, the optional `facts` option and field; two callers each: `readProviderFacts` is called by `asTranslatorError` (one caller; its second consumer is the generic `createTranslationProvider` path, which reaches it through the same function, so no second entry point) and `factsOf` has its first caller in step 2 and is tested here. Nothing is added to `src/index.ts`. Written contract of a unit: `readProviderFacts` and `factsOf` and the table owe callers things their signatures cannot state (never throws, `{}` means nothing read, walk ends at a non-`Error`); the tests are written from the criteria, with the functions stubbed first. Escalate: no, one seam (provider edge to stage), and the design is small.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2, R4 | A foreign error with status 429 is classified `rate-limited`, 500 and 599 and 503 `service-error` (and 499 and 600 are not), and a timeout shape with no status is `service-timed-out`; the returned error is a `TransportError` whose marker reads that reason | `src/translation-providers/shared/errors/__tests__/asTranslatorError.test.ts`, `bunx vitest run` on the file | exit 0, each case runs |
| AC2 | R2, R3 | A 401, a 400, a plain `Error`, a string, an object with no readable facts and a timeout shape that also has a status each give an unmarked `TransportError`; `reasonText(readFailureReason(message))` is the generic text | the same file | exit 0 |
| AC3 | R3 | The two `askOpenAI` advice failures (schema rejected, model does not support the format) end as the generic text after the stage: no marker on the stage's thrown message | `askOpenAI.test.ts` extended, plus `reasonReachesAPerson.test.ts` rows for code `config` and `transport` without a reason | exit 0 |
| AC4 | R4 | `REASON_TEXT` has an entry for every entry of `REASONS`, and a missing text is a type error | add a temporary extra reason to `REASONS`, run `bun run check-types`, see `TS2741` at `toClientErrorMessage.ts`, revert | the temporary reason fails the check; the final tree passes |
| AC5 | R5 | `readProviderFacts` reads `status`, `requestId` from `request_id`, `requestId` from an `x-request-id` header held as a plain object and as a `Headers`, and the timeout shapes; an error with a throwing getter on `status`, and `null`, give `{}` without throwing | `src/translation-providers/shared/errors/__tests__/readProviderFacts.test.ts` | exit 0 |
| AC6 | R6 | `factsOf` returns the facts of a `cause` three and more levels deep from the outer error, returns `{}` when the chain holds none, and stops at a non-`Error` cause | `src/core/errors/__tests__/factsOf.test.ts` | exit 0 |
| AC12 | R11 | `REASONS` has none of the three names, and no file under `src/` contains them | `grep -rn "key-rejected\|schema-rejected\|model-no-structured-output" src` and `check-types` | grep prints nothing; check-types exits 0 |
| AC16 | R2, R4 | Through `createTranslationProvider` and the stage, a throw with status 429 ends as an error whose marker reads `rate-limited`; with 503 `service-error`; a timeout `service-timed-out`; the same throw with status 401 reads no reason | `reasonReachesAPerson.test.ts`, rows that go through `createTranslationProvider({ askModel })` | exit 0 |
| AC17 | R2, R4 | A classified error never carries the vendor's text: the message of the classified error and the stage's thrown message contain none of the foreign message, and `facts` holds no `message` | test in `asTranslatorError.test.ts` with a message that holds `sk-proj-` | exit 0 |
| AC18 | - | The package still type-checks, lints without a new finding in changed files, and its whole test suite passes | `bun run check-types`; `bunx ultracite check` on the changed files; `bunx vitest run` | exit 0; no finding in a changed file; all tests pass |

## Pre-flight

Run against the untouched tree at `fb3533f96` in `packages/payload-plugin-translator`.

- AC1: `asTranslatorError.test.ts` does not exist; today every error is an unmarked `TransportError`, so the 429 case would fail. Result: no such test, behaviour absent. Classification: change.
- AC2: today an unclassified error is unmarked at `asTranslatorError`, but at the stage `transport` is marked `service-unreachable`; the generic-text half fails today. Classification: change.
- AC3: `reasonReachesAPerson.test.ts` row `["config", "translation-not-configured"]` passes today, so a generic row would fail today. Classification: change.
- AC4: temporary extra reason in `REASONS`, `bun run check-types`: failed with `TS2741 Property '"tmp-extra"' is missing` at `toClientErrorMessage.ts(7,7)`; reverted, tree clean. Classification: invariant, holds now.
- AC5, AC6, AC16, AC17: the files and functions do not exist. Classification: change.
- AC12: `grep` finds the three names in five `src` files (`failureReason.ts`, `toClientErrorMessage.ts`, `askOpenAI.ts` and the tests `failureReason.test.ts`, `reasonText.test.ts`). Classification: change.
- AC18: `bun run check-types` exit 0; `bunx vitest run` on `src/translation-providers src/core/errors src/server/shared/http src/core/translation-pipeline/stages/translation`: 18 files, 349 tests pass; `ultracite check src` prints existing warnings only. Classification: invariant, holds now (the full suite was not run at the base; the scoped run is the baseline).

## Risk notes

- Risk: high. It touches an error base class and the provider edge that every provider path crosses, and the generic `createTranslationProvider` sends host-written errors through the same table. A test is required for each criterion before the code, and the regression sweep over `asTranslatorError`, `TransportError` and `REASON_FOR_CODE` consumers is mandatory.
- Size: normal (a shared base class and a contract for three units).
- Security: the vendor error can carry an API key. The marker is built from the reason only, `readProviderFacts` never reads `message`, and the cause stays on `cause` (AC17). The plugin security rules are loaded before the build.
- `asTranslatorError` is also called in `translateOrWrap.ts` on every non-Payload error of the pipeline. A non-provider error that happens to carry a numeric `status` of 429 or 5xx would be read as a provider reason. Accepted: it takes an error that is not a `TranslatorError`, not an `APIError` and carries such a status; open question 4.
- `factsOf` has no cycle guard by decision of the owner; a `cause` loop would not end. Errors built by this package and by the OpenAI SDK have none.
- A host that switches on `TranslationFailureCode` is unaffected: codes are unchanged.

## Open questions

1. [non-blocking] After this step the reasons `service-unreachable` and `translation-not-configured` have no producer: their only source was the two stage mappings of decision 2. Their texts stay but no failure reaches them. Recommended: remove both from `REASONS` and `REASON_TEXT` in this step, since an unreachable text is dead copy. Default until the owner answers: leave them in the catalogue, as R11 lists only three removals.
2. [non-blocking] The base has no `facts` code (the definition's open question 1). Recommended and applied: build it new in the simplified form of R6.
3. [non-blocking] Timeout shape. Applied: name `APIConnectionTimeoutError`, code `ETIMEDOUT` or `ECONNABORTED`, name `AbortError`, nothing wider. A user-initiated abort also has the `AbortError` name; the pipeline does not abort calls today, so it reads as a timeout. Recommended: keep.
4. [non-blocking] `translateOrWrap` also classifies non-provider pipeline errors (see Risk notes). Recommended: accept, as the table only marks a numeric `status` of 429 or 5xx and a timeout shape.

## Decisions by the owner

2026-12-15 - decided by the owner (definition): the reasons shown are `rate-limited`, `service-error` and `service-timed-out`; classification is one table; facts through the error chain are simplified (no depth limit, no `Set`, no `try/catch`, no undefined form); the reason is stored in the existing `error` column in step 2; nothing about retries.

2026-12-15 — approved by the owner: build as written.
