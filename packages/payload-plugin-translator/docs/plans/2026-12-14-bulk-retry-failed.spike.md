## Spike report — bulk retry of failed translations, step 1

Date: 2026-12-15. Design: `2026-12-14-bulk-retry-failed.design.md`, build step 1. Contract: `2026-12-14-bulk-retry-failed.step-1.task.md`.

The spike is a program in `apps/dev/src/integration/translator/spike/`. It boots a real Payload with the Payload Jobs runner (`autoRun: false`, `retries.attempts: 0`, a provider that fails at once on demand) and runs the design's writes as prototypes: the guarded `reopenJob`, `recordRequeued` with a per-run bound and `returning`, and a chunk with recheck, reopen, requeue, verify and one heal. No file under `packages/` changed.

Run it (the plugin must be built first):

```
bunx turbo run build --filter=@focus-reactive/payload-plugin-translator
cd apps/dev && DB_ADAPTER=sqlite   bun run src/integration/translator/spike/bulkRetry.spike.ts
cd apps/dev && DB_ADAPTER=postgres bun run src/integration/translator/spike/bulkRetry.spike.ts
```

Each run ends with one `SPIKE_RESULT <json>` line.

### Environment

- Payload 3.90.1, `@payloadcms/db-sqlite` and `@payloadcms/db-postgres` 3.90.1, Bun 1.3.13, Apple M1 Pro.
- SQLite is a file in a temporary directory, used from one process. Postgres is the local Docker container `dev-postgres-1` (PostgreSQL 17.12), reached over localhost, one schema per boot.
- Every number below is one run on this machine. Read them as orders of magnitude, not budgets. Both databases are local, so there is no network latency in any of them.
- The hosts' defaults were kept: `jobs.runHooks` off, `enableConcurrencyControl` off, `jobs.depth` unset.

### What the prototypes do not include

- `authorisedToStart` and `visibleIds` per run. The click time below is the plan, recheck, reopen, requeue and verify phases only.
- The HTTP layer of the route, and a remote database.
- The `payload-jobs` collection of a host that adds hooks of its own.

### Measurements

Each table has SQLite and Postgres side by side. `n` is the sample size.

**Reopen batch (guarded `reopenJob`, 500 stopped jobs, concurrency 10; AC3, AC5)**

| | SQLite | Postgres | n |
|---|---|---|---|
| answers | 500 `reopened` | 500 `reopened` | 500 |
| provider calls during the batch | 0 | 0 | 500 |
| every job open afterwards | yes | yes | 500 |
| total | 1451 ms | 1367 ms | 1 batch |
| per call p50 / p95 / max | 27.8 / 32.0 / 33.5 ms | 20.1 / 25.8 / 37.4 ms | 500 |

**Reopen and requeue 25 runs, then one drain (3 locales per run, the middle one failed; AC4)**

| | SQLite | Postgres | n |
|---|---|---|---|
| provider calls after reopen and requeue (no worker was running, so this shows only that the writes do not call the provider) | 0 | 0 | 25 runs |
| provider calls in one drain | 50 (expected 50) | 50 (expected 50) | 25 runs |
| calls for the locale that was already delivered | 0 | 0 | 25 runs |
| rows still live after the drain | 0 | 0 | 75 rows |

**A claim that lands before the guarded write (AC6)**

| | SQLite | Postgres | n |
|---|---|---|---|
| guarded reopen: answer | `already_running` | `already_running` | 1 |
| guarded reopen: claim kept (`processing` still true) | yes | yes | 1 |
| unguarded reopen on the same state: answer | `reopened` | `reopened` | 1 |
| unguarded reopen: claim kept | no (reset to false) | no (reset to false) | 1 |

**A claim that lands inside the guarded write (AC7)**

| | SQLite | Postgres | n |
|---|---|---|---|
| write held after Payload's read, a second reopener opens the job, a worker claims it, the write is released: claim reverted | yes | yes | 1 |
| ... a second worker can then claim the job (a second execution) | yes | yes | 1 |
| the same with a minimal `data` (no `processing` in it): claim reverted | yes | yes | 1 |
| two concurrent reopeners and one picker, local API write: both answered `reopened` | 0 of 300 (the single connection serialised the two reopeners, so the race did not happen) | 300 of 300 | 300 |
| ... overlapping executions of the same locale (one picker runs its jobs one after another, so this is 0 by construction) | 0 | 0 | 300 |
| ... extra sequential runs (a reverted claim picked again) | 0 | 0 | 300 |
| the same with a column-only `db.updateJobs` write: both answered `reopened` | 300 of 300 | 300 of 300 | 300 |
| ... overlapping executions (same construction) | 0 | 0 | 300 |
| control, no reopen race: one reopener and two pickers on one open job, overlapping executions | 0 | 289 | 300 |

A held write cannot be placed inside the column-only write, because its select and its update are one adapter call.

