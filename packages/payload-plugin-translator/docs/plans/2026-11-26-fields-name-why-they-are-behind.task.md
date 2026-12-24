# Fields name why they are behind

## Requirements / Task restatement

The panel counts a locale's fields that need attention ("3 fields behind · ! 2 came back empty")
and preselects them in the field tree, but never says which field is behind or why: the tick is
the only cue. The server already sends a verdict per field.

- R1 In the field tree, a field whose verdict is not current carries a short tag naming why:
  "Changed" (the source moved since the field was translated), "! Empty" (the last translation came
  back empty), "New" (the last translation did not cover it — added later, or empty then). A current
  field carries none.
- R2 Each tag names its full meaning to assistive tech and on hover (`aria-label`, `title`); colour
  is never the only cue.
- R3 One explanation of the three tags is reachable from the tree by touch and keyboard.
- R4 The locale row summarises the same tags with counts ("2 Changed · 1 ! Empty · 3 New") instead
  of "N fields behind · ! M came back empty".
- R5 A list localized as a whole, which the tree shows as one node, carries the summary of its
  fields' tags.

## What already exists

- Verdicts per field reach the client in the document state and already drive the preselection
  (`entities/translation/model/fieldSelection.ts`, `initialSelection`).
- The row's counts live in `entities/translation/model/localeRow.ts`; `LocaleStatus` is their only
  reader.
- `InfoPopover` (`shared/ui/InfoPopover`) is the project's touch-and-keyboard explanation, already
  used in the tree; the warning colour and the "!" mark are the row's existing vocabulary
  (`LocaleStatus/styles.module.scss`).
- Nothing new is installed.

## Decisions

- **D1 One tag vocabulary, one component, two places.** A `DriftTag` names one verdict; a
  `DriftSummary` lists the tags with counts. The tree uses both (a leaf one tag, a whole-list node
  the summary), the row uses the summary. Lost: separate markup in the tree and the row — the two
  would drift apart in wording and colour.
- **D2 The row's `behind` kind carries counts per tag (`changed`, `empty`, `added`).** Lost: keeping
  `behind` + `cameBackEmpty` and splitting in the view — the split would be a second reading of the
  verdicts. Constraint: `LocaleRow` is internal to the client entity.
- **D3 Groups carry no tag; their fields do.** Lost: a group summary — it repeats what its open
  children already show.
- **D4 Only the pick mode shows tags.** The whole mode is shown for a locale with no record, where
  there are no verdicts.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R2 | A drifted, an unanswered and an unrecorded field carry "Changed", "! Empty", "New" with their full meaning as `aria-label` and `title`; a current field carries none | `bunx vitest run src/client/entities/translation/ui -t "names why"` | the cases run and pass |
| AC2 | R3 | The tree offers one explanation of the tags when any field carries one, and none when every field is current | same, `-t "explains the tags"` | the cases run and pass |
| AC3 | R4 | A behind row reads "2 Changed · 1 ! Empty · 3 New" for those counts, and leaves out a tag with no field | `bunx vitest run src/client/entities/translation -t "summarises"` | the cases run and pass |
| AC4 | R5 | A list localized as a whole carries the summary of its fields' tags | `bunx vitest run src/client/entities/translation/ui -t "whole list"` | the case runs and passes |
| AC5 | R1 | In the panel, opening a behind locale's fields shows the tags next to the fields | `bunx vitest run src/client/widgets/translate-document -t "tags"` | the case runs and passes |
| AC6 | — | Type-check, lint and the suites stay green | `bun run check-types` · `bunx oxlint packages/payload-plugin-translator` · `bunx vitest run` | no errors; no new lint findings |

## Pre-flight

- AC1–AC5: no tags exist; the row reads "fields behind" — red by construction. change.
- AC6: green on this branch (3100 unit, lint 26 warnings / 0 errors). invariant.

## Risk notes

- Low risk: client-only, inside one entity and one widget; the row's model changes shape but has one
  reader. Existing row and panel tests that assert "fields behind" and "came back empty" change with
  it.

## Decisions by the owner

- 2026-11-26 — per-field drift tags ship now in the panel's field tree and as the row's summary.
  This reverses that part of the 2026-11-13 decision R21 (`2026-11-13-admin-ui-1.0.research.md`),
  which deferred every drift display finer than a document's locale. Reason: the deferral was driven
  by the list column's open cost question; the tree already holds the verdicts it would show, so it
  costs no read. The list column's chip and the field control's marks stay deferred.
- 2026-11-26 — the tags are short words with the full meaning in `aria-label` and `title`, plus one
  explanation in the tree, rather than colour-only icons: colour alone would be the only cue, and a
  `title` reaches neither touch nor keyboard.
