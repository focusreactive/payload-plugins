Requirements: 2026-12-08-translation-quality-is-measured-on-demand.md

# Task contract — translation quality is measured on demand

Target: translator 1.0 (`major/translator`). Developer tooling: nothing changes for a host project.

## Task restatement

Add a measurement of how well models keep the inline marks of rich text, living in the package and
started only by its own command. A committed corpus of invented text (33 sentences × 3 formatting
shapes, 9 plain values with mark-like text, grouped as 9 documents) is translated through the
plugin's own pipeline with the built-in OpenAI request, judged by the plugin's own checks, and
reported as one table row per model × target language. Replies that failed or reordered marks are
saved, without the API key, in a form a test can replay through write-back with no model. The
command fails loudly without `OPENAI_API_KEY`, never runs in the regular suite or CI, and ships
nothing in the published package.

## What already exists

- platform: Bun 1.3.13 runs the package's TypeScript sources directly, `.js` specifiers included —
  a scratch script drove `translateContent` with a fake model and a Lexical document and printed the
  leaf verdicts (`malformed` for a dropped close mark, a plain mark-like title untouched).
  `node:util` `parseArgs` reads command-line flags; `console.table` prints a table. Nothing on the
  platform measures translation.
- installed: `openai` 4.x (devDependency) constructs the client, exactly as
  `apps/dev/src/lib/translator/devToggles.ts:29` does. No evaluation library is installed, and none
  is needed: the judging is the plugin's own.
