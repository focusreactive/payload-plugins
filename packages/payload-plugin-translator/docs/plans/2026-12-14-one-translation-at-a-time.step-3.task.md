Build step: 2026-12-14-one-translation-at-a-time.task.md #3

# One translation at a time - step 3 contract: the README

Date: 2026-12-15. Decisions D1-D6 of `2026-12-14-one-translation-at-a-time.md` are the owner's and are not reopened here.

## Requirements / Task restatement

Steps 1 and 2 built and proved the `oneAtATime` option of `createPayloadJobsRunner` (rule on the workflow, boot error when the host flag is off). Step 3 tells a host about it, in the documents a host reads. It covers R6 (no "exactly one" guarantee), R7 (`lifecycle.onQueued` fires once per document and target locale, so it is not a place to start a queue drain from) and R11 (`Since v2.1.0`), and it carries what a host must do for the option to work: set `jobs.enableConcurrencyControl: true` and migrate. No source file changes. The agent writes the text; the owner cuts it.

## What already exists

- Platform: nothing needed (prose only).
- Installed libraries: nothing needed.
- Project:
  - `README.md` has a `## Notes` list of short bullets; its `Jobs stay queued` bullet is the serverless case this option answers. It has no `Since v` notes yet.
  - `docs/CONFIGURATION.md` is where the README sends a reader for options: `## Task runners` holds the `PayloadJobsRunnerOptions` table (no `oneAtATime` row) and `## Lifecycle callbacks` holds the `onQueued` paragraph.
  - The option's JSDoc in `src/server/modules/task-runner/payload-jobs-runner/config.ts` already says what it does, carries `@since 2.1.0` and the boot error names the flag and the migration (step 1), so the README only has to agree with it.
  - Step 2 found that "Run now" answers HTTP 429 `already_running` whether the job is held by the rule or is already processing.
- Verdict: no search for anything new; two existing documents get a few lines each.

## Decisions

1. **One README bullet in `## Notes`, written for a host that sees 429s from its model provider during a bulk run, carries the option, `Since v2.1.0`, the host flag and migration, the no-guarantee sentence and the `onQueued` warning.** Lost: a new `##` section in the README. Cites: the README is a short entry point that sends options to `docs/CONFIGURATION.md`, and every other operational caveat is a `Notes` bullet; the option is one boolean.
2. **`docs/CONFIGURATION.md` gets the option's row in the `PayloadJobsRunnerOptions` table, with `Since v2.1.0`, and one sentence in `## Lifecycle callbacks` that `onQueued` fires once per document and target locale.** Lost: repeating the whole explanation there. Cites: a reader of the options table must find the option, and the `onQueued` paragraph is where a reader looks for when it fires; the long text stays once, in the README.
3. **The text does not say "Run now" can tell a held job from a processing one.** It says "Run now" on a job that cannot start answers 429 `already_running`, or says nothing about it. Cites: step 2's finding.
4. **The text does not describe stale-job handling.** Lost: a sentence that a crashed worker's job holds the queue until reclaimed. Cites: the definition's open question 1 recommended it, but reclaim happens at boot only and the behaviour per tick was not walked; a README sentence nobody verified is worse than none. It stays an open question for the owner.
5. **Nothing else is edited.** The `JSDoc` and the boot error are already right; `docs/UPGRADING.md` is for breaking changes and this is an addition.

New surface: none. Shape-check triggers: none fired. Written contract of a unit: none. Escalate: no.

### Proposed text

README, new bullet at the end of `## Notes`:

> - **The model provider answers 429 during a bulk run:** `createPayloadJobsRunner({ oneAtATime: true })` runs one translation job of the queue at a time and the next waits its turn. *Since v2.1.0.* It needs `jobs.enableConcurrencyControl: true` in your Payload config and a database migration (the flag adds a `concurrencyKey` column to `payload-jobs` and applies to every queue of your app); without the flag the plugin stops at startup and says so. Jobs queued before the flag was on are not limited. It cuts the burst, it is not a lock: two workers that wake at the same moment can each start a job. Do not start a queue drain from `lifecycle.onQueued`: it fires once per document and target locale, so a bulk run calls it many times.

`docs/CONFIGURATION.md`, table row after `staleJobTimeoutMs`:

> | `oneAtATime`: `boolean` (*Since v2.1.0*, needs `jobs.enableConcurrencyControl`, see the README) | `false` |

`docs/CONFIGURATION.md`, in `## Lifecycle callbacks`, after "`handle` names the run.":

