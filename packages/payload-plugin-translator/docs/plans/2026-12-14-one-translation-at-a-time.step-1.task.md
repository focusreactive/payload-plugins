Build step: 2026-12-14-one-translation-at-a-time.task.md #1

# One translation at a time - step 1 contract: option and wiring

Date: 2026-12-14. Decisions D1-D6 of `2026-12-14-one-translation-at-a-time.md` are the owner's and are not reopened here.

## Requirements / Task restatement

Add `oneAtATime?: boolean` (default `false`) to `createPayloadJobsRunner`. With it on, the plugin's translation workflow is registered with `concurrency: { key, exclusive: true }`, where the key is the queue name. The plugin never writes `jobs.enableConcurrencyControl`; when the option is on and the host's flag is not on, the plugin throws a `TranslatorConfigError` while the Payload config is built, and the message names the flag and its migration. Only the workflow carries the rule, never the per-locale task. The README half of R11 and R6/R7 belong to step 3; the walk in `apps/dev` is step 2.

## What already exists

- Platform: Payload 3.90.1 `WorkflowConfig.concurrency` is `{ key({ input, queue }) => string, exclusive?, supersedes? }` (`payload/dist/queues/config/types/workflowTypes.d.ts:99-135`); `jobs.enableConcurrencyControl?: boolean` is on the jobs config (`payload/dist/queues/config/types/index.d.ts:154`). The key is a function, so the plugin writes `key: () => queueName`; the boolean stays our public shape.
- Installed libraries: nothing else needed.
- Project: `TranslatorConfigError` (`src/core/errors`) with precedent at `PayloadJobsRunnerProvider.ts` (`staleJobTimeoutMs`); `configure` already receives the whole Payload config; `__tests__/PayloadJobsRunnerProvider.test.ts` builds a minimal `{ jobs: {} }` stand-in and calls `configure(context)(config)`.
- Verdict: no new abstraction beyond one small module holding the rule and the check (see Decisions).

## Decisions

1. **The option is a boolean `oneAtATime`, resolved to `PayloadJobsRunnerConfig.oneAtATime: boolean` in the constructor.** Lost: exposing Payload's `concurrency` object (ties our contract to Payload's shape; owner decision D1). Cites: the workflow is ours, the host cannot reach its slug.
2. **The rule and the boot check live in one new file `model/oneAtATime.ts`, exported through `model/index.ts`, not in `PayloadJobsRunnerProvider.ts`.** Two functions about one subject: `concurrencyOf(config)` returns `{ concurrency: { key: () => queueName, exclusive: true } }` when on, `{}` when off, spread into the workflow object; `assertHostCanHoldOneAtATime(config, payloadConfig)` throws when on and the host flag is not `true`. Lost: inlining in the provider. Cites: `PayloadJobsRunnerProvider.ts` is frozen at 97 statements / 2 functions in `a-file-stays-small-enough-to-read.test.ts` and may not grow; the spread is inside an existing object literal, the check is one call statement.
3. **The check parameter is a narrow structural slice `{ jobs?: { enableConcurrencyControl?: boolean } }`, not Payload's `Config`.** Payload's `Config` is assignable to it. Cites: package rule on narrow shapes in leaf helpers and "demand only what you touch"; the function reads one field.
4. **The check runs at the top of the config modifier returned by `configure`, before anything is contributed, whatever the other plugins registered.** Lost: checking only after our workflow is known to register. Cites: the option on means the host asked for protection; failing in one place for every shape of config is simpler and loud. The flag is read as set when it is exactly `true`.
5. **The plugin does not read or write the flag anywhere except to read it in the check.** No `config.jobs.enableConcurrencyControl = ...` (D2).
6. **The statement count of `PayloadJobsRunnerProvider.ts` must stay at or below 97.** The check call adds one statement; if the measured count rises, one statement is moved out in the same change (the `staleJobTimeoutMs` validation can become a function beside the other resolvers), because raising the frozen number is not allowed.
7. **Test doubles.** Tests in `__tests__/PayloadJobsRunnerProvider.test.ts` (or a new `oneAtATime.test.ts` beside it) build the Payload config stand-in with the existing `makeConfig` shape and express three setups: option off; option on with `jobs.enableConcurrencyControl: true`, where the key equals the queue name; option on with the flag unset or `false`, where boot throws. The registered workflow is read from `config.jobs.workflows`, the per-locale task from `config.jobs.tasks`.

