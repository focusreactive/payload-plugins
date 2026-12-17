# One tooltip look in the translator admin

Source: 2026-12-17-tooltips-unify.source.local.md
Next: sp-task

## Problem

The translator admin shows hint text in three different looks. A dark gray chip appears on hover over the run counts ("25 documents failed") and over the icon buttons of the run status strip; a light box with a border opens on click of the ⓘ icon ("0 pages · 3 locales ⓘ" and eight more help icons); and the browser's own `title` tooltip appears on list chips, tags, the panel button and a few other places. An editor sees one product with three kinds of hint. The wanted result is one look, our own if it can be built well, Payload's own tooltip as the fallback.

## Inventory (all under `packages/payload-plugin-translator/src/client/`)

| Kind | Where | Look and behaviour today |
|---|---|---|
| Payload `Tooltip` through `shared/ui/Hint` | `shared/ui/ReasonedIconButton` (Cancel, Retry in the run status strip), `widgets/bulk-translation-dashboard/ui/RunMarks.tsx` (the "N documents failed / queued / translating now" counts) | Payload's dark chip (`elevation-800`; `elevation-100` in light theme), 2px radius, one line, no border. Opens on hover and focus, 350 ms delay. Not portaled: positioned inside the hovered element's parent. Payload hides it under 1024 px wide (`mid-break`). The hovered count `li` is not focusable, so keyboard users never get it (a visually hidden word carries the meaning). |
| Radix popover through `shared/ui/InfoPopover` | `features/run-bar/ui/RunRules.tsx`, `features/translate-fields/ui/WholeDocument.tsx`, `widgets/translate-document/ui/TranslationsPanel.tsx` (tag legend), `widgets/bulk-translation-dashboard/ui/CollectionRunBar.tsx` ("0 pages · 3 locales ⓘ"), `UnmatchedAnswersSection.tsx`, `entities/translation/ui/LocaleStatus`, `FieldTree/TreeItem.tsx` (two), `FieldTree/UnlinkedListAnswers.tsx` | Click or tap on an ⓘ icon, closes on outside click or Esc. Light box: `elevation-50` fill, 1px `elevation-150` border, `elevation-800` text, 12px, 280 px max, portaled, collision-aware, arrow, `--style-radius-s`. Holds rich content (a legend, lists). Its stylesheet comment says "Same bubble as the Tooltip", which is not true any more. |
| Native `title` | `features/run-bar/ui/BarLine.tsx` (full text only when cut), `widgets/translation-status-column/ui/TranslationStatusCell.tsx` (each locale chip: "<locale> — <says>"), `entities/translation/ui/Tag/Tag.tsx` (`meaning`), `widgets/translate-document/ui/TranslateDocument.tsx` (panel button, text equals the aria-label tail), `widgets/translate-document/ui/LocaleToggle.tsx` (locale name), `widgets/translate-field-control/ui/ControlBody.tsx` (error message; field name on the translate button), `shared/ui/ColorIndicator` (`title` prop, no caller passes it) | The browser's own box: about a second delay, system look, not themed, never on touch or keyboard. |

Packages: `@payloadcms/ui` 3.90.1 `Tooltip` is a plain absolutely positioned `aside` (`dist/elements/Tooltip/index.js`, `index.scss`); `@radix-ui/react-popover` 1.3.2 is the translator's only Radix dependency; `@radix-ui/react-tooltip` 1.4.4 is present in the repository's `node_modules` but is not a dependency of any package here.

## Codebase map

- `shared/ui/Hint/{Hint.tsx,styles.module.scss,index.ts,__tests__/Hint.test.tsx}` — the hover wrapper over Payload's Tooltip; the test mocks `@payloadcms/ui`'s `Tooltip`.
- `shared/ui/InfoPopover/{InfoPopover.tsx,styles.module.scss}` — the bubble styles (`.content`, `.arrow`, `fadeIn`) that the ⓘ look comes from.
- Consumers listed in the inventory; none needs a new package export (internal parts only).
- Guards in `__tests__/designRulesHold.test.ts`: `@radix-ui/react-popover` may be imported only from `MoreMenu` and `InfoPopover`; `ReasonedButton`/`TranslateButton` must not import any `@radix-ui/*`, `InfoPopover` or `MoreMenu` (a not-operable button explains itself in text, not in a popover). A new Radix import needs this test widened deliberately, and `ReasonedIconButton` (which wraps `ReasonedButton` in `Hint`) stays outside `ReasonedButton`, so the rule still holds.
- Tests that read the current look: `Hint.test.tsx`, `runStatusStrip.test.tsx`, any test that finds an element by `title` (to be checked by the task).
- Constraints: skill `payload-plugin-ui` — Payload CSS variables only, controls get a name, keyboard-operable, focus visible, no hand-written ARIA roles where a library implements the pattern, 150 ms ease motion, no decoration. Tokens for a floating panel: `--style-radius-l` is the radius for floating panels, `--style-radius-s` the current popover radius.
- Prior art: `2026-12-17-run-indicator.md` (one dot mark) and `2026-12-17-busy-buttons.md` (one spinner) are the same kind of change on this branch — one shared part, callers move to it. No earlier tooltip plan found (`ls docs/plans`, `git log` on `Hint`: only the status strip commit).

