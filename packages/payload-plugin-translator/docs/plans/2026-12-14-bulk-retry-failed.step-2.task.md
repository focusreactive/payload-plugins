Build step: ./2026-12-14-bulk-retry-failed.design.md #2

## Task — step 2: `store/reopenJob.ts`, the guarded reopen with a second write

## Requirements / Task restatement

Build sequence step 2 of the bulk retry design. It writes one production unit, `payload-jobs-runner/store/reopenJob.ts`, and the unit tests and test doubles that prove it. It builds the job-side guard of D3.

What the unit does, as the design and the owner's decision of 2026-12-14 fix it:

- It puts one stopped Payload job back where the picker can claim it, by clearing the picker's flags (`processing`, `hasError`, `error`, `waitUntil`) through the Local API, by id.
- Payload's `payload-jobs` `beforeChange` hook raises `hasError` again on a job whose stored `error.cancelled` is set. So when the first write returns a row that still reads `hasError: true`, the unit writes once more. The spike measured this on SQLite and Postgres (V5): the first write leaves the job stopped, the second opens it, and nothing takes the job in between.
- With the `onlyIfStopped` guard, **both** writes carry `where { id, hasError: true, processing: false }`. A guarded write that matches nothing never becomes a third write: the job is read once more and the unit answers from what it finds. It answers `reopened` only when its own write matched and the returned row reads `hasError: false`.
- Without the guard (the form the provider-failures work will use for `run()`), the writes are by id only.
- `run()` keeps `clearPickerBlockers`. Switching `run()` to this unit is a step of the provider-failures work. After this step the unit has no production caller; step 3 adds `reopenJobs`, the first.

The seam-trace scenarios that touch this step all reach it through the question "what does the reopen answer, and what does it write, when the job is not in the state the caller saw":

| Scenario | What the unit must do | Criterion |
|---|---|---|
| T2, R2 (a stopped job, one or two clickers) | stopped job: `reopened`; the second clicker's reopen of an already open job writes nothing and says so | AC1, AC6 |
| T2b (the job still reads `processing` while the workflow is about to stop) | `processing` job: no write, answer carries the job as it reads now | AC5 |
| finding 3 (the run delivered in full before the requeue) | completed job: no write; missing job: `gone` | AC7, AC8 |
| a job Payload marked cancelled | two guarded writes, nothing between them takes it | AC2, AC3 |
| a claim or a deletion landing between the two writes | the second write is guarded too, matches nothing, there is no third write | AC9, AC10 |
| N1, a chunk cut off (the job side only) | a throw is not swallowed and is not followed by another write | AC12, AC13 |
| V4, a claim inside Payload's own read-and-write | cannot be seen from the unit; named as a residual | AC14 |

The route-level parts of these scenarios (the recheck, the requeue, the verify and the heal) belong to steps 4 to 6.

Out of scope: the port method `reopen`, `reopenJobs`, `findOwnJobs`, `reopenVerdict` (step 3); any store or route work; switching `run()` (provider-failures work); a test on a real database (see Open questions).

## What already exists — platform · installed · project · verdict

- **Installed (Payload 3.90.1).**
  - `payload.update` with `where` finds the rows, then writes each one back whole; it answers `{ docs, errors }` and does not throw for a per-document failure (`payload/dist/collections/operations/utilities/update.js`).
  - The `payload-jobs` `beforeChange` hook forces `processing: false, hasError: true` on a job whose stored `error.cancelled` is set (`payload/dist/queues/config/collection.js:258-266`).
  - `payload.db.updateJobs` is the column-only write; it skips that hook, so it cannot open a cancelled job. Open question 1 of the design keeps it as a lever, not a choice for this step.
- **Project.**
  - `PayloadJobsTaskRunner.clearPickerBlockers` is the precedent for the write and its data; the unit replaces it for the bulk path and, later, for `run()`.
  - `store/` already holds `PayloadJob`, `jobsWhere.ts` and the other readers of the job row; `model/` may import from `store/`, never the reverse. So the unit cannot import `model/reopenVerdict.ts` (step 3); it answers with the job it read and step 3 classifies it.
  - Every `payload.update` and `payload.find` on `payload-jobs` carries a `// security-allow local-api: ...` reason; `bun run check-security` lists them.
  - Tests of this module mock Payload with `vi.fn` objects (`PayloadJobsTaskRunner.test.ts`). None can model the hook, two writes, a claim between them or `where` matching, so a new test double is needed.
  - The spike's prototype (`apps/dev/src/integration/translator/spike/reopenJob.ts`) is the working draft of the algorithm. It is a measurement program scheduled for deletion; this unit is written from the design's contract, not copied.