New surface: none exported from `src/index.ts` (the options type is already exported and gains one field); `model/oneAtATime.ts` has two callers' worth of use inside the module only (provider, tests), no shared abstraction. Shape-check triggers: a field added to a published type (`PayloadJobsRunnerOptions`) fired; compared "boolean `oneAtATime`" with "Payload's `concurrency` object", decided in favour of the boolean by the owner (D1). Written contract of a unit: `oneAtATime` module as specified in the criteria; tests are written from the criteria, red before green, with the module stubbed (returns `{}` and does not throw). Escalate: no, the design is adopted from the approved plan.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R2 | `oneAtATime` unset or `false`: the registered workflow has no `concurrency` key (`"concurrency" in workflow` is false) | unit test on the `configure` output, `-t "no concurrency"` | exit 0, the case runs |
| AC2 | R2, R5 | `oneAtATime: true`, host flag `true`: the workflow has `concurrency.exclusive === true` and `concurrency.key({ input: {}, queue })` returns the queue name, for the default `translations` and for a custom `queueName`; the per-locale task has no `concurrency` key | unit test on the `configure` output | exit 0, the cases run |
| AC3 | R4 | `oneAtATime: true`, host flag unset, and again with it `false`: calling the modifier throws `TranslatorConfigError` whose message contains `enableConcurrencyControl` and `migration` | unit test, `expect(...).toThrow(TranslatorConfigError)` and message matchers | exit 0, both cases run |
| AC4 | R3, R4 | `oneAtATime: true`, host flag `true`: the modifier does not throw and `config.jobs.enableConcurrencyControl` is still `true`; `oneAtATime` off with the flag unset: no throw and the key `enableConcurrencyControl` is still absent from `config.jobs` | unit test on the `configure` output | exit 0, both cases run |
| AC5 | R1 | `createPayloadJobsRunner({ oneAtATime: true })` compiles and `PayloadJobsRunnerOptions["oneAtATime"]` is `boolean \| undefined` | `bun run check-types` in the package, with a type assertion line in the test file | no error |
| AC6 | R11 | the option has `@since 2.1.0` in its JSDoc (the README note is step 3) | `grep -n "@since 2.1.0" src/server/modules/task-runner/payload-jobs-runner/config.ts` | one hit directly above `oneAtATime` |
| AC7 | - | The file-size ceiling test, the job-input baseline test and the rest of the package suite stay green, and the provider does not grow past 97 statements | `bunx vitest run` in `packages/payload-plugin-translator` | exit 0 |
| AC8 | - | No lint or type error in changed files | `bun run lint` and `bun run check-types` from the repo root | no finding naming a changed file |

AC3 of the definition's table (second job waits) and AC4 (`already_running`) and AC7 (flag visible at boot) are checks of step 2; they need the running app.

## Pre-flight

Commands run against the untouched tree, with a scratch test (removed after the run) calling `createPayloadJobsRunner(...).configure(ctx)({ jobs })`.

- AC1: scratch case "unset has no concurrency" - PASS now - invariant (must stay true).
- AC2: scratch case "on + flag has concurrency" - FAIL now (`concurrency` undefined) - change.
- AC3: scratch case "on + flag off throws" - FAIL now (no throw) - change.
- AC4: the "flag not written" half holds now (nothing touches the flag, existing suite green); the on-case half fails now only because the option does not exist - invariant plus change.
- AC5: `check-types` would fail now on the unknown property once the test line exists - change (not run before the line exists).
- AC6: grep returns nothing now - change.
- AC7: `bunx vitest run src/server/modules/task-runner/payload-jobs-runner src/__tests__/a-file-stays-small-enough-to-read.test.ts` - 15 files, 109 tests pass - invariant.
- AC8: not run on the untouched tree beyond what AC7 shows; lint and type-check were not part of the pre-flight - invariant, to be run in verification.

## Risk notes

- Risk: low. One option, off by default, a new file and two touched ones, no schema or data change in the plugin; the host migration is the host's. The contract that matters (the check's message and when it throws) is written in the criteria.
- Size: normal, because a unit owes callers a written contract (the boot check) and a public option is added; the criteria still use unit tests only, the running app is step 2.
- A job queued before the host enabled the flag carries no key and is not limited (accepted, in the plan's risks).
- The flag is read as set only when it is exactly `true`; a host value that Payload treats as truthy in another way is not expected.

## Open questions

1. **Stale `processing` job blocks the queue** *[non-blocking]* - with the rule on, a job that crashed while `processing: true` holds the key until the plugin reclaims it at the next boot. Recommended: leave as is, mention it in the README in step 3 next to the no-guarantee note, record as a follow-up.
2. **Where the flag is read at boot** *[non-blocking]* - the check reads `jobs.enableConcurrencyControl` when the modifier runs; a plugin placed before the host sets the flag would see it unset and throw wrongly. Recommended: the walk in step 2 (host flag in the root config, plugin applied through `plugins`) confirms; if it does not, move the check to `onInit` with the same error.
3. **Error timing** *[non-blocking]* - "boot" is Payload's config build. Recommended: throw in the modifier, as the plan states.

## Decisions by the owner

2026-12-14 - decided by the owner (approved plan): D1-D6 as written in `2026-12-14-one-translation-at-a-time.md`; the option is a boolean, the flag and its migration stay with the host, the boot check throws, the key is on the workflow, no strict guarantee, `onQueued` note in the README.
2026-12-14 — approved by the owner: build as written.
