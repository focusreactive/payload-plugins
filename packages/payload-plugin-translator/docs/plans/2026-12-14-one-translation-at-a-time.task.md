# One translation at a time - task definition

Source: 2026-12-14-one-translation-at-a-time.task.source.local.md

Date: 2026-12-14. Input: the approved plan `2026-12-14-one-translation-at-a-time.md` (its decisions D1-D6 are the owner's and are not reopened here).

## Problem statement

A bulk translation queues one job per document, and nothing limits how many run at once. On a serverless host each invocation that drains the queue is its own worker, so the provider receives a burst of model calls and refuses all of them with HTTP 429. Payload 3.90 has a per-key queue rule, but it is declared on the workflow config, which the plugin owns, so a host cannot set it without knowing the plugin's internal workflow slug. The plugin should let the host switch the rule on with one boolean, and fail loudly when the host's Payload config cannot honour it.

## Requirements

- R1 (in) `createPayloadJobsRunner` takes a new public boolean option `oneAtATime`, off by default.
- R2 (in) With the option on, the plugin's translation workflow is declared with an exclusive concurrency rule keyed by the queue name; with it off the workflow carries no `concurrency`.
- R3 (in) The plugin never sets `jobs.enableConcurrencyControl`; that flag and its database migration stay with the host.
- R4 (in) With the option on and the host flag off, the plugin throws a `TranslatorConfigError` at boot that names the flag and its migration.
- R5 (in) The rule sits on the workflow, not on the per-locale task.
- R6 (in) The README states that "exactly one at a time" is not guaranteed (two workers waking together can each start a job).
- R7 (in) The README states that `lifecycle.onQueued` fires once per document and target locale, so it is not a place to start a queue drain from.
- R8 (out) A sequential default for the plugin's own `autoRun`.
- R9 (out) An in-plugin rate limiter.
- R10 (out) Naming a 429 as a rate limit and keeping its details (separate plan `2026-12-14-provider-failures-say-what-happened.md`).
- R11 (in) [inferred] The new option is annotated `@since 2.1.0` in its JSDoc and `Since v2.1.0` in the README - rests on: package CLAUDE.md "Documenting feature versions" for every new public API; latest tag is 2.0.2 and a `feat` gives a minor.

Non-functional scan: performance - relevant, the whole point is to cut provider burst, no in-plugin cost; security/access - N/A (no new endpoint, no Local API call; the policy file is untouched); accessibility - N/A (no UI); i18n - N/A; observability - relevant only as the boot error text, which must name the flag.

## Task steps

1. Option and wiring: `oneAtATime` in `PayloadJobsRunnerOptions`, resolved into `PayloadJobsRunnerConfig`, `concurrency` on the workflow, boot check in `configure`. Tests from the contract first, red before green. - covers: R1, R2, R3, R4, R5, R11
2. Walk in `apps/dev` with `jobs.enableConcurrencyControl: true` on a throwaway database. - covers: R2, R4
3. README: option, host flag and migration, no strict guarantee, `onQueued` per document and locale. - covers: R6, R7, R11

## Acceptance criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1, R2 | `oneAtATime` unset: the registered workflow config has no `concurrency` key | unit test on `configure` output |
| AC2 | R2, R5 | `oneAtATime: true`, flag on: the workflow has `concurrency: { key: queueName, exclusive: true }` and the per-locale task has none; every queued translation job row stores `concurrencyKey` equal to the queue name | unit test on config, plus walk in apps/dev reading `payload-jobs` rows |
| AC3 | R2 | AC2 with one job running: `payload.jobs.run({ queue })` does not start a second translation job | walk in apps/dev |
| AC4 | R2 | AC2 with one job running: "Run now" on another job answers `already_running` | walk in apps/dev (existing path `PayloadJobsTaskRunner.run`) |
| AC5 | R4 | `oneAtATime: true`, flag off: boot throws `TranslatorConfigError` whose message names `enableConcurrencyControl` and the migration | unit test on `configure` |
| AC6 | R3, R4 | `oneAtATime: true`, flag on: boot passes and the plugin did not write the flag (the host's value is untouched, also when the host leaves it unset it stays unset) | unit test on `configure` output |
| AC7 | R4 | The flag set in the host's root config is visible to our `configure` (so AC5 does not fire falsely) | walk in apps/dev boots with the flag on |
| AC8 | R6, R7, R11 | README documents the option with `Since v2.1.0`, the host flag and migration, the no-guarantee statement, and `onQueued` per document and locale | review of README diff |

## External dependencies

- Payload 3.90.1 jobs queue. Capabilities needed and evidence (installed package):
  - key computed at queue time only with the flag: `payload/dist/queues/localAPI.js:59-100` (given by the owner, verified)
  - running keys read and job claimed in two non-transactional queries: `payload/dist/queues/operations/runJobs/index.js:67-176` (given, verified; flag gate seen at line 66)
  - indexed `concurrencyKey` field only with the flag: `payload/dist/config/collection.js:231-242` (given, verified)
  - workflow `concurrency` config type: `payload/dist/queues/config/types/workflowTypes.d.ts:99-135` (confirmed, `exclusive` and `key(queue)` exist)

## Codebase map

- `packages/payload-plugin-translator/src/server/modules/task-runner/payload-jobs-runner/config.ts` - `PayloadJobsRunnerOptions`, `PayloadJobsRunnerConfig` (add `oneAtATime`; exported type, re-exported via `index.ts` and `src/index.ts`).
- `.../payload-jobs-runner/PayloadJobsRunnerProvider.ts` - constructor resolves options (existing `TranslatorConfigError` precedent at line 76 for `staleJobTimeoutMs`); `configure` (line 95) is the boot check site and already receives the whole Payload `Config`; `walkTheRunsLocales` (line 159) returns the workflow `{ slug, inputSchema, retries, handler }` where `concurrency` goes.
- `.../payload-jobs-runner/PayloadJobsTaskRunner.ts` - `run()` (line 150): "Run now" returns `already_running` when `processing` or when the picker takes nothing; with the rule on, the picker excludes a job whose key is running, so AC4 needs no code change.
- Tests: `.../payload-jobs-runner/__tests__/PayloadJobsRunnerProvider.test.ts`, `registeredOnce.test.ts` (patterns for calling `configure`); `jobInputFields.baseline.json` guards job input fields (the key is not an input field, but check the baseline test stays green).
- `apps/dev/src/payload.config.ts` (line 69 `jobs:` block) - where to set `enableConcurrencyControl: true` for the walk.
- `packages/payload-plugin-translator/README.md` - mentions `createPayloadJobsRunner` (line ~40, ~75); add the option section.
- Reuse: `TranslatorConfigError` from `src/core/errors/index.js`; `contribute` helper for config merging.
- Constraints: swc package, relative imports end in `.js`; `src/index.ts` already exports the options type, so no new export; types go in `*.types.ts` only if new exported types appear (none expected); file ceilings 80 statements / 8 functions (`PayloadJobsRunnerProvider.ts` is 243 lines - check the ceiling test and do not grow it if it is on the allow-list); named arrow functions braced; no nested ternaries; no comments by default.
- Prior art: this plan only; `git log` shows no earlier attempt at concurrency control in the translator (the `payload-plugin-workflows` hits are another package).

## Open questions

1. **Stale `processing` job blocks the queue** *[non-blocking]* - with the rule on, a job that crashed while `processing: true` holds the key, so every other job waits. The plugin reclaims stale jobs only at boot (`reclaimStaleJobsOnBoot`), not per tick. Matters because a crashed worker could stall a serverless queue until the next cold boot. Recommended: leave as is, mention in the README next to D5, and record as a follow-up; changing reclaim is outside the approved scope.
2. **Where the flag is read at boot** *[non-blocking]* - `configure` sees `config.jobs.enableConcurrencyControl` only if the host set it before our modifier runs. Matters because plugin order could cause a false throw. Recommended: AC7 walk confirms; if the flag can be set after, check it in `onInit` instead (same error). Build decides on evidence.
3. **Error timing** *[non-blocking]* - plan says "at boot"; `configure` runs at config build. Recommended: throw in `configure` as the plan's step 1 states.

Restate check: "one at a time" = one running translation job per queue name, best effort, not a lock. "Boot" = Payload config build, before any request.

## Risks and constraints

- The flag adds a `concurrencyKey` column to `payload-jobs` (host migration) and applies to every queue of the host.
- Jobs queued before the host enabled the flag have no key and are not limited.
- README edits are proposed by the agent only per the owner's rule on docs; the owner cuts the final text.

## Readiness

Unresolved `[blocking]` questions: 0. IN requirements with no Acceptance Criterion: 0. Soft: where the flag is visible at `configure` time (question 2), settled by the walk.

## Suggested next step

Next: sp-task

## Progress

- Step 1 — built 2026-12-14 · contract: 2026-12-14-one-translation-at-a-time.step-1.task.md · `oneAtATime` option, rule and boot check in `model/oneAtATime.ts`, 14 tests; 7 of 8 criteria met, lint not verified (repo-wide oxlint config error, not this change).
  For the next step: the `staleJobTimeoutMs` check moved to `model/staleJobTimeoutOf.ts` to keep the provider at its frozen 97 statements. Open question 2 (is the host flag visible when our config modifier runs) is the step 2 walk's to settle; if not, the check moves to `onInit`. `bun run lint` fails before linting: `oxlint.config.ts:747` names `oxc/bad-match-all-arg`, absent in oxlint 1.64.0.
- Step 2 — built 2026-12-15 · contract: 2026-12-14-one-translation-at-a-time.step-2.task.md · integration spec `one-at-a-time.int.test.ts` (4 cases, red without the rule) and dev toggles `TRANSLATOR_ONE_AT_A_TIME` / `EXCLUSIVE_QUEUE`; 10 of 10 criteria met, no change under `packages/`.
  For the next step: open question 2 is settled, the host flag is visible to the config modifier, so the boot check stays in `configure`. "Run now" answers HTTP 429 `already_running` whether the job is held by the rule or already processing; the README should not promise to tell the two apart.
- Step 3 — built 2026-12-15 · contract: 2026-12-14-one-translation-at-a-time.step-3.task.md · README `## Notes` bullet and `oneAtATime` row plus `onQueued` sentence in `docs/CONFIGURATION.md`; 8 of 8 criteria met, prose only.
  For the next step: whether a queue drain skips a stale `processing` job under the rule was never walked; the README says nothing about it, worth a follow-up.
