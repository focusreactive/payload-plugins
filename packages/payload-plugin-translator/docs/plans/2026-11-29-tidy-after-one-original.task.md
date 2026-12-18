# Tidy after one original — stale comments, test names and records

## Requirements / Task restatement

The next major removed strategies, the source choice, the server stub, translation "levels" and the
inline-marks flag. Comments, test names, `docs/DEPRECATIONS.md` and the package `CLAUDE.md` still
describe some of them as current. Bring them in line with the code, changing no behaviour.

- R1 Code comments and test names/comments stop describing removed concepts as current.
- R2 `docs/DEPRECATIONS.md` says what is true: statuses match the code, every PR number is filled
  in, and the legend defines every status it uses.
- R3 The package `CLAUDE.md` cites only files and folders that exist.
- R4 Nothing the plugin does changes.

Out of scope: the single-field translation (`translate-field`, `translate-field-control`), which is to
be reworked on its own; `docs/plans/**`, which are records of their time; the README, a separate step;
the wording of the "No criterion answers to" error and the second exclusion of the original in
`buildAutoTranslateTasks`.

## What already exists — platform · installed · project · verdict

No search: nothing new is built. A sweep of the package listed each stale place with the fact from
the code that contradicts it; every entry below was re-checked against the tree before planning.

## Decisions

- **D1 `source-semantics.int.test.ts` keeps `fallback: true`; only its false comment goes.** Lost:
  dropping the flag as testing nothing — it costs nothing, and a host with fallbacks on is the one
  where a plugin read that started falling back would show up.
- **D2 Tests are renamed or have a stale fixture key removed; no assertion changes.** Lost: rewriting
  the cases around the current concepts — that is new coverage, not a tidy-up.
- **D3 The missing PR numbers are taken from history**: the merge that first carried each entry
  (#18, #177, #254, #271). Lost: deleting the placeholders — the PR is the reader's way to the change.
- **D4 The legend gains `added` and `changed`, and the three entries marked `live (added)` /
  `live (changed)` use them plainly.** Lost: keeping `live` — the legend defines it as an annotated
  fallback, which new and changed surface is not.
- **D6 A ledger statement the code has made untrue is struck with a dated note when it was true
  of its time, and rewritten when it describes the present.** Every entry was checked against the
  code, not against the ledger. Lost: rewriting history in place — the ledger's own precedent
  strikes rather than deletes, so a reader who acted on a statement can see what changed.
- **D5 The `skip_existing` entry becomes `removed`, superseded by the removal of the strategy.** Its
  promise of per-field control now points at the field picker that shipped.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | The stale phrases are gone from src and the integration specs | `grep -rnF` for the 13 phrases listed in Pre-flight over `src` and `apps/dev/src/integration/translator` | 0 lines |
| AC2 | R2 | No placeholder PR, no stub claim, no `live` status on the `skip_existing` entry; the legend defines `added` and `changed` | `grep -cE "#TBD\|PR pending\|Not served yet\|^\*\*Status:\*\* live · \*\*Removal target:\*\* next major \(this one\)" docs/DEPRECATIONS.md` · `grep -c` for the two legend lines | first 0; second 2 |
| AC3 | R3 | `CLAUDE.md` names no missing file and counts `sync-runner/` right | `grep -cE "TranslationMutator\|computeSourceFingerprint\|Provenance\.service\.ts\|Overwrite\.strategy\|has four files" CLAUDE.md` | 0 |
| AC4 | R4 | Nothing else moves; non-test source changes only in comments | `bun run check-types` · `bunx oxlint .` · `bunx vitest run` · `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` · `bun run test:integration:sqlite` from `apps/dev` · the diff of non-test `src` files touches comment lines only | clean · 0 warnings · 3301 passed · build green · integration green · no code line in the diff |

## Pre-flight

- AC1: 13 lines — **change**. Phrases: "the stub and the real routes", "The levels, the route
  bundle", "result as \`translatorPlugin", "reversing the string", "with skip_existing",
  "(overwrite, the default)", "\`skip_existing\` refused", "With the flag off", "strategy overwrite",
  "strategy and locales", "doc + collection levels", `path: ["source_lng"]`, `strategy: "overwrite"`.
- AC2: 10 matches, legend lines 0 — **change**.
- AC3: 7 matches — **change**.
- AC4: types clean · 0 warnings / 0 errors · 3301 passed, 16 skipped — **invariant**.

## Risk notes

- Low risk: comments, test titles, two test fixtures and two documents. The one fixture edit in a
  test that asserts on it (`getAutoTranslateConfig`, where the expected value is the input) keeps the
  assertion meaningful, since the removed key was never part of the type.
- `docs/DEPRECATIONS.md` is read by upgrading hosts; the edits change statuses and fill numbers, they
  add no prose beyond one replacement sentence.

## Decisions by the owner

- 2026-11-29 — tidy first what does not touch the plugin's behaviour; the single-field translation
  is left for its own rework; the README is a separate step, kept short and to the point.
