Build step: 2026-12-14-one-translation-at-a-time.task.md #2

# One translation at a time - step 2 contract: the walk in apps/dev

Date: 2026-12-14. Decisions D1-D6 of `2026-12-14-one-translation-at-a-time.md` are the owner's and are not reopened here.

## Requirements / Task restatement

Step 1 built the `oneAtATime` option, the workflow rule and the boot check, proven by unit tests on `configure` output. Step 2 proves them against a real Payload with a real database: with `jobs.enableConcurrencyControl: true` and `oneAtATime: true`, queued translation jobs store the queue name as `concurrencyKey`, a second job does not start while one runs, "Run now" on it answers `already_running`, and the dev app itself boots with the host flag set in its root config (and refuses to boot when it is not). It also settles open question 2 of the definition: whether the host flag is visible to the plugin's config modifier. Nothing under `packages/` changes unless the walk finds a defect; the README is step 3.

## What already exists

- Platform: Payload 3.90.1 stores `concurrencyKey` on a job at queue time only when `enableConcurrencyControl` is on (`payload/dist/queues/localAPI.js:59-100`), and the runner skips a job whose key is running (`payload/dist/queues/operations/runJobs/index.js:67-176`).
- Installed libraries: nothing needed.
- Project:
  - `apps/dev/src/integration/translator/bootTestPayload.ts` boots a real Payload on a throwaway sqlite file (or a throwaway Postgres schema or Mongo database), puts the translator in `plugins` and the flag in `jobs` (`exclusiveQueue`, default from `EXCLUSIVE_QUEUE=1`, line 296), accepts a `runner` and an `onTranslate` barrier, and has `cleanup()`.
  - `exclusive-queue.int.test.ts` is the pattern for holding one job mid-run and calling `payload.jobs.run({ queue })`; it passes today (run in pre-flight).
  - `callEndpoint(payload, "post", "/translator/run/:collection_slug/:collection_id", { routeParams })` is how a spec presses "Run now" (`retry-after-a-final-failure.int.test.ts:158`).
  - `apps/dev/src/lib/translator/devToggles.ts` `resolveTranslatorRunner()` already maps `TRANSLATOR_AUTORUN=0` to `{ autoRun: false }`; `apps/dev/src/payload.config.ts` has a `jobs: { deleteJobOnComplete: false }` block.
- Verdict: reuse the integration harness for what needs a held job and row reads; add two dev toggles for what needs the dev app's own config. No new abstraction.

## Decisions

