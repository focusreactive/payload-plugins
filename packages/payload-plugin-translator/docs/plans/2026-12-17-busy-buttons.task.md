Requirements: 2026-12-17-busy-buttons.md

# Busy buttons show progress — contract

## Requirements / Task restatement

Every translator admin button that waits for a server answer (`busy`) shows a ring spinner, drawn once inside `ReasonedButton`. The spinner replaces the button's icon and the text stays, so an icon button keeps its width; a text-only button gets the spinner in front of its text. The spinner appears after about 300 ms of being busy, stops turning under reduced motion, and lives in `shared/ui` as its own part that `TranslateButton` also uses. The dead `$isLoading` path in `Button` and the `Loading` bars are removed. The Retry icon button reads "Retrying…" while busy. The spinner covers the wait for the request only, not the translation run (the run mark shows that). All on the existing branch, in the existing single pull request.

## What already exists

- Platform: a CSS `@keyframes` ring; nothing else needed.
- Installed libraries: none provides a button spinner in this package; `@payloadcms/ui` has a `Button` but the plugin deliberately wraps its own `shared/ui/Button`.
- Project: the ring already exists as `.spinner` in `shared/ui/TranslateButton/styles.module.scss` (2px ring, `elevation-200` with an `elevation-800` top, `spin 0.8s linear infinite`), with `.mark` size classes 14 / 12 (`sm`) / 16 (`iconOnly`). The reduced-motion pattern is in `shared/ui/ColorIndicator/styles.module.scss` and is tested in `RunMark.test.tsx`. Fake-timer tests exist (`followListSelection.test.tsx`). `Button.$isLoading` and `Button.$startContent` have no caller; `Loading` is used only by `Button`.
- Verdict: reuse the existing ring and move it to its own part; add one slot and one timer in `ReasonedButton`; delete `$isLoading` and `Loading`. No new dependency.

## Decisions

1. **The icon is named by an optional `icon` slot on `ReasonedButton`** (rendered before `children`). While the spinner shows, the spinner is rendered in the slot's place; otherwise the icon is. `TranslateButton` passes its glyph as `icon`; `ReasonedIconButton` passes its icon as `icon` and no children. Lost: hiding the icon by CSS or by position (the caller's markup stays opaque, the button cannot know what to remove, width jumps); reviving `Button.$startContent` (unused, lives a layer below the reasoned button, and the reasoned button must own the busy state); every caller drawing its own spinner (the thing this task removes). Cites: `ReasonedButton` renders `children` untouched and has no notion of an icon; five callers need the same behaviour.
2. **The ring is its own part `shared/ui/Spinner/`** (`Spinner.tsx`, `styles.module.scss`, `index.ts`), decorative (`aria-hidden`), sized by the custom property `--spinner-size` (default 14px). `TranslateButton`'s size classes set it to 12px (`sm`) and 16px (`iconOnly`); `ReasonedIconButton`'s stylesheet sets 16px. The ring's colours, thickness and speed are copied unchanged, so its look stays. Lost: Spinner taking a `size` prop (a second place that names pixel sizes next to the `.mark` classes that already do). Cites: the ring and `.mark` sizes exist in one stylesheet today; `designRulesHold` allows a plain relative import into `ReasonedButton` and `TranslateButton`.
3. **The delay lives in `ReasonedButton`** as one small hook in its own file beside it, which turns true 300 ms after `busy` becomes true and false at once when it ends, clearing its timer on unmount. `ReasonedButton` swaps icon for spinner on that flag, not on `busy`. Inertness and `aria-busy` follow `busy` from the first moment (unchanged). Lost: the delay inside `Spinner` (the icon would already be gone, leaving a gap); no delay (a fast request flashes a ring). Cites: R7; the button is inert from the first moment, so the delay costs no safety.
4. **A text-only busy button shows the spinner in front of its text and grows by its width** (R8). Lost: always reserving the spinner's room (shifts every idle button). Cites: an icon cannot be replaced where none exists, while R2 requires these buttons to show progress.
5. **Reduced motion:** `Spinner`'s stylesheet sets `animation: none` under `prefers-reduced-motion: reduce`; the ring stays visible and still. Cites: `ColorIndicator`, `SideDrawer`.
6. **Retry's label:** `RetryFailed` passes `Retrying…` as the label while `busy`, `Retry N failed` otherwise, as `CancelQueued` already does for "Cancelling…". Cites: `aria-label` and the hint come from `label`.
7. **Removal:** `$isLoading` and its `Loading` import leave `Button.tsx`; the `shared/ui/Loading/` folder (component, `barCount`, stylesheet, index, its test) is deleted; `$isLoading` leaves the `Omit` in `TranslateButton.types.ts`. `$startContent` stays (the owner named only `$isLoading`); the pull request says so.
8. **The field control keeps its spinner**, now the shared one; the 300 ms delay applies to it too, so its existing "busy" assertion waits the delay out. Cites: that button's busy is the provider call, and a delay changes only the first 300 ms.
9. **No export from `src/index.ts`, no README change:** all parts are internal and nothing a host sees changes. `Spinner/index.ts` exports only `Spinner`, imported by `ReasonedButton`.

