## Design — retry of failed translations, one path for a document and a collection (server wiring)

Date: 2026-12-15. Status: design.
Replaces build steps 3 to 5 of `2026-12-14-bulk-retry-failed.design.md`. Steps 1 and 2 of that design are committed and stay.

### The ask

The collection bulk panel gets one button that puts every failed translation of the collection back on the queue, and shows how many documents it will retry. A retry of one document and a retry of many go the same way.

This design covers only the server. The admin UI is built separately, against the wire described below.

### What exists today

- Translate (one document or in bulk) only queues the work (`enqueue`). The queue runs it: autorun, or the host's own cron or worker.
- The document Retry and "Run now" are one route (`runNow`, `run-translation/handler.ts`). The admin draws it as Retry on a failed run (`FailedControls.tsx`) and as "Run now" on a queued run (`LiveControls.tsx`).
- That route calls `TaskRunner.run(handle)`. It clears the job's stop flags (`clearPickerBlockers`), then executes the job inside the request (`payload.jobs.run`).
- A run's settings (source locale, filters, lists, publish flag) live in its run record. The job holds only `{ handle, locales }`. A run that keeps its handle keeps its settings.

### Decisions

1. **A retry puts the failed run back on the queue, for one document and for a collection alike. It never executes.**
   - "Run now" stays a separate action: it executes a queued run. After a retry the run is queued, and "Run now" is offered there as today.
   - Lost: executing inside the request, as the document Retry does today. Done for many runs, it holds the request for minutes, and under `oneAtATime` every run after the first answers `already_running`.
   - Changes for a host: on a host whose queue does not run by itself, the document Retry no longer translates on its own; the editor presses "Run now" or the host's worker runs the queue. This changes when the admin switches its Retry to the new route (UI work). README and `docs/UPGRADING.md` change in the same work.
2. **The runner port gets `retry?(handles: AuthorisedHandle[], scope?: RequestScope): Promise<RunResult[]>` and `RunnerCapabilities.retry?: boolean`.**
   - It puts the failed runs back on the queue, keeps their handles, and executes nothing. It answers one `RunResult` per handle, in the order of the input.
   - `scope` joins the runner's writes to the caller's transaction, as it does for `enqueue`.
   - Same pattern as `run?` and `capabilities.run`, which the document Retry uses today: a route is registered only when the provider declares the capability. `RunResult` already exists, so no new answer type is published.
   - Why not `enqueue`: by its contract it makes new runs with new handles, so the failed run and its settings would be left behind.
   - Why not `run`: it executes.
   - The sync runner translates inside `enqueue` and keeps nothing after a failure, so it declares no `retry`.
3. **`PayloadJobsTaskRunner.retry`** finds its own jobs by handle and calls the committed `store/reopenJob.ts`. That is `clearPickerBlockers` with the second write for a job Payload marked cancelled. It does not call `payload.jobs.run`. No guards are added beyond those of today's document Retry.
4. **One function decides which documents a collection retry takes**, and the count and the route both use it, so the number on the button and the click agree.
   - Candidates: `findRecentlyFailedInCollection(slug, now − failedWindowMs)`. This is the read the collection status already makes, bounded by the store's 500-row ceiling.
   - For the candidate documents, read their rows. Keep a document when its newest run (`newestRun`) has a failed or abandoned row and the document has no live row. This drops a failure that a later run replaced, and a document with a translation in flight.
   - Drop documents the caller cannot read (`visibleIds`). Keep runs the caller may retry (`authorisedToStart` with `mayManageJobs`), the same check as the document Retry.
5. **Who limits what.**
   - How many translations execute at once is the queue's and the runner's: autorun limits and `oneAtATime` pace retried runs exactly as they pace Translate. The routes take no part in it.
   - How many runs one click puts back is the route's: at most the host's `maxDocumentsPerRequest`, the limit bulk Translate already uses. When more remain, the answer says `more: true` and the editor clicks again.
   - How the runner writes a batch of jobs (chunks, writes in flight) is the runner's own business and stays out of the port.
6. **After a retry the run reads queued.** Today the run record changes only when the job starts, so a retry that only reopens the job would leave the panel showing "failed".
   - The route resets the failed and abandoned rows of each retried run to queued (`startedAt`, `settledAt`, `outcome` and `error` cleared) and calls `runner.retry(handles, scope)`, in one transaction. On SQL adapters both writes apply or neither does.
   - Without a transaction (Mongo without a replica set, a runner with its own storage) the order is our record first, then the job. In the reverse order the queue can start the job before our write, and our write then overwrites "running". A failure between the two leaves a queued record with no open job, which the lost-job answer of `run-translation/handler.ts` already handles.
   - Only the failed locales go back to queued. Rows of the run that succeeded are left as they are.
   - A handle whose `retry` answer is not a success has its rows rolled back with the transaction. Without one they stay queued and fall under the lost-job answer above.
   - Before building, confirm in the workflow that the record changes only when the job starts, and that it moves the rows from queued to running.

### Server parts

- **Document retry route** — `POST`, right `TRANSLATE`, the same address forms as `runNow` (collection document and global). It takes the newest run and checks `authorisedToStart`. Then, in one transaction, it marks the run's failed rows queued (decision 6) and calls `runner.retry([handle], scope)`. Registered only with `capabilities.retry`.
- **Collection retry route** — `POST` on the collection, right `TRANSLATE_IN_BULK`.
  - It takes the slug only. It accepts no ids or handles from the request.
  - It applies the function of decision 4 and takes at most `maxDocumentsPerRequest` runs. Then, in one transaction, it marks their failed rows queued (decision 6) and calls `runner.retry(handles, scope)`.
  - It answers `{ queued, skipped, more }`. `skipped` counts handles whose answer was not a success. `more` is true when the limit left runs behind.
  - Registered only with `capabilities.retry`.
- **Count** — `GET /collection/:slug` gains `retry: { documents: number }`, from the same function.
- **`runNow`** — unchanged.
- **Endpoint keys** — two new keys in `ENDPOINTS`, with the route pins and baselines updated.

### Tests

- Unit tests for the selection function:
  - newest run failed → taken;
  - a failure replaced by a later delivered run → not taken;
  - a live row → not taken;
  - an abandoned-only run → taken;
  - a document the caller cannot read → not counted;
  - another editor's run without `manageJobs` → not counted.
- `PayloadJobsTaskRunner.retry` on the fake jobs collection:
  - a stopped job is reopened and not executed;
  - a job Payload marked cancelled is reopened by the second write;
  - a gone or completed job answers a failure;
  - answers are in input order.
- Route tests:
  - rights;
  - registration only with `capabilities.retry`;
  - the answer counts, with `more` true when the limit cut the list and false when it did not;
  - nothing executes;
  - after a retry the run's state is `queued`, and "Run now" is offered (`may.run`);
  - without a transaction, the record is written before `runner.retry` is called.
- The conformance kit checks `retry` when it is declared, the way it checks `run`.
- One integration test in `apps/dev`. After a retry a failed run's job is open and not executed in the request, and the document's status read shows the locale as queued. When the queue runs it, only the failed locale is translated, and the run keeps its handle.

### Out of scope

- The admin UI (the bulk button, confirm and result; switching the document Retry to the new route) — another session.
- README, `docs/UPGRADING.md` and scenarios — with the UI, since that is when the host-visible change lands.
- Paging past the store's 500-row read ceiling, and reporting why each run was skipped. Added only if a host hits the limit.

### Release

`retry?` and `capabilities.retry` are new public names on the runner port, so the change is a `feat` (minor) when it ships. They are annotated `@since` with the version the release dry run gives.