- project: `translateContent` (`src/core/translation-pipeline/translateContent.ts`) with
  `translationLanguages()`, `everySelectableAddress` and the Lexical builders of
  `src/__tests__/translation-path/fixtures/` — the same set `containerMode.test.ts` drives;
  `createTranslationProvider` + `askOpenAI` (the built-in request); `checkSegments` /
  `decodeSegments` (the judging), reached through the pipeline's leaf verdicts; `canEncodeSegments`
  (the plugin's definition of "looks like a mark"). No corpus, runner or saved-reply format exists
  (`git log --all` over corpus/measure names: nothing for the translator).
- verdict: reuse the whole pipeline and provider as they are; new code is only the corpus, the
  tally, the saved-reply file, the argument and key handling, and the entry script.

## Decisions

- **D1 — The corpus travels as Lexical documents through `translateContent`.** Lost: sending
  `TranslationInput` segments straight to the provider, as on 2026-10-30 — the request reaching the
  model is the same, but a saved reply could then not replay through write-back (R7) without
  hand-made trees. Constraint: R7; the scratch run above showed the pipeline runs outside vitest.
- **D2 — Each paragraph is its own rich-text field** (`p1`…`p11`), plus one `text` field for the
  plain value; the document is still sent in one call (`callPolicy: { mode: "single" }`). Lost: one
  rich-text field holding 11 paragraphs — the pipeline reports one leaf per field, so per-paragraph
  verdicts would have to be inferred from a field's list of failures. Constraint: `LeafOutcome` in
  `src/core/translation-pipeline/types/Pipeline.ts` is per field.
- **D3 — The three formatting shapes** (the 2026-10-30 shapes were not recorded). Each sentence is
  stored as `lead`, `focus`, `tail`, which join into the sentence; (a) bold `focus` inside —
  3 segments; (b) a link over `focus` + `tail` at the end — 2 segments; (c) italic `lead`, a line
  break, bold `focus`, plain `tail` — 4 segments, the one shape with a text-free `<n/>` mark. Lost:
  an inline block for the text-free mark — it needs an embeds configuration, and a line break yields
  the same `<n/>` segment (`collectInlineFragments.ts`, a child with no text leaves becomes
  `text: null`). Constraint: R5's 2–4 segments.
- **D4 — A plain value is "untouched" when the mark-like tokens of the answer equal the source's, in
  order**, matched by the plugin's own `MARK_TOKEN` through a new `markTokensOf(value)` exported
  from `src/translation-providers/shared/wire/inlineMarks.ts`; the `wire/` barrel does not re-export
  it. `MARK_TOKEN` itself stays private: it carries the `g` flag, so an exported regex would share its
  `lastIndex` with every importer, and one `.test()` call elsewhere would make the shipped
  `decodeSegments` skip marks (amended 2026-12-08, after the build exported the regex).
  Lost: listing each plain value's tokens in the corpus — a second definition of "mark-like" that can
  disagree with the plugin's, and a token left off the list goes unmeasured. Lost: comparing the
  whole value — the surrounding words are translated, so every value would count as altered.
- **D5 — The files live in `src/__tests__/translation-quality/`.** The build ignores `__tests__`
  (`build:swc --ignore '**/__tests__/**'`, `tsconfig.json` exclude), `check-types` includes all of
  `src/` (`tsconfig.check.json`), lint covers it, and vitest collects only `*.test.ts`, so the
  runner is excluded from the suite by name while its unit tests (`*.test.ts` beside it) run there.
  Lost: a top-level `eval/` folder — `tsconfig.check.json` would need a new include and a `rootDir`
  override (the base sets `rootDir: ./src`), and the size-ceiling test a second scan. Lost:
  `*.eval.ts` under `src/` outside `__tests__` — compiled into `dist/` and published (R15).
  Consequence: like all test code, these files are outside the 80-statement / 8-function test's
  scan (it skips `__tests__`); they are still split by subject.
- **D6 — A plain Bun script is the runner** (`eval:translation` → `bun
  src/__tests__/translation-quality/measure.ts`). Lost: a separate vitest config — with no
  threshold there is nothing to assert, and an expected model failure would read as a broken suite.
- **D7 — The key comes only from the process environment.** It is checked before the `openai`
  module is loaded or any document is built; the message names `OPENAI_API_KEY` and shows
  `bun --env-file=<path> run eval:translation`. Lost: reading `apps/dev/.env` implicitly — the run
  would start because a key happens to sit nearby, which R1 rules out.
- **D8 — Every string written to the report or a saved file passes one redaction** that replaces the
  key's value with `[redacted]`. Constraint: R8; OpenAI's own messages for a bad key quote part of
  it.
- **D9 — Calls run one at a time, client built as in `apps/dev` (60 s timeout, the SDK's own
  transport retries), no retry by the runner.** A thrown call counts the document's 11 paragraphs and
  1 plain value under `call failed` and the run goes on (R14). Lost: retrying a failed call —
  it would hide the very failures being measured.
- **D10 — The table is `console.table`** with columns: model, language, paragraphs usable / total,
  `missing-segment`, `repeated-segment`, `unknown-segment`, `malformed`, `no-text`, `other` (any
  other leaf failure code, such as `not-answered` or `wrong-kind`), `call failed`, plain untouched /
  total. The command exits 0 whenever the run completes, whatever the counts (R11).
- **D11 — Flags are read with `parseArgs`:** `--models=a,b` and `--languages=x,y`, defaults
  `gpt-5.4-mini,gpt-4o-mini` and `fr,de,ja`. No `--repeat`: repeated passes are repeated runs of the
  command, so the flag would be code for a need the command already meets.
- **D12 — Saved replies go to `packages/payload-plugin-translator/.translation-quality/`**, one JSON
  file per run, the folder git-ignored. A document is saved when any of its values failed, its call
  failed, or a marked answer came back with its marks in a different order (read with
  `decodeSegments`), since that exercises the reorder path of write-back. A saved entry holds the
  model, the language, the corpus document number, the verdict per field, and either the raw reply
  text or the redacted error message — a union, never two optional fields. A developer copies a
  chosen entry into a committed fixture by hand.

### Placement

`src/__tests__/translation-quality/`: the corpus (data + the three shape builders), the tally of
leaf outcomes into rows, the saved-reply file (write, read, replay as an `AskModel`), arguments and
key handling, the entry script `measure.ts`, and their `*.test.ts`. Types used across these files go
to `*.types.ts` beside them. One line changes in `src/` outside it (D4). `package.json` gains the
script; the root `.gitignore` gains the output folder.

### New surface

- No new abstraction in shipped code. The only shipped change is the function `markTokensOf` in
  `inlineMarks.ts` (D4), not re-exported by any barrel.
- Shape check: no trigger fired. The saved entry's reply-or-error is a union (D12), not optional
  fields; the tally row is internal to the eval.

### Written contract

The saved-reply file: a later regression test reads it, and nothing in its type states that
replaying an entry through `createTranslationProvider` + `translateContent` over the same corpus
document reproduces the recorded verdicts. AC8 states and checks it.

### Escalate

No. A local tool over existing seams (`AskModel`, `translateContent`, the pipeline's leaf verdicts);
no contract, data model or published API changes.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R10 | The regular suite never runs the entry script and never constructs a model client: `vitest.config.ts` is unchanged, `vitest list` names no `measure.ts`, and no `*.test.ts` imports `measure.ts` or the module that constructs the OpenAI client. | `git diff --exit-code vitest.config.ts`; `bunx vitest list --filesOnly \| grep -c measure`; grep of `*.test.ts` imports | diff empty, count 0, grep empty |
| AC2 | R1 | `package.json` has the `eval:translation` script; no file under `.github/workflows/` and no task in `turbo.json` names it or the folder. | `grep -c ':translation"' package.json`; `grep -rn 'translation-quality\|:translation' ../../turbo.json ../../.github/workflows/` | count 1; grep finds nothing |
| AC3 | R2 | Given `OPENAI_API_KEY` unset, when the command runs, then it exits non-zero, prints a message naming `OPENAI_API_KEY`, prints no table and makes no network call. | `env -u OPENAI_API_KEY bun run eval:translation`; a unit test of the key check that fails if the client factory is called | exit ≠ 0, stderr names the variable, no table; the unit test is green |
| AC4 | R3, R14 | Given a replaying model whose canned replies produce one each of `missing-segment`, `repeated-segment`, `unknown-segment`, `malformed`, `no-text`, one untouched and one altered plain value, and one call that throws, the rows' counts match exactly and the rows of the other model × language pairs still appear. | `bunx vitest run src/__tests__/translation-quality` (tally test) | exit 0, the case runs |
| AC5 | R3, R11 | A live run prints one row per model × language with the columns of D10 and exits 0 whatever the failure share. | Live run with a key: `bun --env-file=<path> run eval:translation`; output and exit code recorded in this file | 6 rows, every column present, exit 0 |
| AC6 | R4, R5 | The committed corpus holds 33 distinct sentences, each in 3 shapes; 99 paragraphs, each sent as 2–4 segments; 9 plain values, each one the plugin calls mark-like (`canEncodeSegments` false); 9 documents of 11 paragraphs and 1 plain value. Segment counts are read off the request the pipeline builds, not off the builders. | `bunx vitest run src/__tests__/translation-quality` (corpus test) | exit 0, the case runs |
| AC7 | R6 | The runner builds its provider with `createTranslationProvider` over `askOpenAI`, sends through `translateContent`, and judges only by the pipeline's leaf verdicts, `decodeSegments` and `markTokensOf` imported from `src`; it holds no copy of `checkSegments`, `decodeSegments` or the mark pattern. | grep of the folder's imports; grep for a regex literal containing `\d+` and for `ok: false` outside tests | the three imports are present; no regex literal or check logic of its own |
| AC8 | R7 | A reply saved from a failed value, read back from its file and replayed through a replaying `AskModel`, reaches the same per-field verdicts as the run that saved it, with no client constructed. | `bunx vitest run src/__tests__/translation-quality` (replay test: save → read → replay) | exit 0, the case runs |
| AC9 | R8 | After a live run the key's value occurs in neither the printed report nor any saved file; an error message containing the key is written with `[redacted]` in its place. | `grep -rF "$OPENAI_API_KEY"` over the run's output and `.translation-quality/` after AC5's run; unit test of the redaction with a fake key | grep finds nothing; unit test green |
| AC10 | R9 | With no flags the run uses `gpt-5.4-mini`, `gpt-4o-mini` × `fr`, `de`, `ja`; with `--models` / `--languages` only the given ones. | `bunx vitest run src/__tests__/translation-quality` (arguments test); live run with `--models=gpt-4o-mini --languages=fr` | test green; the live run prints exactly one row |
| AC11 | R15 | After the build, `dist/` holds no file from `translation-quality`, and the packed tarball lists none. | `bun run build`; `find dist -path '*translation-quality*' \| wc -l`; `npm pack --dry-run 2>&1 \| grep -c translation-quality` | both 0 |
| AC12 | R16 | The new files are type-checked and linted: a deliberate type error in one fails `bun run check-types`, a deliberate lint error fails `bun run lint`; reverted, both pass. | the two commands with the deliberate errors, then reverted | non-zero with the error, 0 after revert |
| AC13 | — | Nothing else broke: the package's suite, type-check and lint pass. | `bun run test`, `bun run check-types`, `bun run lint` in the package | each exits 0 |

## Pre-flight

Run on the untouched tree, 2026-12-08.

- AC1 · `bunx vitest list --filesOnly \| grep -c translation-quality` → 0; `vitest.config.ts`
  include is `src/**/*.test.ts(x)` · invariant, passes now.
- AC2 · `grep -c ':translation"' package.json` → 0 · change, fails now. Workflows/turbo grep → nothing
  · invariant, passes now.
- AC3 · `env -u OPENAI_API_KEY bun run eval:translation` → `Script not found`, exit 1, no mention of
  the variable · change, fails now.
- AC4, AC6, AC8, AC10 (unit part) · `bunx vitest run src/__tests__/translation-quality` → no test
  files found · change, fails now.
- AC5 · needs a key and spends money; not run before implementation · starts not-verified.
- AC7 · the folder does not exist · change, fails now.
- AC9 · the live part depends on AC5 · starts not-verified; the unit part fails now (no test).
- AC11 · `bun run build` exit 0; `find dist -path '*__tests__*'` → 0; `npm pack --dry-run` lists
  no `__tests__` file (1059 files) · invariant, passes now.
- AC12 · `bun run check-types` exit 0; `bun run lint` exit 0 (189 warnings, 0 errors) · baseline
  passes; the deliberate-error half needs the new files · change, fails now.
- AC13 · `check-types` and `lint` as above, exit 0 · invariant, passes now.

## Risk notes

- Risk: low. One small shipped function is added (`markTokensOf`, D4); everything else is new tooling outside the
  build. The boundary it could break is publishing, which AC11 checks.
- The OpenAI SDK's own transport retries (rate limits, server errors) stay on, as in `apps/dev`; they
  do not touch reply content, so they do not hide the failures being measured.
- Results compare only while the corpus and the three shape builders stay fixed. A change to either
  starts a new series and is dated in the plan that records the numbers.
- `gpt-4o-mini` may be withdrawn; a model the key cannot reach fails each call as
  `ProviderConfigurationError` ("model-unavailable"), counted under `call failed`, not fatal.
- The files under `__tests__` are outside the size-ceiling test (D5); keeping each one small rests on
  review.
- A live run takes minutes and costs money; nothing starts it implicitly (AC1, AC2).

## Found while building

- **A flag that names nothing.** `--models=` or `--languages=` with no item left after trimming
  measured nothing, printed an empty table and exited 0. It now fails, naming the flag, exit 1. The
  defaults are not used instead: a mistyped command would then start a paid run of every pair.
- **D7, tightened.** Bun loads a `.env` from the working folder on its own (checked on Bun 1.3.13), so
  a key file dropped into the package would have started a paid run with no flag. The script runs
  `bun --no-env-file …`; a key given with `bun --env-file=<path> run eval:translation` still reaches
  it. Checked: a `.env` holding `OPENAI_API_KEY` in the package, the variable unset in the shell →
  the command refuses, exit 1.
- **D12, the saved error.** The pipeline wraps a thrown call error and keeps the original on `cause`,
  so the saved message is the chain of messages along `cause`, outermost first; the outer message
  alone (`[translator:service-unreachable] …`) does not say what failed.
- **D12, a reply that does not parse.** When the model answered but the answer could not be read
  (not JSON, no requested key), the call throws after the reply exists. The entry then saves the raw
  reply, and every field's verdict is `call-failed`; replaying it throws the same way. So `call
  failed` counts both transport failures and replies that could not be read at all — the saved file
  tells them apart by the answer's kind (`error` or `reply`).
- **D12, reading a saved file.** An answer is exactly one of the two kinds: an entry whose answer
  carries both a reply and an error message is rejected when read, not trimmed.

## Measurement — 2026-12-08

The first run of the committed corpus, through the built-in OpenAI request. Defaults:
`bun --env-file=<key file> run eval:translation`, exit 0, 4 min 55 s.

| model | language | paragraphs usable | missing-segment | repeated-segment | unknown-segment | malformed | no-text | other | call failed | plain untouched |
|---|---|---|---|---|---|---|---|---|---|---|
| gpt-5.4-mini | fr | 99/99 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9/9 |
| gpt-5.4-mini | de | 99/99 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9/9 |
| gpt-5.4-mini | ja | 99/99 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9/9 |
| gpt-4o-mini | fr | 99/99 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9/9 |
| gpt-4o-mini | de | 99/99 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9/9 |
| gpt-4o-mini | ja | 96/99 | 0 | 0 | 1 | 2 | 0 | 0 | 0 | 9/9 |

Three documents were saved, all `gpt-4o-mini` × `ja`: document 1 (`p10` malformed), document 5 (`p3`
unknown-segment), document 8 (`p1` malformed). Each, read back and replayed with no model, reached the
same verdicts. No answer came back with its marks reordered.

`--models=gpt-4o-mini --languages=fr`: exit 0, one row — `gpt-4o-mini | fr | 99/99 | 0 | 0 | 0 | 0 |
0 | 0 | 0 | 9/9`; nothing saved.

After both runs, the key's value occurs in neither printed output nor any saved file.

## Open questions

None open.

## Decisions by the owner

2026-12-08 — approved by the owner: build as written.

2026-12-08 — the four non-blocking questions take their recommended answers: the size-ceiling test
stays off for the eval files, as for all test code (D5); `--repeat` is dropped (D11); the three shapes
of D3 start the new fixed series; saved replies go to `.translation-quality/` in the package (D12).