> `onQueued` fires once per document and target locale, so a bulk run calls it once for each.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R11 | The README names the option `oneAtATime` with `Since v2.1.0` in the same bullet | `grep -n "oneAtATime" README.md` and read the bullet for `Since v2.1.0` | one bullet in `## Notes` has both |
| AC2 | R6 | The README says the option is not a strict guarantee, in terms of two workers waking together | read the bullet; `grep -n "not a lock" README.md` | the bullet says one at a time is not guaranteed and why |
| AC3 | R7 | The README says `lifecycle.onQueued` fires once per document and target locale and is not a place to start a queue drain from | `grep -n "onQueued" README.md` and read the bullet | the bullet says both |
| AC4 | R3, R4 | The README names `jobs.enableConcurrencyControl: true`, the database migration, that the flag applies to every queue, and that the plugin stops at startup without it | `grep -n "enableConcurrencyControl" README.md` and read the bullet; the wording agrees with the boot error text in `model/oneAtATime.ts` | all four facts present, none contradicts the error text |
| AC5 | R11 | `docs/CONFIGURATION.md` has the option's row with `Since v2.1.0` and the `onQueued` sentence | `grep -n "oneAtATime\|Since v2.1.0" docs/CONFIGURATION.md` and `grep -n "once per document and target locale" docs/CONFIGURATION.md` | row and sentence each appear once |
| AC6 | R2 | Every claim about behaviour in the new text matches the proven behaviour: nothing says "Run now" tells a held job from a processing one, and nothing describes stale-job handling | review of the diff against the step 2 spec `apps/dev/src/integration/translator/one-at-a-time.int.test.ts` and the open question below | no claim without a case in the spec or a line in the source |
| AC7 | - | The edit is README and `docs/CONFIGURATION.md` only; no source or test file changes | `git diff --stat` | only those two files listed |
| AC8 | - | The package's own tests still pass | `cd packages/payload-plugin-translator && bun run test` | exit 0 |

AC1-AC6 are checks of prose and are read by a person: a grep proves the words are there, the read proves they say the right thing, and AC6 is the read.

## Pre-flight

Run against the tree at the end of step 2.

- AC1: `grep -c "oneAtATime" README.md` - 0 - FAIL now - change.
- AC2: `grep -c "not a lock" README.md` - not found (the README has no mention of the option) - FAIL now - change.
- AC3: `grep -c "onQueued" README.md` - 0 - FAIL now - change.
- AC4: `grep -c "enableConcurrencyControl" README.md` - 0 - FAIL now - change.
- AC5: `grep -c "oneAtATime" docs/CONFIGURATION.md` - 0, and `grep -c "Since v2.1.0" docs/CONFIGURATION.md` - 0 - FAIL now - change.
- AC6: nothing to read yet - change.
- AC7: `git status --short` before the edit shows no change - PASS - invariant.
- AC8: package tests were green at the end of step 1 (932 in task-runner and `src/__tests__`); not re-run for a prose-only contract, run in the build - invariant, to be confirmed first in the build.

## Risk notes

- Risk: low. Prose in two documents, no code, no data.
- Size: small. The criteria are met by reading and `grep`; no running app, test or browser is needed because the behaviour was already proven in step 2.
- Both documents are public. The text carries no story of the change and no names of internal tooling; English only.
- The README is the owner's to cut: the text above is a proposal, and the owner may shorten the bullet or move the detail into `docs/CONFIGURATION.md`.

## Open questions

1. **A stale `processing` job holds the queue** *[non-blocking]* - with the rule on, a job whose worker died while `processing` keeps the key, so every other job waits; the plugin reclaims stale jobs at boot (`reclaimStaleJobsOnBoot`) and, in "Run now", by `staleJobTimeoutMs`. Whether a queue drain also skips past a stale job was not walked. Recommended: say nothing in the README now (decision 4), and record a follow-up to walk it.
2. **Where the detail lives** *[non-blocking]* - the proposed README bullet is long for a `Notes` entry. Recommended: keep it in one bullet as written; the owner may move the flag and migration detail to `docs/CONFIGURATION.md`.

## Decisions by the owner

2026-12-14 - decided by the owner (approved plan): D1-D6 as written in `2026-12-14-one-translation-at-a-time.md`, including D5 (no strict guarantee, said in the README) and D6 (`onQueued` per document and locale, said in the README).
2026-12-15 — approved by the owner: build as written.
2026-12-15 — decided by the owner after the build: the README keeps one short `## Notes` bullet with a link; the flag, migration, "not a lock" and `onQueued` caveats (D5, D6) live in `docs/CONFIGURATION.md` under Task runners, so the README does not grow with each change. The rule is in the package `CLAUDE.md`.
