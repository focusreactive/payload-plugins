## Seam trace — bulk retry of failed translations

Round 2

Source: 2026-12-14-bulk-retry-failed.design.md (revised 2026-12-15: D2, D3, D4), with interfaces read from `server/modules/task-runner/payload-jobs-runner/PayloadJobsRunnerProvider.ts` (the give-up loop), `server/features/translate-document/recordThenNotify.ts`, and Payload's `queues/operations/runJobs/runJob/index.js` and `queues/errors/handleWorkflowError.js`
Saved: docs/plans/2026-12-14-bulk-retry-failed.seam-trace.md
Model: 11 parts · 10 seams (3 global: S1, S2, S6) · 4 shared values — round 1's model, with the rows D2, D3 and D4 changed (marked "changed")
Confirmed by: NOBODY — run under /sp-flow; the assumptions are listed under Open questions
Lenses: concurrency, contract, structure · stack packs: none matched a changed seam
Runs: runtime + growth (growth only for A3, which the revision touched)
Scenarios: 4 re-traced (the scenarios behind round 1's findings 1–3) + 2 new through the changed seams · kinds skipped: actor, cold — D5 unchanged, no cache or build step
Growth axes: 1 re-traced (A3) · A1 and A2 unchanged since round 1
Breaker: 3 runtime breaks returned (new findings only, as a re-trace) · 2 admitted (break 2 merged into finding 1, break 3 as finding 3) · break 1 split: variant (a) dropped, variant (b) admitted as finding 4

### Round 1 findings

| # | Round 1 finding | Now |
|---|---|---|
| 1 | guard-gap — a late requeue brings back an abandoned sibling of a run that has just failed again; the document is blocked with no job | **closed by D2** (per-run requeue with `returning`, verify, one forward heal), trace T2. One narrower interleaving still reaches the same end state: new finding 1 |
| 2 | race — the plan's verdict is not checked again at write time (T3, R2) | **closed by D3** for T3 (the per-chunk recheck; window narrowed to one chunk's recheck → requeue, named in D3) and **by D2** for R2 (verify → `already_open` → requeue with a fresh bound). Round 1's variant "job open, record failed admits a new run" survives on the failure path: new finding 2 |
| 3 | mismatch — discovery cut off before the rule and the access check | **closed by D4** (paged discovery, one budget for count and click), trace F3. Residual above 1500 rejected documents is named in D4 |
| 4 | unstated — which `settledAt` is the bound | **closed by D2**: the maximum over the run's failed and abandoned rows, from the recheck read |
| 5 | half-done — the answer for a click that did part of its work | **closed**: the design's answer to finding 5 states it (retry once, then `could_not`, stop, `more: true`, log line; 20 s deadline). What the half state then does to admission is new finding 2 |
| 6 | unstated — `more` when a discovery read came back full | **closed by D4**'s meaning of `more` |
| 7 | smell — two lists kept in several places | **closed**: `retryableOutcomes.ts` (exhaustive `Record<RunOutcome, boolean>`, every reader derives) and `progressColumns.ts` |

### The model

Round 1's tables stand except the rows below. Everything not listed is as recorded in round 1 (git history of this file).

#### 1. Parts (changed rows)

| Part | Responsibility | Runs | Deployed by |
|---|---|---|---|
| Bulk route (changed) | `POST /retry-failed/:slug`; Plan, then chunks of 25: **recheck** (`findByDocuments` + Rule → `live` / `not_retryable` / fresh `bound_h`, expected rows `E_h`) → `Runner.reopen(chunk)` → `recordRequeued(h, bound_h)` per handle answered `reopened`/`already_open`, returning matched rows `M_h` → **verify**: `M_h ≠ E_h` → one heal (re-read; "newest is h, no live row of another run, no cancelled row in h"; `reopen([h])`: `reopened`/`already_open` → requeue with fresh bound; `already_running` → done; else `could_not`). Throw → retry once → `could_not`, stop, `more`. No chunk after 20 s | server | plugin |
| Plan (changed) | `retryableForCaller`: paged `findRetryCandidates` (`-settledAt`, 500/page) → per page: group by doc, drop seen → `findByDocuments` ×50 → Rule → `visibleIds` → `authorisedToStart`; stop at cap+1, 1500 docs examined, or end; `more` per D4 | server | plugin |
| Rule (new row) | `retryableRuns`: newest run, no live, no cancelled, ≥1 failed/abandoned, inside window; `bound` = max `settledAt` of failed/abandoned rows; outcome list from `retryableOutcomes` | server (pure) | plugin |

