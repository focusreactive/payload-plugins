# Busy buttons show progress

Source: 2026-12-17-busy-buttons.source.local.md
Next: sp-task

## Problem

A translator admin button that sends a request (retry, cancel, run now, add all, translate) becomes inert while the request is in flight, and most of them show nothing else: the editor clicks and sees no sign that anything is happening. Only the "Translate" button draws a spinner today, and it draws it by itself, not through the shared button. The spinner is wanted on every such button, drawn once in the shared reasoned button, covering the wait for the server's answer only (the run mark already shows the translation itself).

## Codebase map (all under `packages/payload-plugin-translator/src/client/`)

- `shared/ui/ReasonedButton/ReasonedButton.tsx` — wraps `Button`. `busy` is only `aria-busy` + `aria-disabled` and "not operable" (click swallowed); it renders `children` untouched. It has no notion of an icon. Index `ReasonedButton/index.ts`. Tests in `ReasonedButton/__tests__/` (`props`, `note`).
- `shared/ui/TranslateButton/TranslateButton.tsx` + `styles.module.scss` — the only place a spinner exists: when `busy`, it renders `<span class=mark><span class=spinner/></span>` in place of `<TranslateGlyph/>`, text stays. `.mark` sizes 14px, 12px (`.sm`), 16px (`.iconOnly`); `.spinner` is a 2px ring, `elevation-200` with an `elevation-800` top, `spin 0.8s linear infinite`; no `prefers-reduced-motion` rule. Test: `TranslateButton/__tests__/TranslateButton.test.tsx` ("shows a spinner in the icon's place while busy and keeps its words"). `TranslateButton.types.ts` omits `$isLoading` and `$startContent` from its props.
- `shared/ui/ReasonedIconButton/ReasonedIconButton.tsx` — icon-only button (`close`, `retry`) over `ReasonedButton`, `$isIconButton`, icon passed as `children`, `label` is the `aria-label` and the hint text. Used by `CancelQueued.tsx` (label is "Cancelling…" while `cancel.busy`, so it already has the busy label) and `RetryFailed.tsx` (label is always `Retry N failed`, no busy label: that is the "Retrying…" gap). Tests: `runStatusStrip.test.tsx` ("is busy while the request runs" finds the busy button by name `Retry 1 failed`).
- `shared/ui/Button/Button.tsx` — `$isLoading` swaps all children for `<Loading>`; no caller passes it (grep over `src`: only `Button.tsx` and an `Omit` in `TranslateButton.types.ts`). `$startContent` also has no caller (not in scope; see Open Questions).
- `shared/ui/Loading/{Loading.tsx,barCount.ts,styles.module.scss,index.ts,__tests__/barCount.test.ts}` — used only by `Button.tsx`; to delete with its test.
- Busy callers (verified): `features/run-bar/ui/RunButton.tsx` (`busy: pressed`; the pressed button also swaps its text to a pending word — "Starting…", "Rebuilding…", "Running…", "Cancelling…", "Retrying…" — and renders `TranslateButton` for `start`, plain `ReasonedButton` for the rest, i.e. text-only); `widgets/bulk-translation-dashboard/ui/CancelQueued.tsx`, `RetryFailed.tsx` (icon-only, run status strip via `RunStatusStrip.tsx`); `DocumentsSection.tsx` ("Add all…", text-only `ReasonedButton`); `CollectionRunBar.tsx` ("Translate · N" `TranslateButton`). Also `widgets/translate-field-control/ui/ControlBody.tsx` passes `busy` to `TranslateButton` while the provider translates a field — that is the long translation itself, and it keeps its spinner.
- Other `ReasonedButton` users that never pass `busy`: `ConfirmDialog.tsx`; `TranslateButton` users `PanelToggle.tsx`, `TranslateDocument.tsx`.
- Guards: `__tests__/designRulesHold.test.ts` restricts what `shared/ui/ReasonedButton` and `TranslateButton` may import (no Radix, no `InfoPopover`/`MoreMenu`) and what `ConfirmDialog` imports (`react`, `react-dom`, `SideDrawer|ReasonedButton|Button` index); a new shared part imported by `ReasonedButton` must not break these.
- Reuse: the spinner CSS and the `.mark` size classes already exist in `TranslateButton/styles.module.scss`; `shared/ui/ColorIndicator/styles.module.scss` and `RunMark` carry the project's `prefers-reduced-motion` pattern.
- Constraints: plugin UI rules (skill `payload-plugin-ui`): Payload CSS variables only. A new package export is not needed (internal parts). README: no host-visible change, no update.
- Prior art: none for a busy spinner; `docs/plans/2026-12-17-run-indicator.md` and `2026-12-15-bulk-run-status-strip.md` define the strip and the run marks this one must not duplicate.

## Requirements

