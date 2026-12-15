Requirements: 2026-12-14-bulk-panel-tucked-close.md

# Bulk panel, tucked state: a Close button and Escape - contract

## Requirements / Task restatement

When the bulk side panel is tucked aside, the visible strip has only a restore button that covers the whole strip, and Escape does nothing unless focus is inside the panel. The strip gets its own Close button next to the restore chip, and while the panel is tucked Escape closes it from anywhere (unless another layer already handled the key). The open panel keeps today's rule: Escape counts only when focus is inside it. R1-R8 are the requirement ids of the definition linked above.

## What already exists

- Platform / installed: nothing new is built. A plain `<button>` and the existing `CloseIcon` (`src/client/shared/lib/assets/icons/CloseIcon.tsx`) are enough; no dependency.
- Project: `SideDrawer.tsx` already owns the tucked strip, the document-level Escape listener (with `defaultPrevented`) and the `onClose` that `BulkPanelHost.close` implements (closes and focuses the toggle). Close from the strip reuses that `onClose`; no new close path.
- Verdict: extend `SideDrawer` in place.

## Decisions

- D1. The strip's Close button calls the existing `onClose`. Chosen over a new `onCloseTucked` prop because the host already maps `onClose` to "close and return focus to the toggle", which is exactly R3. Cites: `BulkPanelHost.tsx` `close`.
- D2. No new prop on `SideDrawerProps`. The shape check fired (a new control on an exported component) and two shapes were compared: a `closeLabel` prop beside `restoreLabel`, or a fixed accessible name. Chosen the fixed name `Close`, because `SideDrawer` is shared and a mandatory prop would be set by every host for one word, while the host's own "Close panel" button has a different, longer name so exact-name queries stay unambiguous (R8). The definition's suggestion `Close translator panel` is not used: it puts a plugin word into a shared component. The dialog is already labelled by its heading, which gives the button its context.
- D3. Escape: while tucked, the in-panel check is skipped, so Escape closes from anywhere; while open and not tucked, the check stays (R7). One condition changed inside the existing listener, no new listener. Chosen over a second listener registered only while tucked because the two would need to avoid double-closing.
- D4. Layout: the strip (`.strip`, absolute, `inset: 0`, blur, background) holds two full-height zones side by side in the visible half of the tucked panel: the restore button takes that half less 56 px, with a back arrow and the label in its middle; the Close button is a 56 px band against the screen edge. A click almost anywhere on the strip still restores, and a pointer thrown to the right edge lands on Close. Chosen over two equal halves (every second habitual click on the strip would close) and over a close band along the top, after the three were drawn side by side on the design canvas. Closing keeps the selection, so a mistaken close costs one press on the toggle. Both zones are percentages of the panel, so the split holds when the panel is narrower than 560 px.
- D5. R5 holds by omission: nothing new listens to pointer or click while tucked.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | A tucked panel renders a button named `Close` beside `Show · 1 selected`; an open panel renders neither | new cases in `bulkPanel.shell.test.tsx` and `SideDrawer.side.test.tsx` (`bunx vitest run <file>`) | the cases run and pass |
| AC2 | R2 | Two full-height zones fill the visible half of the tucked panel: restore (half less 56 px) and Close (56 px at the screen edge), each highlighted under the pointer | layout looked at in a browser on apps/dev (jsdom has no layout) | both zones visible, each clickable over its whole height, the divider between them visible |
| AC3 | R3 | Pressing Close with the mouse removes the dialog, the toggle reads `aria-expanded=false` and `document.activeElement` is the toggle | new case in `bulkPanel.shell.test.tsx` | passes |
| AC4 | R4 | Tucked, Escape on a list button closes the panel and focus lands on the toggle | new case in `bulkPanel.shell.test.tsx` | passes |
| AC5 | R4 | Tucked, an Escape that is already `defaultPrevented` does not call `onClose` | new case in `SideDrawer.side.test.tsx` | passes |
| AC6 | R5 | A press in the list while tucked leaves it tucked and `onClose` is not called | existing "does not tuck again on a press outside" extended with an `onClose` assertion | passes |
| AC7 | R7 | Open, Escape in the list leaves the panel open | existing "stays open on Escape pressed in the list" in `bulkPanel.shell.test.tsx` and "does not close when Escape is pressed with focus in the list" in `SideDrawer.side.test.tsx` | still pass |
| AC8 | R6 | `scenarios/bulk-selection-survives-navigation.md` has steps for closing a tucked panel with Close and with Escape, and matching Expect lines | scenario read; walked in a browser on apps/dev | steps and Expect lines present, walk matches |
| AC9 | R8 | While tucked, `getByRole("button", { name: "Close panel", hidden: true })` and the strip's `Close` button are two different elements | new case in `bulkPanel.shell.test.tsx` | passes |
| AC10 | all | Package tests, type-check and lint | `bun run test`, `bun run check-types`, `bun run lint` in the package | exit 0, no new finding in changed files |

## Pre-flight

- AC1: new cases do not exist yet; the strip has one button, so the assertion for `Close` fails today - change.
- AC2: the strip today has a small chip and a 24 px icon button - change. Browser look: not run yet, needs the build.
- AC3: needs the Close button; fails today - change.
- AC4: tucked Escape from the list does nothing today (`SideDrawer.tsx` returns when the target is outside the panel) - change.
- AC5: passes today by accident (nothing closes); stays a guard for the changed listener - invariant after the change, red proof comes from AC4's case.
- AC6: `bunx vitest run src/client/shared/ui/SideDrawer` - 19 tests pass today - invariant.
- AC7: `bunx vitest run` on the two files - 61 tests across 3 files pass today - invariant.
- AC8: the scenario has steps 1-8 only, no Close or Escape step - change.
- AC9: `Close` button absent today - change.
- AC10: the two test files above pass today; the full suite, type-check and lint are run at the end, not now.

## Risk notes

- Risk: low. A shared UI component used by one host; no access, data or contract change.
- Size: small. No schema or data change, no written contract owed to callers, no new dependency, no escalation.
- A document-level Escape while tucked can take Escape from the host page (for example one of Payload's own modals). `defaultPrevented` covers layers that handle the key first; a layer that reads Escape without preventing it would also close the panel. Accepted by the owner's wording.
- The strip layout is judged only in a browser (AC2).
- README: it is the owner's to edit; no text is proposed unless it describes the tucked strip (not checked here).

## Open questions

None.

## Decisions by the owner

2026-12-14 — approved by the owner: build as written.
2026-12-14 — the owner chose variant B of the tucked strip (restore zone across the strip, a 56 px Close band at the screen edge) after the three variants were drawn; D4 and AC2 rewritten to match.