- **Verdict.** Nothing is available that does the second write and the guard; the unit is new, the data and the write are the existing ones. The test double is new for lack of an existing one.

## Decisions

- **The answer type has a fourth answer, `moved`, which carries the job row.**
  - Chosen: `ReopenResult = { answer: "reopened" } | { answer: "gone" } | { answer: "still-stopped" } | { answer: "moved"; job: PayloadJob }`. `moved` means a guarded write matched nothing and the job read afterwards is open, running or completed. The unguarded form never answers `moved`.
  - Lost: the three answers of the step text (`reopened | gone | still-stopped`) alone, because the design's D3 wants the guard's miss "classified again (`already_open`, `already_running`, `gone`)", and the classification of a running job needs the stale-claim timeout, which is runner config and belongs to `model/`. Lost too: classifying inside the unit, which would make `store/` import `model/` against the dependency direction of the package guide, or copy the stale check.
  - Constraint: the dependency rule `model/ → store/` in the package guide; D1, which keeps "a claim that has gone stale counts as `already_running`" with `run()`.
  - Note for the design's `## Progress`: step 3's `reopenVerdict` takes `moved.job`.
- **The signature is `reopenJob(jobs, job, options?)`.**
  - `jobs` is a structural slice of Payload with only `update` and `find` (`store/JobsStore.shapes.ts`); the real `Payload` is assignable with no cast. `job` is `{ id, own }`, where `own` is the plugin's `Where` for its own jobs (`workflowSlug` equals the workflow name), which both writes and the re-read join with the id. `options` is `{ onlyIfStopped?: boolean }`.
  - Chosen against: taking a bare id, which writes a job row nobody has shown to be the plugin's own, against the `local-api` rule of the security guide; taking the whole `Payload`, which the tests could only fake with a cast; taking the job row, whose fields the unit would ignore except `id`.
  - If the slice cannot be assigned from `Payload` because of its overloads, `Pick<Payload, "update" | "find">` is the fallback and AC16 still holds; a cast is not.
- **A write that comes back with `errors` throws.** `payload.update` with `where` answers per-document failures in `errors` and does not throw. Treating the empty `docs` as "nothing matched" would re-read the job and answer `still-stopped`, hiding a failed write. The unit throws on a non-empty `errors`; step 3 turns a throw into the per-handle `error` answer. Constraint: finding 5 of the design (a throw in one handle is `could_not` and the click continues).
- **After a miss, the job is read once, narrowed by `own` and the id, and answered from what is read.** Missing → `gone`. Completed, processing, or no longer carrying `hasError` → `moved` with the row. `hasError: true`, `processing: false`, not completed → `still-stopped`. Constraint: D3, "there is never a third write".
- **The unguarded form keeps `clearPickerBlockers`'s data and its by-id `where`.** It writes over a `processing` job (the spike's AC6 showed the claim reset); that is the contract provider-failures D4 decided and the reason the bulk path uses the guard. It is built and tested now because its second caller is that work's step; it has no caller in this repository until then, and `run()` stays as it is.
- **Placement and names.** `payload-jobs-runner/store/reopenJob.ts` (one function, named as the file), `store/reopenJob.types.ts` (`ReopenResult`, `ReopenOptions`, `OwnJob`), `store/JobsStore.shapes.ts` (the slice). Not added to `store/index.ts` in this step: nothing outside the folder uses it yet; step 3's `reopenJobs.ts` is the designed consumer and adds the export with it. `PayloadJobsTaskRunner.ts`, `PayloadJobsRunnerProvider.ts` and `testing/TaskRunner.invariants.ts` are not touched.
- **Test doubles.** A fake jobs collection in `payload-jobs-runner/__tests__/fixtures/` with its own tests. It stores job rows, evaluates the `where` forms the unit uses (`and`, `equals` on `id`, `hasError`, `processing`, `workflowSlug`), applies Payload's cancel hook on every write (a row whose stored `error.cancelled` is set comes back `hasError: true` and `processing: false`; a configurable number of consecutive writes keeps being raised, to model a hook that re-raises twice), returns `{ docs, errors }` like `payload.update`, records every call with its `where` and `data`, and exposes seams: run code after the Nth write, run code after the find and before the write of the Nth `update` (a claim inside the write), delete a job, return `errors`, throw. It is a fixture, so the ceilings of the package apply to it; if it passes 8 functions it is split by role (`where` matching beside the store).
- **Not decided here, kept from the design.** The mechanism (Local API, two writes) is the design's D3 and the sanctioned provider-failures D4; the column-only write stays Open question 1.

