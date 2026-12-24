# Task definition — translation quality is measured on demand

Source: 2026-12-08-translation-quality-is-measured-on-demand.source.local.md

Target: translator 1.0 (`major/translator`). Kind: developer tooling — no change to what the plugin
does for a host project.

## Problem statement

How well models keep the inline marks of rich text has been measured twice, and both times the corpus
and the script were lost, so every measurement had to be rebuilt from nothing and none could be
repeated against an earlier one (`2026-10-30-segments-on-the-port.task.md`, "Measurement —
2026-10-30"). The package needs a measurement that lives in the repository: a committed, invented
corpus of the same shape as the 2026-10-30 one, sent through the built-in OpenAI provider's real
request and judged by the plugin's own segment check, started only by its own command, printing a
table per model and language, and keeping the replies that failed so they can become model-free
regression tests. It must never run in the regular suite or in CI, because a developer's key sits
next to the code and a model call costs money and fails on noise about 0.45% of paragraphs.

## Parsing summary

- Source: prose requirements with decisions already settled with the owner (2026-12-08).
- Stakeholder: the package owner — wants a repeatable number before setting a failure-share threshold.
- Explicit: own command, loud failure without a key, table only, committed invented corpus of a fixed
  shape, the real provider request, the plugin's own check, saved failed replies, key never written,
  configurable models and languages.
- Implicit: the eval must not ship in the published package; it must be type-checked and linted.
- Constraints: never in CI, never triggered by the key's presence, no threshold yet.
- Open by the owner's choice: whether a deterministic "tree keeps its shape" test exists — finding
  recorded below.
- No contradictions.

## Requirements

- R1 (in) The measurement starts only by its own package command (`eval:translation` or similar),
  locally; it is never started by the presence of a key and never by CI.
- R2 (in) Started without `OPENAI_API_KEY`, the command exits with a non-zero code and a message that
  names the missing variable; it never skips silently and never prints an empty table.
- R3 (in) The output is a table, one row per model × target language: paragraphs usable / total,
  failures by the plugin's segment-check reasons (`missing-segment`, `repeated-segment`,
  `unknown-segment`, `malformed`, `no-text`), and plain values with mark-like text left untouched /
  total.
- R4 (in) The corpus is committed to the repository.
- R5 (in) The corpus is invented text only, never client content, and has the 2026-10-30 shape: 33
  sentences × 3 formatting shapes = 99 paragraphs of 2–4 segments, plus 9 plain values holding
  mark-like text, grouped as 9 documents of 11 paragraphs and 1 plain value each.
- R6 (in) Each document goes through the built-in OpenAI provider's real request — sections, schema,
  reply parsing (`createTranslationProvider` over `askOpenAI`) — and each answer is judged by the
  plugin's own check (`checkSegments`, `decodeSegments`), not by a copy of it.
- R7 (in) Replies that failed or were otherwise unusual are saved to a file in a form a test can
  replay through rich-text write-back without calling a model.
- R8 (in) The API key never appears in the printed report or in any saved reply.
- R9 (in) Defaults are models `gpt-5.4-mini` and `gpt-4o-mini` and target languages `fr`, `de`, `ja`;
  both lists can be changed per run.
- R10 (in) The regular suite (`bun run test`, `turbo run test`) collects no eval file and never calls
  a model.
- R11 (out) A pass/fail threshold on the failure share — set later, after several runs show the spread.
- R12 (out) Scoring the meaning of a translation with a second model.
- R13 (out) Building a deterministic "the rich-text tree keeps its shape" test in this task — the
  finding is recorded under "Shape-preservation test — finding".
- R14 (in) [inferred] rests on: whole-call and per-value failures outside the five reasons exist. A failure outside the five segment reasons is counted in its own column, not
  dropped, and does not stop the other model × language runs. Evidence:
  `parseAndValidateReply.ts` throws `UnparseableReplyError` / `KeySetMismatchError` for a whole
  document, `askOpenAI.ts` throws on a refused call, and `Translation.stage.ts` settles
  `not-answered` / `wrong-kind` per value, none of which the five listed reasons cover.
- R15 (in) [inferred] rests on: the build compiles everything under `src/` but tests. No eval file and no corpus file reaches `dist/` or the published package.
  Evidence: `build:swc` ignores only `*.test.ts`, `__tests__/`, `__mocks__/` under `src/`,
  `tsconfig.json` (used by `build:types`) includes `src/**/*` minus the same, and `package.json`
  `files` ships `dist`.
