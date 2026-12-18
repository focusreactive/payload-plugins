Build step: ./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md #5

# The public surface is recorded in the deprecations ledger (build step 5 of the public-surface design)

## Requirements / Task restatement

Build step 5 of `./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md`: "The
`DEPRECATIONS.md` entry. covers: R5". R5: "A consumer of a prerelease finds every moved and removed name,
with its new import, in `docs/DEPRECATIONS.md`." Steps 1 to 4 are committed (`97af63069`; `2834540ec`,
`6cffd95bc`, `009502b73`; `33c47df88`; `af9510da9`).

The step writes one dated section in `docs/DEPRECATIONS.md` and touches nothing else. It records what
the code does at `HEAD`, not what the design said it would do; where the two differ the code wins and
the difference is listed under Decisions. The README (R6) stays the owner's: the stale lines are listed
below as a proposal only, and `README.md` is not edited.

What the section records, each item re-checked against the code at `HEAD` (baseline: the last release,
`1.0.0-next.25`, commit `d61eec66a`):

1. **Eleven names leave the published set** (D3, D10). Checked: none of them resolves from `.`,
   `./provider`, `./runner`, `./testing` or `./module` (55 import attempts, 55 errors).
   `FieldTranslationConfig`, `JsonSchemaObject`, `Requester`, `TranslationProvenanceRecord`,
   `TranslationProviderError`, `NoContentError`, `UnparseableReplyError`, `KeySetMismatchError`,
   `TransportError`, `ProviderConfigurationError`, `inlineMarksInstruction`.
2. **Seven names move from `.` to `./provider`**: `encodeSegments`, `decodeSegments`,
   `canEncodeSegments`, `TranslationInput`, `TranslationOutput`, `TranslationRequest`,
   `TranslationFailureCode`.
3. **Four names move from `.` to `./runner`**: `TaskRunner`, `TaskRunnerContext`, `RunnerCapabilities`,
   `RequestScope`. **Six are published for the first time from `./runner`** (D4): `AuthorisedWork`,
   `AuthorisedHandle`, `EnqueueAssignment`, `RunResult`, `RunRef`, `TaskEvent`.
4. **Shapes that keep a name** (D11, D12 and the accepted renames):
   - `SystemPromptContext.sourceLang`/`targetLang` become `sourceLng`/`targetLng`
     (`translation-providers/shared/buildSystemPrompt.ts:11-12`).
   - `PayloadJobsRunnerOptions.jobsCollection` is removed; Payload hard-codes `payload-jobs`.
   - `TranslationTask.handle` is required, not optional (`server/modules/lifecycle/types.ts:22-23`).
   - `RunnerCapabilities` fields `stop` and `run` are optional; absent means no.
   - `EnqueueAssignment` is `{ work, handle }`; it carried `collectionSlug`, `collectionId`, `sourceLng`,
     `targetLng` and `handle`.
   - `AuthorisedWork` exposes four readonly fields, `collectionSlug`, `collectionId`, `sourceLng`,
     `targetLng`; the plugin records what the request asked for and who asked, so a runner forwards the
     work and cannot widen a run or leave it without an owner.
   - `RequestScope` is `{ transactionID? }`; `requester` is gone, and `Requester` with it.
   - `assertTaskRunnerContract(name, make, provider)` takes the provider, where it took
     `RunnerCapabilities` (`testing/TaskRunner.invariants.ts:72-76`).
   - `OPENAI_CALL_BUDGET.json_object.maxEntries` is 22 000, where it was 100 000
     (`translation-providers/openai/OpenAICallBudget.ts:33`).
5. **The three rights that only `documentTranslation` asks move to it** (commit `009502b73`):
   `translatorPlugin({ access })` answers `translate` only (`TranslatorAccess` is `{ translate }`);
   `translateInBulk`, `publish` and `manageJobs` go to `documentTranslation({ access })`, all required.
   The narrow-context design and its contract carry a drafted entry for this; it is re-checked, not
   copied.
6. **Admin component paths** (commit `6cffd95bc`): `package.json` `exports` gains
   `./client/shared/ui/GuardedTarget/GuardedTarget.server` and renames
   `./client/app/cache/CacheProvider` to `./client/app/cache/CacheProvider.server`. A host regenerates
   its import map. The 2026-11-27 entry in the ledger lists the old path.
7. **A route Payload's router would answer elsewhere is refused at startup**
   (`server/modules/plugin-config/routerDispatchClash.ts`), which replaces the design's D9 (an empty
   `basePath` refused). See Decisions.

Out of scope: the README (R6), `./client/*` behaviour (R7, apart from item 6), every behaviour defect
in the design's review (R8), and the six `/module` types (the narrow-context design's step 5).

## What already exists

