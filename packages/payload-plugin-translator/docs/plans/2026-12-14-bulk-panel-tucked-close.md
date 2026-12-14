# Bulk panel, tucked state: a Close button and Escape

Package: `packages/payload-plugin-translator`. Branch `fix/translator-ui-polish`. Builds on commit 3c4264372 (toggle closes an open or tucked panel).

## Problem Statement

When the bulk side panel is tucked aside, the only thing a user sees is a strip with a restore button. The toggle now closes the panel, but the strip itself has no way to close it, and the Escape key does nothing unless focus is inside the panel, which it usually is not after the user clicked the list. The tucked strip needs its own Close control and Escape should work from anywhere while tucked.

## Parsing summary

- Source: one task message, two numbered items plus two test/scenario updates.
- Constraint: no closing by double-click outside; defaultPrevented respected.
- No contradictions.

## Codebase map

| Area | File |
|---|---|
| Tucked strip (restore button covers the whole panel: `.restore { position: absolute; inset: 0 }`, label chip) | `src/client/shared/ui/SideDrawer/SideDrawer.tsx` (lines 77-81), `SideDrawer/styles.module.scss` (`.restore`, `.restoreLabel`, `.tucked` slides the panel `translateX(50%)`) |
| Props of the side variant | `SideDrawer/SideDrawer.types.ts` (`Modeless`) |
| Escape handling: only when `event.target` is inside the panel for the side variant; `defaultPrevented` already respected | `SideDrawer.tsx` lines 38-49 |
| Close that returns focus to the toggle | `widgets/bulk-translation-dashboard/ui/BulkPanelHost.tsx` (`close`), passed as `onClose` |
| Only user of `variant="side"` | `BulkPanelHost.tsx` (others are modal) |
| Existing close icon | `src/client/shared/lib/assets/icons/CloseIcon.tsx` |
| Tests | `widgets/bulk-translation-dashboard/ui/__tests__/bulkPanel.shell.test.tsx` ("tucking the panel aside", "closes a tucked panel in one press", Escape cases); `SideDrawer/__tests__/SideDrawer.side.test.tsx` ("the tucked side drawer", Escape) |
| Scenario | `scenarios/bulk-selection-survives-navigation.md` (steps 7 and 8, Expect) |

Prior art: `2026-12-14-admin-ui-polish.task.md` D4 (toggle closes a tucked panel); the panel's own "Close panel" button lives in `CollectionPanel` and is inert while tucked.

## External dependencies

none.

## Requirements

- R1 (in) While the panel is tucked, the strip shows a Close button next to the "Show · N selected" restore button.
- R2 (in) The restore button no longer covers the whole strip; it covers only its own label area, so the Close button stays reachable by mouse.
- R3 (in) Pressing the Close button closes the panel and puts focus on the toolbar toggle (the same close as the toggle press).
- R4 (in) While the panel is tucked, Escape closes it wherever focus is, unless the key event was already handled by another layer (`defaultPrevented`).
- R5 (out) Closing a tucked panel by double-click outside.
- R6 (in) The `bulkPanel.shell` tests, the `SideDrawer` tucked tests and the `bulk-selection-survives-navigation` scenario are updated to match.
- R7 (in) [inferred] Escape pressed outside the panel while it is open (not tucked) still does nothing - rests on: the existing test "stays open on Escape pressed in the list", which the source does not ask to change.
- R8 (in) [inferred] The Close button's accessible name differs from the panel's own "Close panel" button - rests on: that button stays in the DOM (inert) while tucked, and a same-named button makes name queries in tests ambiguous.

## Non-functional scan

- Performance: N/A.
- Security / access: N/A.
- Accessibility: relevant - the Close button is a real button with an accessible name and a focus ring like the restore button; tab order restore then Close; the restore button keeps its name `Show · N selected`.
- i18n: N/A (English-only strings).
- Observability: N/A.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | A tucked panel renders a button named `Close` (final name decided in build, distinct from "Close panel") beside `Show · 1 selected`; an open panel renders neither | `bulkPanel.shell.test.tsx` and `SideDrawer.side.test.tsx` |
| AC2 | R2 | The restore button's box is the label area, not `inset: 0`; the Close button is not covered by it | `rg "inset: 0" src/client/shared/ui/SideDrawer/styles.module.scss` finds nothing in `.restore`; look checked by eye on apps/dev (jsdom has no layout) |
| AC3 | R3 | Pressing Close with the mouse removes the dialog, `aria-expanded` is false and `document.activeElement` is the toggle | `bulkPanel.shell.test.tsx` |
| AC4 | R4 | Tucked, `keyDown Escape` on a list button closes the panel and focus lands on the toggle | `bulkPanel.shell.test.tsx` |
| AC5 | R4 | Tucked, an Escape whose event is `defaultPrevented` does not close it | `SideDrawer.side.test.tsx` |
| AC6 | R5 | No new pointer or click listener closes a tucked panel; a press in the list while tucked leaves it tucked | `SideDrawer.side.test.tsx` (existing "does not tuck again" extended to also assert `onClose` not called) |
| AC7 | R7 | Open (not tucked), Escape in the list leaves the panel open | existing shell test, must still pass |
| AC8 | R6 | `bulk-selection-survives-navigation.md` has steps for closing a tucked panel with Close and with Escape and matching Expect lines | scenario read; walked in a browser on apps/dev |
| AC9 | R8 | `getByRole("button", { name: "Close panel", hidden: true })` and the strip's Close button resolve to two different elements while tucked | `bulkPanel.shell.test.tsx` |
| AC10 | all | `bun run test`, `check-types`, `lint` pass in the package | commands |

## Open Questions

1. **Close button name and icon** *[non-blocking]* - recommended: icon `CloseIcon` with `aria-label="Close translator panel"`. Matters because: a name equal to "Close panel" breaks name queries (R8).
2. **Strip layout** *[non-blocking]* - the panel is shifted `translateX(50%)`, so about half of its width is visible; recommended: restore button as the label chip only, Close as a small icon button beside it, both inside the visible half. Matters because: Close could land in the off-screen half. Only a browser check shows it.
3. **Escape and the open panel** *[non-blocking]* - recommended: unchanged (R7); only the tucked state widens.
4. **README** *[non-blocking]* - the README is the owner's to edit; propose text only if it describes the tucked strip.

Blocking questions: 0.

## Risks and constraints

- Escape wide listener while tucked is a document-level keydown that can steal Escape from the host page (for example Payload's own modals). The `defaultPrevented` rule covers layers that handle it first; a layer that reads Escape without preventing it would also close the panel. Accepted by the owner's wording.
- `SideDrawer` is generic, so the Close control is a prop-free use of the existing `onClose`; no new prop is needed.
- No access, data or contract change. Risk: low. Size: small.

## Suggested next step

Readiness: 0 blocking questions, 0 IN requirements without a criterion. Soft spot: strip layout (question 2) can only be judged in the browser.

Structure only: no architecture design needed.