- R16 (in) [inferred] rests on: the repo rule that test code is type-checked too. The eval code is type-checked by `check-types` and linted by `lint` like the
  rest of the package. Evidence: `tsconfig.check.json` includes only `src/**/*`, and the repo's
  rule that test code is type-checked (vitest strips types without checking).

### Non-functional scan

- Performance — N/A: 2 models × 3 languages × 9 calls = 54 calls per run, minutes at most.
- Security / access control — relevant: the key is read from the environment and must not be written
  anywhere (R8); outbound calls go only to OpenAI from a developer's machine; nothing runs in the
  plugin at runtime.
- Accessibility — N/A: no UI.
- i18n / localization — relevant: Japanese has no spaces between words, which is where edge-whitespace
  restoration and mark placement differ (the one 2026-10-30 `missing-segment` was `ja`).
- Observability — relevant: the table and the saved replies are the whole output.

## Codebase map

Package: `packages/payload-plugin-translator` (paths below are relative to it).

- **The request to send** — `src/translation-providers/shared/AskModel.provider.ts`
  (`createTranslationProvider`: `toSections` → `buildSystemPrompt` + `inlineMarksInstruction` →
  `buildResponseSchema` → `askModel` → `parseAndValidateReply` → `fromSections`).
  `src/translation-providers/openai/askOpenAI.ts` (`askOpenAI({ client, params, structuredOutput })`
  over an OpenAI client the caller constructs). The `AskModel` seam returns the reply as **raw text**:
  wrapping it is where a reply can be saved, and a replaying `AskModel` that returns saved text is
  where a saved reply re-enters with no network.
- **The wire format** — `src/translation-providers/shared/wire/sections.ts` (`marked` / `plain`
  sections; a paragraph whose text looks like a mark travels as plain pieces),
  `src/translation-providers/shared/wire/inlineMarks.ts` (`encodeSegments`, `decodeSegments` →
  `malformed`, `canEncodeSegments`, the measured instruction whose doc comment points at the
  2026-10-30 measurement).
- **The check** — `src/core/kernel/lexical/checkSegments.ts` (`missing-segment`, `unknown-segment`,
  `repeated-segment`, `no-text`; edge-whitespace restored only on a same-shape answer). Called by
  `src/core/translation-pipeline/stages/translation/Translation.stage.ts:66` (`settleTarget`, which
  also settles `not-answered` and `wrong-kind`) and
  `src/languages/payload-lexical/PayloadLexical.language.ts:130`.
- **The whole pipeline entry** — `src/core/translation-pipeline/translateContent.ts`, driven with a
  real provider and Lexical fixtures by `src/__tests__/translation-path/containerMode.test.ts` and
  `segmentsOnThePort.test.ts`; Lexical builders in `src/__tests__/translation-path/fixtures/lexical.js`.
- **Whole-document failures** — `src/translation-providers/shared/parseAndValidateReply.ts`
  (`UnparseableReplyError`, `KeySetMismatchError`), `NoContentError` in `AskModel.provider.ts` and
  `askOpenAI.ts`, `ProviderConfigurationError` for model-access and schema rejections.
- **How the key is used today** — `apps/dev/src/lib/translator/devToggles.ts:29`
  (`new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 60_000 })`, model `gpt-5.4-mini`);
  `apps/dev/src/integration/contract/matrix.ts:155` deletes the key before integration tests.
- **Test and build configuration** — `vitest.config.ts` includes only `src/**/*.test.ts(x)`;
  `package.json` scripts `test` = `vitest run`, `build:swc` ignores `*.test.ts`, `__tests__`,
  `__mocks__`; `tsconfig.json` / `tsconfig.check.json` include `src/**/*`; `openai` `^4.50.0` is
  already a devDependency.
- **CI** — `.github/workflows/ci.yml` runs `turbo run test --filter='./packages/*'` and `bun run test`;
  `turbo.json` has no task beyond `build`, `lint`, `test`, `check-types`, `dev`, so a new package
  script is never reached by CI unless a workflow names it.
- **Ignore rules** — root `.gitignore` already ignores `*.local.md`; nothing ignores an eval output
  folder yet.
- **Package rules that bind the new files** — the 80-statement / 8-function ceilings
  (`src/__tests__/a-file-stays-small-enough-to-read.test.ts`, scans `src/`), types apart from code
  (`*.types.ts`), role-named folders, nothing new in `src/index.ts`.

### Prior art

- `docs/plans/2026-10-30-segments-on-the-port.task.md`, "Measurement — 2026-10-30": the corpus shape,
  the five-row result table, the 0.45% rate, the A/B decision. The corpus and script from that
  measurement and from 2026-09-09 are not in the repository.
