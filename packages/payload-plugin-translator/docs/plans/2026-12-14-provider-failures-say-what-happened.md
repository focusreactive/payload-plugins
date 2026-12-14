# Provider failures say what happened

Date: 2026-12-14. Status: research — task definition.

Source: 2026-12-14-provider-failures-say-what-happened.source.local.md

## Problem statement

When the translation provider refuses a request, the plugin cannot tell anyone why. Every provider
failure that is not a model-access error becomes "the translation service could not be reached".
That covers a rate limit, a rejected key and a provider outage alike. The details that would say which
it was (HTTP status, provider request id, retry-after) are dropped before anything is stored. A
production bulk run through an AI gateway lost 158 of 187 translations to rate limits (HTTP 429). The
retries all fell inside the same limit window. Editors were told to check their connection, and the
developers found the cause only in the gateway's own log.

Separately, any failure without a reason reaches the editor as "Translation failed. See the server
logs for details.". That text is useless to a non-technical editor. On a host with its own `onFailed`
callback, the plugin writes nothing to the server log at all.

## Requirements

- R1 (in) A rate-limit reply (HTTP 429) is a failure reason of its own, distinct from "the service could not be reached", with editor-facing text that says to wait and try again.
- R2 (in) For a provider failure the plugin keeps the details that are safe to keep: HTTP status, the provider's request id, and the retry-after value when present. The vendor's raw message is never stored.
- R3 (out) The plugin waiting for the provider's retry-after. Retries already exist on two levels (the OpenAI SDK, 2 by default and honouring retry-after up to 60 s; the job queue, 3 attempts at 5/10/20 s); waiting out a limit stays with the SDK. See R13.
- R4 (in) The locale row in the document panel and in the list shows the failure's reason, not "unreachable".
- R5 (in) Every failure text an editor can see is written for a non-technical reader. It says what happened and what to do, without naming server logs, config options or access functions. This covers the generic fallback text and the developer-facing reason texts.
- R6 (in) A failed locale shows the editor a reference they can pass to developers, and the developer can find the failure's server-side record by it.
- R7 (in) Every failed attempt of a run is written to the server log with the run reference, document, locale, attempt number, whether it was the last attempt, and the safe details of R2.
- R8 (in) [inferred] Besides the rate limit, a rejected key (401/403), a provider-side error (5xx) and a timeout are told apart from an unreachable service, each with its own editor text — rests on: `asTranslatorError.ts:8-14` collapses all of them the same way, and the 2026-08-25 provider research (P2) named retryable vs fatal as indistinguishable.
- R9 (in) [inferred] The two provider failures that already carry advice (the model does not support the response format; the response schema was rejected) reach the editor as a reason instead of the generic text — rests on: `askOpenAI.ts:94-97` leaves them unmarked, so `toClientErrorMessage.ts:48-56` replaces them with the generic text outside development.
- R10 (out) An in-plugin rate limiter.
- R11 (out) Changing how the AI gateway routes the model between providers; that is the host project's configuration.
- R14 (in) [inferred] A reason's editor text reaches the editor in production; today it never does — rests on: `recordThenNotify.ts:83` stores the already-sanitised text (no marker left), and `runStateOf.ts:41-43` passes it through `toClientErrorMessage` again, which outside development replaces any unmarked text with the generic one. Checked 2026-12-14: stored "The translation service could not be reached. Check the connection and try again.", shown "Translation failed. See the server logs for details.".
- R12 (in) [inferred] A failure a retry cannot fix (rejected key, model unavailable, translation not configured, schema rejected) is not retried by the job queue; it settles as failed on the first attempt — rests on: the queue retries every error 3 times (`PayloadJobsRunnerProvider.ts:45-51`), so a rejected key is sent four times with a known outcome.
- R13 (in) [inferred] The README says that the provider client's own retries are what waits out a rate limit, and that `maxRetries: 0` turns that off — rests on: `node_modules/openai/core.js:402-461` (the SDK retries 429 and reads retry-after up to 60 s), and the production run in the source had `maxRetries: 0`.

