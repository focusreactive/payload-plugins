# Translator admin UI polish - task contract

Requirements: 2026-12-14-admin-ui-polish.md

## Requirements / Task restatement

Three rough spots in the 2.0.0 admin UI, all inside `packages/payload-plugin-translator`:

1. Remove decorative middle dots from the drift summary and from two field-tree notes (R1, R2, R10). Dots inside count buttons stay (R3). Error texts are out of scope (R8).
2. Replace the question-mark help icon in `InfoPopover` with an outline info icon in Payload's style, `InfoCircleIcon`, and delete the local `QuestionCircleIcon` (R4, R5).
3. The toolbar Translate toggle closes the bulk panel when it is open or tucked, and opens it only when closed (R6, R9).
4. Update the tests and scenarios that pin the old text or the old toggle behaviour (R7).

## What already exists

- Platform: nothing new is built.
- Installed: `@payloadcms/ui` exports `InfoIcon`, but it is the toast icon: a fixed 26x26 filled grey disc that does not follow `currentColor` or `1em`, and it is reachable only from the package root, which component tests cannot load under node.
- Project: `InfoPopover` is the one shared help trigger (9 call sites); `QuestionCircleIcon` is imported only by `InfoPopover.tsx`. The tuck logic lives in `SideDrawer/useTuckOnOutside.ts`, which already ignores presses on the toggle, and is inactive while the panel is tucked.
- Verdict: reuse the installed icon, write no new component.

## Decisions