#### 2. Seams (changed rows)

| # | From → To | What crosses | Sync | Deploys |
|---|---|---|---|---|
| S3 | Route / Status read → Plan | `(req, slug)` → `{ toReopen: [{ handle, bound }], skipped, more }` | call | one |
| S4 | Plan / Route → Run record | `findRetryCandidates(slug, since, page)` → `{ rows ≤500, hasNextPage }`; `findByDocuments(slug, ids ≤50)` (recheck and heal read through it too) | call + DB | one |
| S8 | Route → Run record | `recordRequeued(h, bound)` → matched `RunRecordKey[]`; one `updateMany` per run, `where outcome in RETRYABLE AND handle = h AND settledAt <= bound`, data `clearedByRequeue` | DB | one |

#### 3. State

Unchanged.

#### 4. Promises (changed rows)

| Seam | Provider guarantees | Consumer assumes | Knows about the other |
|---|---|---|---|
| S3 | `toReopen` retryable by the Rule at plan time, visible, authorised | nothing beyond that: the route rechecks per chunk | Route knows the Rule (recheck, heal) |
| S6 | as round 1 | `reopened`/`already_open` ⇒ the job will be picked up; **`already_running` ⇒ the running workflow will settle every row the requeue touched** | Route knows nothing of job rows |
| S8 | writes only rows still `outcome in (failed, abandoned)` and `settledAt <= bound`, per row; reports which matched | `M_h = E_h` ⇒ the run is queued as a whole with an open job | Route knows which rows a run should have |

#### 5. Growth axes

Unchanged. A3 re-traced below.

### Your worry

No worry was given. The design's replays of T2, T3 and R2 were walked first.

### Findings

#### 1. race — the verify checks rows but not the job, so a job that has already stopped is left behind live rows (two paths)

