## Seam trace — provider failures say what happened

Round 2

Source: packages/payload-plugin-translator/docs/plans/2026-12-14-provider-failures-say-what-happened.design.md (revised), with the interfaces of the code it touches, and Payload 3.90.1's `queues/config/collection.js` re-read for the reopen
Saved: packages/payload-plugin-translator/docs/plans/2026-12-14-provider-failures-say-what-happened.seam-trace.md
Model: 13 parts · 14 seams (5 global) · 9 shared values. Round 1's model is kept, and only the rows the re-decided D1, D3, D4, D6 and D7 changed are rewritten below.
Confirmed by: NOBODY. Round 1's assumptions A1–A4 are settled by the design (see "Open questions"). One new assumption is carried (A5).
Lenses: contract, concurrency · stack packs: headless-cms (HC1)
Runs: runtime + growth (growth only on the axis the change touched: a new provider)
Scenarios: 4 re-traced (the cap for a re-trace) · cut: round 1's T1, T4, T6 and T8, which held and whose seams did not change in a way they depend on
Growth axes: 1 re-traced (new provider) · the other three are unchanged since round 1
Breaker: 6 runtime breaks and 2 growth breaks returned. Admitted: 1 (B4, which is finding 1). Dropped: 7, listed below with the line that stops each.

### Round 1 findings

| # | Round 1 finding | Now |
|---|---|---|
| 1 | guard-gap: the first Retry after a futile stop is refused | **closed** by D4: `reopenJob` writes a second time when the returned row is still stopped (trace R1, steps 6–8). Re-read on 3.90.1: the hook keys on the stored `error.cancelled` and never touches `data.error`, so the first write stores `error: null` and the second is not overridden. Guarded by the red-first first-click integration test and the `reopenJob` unit tests |
| 2 | mismatch: after a rollback and re-upgrade, a failed row shows an earlier run's reason | **closed** by D3 and D7: `toRecord` ignores `failure` on a failed row whose `error` is non-null, and `recordSettled` writes `error: null` in the same write (trace R2) |
| 3 | unstated: safe details lost for advice failures and wrapped failures | **closed** by D1: the advice sites attach facts, and `factsOf` finds them one `cause` down (trace R3) |
| 4 | knowledge-leak: the log claims "last attempt" on attempts followed by another | **closed** by D6: only the runner sets `lastAttempt`, and the verdict is its own field (trace R4, host runner). The fix opens the reverse case, new finding 1 below |
| 5 | mismatch: the Retry budget depends on how the run ended, and the log repeats attempt numbers | **closed** for the log by D6's `startsRetry` (trace R1, step 8). The budget difference is kept on purpose and documented; the owner is to confirm it (design open question), so it is not a finding |
| 6 | growth: a provider with nested errors needs a plugin release; hosts cannot classify | **closed** by D1 (an append-only table of access paths, with nested status paths) and D2 (no public reason API, a documented input shape). Re-traced as G2 below: registered |

### Findings

#### 1. mismatch — on the Payload runner, the one attempt a futile stop ends is logged as "not the last attempt"

Seam: runner → handler (S-d) and handler → server log (S-l) · Scenario: R4, steps 1–4
At that step: the Payload runner computes `lastAttempt` before the call from Payload's `totalTried` (`model/isLastAttempt.ts`: `attemptsBefore(tried) >= limit`). For a 401 on the first attempt that is `0 >= 3` → `false`. The handler logs `{ attempt: 1, lastAttempt: false, retryCanHelp: false, reason: "key-rejected" }`. The workflow catch then sees the verdict, reports `failed`, and throws `JobCancelledError`. No further attempt runs, and no further line is written.
Guarantee (S-d, D6): the runner sets `lastAttempt`, true "when the queue limit is reached" (Payload) or always (sync).
Assumption (S-l, R7): "every failed attempt … with … whether it was the last attempt"; AC11: "each non-final attempt is logged … and marked not last".
Consequence: for each of the five reasons a retry cannot fix, the only log line of the run says `lastAttempt: false`. A developer who searches the log by reference is told more attempts follow, and none do. They can tell finality only by knowing that the Payload runner stops on `retryCanHelp: false`. The same field means "the run is over" on the sync runner and on an exhausted Payload run, and "the queue limit was not reached" here. Round 1's finding 4 was the reverse: "last" on lines that were not last. D6 removed that by giving the runner sole ownership, but the runner decides finality for a futile failure only after the line is written. D6's guards miss this case: its T7 test covers only a runner that omits the field, AC11 covers only non-final attempts, and the build-step-7 spike counts calls.
Decision needed: what `lastAttempt` means in the log. Option 1: "the queue's limit was reached", documented as such, with the developer reading finality from `lastAttempt || !retryCanHelp` on the Payload runner. Option 2: the runner, which makes the stop decision, states finality after the catch (a second line, or a runner-owned line). Option 3: the handler is given the verdict policy of the runner it runs under. Goes to `/sp-architect`, reopens D6.