- D1 Drift summary: remove the separator span and the `.separator` style; keep one plain space between tags (`{index > 0 && " "}` inside the existing Fragment). Lost: gap-only spacing, because the tags then concatenate in the text a screen reader or a copy reads ("Changed! 1 Empty3 New"). The space is invisible in the flex container, so layout is the existing `.summary` gap. Cites: `DriftTag.tsx:43-58`, `.summary` gap 0.25rem.
- D2 Field-tree notes: drop the leading `· ` from the two notes, text becomes `own {locale} blocks` and `added whole`. No spacing change: `.item` already separates its children with a 0.5625rem gap. Cites: `TreeItem.tsx:46,53`, `FieldTree/styles.module.scss` `.item`.
- D3 Help icon: `InfoPopover` renders a local outline `InfoCircleIcon` (thin circle and an "i", `currentColor`, `1em`), the same shape contract as the icon it replaces. Lost: Payload's `InfoIcon` — tried and seen on apps/dev, its filled disc reads as a heavy blot beside a text line, and using it needed a module-wide stub of `@payloadcms/ui` in every component test.
- D4 Toggle: `onToggle` becomes "closed opens, anything else closes" (`mode === "closed" ? setMode("open") : close()`). `close()` already returns focus to the toggle. Lost: leaving a tucked press as "restore" (the reported bug: the restore overlay covers the panel's own close button, so a mouse user cannot close it). The `Show · N selected` overlay button keeps restoring. Cites: `BulkPanelHost.tsx:62`, `useTuckOnOutside.ts` (toggle excluded from outside presses).
- D5 Scope of dots: the other middle dots (`TranslationsPanel.tsx:191` locale list, `1 locale · 1 field` run-bar summary) stay as they are, as only drift tags and the two notes were named.
- D6 Scenarios: `hand-written-locale.md` step 3 says the info icon; the toggle-on-tucked-panel steps are added to `bulk-selection-survives-navigation.md` rather than a new file, so `scenarios/README.md` needs no new row.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | `DriftSummary` with changed 2, empty 1, added 3 has text `2 Changed ! 1 Empty 3 New` (order kept) and no `·` | `bunx vitest run src/client/entities/translation/ui/LocaleStatus` with the expectation in `LocaleStatus.test.tsx` updated | exit 0, the case runs |
| AC2 | R2 | A list row with its own blocks has note text exactly `own Deutsch blocks`, an added-whole block has note text exactly `added whole`, neither contains `·` | `FieldTree.test.tsx`, strict (`exact: true`) text match plus `not.toContain("·")` | exit 0, the cases run |
| AC3 | R3 | Buttons named `Translate · 3`, `Cancel · 1`, `Show · 2 selected` still match by exact name | `bunx vitest run src/client/widgets/bulk-translation-dashboard` | exit 0, same tests as before still present |
| AC4 | R4 | The `InfoPopover` trigger renders `InfoCircleIcon` and keeps its `aria-label`; activating it shows the content | `InfoPopover` component test; plus the icon's look checked by eye on apps/dev | test exit 0; apps/dev shows a light outline icon in line with the label |
| AC5 | R5 | `QuestionCircleIcon.tsx` does not exist and nothing imports it | `rg QuestionCircleIcon packages/*/src apps` prints nothing; `bun run check-types` | empty output, exit 0 |
| AC6 | R6, R9 | Panel open: pressing the toggle closes it (no dialog, `aria-expanded` false, focus on the toggle) | `bulkPanel.shell.test.tsx`, existing toggle test extended with a focus assertion | exit 0 |
| AC7 | R6, R9 | Panel tucked by an outside press: pressing the toggle closes it, `Show · N selected` is gone and `aria-expanded` is false | `bulkPanel.shell.test.tsx`, replacing "keeps aria-expanded true while tucked, and the toggle brings it back" | exit 0; the old test body fails against the new code |
| AC8 | R6 | Panel closed: pressing the toggle opens it | existing shell test in the same file | exit 0 |
| AC9 | R6 | One press on a tucked panel's toggle (pointerDown then click) ends closed, not open-then-closed or reopened | same test as AC7, asserting the final state and that no dialog is in the document | exit 0 |
| AC10 | R7 | `hand-written-locale.md` says "info icon" and not "question mark"; `bulk-selection-survives-navigation.md` has steps for closing a tucked panel from the toggle | `rg "question mark" packages/payload-plugin-translator/scenarios` prints nothing; read the added steps | empty output; steps present with a matching Expect line |
| AC11 | R10 | `.separator` is gone from the DriftTag folder | `rg separator packages/payload-plugin-translator/src/client/entities/translation/ui/DriftTag` | empty output |
| AC12 | all | The package suite, type-check and lint have no new failure | `bun run test`, `bun run check-types`, `bun run lint` in the package | test and type-check exit 0; lint shows no warning on a changed file beyond the baseline |

## Pre-flight

Run in the untouched worktree (dependencies installed with `bun install --frozen-lockfile`).

- AC1 - `vitest run src/client/entities/translation/ui src/client/widgets/bulk-translation-dashboard`: 223 tests green, and the current `LocaleStatus.test.tsx:74` expects `2 Changed · ! 1 Empty · 3 New`, so the new expectation fails now - change.
- AC2 - `FieldTree.test.tsx:153,220` match with `exact: false` and pass now; the current rendered text starts with `· `, so a strict match fails now - change.
- AC3 - same run: the bulk panel tests pass now - invariant.
- AC4 - no `InfoPopover` test exists (`ls shared/ui/InfoPopover` shows no `__tests__`), so the new test fails now - change.
- AC5 - `rg -c QuestionCircleIcon src` finds the icon file and `InfoPopover.tsx` - fails now - change.
- AC6 - the existing toggle test (`bulkPanel.shell.test.tsx`) passes now: open then click closes - invariant.
- AC7, AC9 - the existing tucked-toggle test expects the panel to come back with `aria-expanded` true, so the new assertion fails now - change.
- AC8 - existing shell test passes now - invariant.
- AC10 - `rg "question mark"` finds `hand-written-locale.md:17`; no scenario mentions the tucked toggle - change.
- AC11 - `rg separator` in the DriftTag folder finds `DriftTag.tsx:48` and `styles.module.scss:8` - fails now - change.
- AC12 - `bun run test`: 500 files passed, 6233 tests passed; `bun run check-types`: no error; `bun run lint`: warnings only (pre-existing, for example `Button.tsx`, `CacheProvider.tsx`, `plugin.test.ts`) - invariant.

## Risk notes

- Risk: low. Presentational text and one local state transition in one package; the toggle change has tests on both sides; no data, access or shared-contract change. `InfoPopover` is shared by 9 call sites, so the icon size change is checked once on apps/dev at two of them (a tree row and the run bar).
- Size: small. Low risk and none of schema, contract, dependency or architecture escalation. The one visual-only check is AC4's look, which no test below a browser can see.
- Text assertions with `exact: false` still pass after removing the dot, so they prove nothing; AC2 uses strict matches.
- Another session edits error texts: no error-message file is touched.
- The help icon follows the trigger's colour (`--theme-elevation-600`), as before.
- The package README is the owner's to edit. A search of `README.md` for the toggle found no description of it, so no README change is proposed.

## Open questions

1. [non-blocking] Closed: the outline icon is `1em` at the trigger's 14px, as the old icon was; no size tuning.
2. [non-blocking] Other dot separators (`TranslationsPanel.tsx:191` locale list, `1 locale · 1 field`): recommended to leave them, per D5; the owner can add them later.
3. [non-blocking] Focus after toggling a tucked panel: `close()` already puts focus on the toggle; recommended no change.
4. [non-blocking] Scenario placement: recommended to add the steps to `bulk-selection-survives-navigation.md` (D6); a new file would also need a row in `scenarios/README.md`.

## Decisions by the owner

2026-12-14 — approved by the owner: build as written.

2026-12-14 — the owner saw Payload's `InfoIcon` on apps/dev, found it looks heavy, and chose a local outline "i" icon in Payload's style instead (D3 updated).