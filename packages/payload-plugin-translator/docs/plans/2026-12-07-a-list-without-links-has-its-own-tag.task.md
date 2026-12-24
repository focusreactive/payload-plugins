## Task — a list without links has its own tag

Source: 2026-12-07-a-list-without-links-has-its-own-tag.source.local.md

Requirements: 2026-12-07-a-list-without-links-has-its-own-tag.task.md

Evidence: findings L4 and L5 in `2026-12-07-the-admin-ui-holds-under-stress.task.md`; reproducible on
the dev app's `blocks-lab` document 5, where Deutsch has an unlinked "Localized blocks" list with 4
blocks.

### Problem Statement

When a target locale keeps its own blocks in a list and none of them is linked to a source block,
the plugin skips that list until the editor says whether the source blocks go beside the locale's
blocks or replace them. Today the document Translations panel says so in two long phrases: on the
locale row ("<list>: blocks without links — skipped; choose in the fields"), squeezed into a narrow
column that wraps to 3–6 lines (L4); and in the field tree ("· N blocks without links" next to
"· own <locale> blocks"), which overflows the panel at 360px and makes the list's counter wrap (L5).
The fix is one short, recognisable tag — "Not linked" — drawn like the drift tags but visibly not
one of them, with its explanation moved into the header's existing "Tags" legend.

### Requirements

- R1 (in) A new "Not linked" tag is drawn in the same capsule shape as the drift tags Changed / Empty / New.
- R2 (in) "Not linked" is not a drift kind: it belongs to a list, not a field; it adds nothing to drift counts and does not change whether a locale row reads as behind or up to date.
- R3 (in) The capsule look (shape, size, type, border radius, title, accessible name) lives in one component that both the drift tags and "Not linked" render through; neither keeps its own copy of the capsule styles.
- R4 (in) "Not linked" has its own colour, taken from Payload's theme CSS tokens, and differs from the amber drift tags in lightness, not only in hue, in both the light and the dark admin theme.
- R5 (in) "Not linked" starts with a "?" glyph, the way Empty carries "!"; with a count the form is "? N Not linked".
- R6 (in) The locale row shows "? N Not linked", N being the number of the locale's unlinked lists, in place of the long phrase; the component that renders the phrase is removed.
- R7 (in) In the field tree, an unlinked list's row shows "? N Not linked", N being the number of the locale's blocks in that list, in place of both "· N blocks without links" with its popover and "· own <locale> blocks" with its popover.
- R8 (in) On a list that keeps the locale's own blocks and is linked, the "· own <locale> blocks" note and its popover stay as they are.
- R9 (in) The header "Tags" legend gains a fourth entry for "Not linked": the list is left out of translation until a choice is made, and ticking the list in the field tree shows the choice.
- R10 (in) The header "Tags" label appears when some locale has an unlinked list, as well as when some locale is behind.
- R11 (in) Every tag, "Not linked" included, keeps a hover title and an accessible name that say what it means.
- R12 (in) In the field tree, a list row's counter ("2 of 2") stays on one line.
- R13 (in) In the field tree, the "Add beside / Replace the list" choice sits on its own line under the list's name, and still appears only while the list is ticked.
- R14 (out) Any server change: the wire shape `LocaleRows.unlinkedLists` already carries everything the panel needs.
- R15 (out) [inferred] The bulk collection panel's unlinked-list section keeps its wording — rests on: the owner's decisions name only the document panel's row, tree and legend.
- R16 (out) [inferred] The other layout findings of the stress walk (L1–L3, L6–L12) — rests on: the evidence line names only L4 and L5; see Open Questions for L11, which the shared capsule touches.

### Codebase map

All paths are under `packages/payload-plugin-translator/src/client/`.