The breaker found the same thing on its own (B4).

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why |
|---|---|---|---|---|---|---|
| new provider | Anthropic `askModel`, then AWS Bedrock | 1 → 1 | 0 | `readProviderFacts`' access-path table (append a row) | registered | round 1 was invasive for nested-status SDKs; D1's table lists `$metadata.httpStatusCode` and `response.status`, so the next layout is a row, not a change to existing logic |
| new failure reason | unchanged since round 1 | 2 → 2 | 0 | `REASONS`, `REASON_TEXT`, `RETRY_CAN_HELP`, reader branch | registered | — |
| new runner | unchanged since round 1 | 1 → 1 | 1 to reach R12 | — | invasive for R12, accepted | D2 keeps the verdict internal on purpose; the design states it |
| new safe detail | unchanged since round 1 | 1 → 1 | 0 | `ProviderFacts`, reader | plug-in | `failure` is json, so a new fact needs no migration |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Orphan value | `lastAttempt` | 1 owner (was 2) | 2 owners | round 1 finding 4 closed; not over threshold |
| Two writers of one fact | `error` / `failure` across releases | 2 writers, with an ordering rule written down (D3) | 2 owners without a rule | round 1 finding 2 closed; accepted with the rule |
| Central switch | reason vocabulary in 3 lists across 2 parts | unchanged since round 1 | 2 parts | accepted, type-forced |

### Seams that held

| Seam | Scenarios run through it | Result |
|---|---|---|
| retry endpoint → queue (S-n) | R1; `stop` between the two reopen writes | held: the second write is decided from the row the first write returned; `stop` deletes → the `where` update returns no docs → `gone` → the existing "can no longer be retried" answer |
| edge → pipeline → handler (S-b, S-c) | R3 A and B | held: the advice error carries facts before the pass-through; `factsOf` finds the 422's facts one `cause` down |
| settle → run record → readers (S-h, S-i) | R2 and its delivered variant | held: a failed row with a non-null `error` reads `failureReason: null`; a non-failed row never reads a reason |
| handler → server log, Retry rounds (S-l) | R1 step 8 | held: `startsRetry` marks the first attempt of each round, including the `abandoned` sibling |
| runner → handler, host runner (S-d) | R4 host case | held: an omitted `lastAttempt` logs `null`, never `true` |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| B1: two Retry clicks, or a stale-but-alive worker, run J1 twice | predates the change: round 1 pre-existing break 5. Today's `clearPickerBlockers` writes the same unconditional `processing: false` (`PayloadJobsTaskRunner.ts:195-203`), and the design lists it as an open question ("Two Retry clicks, or a job claimed twice"). `reopenJob`'s second write happens only while the stored row is cancelled, so it adds no new window on a running job |
| B2: a deterministic 422 or 400 reads "could not be reached" and is retried 4 times | accepted in the design's open questions ("Other 4xx statuses … still read as `service-unreachable`; their status and request id are now kept"). The stored status 422 next to that reason is what lets a developer see the difference |
| B3: a host `askModel` wraps the SDK error in `cause`, so no status is read | the documented input shape (D1, `docs/PROVIDERS.md`): the edge reads "a numeric `status` and `headers` on the thrown error". The outcome (unreachable, retried) is today's behaviour for that host |
| B5: Retry after an exhausted run gets one attempt; or Payload refuses a task at its limit | (a) is D4's stated consequence ("still gets one attempt with no backoff, as today"), pending the owner's confirmation of the budget. (b) predates the change: today's single clearing write leaves the job in the same state. Not knowable here; the spike can check it |
| B6: older readers on a current-release failed row with `error: null` | the design's open question ("While rolled back, the older `get-document-status` returns a failed row without `error`"). Round 1 dropped the same break (its break 8): the older `runStateOf` maps a null `error` to the fallback text |
| S-c: a `TranslationFailed` carrying an empty `facts` would hide the real ones | the design's abstractions: `TranslatorError.facts` "is set only from `readProviderFacts`", which `TranslationFailed` does not call |
| G-a: Bedrock's model-not-available 400 needs its own advice classifier (2 parts per provider) | the advice reasons are `askOpenAI`'s (R9), in its own adapter. A host `askModel` cannot mark a reason by design (D2), and its 400 falls under the accepted "other 4xx" question. A plugin-shipped adapter would carry its own classifier in its own file, which is plug-in, not a central point. The AWS `TimeoutError` shape is one appended row, which is registered |
| G-b: a host runner must know the marker, the verdict and the abandon step to stop futile retries | already in the growth table: "invasive for R12, accepted" by D2, which keeps the verdict internal on purpose |