- **A write that comes back with `errors` throws `JobReopenFailed`** (`store/errors/JobReopenFailed.ts`, a `TranslatorError` with `mustPropagate = false`, the errors as `cause`). The package rule that every thrown error is one of the plugin's own requires a class; the write carries no `req`, so none of the caller's work is rolled back.
- **The test double derives the cancel hook from the stored row**, as Payload does (`payload/dist/queues/config/collection.js:258-266`): a write to a row whose stored `error.cancelled` is set comes back stopped and keeps its `waitUntil` and `completedAt`. The first write sends `error: null`, so the hook cannot raise the second write on its own; the only way to reach "still stopped after two writes" is a cancel that lands between the writes (AC3 is built that way, not with a counter).
- **Known limit of the unit's own guard:** the write guard does not look at `completedAt`; a row with `hasError: true` and `completedAt` set would be written. No path in Payload 3.90.1 was found that makes such a row. Left as is; the re-read after a miss does treat it as `moved`.

## Acceptance Criteria

`T` means `cd packages/payload-plugin-translator && bunx vitest run src/server/modules/task-runner/payload-jobs-runner/__tests__/reopenJob.test.ts`. A criterion says which case runs with `-t`; every `-t` pattern must match at least one case (the run says `1 passed` or more, never `skipped`, never `No test found`). The fake is `__tests__/fixtures/aJobsCollection.ts` (file name may change in the build; the criterion names its role).

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2, R8 | A stopped job (`hasError: true, processing: false`, no stored cancel) is reopened by one write: answer `reopened`, the job reads `hasError: false, processing: false, error: null, waitUntil: null`, exactly one `update` call, no `find` call, with and without `onlyIfStopped`. | `T -t "reopens a stopped job"` | exit 0, the cases run |
| AC2 | R2, R8 | A job Payload marked cancelled (stored `error.cancelled`, so the fake's hook raises `hasError` on the first write): two `update` calls, the first returns a row with `hasError: true`, the second returns `hasError: false`; answer `reopened`; the job ends open. | `T -t "reopens a cancelled job with a second write"` | exit 0, the case runs |
| AC3 | R2 | When the hook raises `hasError` on both writes: answer `still-stopped`, exactly two `update` calls and no third, no `find` call. | `T -t "still stopped after two writes"` | exit 0, the case runs |
| AC4 | R2, R8 | With `onlyIfStopped`, **both** writes of AC2 carry exactly `where { id, hasError equals true, processing equals false }` joined with `own`. Without it, both writes carry `id` joined with `own` and no flag condition. | `T -t "guards both writes"` and `T -t "unguarded writes by id only"`; the assertions compare the recorded `where` of each call | exit 0, both cases run |
| AC5 | R8 | A job another actor has claimed (`processing: true`, not completed) is never written by the guarded form: the first guarded write matches nothing, the job is read once, the answer is `{ answer: "moved", job }` with `job.processing === true`, and the recorded writes are exactly one (the one that matched nothing). | `T -t "a claimed job is left alone"` | exit 0, the case runs |
| AC6 | R2 | A job that is already open (`hasError: false`, `processing: false`, not completed) is not changed by the guarded form: one write that matches nothing, one read, answer `moved` with `job.hasError` false and `job.processing` false; the stored row is unchanged. | `T -t "an open job is left alone"` | exit 0, the case runs |
| AC7 | R2 | A completed job is not changed by the guarded form: answer `moved` with `job.completedAt` set; the stored row is unchanged. | `T -t "a completed job is left alone"` | exit 0, the case runs |
| AC8 | R2 | A job that does not exist, or one that is outside `own`, answers `gone` in both forms, and the unit writes nothing to a job outside `own`. A job deleted between the two writes (the second write matches nothing, the re-read finds nothing) answers `gone`. | `T -t "gone"` (three cases: missing, outside own, deleted between the writes) | exit 0, three cases run |
| AC9 | R2, R8 | A job changed between the two writes of AC2 by another actor so that it reads open (reopened by a second clicker) or claimed (`processing: true`): the second guarded write matches nothing, the job is read once, the answer is `moved` with the job as it reads, and there are exactly two `update` calls. | `T -t "changed between the two writes"` (two cases: open, claimed) | exit 0, two cases run |
| AC10 | R2 | A job that reads stopped again when it is read after a guarded miss (the flags changed and changed back) answers `still-stopped` with no further write. | `T -t "still stopped after a missed write"` | exit 0, the case runs |
| AC11 | R2 | The unguarded form on a `processing` job writes over it: answer `reopened`, the job reads `processing: false`. This is the contract the guard exists to avoid on the bulk path. | `T -t "unguarded form resets a claim"` | exit 0, the case runs |
| AC12 | R8 | A throw from `update` (first or second write) or from `find` (the re-read) is not caught: the promise rejects with that error, and no write follows the throw. | `T -t "a throw is not swallowed"` (three cases) | exit 0, three cases run |
| AC13 | R8 | A write that answers `{ docs: [], errors: [...] }` rejects (does not answer `still-stopped` or `gone`), and no further write or read follows. | `T -t "a write that reports an error throws"` (first and second write) | exit 0, two cases run |
| AC14 | — | **Residual (D3, V4), labelled as such and not as prevented.** A claim that lands inside Payload's own read-and-write of the first guarded write (the fake runs a claim after the find and before the write) cannot be seen by the unit: the answer is `reopened` and there is one write. The test exists so the double is proven able to express the interleaving and so the residual is a written, tested fact; its evidence for the real database is the spike report, V4. | `T -t "residual: a claim inside the write is not seen"` | exit 0, the case runs, and its title contains `residual` |
| AC15 | R2 | The test double can express every scenario above, read back from the double and not assumed: its own tests show that it evaluates `and` / `equals` on `id`, `hasError`, `processing`, `workflowSlug`; applies the cancel hook once and, when configured, repeatedly; returns `errors`; runs a callback after the Nth write; runs a callback between a write's find and its write; deletes a row between calls; records every call with `where` and `data`. | `bunx vitest run src/server/modules/task-runner/payload-jobs-runner/__tests__/fixtures` (the fake's own test file, one case per capability) | exit 0, at least 8 cases run |
| AC16 | — | The signature accepts a real `Payload` and the fake with no cast: a never-called function in the test file passes `payload` (type `Payload`) to `reopenJob`; the file contains no `as never`, no `as unknown as`, no `as any`. | `bun run check-types`; `grep -cE 'as never\|as unknown as\|as any' <reopenJob.ts, reopenJob.test.ts, the fake>` | no type error naming a changed file; the count is `0` for each file |
| AC17 | — | The security checker reports no violation in the new file, and each Local API call in it carries a `security-allow local-api` reason. | `cd <repo root> && bun run check-security 2>&1 \| sed -n '/^Violations not in the baseline/,$p' \| grep -c 'payload-jobs-runner/store/reopenJob.ts'`; `grep -c 'security-allow local-api' <reopenJob.ts>`; `grep -cE 'payload\.(update\|find)\(' <reopenJob.ts>` | the first count is `0`; the second equals the third and is at least `2`. The whole command exits 1 today because of the step 1 spike files; that exit code is not the check |
| AC18 | — | Nothing outside the new files changes: `run()` still calls `clearPickerBlockers`; the three frozen files, the store barrel and the package entry are untouched. | `git diff --name-only HEAD -- packages/payload-plugin-translator/src/server/modules/task-runner/payload-jobs-runner/PayloadJobsTaskRunner.ts packages/payload-plugin-translator/src/server/modules/task-runner/payload-jobs-runner/PayloadJobsRunnerProvider.ts packages/payload-plugin-translator/src/testing packages/payload-plugin-translator/src/server/modules/task-runner/payload-jobs-runner/store/index.ts packages/payload-plugin-translator/src/index.ts` and `grep -c clearPickerBlockers <PayloadJobsTaskRunner.ts>` | no file listed; the grep count is `2` (the definition and the call) |
| AC19 | R2 | The guard tests discriminate. With the guard removed from the **second** write only, AC4 and AC9 fail; with the guard removed from the **first** write only, AC4 and AC5 fail; with the second write deleted, AC2 fails. | edit `reopenJob.ts` temporarily for each of the three mutations, run `T`, restore the file | each mutation makes the named cases fail on an assertion (not an import or type error); after the restore `T` is green |
| AC20 | — | Package rules hold: file ceilings and the types-file rule, the whole package suite, the type check and the linter report no new finding on the new files. | `bunx vitest run` (package); `bun run check-types`; `cd <repo root> && bunx ultracite check packages/payload-plugin-translator/src/server/modules/task-runner/payload-jobs-runner \| grep -cE 'reopenJob\|JobsStore\|aJobsCollection'` | the suite exits 0 (it runs `a-file-stays-small-enough-to-read` and `a-types-file-holds-only-types`); no type error; the count is `0` |