1. **The row, second-job and "Run now" checks run as an integration spec in `apps/dev`, not in a browser.** A new `src/integration/translator/one-at-a-time.int.test.ts` boots the harness with `exclusiveQueue: true` and `createPayloadJobsRunner({ autoRun: false, oneAtATime: true })`, holds one locale of document A with `onTranslate`, enqueues document B, and reads `payload-jobs`. Lost: a browser walk with `next dev`. Cites: the change has no UI; a browser could not hold a job mid-run without the same hook, and what it would show is the endpoint's answer plus the rows, which the spec reads directly. The database is real and throwaway, which is what the definition's "walk on a throwaway database" asks for. Its own file, because the flag is fixed at boot and a boot is per process (as in `exclusive-queue.int.test.ts`).
2. **Two dev toggles, both off by default: `TRANSLATOR_ONE_AT_A_TIME=1` passes `oneAtATime: true` to `createPayloadJobsRunner` in `resolveTranslatorRunner`, and `EXCLUSIVE_QUEUE=1` sets `jobs.enableConcurrencyControl: true` in `apps/dev/src/payload.config.ts`.** Lost: setting the flag to `true` unconditionally in the dev config. Cites: it would add a `concurrencyKey` column and change job picking for every other walk and scenario on the dev database, and the "option on, flag off" case could not be shown. `EXCLUSIVE_QUEUE` is the name the integration harness and `docs/multi-db-verification.md` already use for the same setting, so there is one name for it. The flag key is added only when the variable is set, so the unset case leaves `config.jobs` exactly as today.
3. **The dev-app boot checks (flag visible, and the refusal) run `next dev` on port 4041 with a throwaway `DATABASE_URL`, and ask Payload to initialise through one HTTP request.** Lost: loading the config in a script. Cites: this is the config path a host runs, with the plugin applied through `plugins` in the same config that sets `jobs`, which is what open question 2 asks about. The throwaway database is a file under the scratch directory, removed after.
4. **If the positive boot shows the flag is not visible when the modifier runs, step 1's check moves to `onInit` with the same message, and that is reported as a change to step 1, not absorbed here.** Cites: question 2 of the definition, recommended answer.
5. **Nothing under `packages/payload-plugin-translator/src` changes in this step.** A defect the walk finds in the rule or the check is fixed in the package with a test red first, and recorded in the report as found by the walk.
6. **`apps/dev` runs the package's `dist`**, so every workspace package is built before the spec and before the boot (`bunx turbo run build --filter='./packages/*'`; a fresh checkout has no `dist` and the dev app fails to resolve the guard and workflows packages); a stale `dist` makes every check meaningless.

New surface: none (two environment toggles in the dev app, a spec file). Shape-check triggers: none fired. Written contract of a unit: none. Escalate: no.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2 | With the host flag on and `oneAtATime: true`, every queued translation job row (documents A and B) has `concurrencyKey` equal to the queue name `translations` | the new spec reads the `payload-jobs` rows after `/translator/enqueue`, `-t "stores the queue name"` | exit 0, the case runs |
| AC2 | R2 | Given A's job is `processing` (held mid-run), `payload.jobs.run({ queue: "translations" })` does not start B's job: B's row stays `processing: false`, `completedAt` unset, and the run result does not list it | same spec, `-t "does not start a second"` | exit 0, the case runs |
| AC3 | R2 | Given A's job is running, "Run now" on B through `/translator/run/:collection_slug/:collection_id` answers `already_running` and B's row is untouched | same spec, `-t "Run now"` | exit 0, the case runs |
| AC4 | R2 | After A's job is released and completes, a queue run takes B's job and completes it (the rule holds a job back, it does not strand it) | same spec, `-t "next job"` | exit 0, the case runs |
| AC5 | R2 | The AC2 case is red without the rule: with `oneAtATime` off and the flag on, the same queue run starts B while A is held | one throwaway run of the spec with the option flipped to `false`, or a second case in the spec booting `oneAtATime: false`; recorded in the review log | the case fails on the assertion naming "second job started" |
| AC6 | R4 | The dev app boots with `TRANSLATOR_ONE_AT_A_TIME=1 EXCLUSIVE_QUEUE=1` and a throwaway `DATABASE_URL`: the flag set in the host's root config is visible to the modifier, so a request that initialises Payload returns 2xx or 401 (not 500) and the log has no `TranslatorConfigError` | `cd apps/dev && TRANSLATOR_ONE_AT_A_TIME=1 EXCLUSIVE_QUEUE=1 DATABASE_URL=file:<scratch>/one.db bunx next dev --port 4041`, then `curl -s -o /dev/null -w "%{http_code}" localhost:4041/api/users/me` and read the log | status 200 or 401 and no `enableConcurrencyControl` error in the log |
| AC7 | R4 | The dev app with `TRANSLATOR_ONE_AT_A_TIME=1` and `EXCLUSIVE_QUEUE` unset does not boot: the request returns 500 and the log shows the `TranslatorConfigError` text naming `enableConcurrencyControl` | same command without `EXCLUSIVE_QUEUE`, same curl | status 500 and the log line contains `enableConcurrencyControl` |
| AC8 | - | With both toggles unset the dev config is unchanged: `config.jobs` has no `enableConcurrencyControl` key and the runner is built with the same options as before | `apps/dev` unit test or an assertion in the spec on `resolveTranslatorRunner()`/the built config; `bun run check-types` in `apps/dev` | exit 0, no error naming a changed file |
| AC9 | - | The existing integration suite still passes in both queue modes | `cd apps/dev && bun run test:integration:sqlite` and `bun run test:integration:exclusive:sqlite` | exit 0 for both |
| AC10 | - | No lint or format finding in changed files | `bun run lint` from the repo root | no finding naming a changed file (the repo-wide oxlint config error recorded in step 1 may block this; then `not-verified` with that reason, never `met`) |

AC5 is the red check of this step: it proves AC2 can fail. AC6 and AC7 need the running dev app; nothing below it sees the root config's order of keys and plugins.

## Pre-flight

Run against the tree at the end of step 1 (package built into `dist`).

- AC1-AC5: the spec does not exist; the harness path was run: `bunx vitest run -c vitest.integration.config.ts src/integration/translator/exclusive-queue.int.test.ts` - PASS (1 test) - the harness boots and `payload.jobs.run` works against it; AC1-AC4 are changes (the spec file is the change; before it there is nothing to run), AC5 is the red check itself.
- AC6, AC7: the toggles do not exist, so the dev app cannot be asked for either case - FAIL now by construction - change.
- AC8: `bun run check-types` in `apps/dev` - first run FAILED with 182 errors (`Cannot find module '@focus-reactive/payload-plugin-guard'` and `-workflows`: the other workspace packages had no `dist` in this fresh checkout); after `bunx turbo run build --filter='./packages/*'` it exits 0 - PASS - invariant. The packages must be built before any check of this step.
- AC9: `bun run test:integration:sqlite` - first run (packages not built) FAILED, 58 of 168 files, for the same missing `dist`; after the build: 163 files passed, 5 skipped, 1227 tests passed, 1 expected fail - PASS - invariant. `bun run test:integration:exclusive:sqlite` after the build: the same 163 files and 1227 tests passed - PASS - invariant.
- AC10: not run on the untouched tree; step 1 recorded `bun run lint` failing before linting (`oxlint.config.ts:747` names `oxc/bad-match-all-arg`, absent in oxlint 1.64.0) - a pre-existing break outside this change; the criterion is `not-verified` unless that is fixed, which is the owner's call.

## Risk notes

- Risk: low. Two off-by-default dev toggles, one spec file, no change to the plugin unless the walk finds a defect; no data touched (throwaway databases).
- Size: normal. A running dev app is needed for AC6 and AC7 because only the real config shows the order in which the host flag and the plugin's modifier meet, and the criteria name it. The remaining criteria use the integration harness, which is cheaper than a browser and can hold a job mid-run.
- The integration harness sets the flag from `EXCLUSIVE_QUEUE`, so the spec must pin `exclusiveQueue: true` itself and not depend on the variable.
- `apps/dev` runs the package's `dist`: a spec run on a stale build proves nothing; build first.
- Jobs queued before the flag was on carry no key and are not limited (accepted in the plan); the walk uses a fresh database, so it does not show this.

## Open questions

1. **Where the flag is read at boot** *[non-blocking]* - settled by AC6: if the flag is not visible when the modifier runs, the check moves to `onInit` (decision 4). Recommended: build as written and let AC6 decide.
2. **Dev toggle names** *[non-blocking]* - `TRANSLATOR_ONE_AT_A_TIME` is new; `EXCLUSIVE_QUEUE` is reused. Recommended: keep, they match the existing dev toggles `TRANSLATOR_SYNC`, `TRANSLATOR_AUTORUN`, `TRANSLATOR_DRY_RUN`.
3. **Lint is blocked repo-wide** *[non-blocking]* - AC10 may stay `not-verified` for a reason outside this change. Recommended: leave it, as in step 1.

## Decisions by the owner

2026-12-14 - decided by the owner (approved plan): D1-D6 as written in `2026-12-14-one-translation-at-a-time.md`.
2026-12-14 — approved by the owner: build as written.