### Open questions

1. Round 1's A1–A4 are settled by the design: facts are read through `cause` (D1), `lastAttempt` is not folded (D6), the fold does not ship (D6), and text is derived for failed rows only (D7).
2. A5: `reopenJob`'s write is a `where`-by-id update, as `clearPickerBlockers` does today (`PayloadJobsTaskRunner.ts:195-203`), so a deleted job returns no docs instead of throwing `NotFound`. Scenarios: R1's `stop` interleave. Assumed: yes. A by-`id` update would throw, and the endpoint would answer through its error handler, not the "no job" branch. This is a build note for step 9.
3. The Retry budget (round 1 finding 5, kept by D4). The owner is to confirm it.

### Not knowable from the model

- Whether `JobCancelledError` from the workflow catch, after Payload has built a `TaskError`, writes no log entry and leaves `totalTried` alone on 3.90.1 and on the floor 3.76. R1 step 8's full budget depends on it. Settle it with the build-step-7 spike.
- Whether the `beforeChange` hook rule is the same on 3.76. Settle it with the spike; `still-stopped` → `already_completed` covers a different rule honestly.
- Gateway request-id header names. Settle them from the host's gateway log.

### Next

`/sp-architect` on this slug reopens D6 (finding 1).

### The model (rows changed since round 1)

All other rows are as in round 1.

**Table 1 — Parts**

| Part | Responsibility now | Runs | Deployed by |
|---|---|---|---|
| edge | `readProviderFacts` (total, append-only access-path table: status from `status`, `statusCode`, `response.status`, `$metadata.httpStatusCode`; headers as a record or `.get`, also `response.headers`; request id from `request_id`, then `x-request-id`, `apim-request-id`, `x-ms-request-id`; bounded parses, `sk-` dropped). Callers: `asTranslatorError` and the `askOpenAI` advice sites, which attach `facts` to `ProviderConfigurationError` | server | plugin |
| handler | reads the row, then `recordStarted` (`failure: null`, `error: null`, `outcome: null`, `settledAt: null`); on a throw, one log line `{ reference, document, locale, attempt: previousAttempts+1, lastAttempt: input.lastAttempt ?? null, startsRetry, retryCanHelp, reason, message (TranslatorError only), facts: factsOf(error) }` | server | plugin |
| settle | for `failed`: one write `{ settledAt, outcome: failed, failure: { reason, …facts }, error: null }`; other outcomes `failure: null` | server | plugin |
| run record | adds the json column `failure`; `error` is retired and written only as `null` by the current release; `toRecord` projects `failureReason` only for `outcome = failed`, `error = null`, and a valid `failure.reason` | database | host DB |
| older release (new part) | during a rollback: its start clears `outcome`, `settledAt` and `error` and leaves `failure`; its failed settle writes non-empty `error`; it never writes `failure` | server | plugin (previous version) |
| retry endpoint | `run(h)` → `reopenJob(id)`: a `where`-by-id update of the picker's flags; returned `hasError` true → write once more; answers `reopened`, `gone` (no docs) or `still-stopped` (→ `already_completed`) → `jobs.run` | server | plugin |
| runner | Payload: `lastAttempt = isLastAttempt(locale) || isLastAttempt(run)` from `totalTried`, computed before the call; the workflow catch applies `RETRY_CAN_HELP` after the call | worker | plugin |