## External dependencies

- `@payloadcms/ui` `Tooltip` — the fallback. Evidence: `node_modules/@payloadcms/ui/dist/elements/Tooltip/index.js` and `index.scss`. Limits confirmed there: not portaled (an ancestor with `overflow` clips it, and the list-view cell and drawers have such ancestors), hidden below 1024 px (`@include mid-break { display: none }`), `white-space: nowrap`, text only in practice, 2px radius, a `title` attribute copied onto its own `aside`.
- `@radix-ui/react-tooltip` — the way to build "ours" with delay, focus and Esc handling, portal and collision flipping. Evidence: version 1.4.4 in `node_modules/@radix-ui/react-tooltip/package.json`; it is the sibling of the already-used `react-popover`. Adding it is a new runtime dependency of the package (and a lockfile change): to confirm at install, not assumed.

## Requirements

- R1 (in) Every hint in the translator admin has one look: the same fill, border, text, radius, size, width limit, arrow, shadow and motion, in light and dark theme.
- R2 (in) The three kinds are covered: the hover labels (`Hint`: run counts, strip icon buttons), the click disclosures (`InfoPopover`), and the native `title` tooltips that carry information (list chips, tags, panel button, locale name, cut status line, error and field-name titles).
- R3 (in) The look is our own, built from Payload CSS variables and shared by one definition, if it can be made to work well: portaled so no overflow clips it, flips at the edge of the screen, opens on hover and on keyboard focus, closes on Esc and on leaving, works at every window width including under 1024 px. If that cannot be met, the fallback is Payload's `Tooltip` look for the hover labels and the same look for the click disclosures.
- R4 (in) [inferred] The click disclosures stay click or tap and keep their rich content: unifying the look does not turn them into hover tooltips — rests on: the disclosures hold legends and lists, and open on touch, which a hover tooltip cannot serve.
- R5 (in) [inferred] A hint whose text only repeats what is already visible or already in the control's accessible name is not duplicated by a tooltip; a native `title` that adds nothing is removed, one that adds information becomes the shared hint — rests on: the owner named native titles as one of the looks, and a title equal to the aria-label is pure noise.
- R6 (in) The work stays on branch `feat/translator-run-status-strip` and goes in the same single PR to main.
- R7 (in) [inferred] The unused `title` prop of `ColorIndicator` goes away with the native titles — rests on: grep over `src` shows no caller passes it, and R1 leaves no native tooltip behind.
- R8 (in) [inferred] A hint on an element that cannot take focus (the list chips, the run counts) stays reachable for the screen reader through the text already hidden in the element — rests on: `TranslationStatusCell` and `RunMarks` already carry a visually hidden word; a tooltip is not the only carrier of the meaning.
- R9 (out) [inferred] Changing what the hints say, adding hints where none exist, the hint texts' wording, and the buttons' own "reason" text (`ReasonedButton` `reason`/`note`, which is visible text by design) — rests on: the task asks for one style, not new content.
- R10 (out) [inferred] A host-visible change: the translator's README does not change — rests on: the hints are internal admin parts; no option or export changes.

## Non-functional scan