Seams: Route → Runner (S6), Route → Run record (S8) · Scenario: T2b, steps 4–7
At that step: R1 has de delivered, fr failed 10:00:05.100, `it` abandoned 10:00:05.140; recheck bound .140, `E = {fr, it}`. The reopened J1 is claimed at once (autorun or a document Retry). fr fails again; the give-up loop writes fr failed at 12:00:00.200, offers `it` abandoned and is refused (`recordThenNotify.ts:74`, already settled), then rethrows. Payload writes J1 `{hasError: true, processing: false}` only after the handler has thrown (`runJob/index.js:31-40` → `handleWorkflowError.js:53-59`, after a `logger.error`). The bulk route's requeue lands in that gap, at .205: `M = {it}`, partial. The heal at .207 calls `reopen([R1])`; J1 still reads `processing: true` → `already_running` → "done". At .210 Payload stops J1.
Guarantee: S6, "a stale claim answers `already_running`"; S9, "a report refuses a row already settled". · Assumption: D2, "`already_running` → done, because the workflow settles every owed row" — true only while the workflow has not yet passed its give-up loop.
Consequence: the same end state as round 1's finding 1, narrowed to one window (the give-up loop's last report → Payload's job write, a few ms, plus the time the requeue takes to arrive inside it):
- R1.it stored live (`settledAt` null), J1 `hasError: true`, no open job.
- A reads "queued" in the panel and list chip; Translate and auto-translate on save answer busy; only Cancel queued releases A.
- The click counts A in `put_back`.
The D2 guard (T2 route test: "no live row is left beside a stopped job") does not cover it unless the fake provider holds the job in `processing` past its give-up reports; as written, it replays the wide window that D2 closed.
Second path (breaker break 2): the same reopen is claimed at .050, and the workflow throws before any `recordStarted` lands (a passing store error in `recordStarted` itself; retries spent). The give-up loop's reports for fr and it are both refused, because both are already settled. Payload stops J1 at .080. The route reaches R1 at .400, the 25th handle in the chunk: `recordRequeued(R1, .140)` → `M = {fr, it} = E`, so no heal runs. fr and it are stored live and J1 is stopped. The end state is the same, and the window is wider: the whole reopen → requeue span of one handle, up to one chunk. It needs a re-failure that writes no row.
Both paths have one root. After `reopen`, the route judges the run only by the rows it matched. `already_running` and a full match are both read as "a job will settle these rows", and nothing checks again whether the job is still open or running once the record write has landed.
Decision needed: whether the verify must confirm the job's state after the record write. One way is a second `reopen([h])` after a full match or after `already_running`, answered `already_open`, `already_running` or `reopened`, plus a settled-job check. The other is to accept both windows as named D2 residuals beside Open question 10. The route also has to decide what it does on `already_running` when it cannot know whether the workflow is before or after its give-up loop — e.g. wait for the job to leave `processing` and verify once more, or accept and name this window as a D2 residual beside Open question 10. — /sp-architect, reopens D2

#### 2. half-done — a chunk cut off between its reopen and its requeue leaves open jobs whose records read failed, and a newer run admitted on such a document runs beside the old one

Seams: Route → Run record (S8), Other actors → Run record (S10) · Scenario: N1, steps 2–6
At that step: chunk 7's 25 jobs are reopened; `recordRequeued` throws twice (or the serverless host kills the request at its time limit, the case Open question 2 names). The click answers `could_not` / `more: true`, or nothing at all. Autorun is off (the serverless case). Doc A: R1 `{fr: failed, publishOnTranslation: true}`, J1 open. Editor E2 runs Translate · N with publish off: Admission reads no live row on A and admits R5 + J5. Later the host's driver claims J1 and J5.
Guarantee: S10, "Admission refuses a doc with a live row". · Assumption: D2, "the job-first half state (job open, record failed) heals at pickup"; the design's answer to finding 5, "pickup or the next click heals their records".
Consequence:
- Two runs translate A.fr; the superseded R1 publishes with its old settings; whichever settles last wins fr — round 1's T3 outcome, now reached only through the failure path.
- The next click does not heal it: its recheck sees R5 as newest and drops A as `live`, while J1 stays open.
- Until a pickup, the bulk count still offers A (its newest run reads failed), and a second click answers `already_open` and requeues — that path does heal, if it comes before an admission.
Decision needed: accept and name it as a D2 residual (it needs a double DB failure or a killed request, then an admission on the same document before pickup), or give the half state a guard. D2 currently states it heals. — /sp-architect, reopens D2 (naming only, if accepted)

#### 3. unstated — a run that was delivered in full before the requeue is answered `could_not`

Seam: Route → Runner (S6), Panel → Bulk route (S2) · Scenario: breaker break 3
At that step: J1 is reopened and claimed at once, and fr and it are both delivered. The requeue gives `M = ∅` against `E = {fr, it}`. The heal predicate holds: the newest run is R1, with no live row and no cancelled row. `reopen([R1])` answers `already_completed`, or `not_found` if the job was deleted, so the heal's "anything else" branch gives `could_not` and logs a warning.
Consequence: the run is translated, but the answer counts it `could_not` and the log warns about a document that is fine. This conflicts with "put_back counts handles whose final state after verify is consistent".
Decision needed: build-time note. The heal re-checks that h still has a failed or abandoned row. If it has none, the run counts as `put_back`, or as a separate "already done", and no warning is logged. — contract note, no D