**Job stopped by Payload's cancel (AC8)**

| | SQLite | Postgres | n |
|---|---|---|---|
| first guarded write matches and the job still reads `hasError: true` | yes | yes | 1 |
| second guarded write matches | yes | yes | 1 |
| jobs taken between the writes by a pass of the picker or a by-id run | 0 | 0 | 1 |
| job open at the end | yes | yes | 1 |

**`recordRequeued` answers (AC9)**

| | SQLite | Postgres | n |
|---|---|---|---|
| returns exactly the rows it changed | yes | yes | 5 rows of one run |
| returns `[]`, not `null`, when nothing matches | yes | yes | 1 |
| rows settled after the bound, started rows, delivered rows and another run's rows untouched | yes | yes | 5 rows + 1 |

**`recordRequeued` time and the select-to-update gap (3 rows per run; AC10)**

| | SQLite | Postgres | n |
|---|---|---|---|
| requeue alone, p50 / p95 | 2.0 / 2.7 ms | 2.9 / 5.0 ms | 200 |
| requeue with a writer aimed at it, p50 / p95 / max | 1.9 / 2.7 / 77.0 ms | 3.2 / 6.7 / 60.4 ms | 2000 |
| writer offset span (uniform, 1.2 x the solo p95) | 3.3 ms | 6.0 ms | 2000 |
| a settlement written after the bound ended requeued (`clobbered`) | 0 | 371 (18.6 %) | 2000 |
| a start written in the gap lost by the requeue (`clobberedStart`) | 0 | 452 (22.6 %) | 2000 |

**T2 and R2 replayed with the prototype chunk (AC11, AC12)**

| | SQLite | Postgres | n |
|---|---|---|---|
| T2: first requeue matched | 1 of 2 owed rows | 1 of 2 | 1 |
| T2: heal answer, rows live at the end, job open | `reopened`, 2, yes | `reopened`, 2, yes | 1 |
| R2: second clicker's reopen, first requeue matched | `reopened`, 0 rows | `reopened`, 0 rows | 1 |
| R2: heal answer, rows live at the end, job open | `already_open`, 1, yes | `already_open`, 1, yes | 1 |

**T2b with the job's stop write held, and its natural width (AC13)**

| | SQLite | Postgres | n |
|---|---|---|---|
| reproduced (job still reads `processing: true` while the held stop write is pending) | yes | yes | 1 |
| heal answer | `already_running` | `already_running` | 1 |
| end state | job stopped, `es` row live | job stopped, `es` row live | 1 |
| last run-record write to the job's stop write, p50 / p95 / max | 0.55 / 0.62 / 0.64 ms | 21.9 / 38.5 / 40.2 ms | 200 of 500 |
| other writes to the job in that interval | 0 | 0 | 500 |

The width was sampled from a drain of 500 fast-failing runs at the autorun limit of 50, over the 200 most recently created jobs of the 500.

**A stopped job beside live rows (AC14)**

| | SQLite | Postgres | n |
|---|---|---|---|
| collection status read | `pending` | `pending` | 1 |
| a new translation | `busy` | `busy` | 1 |
| a second retry plan | skips as `live` | skips as `live` | 1 |
| cancel (204), then a new translation is admitted | yes | yes | 1 |

**A chunk cut after its reopen, then a new translation (AC15)**

| | SQLite | Postgres | n |
|---|---|---|---|
| new translation admitted while the record reads failed | yes | yes | 1 |
| provider calls for the locale in one drain | 2 | 2 | 1 |
| executions overlapping | no | no | 1 |
| both runs end delivered; the `fr` version of the document ends published | yes | yes | 1 |

**What `reopen` answers outside the happy path (AC16)**

| | SQLite | Postgres | n |
|---|---|---|---|
| job completed before the requeue: first requeue matched | 0 rows | 0 rows | 1 |
| ... answer of the heal's reopen | `already_completed` | `already_completed` | 1 |
| ... the heal sees no failed or abandoned row left | yes | yes | 1 |
| ... what the prototype heal ends with | `could_not` | `could_not` | 1 |
| job deleted: answer | `not_found` | `not_found` | 1 |

**One click, 500 runs of 2 locales (1000 rows; AC17)**

| | SQLite | Postgres | n |
|---|---|---|---|
| total, p50 / p95 / max | 2521 / 2776 / 2776 ms | 3218 / 3287 / 3287 ms | 3 clicks |
| plan (median of the 3 clicks) | 67 ms | 86 ms | 3 |
| recheck | 37 ms | 58 ms | 3 |
| reopen | 1770 ms | 1663 ms | 3 |
| requeue | 657 ms | 1308 ms | 3 |
| verify (heals) | 0 ms (no heal ran) | 0 ms (no heal ran) | 3 |
| outcome | 500 of 500 put back in every click | 500 of 500 | 3 |
| window from a handle's recheck read to its requeue, p50 / p95 / max | 108 / 130 / 147 ms | 118 / 165 / 231 ms | 1500 |