- `entities/translation/ui/DriftTag/DriftTag.tsx` — the private `Tag` capsule (role `img`, `aria-label` = `title` = meaning, glyph `!` for Empty, count before the glyph), `DriftTag`, `DriftSummary` (counted tags for a behind row) and `DriftLegend` (a `<dl>` of the three drift tags). Exported from the entity barrel: only `DriftLegend` (`entities/translation/index.ts`); `DriftTag` and `DriftSummary` are imported by path inside the entity.
- `entities/translation/ui/DriftTag/styles.module.scss` — the capsule styles: `--theme-warning-650` border, `--theme-warning-750` text, `--theme-warning-100` fill for Changed/Empty, outline for New, `border-radius: 999px`, 11px, `white-space: pre`.
- `entities/translation/ui/FieldTree/TreeItem.tsx` — a group/list row: checkbox, name, `· own {locale} blocks` + `InfoPopover` (`hint.list`) for every `own-rows` node, the counter, then `UnlinkedListAnswers`.
- `entities/translation/ui/FieldTree/UnlinkedListAnswers.tsx` — `· N blocks without links` + `InfoPopover` (`hint.unlinked`), the Add beside / Replace radios (only while ticked), and the answered sentence (`hint.answered`).
- `entities/translation/ui/FieldTree/FieldTree.tsx` — builds `Hints`: `list`, `addedWhole`, `unlinked`, `answered`. `FieldTree.types.ts` holds `Hints` and `ListAnswering`.
- `entities/translation/ui/FieldTree/styles.module.scss` — `.item` is one flex line, `.name` grows with no `min-width: 0`, `.note` does not shrink, `.count` has no `nowrap`, `.unlinked` is an inline wrapping flex — the causes of L5.
- `entities/translation/ui/LocaleStatus/LocaleStatus.tsx` — the row status by `LocaleRow` kind; `behind` renders `DriftSummary`. Not the place for "Not linked" (R2).
- `widgets/translate-document/ui/LocaleRowView.tsx` — the locale row: toggle, `LocaleStatus`, former-original note, `UnlinkedNote`, `LocaleActions`; reads `state.rows?.unlinkedLists`.
- `widgets/translate-document/ui/UnlinkedNote.tsx` — the long phrase; removed by R6, together with `.unlinked` in `widgets/translate-document/ui/styles.module.scss`.
- `widgets/translate-document/ui/TranslationsPanel.tsx` — header; `tagged` is true when some locale's row is `behind`; renders "Tags" + `InfoPopover` with `<DriftLegend />`.
- `features/translate-fields/ui/PickFields.tsx` — footer "· choose what to do with the lists without links" while an answer is owed (see Open Questions).
- `types/wire/DocumentTranslationState.ts` — `UnlinkedList { address, sourceRows, targetRows }`, `LocaleRows.unlinkedLists`.
- Tests that assert today's wording: `widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx` (the row phrase, "3 blocks without links", the "Tags" header cases), `entities/translation/ui/FieldTree/__tests__/FieldTree.test.tsx` ("own Deutsch blocks", stays per R8).
- Layer rules (package `CLAUDE.md`, "Client layers"): imports go strictly down; one file holds one component; a piece only one slice uses stays in that slice as its own folder, a piece two slices need moves to `client/shared/ui/`.

**Finding on R8.** An unlinked list is always a list that keeps the locale's own blocks: the reconciler reports unlinked lists only from its per-locale planning
(`core/translation-pipeline/stages/data-reconciler/ReconcileWalk.ts`, `planPerLocale`), and the tree marks exactly those lists `own-rows`
(`server/features/get-document-state/documentTree.ts`, `listOf`). So the merge touches only a subset of `own-rows` lists. On a linked one the "own <locale> blocks" note stays,
and should: its popover says translating updates and adds blocks and keeps the locale's own — true for a linked list, and false for an unlinked one, which is skipped. Merging
therefore also removes a misleading explanation from unlinked lists.

**Placement of the shared capsule.** Both users of the capsule — the drift tags and "Not linked" — are rendered from the translation entity; the widget only takes the
finished "Not linked" tag from the entity's barrel. One slice needs the capsule, so by the layer rule it is its own folder inside `entities/translation/ui/`, not
`client/shared/ui/`. It moves down only if a second slice (for example the bulk panel) starts drawing tags.