## Task steps

1. The plugin names what went wrong. The stored reason text reaches the editor (sanitised once, not twice), provider failures are classified into reasons, the two advice texts are marked, and every editor text is rewritten. — covers: R14, R1, R4, R5, R8, R9
2. A failure can be traced. Safe details are kept, every attempt is logged, and the editor sees a reference. — covers: R2, R6, R7
3. Retries are spent only where they can help, and the README says who waits out a rate limit. — covers: R12, R13

## Codebase map

All paths under `packages/payload-plugin-translator/src/`. Installed versions: payload 3.90.1,
openai 4.104.0, pino 9.14.0.

**How a provider failure travels today**

| Hop | File | What is kept | What is lost |
|---|---|---|---|
| provider call | `translation-providers/openai/askOpenAI.ts:159-166` | model-access → marked `model-unavailable`; schema/format → unmarked advice (`:94-97`) | everything else rethrown raw |
| port wrapper | `translation-providers/shared/AskModel.provider.ts:132-136` → `shared/errors/asTranslatorError.ts:8-14` | any foreign error → `TransportError` (code `transport`), original on `cause` | status, headers, request id survive only on `cause` |
| pipeline | `core/translation-pipeline/model/runCalls.ts:45-70` | first failure stops new calls, rethrows | — |
| stage | `core/translation-pipeline/stages/translation/Translation.stage.ts:25-34`, `TranslationFailed.ts:6-12` | code → reason; `transport` → `service-unreachable` | schema advice text (moves to `cause`) |
| job task | `server/modules/task-runner/payload-jobs-runner/PayloadJobsRunnerProvider.ts:139-155` | live error noted per locale, rethrown | Payload rewraps as `TaskError`: only `message` stored in `payload-jobs.log[].error` |
| workflow | same file `:200-221`, `model/owedIfGaveUp.ts`, `model/whatALocalesThrowMeans.ts` | reports `failed` only on the last attempt; later locales `abandoned` | non-final attempts reported nowhere |
| run record | `server/features/translate-document/recordThenNotify.ts:82-84` | `error = toClientErrorMessage(message)` | the raw cause (comment at `server/shared/http/toClientErrorMessage.ts:39-40` claims otherwise) |
| log | `server/modules/lifecycle/LifecycleNotifier.ts:32-46` | logs `{err}` only when the host has no `onFailed`; pino appends cause messages | status/headers/request id (pino skips `cause` properties); no run handle, no attempt |
| wire | `server/modules/runs/runStateOf.ts:41-53, 115`, `types/wire/RunState.ts:14-18` | `message` only | run handle deliberately not sent ("cancel and retry act on the run") |
| UI | `client/entities/translation/model/localeRow.ts:18,31-32`, `client/entities/translation/ui/LocaleStatus/LocaleStatus.tsx:77` | renders `Failed — {message}` | — |

**Related pieces**

- Reason catalogue: `core/errors/failureReason.ts` (`markFailureReason`, `readFailureReason`) and the editor texts in `server/shared/http/toClientErrorMessage.ts:5-22`.
- Run record: `server/modules/runs/RunRecord.collection.ts`, slug `translator-runs`, hidden, access all `false`. Fields: `handle`, `targetLng`, `outcome`, `error` (text), `attempts`, `queuedAt`/`startedAt`/`settledAt`. Unique index `(handle, targetLng)`.
- Retry defaults: `PayloadJobsRunnerProvider.ts:45-51`, attempts 3, exponential, 5000 ms. These apply to both the task and the workflow.
- Call concurrency: `providerCallConcurrency`, default 4 (`settings.ts:40-49, 85`). It bounds the calls inside one document-locale run. Payload autorun takes `limit: 50` jobs per tick and runs them in parallel (`PayloadJobsRunnerProvider.ts:23-26`; Payload `runJobs/index.js:389-399`).
- A locale not attempted because a sibling failed is already shown apart: `not-started`, "Skipped — the run stopped at …" (`LocaleStatus.tsx`).
- The only built-in provider is `openai/`. The generic `createTranslationProvider({ askModel })` sends any host-written `askModel` through the same `asTranslatorError`. So classification has to work from a foreign error's shape, not from OpenAI classes.

