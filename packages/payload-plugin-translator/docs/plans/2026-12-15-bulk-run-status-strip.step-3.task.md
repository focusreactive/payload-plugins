Build step: /Users/FocusReactive/Documents/Projects/payload-plugins-run-status-strip/packages/payload-plugin-translator/docs/plans/2026-12-15-bulk-run-status-strip.md #3

# Bulk run status strip, step 3: the marks in the panel header

Paths are under `packages/payload-plugin-translator/src/client/` unless stated. "Plan AC" names a criterion of the plan.

## Requirements / Task restatement

The bulk panel header shows the same marks as the strip, in the same box, after the text "In this collection". The box carries the translate icon and no buttons. The marks come from the same collection query as the strip. Steps 1 and 2 are built: `useCollectionRuns`, `RunMarks` (takes `CollectionRuns`, nothing else) and the box styles exist; this step reuses them as they are.

"Live document" means a document with at least one pending or running entry. "Failed" means the retry count, never failed entries in `docs`.

## What already exists

- Platform: `aria-labelledby` names a group by the text beside it; nothing to build.
- Installed: TanStack Query; the one `useCollectionRuns` query, shared by key.
- Project: `RunMarks` (marks, Hint tooltips, hidden text, colours); `runStatus.module.scss` (`.box`, `.marks`); `PanelHeader` and `CollectionPanel`; the translate icon, drawn only under `shared/ui/TranslateButton/` (a design-rules test, `__tests__/designRulesHold.test.ts`, refuses its import anywhere else); the world fixture `renderBulkWorld` with seeds and `retryServed`.
- Missing: a way for the header to draw the translate icon outside the button.
- Verdict: extend these; one new component in the widget, one small export from `TranslateButton`, no dependency.

## Decisions

1. **The header box is `PanelRuns`, a new component that reads `useCollectionRuns(collection)` itself and renders `RunMarks`.** `PanelHeader` gains a `collection` prop and renders `PanelRuns` as its last child, on a full-width second row of the header. Rejected: passing the strip's result down to the header (the strip sits on the list page and the panel is another subtree; the value would cross `BulkPanelHost`, `CollectionPanel` and `PanelHeader` as a new prop on each). Rejected: placing it between the header and the bar in `CollectionPanel` (the plan puts the marks in the header). Cites: plan "Panel header", "Data on the client" (one query). The query key is the strip's, so the cache holds one entry; the panel adds an observer, not a second source. The panel already observes the same key through `useCollectionBatch`.
2. **Same rule as the strip for "nothing to show".** `PanelRuns` renders nothing while there is no data, or every count is zero, so the header does not keep an empty labelled box. Rejected: always drawing the box with the text "In this collection" (a label with no marks says nothing, and the strip hides its box the same way). Cites: plan "Idle state has no box", open question 3 of the plan.
3. **The box is the strip's box: `runStatus.box`, plus a modifier that keeps the fill below the small-break.** The strip drops the fill below `small-break` because it sits among list chrome; the panel is a dialog and keeps its box at every width. Order inside: the translate icon, the text "In this collection", then `RunMarks`. No rule and no buttons. Variables only. Rejected: a second box style for the panel (the design says "the same box").
4. **The group is named by its visible text.** The box is `role="group"` with `aria-labelledby` pointing at the "In this collection" text, so its name is "In this collection" and does not repeat the strip's "Translations in this collection" while the panel is open.
5. **The icon comes from a new `TranslateGlyph`, exported from `shared/ui/TranslateButton`.** The design-rules test allows the translate icon only in the translate button's folder. `TranslateGlyph` is the icon in the button's own `.mark` box, `aria-hidden`; `TranslateButton` uses it for its idle state, so one component draws the icon and the button is not duplicated. Callers: `TranslateButton`, `PanelRuns`. Rejected: loosening the design-rules test (it exists to keep one translate glyph; a named export keeps that); importing the Lucide icon in the widget (the same test refuses it).
6. **`PanelRuns` and `PanelHeader` stay small.** The widget's size ceilings hold because the box is its own file.

Placement: `widgets/bulk-translation-dashboard/ui/PanelRuns.tsx`, a class in `runStatus.module.scss`, a prop on `PanelHeader` (set in `CollectionPanel`), `TranslateGlyph` in `shared/ui/TranslateButton/`.

New surface: `PanelRuns` (one caller: `PanelHeader`; kept separate for the size ceiling and because it owns a query read), `TranslateGlyph` (two callers named in decision 5). No new export from `src/index.ts`. Shape check: one new required prop on `PanelHeader` (`collection`), an internal component with one caller; no optional field, no published type changes.