**Theme tokens available** (installed `@payloadcms/ui` 3.90.1, `dist/scss/colors.scss`): theme-switching scales `--theme-elevation-*` (neutral), `--theme-success-*` (blue),
`--theme-warning-*` (amber), `--theme-error-*` (red); `--color-blue-*` exists but does not switch with the theme. The repo's admin-UI rules map success / warning / error to
Good / Needs work / Problem, so success would read as "fine" and error as "failed". The recommendation is the neutral scale inverted — fill `--theme-elevation-800`, text
`--theme-elevation-0` (or the 700/50 pair): a dark capsule against the light amber fill in the light theme, a light one against the dark amber fill in the dark theme, so the
difference is lightness in both, and it claims no status the list does not have.

### External dependencies

- `@payloadcms/ui` 3.90.1 theme CSS variables — the colour of R4 needs a theme-switching token. Confirmed: `node_modules/@payloadcms/ui/dist/scss/colors.scss`, `:root` block and `html[data-theme='dark']` block (`--theme-elevation-*`, `--theme-success-*` remapped under dark).

### Non-functional scan

- Performance — N/A: a few spans per row.
- Security / access control — N/A: display only, no new data, no request.
- Accessibility — relevant: the tag must keep `role="img"` with a full accessible name (R11); colour is never the only signal (the word and "?" carry it); text contrast of the new capsule must reach 4.5:1 at 11px in both themes.
- i18n / localization — relevant only for wording: the admin is English-only today; counts go through `plural`.
- Observability — N/A.

### What already exists

- Platform: nothing beyond React and CSS (`white-space`, `min-width: 0`, flex wrapping) is needed.
- Installed: `@payloadcms/ui` 3.90.1 `Pill` (`dist/elements/Pill/index.d.ts`, `index.scss`). Its
  `dark` style is exactly `--theme-elevation-800` fill with `--theme-elevation-0` text, which
  confirms the neutral inverted pair as Payload's own "dark capsule" (`index.scss`,
  `&--style-dark`). `Pill` itself does not fit: it takes no `title` and no `role`, has no outlined
  style for New, and the translator's drift tags have never been drawn with it (999px radius, 11px
  type); moving them onto `Pill` would change three tags nobody asked to change.
- Project: `InfoPopover` (the header legend), `plural` (counts), `labelAt` (a list's label from its
  address, already used by `UnlinkedNote`), the private `Tag` capsule inside `DriftTag.tsx`, and
  `DriftLegend`.
- Verdict: no new dependency. The private `Tag` is lifted into its own component and given a
  look and a glyph as props; one new tag component and the legend's own file are the only new
  units.

### Decisions

1. **The capsule is one component, `Tag`, in its own folder `entities/translation/ui/Tag/`**
   (`Tag.tsx` + `styles.module.scss`), holding every capsule declaration: shape, padding, radius,
   type, `role="img"`, `aria-label` and `title`. Its two callers are `DriftTag` (exists today,
   it already renders the private `Tag`) and the new `NotLinkedTag`.
   Rejected: adding `"unlinked"` to the `Drift`-keyed maps in `DriftTag.tsx` — it makes "Not
   linked" a drift kind, which R2 forbids, and `Drift` feeds `DriftCounts` and the row kind;
   a second capsule stylesheet for "Not linked" — R3; `client/shared/ui/` — only the translation
   entity renders tags (the widget takes the finished tag through the barrel), and the package's
   layer rule moves a piece down only when a second slice needs it.
2. **`Tag`'s props: `look`, `word`, `meaning`, optional `glyph`, optional `count`.** `look` is one
   of three closed values — filled amber (Changed, Empty), outlined amber (New), inverted neutral
   (Not linked). `meaning` is the full accessible name and title, composed by the caller (a
   counted drift tag says "2 fields — …", a tree tag names the locale). The capsule renders the
   glyph first, then the count, then the word: "? 3 Not linked", "! 1 Empty".
   Shape check fired (two optional props on a new component). Compared: (a) separate optional
   `glyph` and `count` — four combinations, all four produced (Changed, Empty, counted Changed,
   counted Empty / Not linked); the next tag costs one call site; (b) `children` composed by each
   caller — the order of glyph and count would again be each caller's own choice, which is how
   L11 ("1 ! Empty") arose. (a) chosen.
