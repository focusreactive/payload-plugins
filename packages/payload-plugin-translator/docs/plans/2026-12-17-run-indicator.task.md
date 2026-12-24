Requirements: 2026-12-17-run-indicator.md

# One run-state mark across the translator admin

## Requirements / Task restatement

Replace the five different drawings of a run's state (Lucide icons in the strip and list chips, a blue dot for both queued and translating in bulk panel rows, a gray filled dot for queued in the document panel) with one small mark: queued is a hollow gray ring, translating a filled blue dot that pulses, failed a filled red dot. Only translating animates, and not under reduced motion. The text, count or tooltip beside each mark stays. The three Lucide run icons are deleted. The list column's read also refetches on window focus, so it agrees with the document panel after a tab switch.

## What already exists — platform · installed · project · verdict

- Platform: a ring is plain CSS (`border`, transparent background); reduced motion is `@media (prefers-reduced-motion: reduce)`, already used once in `shared/ui/SideDrawer`.
- Installed: TanStack Query's `refetchOnWindowFocus: "always"` is already used by `useDocumentTranslationState`.
- Project: `shared/ui/ColorIndicator` is the 8px dot with the pulse (`$animated`), shared with the document trigger marker and the amber "No news" state. The mark is built on it.
- Verdict: extend `ColorIndicator` with a ring look and reduced motion; add one thin mapping component for the three run states; no new dependency.

## Decisions

1. **One mapping from run state to dot, in a new `shared/ui/RunMark/RunMark.tsx` taking `kind: "queued" | "translating" | "failed"`.** Chosen over each caller choosing `$color`/`$animated` itself (the zero option). Constraint: the disagreement this task fixes came from four callers choosing separately (DocumentRow draws queued blue, LocaleStatus draws it gray filled); R1 asks for one mark for the plugin. Four real callers exist (`RunMarks`, `TranslationStatusCell`, `DocumentRow`, `LocaleStatus`), and `shared` is below every layer that uses it.
2. **The ring is a new look of `ColorIndicator` (`$color="ring"`), not a new element.** Chosen over a separate ring component. Constraint: R1 says built on `ColorIndicator`; one stylesheet then holds all dot looks and the one reduced-motion rule. The existing `gray` look keeps no caller after `LocaleStatus` moves to the ring and is removed with it; it has no other user.
3. **The ring colour is a Payload elevation variable near 400, 1.5px border, transparent fill, `box-sizing: border-box`.** Chosen over the design's literal `#8a8a8a`. Constraint: the plugin uses only Payload variables; the ring must stay visible on the queued pill (`--theme-elevation-50`) and in dark theme, which the walk (AC12) checks.
4. **Reduced motion is one rule in `ColorIndicator`'s stylesheet that turns the pulse off.** It also reaches the document trigger marker (`PanelStatusMarker`); accepted, because that dot's colour and text carry the meaning. Rejected: a rule only for the run mark, which would leave one pulsing dot under reduced motion.
5. **`ColorIndicator` becomes `aria-hidden`.** The dot is decorative everywhere it is used, as text or a `title`/`aria-label` on the host carries the meaning (R5). This lets `RunMarks` and `TranslationStatusCell` drop their `aria-hidden` wrapper spans and the `.glyph`/`.mark` icon-sizing styles that only served the icons.
6. **Document trigger marker and the amber "No news since" dot stay as they are.** `PanelStatusMarker` is a per-document aggregate and the amber dot is a different state; neither is among the three run states.
7. **The list read (`useListTranslationState`) and the bulk panel's selection read (`useSelectionListState`) get `refetchOnWindowFocus: "always"`.** Chosen over leaving the app-wide `false`. Constraint: the Finding in the definition names the missing focus refetch as the cause of the list/panel disagreement; both reads have the same cadence and the same gap. The selection read is included because it is the same defect on the same data; the owner may drop it (open question 3).
8. **No new public export.** Everything is internal to `src/client`; `src/index.ts` and the README are unchanged (no host-visible behaviour change).

Shape check: `RunMark` takes one prop; no field added to a published type; no optional parameter added to an exported function beyond the existing `ColorIndicator` props. Not fired.