- **Platform / installed:** nothing is built. The check is two `tsgo` runs over a scratch file outside the
  source tree, using `tsconfig.check.json`'s `paths`, which already resolve the package name and its
  subpaths to the source entry points.
- **Project:** the ledger's own conventions (`### slug` entries, a `## <date> — <title>` heading per
  group, the status legend with `removed`, `added` and `changed`, strike-through with a dated
  "Struck above" line for text that stopped being true). Precedent entries of the same shape:
  `the-runner-only-accepts-work`, `the-client-pattern-becomes-named-paths`, `enqueue-splits-into-two-routes`.
- **Drafts already written:** the rights move (`2026-12-09-the-rights-move-to-the-document-translation.task.md`,
  Open questions), checked against the code and found to match.
- **Verdict:** no search needed beyond the above; the step adds no code.

## Decisions

- **One new dated section, several entries, not one long entry.** Chosen: the section
  `## 2026-12-09 — the public surface is sized by its readers`, with five entries: the entry points and
  moved names; the removed names; the runner contract; the provider vocabulary; the rights move; and one
  short entry for the admin component paths. Lost: the design's "one entry" (R5's wording in the build
  sequence). The ledger keys an entry by one slug, and an upgrading host searches by a name it used; a
  table of old and new import in each entry is what that search lands on. Cites: the ledger's existing
  entries are each one change.
- **Names go in tables, `Old import | New import`.** Chosen: a table per entry, one row per name, the
  name in backticks at the start of the row. Lost: prose lists. A row is checkable by a loop (AC2, AC3),
  and an upgrading host reads a row without the story.
- **Each removed name states what to write instead.** `JsonSchemaObject`: `ModelRequest["responseSchema"]`.
  `FieldTranslationConfig`: write `{ exclude: true }` in the call. `TranslationProvenanceRecord`: the type
  Payload generates for the collection. `Requester`: nothing; a runner never creates one. The five error
  classes: read `code` (a `TranslationFailureCode` from `./provider`) on the `error` that reaches
  `onFailed`; a provider throws any `Error`, or one with a `code`. `inlineMarksInstruction`: nothing; it
  names sections of a wire format a hand-written provider never sees. Each replacement type-checks
  (AC5).
- **The stale lines of three older entries get a dated pointer line, not an edit.** Chosen: under
  `the-runner-only-accepts-work` (lines 119 and 127: "required `capabilities`" and "takes the declared
  capabilities as its third argument"), under `the-dismissed-fingerprint-leaves-the-receipt` (line 718:
  `TranslationProvenanceRecord` "the only provenance type the package exports"), and under
  `the-client-pattern-becomes-named-paths` (the `CacheProvider` path in its list), one line each:
  "Since 2026-12-09: ..." with a link to the new entry. Lost: rewriting the old text, which was true on
  its date; and striking it through, which the ledger does for text that was wrong, not for text that
  became history. Cites: the ledger's "How this works" ("the entry stays, because it is what tells an
  upgrading host what used to be there") and its use of dated lines.
- **Parent design D9 is not recorded as built.** The design says an empty `basePath` is refused at
  startup; the narrow-context design's fourth pass dropped it for a per-route refusal, and `HEAD`
  refuses a plugin route whose first path segment Payload's router answers elsewhere
  (`routerDispatchClash.ts`), naming `basePath` or the module to change. The entry says what the code
  does, under item 7 of the rights entry or its own short entry. The design text for D9 is the owner's
  to amend; this step does not edit the design.
- **The PR is not named.** The ledger keys by date and PR. The pull request does not exist yet; the
  entries carry the date and the build commits' subjects, and the owner adds the PR number when it is
  opened.
- **No wording of the internal process.** The entries say what a host sees. No skill, agent or review
  vocabulary, no quotes of the owner.

## Acceptance Criteria