3. **One glyph position for every tag: first.** R5 fixes "? N Not linked"; the shared capsule
   then puts Empty's glyph first too, so the counted Empty reads "! 1 Empty" (closes L11 in
   passing). Rejected: a per-tag glyph position — a special case inside the component R3 exists
   to unify. This follows the recommended answer to Open question 2; if the owner keeps "1 !
   Empty", `Tag` gains a position prop and AC14 is dropped.
4. **The "Not linked" colour is the neutral scale inverted:** fill and border
   `--theme-elevation-800`, text `--theme-elevation-0`. In the light theme that is a dark capsule
   beside the light amber fill (`--theme-warning-100`); in the dark theme the scale flips
   (`--theme-elevation-800` → `--color-base-100`, `--theme-warning-100` → `--color-warning-900`),
   so it is a light capsule beside a dark amber fill: the difference is lightness in both themes.
   Rejected: `--theme-success-*` (blue) — reads as Good under the repo's status language;
   `--theme-error-*` — reads as failed; `--color-blue-*` — does not switch with the theme. Same
   pair as Payload's `Pill` `dark` style. Follows the recommended answer to Open question 1.
5. **`NotLinkedTag({ count, meaning })` in `entities/translation/ui/NotLinkedTag/`** fixes the
   word "Not linked", the "?" glyph and the inverted look, and renders `Tag`. It is exported from
   the entity barrel, because the widget's locale row names it. `count` is optional only for the
   legend's uncounted entry.
   Rejected: two components (row form taking `UnlinkedList[]`, tree form taking one list) — both
   would differ only in the sentence, which each caller already has the data for.
6. **The locale row renders `NotLinkedTag` with `count = rows.unlinkedLists.length`** in
   `LocaleRowView.tsx`, where `UnlinkedNote` is today. Its meaning names the lists, so nothing the
   old phrase said is lost: "<Sidebar, Localized blocks>: blocks not linked to <source> — left out
   of translation until you choose in the fields". `UnlinkedNote.tsx` and the widget's `.unlinked`
   rule are deleted. `LocaleStatus` and `localeRowOf` are not touched (R2).
7. **In the field tree, `TreeItem` finds a group's unlinked list once** (`picking.lists.unlinked`
   by address) and passes it to `UnlinkedListAnswers`, which stops looking it up itself. For an
   unlinked list the row shows `NotLinkedTag` with `count = list.targetRows` and the meaning
   `hint.unlinked` (the locale-specific sentence whose popover goes away); the "own <locale>
   blocks" note and the "· N blocks without links" note are not rendered. Every other `own-rows`
   list keeps its "own <locale> blocks" note and popover (R8). Follows the recommended answer to
   Open question 3.
   Rejected: keeping the lookup in both components — the same search over the same input twice.
8. **The answers sit under the row, not in it.** `UnlinkedListAnswers` renders below the
   group's `.item` line, indented to the name, and only while the list is ticked; the answered
   sentence stays under the radios. In `.item`, the name gets `min-width: 0`, the counter
   `white-space: nowrap` and does not shrink. The `.unlinked` inline-flex rule is replaced by a
   block rule for the answers line.
9. **The legend moves to its own file, `entities/translation/ui/TagLegend/TagLegend.tsx`, and is
   renamed `TagLegend`**, because it now holds a tag that is not a drift. It lists four entries
   in a fixed order — Changed, Empty, New, Not linked — whatever is on screen (recommended answer
   to Open question 6). The Not linked entry reads: the list's blocks are not linked to the
   source, so the list is left out of translation until a choice is made; ticking the list in the
   fields shows the choice. The drift words and meanings stay in `DriftTag.tsx` and are exported
   from it for the legend, imported by path inside the entity; `DriftLegend` leaves
   `DriftTag.tsx`, and the entity barrel trades `DriftLegend` for `TagLegend`.
   Rejected: keeping the legend in `DriftTag.tsx` — a drift file would own a non-drift entry;
   moving the drift words into `model/drift.ts` — they are admin wording, not a rule.