Written contract owed to callers: none.

Escalate: no; one widget, no new seam.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R7 (plan AC10) | With a queued, a running and a failed document, the open panel's header holds a group named "In this collection" whose text reads "In this collection" and whose marks are the same three, with the same counts and the same tooltip texts, as the strip's group | new `widgets/bulk-translation-dashboard/ui/__tests__/bulkPanel.runs.test.tsx` over `renderBulkWorld`: `bunx vitest run src/client/widgets/bulk-translation-dashboard/ui/__tests__/bulkPanel.runs.test.tsx -t "same marks"` | exit 0, the case runs |
| AC2 | R7 | The header's group has no button inside it, and the marks are not buttons | same file, `-t "no buttons"` | exit 0, the case runs |
| AC3 | R7, R8 | With nothing live or failed, and while the first read has not answered, the header has no group and no "In this collection" text | same file, `-t "nothing to show"` | exit 0, the cases run |
| AC4 | R3, R7 | With `retry` absent (`retryServed: false`) and a failed run seeded, the header shows no failed mark, as the strip does | same file, `-t "retry absent"` | exit 0, the case runs |
| AC5 | R7, R11 | The header's marks follow the one query: after Cancel in the strip empties the live documents, the header's group goes with the strip's | same file, `-t "follows the query"` | exit 0, the case runs |
| AC6 | R7 | The existing widget and shared tests still pass, including the design-rules test and the translate button's tests | `bunx vitest run src/client` | exit 0, all files |
| AC7 | R7 (plan AC12) | Types hold; `src/index.ts` has no diff; size ceilings hold; lint adds no finding in the changed files; no hard-coded colour in the changed stylesheet | `bun run check-types`; `git diff -- src/index.ts` empty; `bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts`; `bunx ultracite check <changed files>`; `grep -nE '#[0-9a-fA-F]{3,6}\|rgb\(' src/client/widgets/bulk-translation-dashboard/ui/runStatus.module.scss` empty | exit 0; empty diff; size test exit 0; no new finding; no match |
| AC8 | R12 (plan AC11) | The header box is legible in the light and dark themes and keeps its fill in a narrow window | walk in `apps/dev`, plan Verification steps 1 and 6, panel open (needs the running app; no test below it sees colour or layout) | each step observed as written; recorded as not-verified if the stand cannot run |

## Pre-flight

Run from `packages/payload-plugin-translator` against the untouched tree.

- AC1 to AC5: `bunx vitest run src/client/widgets/bulk-translation-dashboard/ui/__tests__/bulkPanel.runs.test.tsx` finds no file. Change. Red by absence; the red step stubs `PanelRuns` to render nothing so each case fails on its assertion, not on an import.
- AC6: `bunx vitest run src/client/widgets src/__tests__/a-file-stays-small-enough-to-read.test.ts`: 40 files, 462 tests, passed. Invariant. The full `src/client` run is the check at the end.
- AC7: `bun run check-types` exit 0; `git diff -- src/index.ts` empty. Invariant.
- AC8: not run (needs the stand). Not-verified until the walk.

## Risk notes

- Risk: low. Client-only UI over a tested query; no data, access or server code changes.
- Size: small. No schema or data change, no written contract owed, no escalation, no new dependency. The one shared change (`TranslateGlyph`) is a pure extraction in a component with its own tests. Checks stay at component-test level; the running app is named only for colour and layout (AC8).
- The marks appear in two places and both read one cache entry; a new observer on mount may refetch a stale entry once, which the existing panel already does through its own observer.
- The header gets a second row only while marks show; the heading row is unchanged otherwise.

## Open questions

1. [non-blocking] The plan says the header shows the marks "after the text 'In this collection'" but has no wording for the absent case. Decided here as "nothing is drawn when there are no marks" (decision 2). Recommended: keep.
2. [non-blocking] Panel group label: "In this collection" (its own text) rather than the strip's "Translations in this collection", so a reader of the page does not meet two groups with one name. Recommended: keep.

## Decisions by the owner

None yet for this step. The plan-level decisions of 2026-12-15 and the step-2 decisions of 2026-12-16 apply: the marks are `RunMarks` as built (Lucide icons, Payload Tooltip through `Hint`), the strip's results show as toasts, a failed status read shows as a line below the strip.

2026-12-16 — approved by the owner: build as written.

2026-12-16 — decided by the owner: both buttons of the strip act on the whole collection; ticked rows no longer narrow Cancel (supersedes "Cancel queued = ticked only" of 2026-12-07). Cancelling a chosen subset, if wanted later, belongs in the bulk panel.