Run from `packages/payload-plugin-translator`. `SECTION` is the new section's text:
`awk -v h="## 2026-12-09 — the public surface is sized by its readers" '$0==h{f=1;next} /^## /{f=0} f' docs/DEPRECATIONS.md`.
`SCRATCH` is a directory outside the repository holding a `tsconfig.json` that extends
`tsconfig.check.json` and two modules: `new-homes.ts`, importing the seventeen moved or added names from
their new entry points plus the replacements of item "each removed name"; and `removed-gone.ts`, one
`import { X } from "@focus-reactive/payload-plugin-translator[/entry]"` per removed name per entry point
(`.`, `/provider`, `/runner`, `/testing`, `/module`).

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R5 | The ledger has the new dated section, and it names no internal tool or process | `grep -c '^## 2026-12-09 — the public surface is sized by its readers$' docs/DEPRECATIONS.md`; `SECTION \| grep -ciE 'sp-\|/sp\|skill\|agent\|claude'` | first prints 1, second prints 0 |
| AC2 | R5 | Each of the eleven removed names has a table row with a non-empty "use instead" cell | for each name, `SECTION \| grep -E '^\\\| \`<name>\` \\\| .+ \\\|'` | all eleven match |
| AC3 | R5 | Each of the seventeen moved or added names has a row that carries its new import path | for each of the seven, `SECTION \| grep -E '^\\\| \`<name>\` .*payload-plugin-translator/provider'`; for each of the ten, the same with `/runner` | all seventeen match |
| AC4 | R5 | Every changed shape of item 4 and the rights and component-path items is stated | for each token of: `sourceLang`, `sourceLng`, `jobsCollection`, `handle`, `RunnerCapabilities`, `EnqueueAssignment`, `AuthorisedWork`, `RequestScope`, `assertTaskRunnerContract`, `maxEntries`, `translateInBulk`, `publish`, `manageJobs`, `GuardedTarget`, `CacheProvider.server`, `import map`: `SECTION \| grep -c <token>` | every count is at least 1 |
| AC5 | R5 | What the section says is true of the code: the new imports resolve, the replacements compile, and each removed name resolves from no entry point | `bunx tsgo -p SCRATCH/tsconfig.json`; count the errors of `new-homes.ts` and the `TS2305`/`TS2724` errors of `removed-gone.ts` | 0 errors in `new-homes.ts`; 55 of 55 import attempts in `removed-gone.ts` error |
| AC6 | R5 | The claims the compiler cannot see, each with the file and line it rests on, are re-read before they are written: the `handle` requirement, the `RunnerCapabilities` defaults, the rights answered by `documentTranslation`, the startup refusal of a route Payload answers elsewhere, the `maxEntries` value | the tests that pin them pass: `bunx vitest run src/__tests__/public-surface src/__tests__/plugin.access.test.ts src/server/modules/plugin-config`; and a read of each cited line | 4 and 26 test files green, and each claim in the section has a `file:line` in the contract's evidence note, matching the code |
| AC7 | R5 | The three older entries point to the new ones and none of their text is lost | `git diff -U0 -- docs/DEPRECATIONS.md \| grep -c '^-[^-]'`; for each of the three entries, `grep -c 'Since 2026-12-09'` inside it | the first prints 0; each entry has exactly 1 |
| AC8 | R5 | Every link the change adds resolves to a heading in the same file, and there is at least one | `git diff -U0 -- docs/DEPRECATIONS.md \| grep '^+' \| grep -o '](#[^)]*)'`, each slug looked up in the headings of the file | at least 3 links, every one matches a heading slug |
| AC9 | — | Nothing else changes: not the README, not the source, not the other plans | `git diff --name-only -- . ':!docs/DEPRECATIONS.md'` and `git status --short` | the first is empty; the second lists `docs/DEPRECATIONS.md` and the untracked plan files only |

## Pre-flight

All run on the tree at `af9510da9`, before any edit.

- AC1: `grep -c` prints 0. **Change.**
- AC2: 11 of 11 missing (the section is empty). **Change.**
- AC3: 17 of 17 missing. **Change.**
- AC4: 14 of 14 tokens missing (16 with the two multi-word ones, same result). **Change.**
- AC5: `new-homes.ts` 0 errors; `removed-gone.ts` 55 of 55 attempts error (`TS2305`, `TS2724`). The
  other duplicate-identifier errors in that scratch file come from importing one name five times and are
  not counted. **Invariant** (the code is already as the section will say; the check keeps the text and
  the code in step).
- AC6: `bunx vitest run src/__tests__/public-surface` 4 files, 29 tests green;
  `bunx vitest run src/__tests__/plugin.access.test.ts src/server/modules/plugin-config` 26 files,
  384 tests green. **Invariant.** The line-by-line read is made when the section is written.
- AC7: `git diff` is empty, so the first count prints 0; the three pointer lines do not exist, so the
  second count prints 0 for each, which fails. **Change.**
- AC8: no added lines, so there are 0 links. **Change** (fails on "at least 3").
- AC9: `git diff --name-only -- . ':!docs/DEPRECATIONS.md'` is empty and `git status --short` is empty
  apart from this contract. **Invariant.**

`bunx ultracite check docs/DEPRECATIONS.md` finds no files: Markdown is outside the project's formatter
and linter, so no format criterion is listed.

## Risk notes

- **Risk: low. Size: small.** The change is one Markdown file with no behaviour, schema or dependency
  behind it; no unit owes callers a written contract; no escalation. Phase 3 has no red step for code:
  this is documentation only, and AC2 to AC4 and AC7 to AC8 are the red-first checks (all fail before the
  edit). The checks that can fail by being wrong, not missing, are AC5 and AC6, and they are cheap.
