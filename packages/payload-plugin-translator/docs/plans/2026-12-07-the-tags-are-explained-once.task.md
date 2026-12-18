## Task — the tags are explained once, in the panel header

Source: 2026-12-07-the-tags-are-explained-once.source.local.md

Requirements: 2026-12-07-the-tags-are-explained-once.task.md

### Problem Statement

The document Translations panel marks fields that need translating again with drift tags
(Changed / Empty / New). The explanation of those tags ("Why fields are tagged" with a help
popover) lives inside each locale's field tree. Several locales can be open at once, so the same
explanation repeats once per open tree; and the same tags also appear on collapsed locale rows,
where no explanation is reachable at all. The explanation belongs to the panel, not to a locale:
it should appear once, in the panel header beside "From <source>", whenever any tag is on screen
or one click away.

### Requirements

- R1 (in) No locale's field tree shows the tag explanation any more; the "Why fields are tagged" line and its popover leave the tree.
- R2 (in) The panel header shows a "Tags" label with a help popover holding the existing tag legend (each tag and its meaning), placed next to "From <source>".
- R3 (in) The header's "Tags" appears only when at least one locale in the panel carries a drift tag; otherwise the header stays as it is today.
- R4 (out) The per-field help popovers in the tree (the locale's own blocks in a list, a part added whole) stay where they are — their text names the locale.
- R5 (out) The bulk collection panel gets no tag explanation: it shows no drift tags (checked — see Codebase map).
- R6 (out) Updating the design canvas — handled separately from this task.

### Codebase map

All paths are under `packages/payload-plugin-translator/src/client/`.

- `entities/translation/ui/FieldTree/FieldTree.tsx` — renders the legend today (the `tagged`
  check over `picking.verdicts` with `driftOf`, then a `<p className={styles.legend}>` with
  `InfoPopover label="What the tags mean" content={<DriftLegend />}`). The `tagged` value, the
  `driftOf` and `DriftLegend` imports, and the `.legend` rule in `FieldTree/styles.module.scss`
  exist only for this line.
- `entities/translation/ui/DriftTag/DriftTag.tsx` — `DriftTag`, `DriftSummary`, `DriftLegend`.
  `DriftLegend`'s doc line says it is "for the one explanation the tree offers" and has to follow
  the move. Exported from `ui/DriftTag/index.ts`, but **not** from the entity barrel
  `entities/translation/index.ts`.
- `entities/translation/model/localeRow.ts` — `localeRowOf` (exported from the barrel) turns a
  locale's state into a row; the row kind `"behind"` is exactly "this locale carries a drift tag"
  (see decision 1). `model/drift.ts` holds `driftOf`, `driftCountsOf`, `hasDrift`.
- `entities/translation/model/documentPanelStatus.ts` — `documentPanelStatus` ranks the whole
  document for the trigger's dot (failed, then in flight, then behind); it is not "some locale is
  behind" (see decision 1).
- `entities/translation/ui/LocaleStatus/LocaleStatus.tsx` — shows `DriftSummary` on a `"behind"`
  row; no legend there (unchanged).
- `widgets/translate-document/ui/TranslationsPanel.tsx` — the panel; the header holds the heading
  (grows), the `.from` span "From <label>" and the close button. `read.data.locales` is available
  here; `Rows` already derives per-panel facts from it (`liveRunLocales`).
- `widgets/translate-document/ui/LocaleRowView.tsx` — each row keeps its own `expanded` state and
  already calls `localeRowOf`; the tree opens only when `treeModeOf(row)` is not null (no tree
  while a run is live).
- `widgets/translate-document/ui/styles.module.scss` — `.head` (flex, gap 0.75rem) and `.from`.
- `shared/ui/InfoPopover` — the help popover used today; reused as is.
- Tests: `entities/translation/ui/FieldTree/__tests__/FieldTree.test.tsx` has
  `describe("the tree's legend")` (two cases on the "What the tags mean" button);
  `widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx` tests the panel, and its
  default fixture already has one behind locale (Français) and one up-to-date one (Deutsch).
- Package rules checked by tests: `src/__tests__/a-file-stays-small-enough-to-read.test.ts` (80
  statements, 8 top-level functions per file) and
  `src/__tests__/a-barrel-publishes-only-what-is-taken.test.ts` (a barrel name must be taken from
  outside its module).
- Bulk panel (`widgets/bulk-translation-dashboard/ui/*`) and the list status column
  (`widgets/translation-status-column/ui/*`): no `DriftTag`, `DriftSummary` or verdict rendering;
  `IntoSection.tsx` only has a prose hint about changed fields. So R5 is out.
- README: does not describe the tags or their explanation — no README change.
- Prior art: `docs/plans/2026-12-06-a-rebuild-sits-beside-translate.task.md` (same branch;
  decision 7 there: help popovers get a short accessible name). No earlier attempt at this move.

### What already exists

- Platform: nothing needed beyond React.
- Installed: the Radix popover, already wrapped by the project's `InfoPopover`.
- Project: `InfoPopover` (help popover, keyboard and touch), `DriftLegend` (the legend itself),
  `localeRowOf` (the row kind of each locale, exported from the entity barrel).
- Verdict: nothing new is built. The task moves one existing element from the entity's tree to
  the widget's header and adds one style rule; the only new public name is `DriftLegend` in the
  entity barrel.

### Decisions

1. **"Some locale carries a drift tag" is "some locale's row is `behind`"**, computed in the panel
   as `read.data.locales.some((locale) => localeRowOf(locale).kind === "behind")`.
   Checked against the code: a collapsed row shows `DriftSummary` only for `behind`; a tree shows
   tags only from verdicts, which only tracked content has, and tracked content with drift is
   `behind` unless a run is live; a live run turns the row into a run row and closes its tree. So
   the two readings coincide.
   Rejected: `documentPanelStatus(...).kind === "stale"` — it ranks failed and in-flight above
   behind, so a behind row beside another locale's live run would show its tags with no
   explanation; a raw scan of verdicts with `driftOf` — it counts a locale whose live run hides
   every tag, and `driftOf` is not part of the entity barrel; a new model function next to
   `hasLiveRun` — one caller, and `localeRowOf` already says it.
2. **The header markup lives in `TranslationsPanel.tsx`**, after the "From <source>" span and
   before the close button: a span "Tags" holding `InfoPopover` with `DriftLegend`. Rejected: a
   separate header component — the change adds one statement and no function, well inside the
   file limits; it becomes its own component only if those limits trip.
3. **`DriftLegend` joins `entities/translation/index.ts`.** The client layers run app > widgets >
   features > entities > shared, and the widget reaches an entity through its barrel, as it already
   does for `localeRowOf` and `LocaleStatus`. Rejected: a deep import of `ui/DriftTag` from the
   widget — no widget deep-imports an entity's `ui/`. Its doc line, which named its one caller,
   is removed rather than reworded: it went stale with the move, and the name says the rest.
4. **The trigger keeps the accessible name "What the tags mean"** — short, as the previous task's
   decision 7 asks, and visible text "Tags" stays a label, not the name.
5. **The popover opens below the trigger** (`side="bottom"`): the trigger sits at the top edge of
   the drawer, where the default `top` has no room.
6. **The "Tags" label takes the `.from` look** (same size and colour) with the icon aligned beside
   it; one new rule in the widget's styles. The tree's `.legend` rule, the `tagged` value and the
   `driftOf` / `DriftLegend` imports in `FieldTree.tsx` are removed with the line they served;
   `driftOf` stays used by `TreeItem.tsx`.
7. **The tree's legend tests are replaced, not moved**: the tree keeps one case asserting it holds
   no explanation; the panel's suite gains the cases for where the explanation now is.

Placement: entity `FieldTree` loses the legend; entity barrel gains `DriftLegend`; widget
`TranslationsPanel` gains the header label. New surface: none — no new type, function, field or
parameter; no shape-check trigger fires. Written contract: none. Escalation: none — one element
moves between two existing components in adjacent layers, with no new seam, data or dependency.

### Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | Given a tree with drifted and empty fields, the tree shows the field tags but no "What the tags mean" button and no "Why fields are tagged" text | component test in `FieldTree.test.tsx` | the case runs and passes |
| AC2 | R2, R3 | Given the default fixture (Français behind), the panel header shows "Tags" after "From English" and one "What the tags mean" button; activating it shows Changed, Empty and New with their meanings. The same holds when another locale (Deutsch) has a live run | component test in `TranslateDocument.test.tsx` | the cases run and pass |
| AC3 | R3 | Given every locale up to date, not translated or written by hand — and given the only behind locale with a live run — the header shows no "Tags" and no legend button | component test in `TranslateDocument.test.tsx` | the cases run and pass |
| AC4 | R1, R2 | Given two behind locales with both trees open, the panel holds exactly one "What the tags mean" button | component test in `TranslateDocument.test.tsx` | the case runs and passes |
| AC5 | R3 | While the state read is pending, and when the read fails, the header shows no "Tags" | component test in `TranslateDocument.test.tsx` (the repository's read held pending; an unknown document id for the failure) | the cases run and pass |
| AC6 | R2 | In the dev app, the header shows Translations, then From English, then Tags with its icon, on one line at the drawer's width; the popover opens by click and by keyboard (Tab to the icon, Enter), below the icon; the close button stays at the right edge | manual run in `apps/dev` against a freshly built plugin, a document with one behind locale | all observed in the browser |
| AC7 | R1 | The tree no longer carries what only the legend used | `grep -nE "driftOf\|DriftLegend\|legend\|tagged" src/client/entities/translation/ui/FieldTree/FieldTree.tsx src/client/entities/translation/ui/FieldTree/styles.module.scss` | no output |
| AC8 | — | The package stays green | `bun run test`, `bun run check-types`, `bun run lint` in the package | all tests pass; no type error; 0 lint errors and no new warning in a changed file |

### Pre-flight

Run against the tree before any change (2026-12-07):

- AC1 — the current tree test "explains the tags once when any field carries one" passes, so the
  button is in the tree today: the criterion fails now · change.
- AC2 — `grep -c "Tags" .../TranslationsPanel.tsx` → 0; the header has no "Tags" today, so the
  test cannot pass yet · change.
- AC3 — the header never shows "Tags" today, so these cases would pass now; they guard the
  condition once AC2 exists and are written together with AC2's cases, which fail now · invariant
  of the new behaviour.
- AC4 — today each open tree holds its own button, so two behind locales open give two buttons;
  fails now · change.
- AC5 — passes now for the same reason as AC3; guards the condition · invariant of the new
  behaviour.
- AC6 — not run before the change; the header has no "Tags" to look at · change.
- AC7 — the grep prints the `driftOf`, `DriftLegend`, `tagged` and `.legend` lines: fails now ·
  change.
- AC8 — `bun run test`: 312 files passed, 1 skipped (3844 tests passed, 16 skipped);
  `bun run check-types`: clean; `bun run lint`: 0 errors, 189 warnings · invariant, passes now.

### Risk notes

- Low risk: client display only, no wire, server or data change; one name added to a shared
  entity barrel; covered by component tests on both sides of the move.
- The header must stay on one line inside the drawer; a long source label plus "Tags" is the case
  to look at in AC6.
- "Tags" appears and disappears as the state is read again (a translation clears the last drift);
  a popover left open closes with it.
- `apps/dev` runs against the plugin's built output, so AC6 needs a build of the plugin first.
- The InfoPopover renders into a portal outside the drawer; the tree's popovers already work this
  way inside the same drawer.

### Open questions

- [non-blocking] Should "Tags" leave the header the moment the last drift clears, closing an open
  popover? Recommended: yes — the rule is "shown when a tag is on screen", and the header only
  shifts to the right of "From <source>".
- [non-blocking] Should a separator (" · ") sit between "From English" and "Tags"? Recommended: no
  — the header already spaces its parts with a gap, and the canvas update can settle it.

### Decisions by the owner

- 2026-12-07 — decided by the owner: the explanation is a "Tags" label with a help popover holding
  the existing tag legend, in the panel header next to "From <source>", shown only when some locale
  in the panel carries a drift tag.
- 2026-12-07 — decided by the owner: the per-field help popovers in the tree stay, because their
  text names the locale.
- 2026-12-07 — decided by the owner: the bulk panel gets the same header legend only if it shows
  drift tags; it does not, so it is out.
- 2026-12-07 — approved by the owner: build as written.
