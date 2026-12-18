# The README says what 1.0 is

## Requirements / Task restatement

The README describes the plugin before its next major. Its Quickstart does not compile — it misses
the required `access`, `modules` and `components` and builds the provider with `complete` /
`openAIComplete`, which no longer exist — and it documents removed options (`targetSelection`,
`sourceLocale`), a removed request field (`source_lng`), an old route (`/run/:id`), a removed flag
(`experimental.inlineMarks`) and aliases that are gone. Rewrite it to state the current contract,
short and to the point, with no account of how it changed.

- R1 The two examples a reader copies whole — the Quickstart and the network-free provider —
  compile and run against the package as built; the fragments use only names the package exports.
- R2 Nothing the README names as API is absent from the package, and every name `src/index.ts`
  exports appears in its exports table.
- R3 No removed option, field, route, flag or alias is described as current.
- R4 Sections that only recorded history go: Contents, Experimental, Versioning, Deprecated
  aliases. Upgrading from 0.x is one short section pointing at `docs/DEPRECATIONS.md`.
- R5 The README is markedly shorter.
- R6 Nothing else moves.

Out of scope: the single-field translation section beyond sentences the code has made untrue — the
control is to be reworked with its UI, and the section with it.

## What already exists — platform · installed · project · verdict

No search: nothing new is built. Each statement kept or written is checked against the code that
backs it — `src/plugin.ts` and `src/settings.ts` for options, `src/types/wire/endpoints.ts` and
`server/features/enqueue-translation/model.ts` for routes and bodies, `translation-providers/**`
for providers, `server/modules/task-runner/**` for runners, `server/modules/lifecycle/types.ts` for
callbacks, `src/index.ts` for the exports table.

## Decisions

- **D1 Rewrite rather than patch.** Lost: editing the stale lines in place — about a third of the
  file is stale, and patching keeps sections whose only content is history.
- **D2 No `Since` notes for anything shipped up to 1.0.** The README states once that it describes
  1.0; additions after 1.0 carry a `Since` note, as the package convention asks. Lost: keeping the
  notes from 0.x — against 1.0 every one of them reads "you have it", so each is noise.
- **D3 Upgrading from 0.x is one section linking `docs/DEPRECATIONS.md`,** plus the one thing an
  upgrader will see without reading it: older provenance receipts flag a locale stale once. Lost: a
  migration table in the README — the ledger already holds it, entry by entry.
- **D4 The single-field section keeps its shape; only claims the code contradicts change** (the
  source picker it describes is gone — every translation is made from the default locale). Lost:
  leaving it verbatim — it would tell a reader to pick a source the control no longer offers.
- **D5 The network-free example passes the model's request back unchanged.** Lost: a prefixing
  fake — the request is now JSON with `marked` and `plain` sections, and a prefix outside a value's
  markers breaks it. Echoing keeps every key and every marker, which is what a test double needs.
- **D6 Routes meant for the host are `/enqueue`, `/enqueue-list`, `/run/:collection_slug/:collection_id`
  and `/field`**, read from the endpoint table and the request models; admin-only routes stay
  unlisted, as before.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | The Quickstart compiles against the built package | extract the first `ts` block under `## Quickstart`, type-check it from `apps/dev` with `tsgo` | exit 0 |
| AC2 | R1 | The network-free provider answers a text value and a marked rich-text value with no network | extract the block under `### Testing without a network`, run it with `bun` against the built package on a two-value input | both keys answered, exit 0 |
| AC3 | R2 | The exports table and `src/index.ts` name the same set | script comparing every name in `export { … }` / `export type { … }` with the backticked names in the first column of the `## Exports` table | both differences empty |
| AC4 | R3 | No removed name is described | `grep -cE "openAIComplete\|complete:\|sourceLocale\|source_lng\|targetSelection\|/run/:id\|createOpenAIProvider\|inlineMarks: true\|maxSize\|deleteJobOnComplete\|toTaskFilter\|TargetSelectionMode\|CompletionFn" README.md` | 0 |
| AC5 | R4 | History sections are gone and the ledger is linked | `grep -cE "^## (Contents\|Experimental\|Versioning\|Deprecated aliases)" README.md` · `grep -c "docs/DEPRECATIONS.md" README.md` | 0 · ≥ 1 |
| AC6 | R5 | Shorter | `wc -l README.md` | ≤ 330 |
| AC7 | R6 | Nothing else moves | `git diff --name-only HEAD` and `git status --short` | only `README.md` and this plan |
| AC8 | R1–R4 | The owner has read the whole README | the full text shown before commit | owner approves |

## Pre-flight

- AC1: fails — `openAIComplete` not exported; `access`, `modules`, `components` missing; `complete`
  unknown — **change**.
- AC2: fails — the example's `complete` is unknown to `createTranslationProvider` — **change**.
- AC3: 23 names missing from the table, 7 named that are not exported — **change**.
- AC4: 21 lines — **change**.
- AC5: 4 · 3 — **change** (first part).
- AC6: 570 — **change**.
- AC7: clean tree — **invariant**.

## Risk notes

- Low risk: one document, no code. The README is what npm shows, so a wrong statement misleads
  every host; each kept or new statement is checked against the code named above, and the two
  whole examples are checked by running them.
- The check scripts write into `apps/dev/.readme-check/`, which is removed afterwards.

## Decisions by the owner

- 2026-11-29 — the README may be rewritten; it must be short, clear and to the point, stating the
  current contract with no story of the change.
- 2026-11-29 — the single-field translation is left for its own rework.
