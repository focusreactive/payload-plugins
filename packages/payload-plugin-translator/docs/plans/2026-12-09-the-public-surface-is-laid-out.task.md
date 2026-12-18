Build step: ./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md #3

# The public surface is laid out (build step 3 of the public-surface design)

## Requirements / Task restatement

Build step 3 of `./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md`: move the names to
the layout the design decided, and turn the three guards written in step 1 green. Its `covers` line is
R1, R2, R3. The steps before it are done: the guards (contract `…-sized-by-its-readers.task.md`, commit
97af63069), the manual review (groups 1 to 5, recorded in the design), and the narrow module and
component context (three commits, `2834540ec`, `6cffd95bc`, `009502b73`). The narrow-context design's
own step 4 is "the parent's layout step also creates `src/module/index.ts`, the `./module` export and
its `tsconfig.check.json` path, empty until step 5"; this step carries it out, so the layout has three
subpaths.

What the step builds:

- **Entry points.** `src/provider/index.ts`, `src/runner/index.ts` and an empty `src/module/index.ts`,
  the way `src/testing/index.ts` is; `exports["./provider"]`, `["./runner"]`, `["./module"]` in
  `package.json`; the `/module` path in `tsconfig.check.json`. `src/index.ts` is trimmed to the root list
  of the design (13 values, 18 types). `/provider` holds 3 values and 4 types, `/runner` 10 types.
- **Eleven names leave the published set** (D3, D10): `FieldTranslationConfig`, `JsonSchemaObject`,
  `Requester`, `TranslationProvenanceRecord`, `TranslationProviderError`, `NoContentError`,
  `UnparseableReplyError`, `KeySetMismatchError`, `TransportError`, `ProviderConfigurationError`,
  `inlineMarksInstruction`. Only their export goes; the classes stay where they are thrown.
- **The plugin records the queued work and the requester** (D11). A runner forwards the work it was
  given and the transaction; it rebuilds nothing and cannot widen a run or orphan it.
- **The six runner types are published narrowed** (D4, D11): `AuthorisedWork` exposes `collectionSlug`,
  `collectionId`, `sourceLng`, `targetLng`, readonly; `ListPolicy` and `TranslationFilter` leave the
  contract; `EnqueueAssignment` narrows to `{ work, handle }`; `RunnerCapabilities` fields become
  optional (absent means no); `assertTaskRunnerContract` takes the provider.
- **`PayloadJobsRunnerOptions.jobsCollection` is removed** (D12).
- **The accepted renames and JSDoc corrections** of the manual review: one spelling
  `sourceLng`/`targetLng` in `SystemPromptContext`; `OPENAI_CALL_BUDGET.json_object` passes its own
  honesty suite, with a test over both entries; `TranslationTask.handle` required; the false JSDoc of
  groups 1, 3, 4 and 5 corrected, and the group 2 lines the rights step did not already write.
- **G1, G2 and G4 pass.** G2 gains the `module/index.ts` key (empty lists); `ENTRY_POINTS` gains
  `module/index.ts`, so G4 also fails for an absent file there.