## Pre-flight

Run on 2026-12-15 in the worktree, on the untouched tree (no `reopenJob` file exists).

- AC1 to AC15: `bunx vitest run src/server/modules/task-runner/payload-jobs-runner/__tests__/reopenJob.test.ts` → `No test files found`, exit 1; the fixtures folder does not exist either. Fails now. change.
- AC16: `bun run check-types` → exit 0 with no output beyond the command line (baseline clean). The grep has no file to count. change (the file does not exist), and the type check is the invariant half.
- AC17: the first command → `0` (the section lists only `apps/dev/.../spike` files; the whole command exits 1 because of them), the second and third have no file to read. Fails now on the second and third (no file). change.
- AC18: `git diff --name-only HEAD -- <those paths>` → no output. `grep -c clearPickerBlockers PayloadJobsTaskRunner.ts` → `2`. invariant, passes now.
- AC19: needs the code and tests. A mutation check is not runnable on the untouched tree; it starts `not-verified` and is run in the build.
- AC20: `bunx vitest run src/server/modules/task-runner/payload-jobs-runner src/__tests__/a-file-stays-small-enough-to-read.test.ts src/__tests__/a-types-file-holds-only-types.test.ts` → 16 files, 187 tests passed. `bun run check-types` → exit 0. `bunx ultracite check .../payload-jobs-runner` → warnings in existing files (`max-params`, `no-duplicate-imports`), none naming the new names. invariant, passes now.