#### 4. unstated — the recheck and heal reads are not stated to use the plan's fallback for a full read

Seam: Route → Run record (S4) · Scenario: breaker break 1, variant (b)
At that step: the recheck reads `findByDocuments` for 25 documents with 24 rows each, which is 600 rows. The read returns the 500 newest by `queuedAt` (`RunRecord.store.ts:269-270`). Only D4's plan is said to fall back to a read per document when a read comes back full. The 100 rows cut are the oldest. They can hold some of the rows of a run that is newest for its document, and then `E_h` and `bound_h` are computed from part of the run. A document whose rows are all cut disappears from the recheck. The text does not say what the route answers for it.
Consequence: a requeue judged against an incomplete `E_h` can report "consistent" while some failed rows of the run stay failed. The document panel then shows those locales failed inside a queued run until pickup.
Decision needed: build-time note. The recheck and the heal read through the same full-read fallback as the plan. A document missing from the read counts `not_retryable`. — contract note, no D

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why — smell or step |
|---|---|---|---|---|---|---|
| A1 runner implementing `reopen` | unchanged since round 1 | 1 → 1 | 0 | 0 | plug-in | — |
| A2 collection-wide action | unchanged since round 1 | 6 → 6 | new route each | the plugin's existing registration points | registered | — |
| A3 outcome or progress column | `failure` column, then a `skipped` outcome | 1 → 1 | 0 (readers derive from the owner) | `progressColumns.ts`, `retryableOutcomes.ts` (the compiler names the decision) | plug-in | round 1's finding 7 closed |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Chatty seam (accepted, cost noted) | Route → Run record in T2: recheck read, requeue, heal re-read, requeue | 4 crossings, one direction | 3 | the design states it (Payload cannot express a run-wide condition in one `where`; CC5 cost ≈ 500 extra queries per click). The Route splitting the run-wide decision across reads is what lets finding 1 fall between them |
| Central switch | — | closed: one owner per list | 2 | — |

### Seams that held

| Seam | Scenarios run through it | Result |
|---|---|---|
| S3, S4 (paged discovery) | F3 | held: the caller's own failure behind 520 superseded documents is found on page 2; residual above 1500 examined documents named in D4 |
| S4 → S6 (recheck) | T3 | held: a newer live run seen at the recheck drops the document as `live`; residual window recheck → requeue named in D3 |
| S6, S8 (verify, heal) | T2, R2, N2 | held: partial and empty matches heal forward once with a fresh bound; a Cancel between requeue and heal ends in `could_not` with the run cancelled, consistent |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| Break 1, variant (a): a full per-document read returns the oldest 500 rows, so the Rule picks a superseded run | `RunRecord.store.ts:269-270`: reads sort `-queuedAt`, so the newest run's rows are always among the 500 returned. The live R26 is seen, and the Rule rejects A |
| S8, select→update gap; requeue retried after a partial throw; admission between requeue and heal; offset paging over moving rows | the breaker reported each as held |

### Open questions

1. Round 1's assumption 1 is answered by the design: both `reopenJob` writes are guarded.
2. Round 1's assumption 2 is answered by the design: auto-translate-on-save runs always carry a requester.
3. The width of finding 1's window: whether Payload writes anything else (task log, `onFail` hooks) between the handler's throw and the job's `processing: false`. — depends on it: T2b · assumed: one `logger.error` and one update
4. Mongo and `jobs.runHooks` (design Open question 8). — assumed: as drizzle

### Not knowable from the model

- How often a requeue lands inside finding 1's window. Settle it with the step 1 spike: a fake provider that fails at once, and a click timed against the job's give-up.
- One click's total time against serverless limits (design Open question 2), which sets how likely finding 2's killed request is.

### Traces