Out of scope, per the design: G3 (the barrel scan learning the entry points) and the `check-types`,
`lint`, `test` and package-build pass that step 4 owns, `DEPRECATIONS.md` (step 5), the README (R6), the
module and component names `TranslationModule`, `TranslationComponent`, `DocumentTranslationAccess` and
the six `/module` types (the narrow design's step 5), and every behaviour defect in
`2026-12-09-behaviour-defects-found-by-the-surface-review.md` (R8). One edit in `apps/` belongs here
because this step breaks it: the three call sites of names this step moves or changes
(`fakeAsk.ts`, `bootTestPayload.ts`, `task-runner-contract.int.test.ts`); the rest of step 4's
`apps/dev` work is not this step's.

## What already exists

Platform, installed libraries: nothing new is built; no search. Project: the three guards and six
scenarios (step 1) are the check; `src/testing/index.ts` is the precedent for a subpath entry point and
for its `exports` key; `accessJsdoc.test.ts` is the precedent for a test that reads docblock sentences;
`runGroupKey` and `recordThenNotify.ts` are where today's requester and queued work travel, and
`authorised.ts` is the one place work is branded (`authorisedWork`, `authorisedByTheSave`,
`authorisedByTheReadFilter`). Verdict: re-exports and a narrowing of two internal types, no new
abstraction.

## Decisions

- **Three subpaths, `/module` empty.** Chosen: `/provider`, `/runner` as the design lays out, and
  `/module` created empty as the narrow design's D9 says, so step 5 of that design is only a fill.
  Lost: leaving `/module` to its own step, which would add an `exports` key and a G2 entry in a
  second layout pass. Cites: the narrow design's build step 4. An empty entry point is published in a
  prerelease only; the G2 list holds it at zero names.
- **Placing rule.** A name is in the root when a `TranslatorPluginConfig` field, or a function whose
  result is such a field's value, is typed with it; in a subpath when only an implementation of
  `TranslationProvider` or `TaskRunnerProvider` needs it (design D2). The lists in the design are the
  decision; G2 holds them. Cites: D2, D6 (one home per name).
- **The requester travels with the work, not in the scope.** Chosen: the plugin mints each
  `AuthorisedWork` with the ask (`lists`, `filters`, `publishOnTranslation`, `waitUntil`) and the
  requester held where only the plugin reads them (not on the published four fields); a runner puts
  the work it received into its `queued` event and the plugin reads the record from there.
  `RequestScope` is published as `{ transactionID? }` only, so `Requester` has no published place left
  to appear. Lost: keeping `requester` in `RequestScope` and recording it from what the runner forwards
  (today's `recordThenNotify.ts:67`), which is the orphaned-run defect of group 4; and the plugin
  recording the work after `enqueue` returns, which breaks the rule that every `queued` lands before the
  job is queued (`PayloadJobsTaskRunner.ts:92-95`). Cites: D11, group 4, `RequestScope.shapes.ts`.
  `TaskEvent`'s `queued` state therefore carries `work: AuthorisedWork`, and `QueuedWork` is removed.
  The builder may choose how the plugin holds the internals (a `WeakMap` keyed by the work, or
  non-enumerable symbol-keyed fields); the criteria below pin only what a runner and a consumer can
  observe.
- **Auto-translate and the read-filter paths keep their meaning.** Chosen: `authorisedByTheSave` and
  `authorisedByTheReadFilter` still brand work without asking a right, and a requester is recorded
  exactly where one was recorded before. Lost: any change to who may enqueue or when a right is asked,
  which is behaviour (R8, defects 1 of groups 1 and 2). Cites: R8; plugin-security rule 5 (the record
  must not widen what a caller can later see or cancel).
- **`jobsCollection` goes.** The runner reads the constant `"payload-jobs"`, the value Payload
  hard-codes. Cites: D12, `payload/dist/queues/config/collection.js:4`.
- **`assertTaskRunnerContract` takes the provider** in the place of the `capabilities` argument, so a
  test cannot claim what the provider does not declare; the suite reads `provider.capabilities`. Cites:
  D11 (accepted with it), group 4.
- **JSDoc is checked by a test where a sentence is a fact, by a scratch type-check where it is an
  example.** Chosen: `src/__tests__/publishedJsdoc.test.ts` in the style of `accessJsdoc.test.ts`; the
  two examples (`translatorPlugin`, `withAutoTranslate`) are compiled in a scratch file. Lost: a
  permanent test that compiles every JSDoc example, which is a good idea and a second task.
- **README not edited.** The package rule says a behaviour change updates the README in the same
  change; R6 of the design says this work neither edits nor relies on it and that it is rewritten
  separately. The lines it will need are the step 5 entry's to list. Cites: R6, the owner's rule that
  the README is the owner's to cut.
- **Version tags.** A name that moves keeps its existing `@since`; a name added to a published
  signature (none is: every moved name already exists) would get `@since 1.0.0`. Cites: the package
  `CLAUDE.md`, "Documenting feature versions".

## Acceptance Criteria

All commands run from `packages/payload-plugin-translator` unless a path says otherwise.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2 | G4 passes: every published signature names only published types, and every entry file exists | `npx vitest run src/__tests__/public-surface/an-implementer-can-name-every-type.test.ts` | exit 0, the three cases pass, and `ENTRY_POINTS` in `entry-points.ts` lists `module/index.ts` |
| AC2 | R1, R3, R4 | G2 passes: each entry point publishes exactly its listed names | `npx vitest run src/__tests__/public-surface/the-published-set-is-written-down.test.ts` | exit 0, five cases (`index`, `provider`, `runner`, `module`, `testing`); `PUBLISHED["module/index.ts"]` is `{ values: [], types: [] }`; the other lists are the ones in the design's layout section, unchanged by this step |
| AC3 | R2 | G1 compiles from the published names alone, in object and class form | `bun run check-types` | exit 0, no error in any file |
| AC4 | R3 | The three new subpaths resolve through `exports` and carry exactly their names at run time | `bun run build`, then `node --input-type=module -e 'for (const p of ["provider","runner","module"]) console.log(p, Object.keys(await import(`@focus-reactive/payload-plugin-translator/${p}`)).sort().join())'`, and `node -e 'const e=require("./package.json").exports; for (const p of ["provider","runner","module"]) console.log(p, JSON.stringify(e["./"+p]))'` | `provider canEncodeSegments,decodeSegments,encodeSegments`; `runner ` and `module ` with no names; each `exports` entry is `{ "import": "./dist/<p>/index.js", "types": "./dist/<p>/index.d.ts" }` and both files exist; `tsc --emitDeclarationOnly` of the build exits 0 |
| AC5 | R1 | Eleven names are gone from every entry point, and the code that threw the six classes still does | AC2 (the exact lists) and `npx vitest run` | AC2 green; the whole package suite has no failure; `grep -rn "NoContentError\|UnparseableReplyError\|KeySetMismatchError\|TransportError\|ProviderConfigurationError\|TranslationProviderError\|inlineMarksInstruction" src/index.ts src/provider src/runner src/module src/testing` has no hit |
| AC6 | R2 | A runner that forwards the work it was given, and drops the scope, still yields a whole run record: the original filters, lists, publish flag, and the requester who made the request | `npx vitest run src/server/features/translate-document/__tests__/aRunnerOnlyForwards.test.ts` (new, written red-first) | exit 0; cases: (a) a forwarding runner's `queued` event records the filters, lists and `publishOnTranslation` of the original ask; (b) with `scope` omitted by the runner the record still carries the enqueuing user's id and collection, and that user can cancel the run without `manageJobs`; (c) work branded by the save or by the read filter records the requester it recorded before this step (the pre-step values are the expected side, taken from the existing `recordThenNotify` and enqueue tests) |
| AC7 | R2 | The six runner types and their neighbours have the shapes D4 and D11 decided | `src/__tests__/public-surface/the-runner-types-are-narrow.test.ts` (new): `expectTypeOf` pins and `// @ts-expect-error` lines, run by `bun run check-types` and `npx vitest run` on the file | exit 0 on both; pins: the keys of `AuthorisedWork` are exactly the four, all `readonly`; reading `.lists`, `.filters` or `.waitUntil` from it errors; `EnqueueAssignment` has exactly `work` and `handle`; `{}` is a `RunnerCapabilities`; `RequestScope` has only `transactionID`; a `queued` `TaskEvent` carries `work: AuthorisedWork`; `TranslationTask["handle"]` is `string` and not optional; `createPayloadJobsRunner({ jobsCollection: "x" })` errors; `SystemPromptContext` has `sourceLng` and `targetLng` and no `sourceLang` or `targetLang`. Each pin fails on the pre-step tree |
| AC8 | R2 | `jobsCollection` is gone and the runner works on `payload-jobs` | `grep -rn jobsCollection src --include='*.ts'`; `npx vitest run src/server/modules/task-runner` | the grep's only hit is the `@ts-expect-error` line of AC7; the tests exit 0 |
| AC9 | R1 | One spelling of the locale pair | `grep -rnE "sourceLang\|targetLang" src ../../apps --include='*.ts' --include='*.tsx' --exclude-dir=node_modules` | no hit |
| AC10 | R1 | Both `OPENAI_CALL_BUDGET` entries pass the honesty suite the host is told to run | `npx vitest run src/translation-providers` on the new case that runs `assertCallBudgetIsHonest` over `OPENAI_CALL_BUDGET.json_object` and `.json_schema` (names as the constant has them) | exit 0, both entries run; `json_object.maxEntries` is at most its `maxCharacters` |
| AC11 | R2 | `assertTaskRunnerContract` takes the provider and refuses a provider that claims what its runner lacks | `npx vitest run src/testing src/server/modules/task-runner`; `cd ../../apps/dev && bun run check-types` | exit 0; the two built-in runners call it with the provider; a case in `src/testing/__tests__` builds a provider declaring `stop: true` over a runner with no `stop` and sees the suite fail; no call site passes a separate `capabilities` |
| AC12 | R1, R2 | The corrected JSDoc states these facts | `npx vitest run src/__tests__/publishedJsdoc.test.ts` (new, written red-first, in the style of `accessJsdoc.test.ts`; each case asserts a sentence the builder writes) | exit 0, one case per fact: (1) `TaskRunner` handle granularity: one handle may cover a document's locale list or one locale, callers compare and hand it back; (2) `TaskEvent` and `RunResult`: a runner forwards them and never switches over them; (3) `TaskRunner.enqueue` says `scope` joins the transaction only; (4) `TranslationProvider` states that a failure's contract is its `code`, and the old rewrap rule is gone; (5) one line per `TranslationFailureCode` member, `key-set-mismatch` saying the call's values stay in the source language and the run goes on; (6) `ModelRequest.userContent` is opaque, to be sent as it is; (7) `OpenAIParams` says what it types and that the rest is the host's; (8) `TranslationLifecycleCallbacks`: `onFailed`'s `error` carries `code` for a provider failure and is a plugin or Payload failure otherwise; `onCompleted` fires for a partial or empty result; `onQueued` is not always followed by an ending (a queue failure on Payload Jobs, a pruned row); callbacks fire before the caller's transaction commits, in the request or a job worker depending on the runner, and a slow callback blocks the run; `onCancelled` says the record is settled, not deleted; (9) `TranslatorChannel` says `session` does not mean the panel and to pair it with a collection or role check, and that `mcp` does not reach the plugin's routes today; (10) `src/index.ts` carries no JSDoc that says naming `TaskRunnerContext` and `TaskRunner` is enough |
| AC13 | R1 | The JSDoc examples of `translatorPlugin` and `withAutoTranslate` compile, and the first declares a call budget | copy each example into a scratch file under `src/__tests__/public-surface/`, run `bun run check-types`, delete the scratch file | exit 0 with the two examples present; the first example sets `capabilities.callBudget`; no scratch file remains (`git status --short`) |
| AC14 | — | The structure guards, the types guard and lint hold | `npx vitest run src/__tests__` and `npx ultracite check` | the first exits 0; the second reports no error and no warning in a file this step added or changed beyond the 218 warnings of the baseline (compare the count of warnings in changed files, `npx ultracite check <changed files>`) |
| AC15 | — | The whole package suite is green and the two apps still type-check | `npx vitest run`; `bun run build`; `cd ../../apps/dev && bun run check-types`; `cd ../cms && bun run check-types` | all exit 0; the step-1 baseline of five red cases (3 in G2, 2 in G4) is the only failure the suite had before the step |
| AC16 | R8 | Only where a name is published changes, and the run record gains no behaviour | `git diff --stat` and `git diff -- src/server/features src/server/modules` read against AC6 case (c) | every changed non-test path is an entry file, `package.json`, `tsconfig.check.json`, a type or JSDoc file named above, the runner/authorised/recordThenNotify files D11 names, or `PayloadJobs*`; no route, right check or hook behaviour differs (the existing enqueue, cancel, run and auto-translate tests are unchanged apart from their imports) |

## Pre-flight

Run 2026-12-09 against the tree at `009502b73` (clean), `dist` built from it.

- AC1 — the command above · 2 of 3 cases fail: "reads every entry point" (`provider/index.ts`, `runner/index.ts` absent) and "publishes every type" (the seven `TaskRunner` and `TaskRunnerContext` lines) · change.
- AC2 — the command above · 3 of 4 cases fail (`index`, `provider`, `runner`), `testing` passes; no `module` case exists · change.
- AC3 — `bun run check-types` · 8 errors, all in `src/__tests__/public-surface/` (four TS2307 on `/provider` and `/runner`, four TS18046 in `provider-by-hand.scenario.ts`) · change.
- AC4 — `package.json` `exports` has `./testing` and no `./provider`, `./runner` or `./module`; `dist/provider` and `dist/runner` do not exist after `bun run build` (build exits 0 in 6 s) · change.
- AC5 — `npx vitest run` over the package · 2 files, 5 cases fail, all of them AC1 and AC2; 5320 pass · change for the exact-list half, invariant for "no other failure".
- AC6 — the test file does not exist · fails now by absence; written red first, against the current `TaskInput` and `scope.requester` · change.
- AC7 — the test file does not exist · fails now by absence; the pins also fail by content (`AuthorisedWork = TaskInput & …` has `lists`; `TranslationTask.handle?`; `jobsCollection?` exists) · change.
- AC8 — `grep -rn jobsCollection src --include='*.ts'` · 11 hits in 6 files · change.
- AC9 — `grep -rn "sourceLang\|targetLang" src --include='*.ts' --include='*.tsx'` · 6 hits in `buildSystemPrompt.ts` and its tests; none in `apps` · change.
- AC10 — no test runs the suite over either entry; `json_object` declares 100 000 entries against 22 000 characters, and `assertCallBudgetIsHonest` requires entries at most characters (`CallBudget.invariants.ts:58-62`), so the case fails by arithmetic and by the read, not yet by a run · change.
- AC11 — `assertTaskRunnerContract(name, make, capabilities)` today (`TaskRunner.invariants.ts:67`); two call sites in `src`, one in `apps/dev`; the refusing case does not exist · change.
- AC12 — the test file does not exist · fails now by absence; the sentences are absent from the sources (checked for `rewrap`, `userContent`, `granularity` by `grep`, none matches the stated facts) · change.
- AC13 — not run: the scratch copy is part of the build · `not-verified` until the build runs it. The `translatorPlugin` example is known to omit a call budget (design, group 3), the `withAutoTranslate` one to omit required fields (group 1).
- AC14 — `npx ultracite check` · 218 warnings, 0 errors on 1225 files; `npx vitest run src/__tests__` is part of AC15's baseline · invariant.
- AC15 — `bun run build` exits 0; `apps/dev` and `apps/cms` `check-types` exit 0 (against the dist just built) · invariant.
- AC16 — `git status --short` · clean · invariant (the diff is empty before the step).

## Risk notes

**High risk; size normal.** The step moves and removes published names (breaking in prerelease, a major
after 1.0), rewrites how the run record's owner and filters are written (the field plugin-security rule 5
and the cancel and run ownership checks read), and touches both runners, the access brands and the test
suite that every runner author is told to run. It is not `small`: a contract is owed to runner authors
(the six types), and a published shape changes. Phase 4's regression sweep is mandatory: every reader of
`TaskInput`, `QueuedWork`, `EnqueueAssignment`, `RequestScope.requester`, `RunnerCapabilities` and
`TranslationTask.handle`, with the call-site count stated. Phase 5 runs three reviewer angles, and load
the `plugin-security` skill before editing the brand or the record path; `check-security` runs with the
other checks.

- **Ordering inside the step.** The recording change (D11) is the risky half and has no dependency on
  the layout half; the builder does the layout, then D11 behind AC6, so each half reverts alone.
- **`apps/dev` and `apps/cms` read the package through `dist`.** Run `bun run build` before their
  `check-types`; a stale `dist` makes AC11 and AC15 pass or fail for the wrong reason.
- **A scenario edit is expected.** `host-config.scenario.ts` sets `jobsCollection` and
  `own-runner.scenario.ts` rebuilds the queued work by hand; both change with D12 and D11, and the
  scenario of a runner that only forwards is the readable form of AC6. Scenarios still import only by
  the package name.
- **The empty `/module`.** G2 lists it at zero names; the `exports` key and the `tsconfig.check.json`
  path exist before anything is published from it. If the owner prefers it created with step 5, the
  step drops one entry, one `exports` key and one G2 case.
- **Step 4 follows.** After this step `check-types` over `apps/dev` is green only because AC11 and the
  two import edits are inside it; G3 and the rest of step 4 are still owed.

## Open questions

- [non-blocking] D11 lets the requester travel with `AuthorisedWork` and shrinks the published
  `RequestScope` to `{ transactionID? }`. The design says the plugin "binds the requester itself" and
  does not name where. Recommended: as decided above; if the owner wants `requester` kept in the
  scope for a runner that reads it, `Requester` would return to the published set and D3 would change.
- [non-blocking] `/module` is created empty here, as the narrow design's step 4 says. Recommended:
  keep, so that step 5 of that design is a fill and not a second layout pass.
- [non-blocking] Group 2's JSDoc lines (`TranslatorChannel`, `mcp`) are proposals in the design, not
  "accepted without objection" like groups 3 and 5; the contract includes them in AC12 case (9).
  Recommended: yes, they are one-line facts with no behaviour. The partial-request sentence of
  `TranslatorGate` already exists (`TranslatorAccess.types.ts:24`) and the contract does not retest it.
- [non-blocking] The `DEPRECATIONS.md` entry (step 5) will have to list the renames this step makes
  beyond the eleven removals: `SystemPromptContext.sourceLang`/`targetLang`, `jobsCollection`,
  `TranslationTask.handle` now required, `RunnerCapabilities` optional, `EnqueueAssignment` and
  `AuthorisedWork` narrowed, `RequestScope.requester` and `QueuedWork` gone, and the
  `assertTaskRunnerContract` signature. Recommended: the builder leaves a list in the review log for
  step 5; no `DEPRECATIONS.md` edit here.

## Decisions by the owner

The decisions the design records for D1 to D12 and groups 1 to 5 stand, and so do those of
`2026-12-09-the-narrow-module-context.design.md` that the layout carries (D8, D9).

2026-12-09 — approved by the owner: build as written.

## Result (2026-12-09)

AC1 to AC16: all met, each checked by running its command (tsgo, vitest 436 files / 5367 tests, ultracite 0 errors and under the 218 baseline, build with subpath imports, apps/dev and apps/cms type-check, apps/dev sqlite integration). Design decisions D11 and D12 applied as written. Details, the fourth apps/dev call site, and the step-5 lists are in the review log beside this file.
