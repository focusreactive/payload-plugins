Build step: 2026-12-09-the-public-surface-is-sized-by-its-readers.design.md #1

## Requirements / Task restatement

Build step 1 of the public-surface design: the three guards, written against the target layout, red
for the layout's reasons only, and nothing else changed. The guards and scenarios already exist in
the working tree; this task finishes and fixes them, it does not move any published name.

In the working tree, uncommitted:

- G1, the scenarios, `packages/payload-plugin-translator/src/__tests__/public-surface/`:
  `host-config.scenario.ts`, `provider-from-a-function.scenario.ts`, `provider-by-hand.scenario.ts`,
  `own-runner.scenario.ts`, `own-runner-provider.scenario.ts`, `access-and-lifecycle.scenario.ts`.
  They import only by the package name; `tsconfig.check.json` resolves the name and its four
  subpaths to the source entry points through `paths`, so no build comes first.
- G2, `the-published-set-is-written-down.test.ts`: each entry point's values and types, listed.
- G4, `an-implementer-can-name-every-type.test.ts`: a published signature may use no type of this
  package that is not published.

Out of scope, per the design: the layout itself (build step 3), the manual-review findings and the
narrow module and component context of D7 (build step 2, its own task), G3 and the `apps/dev` imports
(step 4), `DEPRECATIONS.md` (step 5), the README (R6), and every behaviour defect in
`2026-12-09-behaviour-defects-found-by-the-surface-review.md` (R8). Covers R1, R2, R4 as the design
assigns to this step; R3 and R5 belong to steps 3 to 5.

## What already exists

No search: nothing new is built. The guards use the TypeScript compiler API the way
`a-barrel-publishes-only-what-is-taken.test.ts` already does, and `tsconfig.check.json` is the
project's own place for test type-checking.

## Decisions

- **The three guards are the whole of step 1.** Chosen: G1, G2 and G4 as listed above. Lost: also
  moving the names now, since the review of step 2 can change D2 to D4 and a moved name is breaking.
  Cites: the design's build sequence, "the layout waits for the review".
- **Red for the layout's reasons only.** Chosen: each guard fails today, and every line of its
  failure is a name or an entry point step 3 creates, moves or removes. Lost: a guard that is green
  today, which could not tell done from not done. Cites: the build sequence, step 1.
- **G4 reads `/provider` and `/runner` too.** Today it scans `index.ts` and `testing/index.ts` only.
  After step 3 the six runner types and `TaskRunner` leave the root, so G4 would pass with nothing
  to read, and an absent entry file is skipped without a failure. Chosen: add both entry points and
  fail when an entry file does not exist. Lost: leaving it to G3 in step 4, which covers the barrel
  scan and not this one. Cites: `an-implementer-can-name-every-type.test.ts:16`.
- **A scenario that sets `jobsCollection` is expected to change in step 3.** D12 removes the option;
  `host-config.scenario.ts` sets it today. It stays as written in this step, and step 3 edits the
  scenario with the removal.
- **Formatting is part of the guards' work.** The repository formats staged files at commit; the
  seven new files are not formatted yet, and are formatted here so the diff does not carry it.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2 | G4 is red on the seven `TaskRunner` and `TaskRunnerContext` holes and on nothing else | `cd packages/payload-plugin-translator && npx vitest run src/__tests__/public-surface/an-implementer-can-name-every-type.test.ts` | the "publishes every type" case fails with exactly `TaskRunner.enqueue → AuthorisedWork`, `TaskRunner.enqueue → EnqueueAssignment`, `TaskRunner.run → AuthorisedHandle`, `TaskRunner.run → RunResult`, `TaskRunner.stop → AuthorisedHandle`, `TaskRunnerContext.report → RunRef`, `TaskRunnerContext.report → TaskEvent`; "finds the published contracts" passes |