### Verdicts

- V1 Click time against the 10 s serverless bound (Open question 2): the measured phases took 2.5 s on SQLite and 3.2 s on Postgres for 500 runs of 2 locales, so the cap stays 500. That figure leaves out the per-run access checks, the HTTP layer and any network latency, so step 6 times the whole route against a non-local database. The design's rule of no new chunk after 20 s is above a 10 s bound; the route's time budget has to follow the host's function limit, not 20 s.
- V2 The window from a handle's recheck read to its requeue (D3) was 108 to 147 ms on SQLite and 118 to 231 ms on Postgres at the maximum, inside the design's 30 to 300 ms; the figure includes the wait behind the handles ahead of it in the chunk of 25, so it is a property of the chunk size and D3's text can keep 30 to 300 ms.
- V3 The select-to-update gap of `recordRequeued` (D2) is real on Postgres and not seen on SQLite: with a writer aimed into the requeue's own duration, 371 of 2000 requeues cleared a settlement written after the bound and 452 of 2000 cleared a start; SQLite showed 0 and 0 in the same probe, and why was not established (one process, one connection). The probe writes a fresh settlement, which the workflow never does to a settled row; the natural writer in that gap is a start, and what is lost then is its `startedAt`, so the row reads queued until its own settle lands. D2's residual stays as named, with that consequence, and needs no further guard.
- V4 A claim inside the guarded write (D3, Open question 1) is reverted: with the write held after Payload's read, the claim was reverted on both databases and a second worker then took the job, so two executions are possible, and omitting `processing` from `data` does not change it because Payload writes back the whole row it read. In 300 unheld tries (two reopeners and one picker) no claim was seen reverted on either database, but that is "not observed", not "prevented": one picker cannot overlap itself, and on SQLite the race itself never happened, and a column-only `db.updateJobs` write cannot revert a claim by construction (its `data` carries no `processing`; Payload's own claim and stop writes take this path, `@payloadcms/drizzle/dist/upsertRow/shouldUseOptimizedUpsertRow.js`) but was not measured with a hold. D3's residual stays as named; the column-only write is a lever for Open question 1 that the owner can pull if a host proves the window matters. Separately and without any reopen, two pickers polling one open job ran it twice at once in 289 of 300 tries on Postgres (0 on SQLite); that is Payload's own claim, an existing hazard for any open job.
- V5 A job stopped by Payload's cancel takes two writes through the Local API, as designed (a column-only write skips the collection hook and was not run on a cancelled job): the first guarded write leaves it `hasError: true`, the second opens it, and neither a pass of the picker nor a by-id run took it between the two writes, on both databases.
- V6 `db.updateMany` with `returning: true` answers the changed rows on both SQLite and Postgres, `[]` (not `null`) when nothing matches, and the rows carry `handle` and `targetLng`; closes the `returning` half of Open question 8 for those two databases.
- V7 Finding 1, first path (T2b), is reproduced on both databases with the job's stop write held: the end state is a live `es` row beside a stopped job, the heal answers `already_running` and leaves it, the panel then reads queued, a new translation answers busy, a second retry plan skips it, and cancelling the queued run releases it. The natural width is 0.6 ms on SQLite and 22 to 40 ms on Postgres (p50 to max over 200 runs), and Payload writes nothing else to the job in that interval (0 writes in 500 runs), which answers the seam-trace's open question 3: the probe saw no other write to the job in that interval; the stop write's keys come from Payload's source (`handleTaskError`), not from the probe; the chance that a click lands in it was not estimated and needs a cron tick to claim the reopened job during the click while the provider fails at once.
- V8 Finding 2 (N1) is reproduced on both databases: with the job reopened and the record still failed, a new translation on the document was admitted, one drain ran both runs, the provider translated the same locale twice (one after the other, not overlapping here), and both runs ended delivered; the older run carries `publishOnTranslation: false` and the newer `true`, and the `fr` version of the document ended published, so the order was fixed (older job first, so the newer run wrote last) and n is 1, so a case of the older run finishing last was not tested and the README question stays open.
- V9 Not verified: MongoDB (the `returning` answer of `updateMany`, the guarded `where`, the two writes); hosts with `jobs.runHooks` or `jobs.depth` set, where Payload's own claim goes through the whole-row `payload.update` (`queues/utilities/updateJob.js:23`) and the window of V4 widens; `enableConcurrencyControl`; a remote database; many app instances at once; SQLite used from several processes; the cost of `authorisedToStart` and `visibleIds` inside a click; the heal when the job is completed, which the prototype ends as `could_not` although the run was delivered, so step 6's heal must check for a failed or abandoned row before it answers `could_not`.