| # | Name | Kind |
|---|---|---|
| T2 | Fast re-failure with an abandoned sibling (round 1 finding 1) | interleave |
| T2b | T2 with the requeue inside the job's give-up tail | interleave |
| T3 | A new run admitted between plan and write (round 1 finding 2) | interleave |
| R2 | Two clickers and a fast re-failure (round 1 finding 2) | interleave |
| F3 | Discovery crowded by 520 superseded documents (round 1 finding 3) | edge |
| N1 | Chunk cut off between reopen and requeue, then an admission | failure |
| N2 | Cancel queued between a partial requeue and its heal | interleave |

(Cap 4 re-traced + 2 new; T2b is a step-level variant of T2, F3 replays round 1's breaker break R1.)

<details><summary>T2 — interleave: fast re-failure, abandoned sibling</summary>

Start: R1 locales [de, fr, it]; de delivered (10:00:01), fr failed (10:00:05.100), it abandoned (10:00:05.140). J1 `{hasError: true, processing: false}`.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Route → Record | recheck at 12:00:00.000 | Rule: retryable; bound .140; E = {fr, it} | — | S4, Rule | throw → retry once |
| 2 | Route → Runner | reopen([R1]) | guarded write lands | J1 open; `reopened` | S6, S7 | `error` → could_not |
| 3 | Other actor | E3's document Retry claims J1 | `run()` → `jobs.run({where:{id}})` | J1 processing | S10 | — |
| 4 | Workflow | fr started, fails .200; give-up: fr failed .200, it refused; throw; Payload writes J1 hasError .210 | — | fr failed .200, it abandoned .140, J1 stopped | S9 | — |
| 5 | Route → Record | recordRequeued(R1, .140) at .300 | M = {it} | it live | S8 | throw → retry once |
| 6 | Route | verify: M ≠ E → heal: re-read (fr failed .200, it live); newest R1, no other live, no cancelled → reopen([R1]) | J1 stopped → guarded write | J1 open; `reopened` | S6, heal predicate | — |
| 7 | Route → Record | recordRequeued(R1, .200) | M = {fr} = E at heal | R1 queued | S8 | second mismatch → could_not |

Held. R1 executes once more (design Open question 11).
</details>

<details><summary>T2b — interleave: requeue inside the give-up tail</summary>

Start: as T2.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1–3 | as T2 | | | J1 processing | | |
| 4 | Workflow | fr failed .200; `it` refused (settled .140); rethrow | — | J1 still `processing: true` | S9 | — |
| 5 | Route → Record | recordRequeued(R1, .140) at .205 | M = {it} | it live | S8 | — |
| 6 | Route | heal at .207: re-read, predicate holds; reopen([R1]) | J1 processing → `already_running` | — | S6 assumption "workflow settles every row the requeue touched" | — |
| 7 | Payload | `handleWorkflowError` → updateJob at .210 | `{hasError: true, processing: false}` | J1 stopped | — | — |
| 8 | Observable | — | — | it live, no open job; A "queued", Translate busy; counted `put_back` | S10 "live row ⇔ a run that will execute" | — |

GUARD MISSED (D2 heal, `already_running` branch). Finding 1.
</details>

<details><summary>T3 — interleave: a new run admitted between plan and write</summary>

Start: 400 candidates; A in chunk 14: R1 `{fr: failed, publish: true}`. Plan done 12:00:00.0. E2's Translate · N admits R5 for A at :03. Chunk 14 at :05.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Plan | R1 retryable | toReopen ∋ {R1, .} | — | S3 | — |
| 2 | Admission | no live row on A → admits R5 + J5 | — | A live (R5) | S10 | — |
| 3 | Route → Record | recheck chunk 14 | newest of A = R5, live → `live` | nothing written for A | S4, Rule | — |
| 4 | Observable | — | — | R5 alone runs; answer counts A in `skipped.live` | — | — |

Held. An admission between step 3 and the requeue of A (one chunk's reopen time) is the residual named in D3.
</details>

<details><summary>R2 — interleave: two clickers, fast re-failure</summary>

Start: R1 `{fr: failed .100}`, J1 stopped. Clicker 1 puts R1 back; its run is claimed and fails again at 12:00:00.200 (J1 stopped at .210). Clicker 2 rechecked at .050 (bound .100, E = {fr}).

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Route 2 → Runner | reopen at .250 | J1 stopped → `reopened` | J1 open | S6, S7 | — |
| 2 | Route 2 → Record | recordRequeued(R1, .100) | fr .200 > .100 → M = ∅ | fr failed | S8 | — |
| 3 | Route 2 | heal: re-read, predicate holds; reopen([R1]) | J1 open → `already_open` | — | S6 | — |
| 4 | Route 2 → Record | recordRequeued(R1, .200) | M = {fr} | R1 queued, J1 open | S8 | — |

Held.
</details>

<details><summary>F3 — edge: discovery crowded by superseded failures</summary>

Start: 520 documents with failed runs settled Tuesday, each superseded by a delivered run; D's own failure Monday, requested by the clicker.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Plan → Record | page 1 (`-settledAt`) | 500 rows → 500 docs; Rule rejects all | examined 500 | S4 | — |
| 2 | Plan → Record | page 2 | 20 superseded + D → D accepted | examined 521, accepted 1 | S4, S5 | — |
| 3 | Status read | `retry: {documents: 1, more: false}` | — | button "Retry 1" | S1 | — |

Held. Above 1500 rejected documents newer than D the button hides (named in D4).
</details>

<details><summary>N1 — failure: chunk cut off between reopen and requeue, then an admission</summary>

Start: autorun off. Chunk 7 holds A: R1 `{fr: failed, publish: true}`, J1 stopped.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Route → Runner | reopen(chunk 7) | 25 `reopened` | J1 open | S6 | — |
| 2 | Route → Record | recordRequeued throws twice (or the host kills the request) | — | R1.fr failed | S8 | — |
| 3 | Route | could_not, stop, `more` (or no answer) | — | — | design finding-5 answer | — |
| 4 | Admission (E2) | Translate · N, publish off: no live row on A | R5 + J5 | A live (R5) | S10 | — |
| 5 | Queue | host driver claims J1 and J5 | both translate A.fr; R1 publishes | — | — | — |
| 6 | Next click | recheck: newest R5 → `live` | J1 untouched | — | — | — |

HALF-DONE. Finding 2.
</details>

<details><summary>N2 — interleave: Cancel between a partial requeue and its heal</summary>

Start: as T2 up to step 5 (M = {it}, it live).

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Cancel (E2) | R1 live → `stop([R1])` | owed: fr (settled, refused), it → cancelled; J1 cancelled + deleted | R1 {fr failed, it cancelled} | S10 | — |
| 2 | Route | heal: re-read, cancelled row in R1 → `could_not`, warning log | — | — | heal predicate | — |

Held: the run is consistently cancelled; the answer counts it `could_not`.
</details>

<details><summary>Growth — A3: a `failure` column, then a `skipped` outcome</summary>

| # | Part | Must change | Because it knows | Seam contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | `progressColumns.ts` | add `failure` to `clearedByRestart` | the progress columns | no | flat |
| 2 (2nd) | `retryableOutcomes.ts` | decide `skipped` (the exhaustive record does not compile until decided) | the outcome list | no | flat |

The Rule, discovery, the requeue guard and `findLiveOrUndeliveredSince` derive from the owner and do not change. 1 part per addition → plug-in.
</details>

### Next

`/sp-architect` on 2026-12-14-bulk-retry-failed, reopening D2 for findings 1 and 2. If the owner accepts the windows, either finding may be closed by naming it as a residual. Findings 3 and 4 are build-time notes for the contract.