- `git log --all` over `*corpus*`, `*eval*`, `*measure*`: nothing for the translator (hits are the
  guard's request corpus in `apps/dev`, unrelated).

### Shape-preservation test — finding

No general test asserts "after translation the rich-text tree has the same nodes, formats, links and
inline blocks, and only text changed".

- `src/languages/payload-lexical/__tests__/PayloadLexical.differential.test.ts` compares the
  language's collected texts, addresses and written document against a **recorded baseline** of the
  pipeline it replaced. It guards that the rewrite did not drift, not the invariant itself.
- Write-back is covered by examples: `containerMode.test.ts` (a link moves with its word on reorder,
  formatting stays with its piece, a fallen-back paragraph keeps its link, a segment that came back
  empty drops its node), `segmentsOnThePort.test.ts` (each piece keeps its `format`),
  `PayloadLexical.embeddedBlock.test.ts` (blocks inside rich text).
- The invariant as stated is not quite the designed behaviour: container mode legitimately reorders
  nodes and drops a node whose segment came back empty. The true invariant is "every non-text node and
  every format survives, in any order, except the node of an emptied segment".

Not clearly cheap (it needs a tree generator and a reorder-aware comparison), so it is not planned
here (R13). The saved replies of R7 give realistic, model-produced cases for the example tests in the
meantime.

### Size check

One task: a corpus file, a runner, a report, a replay path and one package script. No split.

## External dependencies

| System | Capability needed | Evidence |
|---|---|---|
| OpenAI Chat Completions | `response_format: json_schema` (strict) on `gpt-5.4-mini` and `gpt-4o-mini` | `src/translation-providers/openai/askOpenAI.ts` sends it; the 2026-10-30 measurement ran this request on both models (table in `2026-10-30-segments-on-the-port.task.md`) |
| `openai` SDK | a client object accepted as `OpenAIClientShape` | `package.json` devDependency `openai ^4.50.0`; `apps/dev/src/lib/translator/devToggles.ts:29` constructs one the same way |

## Acceptance criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R10 | `bun run test` and `bunx turbo run test --filter=@focus-reactive/payload-plugin-translator` list no eval file and the regular `vitest.config.ts` include is unchanged. | Command: `bunx vitest list` output grepped for the eval suffix |
| AC2 | R1 | `package.json` has the eval script; no workflow under `.github/workflows/` and no task in `turbo.json` names it. | Command: grep over `package.json`, `turbo.json`, `.github/workflows/` |
| AC3 | R2 | Given `OPENAI_API_KEY` unset, when the eval command runs, then it exits non-zero, prints a message naming `OPENAI_API_KEY`, makes no network call and prints no table. | Manual run with the variable unset, exit code checked; unit test of the start-up guard |
| AC4 | R3, R14 | Given a replaying model that returns canned replies producing one each of `missing-segment`, `repeated-segment`, `unknown-segment`, `malformed`, `no-text`, an untouched and an altered plain value, and one whole call that throws, the table's counts match exactly and the other rows still appear. | Unit test in the regular suite (no model) |
| AC5 | R3, R11 | A live run prints one row per model × language with the columns of R3 and exits 0 whatever the failure share. | Manual live run, output and exit code recorded in the task |
| AC6 | R4, R5 | The committed corpus holds 33 distinct sentences, each in 3 shapes; 99 paragraphs each of 2–4 segments; 9 plain values each containing mark-like text; grouped as 9 documents of 11 paragraphs and 1 plain value. | Unit test over the corpus file in the regular suite |
| AC7 | R6 | The eval builds its provider with `createTranslationProvider` over `askOpenAI`, and judges answers with the plugin's `checkSegments` / `decodeSegments` imported from `src`, with no re-implementation of either. | Code review; grep of the eval's imports |
| AC8 | R7 | A saved reply from a failed value replays through the write-back path with a replaying model, reaches the same verdict as the live run, and makes no network call. | Unit test in the regular suite over one saved reply |
| AC9 | R8 | After a live run, the key's value occurs in neither the printed report nor any saved reply; an error message carrying the key is written with the key removed. | Manual: grep of outputs for the key after a live run; unit test of the removal on a message containing a fake key |
| AC10 | R9 | With no arguments the run uses `gpt-5.4-mini`, `gpt-4o-mini` × `fr`, `de`, `ja`; with the documented override it uses only the given models and languages. | Unit test of argument reading; manual live run with an override |
| AC11 | R15 | After `bun run build`, `dist/` holds no eval or corpus file, and `npm pack --dry-run` lists none. | Command output |
| AC12 | R16 | A deliberate type error in an eval file fails `bun run check-types`; a lint violation in it fails `bun run lint`. | Command, then revert |

## Open questions

1. **At which level the corpus is sent** *[non-blocking]* — straight to the provider as
   `TranslationInput` segments (as on 2026-10-30), or as Lexical paragraphs through `translateContent`
   so the real walk builds the request. Recommended: store paragraphs as Lexical nodes and let the
   plugin's own walk build the input — the same request reaches the model, and a saved reply then
   replays through write-back (R7) with no second corpus. Matters because: a segments-only corpus
   cannot feed a write-back test without hand-made trees.
2. **How the key reaches the run** *[non-blocking]* — recommended: from the process environment only
   (`export` or `bun --env-file <path>`), named in the R2 message; never read `apps/dev/.env`
   implicitly. Matters because: reading another app's file silently is the "triggered by a key nearby"
   behaviour the owner ruled out.
3. **Where saved replies go** *[non-blocking]* — recommended: a git-ignored output folder in the
   package; a developer copies a chosen one into a committed fixture by hand. Matters because: a run
   that writes into tracked files dirties the tree on every run.
4. **Which replies count as unusual** *[non-blocking]* — recommended: every failed value and failed
   call, plus answers that passed but reordered the marks (`keptRequestShape` false), since those
   exercise the reorder write-back path. Matters because: saving every reply buries the interesting
   ones; saving only failures misses the reorder cases write-back must handle.
5. **What "plain value left untouched" means** *[non-blocking]* — recommended: the sequence of
   mark-like tokens (the `MARK_TOKEN` pattern) in the answer equals the source's. Matters because: the
   surrounding words are translated, so comparing the whole value would count every value as altered.
6. **The three formatting shapes** *[non-blocking]* — the 2026-10-30 shapes were lost. Recommended:
   (a) one bold word inside the sentence — 3 segments; (b) a link at the end — 2 segments; (c) italic
   text plus an inline block placeholder (a segment with no text) — 4 segments. Matters because: the
   placeholder shape is the only one that exercises `<n/>` marks.
7. **Repeats** *[non-blocking]* — recommended: an optional repeat count (default 1), each pass its own
   rows or summed with the pass count shown. Matters because: the owner wants 3–4 runs to see the
   spread before setting a threshold.
8. **Call failures and retries** *[non-blocking]* — recommended: calls one at a time per model ×
   language with the SDK timeout used in `apps/dev` (60 s), no retry, a failed call counted under R14.
   Matters because: a retry hides the very noise being measured.
9. **Runner** *[non-blocking]* — the owner allowed a separate vitest config or a plain script.
   Recommended: a plain `bun` script; with no threshold there is nothing to assert, and test semantics
   would make an expected failure look like a broken suite.
10. **Where the eval files live** *[non-blocking]* — they must stay out of the build (R15) yet inside
    type-check and lint (R16). Recommended: a top-level `eval/` folder in the package, added to
    `tsconfig.check.json`'s include and covered by the size-ceiling test's scan or its own. Matters
    because: an `*.eval.ts` file under `src/` outside `__tests__/` would be compiled into `dist/` and
    published.

Restate check:

- "Paragraph usable" — the stage would write it: the answer decoded, passed `checkSegments`, and was
  not `not-answered` / `wrong-kind`. Confirmed from `Translation.stage.ts`.
- "Plain value untouched" — see question 5; not stated in the 2026-10-30 section, so recommended.
- "Unusual reply" — see question 4; not defined in the input.

## Risks and constraints

- The eval must not be published: anything under `src/` outside the build's ignore patterns ships.
- The 80-statement / 8-function ceiling and "types apart from code" apply to the new files.
- `src/index.ts` gains nothing: the eval imports internals by path.
- A live run costs money and takes minutes; nothing may call it implicitly.
- Results are comparable only while the corpus stays fixed; changing it starts a new series and should
  be dated in the plan that records the numbers.
- Model names age: `gpt-4o-mini` may be withdrawn; a model the key cannot reach surfaces as
  `ProviderConfigurationError` ("model-unavailable") and is counted, not fatal (R14).

## Readiness

- Unresolved `[blocking]` questions: 0.
- IN requirements without an acceptance criterion: 0.
- Soft spots: the corpus level (question 1) and the eval location (question 10) shape the file layout;
  both have a recommended answer the next step can adopt.

## Suggested next step

Ready for `/sp-task`. Structure only — no architecture vector applies: the work adds a local tool
over existing seams (`AskModel`, `checkSegments`, `translateContent`) and changes no contract.

Next: sp-task