**Landing site, verified for the design (2026-12-14)**

- The one place both runners pass on every attempt is the translate-document handler wired in `server/features/translate-document/wireTranslateRunner.ts`. It sees the live error and has the handle, target locale and previous attempts. `recordThenNotify.ts` sees only the final event, and `sync-runner/SyncTaskRunner.ts:50` reports straight to `context.report`.
- Payload 3.90.1 has no per-error "do not retry". The only per-error escape is `JobCancelledError`, which marks the job cancelled, not failed. The other candidate is adjusting the in-memory job before throwing, and it is unverified. A retry verdict belongs as a pure file in `payload-jobs-runner/model/`, beside `isLastAttempt.ts` and `owedIfGaveUp.ts`.
- `UserFacingFailureReason` and `REASONS` (`core/errors/failureReason.ts`) are internal, so new reasons are not a public change. `REASON_TEXT` is a total `Record`, so a missing editor text fails type-check. `TranslationFailureCode` is public (`/provider` subpath, `docs/API.md:46`, `docs/PROVIDERS.md:63`).
- A new run-record field is added in four places: `RunRecord.collection.ts`, `RunRecord.store.ts` (`:28` default, `:83` read, `:137` re-queue reset) and `RunRecord.types.ts` (`:24`, `:52`). SQL hosts need a migration (`docs/CONFIGURATION.md:26`, `docs/UPGRADING.md:349-364`).
- Wire consumers of the `failed` variant: `client/entities/translation/model/localeRow.ts`, `model/listChip.ts:11-22` (list chip), `ui/LocaleStatus/LocaleStatus.tsx:77`. Stubs and tests that build `RunState` are listed under `client/entities/translation/__tests__/` and `model/__tests__/`, so an optional field is cheaper.
- Tests that pin reason texts: `core/errors/__tests__/failureReason.test.ts`, `stages/translation/__tests__/reasonReachesAPerson.test.ts`, `openai/__tests__/askOpenAI.test.ts:285,298`, `server/shared/http/__tests__/{toClientErrorMessage,withErrorHandler}.test.ts`, `server/shared/access/__tests__/permission.test.ts:106,119`.

**Architectural constraints**

- The core does not import vendor SDKs. A 429 has to be recognised at the provider boundary (`translation-providers/`) or by reading a structural `status`, never by `instanceof RateLimitError` in the core.
- `TranslationFailed`'s `code` is public: the README states that every provider failure carries one, and `onFailed` hands it to hosts. New codes are additions to a public union.
- The 2026-10-26 run-record design (`2026-10-26-the-plugin-keeps-its-own-record.design.md`, "error is sanitised at write") chose a single text column and no code column, because "no consumer branches on it". R1, R3 and R4 add such consumers. That decision is revisited, not silently reversed.
- Client layering: the reference of R6 reaches the client only through `types/wire/RunState.ts`.

**Prior art**

- `2026-08-25-openai-provider-refresh-research.md` A3, A11, P2: failures collapse, and retryable vs fatal cannot be told apart. The typed failure codes came out of it, but `transport` still swallows every status.
- `2026-06-15-translator-audit-findings.md`: the SDK's own retries (2× on 429/5xx) and the `maxRetries`/`timeout` pass-through.
- Commit `0d6cc04a0`: the model-access failure got its own reason. That is the pattern R1 and R8 extend.

## External dependencies