| AC2 | R1, R4 | G2 is red for the moved and removed names only | `npx vitest run src/__tests__/public-surface/the-published-set-is-written-down.test.ts` | `index.ts` receives 10 values and 12 types more than listed, and they are exactly: `FieldTranslationConfig`, `JsonSchemaObject`, `Requester`, `TranslationProvenanceRecord`, the six error classes, `inlineMarksInstruction`, and the names the listed `/provider` and `/runner` hold; `provider/index.ts` and `runner/index.ts` fail for being empty; `testing/index.ts` passes |
| AC3 | R2 | G1 fails to compile for the missing entry points only | `bun run check-types` | every error is in `src/__tests__/public-surface/`, and is either TS2307 naming `@focus-reactive/payload-plugin-translator/provider` or `/runner`, or TS18046 `'value' is of type 'unknown'` in `provider-by-hand.scenario.ts` (a consequence of the missing module) |
| AC4 | R2 | G1 compiles once the entry points exist | with `src/provider/index.ts` and `src/runner/index.ts` created as the layout lists them, in a scratch copy of the tree, `bun run check-types` | exit 0 for `public-surface/`; the scratch copy is thrown away, no source file of the package changes |
| AC5 | R2, R4 | G4 reads `/provider` and `/runner`, and fails when an entry file is absent | G4 file; `npx vitest run` on it, once as written, once in the scratch copy of AC4 | as written: AC1's seven lines still, and an extra failing case naming the two absent entry files; in the scratch copy: the seven lines gone and the case green |
| AC6 | — | The new files are formatted and lint-clean | `npx ultracite check src/__tests__/public-surface tsconfig.check.json` | `Found 0 warnings and 0 errors`, no "Format issues" |
| AC7 | — | The existing structure guards still pass | `npx vitest run src/__tests__/a-barrel-publishes-only-what-is-taken.test.ts src/__tests__/a-file-stays-small-enough-to-read.test.ts src/__tests__/the-client-surface-is-named.test.ts` | exit 0 |
| AC8 | R8 | Nothing but tests and `tsconfig.check.json` changed | `git status --short` and `git diff --stat` from the package | every changed or new path is under `src/__tests__/public-surface/`, is `tsconfig.check.json`, or is a file under `docs/plans/` |

## Pre-flight

Run 2026-12-09 against the tree as it stands (guards already written).

- AC1 — the command above · red with exactly the seven lines, "finds the published contracts" green · change (the red is the target state; step 3 turns it green).
- AC2 — the command above · `index.ts` received 10 values and 12 types more than listed, the names match the list in AC2; `provider/index.ts` and `runner/index.ts` empty; `testing/index.ts` green · change.
- AC3 — `bun run check-types` · 8 errors, all in `public-surface/`: four TS2307 on `/provider` and `/runner` (in `access-and-lifecycle`, `own-runner-provider`, `own-runner`, `provider-by-hand`), four TS18046 in `provider-by-hand.scenario.ts` · change.
- AC4 — not run yet; needs the scratch copy · not-verified until the build runs it.
- AC5 — `an-implementer-can-name-every-type.test.ts:16` lists `["index.ts", "testing/index.ts"]` only · fails now, as it must · change.
- AC6 — `npx ultracite check` · lint 0 errors, but "Format issues found in above 7 files" · change.
- AC7 — the three files · the first two pass (179 tests), the third not run in pre-flight · invariant, to be run first in the build.
- AC8 — `git status --short` · only `tsconfig.check.json` modified and the new paths · invariant, passes.

Baseline for the pre-flight of this contract: `bun run check-types` on the tree before the guards
existed is not recorded; the TS2307 and TS18046 lines in AC3 are what the guards add.

## Risk notes

Low risk. Only test files and `tsconfig.check.json` change, nothing a consumer or a build reads. The
`paths` in `tsconfig.check.json` apply to every file the check covers, not only the scenarios; a test
that imports the package by name would now resolve to source. None does today (`grep` of
`src/` for the package name outside `public-surface/` is part of AC8's reading).

A guard that reads the compiler's view of the whole package takes a few seconds per run (the three
guards ran in 3.5 s together), so cost is not a concern.

## Open questions

- [non-blocking] Should a fourth guard check that every published name outside `/testing` is imported by at least one scenario? Design D1 says "a new option brings its scenario", and today that is a habit: all 23 names in the root list happen to appear in a scenario, and nothing fails if the next one does not. Recommended: yes, as a case in G2's file, added in step 3 when the lists settle; not in this step.
- [non-blocking] G3 (the barrel scan learning the two entry points) is step 4 in the design, but its absence does not make step 3 fail. Recommended: keep it in step 4.

## Decisions by the owner

The decisions the design records for D1 to D12 and groups 1 to 5 stand.

2026-12-09 — approved by the owner: build as written.
