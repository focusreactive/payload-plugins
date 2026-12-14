# One translation at a time

Date: 2026-12-14. Status: plan, approved scope.

## Problem

A bulk translation of 100 documents queues 100 jobs, and nothing limits how many of them run at
once. On a serverless host every invocation that drains the queue is a worker of its own. Several
drains claim several jobs, each job makes up to `providerCallConcurrency` model calls at once, and
the provider's rate limit answers HTTP 429 to the whole burst. A production run sent 25+ requests in
one second and every one was refused.

Payload 3.90 has a queue rule for this: a job carries a concurrency key, and while a job with that
key is running, other jobs with the same key wait. The rule is declared on the workflow config, and
the translation workflow is declared by the plugin, so a host cannot set it without reaching into
the plugin's internal workflow slug.

## Decisions

- D1. `createPayloadJobsRunner` gets one new option, `oneAtATime?: boolean`, default `false`. When
  `true`, the plugin declares `concurrency: { key: queueName, exclusive: true }` on its own workflow,
  so one translation job of the queue runs at a time.
  Why: the host needs the rule, and the workflow is ours. A boolean keeps Payload's concurrency
  config shape out of our public contract, so a change of that shape in Payload does not change
  ours, and we commit to nothing beyond "one at a time". Off by default, so no existing host
  changes behaviour.
- D2. The plugin does not set `jobs.enableConcurrencyControl`. It belongs to the host's Payload
  config: it adds an indexed `concurrencyKey` column to `payload-jobs` (a host migration) and
  applies to every queue of the host, not only ours.
- D3. With `oneAtATime: true` and `jobs.enableConcurrencyControl` not enabled, the plugin throws a
  `TranslatorConfigError` at boot. Without the flag Payload never computes the key
  (`payload/dist/queues/localAPI.js:59-60`), so the option would silently do nothing while the host
  believes it is protected.
- D4. The key goes on the workflow, not on the per-locale task. The plugin queues the workflow
  through `payload.jobs.queue`, and Payload computes the key at queue time from the workflow config
  (`localAPI.js:59-100`). Locales run as steps inside that job, not as jobs of their own.
- D5. No strict "exactly one" guarantee, and the README says so. Payload reads the running keys and
  claims a job in two separate queries without a transaction (`runJobs/index.js:67-176`), so two
  workers waking in the same millisecond can each start a job. The option cuts the burst; a host
  that drains from many invocations still spreads their wake-ups.
- D6. The README says that `lifecycle.onQueued` fires once per document and target locale accepted,
  so it is not a hook to start a queue drain from.

## Out of scope

- A sequential default for the plugin's own `autoRun` (today up to 50 jobs per tick, run in
  parallel). Separate task.
- Naming a 429 as a rate limit and keeping its details: `2026-12-14-provider-failures-say-what-happened.md`.
- An in-plugin rate limiter.

## Steps

1. Option and wiring: `oneAtATime` in `PayloadJobsRunnerOptions` (`config.ts`) with `@since 2.1.0`,
   resolved into `PayloadJobsRunnerConfig`, `concurrency` set on the workflow in
   `walkTheRunsLocales`, the boot check of D3 in `configure`. Tests from the contract first:
   the workflow carries the key only when the option is on; the boot check throws only for
   option on + flag off.
2. Walk in `apps/dev` with `jobs.enableConcurrencyControl: true`: queue several documents, see
   `concurrencyKey` on each job row, see a second job wait while the first runs, and see "Run now"
   on a waiting job answer `already_running` while another runs. Also confirm the flag is visible at
   our `configure` when the host sets it in its root config.
3. README: the option (`Since v2.1.0`), the host's flag and migration, D5, D6.

## Acceptance

| # | Given | Then |
|---|---|---|
| AC1 | `oneAtATime` unset | the workflow config has no `concurrency`; behaviour unchanged |
| AC2 | `oneAtATime: true`, flag on | every queued translation job stores `concurrencyKey` equal to the queue name |
| AC3 | AC2, one job running | `payload.jobs.run({ queue })` does not start a second translation job |
| AC4 | AC2, one job running | "Run now" on another job answers `already_running` |
| AC5 | `oneAtATime: true`, flag off | boot fails with a `TranslatorConfigError` naming the flag and its migration |