New surface: `RunMark` (four callers named in decision 1). Written contract: none. Escalate: no.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R2, R3 | `RunMark` renders a ring with no fill for `queued`, a filled blue dot for `translating`, a filled red dot for `failed`, each decorative (`aria-hidden`) | new `shared/ui/RunMark/__tests__/RunMark.test.tsx`: `bunx vitest run src/client/shared/ui/RunMark` (from the package) asserting the look class of each kind | exit 0, three kinds asserted; red before the change |
| AC2 | R2 | The ring look is hollow: the stylesheet sets a transparent background and a border for it | same test file reads `ColorIndicator/styles.module.scss` and asserts the `ring-indicator` rule has `background: transparent` and a `border` | exit 0; red before the change |
| AC3 | R4 | Only `translating` carries the animation class, and the stylesheet turns the animation off under `prefers-reduced-motion: reduce` | same test file: class asserted per kind; stylesheet read asserts the `@media (prefers-reduced-motion: reduce)` block sets the animation to none | exit 0; red before the change |
| AC4 | R5 | Strip mark, list chip, bulk row and locale row each still show their count, word or tooltip next to the mark | updated and existing suites: `runStatusStrip.test.tsx`, `bulkPanel.runs.test.tsx`, `TranslationStatusCell.test.tsx`, `LocaleStatus.test.tsx` | exit 0 |
| AC5 | R6, R8 | The strip and the "In this collection" box show the three marks with their counts and no `svg` | `bunx vitest run src/client/widgets/bulk-translation-dashboard` with assertions of a queued ring, a translating animated dot, a failed dot and no `svg` in the marks | exit 0; red before the change |
| AC6 | R7 | A list chip for a queued, translating and failed locale shows the ring, the animated dot and the red dot; its `title` is unchanged | `TranslationStatusCell.test.tsx` | exit 0; red before the change |
| AC7 | R8 | A queued document row in the bulk panel shows the ring, not a blue dot; a translating row shows the animated blue dot | `bulkPanel.bar.test.tsx` (existing `dotOf` cases extended) | exit 0; red before the change |
| AC8 | R9 | A queued locale row in the document panel shows the ring; translating and failed keep the animated blue and the red dot | `LocaleStatus.test.tsx` | exit 0; red before the change |
| AC9 | R10 | No file under `src` names `QueuedIcon`, `TranslatingIcon` or `FailedIcon`; the three files are gone; the `gray` dot look and the styles that only served the icons are gone | `grep -rn "QueuedIcon\|TranslatingIcon\|FailedIcon" src` empty; `ls` of the three files fails; `bun run check-types` and `bun run lint` | grep empty, both commands exit 0 |
| AC10 | R12 | The definition's Finding names, for the list column and the document panel, the endpoint, the poll and the derivation of queued versus translating, with file references | read the Finding against the cited files | each cited file and symbol exists and says what the Finding says |
| AC11 | R14 | With a live run, a window focus event makes the list read refetch, like the document read, and the selection read as well | new cases in `entities/translation/__tests__/documentReadOnFocus.test.tsx` (the existing case asserting the list read does not refetch is changed to assert that it does) | exit 0; red before the change |
| AC12 | R14 | Negative: a list with no ids still sends no request after a focus event | same file | exit 0 |
| AC13 | R2, R3, R4 | The ring is visible and the pulse is only on translating, on the queued pill in light and dark theme, and the pulse stops with reduced motion on | walk on `apps/dev` with a queued, a translating and a failed run (browser; layout and contrast are not visible to a component test) | the three marks seen in both themes; pulse seen to stop under emulated reduced motion |
| AC14 | — | No regression in the package | `bun run test` and `bun run check-types` and `bun run lint` from the package | all exit 0 |

## Pre-flight

Run on the untouched tree, from `packages/payload-plugin-translator`.

- AC1, AC2, AC3: `RunMark` does not exist, the ring rule and the reduced-motion rule are absent in `ColorIndicator/styles.module.scss` — fail now — change.
- AC4: `bunx vitest run src/client/widgets src/client/entities/translation/__tests__/documentReadOnFocus.test.tsx` — 41 files, 464 tests pass — invariant.
- AC5 to AC8: the strip and chips draw Lucide `svg`s, the bulk row draws a blue dot for queued, the locale row a gray filled dot; the new assertions fail on that — change.
- AC9: `grep -rln "QueuedIcon\|TranslatingIcon\|FailedIcon" src` lists five files (the three icons, `RunMarks.tsx`, `TranslationStatusCell.tsx`) — fails now — change. `check-types` and `lint` not re-run for this line; AC14 is the whole-package run at the end.
- AC10: the cited files exist in the tree (read in this contract's investigation) — invariant.
- AC11: the existing focus test asserts the list read is called once after a focus event — it would fail against the new expectation — change. AC12: no ids, no request, holds now (`skipToken`) — invariant.
- AC13: needs the dev stand; not run now — change.
- AC14: the suites above pass; the full-package run is done at the end.

## Risk notes

- Risk: low. UI-only, no route, access, data or schema change; one extra refetch on focus of an existing read.
- Size: normal. Reason: it changes the shared `ColorIndicator` (reached also by the document trigger marker) and the data-reading hooks, touches five widgets and entities, and AC13 needs a browser walk for what jsdom cannot see.
- The status pills in the strip and chips are tinted by state; the ring sits on the queued pill's light background and must stay readable (AC13).
- `RunMarks`' `.mark > span` rule pads the direct child spans; removing the `.glyph` wrapper changes which child that rule hits, so the pill spacing must be checked in the walk.
- `ColorIndicator` becoming `aria-hidden` reaches `PanelStatusMarker`, whose host button carries the accessible name; to be confirmed in its test.
- The Finding on the list/panel disagreement is read from the code, not reproduced on the stand.

## Open questions

1. [non-blocking] Should the bulk panel's selection read get the focus refetch too (decision 7)? Recommended: yes, same defect and same cadence.
2. [non-blocking] Should the document trigger marker (`PanelStatusMarker`) show the ring for a queued run? Recommended: no, it is an aggregate and not a per-locale state.
3. [non-blocking] Should the amber "No news since" dot stay as is? Recommended: yes, it is not one of the three states.

None blocking.

## Decisions by the owner

2026-12-17 — approved by the owner: build as written.