- Performance: N/A — a few static bubbles; Radix mounts the bubble content on open.
- Security / access control: N/A — no endpoint, access or request change; texts are React children, no HTML injection.
- Accessibility: relevant — hover-only hints exclude keyboard and touch; the bubble must open on focus where the target takes focus, expose the text through `aria-describedby`, close on Esc, and meet contrast 4.5:1 in both themes.
- i18n: N/A — the admin strings are English literals.
- Observability: N/A.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | One stylesheet defines the bubble; `Hint` and `InfoPopover` both use it, and no second bubble style exists under `src` | grep for the bubble's tokens, component tests |
| AC2 | R1 | The bubble uses only Payload CSS variables and reads correctly in light and dark theme | stylesheet check, walk in `apps/dev` in both themes |
| AC3 | R2, R7 | No `title=` attribute with display text remains under `src/client` (accessibility attributes aside), and `ColorIndicator` has no `title` prop | grep, `check-types` |
| AC4 | R2, R5 | The list chips, tags, panel button, locale name, cut status line and the field control's error and button show their text through the shared hint; a title that only repeated the aria-label is simply gone | component tests per element |
| AC5 | R3 | The hover label opens after hover or keyboard focus, shows the text, and closes on leave, blur and Esc | `Hint` component tests |
| AC6 | R3 | The bubble is drawn outside the hovered element's ancestors (portal), so a clipped list cell or drawer does not cut it, and it is visible at a window width under 1024 px | test that the bubble's node is under `document.body`; walk in `apps/dev` at 800 px |
| AC7 | R4 | An ⓘ control still opens on click or tap, shows its rich content, and does not open on hover alone | `InfoPopover` tests |
| AC8 | R3 | Negative: when the bubble would not fit above its target, it flips to the other side and stays on screen | walk in `apps/dev` at the top of the list and the status strip |
| AC9 | R8 | Every element that got a hint and cannot take focus still has its meaning in its text for a screen reader | tests reading the element by its accessible text |
| AC10 | R1, R3 | `designRulesHold` still passes: `ReasonedButton` and `TranslateButton` import no Radix or popover part, and any new Radix import sits only in the allowed shared parts | `bun run test` |
| AC11 | R6 | Commits stay on `feat/translator-run-status-strip`; no new PR | `git branch`, PR list |
| AC12 | R1–R5 | `bun run check-types`, `bun run lint` and `bun run test` pass | the three commands |

## Open Questions

1. **Ours or Payload's** *[non-blocking]* — the owner prefers ours "if it can be done well". The inventory says it can: Payload's tooltip cannot be the one look, because it cannot hold the click disclosures' rich content, hides under 1024 px, is not portaled and sits in the way of clipped containers; a bubble of our own can serve all three kinds. Recommended: ours, built on `@radix-ui/react-tooltip` for the hover labels and the current `InfoPopover` bubble for the disclosures, with one shared stylesheet. Matters because: the fallback would leave the ⓘ boxes in a different look or force them into a dark one-line chip.
2. **Which look** *[non-blocking]* — the light bordered box (`elevation-50`, border, `elevation-800` text, wraps at 280 px) or the dark chip. Recommended: the light bordered box, since the disclosures need wrapped, multi-line text, and the skill's tokens (border `elevation-150`, text `elevation-800`) describe it. Matters because: a dark chip flips to gray in light theme and cannot take a legend.
3. **New dependency** *[non-blocking]* — `@radix-ui/react-tooltip` is not yet a dependency. Recommended: add it with the same version range style as `react-popover` (`^1.1.0` line), and widen `designRulesHold` to allow it only in the new shared part. Matters because: without it the delay, focus and Esc behaviour would be hand-written, which the skill's ARIA rule forbids.
4. **Which titles become hints** *[non-blocking]* — recommended: chips, tags, the cut status line, the field control's error and field-name titles and the locale name become hints; the panel button's `title` is removed because its text already is its `aria-label`; the `ColorIndicator` `title` prop is deleted (no caller). Matters because: converting a title that repeats its label adds noise (R5).
5. **Touch** *[non-blocking]* — a hover hint does not open on touch (the native `title` never did either). Recommended: accept; disclosures remain the touch route for anything essential. Matters because: otherwise hover labels need a second trigger.
6. Failure, empty and boundary states: a hint has no data of its own; a text that is empty means no hint is shown (the element is rendered bare). Permissions and concurrency: N/A.

Blocking questions: none.

## Risks & Constraints

- A portaled bubble leaves the element's DOM position, so tests that read it by `closest()` need `screen` queries instead.
- `designRulesHold` lines on Radix imports and on the buttons are deliberate guards; widen them by the narrowest rule.
- The status strip and the document list sit in clipped containers: the walk must include the list view and the document panel, not only the bulk panel.
- Keep `RunMarks` hint text and `ReasonedIconButton` label identical, so existing tests that read the labels keep passing.

## Readiness

0 unresolved `[blocking]` questions; 0 IN requirements without an acceptance criterion. Soft spot: the choice of look (question 2) is the owner's taste; the recommendation rests on the skill's tokens.

## Suggested Next Step

Ready for `/sp-task` — structure only: one shared bubble, two wrappers (hover, click), then the callers move (one step per kind is possible: hover labels, disclosures, native titles).