| System | Capability needed | Evidence |
|---|---|---|
| OpenAI SDK 4.104.0 | 429 as a distinct error with `status`, `headers` (case-insensitive record), `request_id` | `node_modules/openai/error.js:9-69`, `core.js:548-557` |
| OpenAI SDK | 401/403, 5xx, timeout told apart | `error.js:39-69` (`AuthenticationError`, `PermissionDenied`, `InternalServerError`), `:88-92` (`APIConnectionTimeoutError`) |
| OpenAI SDK | its own retry honours retry-after | `core.js:424-461`, only when 0–60 s; the project in the source set `maxRetries: 0` |
| OpenAI SDK | `err.message` free of raw body | **no**: a non-JSON body lands in the message (`error.js:21-37`). This is why R2 never stores it |
| Payload Jobs 3.90.1 | postpone a job without spending an attempt | **no**: every re-queue goes through `handleTaskError`/`handleWorkflowError`, which write `totalTried + 1` (`queues/errors/handleTaskError.js:110-119`). Setting `job.waitUntil` in memory before throwing does postpone it (`:23-30, 84-107`) but spends the attempt. Backoff `delay` is a number only (`calculateBackoffWaitUntil.js:5-14`) |
| Vercel AI Gateway | sends `retry-after` on a 429 it forwards | not confirmed |

## Acceptance criteria (draft)

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | Given a provider that throws an error with `status: 429`, the run settles with the rate-limit reason, not `service-unreachable` | unit test on the classification; integration test in apps/dev with a stub provider |
| AC2 | R8 | Errors with status 401, 403, 500, 503 and an SDK timeout each settle with their own reason; a connection error with no status still settles as `service-unreachable` | unit test, one case per status |
| AC3 | R1, R8 | A host-written `askModel` that throws a plain object with `status: 429` (not an OpenAI class) is classified the same as the SDK's error | unit test |
| AC4 | R2 | After a 429 with headers `x-request-id` and `retry-after`, the stored record holds status 429, that request id and that retry-after; no stored or logged field holds the vendor's message text | integration test reading the run record and the captured log |
| AC5 | R12 | Given a provider that throws with `status: 401`, the run settles as failed after one attempt; given `status: 429` or `503`, the queue still retries it | integration test counting provider calls |
| AC6 | R13 | The README's provider section names the client's `maxRetries` as what waits out a rate limit and says `0` disables it | review of the README diff |
| AC7 | R4, R5 | The locale row of a rate-limited run shows the rate-limit text, and no editor text in the reason catalogue or the fallback names "server logs", a config option or an `access` function | component test on `LocaleStatus`; a test over the catalogue |
| AC8 | R5 | Outside development, an unclassified failure shows the new fallback text, not "See the server logs for details." | unit test on `toClientErrorMessage` with `NODE_ENV=production` |
| AC13 | R14 | Outside development, a run that failed with a marked reason shows that reason's text through the document-state read, not the generic text | test over the record-then-read path with `NODE_ENV=production`, red before the fix |
| AC9 | R9 | Outside development, the "model does not support the response format" and "schema rejected" failures show their own editor text | unit test |
| AC10 | R6 | A failed locale row shows a reference, and the same reference appears in the run record and in the log entry of that failure | component test plus integration test matching the three |
| AC11 | R7 | With the host's `onFailed` set, a failed attempt is still logged; each non-final attempt is logged with its attempt number and marked not last | integration test with a capturing logger |
| AC12 | R2, R7 | Negative path: a provider error whose message contains an API-key-shaped string leaves no trace of it in the run record, the job record or the log | integration test with a planted `sk-…` value |

## Non-functional scan

- **Performance** — relevant. Autorun takes 50 jobs per tick in parallel, times 4 calls each, which is up to 200 calls at once. Tuning that is out of scope, but the README has to say it.
- **Security / access** — relevant. R2/AC12: vendor messages can carry key fragments or raw response bodies. The reference of R6 is not a secret: the run record is hidden and its access is closed.
- **Accessibility** — relevant, low. Longer status texts in the row must still wrap and stay readable. The reference must be selectable or copyable as text.
- **i18n** — N/A. The admin texts of the plugin are English only, as today.
- **Observability** — relevant, central: R7.