- R1 (in) When a `ReasonedButton` is `busy`, the spinner (a ring) replaces the button's icon and the text stays, so the button's width does not change. Done once in `ReasonedButton`, not per caller.
- R2 (in) Every busy button listed below shows it: Retry and Cancel in the run status strip; Run now, Cancel and Retry in the document panel; "Add all…" and Translate in the bulk panel.
- R3 (in) The ring spinner lives in `shared/ui` as its own part, and `TranslateButton` uses it instead of drawing its own; its look and sizes stay as they are today.
- R4 (in) `$isLoading` is removed from `Button`, and the `Loading` bars and their test are removed.
- R5 (in) The spinner shows the wait for the request only; it is not tied to the run's translation, which the run mark shows.
- R6 (in) The Retry icon button's label reads "Retrying…" while busy, as Cancel's reads "Cancelling…".
- R7 (in) [inferred] The spinner appears only after a short delay (about 300 ms) of being busy, so a fast request does not flash it — rests on: the owner asked to consider the delay, and the button is already inert from the first moment, so a delay costs nothing in safety.
- R8 (in) [inferred] A text-only busy button (no icon: Run now, Cancel, Retry in the document panel; "Add all…") shows the spinner in front of its text; the button grows by the spinner's width. Icon-only and icon-plus-text buttons keep their width — rests on: R1 asks the spinner to replace an icon, and a text-only button has none, while R2 requires these buttons to show progress.
- R9 (in) [inferred] The spinner stops turning under `prefers-reduced-motion: reduce` and still marks the button as busy (the ring stays still) — rests on: the plugin's other moving marks (`ColorIndicator`, `SideDrawer`) honour that setting.
- R10 (in) The work stays on branch `feat/translator-run-status-strip` and goes in the same single PR to main.
- R11 (out) Showing progress of the translation itself (the run mark does it), changing the pending words `RunButton` already shows, the field control's own translating state, and buttons that never run an async action.

## Non-functional scan

- Performance: N/A — a CSS animation and one timer per busy button.
- Security / access control: N/A — no endpoint, access or request change.
- Accessibility: relevant — `aria-busy` is kept; the spinner is decorative (`aria-hidden`), the "Retrying…" label gives the screen reader the word; reduced motion (R9).
- i18n: N/A — the plugin's admin strings are English literals, "Retrying…" follows that.
- Observability: N/A.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1, R3 | A busy `ReasonedButton` with an icon renders the spinner where the icon was and keeps its text; its icon is not rendered | `ReasonedButton` component test (after the delay) |
| AC2 | R1, R3 | `TranslateButton` busy renders the shared spinner, no own spinner class remains in its stylesheet | updated `TranslateButton.test.tsx`; grep of the stylesheet |
| AC3 | R2 | The strip's Retry and Cancel, the document panel's Run now, Cancel and Retry, the bulk panel's "Add all…" and Translate each show the spinner while their request runs | tests per widget (`runStatusStrip`, `RunButton`, `bulkPanel`), plus a walk in `apps/dev` |
| AC4 | R4 | No file under `src` references `$isLoading`, `Loading` or `barCount`; `Button.tsx` no longer imports `Loading`; the `Loading` folder is gone; `check-types` and lint pass | grep, `bun run check-types`, `bun run lint` |
| AC5 | R5 | The spinner is shown for the request's duration only: it disappears when the request settles, even though the run keeps going | test with a held and then released request (like "is busy while the request runs") |
| AC6 | R6 | While Retry-all is busy the icon button's accessible name and hint are "Retrying…"; when idle it is `Retry N failed` | `runStatusStrip.test.tsx` |
| AC7 | R7 | Busy for less than the delay shows no spinner; busy past it shows the spinner; the button is inert and `aria-busy` from the first moment | `ReasonedButton` test with fake timers |
| AC8 | R8 | A text-only busy button shows the spinner before its text; with no icon nothing else is removed | `ReasonedButton` test |
| AC9 | R9 | The spinner's stylesheet turns the animation off under `prefers-reduced-motion: reduce` | stylesheet check like `RunMark.test.tsx` |
| AC10 | R1 | Negative: a not-busy `ReasonedButton` (idle or disabled with a reason) renders no spinner, and a click on a busy one does not call `onClick` | `ReasonedButton` tests |
| AC11 | R11 | The field control's translating button still shows its spinner and keeps its text after the shared part replaces the old one | `TranslateFieldControl.test.tsx` (existing "is busy while the provider is asked"; waits out the delay) |
| AC12 | R10 | Commits stay on `feat/translator-run-status-strip`; no new PR | `git branch`, PR list |

## Open Questions

1. **How the button knows its icon** *[non-blocking]* — `ReasonedButton` renders children as given, so "replace the icon" needs a place where the icon is named (a prop, or the spinner placed before text and the icon hidden). Matters because: choosing wrong changes every caller's markup; the task's contract decides, recommended: one optional `icon` slot on `ReasonedButton`, with `TranslateButton` and `ReasonedIconButton` passing theirs.
2. **Text-only button** *[non-blocking]* — decided as R8 (spinner in front, width grows). Matters because: the owner's "width does not jump" cannot hold without an icon; alternative is to reserve the spinner's room always, which shifts every idle button.
3. **Delay also in the field control and `TranslateButton`** *[non-blocking]* — with a ~300 ms delay in the shared part, the field control's translating button shows the glyph for the first 300 ms; its test `hasIcon(busy) false` has to wait. Matters because: acceptable but changes an existing assertion; recommended: accept.
4. **`$startContent`** *[non-blocking]* — also has no caller; the owner named only `$isLoading`. Recommended: leave it, mention in the PR.
5. **Failure/empty states** — a failed request ends busy at once (the caller sets `busy` false), so the spinner goes with it; nothing extra. Concurrency: two busy buttons at once is already prevented by `RunButton`'s `WAITING` reason.

Blocking questions: none.

## Risks & Constraints

- `designRulesHold` import limits on `ReasonedButton`/`TranslateButton`: the new spinner part must be a plain import.
- Tests that read a button by name while busy (`Retry 1 failed`) change with R6.
- Timer in a shared component needs cleanup on unmount and on `busy` turning false.

## Readiness

0 unresolved `[blocking]` questions; 0 IN requirements without a criterion (R10 is AC12, R11 is out). Soft spot: R8 is a choice the owner did not state.

## Suggested Next Step

Ready for `/sp-task` — structure only (one shared part, a handful of callers).