**Table 2 — Seams changed:** S-b (advice errors carry facts), S-c (facts may sit up to 3 `cause` levels down), S-d (`lastAttempt?`, runner only), S-h (`failure` + `error: null` in one write), S-i (the generation rule in `toRecord`), S-l (the line above), S-n (two reopen writes).

**Table 3 — Shared state changed**

| Value | Owner | Writers | Readers | Lives | Reader learns of change |
|---|---|---|---|---|---|
| `failure` | settle | current: `recordSettled` (failed), null from start, queue and other settles; older release: none | `toRecord` | run record (json) | on read |
| `error` | — (generation mark) | current: null only; older: text on failed | `toRecord` | run record | on read |
| `lastAttempt` | runner | runner only | handler log | handler input | — |
| job row flags | queue | + `reopenJob` (at most two writes) | picker, `run(h)` | payload-jobs | read |

**Table 4 — Promises changed**

| Seam | Provider guarantees | Consumer assumes |
|---|---|---|
| S-b | provider failures and advice failures carry facts from `readProviderFacts` | the stage passes marked errors unchanged and wraps unmarked ones that carry a `code` |
| S-c | facts are on the top-level error or up to 3 causes down | handler and settle read the reason from the top-level marker and the facts through `factsOf` |
| S-d | Payload: `lastAttempt` true when the queue limit is reached; sync: always; host: may omit | log (R7): the line says whether it was the last attempt |
| S-h | `failure` and `error: null` land together | `failure` is set only for a failed outcome |
| S-i | on a failed row, a non-null `error` means an older release settled last | `failureReason` null → fallback text |
| S-n | a cancelled job is runnable after at most two writes; a job that stays stopped → `already_completed`; a deleted job → `gone` | the picker takes `hasError != true`, `processing = false`, no `completedAt` |

**Table 5 — Growth axes:** unchanged since round 1; the new-provider pair re-traced is Anthropic `askModel`, then AWS Bedrock.

### Scenarios

1. **R1: 401, futile stop, key fixed, Retry** (round 1 T2, findings 1 and 5) — failure (S-n, S-l)
2. **R2: rollback, Retry under the older release, re-upgrade** (round 1 T5, finding 2) — interleave (S-h, S-i)
3. **R3: advice failure and an unclassified 422** (round 1 T3, finding 3) — failure (S-b, S-c)
4. **R4: who states "last attempt"** (round 1 T7, finding 4), on a host runner and on the Payload runner with the futile stop — failure (S-d, S-l)

### Traces

<details><summary>R1 — 401, futile stop, key fixed, Retry (failure)</summary>

Start: handle `h`, run locales `[de, fr]`, job J1 fresh, provider 401 `{ x-request-id: "req_k1" }`.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | edge | 401 → key-rejected | `TransportError "[translator:key-rejected] …"`, facts `{ 401, "req_k1" }` | — | S-a/S-b | reader total |
| 2 | handler | log | `{ attempt: 1, lastAttempt: false, startsRetry: false, retryCanHelp: false, reason: "key-rejected", facts: { 401, "req_k1" } }` | — | S-l | see finding 1 |
| 3 | runner → settle | verdict false → de `failed`, fr `abandoned` | `(h,de) { outcome: failed, failure: { key-rejected, 401, req_k1 }, error: null }`; `(h,fr) { outcome: abandoned, failure: null }` | settled | S-g/S-h | writeOrLog |
| 4 | runner → queue | `JobCancelledError` | J1 `{ error: { cancelled: true }, hasError: true, processing: false, completedAt: null }`; 1 provider call | stopped | S-f | spike |
| 5 | client | "Failed — <key text>" + reference `h` | — | admin fixes key | S-j | — |
| 6 | retry endpoint | `run(h)`: found, `completedAt` null, not processing → `reopenJob` write 1 | data `{ processing: false, hasError: false, error: null, waitUntil: null }`; hook: stored `error.cancelled` → `hasError = true`; `error: null` stored | returned doc `hasError: true` | S-n, hook rule | DB error → endpoint error handler; a later Retry repeats |
| 7 | retry endpoint | write 2 | stored `error` null → hook quiet → `hasError: false` | `reopened` | S-n | still true → `still-stopped` → "can no longer be retried" (honest) |
| 8 | queue → handler | `jobs.run` picks J1; de: the row read is settled → `startsRetry: true`; `recordStarted` clears `failure`; `totalTried` absent → `attempt: 1`; fr likewise `startsRetry: true` | — | runs on the first click | S-n, S-l | — |