10. **The header shows "Tags" when some locale's row is `behind` or some locale has a non-empty
    `rows.unlinkedLists`**, computed inline in `TranslationsPanel.tsx` beside today's `tagged`.
    The unlinked half ignores a live run: the row keeps showing its tag while it translates, so
    the label follows the tag (recommended answer to Open question 7). The existing "explains
    nothing" cases stay as they are.
11. **The tag stays after the editor answers** (recommended answer to Open question 5): the
    stored state still reports the list unlinked, and the answered sentence under it shows the
    choice.
12. **Out of this change:** the footer phrase in `PickFields` (Open question 4), the bulk panel's
    wording (R15), any server or wire change (R14).

Placement: `entities/translation/ui/Tag/` (new: capsule + its styles), `ui/NotLinkedTag/` (new),
`ui/TagLegend/` (new, the legend moved out of `DriftTag.tsx`), `ui/DriftTag/` (renders `Tag`,
loses the capsule styles), `ui/FieldTree/` (`TreeItem`, `UnlinkedListAnswers`, styles), entity
barrel (`NotLinkedTag`, `TagLegend` in place of `DriftLegend`); widget `translate-document`
(`LocaleRowView`, `TranslationsPanel`, styles; `UnlinkedNote.tsx` deleted). Folders depend one way:
`TagLegend` → `DriftTag`, `NotLinkedTag` → `Tag`; nothing imports back.

New surface: `Tag` (callers `DriftTag`, existing, and `NotLinkedTag`); `NotLinkedTag` (callers
the locale row, the tree, the legend); `TagLegend` is `DriftLegend` moved and renamed. Shape
check: fired for `Tag`'s optional `glyph` and `count` (decision 2); no published type changes and
no exported function gains a parameter outside the entity.

Written contract: none — every unit's promise is visible in its rendered text and accessible name,
and the component tests read exactly those.

Escalate: no — one entity and one widget, no new seam, data or dependency.

Risk: low. Client display only; the touched components have component tests on both the entity
and the widget side; nothing is stored or sent differently.

### Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R6, R2 | Given a behind locale with one unlinked list, its row shows "1 Changed" and "? 1 Not linked", keeps its Update button, and no longer contains "blocks without links". | component test in `widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx` (the case "keeps a locale's status and Update when a list has no links" rewritten) | the case runs and passes |
| AC2 | R6 | Given a locale with two unlinked lists, the row's tag reads "? 2 Not linked"; given none, the row shows no "Not linked". | component test in `TranslateDocument.test.tsx` | the cases run and pass |
| AC3 | R2 | Given an up-to-date locale with an unlinked list, the row still reads "Up to date" and shows "? 1 Not linked"; the drift summary of a behind locale has the same counts with and without an unlinked list. | component test in `TranslateDocument.test.tsx` | the cases run and pass |
| AC4 | R7 | Given the field tree of a locale with an unlinked list of 3 blocks, that list's row shows "? 3 Not linked" and contains neither "blocks without links" nor "own <locale> blocks"; the tag's title is the locale-specific sentence naming the locale and the source. | component test in `TranslateDocument.test.tsx` (the case "waits for an answer once a list without links is picked" adjusted) | the case runs and passes |
| AC5 | R8 | Given a linked list that keeps the locale's own blocks, its row still shows "own Deutsch blocks" with its popover once, and no "Not linked". | existing case in `entities/translation/ui/FieldTree/__tests__/FieldTree.test.tsx` (line 147) stays, plus an assertion that no "Not linked" is shown | the case runs and passes |
| AC6 | R9 | The header "Tags" popover lists four entries in order — Changed, Empty, New, Not linked — and the Not linked entry says the list is left out of translation until a choice is made and that ticking the list shows the choice. | component test in `TranslateDocument.test.tsx` (the legend case near line 430 extended) | the case runs and passes |
| AC7 | R10 | Given no locale behind and one locale with an unlinked list, the header shows "Tags"; given no locale behind and none with an unlinked list, it does not (the existing "explains nothing" cases stay green). | component test in `TranslateDocument.test.tsx` | the cases run and pass |
| AC8 | R11, R5 | The "Not linked" tag in the row and in the tree is one element with role `img` whose accessible name and `title` state its meaning; its visible text starts with "?". | component test, `getByRole("img", { name })` on both | the cases run and pass |
| AC9 | R3, R1 | Drift tags and "Not linked" render through the same `Tag` component, and the capsule declarations live in one stylesheet only. | `grep -rln "border-radius" src/client/entities/translation/ui/*/styles.module.scss` and `grep -rn "from \"../Tag/" src/client/entities/translation/ui` | the first prints only `ui/Tag/styles.module.scss`; the second shows imports from both `DriftTag` and `NotLinkedTag` |
| AC10 | R4 | The "Not linked" fill uses a `--theme-*` token whose lightness differs from the amber drift fill in both themes, and its text reaches 4.5:1 contrast against its fill in both themes. | dev app, `blocks-lab` document 5, light and dark admin theme, computed `background-color` and `color` of the Not linked and a drift tag read in the browser | both themes: fills differ in lightness; contrast ≥ 4.5:1 |
| AC11 | R12, R13 | At panel widths 520px and 360px, with "Localized blocks" ticked in Deutsch's tree, the counter is on one line, the Add beside / Replace choice is on its own line under the name, and the panel has no horizontal scroll; unticked, the choice is not shown. | dev app walk on `blocks-lab` 5, read-only (Translate, Update and Rebuild never pressed), measured in the browser; plus the component test "asks nothing about a list without links that the pick does not reach" for the unticked case | all observed; the test passes |
| AC12 | R6 | At 520px and 360px, Deutsch's row on `blocks-lab` 5 keeps the tag on one line and the row is no taller than a row without the tag. | dev app walk, read-only, row heights read in the browser | both widths |
| AC13 | R2 | Negative path: a locale whose unlinked list the pick does not reach still asks nothing in the footer, and Translate stays enabled. | existing case "asks nothing about a list without links that the pick does not reach" in `TranslateDocument.test.tsx` | the case passes |
| AC14 | — | The counted Empty tag reads "! 1 Empty" (glyph first), in the row and in the summary. | `entities/translation/ui/LocaleStatus/__tests__/LocaleStatus.test.tsx` cases at lines 74 and 78 updated to the glyph-first text | the cases run and pass |
| AC15 | — | The package stays green. | in the package: `bun run test`, `bun run check-types`, `bun run lint` | all tests pass; no type error; 0 lint errors and no new warning in a changed file |

### Pre-flight

Run against the tree before any change (2026-12-07):

- AC1 — the current case asserts "Sidebar: blocks without links — skipped"; `grep -rn "Not linked"
  src` → 0 matches, so the rewritten case cannot pass yet · change.
- AC2, AC3, AC8 — no "Not linked" anywhere in `src` (same grep) · change.
- AC4 — the current case asserts "3 blocks without links"; fails once rewritten · change.
- AC5 — `bunx vitest run .../FieldTree.test.tsx`: 8 passed, the "own Deutsch blocks" case among
  them · invariant, passes now.
- AC6 — the legend lists three entries today (`DriftLegend` maps `ORDER` of three drifts) ·
  change.
- AC7 — the "explains nothing" cases pass now (37 of 37 in `TranslateDocument.test.tsx`); the new
  "unlinked only" case fails, because `tagged` reads only `behind` · change, with the existing
  cases as invariant.
- AC9 — the first grep prints `ui/DriftTag/styles.module.scss`, not `ui/Tag/…`; `ui/Tag/` does not
  exist · change.
- AC10 — no "Not linked" tag to measure; not run · change.
- AC11, AC12 — not re-run before the change; the same-day stress walk measured the failure on
  `blocks-lab` 5 (L5: counter wrapping to three lines, the choice overflowing at 360px; L4: the
  row phrase at 3–6 lines) · change. The unticked component case passes now · invariant.
