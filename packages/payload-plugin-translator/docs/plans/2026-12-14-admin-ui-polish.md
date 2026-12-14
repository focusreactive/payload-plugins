# Translator admin UI polish

Source: 2026-12-14-admin-ui-polish.source.local.md

Package: `packages/payload-plugin-translator`. Branch `fix/translator-ui-polish`.

## Problem Statement

A review of the 2.0.0 release found three rough spots in the admin UI. Decorative middle dots
clutter the drift summary and the field-tree notes. The help icon is a question mark that does not
match Payload's own icons. The bulk side panel cannot be closed with a mouse once it is tucked
aside: the restore overlay covers the panel's own close button, and the toolbar toggle brings the
panel back instead of closing it.

## Parsing summary

- Source: one task message (reviewer feedback plus owner decisions), three numbered items.
- Item 1 and 2 are cosmetic; item 3 is a behaviour change with an exact one-line decision given.
- Constraint: dots in count buttons stay; error texts belong to another session.
- No contradictions found.

## Codebase map

| Area | File |
|---|---|
| Drift separator | `src/client/entities/translation/ui/DriftTag/DriftTag.tsx` (`DriftSummary`, lines 43-58), `DriftTag/styles.module.scss` (`.separator`, used only there) |
| Field-tree notes | `src/client/entities/translation/ui/FieldTree/TreeItem.tsx` (lines 46, 53) |
| Help icon | `src/client/shared/ui/InfoPopover/InfoPopover.tsx` (only user of `src/client/shared/lib/assets/icons/QuestionCircleIcon.tsx`), `InfoPopover/styles.module.scss` (`.help`) |
| Panel toggle | `src/client/widgets/bulk-translation-dashboard/ui/BulkPanelHost.tsx` (`onToggle`, line 62), `PanelToggle.tsx` |
| Tuck / restore | `src/client/shared/ui/SideDrawer/SideDrawer.tsx` (restore button rendered when tucked) |
| Tests pinning text | `entities/translation/ui/LocaleStatus/__tests__/LocaleStatus.test.tsx:74` (`"2 Changed · ! 1 Empty · 3 New"`); `FieldTree/__tests__/FieldTree.test.tsx:153,220` and `widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx:521,763` use `exact: false`, so they survive the text change but should be re-read |
| Tests pinning toggle | `widgets/bulk-translation-dashboard/ui/__tests__/bulkPanel.shell.test.tsx:169-182` ("keeps aria-expanded true while the panel is tucked, and the toggle brings it back") |
| Scenarios | `scenarios/hand-written-locale.md:17` says "Press the question mark"; no scenario mentions tucking or the toggle on a tucked panel. `scenarios/close-and-reopen-the-panel.md` is about the document panel, not this toggle. |

Reuse: `InfoIcon` is exported by the installed `@payloadcms/ui` 3.90.1
(`dist/exports/client/index.d.ts:230`, from `providers/ToastContainer/icons/Info.js`).

Prior art: none found (no earlier plan or attempt on these three items). The panel decisions of
2026-12-08 (`2026-12-08-the-panel-on-shared-parts.task.md`) introduced the tuck behaviour and the
shared `InfoPopover`.

## External dependencies

- `@payloadcms/ui` `InfoIcon`: needed for R4. Evidence: `node_modules/@payloadcms/ui/dist/exports/client/index.d.ts:230`. Confirmed in the installed version; the package's declared peer range is `^3.76.0` (`package.json:108`), so the export must also exist at 3.76 - not confirmed (see question 1).

## Requirements

- R1 (in) The drift summary shows its tags without a middle-dot separator between them.
- R2 (in) The notes in a field-tree row read "own {locale} blocks" and "added whole", without a leading dot.
- R3 (in) Dots inside count buttons stay (`Translate · N`, `Cancel · N`, `Show · N selected`).
- R4 (in) The help icon in `InfoPopover` is Payload's `InfoIcon` instead of the local question-mark icon.
- R5 (in) The local `QuestionCircleIcon` is deleted if nothing else uses it.
- R6 (in) The toolbar Translate toggle closes the bulk panel when it is open or tucked, and opens it only when closed.
- R7 (in) Scenarios and tests that pin the old text or the old toggle behaviour are updated.
- R8 (out) Error texts.
- R9 (in) [inferred] A mouse user can close a tucked panel from the toggle without first restoring it - rests on: this is the stated symptom behind R6, and the toggle is outside the overlay.
- R10 (in) [inferred] The `.separator` style and any other code left unused by R1 are removed - rests on: the repo rule "no duplicated logic, no dead code" in the root `CLAUDE.md`.

## Non-functional scan