Result: closes. GUARD: the red-first first-click integration test. The full budget in step 8 rests on the "not knowable" spike item.
Interleave: `stop` deletes J1 between writes 1 and 2 → the `where` update returns no docs → `gone` → "This run can no longer be retried — start the translation again" (A5).
</details>

<details><summary>R2 — rollback, Retry under the older release, re-upgrade (interleave)</summary>

Start: `(h,de) { outcome: failed, failure: { key-rejected, 401, req_k1 }, error: null }`.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | older release | Retry → its start | `{ outcome: null, settledAt: null, error: null }`; `failure` untouched | running, stale `failure` | — | — |
| 2 | older release | 429 run exhausted → failed settle | `{ outcome: failed, error: "…could not be reached…" }` | `failure` still key-rejected | — | — |
| 3 | readers (current, after re-upgrade) | `toRecord`: failed and `error` non-null → `failureReason: null` | `RunState.message` = fallback | editor reads the generic text, not "key rejected" | S-i rule | — |
| 4 | handler (current) | next start | `failure: null`, `error: null` | clean | S-h | — |

Variant: the older run delivers → `{ outcome: delivered, error: null, failure: key-rejected }` → `toRecord`: not failed → null. Held.
Result: closes. GUARD: the `toRecord` T5 test.
</details>

<details><summary>R3 — advice failure and an unclassified 422 (failure)</summary>

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| A1 | edge | `askOpenAI`: 400 schema → `ProviderConfigurationError("[translator:schema-rejected] …")` with `facts = readProviderFacts(sdkError)` = `{ 400, "req_s9" }` | — | — | S-b | — |
| A2 | edge/pipeline | `asTranslatorError` and the stage pass it through (marked) | same object | — | S-b/S-c | — |
| A3 | handler, settle | `factsOf` depth 0 → `{ 400, "req_s9" }` | log line and `failure` carry them | developer has the request id | S-c | — |
| B1 | edge | 422 → unmarked `TransportError`, facts `{ 422, "req_g2" }` | — | — | S-b | — |
| B2 | pipeline | unmarked, `code: "transport"` → `TranslationFailed("transport", cause = TransportError)` | top level has no facts | — | S-c | — |
| B3 | handler, settle | `factsOf` depth 1 → `{ 422, "req_g2" }` | log and `failure` carry them | editor: "could not be reached"; developer: status and request id | S-c | — |

Result: closes. GUARD: the T3 tests of build step 4.
</details>

<details><summary>R4 — who states "last attempt" (failure)</summary>

Host runner: retries 4 times, omits `lastAttempt`; provider 401.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| H1 | handler | log ×4 | `{ attempt: 1…4, lastAttempt: null, retryCanHelp: false }` | no line claims "last" | S-d | — |

Payload runner with the futile stop (spike passed); provider 401; J1 fresh, `totalTried` absent.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | runner | `isLastAttempt({}, 3)` = `0 >= 3` = false | `{ previousAttempts: 0, lastAttempt: false }` | — | S-d | — |
| 2 | handler | log | `{ attempt: 1, lastAttempt: false, retryCanHelp: false, reason: "key-rejected" }` | — | S-l | — |
| 3 | runner | workflow catch: verdict false → report, `JobCancelledError` | no further attempt | run over | S-f | — |
| 4 | developer | searches the log by `h` | one line, `lastAttempt: false` | told more attempts follow; none do | S-l (R7) | — |

Result: host case held; **mismatch** on the Payload runner (finding 1).
</details>

<details><summary>Growth — new provider: Anthropic `askModel`, then AWS Bedrock</summary>

| # | Part | Must change | Because it knows | Seam contract changes? | Grows with each addition? |
|---|---|---|---|---|---|
| 1 | edge reader | Anthropic: append its timeout shape; the request id is read from the error's `request_id` (already a path) | timeout shapes | no | flat (append) |
| 2 | edge reader | Bedrock: append `$metadata.requestId` to the request-id paths; status already listed | access paths | no | flat (append) |

Counts: 1 part → 1; seams changed 0; class **registered**.
</details>