New surface: `Spinner` (callers: `ReasonedButton` now; `TranslateButton` reaches it only through `ReasonedButton`; the stylesheet size variable is the second consumer), `ReasonedButton` gains `icon`. Shape check: one optional prop is added to a component that is not published (`src/index.ts` does not export it), so no second shape is needed. Written contract owed by any unit: none beyond the criteria below. Escalate to a design: no (one shared part and a handful of callers, inside the client's `shared` and its consumers; no new seam).

## Acceptance Criteria

Paths are under `packages/payload-plugin-translator/src/client/`. Tests run with `npx vitest run <path>` from the package.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R3 | A busy `ReasonedButton` with an `icon` renders the spinner where the icon was and keeps its text; the icon is not rendered | new test in `shared/ui/ReasonedButton/__tests__/` (after advancing fake timers past the delay) | exit 0, the case runs |
| AC2 | R1, R3 | `TranslateButton` busy renders the shared spinner and keeps its words; its stylesheet has no `.spinner` rule or `spin` keyframes | updated `TranslateButton/__tests__/TranslateButton.test.tsx`, and `grep -c "spinner\|@keyframes" shared/ui/TranslateButton/styles.module.scss` | test green; grep prints 0 |
| AC3 | R2 | Each of these shows the spinner while its request is pending: strip Retry and Cancel; document panel Run now, Cancel, Retry; bulk panel "Add all…" and "Translate · N" | tests in `widgets/bulk-translation-dashboard/ui/__tests__/runStatusStrip.test.tsx`, `bulkPanel.bar.test.tsx`, `features/run-bar/ui/__tests__/RunButton.test.tsx`; then one walk in `apps/dev` over the document panel and the bulk panel with a slowed request | tests green; in the walk the ring is seen on each named button and gone when the request settles |
| AC4 | R4 | Nothing under `src` references `$isLoading`, `Loading` (the bars) or `barCount`; `Button.tsx` no longer imports `Loading`; the `shared/ui/Loading/` folder is gone; types and lint pass | `grep -rn '\$isLoading\|barCount\|ui/Loading' src` (empty), `ls src/client/shared/ui/Loading` (not found), `npm run check-types`, `npm run lint` | grep empty, ls fails, both commands exit 0 |
| AC5 | R5 | The spinner shows only while the request is pending: with the request released, it disappears at once even though the run is still live (its run mark remains) | test in `runStatusStrip.test.tsx` that holds then releases the retry request, like the existing "is busy while the request runs" | green |
| AC6 | R6 | While Retry-all is busy the icon button's accessible name and hint read "Retrying…"; idle it reads `Retry N failed` | `runStatusStrip.test.tsx`, name queries before and during busy | green |
| AC7 | R7 | Busy for less than 300 ms shows no spinner and the icon stays; past 300 ms shows the spinner; the button is inert with `aria-busy` from the first moment; a busy that ends before the delay leaves no timer running | `ReasonedButton` test with fake timers (advance 299 ms then 1 ms; unmount while pending) | green |
| AC8 | R8 | A busy button with no `icon` shows the spinner before its text and its text is still present | `ReasonedButton` test | green |
| AC9 | R9 | The spinner's stylesheet turns its animation off under `prefers-reduced-motion: reduce` | stylesheet test in `shared/ui/Spinner/__tests__/`, same form as the `RunMark.test.tsx` reduced-motion case | green |
| AC10 | R1 | Negative: an idle button and a button disabled with a reason render no spinner; a click on a busy one does not call `onClick` | `ReasonedButton` tests | green |
| AC11 | R11 | The field control's translating button still shows a spinner and keeps its words once the shared part replaces the old one | existing "is busy while the provider is asked" in `widgets/translate-field-control/ui/__tests__/TranslateFieldControl.test.tsx`, updated to wait out the delay | green |
| AC12 | R10 | Work stays on `feat/translator-run-status-strip`; no new pull request | `git branch --show-current`; `gh pr list --head feat/translator-run-status-strip` | the branch name; at most the one existing PR |
| AC13 | — | The whole package suite and the client layering guards still pass | `npx vitest run` in the package (includes `designRulesHold`, `layersHold`, the file-size ceilings) | exit 0 |

## Pre-flight

Run against the untouched tree on 2026-12-17.

- AC1, AC7, AC8, AC10 (new `ReasonedButton` tests) — the tests do not exist; the unit has no `icon` and no delay, so they will fail by construction. change.
- AC2 — `grep -c "spinner\|@keyframes" shared/ui/TranslateButton/styles.module.scss` now finds the `.spinner` rule and `spin` keyframes (nonzero), so it fails now. change.
- AC3, AC5, AC6, AC9, AC11 — assertions for the new behaviour are not written; the checked behaviour does not exist yet (Retry's label is always `Retry N failed`, no spinner in any caller but `TranslateButton`). AC11's existing assertion passes now, which is the invariant half (spinner and words present); the delay wait is added by the change. change (AC11 also invariant).
- AC4 — `grep -rln '\$isLoading\|barCount\|shared/ui/Loading' src/client` lists `Loading.tsx`, `barCount.test.ts`, `TranslateButton.types.ts`, `Button.tsx`, so it fails now; the `Loading` folder exists. change.
- AC4 types and lint, AC13 — `npx vitest run src/client/shared/ui src/client/features/run-bar src/client/widgets/bulk-translation-dashboard src/client/widgets/translate-field-control src/client/__tests__`: 53 files, 550 tests passed; `npm run check-types` exit 0. invariant, passes now. (The full-package `npx vitest run` and `npm run lint` are not run here; they are run in verification and recorded then.)
- AC12 — current branch is `feat/translator-run-status-strip`. invariant.

## Risk notes

- Risk: low. A shared button used by many panels, but the change is additive for callers that pass no `icon`, covered by a large existing suite (550 tests across the touched folders pass now), and no data, access or endpoint is touched.
- Size: normal. A new shared part, a changed shared component, deletions across a layer, and a browser walk named by AC3 (layout and real timing, which a component test cannot see).
- `designRulesHold` limits what `ReasonedButton` and `TranslateButton` may import: `Spinner` must be a plain relative import with no Radix, `InfoPopover` or `MoreMenu`.
- Tests that find a button by name while busy (`Retry 1 failed`) change with the new label.
- The timer must be cleared on unmount and when `busy` ends.
- The text-only spinner appears 300 ms after the click, so the button widens late; neighbours in a row can shift once. Accepted by decision 4.
- `ReasonedButton` and its folder must stay under the file-size ceilings (80 statements, 8 functions per file), one component or hook per file.

## Open questions

1. [non-blocking] Where the icon is named — decided as decision 1 (an `icon` slot). Recommended: as decided.
2. [non-blocking] Text-only buttons — decided as decision 4 (spinner in front, width grows). Recommended: as decided; the owner may prefer to reserve room instead.
3. [non-blocking] The delay also reaches the field control's translating button, so its glyph shows for the first 300 ms. Recommended: accept (decision 8).
4. [non-blocking] `$startContent` has no caller either and is left in place. Recommended: leave it, mention it in the pull request.

## Decisions by the owner

2026-12-17 — approved by the owner: build as written.