- AC13 — passes now (in the 37 above) · invariant.
- AC14 — `LocaleStatus.test.tsx` expects "1 ! Empty" today, so the updated expectation fails now ·
  change.
- AC15 — `bun run test`: 314 files passed, 1 skipped (3878 tests passed, 16 skipped);
  `bun run check-types`: clean; `bun run lint`: 0 errors, 189 warnings (the script exits 1 on
  warnings, as it does on the untouched tree) · invariant, the baseline is these counts.

### Risk notes

- Client only; the wire type and the server stay untouched (R14).
- Tests that assert the removed phrases ("blocks without links — skipped", "3 blocks without
  links", "1 ! Empty", "2 ! Empty") change in the same change; the "explains nothing" header
  cases must stay green.
- The tree shows "Not linked" only in pick mode, as the answers do today: whole mode (a locale not
  translated yet) receives no unlinked lists, and a locale with none of its own blocks cannot
  have one.
- `DriftLegend` is renamed in the entity barrel; the barrel test
  (`src/__tests__/a-barrel-publishes-only-what-is-taken.test.ts`) requires every barrel name to be
  taken from outside the entity — the widget takes `TagLegend` and `NotLinkedTag`.
- The inverted capsule is the darkest element in a light row; in the dark theme it is the
  lightest. That is the intended contrast with the amber tags, and AC10 measures it.
- The dev app runs against the plugin's built output, so AC10–AC12 need a plugin build first; its
  `.env` holds a real provider key, so the walk never presses Translate, Update or Rebuild.
- The package README does not describe these admin phrases, so no README change is expected.

### Open questions

- [non-blocking] Which theme pair fills "Not linked"? Recommended: the neutral scale inverted
  (`--theme-elevation-800` fill, `--theme-elevation-0` text), the pair Payload's own dark `Pill`
  uses — decision 4.
- [non-blocking] Should the counted Empty tag become "! 1 Empty", so every tag puts its glyph
  first? Recommended: yes — one capsule, one order; it is a visible change outside L4 and L5
  (closes L11) — decision 3, AC14.
- [non-blocking] Should the tree tag's title keep today's locale-specific sentence ("These Deutsch
  blocks aren't linked to English, so choose …")? Recommended: yes, since its popover goes away —
  decision 7.
- [non-blocking] Should the footer phrase "choose what to do with the lists without links" become
  "… with the Not linked lists"? Recommended: keep it; it is an instruction, not a tag —
  decision 12.
- [non-blocking] Should the tag stay after the editor picks Add beside or Replace? Recommended:
  yes; hiding it would tie the tag to unsent local state — decision 11.
- [non-blocking] Should the legend list all four tags even when only one kind is on screen?
  Recommended: yes, a fixed key — decision 9.
- [non-blocking] Should "Tags" show while the only unlinked locale is translating? Recommended:
  yes, the row still shows its tag — decision 10.

### Decisions by the owner

- 2026-12-07 — decided by the owner: a new "Not linked" tag in the drift tags' capsule style that
  is not a drift kind — it belongs to a list, asks for a decision, and changes neither drift counts
  nor the row's behind / up-to-date status; the capsule look is extracted into one component both
  use.
- 2026-12-07 — decided by the owner: its own colour from Payload's theme tokens, differing from the
  amber tags in lightness, not hue alone; a "?" glyph before the word.
- 2026-12-07 — decided by the owner: the locale row shows "? N Not linked" (N unlinked lists) in
  place of the long phrase, whose component is removed; in the tree an unlinked list shows
  "? N Not linked" (N target blocks) in place of both the "blocks without links" note and, for that
  list, the "own <locale> blocks" note.
- 2026-12-07 — decided by the owner: the explanation becomes the fourth entry of the header "Tags"
  legend, and "Tags" also appears when some locale has an unlinked list; every tag keeps a hover
  title.
- 2026-12-07 — decided by the owner: in the tree the list's counter never wraps, and the Add beside
  / Replace choice sits on its own line under the name, shown only while the list is ticked.
- 2026-12-07 — decided by the owner: client only, no server change.
- 2026-12-07 — approved by the owner: build as written.