## Risk notes

- **Risk: high. Size: normal.**
  - High because the unit writes job rows that Payload owns, in a path that races claims, and its answers decide whether a stopped job is put back (the data it touches decides whether a translation runs).
  - Not small: it is a unit that owes callers a written contract (four answers, three writes at most, the guarded where), and the test double does not exist.
  - Three review angles are warranted: the sequence of writes and answers, the guard conditions in both writes, and the double's fidelity to Payload's hook and `update` answer.
- **Residual carried from the design, not closed here (D3, spike V4):** Payload's Local API reads the row and then writes it back whole, so a claim that lands between its read and its write is reverted, and a second worker can then take the job. Both databases showed it with a held write. The guard narrows the window to that read-and-write (a few ms) and does not close it; the column-only `db.updateJobs` would close it and is the owner's call (Open question 1). AC14 records it as a tested fact.
- **The double is the weak point.** A fake that does not apply the hook, or that evaluates `where` more kindly than Payload, makes every green test meaningless. AC15 tests the double itself, and AC19 checks that the guard tests fail when the guard goes. The behaviour against the real database stays the spike's evidence until step 3's contract tests (see Open questions).
- **No production caller after this step.** The unit is dead code until step 3. It is covered by tests and the type check; the first real call is the guard in step 3's contract tests.
- **Slice assignability.** If `Payload` does not assign to the `JobsStore` slice, the fallback in Decisions applies. If neither compiles without a cast, the step stops and the signature goes back to the owner; no `as never`.

## Open questions

- [non-blocking] The design's guard for D3 lists an integration race test in `apps/dev` ("a claim between classification and the guarded reopen survives") as built in steps 1, 2 and 6. Step 1's spike already showed it on both databases (AC6 there); this step has only unit tests, as the build sequence says. Recommended: the real-database test of `reopenJob` is written with step 3's `reopenJobs`, whose contract tests already run against a real Payload, and step 6 keeps the T2 and R2 route replays.
- [non-blocking] The design text for step 2 says the unit answers `reopened | gone | still-stopped`, and D3 says a missed guarded write is "classified again". The fourth answer `moved` (Decisions) is how both hold without `store/` importing `model/`. Recommended: add `moved` to the design's step 2 line and to `## Progress` when the owner reads this step; the provider-failures work maps `still-stopped` to `already_completed` as it decided and has no use for `moved`, because its unguarded form never answers it.
- [non-blocking] A write answering `errors` throws (Decisions). The provider-failures contract says nothing about it. Recommended: keep.

## Decisions by the owner

- 2026-12-14 — decided by the owner: this work writes `store/reopenJob.ts` from `main`, to the contract of the provider-failures work's D4; the provider-failures work adopts it in its own build step that replaces `clearPickerBlockers`.
- 2026-12-15 — decided by the owner: build the design as it stands, with the windows of D2 as known risks; the guard on both writes is the design's D3 answer.
- 2026-12-15 — approved by the owner: build as written.
- 2026-12-15 — approved by the owner: the three non-blocking questions take the recommended answers (the real-database test of `reopenJob` goes to step 3; `moved` is added to the design's step 2 line; a write answering `errors` keeps throwing).
