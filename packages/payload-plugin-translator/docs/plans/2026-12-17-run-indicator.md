# One run-state indicator

Source: 2026-12-17-run-indicator.source.local.md
Next: sp-task

## Problem

The translator admin shows a translation run's state (queued, translating, failed) in five places, and each draws it differently: static Lucide icons in the strip and the list chips, a blue dot in the bulk panel rows (blue even for queued), a gray filled dot in the document panel. An editor has to relearn the vocabulary per screen, and queued and failed differ by colour more than by shape. The approved design ("Translator admin — 1.0", page "1.0 — first release", boards "Run status — every state", "list", "panel") draws one small dot: queued is a ring, translating a filled blue dot that pulses, failed a filled red dot. Separately, the list column and the document panel were seen disagreeing on one locale's state.

## Codebase map (all under `packages/payload-plugin-translator/src/client/`)

- `shared/ui/ColorIndicator/{ColorIndicator.tsx,styles.module.scss}` — the 8px dot. Props `$color` blue|red|gray|amber, `$animated`. `gray` is a filled dot (`--theme-elevation-300`); no ring variant exists; the stylesheet has no `prefers-reduced-motion` rule (only `shared/ui/SideDrawer` has one). Pulse is `2s ease-in-out infinite`, opacity 1 → 0.5: already the wanted pulse.
- `widgets/bulk-translation-dashboard/ui/RunMarks.tsx` + `runStatus.module.scss` (`.glyph`, pill `.queued/.translating/.failed`) — strip and header counts; uses `QueuedIcon/TranslatingIcon/FailedIcon` through `.glyph`. Used by `RunStatusStrip.tsx` and `PanelRuns.tsx` (the "In this collection" box), so one change covers both.
- `widgets/translation-status-column/ui/TranslationStatusCell.tsx` + `styles.module.scss` (`.mark`) — list chips; `lookOf` returns `Mark` icons; chip `title` is the hint. Test: `__tests__/TranslationStatusCell.test.tsx`.
- `widgets/bulk-translation-dashboard/ui/DocumentRow.tsx` — `ColorIndicator $color="blue"` for both queued and translating (animated only for translating).
- `entities/translation/ui/LocaleStatus/LocaleStatus.tsx` — translating = blue animated dot, queued = gray filled dot, failed = red dot; amber "No news since" (`NoNews`) is a different state.
- `entities/translation/ui/PanelStatusMarker/PanelStatusMarker.tsx` + `model/panelStatus.ts` (`MARKER_DOT`) — document trigger aggregate dot: failed red, running blue pulsing (covers queued and translating), stale amber. Not named by the owner; see Open Questions.
- `shared/lib/assets/icons/{QueuedIcon,TranslatingIcon,FailedIcon}.tsx` — used only by `RunMarks.tsx` and `TranslationStatusCell.tsx`; to delete.
- Tests under `widgets/bulk-translation-dashboard/ui/__tests__/` (`bulkPanel.runs.test.tsx` and siblings) may assert icons or classes; re-check when the marks change.
- Reuse: the design's tokens are `.dot.q` = transparent, 1.5px border `#8a8a8a`, box-sizing border-box, 8px; `.dot.t` blue + pulse, `@media (prefers-reduced-motion: reduce)` stops it; `.dot.f` red. Colour in code must stay Payload variables.
- Constraints: `ColorIndicator` is shared by `PanelStatusMarker`, so a global reduced-motion rule also reaches that dot (acceptable, consistent). Plugin UI rules: skill `payload-plugin-ui`. README needs updating only if host-visible behaviour changes (it does not).
- Prior art: `docs/plans/2026-12-15-bulk-run-status-strip.md` (the strip's decisions; its "Marks" section says the list chip glyphs are the marks, which this task supersedes); commits `cfff8fd7d` (Lucide icons) and `c519bcfa8` (marks in the header).

## Finding: list column vs document panel disagreement (R12)

They read the same data and derive the state the same way; they differ in when each last asked.

- Endpoints: list column calls the list-state route (`server/features/get-list-state/handler.ts`), the document panel the document-state route (`get-document-state/handler.ts`). Both take runs from the same `readState` (`server/features/_lib/stateReads.ts`, `findLiveOrUndeliveredSince`) and turn them into a locale's run with the same `runStateOf` (`server/modules/runs/runStateOf.ts`: a `pending` run row = `queued`, a `running` row = `running`). No server-side difference.
- Client derivation: `listChipOf` and `localeRowOf` map `run.status` the same way (`queued` → queued, `running` → translating).
- Cadence differs: the document read polls every 20 s while a run is live and refetches on window focus (`refetchOnWindowFocus: "always"` in `useDocumentTranslationState`). The list read polls every 20 s while a run is live but does not refetch on focus (the app's query client sets `refetchOnWindowFocus: false`, `staleTime` 30 s; TanStack pauses interval polling in a hidden tab). Returning to the list tab, the column keeps the last answer (queued) until its next tick, up to 20 s, while the panel was refreshed at once on focus. A run moves queued → translating inside that gap, so the two screens disagree for up to 20 s. (Inferred from code; not reproduced on the stand.)
- Verdict: a short-lived staleness defect in the list read, not a data or derivation defect. Fix: R14.

## Requirements

- R1 (in) One run-state mark for the whole plugin admin, built on `ColorIndicator`.
- R2 (in) Queued is a hollow gray ring (outline only, no fill).
- R3 (in) Translating is a filled blue dot with the existing pulse; failed is a filled red dot.
- R4 (in) Only translating animates, and its pulse stops under `prefers-reduced-motion`.
- R5 (in) Every mark keeps the text, count or tooltip beside it; shape, not only colour, separates queued from failed.
- R6 (in) The run status strip above the list (`RunMarks`) draws the mark.
- R7 (in) The list column chips and their hint (`TranslationStatusCell`) draw the mark.
- R8 (in) The bulk panel document rows (queued becomes the gray ring) and the "In this collection" header box draw the mark.
- R9 (in) The document Translations panel locale rows draw the ring for queued (translating and failed already match).
- R10 (in) `QueuedIcon`, `TranslatingIcon`, `FailedIcon` are deleted along with the styles that only served them.
- R11 (out) Button icons (close, retry, chevrons, the translate icon) stay as they are.
- R12 (in) The list-versus-panel disagreement is investigated; the result is the Finding above.
- R13 (out) No separate PR: the work goes on this branch into the run status strip's PR.
- R14 (in) [inferred] The list column's read refetches on window focus, as the document read does, so the two screens agree after a tab switch — rests on: R12 asks for a fix when it is a defect, and the Finding names the missing focus refetch as the cause.

## Non-functional scan

- Performance: N/A — one extra refetch on focus of an existing read.
- Security / access: N/A — no route, access or outbound change.
- Accessibility: relevant — shape must carry queued vs failed; marks stay `aria-hidden` beside text; reduced motion must stop the pulse; ring contrast against elevation backgrounds must stay visible (design uses `#8a8a8a`, so use an elevation variable of similar weight).
- i18n: N/A — the words beside the marks do not change.
- Observability: N/A.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1, R2, R3 | `ColorIndicator` renders three run states: a ring with no fill for queued, a filled blue dot for translating, a filled red dot for failed | component test on the rendered class/attributes plus walk in apps/dev |
| AC2 | R4 | Only the translating mark carries the animation class; the stylesheet turns the animation off under `prefers-reduced-motion: reduce` | component test (class) and a stylesheet check by reading the rule; walk with reduced motion on |
| AC3 | R5 | Strip, chip, row and locale row each still show their count, word or tooltip next to the mark | existing and updated widget tests (`TranslationStatusCell.test.tsx`, `bulkPanel.runs.test.tsx`) |
| AC4 | R6, R8 | The strip and the "In this collection" box show the three marks with counts, no Lucide icon | `bulkPanel.runs.test.tsx` plus walk |
| AC5 | R7 | A list chip for a queued, translating and failed locale shows the ring, the pulsing dot and the red dot, and its title is unchanged | `TranslationStatusCell.test.tsx` |
| AC6 | R8 | A queued document row in the bulk panel shows the ring, not a blue dot; a translating row pulses | test in `bulkPanel` suite |
| AC7 | R9 | A queued locale row in the document panel shows the ring | `LocaleStatus` test |
| AC8 | R10 | No file under `src` references `QueuedIcon`, `TranslatingIcon` or `FailedIcon`; the three files are gone; `check-types` and lint pass | grep, `bun run check-types`, `bun run lint` |
| AC11 | R12 | The definition's Finding names, for the list column and the document panel, the endpoint, the poll and the derivation of queued vs translating, with file references | review of the Finding against the cited files |
| AC9 | R14 | With a live run, a window focus event makes the list read refetch, like the document read | `useListTranslationState` test with a focus event (fails without the change) |
| AC10 | R14 | Negative: a list with no ids still sends no request after a focus event | `useListTranslationState` test |

## Open Questions

1. **Document trigger marker** *[non-blocking]* — `PanelStatusMarker` (the dot on the document's translate button) shows blue pulsing for queued and translating alike, red for failed, amber for stale. The owner's list does not name it. Matters because: it is a run-state dot still unlike the ring for queued. Recommended: leave as is; it is an aggregate, not a per-locale state.
2. **"No news since" amber dot** *[non-blocking]* — a queued or translating run gone quiet shows amber in the panel. Recommended: unchanged; not one of the three states.
3. **Selection-list reads** *[non-blocking]* — `useSelectionListState` (bulk panel rows) shares the list read's cadence and has the same missing focus refetch. Recommended: give it the same focus refetch if it sits behind the same option; otherwise leave.
4. **Ring contrast** *[non-blocking]* — design uses `#8a8a8a`; code must use a Payload variable. Recommended: an elevation variable around 400, checked in both themes.

Blocking questions: none.

## Risks & Constraints

- The chip and strip pills are tinted by status (`.queued/.translating/.failed`); the mark sits inside them, so a ring on the queued pill's light background must still read.
- `ColorIndicator`'s reduced-motion rule also reaches `PanelStatusMarker`.
- Tests that assert icons or `svg` in the strip/chips must change with the marks.

## Readiness

Unresolved `[blocking]` questions: 0. IN requirements with no criterion: 0. Soft spot: the Finding is read from code, not reproduced on the stand.

## Suggested Next Step

Ready for `/sp-task` (structure only; no architecture vector).