## Decisions by the owner

- 2026-12-14 — decided by the owner: on a rate limit the job waits for the provider's retry-after (or a rate-limit floor when there is none) and the attempt counts as usual (option (a)). The change stays small, and the run still ends after the configured attempts. **Superseded the same day**, see next line.
- 2026-12-14 — decided by the owner: the double sanitisation (R14) is fixed inside this task, not as a separate fix.
- 2026-12-14 — decided by the owner: the plugin does not wait for retry-after itself (R3 moved out). Retries already exist in the SDK and the queue; what was missing is a visible reason and a log. The plugin only stops retrying failures a retry cannot fix (R12) and documents who waits out a limit (R13).
- 2026-12-14 — decided by the owner: a failure a retry cannot fix is settled as failed in the run record first, then the Payload job is stopped with `JobCancelledError`. The job row in `payload-jobs` then carries `error.cancelled: true`; it is a service table no editor sees, and Payload offers no other public way to stop retries.
- 2026-12-14 — decided by the owner: a 429 with `insufficient_quota` is not told apart for now; it reads and retries as a rate limit.
- 2026-12-14 — decided by the owner: permission failures (`permission-denied`, `requester-missing`, `source-unreadable`) stay retried; they are not added to the list of failures a retry cannot fix.

## Open questions

1. **Waiting out a rate limit, given that Payload spends an attempt on every re-queue** *[resolved]* — superseded: R3 moved out, see Decisions by the owner. Options: (a) on a 429, set the job's wait to retry-after (or a rate-limit floor) and let the attempt count as usual, so a rate-limited run gives up after the configured attempts; (b) end the job and queue a fresh delayed job for the same run, so no attempt is spent, with the plugin's own cap on how many times; (c) only a longer fixed backoff for rate limits, ignoring retry-after. Matters because: (a) is small but a long limit still kills the run; (b) keeps runs alive but adds a second job per run and touches cancel and the "work that landed is not done twice" guarantees; (c) cannot follow the provider. Recommended: (a).
2. **What the editor's reference is** *[non-blocking]*. The run handle (the plugin's own, the same across retries and runners) or the Payload job id (exists only on the Payload Jobs runner). Matters because: a sync runner has no job id. Recommended: the run handle. Sending it reverses the "handle never crosses the wire" note, whose reason (cancel acts on the run) the reference does not touch.
3. **Where the safe details live** *[non-blocking]*. Columns on the run record, one structured field, or the log only. Matters because: R3 and R4 need the reason when the run is read back; status and request id are only read by a developer. Decided in design.
4. **Does the gateway forward retry-after on a 429** *[non-blocking]*. Not confirmed. R3's fallback covers its absence. The host project's gateway log can confirm it.
5. **Sync runner** *[non-blocking]*. With no queue there is nothing to wait in. A 429 there fails at once with the rate-limit reason. Assumed acceptable.
6. **Old run records** *[non-blocking]*. Existing records hold the old marked texts. `readFailureReason` keeps reading them, and they show the reasons they were stored with.

Restate check: "rate limit" means an HTTP 429 from the provider or gateway, not the plugin's own concurrency setting. "Reference" means an identifier the editor copies, not a link: the run record is hidden from the admin.

## Risks and constraints

- `cause` is non-enumerable and pino skips its properties. A log entry that only passes `err` will keep missing status and request id.
- Adding codes to `TranslationFailureCode` is additive, but a host's `onFailed` that switches on `code` will see new values.
- The editor texts are public behaviour. The README changes in the same change, and the owner reviews its wording.

## Readiness

- Unresolved `[blocking]` questions: 0
- IN requirements with no acceptance criterion: 0

## Suggested next step

Ready for `/sp-architect`, then `/sp-seam-trace` across provider →
pipeline → runner → run record → wire → UI. Likely vectors: `concurrency` (which failures the queue retries),
`contract` (the provider error boundary, the wire `RunState`), `data-model` (what the run record
stores).

Next: sp-architect