- Performance: N/A.
- Security / access: N/A (no access, endpoint or rendering-of-input change).
- Accessibility: relevant - the help button keeps its accessible name (`aria-label`); `aria-expanded` on the toggle stays true while tucked; the toggle must stay focusable and focus returns to it on close (existing `close()`).
- i18n: N/A (strings are English-only today; removing a dot changes no translation key).
- Observability: N/A.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | `DriftSummary` with changed 2, empty 1, added 3 renders text `2 Changed ! 1 Empty 3 New` order kept, no `·` | `LocaleStatus.test.tsx` updated expectation |
| AC2 | R2 | A list row with its own blocks reads `own Deutsch blocks`, an added-whole block reads `added whole`, neither starts with `·` | `FieldTree.test.tsx`, strict text match |
| AC3 | R3 | Buttons named `Translate · 3`, `Cancel · 1`, `Show · 2 selected` still match by exact name | existing `bulkPanel.*` tests stay green |
| AC4 | R4 | The `InfoPopover` trigger renders Payload's `InfoIcon` and keeps its `aria-label`; opening it still shows the content | component test on `InfoPopover` and a visual check on apps/dev |
| AC5 | R5 | `QuestionCircleIcon.tsx` does not exist and nothing imports it | `rg QuestionCircleIcon` empty, `check-types` |
| AC6 | R6, R9 | With the panel open, pressing the toggle closes it (no dialog, `aria-expanded=false`, focus on the toggle) | `bulkPanel.shell.test.tsx` |
| AC7 | R6, R9 | With the panel tucked (outside pointer down), pressing the toggle closes it, and the `Show · N selected` button is gone | `bulkPanel.shell.test.tsx`, replacing the old "brings it back" test |
| AC8 | R6 | With the panel closed, pressing the toggle opens it | existing shell test |
| AC9 | R6 | Pressing the toggle on a tucked panel does not first re-open and then close it (one press, final state closed) | `bulkPanel.shell.test.tsx` with pointerDown then click, as the old test did |
| AC10 | R7 | `scenarios/hand-written-locale.md` says the info icon, not the question mark; a scenario step for closing a tucked panel from the toggle exists in a bulk scenario | scenario text review, `walk-scenarios` on the changed scenarios |
| AC11 | R10 | `.separator` is gone from `DriftTag/styles.module.scss` and from the component | `rg separator` in that folder; lint |
| AC12 | all | `bun run test`, `check-types`, `lint` pass for the package | commands |

## Open Questions

1. **Help icon size and colour** *[non-blocking]* - `InfoIcon` is a toast icon: fixed 26x26, filled with `var(--theme-elevation-500)`, not `currentColor`, no `1em` sizing. The current trigger styles (`.help`, 14px, `theme-elevation-600`) assume a 1em `currentColor` glyph. Recommended: size the svg in `.help` CSS and accept its fill, then check on apps/dev that it sits in line with the label. Matters because: it could render twice the size of the text or in a flat grey. Also confirm the export exists at the lowest supported peer version 3.76.
2. **Other dot separators** *[non-blocking]* - `TranslationsPanel.tsx:191` joins locale names with `" · "` and the run bar summary reads `1 locale · 1 field` (`planSummary`, `barText.test.ts:96`, scenarios `translate-chosen-fields`, `bulk-count`). The task keeps dots only for "number from a word" cases and names only drift tags and the two notes. Recommended: leave them untouched (out of the listed scope); the owner can add them later. Matters because: a reviewer may expect them gone for consistency.
3. **Focus after toggling a tucked panel** *[non-blocking]* - `close()` already returns focus to the toggle, which is where the pointer just was. Recommended: no change.
4. **Scenario for the tucked toggle** *[non-blocking]* - no existing scenario covers tucking. Recommended: add one step to a bulk scenario (for example `bulk-selection-survives-navigation.md`) rather than a new file. Matters because: a new scenario file also needs a row in `scenarios/README.md`.

Blocking questions: 0.

## Risks and constraints

- Text assertions with `exact: false` will still pass after removing the dot and so do not prove it; use strict matches (AC2).
- Removing the separator must keep the gap between drift tags (the `.summary` flex gap of 0.25rem already spaces them; check it still reads as separate tags).
- Another session is editing error texts: avoid touching error-message files.
- The package README is the owner's to edit (project memory); no README change is proposed. Behaviour change in item 3 is user-visible but small; propose README text only if the README describes the toggle.

## Suggested next step

Readiness: 0 blocking questions, 0 IN requirements without a criterion. Soft spot: the look of `InfoIcon` at the trigger size (question 1) can only be judged in the browser.

Small, single-package UI change, structure only: no architecture design needed.

Next: sp-task