- **The wrong thing is an upgrade that fails quietly.** A moved name written with the wrong entry point,
  or a replacement that does not compile, is worse than no entry. AC5 is the guard, and it compiles every
  replacement the section offers.
- **The ledger is public.** The section carries decisions and effects only. The older entries' text is
  kept; only pointer lines are added.
- **A later change to the published set** is checked by the published-set test (G2) and the exports-map
  test (G5); neither checks the ledger. Writing a check that the ledger lists every name G2 sees
  changing was considered and not taken: a name's replacement is prose, and a test could only check that
  the name appears. Reconsider if the ledger falls behind again.

## Open questions

- [non-blocking] The design's build step says "one `DEPRECATIONS.md` entry". The contract writes one
  dated section with six entries (see Decisions). Recommended: as decided; if the owner wants one entry,
  the tables merge under one slug and AC1 to AC4 are unchanged.
- [non-blocking] The parent design's D9 (an empty `basePath` refused at startup) does not match the
  code, which refuses a route Payload's router answers elsewhere. Recommended: record what the code
  does, and amend the design's D9 text separately.
- [non-blocking] The pull request number is unknown. Recommended: the owner adds it to the section when
  the PR is opened.
- [non-blocking] The drafted entry for the rights move, in the narrow-context contract, says passing one
  object with all four keys to both places also works. The closing note of that contract qualifies it:
  it holds for a variable and not for an object literal with extra keys, which does not compile.
  Recommended: the ledger entry states the qualified form.
- [non-blocking] The bulk-panel task (`2026-12-09-the-bulk-panel-on-shared-parts.task.md`) proposes its
  own ledger entry and README row ("proposed, not applied"). It is a different change and not part of
  R5 here. Recommended: leave it to that task's owner; confirm so it is not lost.
- [non-blocking] README lines the public-surface and narrow-context steps made stale, listed as a
  proposal only, since the README is the owner's: line 198 (`sourceLang`, `targetLang` in the
  `systemPrompt` example), 219 (the `params` description), 223 (failures "as subclasses of
  `TranslationProviderError`"), 245 (the `jobsCollection` option row), 304 (`handle?` in the task
  shape), 336 (`FieldTranslationConfig`), 340 (`JsonSchemaObject`), 342 to 345 (names that moved to
  `./provider`; `TranslationProvenanceRecord`), 357 (`ProviderConfigurationError`), the Access control
  and quick-start examples (four-key `access`, `documentTranslation()` with no argument), and no rows
  for the `./provider`, `./runner` and `./module` entry points. Recommended: the owner rewrites these in
  the README rewrite.

## Decisions by the owner

The decisions the design records for D1 to D12 and groups 1 to 5 stand, and so do those of
`2026-12-09-the-narrow-module-context.design.md` that reach the ledger.

2026-12-09 — approved by the owner: build as written.

## Result

`docs/DEPRECATIONS.md` gains the section `## 2026-12-09 — the public surface is sized by its readers`
with seven entries (entry points and moved names; eleven removed names; the runner contract; three
shapes that keep a name; the rights move; two admin component paths; the route clash refusal) and a
dated pointer line under each of the three older entries. No older line was edited or removed.

| AC | Outcome | Evidence |
| --- | --- | --- |
| AC1 | met | heading count 1; forbidden-word count 0 |
| AC2 | met | 11 of 11 rows match |
| AC3 | met | 17 of 17 rows match |
| AC4 | met | all 16 tokens at least 1 |
| AC5 | met | `tsgo` over the scratch project: 0 errors in `new-homes.ts`; 55 of 55 removed-name imports error (`TS2305` 53, `TS2724` 2) |
| AC6 | met | 30 test files, 413 tests green; claims read against `RunnerCapabilities.ts:15-18`, `types.ts:57-60`, `lifecycle/types.ts:22-23`, `OpenAICallBudget.ts:8,14,33`, `documentTranslation.ts:22-31,44-47`, `plugin.ts:153-160`, `RouterDispatch.ts:40-61`, `testing/TaskRunner.invariants.ts:72-76` |
| AC7 | met | removed-line count 0; each of the three entries has exactly 1 pointer |
| AC8 | met | 7 added links, every slug matches a `###` heading |
| AC9 | met | nothing outside `docs/DEPRECATIONS.md` changed; untracked: this contract |

Decisions taken while writing, beyond the contract: the route-clash entry says what the code does
at start-up (refused for a collection in the config; logged and the route recorded as cut off for a
collection known only at init). A fact-check found two wordings wrong and both were corrected: the
`maxEntries` change cannot bind before `maxCharacters`, and the route clash reaches a default
`basePath` whose first segment is a collection slug, not only an empty one.

Left open: the README (R6, the owner's), see the last Open question; the PR number.
