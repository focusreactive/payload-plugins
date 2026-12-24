## Architecture Design — the document panel and the field control on the design system's shared parts

### The ask (ground truth)

The document Translations drawer and the per-field Translate control render through one drawing per
part the design system names — icon button, translate button, choice group, help — with px type,
Payload colour variables, the editor's words for blocks that don't match the original, one fixed
example diagram, and a confirmation dialog inside the plugin's own drawer for a rebuild. Client only: no stored data, no wire
change (owner, Q1). Constraints: client layers `app > widgets > features > entities > shared`, imports
strictly down; one component or hook per file; types in `*.types.ts`; 80 statements / 8 functions per
file, and `TranslateFieldControl.tsx` sits at 74; the field control's component path is public
(`TranslateFieldControl.export.ts`, `componentPaths.test.ts`); the bulk panel, list toolbar and list
column are not edited (R25, R27).

Requirements: 2026-12-08-the-panel-on-shared-parts.task.md

Third pass. The owner changed R20 after the second seam trace
(`2026-12-08-the-panel-on-shared-parts.seam-trace.md`): the rebuild confirmation is a dialog inside the
translations drawer, not Payload's `ConfirmationModal` or modal store; the drawer stays the plugin's own
`SideDrawer`; Escape closes the dialog first, then the drawer; focus returns to the row's More; the bulk
panel adopts the same dialog later (R28, R29, AC23–AC25). D4 is re-decided from scratch; D1, D2 and D9
lose every part tied to Payload's modal store (`HostDrawer`, the slug scheme, `layers.module.scss` and
`abovePanel`, `PopoverLayer`, the modal provider in tests) and gain the dialog; D3 and D5–D8 stand.
Seam-trace round 2: findings 1, 2, 4, 6 and 7 were about the store design and lapse with it (finding 1
stays lapsed only because no popover stops Escape propagation, which a guard keeps true; finding 6
survives in a new form, see Open questions); finding 3's notes on focus tests are carried into step 5;
finding 5's rule — guards worded as rules over the whole client tree, not instances — shapes D9. Still
valid from round 1: one translate-button position across the field states (step 2). The field
locale-switch defect stays the owner's call (Open questions, with a recommendation).

**Vectors:** structure + ui-state (leading: structure) — structure: where each shared part lives,
how a field control at its file budget splits, and which part owns each rule (Escape order, focus
return, where the dialog renders, "not operable"); ui-state: the dialog's open state, the chosen
answer, the busy field button, every state of the drawer while the dialog is open. Structure stays
leading: the reopened question is "which part owns this rule", not where a value lives. Stack pack: headless-cms,
advice only — this change touches no content model, webhook or editor markup.

NFR dispositions:

- Failure and consistency — decided: nothing is shown as done before the server answers; a failed
  rebuild shows today's error line on the row (D4); a failed field translation shows Try again at the
  field look with the icon (Q6).
- Security — N/A: no new data; the rebuild and the bar keep today's right checks.
- Migration, rollout, contract versioning — N/A: no stored data, no wire change; the field control's
  component path does not move (D3).
- Performance — N/A: no measured problem; the dialog is mounted only while it is open.
- Accessibility — decided: names (R3, R5, R6, R20), 32px targets (R1), contrast (R10), the diagram
  hidden with its meaning in the line (R14), grouped radios (R12); "not operable" is `aria-disabled`
  so focus survives a busy button and a pending More (D2); the rebuild dialog is an alert dialog named
  by its question and described by its consequence, holds Tab, takes Escape before the drawer, and
  returns focus to More (D4).
- i18n — decided: codes as configured in upper case (R2); locale labels resolve as today (see Open
  questions).

Triggering trace: N/A (not a defect).

### Decision points

- D1 [load-bearing] Placement and shape of the shared parts — icon button, translate button, choice group, help, spinner, the example diagram (axis: placement + abstractions · reversible)
- D2 [load-bearing] What the translate button is: field, panel and header sizes, busy, disabled with a visible reason; its relation to `Button` and `ReasonedButton`; the one input that makes a button not operable, the More trigger under that rule, the icon-only input (axis: abstractions + dependencies · reversible)
- D3 [load-bearing] The split of `TranslateFieldControl.tsx` and where the target locale's label comes from (axis: placement + dataflow-state · reversible)
- D4 [load-bearing] The rebuild confirmation as a dialog inside `SideDrawer`: owner of "open", where it renders, Escape order against the drawer and the popovers, clicks outside the box, the focus trap, focus return to More, pending and failure, the shared part's contract, tests (axis: state-kind + screen-states + mutation-feedback + placement · reversible)
- D5 [load-bearing] The answers for blocks that don't match: the choice group contract, the owner of the chosen answer, the consequence line, the diagram's input (axis: state-kind + abstractions · reversible)
- D6 [minor] px type sizes and colour variables (axis: placement · reversible)
- D7 [minor] One home for the editor's words about blocks that don't match (axis: abstractions · reversible)
- D8 [minor] The run bar on one line with the run rules in a Help (axis: screen-states · reversible)
- D9 [minor] The checks that keep the rules true (axis: abstractions · reversible)

No decision is irreversible: nothing stored, no public contract, no coordinated release.

### How it lands on the system

Paths relative to `packages/payload-plugin-translator/src/client/`.

- **Reuse.** `shared/ui/Button` (`$size` sm 24px / md 32px, `$isIconButton`), `shared/ui/HitArea`
  (32px target), `shared/ui/ReasonedButton` (not operable with a described reason; also used by the
  bulk `CancelQueued`), `shared/ui/InfoPopover` (the Help), `shared/ui/MoreMenu`, `shared/ui/SideDrawer`
  (the drawer shell, kept), `shared/ui/ErrorLine`, the icons in `shared/lib/assets/icons/`, the field control's existing spinner
  drawing, `entities/translation/model/localeChoices.ts`, `widgets/translate-field-control/model/
  fieldLabel.ts`, the panel's selection state (`picking.lists.answers`), the document read's
  `UnlinkedList` counts, the row's `askingRebuild` state (`features/locale-actions/ui/useLocaleActions.ts`)
  and the row's rebuild command, which never rejects (`useLocaleCommands.ts`, `useActionError.ts`).
- **Touch.** The drawer header and footer (`widgets/translate-document/ui/TranslationsPanel.tsx`), the
  header trigger (`TranslateDocument.tsx`), the field control (`widgets/translate-field-control/`), the
  run bar (`features/run-bar/ui/`), the row menu and rebuild (`features/locale-actions/ui/`), the
  picking hint (`features/translate-fields/ui/PickFields.tsx`), the tag, legend and field tree
  (`entities/translation/ui/{NotLinkedTag,TagLegend,FieldTree}`), the bar words
  (`entities/translation/model/barText.ts`), the dot colours (`shared/ui/ColorIndicator`,
  `entities/translation/ui/PanelStatusMarker`), the drawer shell (`shared/ui/SideDrawer`) and every
  in-scope stylesheet.
- **Fit.** Parts that carry no translator word go to `shared/ui/<Part>/`; the diagram speaks of
  hand-made blocks and goes to the translation entity; the editor's words go to the entity's `model/`;
  the field control's text and locale pair stay in the widget's `model/`.
- **Facts found in the installed code that shape the design.**
  - `SideDrawer` (`shared/ui/SideDrawer/SideDrawer.tsx:24-32`) closes on every Escape from a `document`
    listener in the bubble phase, with no `defaultPrevented` check, and re-subscribes on every render
    because its callers pass inline `onClose` arrows. It portals to `body` at `z-index: 100`, focuses its
    panel on open, has no focus trap and no focus return. `.panel` is `position: relative` with no
    overflow clip; its backdrop is a sibling of `.panel`. Callers: the document panel and two bulk drawers
    (`BulkTranslationDashboard.tsx:85`, `CancelViewStep.tsx:48`).
  - Radix popovers (`MoreMenu`, the Help; `react-dismissable-layer` 1.1.11) handle Escape in a `document`
    capture listener, call `preventDefault` and dismiss, and do not stop propagation. So today Escape on an
    open menu or Help also closes the drawer.
  - A non-modal Radix popover returns focus to its trigger in a `setTimeout(0)` after it unmounts
    (`react-focus-scope` 1.1.7), unless `onCloseAutoFocus` is prevented. `MoreMenu`'s item click closes the
    menu and runs the item in one commit, so that later focus would take focus away from a dialog the item
    opened.
  - The rows scroll inside the drawer's `.body` (`overflow: auto`). No ancestor between a row and `.panel`
    is positioned, but a muted row gets `opacity: 0.55` (`widgets/translate-document/ui/styles.module.scss`),
    which makes it a stacking context: a dialog drawn inline in a row would be faded and overdrawn when a run
    goes live while it is open.
  - `LocaleActions` unmounts `MoreMenu` while the inline confirm shows and whenever the row has no menu
    items; after a rebuild the row turns queued, which has no items (`menuItems.ts:5-10`).
  - `Button` forwards its ref (`shared/ui/Button/Button.tsx:34`).
  - DOM dispatch: `stopPropagation` in a capture listener skips every later invocation, including all
    `document` bubble listeners. A `window` capture listener runs before every `document` listener whatever
    their registration order; a `document` capture listener runs after any earlier `document` capture
    listener.
  - Inside a host document drawer, Payload's modal store closes the latest modal from a `document` bubble
    listener and ignores `defaultPrevented`, and the host drawer's focus trap listens on `document` in the
    capture phase, registered before the panel opens.
  - No focus-trap library is a dependency; `@radix-ui/react-focus-scope` is only transitive.
  - `RunButton` draws four commands (start, Run now, Cancel, Retry), not only Translate.
  - `ReasonedButton` writes `aria-disabled={reason !== null}` after spreading the caller's props, so a
    busy flag passed through it is overwritten. `MoreMenu` passes `disabled` to its trigger as the native
    attribute.
  - `rebuildConsequences` is also used by the bulk panel (`widgets/bulk-translation-dashboard/ui/
    batchOptions.ts`).
  - Payload's success colour scale is its blue scale: `theme-success-500` equals `color-blue-500`.

### The design

- **Abstractions.**
  - `shared/ui/IconButton/` (new) — a 24px box holding a 16px icon, 32px target, `theme-elevation-600`
    at rest, `theme-elevation-100` ground and `theme-elevation-800` icon on hover and focus,
    `style-radius-s`. `aria-label` is a required prop, so no icon button exists without a name. It
    forwards its ref and props, so it can be a popover trigger; its props omit `disabled`, so it is
    never natively disabled. Built over `Button` + `HitArea`. Callers: the drawer close and the
    `MoreMenu` trigger (both existing); the bulk close and remove adopt it later (R27). `MoreMenu`
    loses its unused "arrow" trigger.
  - `shared/ui/TranslateButton/` (new) — the translate action, over `ReasonedButton` → `Button`.
    Props: size sm | md, variant, `busy`, `reason: string | null`, and the remaining button props;
    its types are a union in `TranslateButton.types.ts`: worded — `{ iconOnly?: false; children }`
    (the words) — or icon only — `{ iconOnly: true; adornment?: ReactNode; "aria-label": string }`,
    so an unnamed icon-only button, or words on one, does not type-check. It always holds the translate
    icon, or the spinner while busy; the words never change while busy, so the width holds; `busy` goes
    to `ReasonedButton`'s `busy`; a reason draws a visible Help before the button, and only a reason
    does (`reason !== null && !busy`), so busy never draws a Help and the width holds. The spinner
    drawing moves into its stylesheet. Callers: the field control (ready, unsaved, unpaired,
    translating, Again, Try again), the run bar's start command, the document header trigger (icon
    only, the status marker as `adornment`).
  - `shared/ui/ReasonedButton/` (edited) — gains `busy?: boolean`. It is not operable — `aria-disabled`
    and the click swallowed — when `reason !== null || busy`; it is the only writer of `aria-busy`; the
    description comes only from `reason`. Its props omit `disabled`, `aria-describedby` and
    `aria-busy`, so no caller can write a second not-operable rule. Its reason span becomes `hidden`:
    still the button's description, no longer read a second time as page text. Callers:
    `TranslateButton`, `RunButton` and the bulk `CancelQueued` (unchanged, reason only).
  - `shared/ui/InfoPopover/` (the Help, edited) — owns its 4px start margin and centres itself on the
    line of the words it explains; the parents' gap workarounds go. Its content portals to `body` as today
    and its Escape is Radix's own; `SideDrawer` ignores an Escape a popover already handled.
  - `shared/ui/MoreMenu/` (edited) — `disabled` becomes `aria-disabled` on the trigger plus a click on
    `Popover.Trigger` that is prevented while disabled, so a pending or blocked More stays focusable and
    opens nothing. An item click focuses the trigger, marks that an item was chosen, closes the menu with
    Radix's return focus suppressed (`onCloseAutoFocus` prevented after an item), then runs the item. So a
    dialog the item opens finds More as the focused element and keeps the focus it takes. Its Escape is
    Radix's own.
  - `shared/ui/SideDrawer/` (edited) — ignores an Escape whose default was prevented. Renders an empty
    overlay slot as the panel's last child, holds it in state through a callback ref, and provides it
    through `SideDrawer/DrawerOverlayContext.ts`, read by `SideDrawer/useDrawerOverlay.ts`, which throws
    outside a `SideDrawer` and returns nothing until the slot is attached. Callers: the document panel and
    both bulk drawers, call sites unchanged.
  - `shared/ui/ConfirmDialog/` (new) — the confirmation dialog inside a drawer: `ConfirmDialog.tsx`,
    `ConfirmDialog.types.ts`, `useDialogKeys.ts`, `styles.module.scss`, `index.ts`. Props `{ question,
    consequence, confirmLabel, confirmReason: string | null, onConfirm, onCancel }`; the cancel button
    reads "Keep"; the confirm is a `ReasonedButton`. `role="alertdialog"`, `aria-modal`, named by the
    question and described by the consequence (ids from `useId`). It portals into the drawer's overlay
    slot: a dimmed ground over the panel with the box centred, and a transparent catcher over the drawer's
    backdrop; no `position: fixed`, no `z-index`. It imports no translation code. Callers:
    `features/locale-actions` now; the bulk `PanelActions.tsx` in the collection task (R29).
  - `shared/ui/ChoiceGroup/` (new) — `ChoiceGroup<T extends string>` with a legend, a name, options
    (value and label), the chosen value or none, `onChange`, `disabled`, an optional consequence line,
    and the picture as children. Stacked 16px radios, each mark aligned with the first line of its
    label, then the line (12px, `theme-elevation-600`), then the picture. Radios are named by their
    visible labels. Callers: `entities/translation/ui/FieldTree/UnlinkedListAnswers.tsx` now; the bulk
    `UnlinkedSection.tsx`, which draws the same concept by hand today, later.
  - `entities/translation/ui/BlockExample/` (new) — the fixed picture (Original A B C, Translation now
    1 2 marked hand-made, After by the chosen answer), captioned "For example", `aria-hidden`. Its only
    input is the answer (`append` | `replace`); the rows are a constant in the component file. Not
    exported from the entity barrel until the bulk panel imports it.
  - `entities/translation/model/unmatchedBlockWords.ts` (new) — every editor word about blocks that
    don't match: the tag text with its count rule, the spoken meaning, the legend line, the picking
    hint, the bar's reason, the two answer labels, `consequenceOf(answer, counts, originalLabel)`, the
    field-tree hint. At most 8 functions, one subject.
  - `entities/translation/model/rebuildConsequences.ts` gains `rebuildLoss(locale, original)` with the
    Q3 words; the existing `rebuildConsequences` stays for the bulk panel.
  - `features/run-bar/ui/RunRules.tsx` (new) — the Help holding the run rules; rendered after the line
    by `IdleLine` and `LiveControls`.
  - `widgets/translate-field-control/model/fieldControlText.ts` (new) — `directionText`,
    `translateName`, `translatingName`, `undoName`, `againName`. In `model/fieldControl.ts`,
    `originalFor` becomes `localePairOf({ locales, defaultLocale, target })`, returning both locales
    with their labels, or none.
- **Dependency direction.** All edges point down; no cycles.
  - `widgets/translate-field-control` → `shared/ui/TranslateButton`, `entities/translation`.
  - `widgets/translate-document` → `shared/ui/{IconButton,TranslateButton,SideDrawer}`,
    `entities/translation`.
  - `features/run-bar` → `shared/ui/{TranslateButton,ReasonedButton,InfoPopover}`, `entities/translation`.
  - `features/locale-actions` → `entities/translation` (`rebuildLoss`), `shared/ui/MoreMenu`,
    `shared/ui/ConfirmDialog`.
  - `entities/translation/ui/FieldTree` → `shared/ui/ChoiceGroup`, `entities/translation/ui/BlockExample`.
  - `shared/ui/MoreMenu` → `shared/ui/IconButton`; `shared/ui/IconButton` → `shared/ui/Button`;
    `shared/ui/TranslateButton` → `shared/ui/{ReasonedButton,InfoPopover,Button}`;
    `shared/ui/ConfirmDialog` → `shared/ui/{SideDrawer,ReasonedButton,Button}`. `SideDrawer` imports no
    other part, so there is no cycle. Nothing in the client imports Payload's modal store.
- **Placement.**

  | Responsibility | Where |
  |---|---|
  | Icon button, translate button, choice group, Help | `shared/ui/<Part>/`, one folder each |
  | The drawer's overlay slot and its Escape rule | `shared/ui/SideDrawer/` |
  | The confirmation dialog inside a drawer | `shared/ui/ConfirmDialog/` |
  | The one not-operable rule for a button with a reason or busy | `shared/ui/ReasonedButton/` |
  | More not operable; focus on More before an item runs | `shared/ui/MoreMenu/` |
  | The example diagram | `entities/translation/ui/BlockExample/` |
  | Words for blocks that don't match | `entities/translation/model/unmatchedBlockWords.ts` |
  | Rebuild words | `entities/translation/model/rebuildConsequences.ts` (`rebuildLoss`) |
  | Field control: direction and names | `widgets/translate-field-control/model/fieldControlText.ts` |
  | Field control: the locale pair | `widgets/translate-field-control/model/fieldControl.ts` (`localePairOf`) |
  | Field control: the state switch | `widgets/translate-field-control/ui/ControlBody.tsx` (new) |
  | Field control: form hooks and actions | `widgets/translate-field-control/ui/TranslateFieldControl.tsx` (same path) |
  | Rebuild dialog: open state, words, More kept rendered | `features/locale-actions/ui/{useLocaleActions.ts,LocaleActions.tsx}` |
  | Run rules | `features/run-bar/ui/RunRules.tsx` |

- **Data flow and ownership.**
  - "The panel is open": `TranslateDocument`'s component state, as today.
  - "The rebuild dialog is open": `askingRebuild` in `useLocaleActions`, one per row; the dialog is
    mounted only while it is true.
  - Which layer takes Escape: the dialog while it is mounted, otherwise a popover while it is open,
    otherwise `SideDrawer`; ordered by event phase, not by registration order.
  - Focus on More when a row action opens the dialog: `MoreMenu`. Focus back after the dialog: the dialog.
  - "Not operable" and `aria-busy` on a button with a reason or busy: `ReasonedButton` (the dialog's
    confirm included).
  - The chosen answer for a field whose blocks don't match: the panel's selection state, as today.
  - The consequence line and the diagram's After row: derived on render from the answer, the counts in
    the document read and the original's label.
  - The field outcome (idle, translating, translated with the previous value, failed): component state
    in `TranslateFieldControl`, as today; the field value belongs to Payload's form.
  - Locale labels: `localeChoicesOf` resolves both the original and the target, through `localePairOf`.
  - The document state and counts: the server cache, unchanged.
- **ui-state.**
  - State kinds: panel open and dialog open — component state (not the URL: a destructive question must
    not survive a reload); answer — client selection; field outcome — component state; document state —
    server cache.
  - Escape, top to bottom: the rebuild dialog (a `window` capture listener that stops the event); an open
    menu or Help (Radix closes it and marks the Escape handled); the drawer (closes on an Escape nobody
    handled). One Escape closes the top one only. While the dialog is open, Tab stays inside its box.
  - Screens and their states:
    - Document drawer: opened at the top level or from a host document drawer (same panel, above
      it); loading line; read failed; idle; picking with an unanswered field (bar Translate not
      operable, its Help gives the reason in the editor's words); answered (line and diagram shown);
      row menu open; rebuild dialog open; rebuild dialog open while a run went live (Rebuild not
      operable with its reason, Keep works); rebuild pending (More not operable, still focusable); rebuild
      failed (row error line); queued (More still rendered, not operable); running; failed (two groups,
      Q5). Line and diagram appear only once an answer is chosen.
    - Run bar while a command is pending: the pressed button is busy (its pending word, `aria-busy`,
      not operable); the other commands carry the `WAITING` reason, as today.
    - Field control: unavailable (icon kept, Help before it); ready (`EN → ES`); translating (spinner,
      words kept, not operable, focus kept, no Help); translated and unsaved (Undo, Again); failed
      ("Couldn't translate", Try again). The translate button keeps one position in `ControlBody`
      across ready, translating, translated and failed, so the focused node survives each change.
  - Feedback: Rebuild — the dialog closes on confirm, focus is back on More, the row shows pending, then
    queued or today's error line. `onConfirm` is the row's rebuild command, which never rejects (its
    errors are caught into the row's error state). Keep sends nothing. Field — busy button, then Undo and
    Again or the failed state. Nothing is optimistic, so no rollback is owed (UI5).
  - Lifetime: the dialog lives in its row; if a refetch removes the row while the dialog is open, the
    dialog unmounts with it and focus goes to the drawer panel. Closing the drawer unmounts everything in
    it, as today.

### Requirement coverage

| R | Design element |
|---|---|
| R1 | `shared/ui/IconButton` for the drawer close and the `MoreMenu` trigger; the drawer's `.close` rule goes; More not operable through `MoreMenu`'s `aria-disabled`, never native `disabled` |
| R2 | `directionText(original.code, target.code)`: configured codes, upper case, joined by ` → ` |
| R3 | `translateName(field label, original label, target label)` as `aria-label` and `title`; labels from `localePairOf` |
| R4 | `TranslateButton` always holds the icon: every field state, the run bar's start, the header |
| R5 | `TranslateButton` `busy` → `ReasonedButton` `busy`: spinner in the icon slot, words kept, `aria-busy`, click swallowed, named by `translatingName`; one button position in `ControlBody` |
| R6 | Undo = `Button` sm with a hit area; Again and Try again = `TranslateButton` sm; names unchanged |
| R7 | Header = `TranslateButton` md, `iconOnly`, status marker as `adornment`; same 32px look |
| R8 | Field control stylesheet: the row wraps and the button right-aligns once wrapped; checked in the browser walk |
| R9 | px sizes in every in-scope stylesheet (D6); guard: no `rem` font size |
| R10 | `theme-elevation-600` for text; `theme-elevation-500` only on the chevron; the repository's plugin UI rules updated (Q7) |
| R11 | `unmatchedBlockWords` tag text and spoken meaning, blocks summed per locale (Q2), via `NotLinkedTag` in the row and the tree |
| R12 | `ChoiceGroup` in `UnlinkedListAnswers`, stacked radios with the two answer labels; unticking keeps the blocks |
| R13 | `consequenceOf(...)` as the group's line, derived on render |
| R14 | `BlockExample(answer)` under "For example", `aria-hidden`, no server data |
| R15 | `TagLegend` takes its line from `unmatchedBlockWords` |
| R16 | `unmatchedBlockWords`, `barText`, `menuItems`, `PickFields`, `rebuildLoss` and the dialog's question and blocked reason; the word sweep over every drawer and field state, the rebuild dialog included |
| R17 | `InfoPopover` owns its 4px margin and centring; the parents' gaps removed |
| R18 | One-line `IdleLine` and `LiveControls` with `RunRules` after the line |
| R19 | The footer keeps the drafts note; the sweep asserts the bar does not hold it |
| R20 | `ConfirmDialog` opened by the row's `askingRebuild`, portalled into `SideDrawer`'s overlay slot; its `window` capture Escape before the drawer's; Tab held in the box; focus on More through `MoreMenu`'s trigger-first rule and the dialog's return to its opener; More kept rendered while queued or translating (D4) |
| R28 | The drawer stays `SideDrawer`; no Payload modal-store name in the client (guard); the dialog has no `z-index` and no `position: fixed` and sits inside the drawer's own stacking context (D4) |
| R29 | `shared/ui/ConfirmDialog` takes words and handlers as props, imports no translation code and works inside any `SideDrawer`; the bulk panel adopts it in the collection task (D4) |
| R21 | `ColorIndicator` and `PanelStatusMarker` on Payload variables; guard: no hex in any client stylesheet |
| R22 | One drawing each of icon button, translate button (header included), choice group and Help; guard rules (D9) |
| R23 | `TranslateButton` `reason` draws a visible Help before the button (field control and run bar); busy never draws one |
| R24 | The handover carries proposed README text for `README.md:97-100` and `:142-163`, for the owner to place |

R25, R26 and R27 are out of scope.

### Vector gates

- **structure** — no gate beyond the invariants; the grafted design was re-checked against ST1–ST6
  in every pass (see Rejected / grafted). Accepted deviation: ST1 for `shared/ui/Confirm`.
- **ui-state, bad-network gate, document drawer** — (a) slow first load: the drawer opens at once on its
  own state with today's reading line; no rows, so no More and no dialog are reachable; close, backdrop
  and Escape close the drawer. (b) Load fails: today's error state with Try again; no rows, no dialog; the
  bar draws nothing without a read. (c) A request fails after the screen moved on: Rebuild has closed the
  dialog (that records the editor's decision, not success), focus is on More, which is not operable while
  the row is pending; the row shows queued only after the server answers, or today's error line, and More
  is operable again; Keep sent nothing; a failed run start shows today's bar error line; ticks and answers
  are kept (UI6). (d) Another tab or the scheduler changed the document: the drawer shows the last read
  until the server cache refetches; if a run goes live while the dialog is open, Rebuild is not operable
  with its reason and Keep still works, and the portalled dialog is not faded with the muted row; if the
  refetch removes the row, the dialog goes with it and focus goes to the panel; the server decides whether
  a rebuild or run is still allowed and its refusal shows as an error line; a field that no longer has
  unmatched blocks loses its group, and its stale answer must not reach the run request (a test in
  step 3).
- **ui-state, bad-network gate, field control** — (a) slow translation: busy button, same width, not
  operable, focus kept by `aria-disabled` and one button position; a second click sends nothing. The
  form's `processing` flag is set as today, but it gates neither Save nor the locale switcher, so it
  protects nothing here (see Open questions on a locale switch). (b) Failure: "Couldn't translate"
  with Try again in the same button position, focus kept; the field value is untouched. (c) The field showed translated, then Payload's Save fails: the value
  stays in the form under Payload's own save error; Undo still restores the previous value (UI6).
  (d) Another tab changed the original: the server translates the saved original at request time; the
  form changes only on the editor's click; concurrent edits are Payload's document lock and stale check.

### Decisions (ADRs)

#### D1. Where the shared parts live and what shape they take

- **Context:** R1 and R22 want one drawing per part, in the shared layer or the translation entity.
  Today the drawer's close is a bare button in a widget, the `MoreMenu` trigger is a different variant
  with no target, the answers are drawn by hand twice (`UnlinkedListAnswers.tsx`, bulk
  `UnlinkedSection.tsx`), and the spinner lives only in the field control's stylesheet.
- **Options considered:**
  - An `IconButton` component, a shared `ChoiceGroup`, the diagram in the entity, the spinner inside the translate button (max-reuse).
  - An `icon` variant on `Button`, no choice group — radios stay concrete in the entity — and the diagram inside the field tree (min-new-abstraction).
  - As the first, plus a shared `Spinner`, a generic action-button layer, a model file for the diagram's rows and a shared type partial (cleanest-boundaries).
- **Decision:** the first set. ST1 holds for each: `IconButton` has two existing callers plus the bulk
  close and remove named by R27; `ChoiceGroup` has one live caller and an existing hand-drawn second
  drawing of the same concept (`UnlinkedSection.tsx`) that the approved design system names for
  adoption — the missing-abstraction case, not a guess; `BlockExample`'s second caller is named by the
  owner's Q1. ST5: a component rather than a variant, because the design system makes the accessible
  name mandatory and only a required prop enforces it. ST2: everything is in `shared/ui` except the
  diagram, which speaks of hand-made blocks and so sits in the entity. The shared `Spinner`, the
  action-button layer and the rows model each have one caller (ST1) and are not built.
- **Consequences:** the bulk panel gets the Help margin and px sizes through the shared parts (Q8: walk
  it once). `ChoiceGroup` and `BlockExample` have one live caller until the collection task. Hand-drawn
  icon buttons and radios in features and widgets are ruled out.
- **Reversible:** yes — inlining a part back is a local change; nothing stored, no public path.
- **Guarded by:** `src/client/__tests__/designRulesHold.test.ts`, built in step 1 and extended in steps
  2–3: outside `shared/ui/` no `$isIconButton`, no `CloseIcon` or `MoreIcon` import, no `type="radio"`,
  no `.close` or `.remove` rule in a widget or feature stylesheet — the bulk files on a list that may
  only shrink. Also the existing `layersHold.test.ts` (which also keeps `ConfirmDialog` from importing
  upward) and the file-size test. The full guard list is under D9 below.

#### D2. What the translate button is

- **Context:** R2–R7 and R23 want one look for the translate action, the icon always, an unchanged
  width while busy, and a visible reason when it cannot be used; the design system lists the header
  trigger as a size of this part. `ReasonedButton` already makes a button not operable with a
  described reason (also for the bulk `CancelQueued`), but it writes `aria-disabled={reason !== null}`
  after the caller's props, so a busy flag passed through it is overwritten and a busy button stays
  operable; the field control's `translate()` has no re-entry guard, so a second click would send a
  second request (seam-trace finding 2). `RunButton` draws Translate, Run now, Cancel and Retry, makes
  all four not operable while one is pending by passing `WAITING` as their reason, and the design
  system reserves the translate icon for the translate action. `MoreMenu` hands `disabled` to its
  trigger as the native attribute, which drops focus while a rebuild is pending (finding 5). "No
  children" cannot mean icon only while the header also passes its status marker as children
  (finding 6).
- **Options considered:**
  - A shared translate button over `ReasonedButton`, header untouched, `RunButton` replaced whole (max-reuse, first pass).
  - A shared translate button over `Button`, leaving `ReasonedButton` with only the bulk caller (min-new-abstraction, first pass).
  - A generic shared action button plus an entity translate button with field, panel and header shapes (cleanest-boundaries, first pass).
  - Busy as an internal reason inside the translate button (`WAITING` when busy, no Help drawn) (max-reuse and min-new-abstraction, second pass).
  - A `busy` input on `ReasonedButton`, which owns "not operable" and `aria-busy` (cleanest-boundaries, second pass).
  - A re-entry guard in the field control's `translate()` (considered by all three, second pass).
  - The `aria-disabled` rule for More inside `MoreMenu` (max-reuse, min-new-abstraction) or `IconButton` built over `ReasonedButton` with a reason input (cleanest-boundaries).
  - Icon only as an `iconOnly` boolean with children carrying either the words or the marker (max-reuse, min-new-abstraction) or a union type with an `adornment` slot (cleanest-boundaries).
- **Decision:**
  - A shared `TranslateButton` over `ReasonedButton`. The header renders through it, icon only, so no
    widget keeps a second drawing (R22) and the look stays (R7). Only the run bar's start command
    renders it; Run now, Cancel and Retry stay on `ReasonedButton`, so the translate icon appears only
    on the translate action. ST1: `ReasonedButton` keeps its callers, `TranslateButton` has three. ST2:
    shared to shared. ST5: it reuses the one existing not-operable-with-a-reason rule instead of
    writing a second.
  - "Not operable" is `aria-disabled` everywhere, never native `disabled`: native `disabled` drops
    focus to the page when a focused button turns busy or pending.
  - `ReasonedButton` gains `busy`: not operable when `reason !== null || busy`, and it is the one
    writer of `aria-busy`; its props omit `disabled`, `aria-describedby` and `aria-busy`. ST4: one
    not-operable rule in one file, its single writers enforced by the props type. ST1: two callers of
    `busy` (`TranslateButton`, `RunButton`). ST2: the internal-reason option is rejected because
    `WAITING` lives in `features/run-bar`, so a shared part reading it would import upward. No re-entry
    guard in `translate()`: every translate path (ready, Again, Try again) is a `TranslateButton`, and a
    second guard would be a second owner (ST4); the AC6 test counts requests.
  - Busy is not announced as a reason: the busy name ("Translating Title into Español", "Starting…")
    and `aria-busy` carry it. The run bar's pressed command is `busy`; the other three keep `WAITING`
    as their reason, because for them it is a real reason.
  - A Help is drawn only from the caller's `reason`, never from busy, so the width holds (R5, R23).
  - The reason reaches assistive technology once, as the button's description — the Help trigger is
    named "Why Translate is unavailable", not by the reason, and its content mounts only when open;
    `ReasonedButton`'s span becomes `hidden` so it is not also read as page text.
  - The More trigger is under the same rule, held by `MoreMenu`: `disabled` becomes `aria-disabled`
    plus a prevented trigger click, and `IconButton`'s props omit `disabled`. `IconButton` gets no
    reason input (ST1: one caller would need it; ST6: it stays one job); More needs no words, because
    the row's status line already says why. An item click focuses the trigger first, then closes the
    menu with Radix's return focus suppressed, then runs the item, so a dialog the item opens records
    More as its opener and keeps the focus it takes. `LocaleActions` makes More not operable when the row
    is blocked, pending or has no items, and keeps it rendered while the row is queued or translating,
    so focus has somewhere to stay after a rebuild (D4).
  - Icon only is a union in `TranslateButton.types.ts`: `{ iconOnly?: false; children }` or
    `{ iconOnly: true; adornment?: ReactNode; "aria-label": string }`. The header passes the status
    marker as `adornment`. An unnamed icon-only button, or words on one, does not type-check.
- **Consequences:** the field control's tests move from native `disabled` to `aria-disabled="true"`
  and "a click sends nothing". The `hidden` span reaches the bulk `CancelQueued` (only how it is
  announced). Two places make a button not operable — `ReasonedButton` (the rebuild dialog's confirm
  included) and `MoreMenu` — each a few lines; a future row action that needs a shown reason (for example "Cancel queued") edits `MoreMenu`.
  The run bar no longer reads `WAITING` to assistive technology on the pressed button; the visible
  pending word stays. Whether a screen reader announces the name change on a focused busy button is
  not known from the code (walk W3). A generic action-button layer is ruled out.
- **Reversible:** yes — props of shared parts; nothing stored.
- **Guarded by:** the `ReasonedButton` props type (omits `disabled`, `aria-describedby`, `aria-busy`),
  the `IconButton` props type (omits `disabled`) and the `TranslateButton` union, all checked by
  check-types (step 1 for `IconButton`, step 2 for the rest); a `designRulesHold.test.ts` rule that
  `LanguageTranslateIcon` is imported only under `shared/ui/TranslateButton/` (step 2); the AC6 test —
  hold the answer, click twice, exactly one request, the same `document.activeElement` node before and
  after busy (step 2); a `RunButton` test that while start is pending, Cancel swallows its click
  (step 2); a `MoreMenu` test that a disabled trigger has `aria-disabled`, opens nothing and keeps
  focus (step 1); component tests for AC5 and AC7 and the existing header test for AC8.

#### D3. The split of the field control and the target locale's label

- **Context:** `TranslateFieldControl.tsx` holds three components at 74 of 80 statements, against "one
  file holds one component"; R2, R3, R5 and R6 add names, direction text and the target's label; the
  component path is public. `localeChoicesOf` resolves per-language labels with a fixed English and is
  also called by the bulk server boundary.
- **Options considered:**
  - A hook for the outcome and actions, a body component and a text model; the target label through `localeChoicesOf` (max-reuse).
  - Only the body component moves out; a text model; the same label source (min-new-abstraction).
  - A locale-pair function, a hook and a body component, with `localeChoicesOf` changed to take the admin language (cleanest-boundaries).
- **Decision:** the body component moves to `ui/ControlBody.tsx` because the one-component rule
  requires it (ST5), which frees about 30 statements; no hook, since a one-caller hook is a seam no
  constraint asks for (ST1). `localePairOf` replaces `originalFor` and returns both locales from one
  list, so both labels follow one rule (ST4). The text functions go to `model/fieldControlText.ts`.
  The admin-language fix is not made here: it edits the bulk server boundary, which R25 keeps out, and
  it changes how every panel resolves labels.
- **Consequences:** the main file keeps the form hooks and the translate, undo and repeat actions
  (about 45 statements). Hosts that give locale labels per admin language see English locale names in
  the sentence (Open questions). The export path does not move. A translation that finishes after a
  locale switch is written into the new locale, as today; whether this change fixes it is the owner's
  call (Open questions).
- **Reversible:** yes.
- **Guarded by:** `componentPaths.test.ts` and the file-size test (existing); unit tests of
  `directionText` and `translateName` for AC3 and AC4 (`en`/`es`, `en-US`/`zh-Hant`), step 2.

#### D4. The rebuild confirmation as a dialog inside `SideDrawer`

- **Context:** the owner decided on 2026-12-08 (R20, R28, R29): the confirmation is a dialog inside the
  translations drawer, not Payload's `ConfirmationModal` or modal store; the drawer stays the plugin's own
  `SideDrawer`; Escape closes the dialog, then the drawer; focus returns to the row's More; the bulk
  panel adopts the same part later. Read in the code: `SideDrawer` closes on every Escape from a
  `document` bubble listener that re-subscribes on every render; Radix popovers dismiss in a `document`
  capture listener with `preventDefault` and no `stopPropagation`; the rows scroll inside `.body` and a
  muted row gets `opacity: 0.55`, a stacking context; the layer rule forbids a feature from importing a
  widget, and only `SideDrawer` holds the panel element; the More menu's close returns focus to the
  trigger on a `setTimeout(0)`; after a rebuild the row turns queued and has no menu items; inside a host
  document drawer, a focus-trap capture listener on `document` was registered earlier and the modal store
  listens in the bubble phase, ignoring `defaultPrevented`.
- **Options considered:**
  - Open state: the row's `askingRebuild`, mounted means open (all three), or an `open` prop on the part (cleanest-boundaries).
  - Mount: a portal into the panel through a `SideDrawer` context (max-reuse); an inline absolute box in the row's actions whose containing block resolves to the panel (min-new-abstraction); a portal through a drawer-layer provider that also owns Escape (cleanest-boundaries).
  - Escape: a `document` capture listener in the dialog plus `stopPropagation` in each popover (max-reuse); a `window` capture listener in the dialog plus `SideDrawer` ignoring a handled Escape (min-new-abstraction); one `window` capture listener per drawer with a layer stack every popover registers with (cleanest-boundaries).
  - Clicks outside the box: swallowed by a catcher (max-reuse); the drawer's backdrop closes the drawer (min-new-abstraction); the backdrop and the ground cancel the dialog through the stack (cleanest-boundaries).
  - Focus return: the opener recorded on mount after `MoreMenu` focuses its trigger (max-reuse, min-new-abstraction), or a `returnFocusTo` ref plus a per-item focus field (cleanest-boundaries). More kept rendered while it has items, is pending or has its dialog open (min-new-abstraction, cleanest-boundaries), plus while the row is queued or translating (max-reuse).
  - Blocked confirm: a `disabled` boolean (max-reuse, min-new-abstraction) or a `ReasonedButton` reason (cleanest-boundaries).
- **Decision:**
  - **The part.** `shared/ui/ConfirmDialog/` (`ConfirmDialog.tsx`, `ConfirmDialog.types.ts`,
    `useDialogKeys.ts`, `styles.module.scss`, `index.ts`). Props `{ question, consequence, confirmLabel,
    confirmReason: string | null, onConfirm, onCancel }`. `role="alertdialog"`, `aria-modal="true"`,
    `aria-labelledby` the question and `aria-describedby` the consequence, ids from `useId`. The cancel
    button reads "Keep" — both callers say it, so no label prop (ST1). The confirm is a `ReasonedButton`,
    so a blocked confirm follows D2's one not-operable rule (ST4). No translation import (AC25). ST1: two
    callers, `LocaleActions` now and the bulk `PanelActions` named by R27 and R29.
  - **Open state.** `askingRebuild` stays in `useLocaleActions`; the dialog is mounted only while it is
    true, and the part has no `open` prop, so mounting is the one owner (ST4). Not in the URL (UI2).
  - **Mount.** `SideDrawer` renders an empty slot element as the panel's last child, holds it in state
    through a callback ref and provides it through `DrawerOverlayContext.ts`, read by
    `useDrawerOverlay.ts`; the hook throws outside a `SideDrawer` and returns nothing until the slot is
    attached. `ConfirmDialog` portals into the slot. Its root is `position: absolute; inset: 0` against
    `.panel` (`position: relative`): a dimmed ground with the box centred, and a transparent catcher
    `position: absolute; top: 0; bottom: 0; right: 100%; width: 100vw` over the drawer's backdrop. No
    `position: fixed` (the panel carries a transform while it slides in) and no `z-index`: being the last
    child, it paints over the panel's content. ST2: the feature cannot reach the widget's panel, only the
    shared drawer can offer it. ST5: the scroll container and the muted row's opacity rule out an inline
    box. R28: the box stays inside `SideDrawer`'s own stacking context.
  - **Escape.** `useDialogKeys` registers one `keydown` listener on `window` with `capture: true` while
    the dialog is mounted. On Escape it calls `preventDefault`, `stopPropagation` and `onCancel`. On Tab
    and Shift+Tab at either end of the box's buttons it wraps focus; if focus is outside the box, it moves
    to the first button. `SideDrawer`'s own listener returns early when `event.defaultPrevented`. Popovers
    keep Radix's own Escape, so Escape on an open menu or Help closes only that popover — this also fixes
    today's defect where it closed the drawer. A `window` capture listener runs before every `document`
    listener whatever their order, so the dialog's Escape never reaches `SideDrawer`, the modal store or a
    host trap, however often `SideDrawer` re-subscribes. No popover stops propagation, so seam-trace
    finding 1 stays lapsed. ST4: one Escape owner at any moment.
  - **Clicks.** Mousedown on the ground and on the catcher is prevented, and a click on either does
    nothing: a destructive alert dialog is not dismissed by a stray click (Payload's own confirmation uses
    `closeOnBlur: false`), and a click meant for the dialog never closes the drawer and drops the run draft
    (UI6).
  - **Focus.** Initial focus is Keep. `MoreMenu`'s item click focuses the trigger, marks that an item was
    chosen, closes the menu, then runs the item; `onCloseAutoFocus` is prevented after an item.
    `ConfirmDialog` records `document.activeElement` on mount and, on unmount, focuses it if it is
    connected and inside the panel, otherwise the panel. `LocaleActions` renders More while
    `items.length > 0 || commands.pending || askingRebuild || row.kind` is `queued` or `translating`, and
    makes it not operable when blocked, pending or it has no items. ST4: `MoreMenu` owns trigger focus at
    selection, the dialog owns the return. AC23 holds after the row turns queued.
  - **Feedback.** `onConfirm` calls `settleRebuild()` then `commands.rebuild()`, which never rejects;
    `onCancel` calls `settleRebuild()`. `confirmReason` is a short reason while the row is blocked,
    otherwise none. Nothing is optimistic (UI5).
  - **Words.** Question "Rebuild <locale> from <original>?"; consequence `rebuildLoss(locale, original)`
    with the Q3 words, beside the untouched `rebuildConsequences`; confirm "Rebuild <locale>"; cancel
    "Keep".
- **Consequences:** `SideDrawer` gains a slot, a context and the `defaultPrevented` check; they reach
  both bulk drawers, where Escape on a Help now closes only the Help (accepted under Q8; walked once).
  `shared/ui/Confirm` keeps one caller, the bulk panel, until the collection task. `HostDrawer`,
  `PopoverLayer`, the slugs, `layers.module.scss`, `abovePanel`, the modal provider fixture,
  `ConfirmationModal` and `useModal` are gone, and the panel's open state goes back to `TranslateDocument`.
  A More with no items is shown, not operable, on queued and translating rows; when a run ends failed or
  not started it unmounts as today. The bulk caller must keep its opener mounted while its dialog is open
  (today `PanelActions` swaps its buttons for `Confirm`), or focus goes to the panel — a contract note for
  the collection task. `SideDrawer` still has no focus trap of its own; the dialog traps only itself.
  Seen only in a browser: centring and dimming in light and dark, the catcher over the backdrop, focus
  return in Safari and Firefox, how a screen reader reads the alert dialog (walk W2), and whether any
  Payload page-level listener marks Escape handled outside a modal, which would stop Escape from closing
  the drawer (walk W1; the fallback is to narrow the check to Escapes a popover handled).
- **Reversible:** yes — client only, nothing stored, no public path; undo by restoring the inline
  `Confirm` in `LocaleActions` and dropping the slot and the check.
- **Guarded by:** D9 rules 3–7 (built in steps 1 and 5). Tests in step 1: an Escape a capture listener
  marked handled does not close `SideDrawer`, a plain one does once; Escape on the open More menu and on
  the Tags Help closes only it; inside `onSelect`, `document.activeElement` is the More trigger, and after
  an item and a timer tick focus is where the item left it. Tests in step 5, each able to fail against
  broken code: the alert dialog "Rebuild Nederlands from English?" is inside the drawer's dialog and no
  `ModalProvider` is in the tree (AC24); a `document` capture listener that calls `preventDefault`,
  registered before the drawer opens, and a `document` bubble listener both see nothing of the first
  Escape while the dialog is open (fails for a `document` capture or bubble listener in the dialog); the
  panel re-renders after the dialog opens, so `SideDrawer` subscribes again, and one Escape still removes
  only the dialog, a second closes the drawer; Keep sends no request, Rebuild exactly one (`targets:
  ["nl"]`, anew) and the row shows queued, a failed request shows today's error line (AC20); after
  opening, focus is on Keep — it left More — and still on Keep after a timer tick; Keep puts focus on More;
  Rebuild, then waiting for "queued", leaves focus on More; Tab from Rebuild goes to Keep and Shift+Tab
  from Keep to Rebuild (AC23); a click on the ground and on the catcher leaves both open and sends nothing;
  `useDrawerOverlay` throws outside a `SideDrawer`. The trap reads no layout, so no `getClientRects` stub
  is needed for the dialog; the stub and `tabIndex={-1}` stay for any test that relies on Radix moving
  focus.

#### D5. The answers for blocks that don't match

- **Context:** the answer already lives in the panel's selection state; the line needs only the counts
  the read already sends and the original's label; Q1 makes the diagram a fixed example; the bulk
  panel's answers are of another type (`skip | append | rebuild`), so the group must not know the
  values.
- **Options considered:**
  - A controlled choice group with the line and the diagram composed by `UnlinkedListAnswers` (max-reuse).
  - Concrete radios in `UnlinkedListAnswers` (min-new-abstraction).
  - A choice group generic over its values with a `disabled` state; the tree's "answered" hint removed (cleanest-boundaries).
- **Decision:** `ChoiceGroup<T>` generic over its values, with `disabled` (the radios lock while a run
  command is pending, as today), the consequence line as a prop and the picture as children, so both
  panels get the same spacing the design system draws. The answer stays in the selection state (ST4);
  the line is computed on render by `consequenceOf` (UI4); `BlockExample` takes only the answer. The
  line and the diagram appear once an answer is chosen; until then the bar's Translate is not operable
  and its Help gives the reason. The field tree's "answered" hint and `answeredHint` go; their words
  move to `unmatchedBlockWords`.
- **Consequences:** the bulk panel can adopt the group unchanged. Tests change the radio names from
  AC13. A second radio drawing on the document side is ruled out.
- **Reversible:** yes.
- **Guarded by:** the `designRulesHold.test.ts` rule that `type="radio"` appears only in
  `shared/ui/ChoiceGroup/` (step 3); AC13 and AC14 component tests (step 3); the AC15 test that the
  diagram does not change with the counts and is `aria-hidden` (step 4).

### The guard list (D9, minor)

Rules in `src/client/__tests__/designRulesHold.test.ts`, worded over the whole client tree, not over
today's instances:

1. Outside `shared/ui/`: no `$isIconButton`, no `CloseIcon` or `MoreIcon` import, no `type="radio"`, no
   `.close` or `.remove` rule in a widget or feature stylesheet; the bulk files on a list that may only
   shrink (step 1; the radio rule in step 3).
2. `LanguageTranslateIcon` is imported only under `shared/ui/TranslateButton/` (step 2).
3. No `useModal`, `ConfirmationModal`, `Modal` or `ModalProvider` from `@payloadcms/ui`, and no
   `@faceless-ui/modal` import (step 1).
4. `onEscapeKeyDown` and `stopPropagation` appear only under `shared/ui/ConfirmDialog/` (step 1).
5. `addEventListener("keydown"` appears only in `shared/ui/SideDrawer/SideDrawer.tsx` and
   `shared/ui/ConfirmDialog/useDialogKeys.ts`, the latter on `window` with `capture: true` (step 1,
   extended in step 5).
6. `alertdialog` appears only under `shared/ui/ConfirmDialog/`; `createPortal(` only in `SideDrawer.tsx`
   and `ConfirmDialog.tsx`; the `ConfirmDialog` stylesheet has no `position: fixed` and no `z-index`;
   files under `shared/ui/ConfirmDialog/` import only React, `react-dom` and the shared parts it is built
   on (`SideDrawer`, `ReasonedButton`, `Button`) (step 5).
7. `shared/ui/Confirm` is imported only from the bulk list, which may only shrink (step 5).
8. The props types of `ReasonedButton`, `IconButton` and `TranslateButton`, checked by check-types
   (steps 1–2).
9. The file-size test, `layersHold.test.ts` and the lint zones (existing).

### Build sequence

1. Shared icon button, popovers, Help spacing, px type, secondary colour, dot colours, the drawer's
   Escape rule — `IconButton` (props omit `disabled`) for the drawer close and the `MoreMenu` trigger;
   `MoreMenu`'s `aria-disabled`, its trigger focus before an item runs and its return focus suppressed
   after an item; `InfoPopover` margin and centring; `SideDrawer` ignores an Escape whose default was
   prevented; px and `theme-elevation-600` in every in-scope stylesheet; `ColorIndicator` and
   `PanelStatusMarker` on Payload variables; `designRulesHold.test.ts` with D9 rules 1, 3, 4 and 5; the
   `SideDrawer` Escape test, the panel test that Escape on an open menu or Help closes only it, and the
   `MoreMenu` tests (D4 "Guarded by"); the repository's plugin UI rules say `theme-elevation-600` for
   secondary text. `TranslateDocument` keeps its own `open` state. Walk W1, light and dark: Escape closes
   an open menu or Help, then the drawer, at the top level of a document and on a list view, which also
   shows that no page-level handler marks Escape handled; in the bulk panel, Escape on a Help closes only
   the Help. Unblocks steps 2–5 · covers: R1, R9, R10, R17, R21, R22 · one task · incremental
2. Translate button and the field control — `ReasonedButton` `busy` and its narrowed props;
   `TranslateButton` with the spinner, the icon-only union and a visible reason; `ReasonedButton`'s span
   `hidden`; `ControlBody.tsx` with one translate-button position across ready, translating,
   translated and failed (seam-trace round 1, finding 4), `localePairOf`, `fieldControlText.ts`; every field
   state on `TranslateButton` or `Button` sm; the wrap rule; the run bar's start command on
   `TranslateButton` (pressed → `busy`, the other commands keep `WAITING`); the header on
   `TranslateButton` `iconOnly` with the marker as `adornment`; the translate-icon guard rule. Field
   control tests rewritten from AC3–AC8 first, the AC6 test with a request count of one and the same
   focused node across busy; the `RunButton` test. Walk W3: the busy field button keeps focus and its
   width; a screen reader on the name change. · covers: R2, R3, R4, R5, R6, R7, R8, R22, R23 · one task · incremental
3. Words, tag, choice group and line; the one-line run bar — `unmatchedBlockWords.ts`; tag, legend,
   picking hint, bar reason, menu words; `ChoiceGroup` in `UnlinkedListAnswers` with the line;
   one-line `IdleLine` and `LiveControls` with `RunRules`; the radio guard rule; the word sweep over
   every state so far; a test that a stale answer does not reach the run request. · covers: R11, R12, R13, R15, R16, R18, R19, R22 · one task · incremental
4. The example diagram — `BlockExample` under "For example" in the group's picture slot; the AC15 test.
   · covers: R14 · one task · incremental
5. The rebuild dialog — `SideDrawer`'s overlay slot, `DrawerOverlayContext.ts` and `useDrawerOverlay.ts`;
   `shared/ui/ConfirmDialog/` (component, types, `useDialogKeys`, stylesheet with ground, catcher and
   box); `rebuildLoss`; `LocaleActions` opens the dialog in place of the inline `Confirm`, keeps More
   rendered by the D4 rule and passes the blocked reason as `confirmReason`; `askingRebuild` kept; the step
   5 tests under D4 "Guarded by"; the word sweep extended to "row menu open", "rebuild dialog open" and
   "rebuild blocked"; D9 rules 5–7. Walk W2 (Chrome, Firefox, Safari; light and dark): the dialog centred
   over the dimmed drawer content, also with `.body` scrolled; a click left of the panel does nothing;
   Escape closes the dialog, then the drawer; Keep and Rebuild, pressed from the keyboard and with the
   mouse, leave focus on More, also once the row shows queued; a screen reader announces the question and
   the consequence; with the panel opened inside a host document drawer, the dialog's Escape and clicks
   leave the host drawer open and unchanged; the bulk panel checked once. · covers: R16, R20, R22, R28, R29 · one task · incremental
6. Handover — proposed README text for the field control's look and the panel's words
   (`README.md:97-100`, `:142-163`), for the owner to place. · covers: R24 · incremental

If the owner takes the locale-switch defect in (Open questions), it is its own step right after step 2.

### Open questions / unresolved

- **A field translation that finishes after a locale switch (seam-trace finding 3).** The field
  control stays mounted across a locale switch; an answer that arrives after the switch is written
  into the locale switched to, marked modified, and saved there; Undo and Again also survive the
  switch, so Undo writes the earlier locale's value into the new one. It is not new — today's control
  behaves the same — and no requirement asks for it, so whether it goes into this change is the
  owner's call. Recommended: take it in, as its own step right after step 2, because the result is a
  silent wrong-locale value that Save stores (UI6). Smallest shape, no wire change, about 6–8
  statements in `model/FieldControl.types.ts`, `model/fieldControl.ts` and
  `ui/TranslateFieldControl.tsx`: the outcome records the target locale it was made for; the view
  treats an outcome whose target differs from the current locale as idle, derived on render with no
  effect (UI4), so Undo and Again go with the switch; after the request, `translate()` compares the
  target it captured with the current locale and, on a mismatch, writes nothing and does not mark the
  form modified. It must follow step 2, because the file sits near its 80-statement ceiling until
  `ControlBody` moves out. Its test holds the answer, switches the mocked locale, resolves, and asserts
  no form write; it shows the guard, not the form's own state replacement on a switch. Blocks nothing.
- **The panel inside a host document drawer.** `SideDrawer` on `body` (z 100) sits above Payload's
  modal container (30), and the host drawer's focus trap pulls focus out of the panel; this is not new.
  The dialog's Escape and clicks never reach the host; without the dialog, one Escape closes the host
  drawer and the panel with it, as today. Recommended: decide whether the panel is meant to be used there;
  if yes, the panel needs to pause the host trap, which is its own decision under R28; if no, hide the
  header trigger inside a host document drawer. Blocks nothing in this change.
- **A host layer opened from the panel (seam-trace round 2, finding 6, in a new form).** Any host layer
  sits under `SideDrawer`. assumed: the panel never opens one without closing itself first — owner to
  confirm.
- **The words for a blocked Rebuild.** assumed: "Wait until the current run finishes." It joins the R16
  sweep — owner to confirm. Affects step 5.
- **More on a row whose run failed or never started.** assumed: it unmounts as today when the row has no
  items; focus falls to the page if it was still on More — owner to confirm.
- **The "up to date" dot colour.** Payload's success scale is its blue scale, so `theme-success-500`
  is the "translating" colour and Payload has no green. assumed: `theme-success-650`, a darker blue
  that does not pulse, with the status word carrying the meaning — owner to confirm. The alternative
  is no dot for "up to date"; the design system's StatusDot table has no such row. Affects step 1.
- **"Disabled" in AC5 and AC6.** assumed: `aria-disabled="true"` and a click that sends nothing, not
  native `disabled` — owner to confirm. Affects step 2 tests.
- **Locale labels given per admin language.** They keep resolving in English, so R3's sentence names
  locales in English for such hosts. assumed: out of scope, fixed with the collection task because the
  fix touches the bulk server boundary — owner to confirm.
- **The bulk panel's rebuild hint.** assumed: it keeps today's words until the collection task moves
  it to `rebuildLoss` — owner to confirm.
- **Before an answer is chosen.** assumed: the line and the diagram are hidden until an answer is
  chosen — owner to confirm. Affects steps 3–4.
- **Behaviour seen only in a browser.** Centring and dimming of the dialog, the catcher over the
  backdrop, focus return in Safari and Firefox, how a screen reader reads the alert dialog and a busy
  button's new name, and whether a page-level handler marks Escape handled. Walks W1 (step 1), W2
  (step 5) and W3 (step 2) settle them; a walk that disagrees blocks its step until D4 or D2 is
  revisited.

Lapsed with the modal-store design: the field control's Help inside a host document drawer (no popover
stops propagation, so Escape there behaves as today), the bulk panel's move onto `HostDrawer`, and
seam-trace round 2 findings 1, 2, 4 and 7.

### Accepted deviations (if any)

- **ST1, `shared/ui/Confirm`.** After step 5 it has one caller, the bulk `PanelActions.tsx`. Permitted
  by R27 ("the shared inline `Confirm` stays while the bulk panel uses it"). Cost: a shared part with
  one caller. Revisit when the collection task moves the bulk confirmation onto `ConfirmDialog` (R29),
  then delete it; the shrinking import list (D9 rule 7) tracks it.

### Rejected / grafted (for the record)

Rejected in the third pass (D4):

- The rebuild confirmation on Payload's modal store, with the panel as a store item (`HostDrawer`,
  `PopoverLayer`, slugs, layer numbers 200/201) — the second pass's choice, reversed by the owner on
  2026-12-08: it drags the whole panel into Payload's modal stack and breaks against host document
  drawers.
- An inline absolute dialog in the row whose containing block resolves to the panel
  (min-new-abstraction) — UI3: a muted row's `opacity` makes a stacking context, so a dialog open when a
  run goes live is faded and overdrawn; its stylesheet guard could not cover opacity.
- `stopPropagation` in `MoreMenu`'s and `InfoPopover`'s Escape (max-reuse) — ST4, UI3: the shared Help
  would take over a host drawer's Escape and bring back seam-trace finding 1 on the field control inside
  a host document drawer. Radix's `preventDefault` plus `SideDrawer`'s check keeps popovers local.
- A `document` capture listener in the dialog (max-reuse) — runs after a host trap's earlier capture
  listener on the same node, so it depends on registration order; `window` capture does not.
- The claim that a `defaultPrevented` check makes the panel impossible to close inside a host drawer
  (max-reuse) — refuted: the store closes the host drawer, which unmounts the panel; the end state is
  today's.
- An inline fallback render outside a drawer (max-reuse) — ST5: a production branch only tests need;
  the hook throws instead.
- A `position: fixed` catcher (max-reuse) — breaks under the panel's slide-in transform; the catcher is
  absolute and extends left from the panel.
- The drawer's backdrop closing the drawer under the dialog (min-new-abstraction) — UI6: the run draft
  is dropped by a click meant to dismiss a dialog.
- More kept only while it has items, is pending or has its dialog open (min-new-abstraction,
  cleanest-boundaries) — AC23: More unmounts once the row shows queued, and focus falls to the page.
- A drawer-layer provider owning every Escape through a stack each popover registers with
  (cleanest-boundaries) — ST5, ST6: nine files, a registration in every popover and a changed Escape for
  the bulk drawers solve what one check and one dialog listener solve; it takes every Escape on the page
  for the drawer's whole lifetime, and a popover that forgets to register fails open.
- The ground and backdrop as Keep (cleanest-boundaries) — needs a channel from `SideDrawer` to the
  dialog.
- A `returnFocusTo` ref and a per-item focus field on menu items (cleanest-boundaries) — ST1: focusing
  the trigger before any item runs covers both kinds of item; its premise that the dialog cannot record
  its opener holds only without that rule.
- An `open` prop and a cancel-label prop on the dialog (cleanest-boundaries, min-new-abstraction) —
  ST4 (mounting already owns "open") and ST1 (both callers say "Keep").
- `<dialog>.showModal()` (no candidate) — the browser's top layer sits above every host layer, the
  stacking competition R28 forbids.

Grafted in the third pass: the spine from max-reuse (portal through a `SideDrawer` context, More kept
rendered while queued or translating, trigger focus first with return focus suppressed, the opener
recorded on mount, the catcher); from min-new-abstraction the `window` capture listener, the
`defaultPrevented` check in `SideDrawer`, the trap in the same listener and the order-independence test;
from cleanest-boundaries the hook that throws outside a drawer, `ReasonedButton` as the dialog's confirm
with a reason, the host stand-in listener test and the import rule for the dialog's folder. Hardened at
adjudication: an empty slot as the panel's last child instead of portalling into a node React also
fills, and the catcher as an absolute element.

Rejected in the first and second passes (decisions that stand):

- Busy as an internal `WAITING` reason in the translate button — an upward import from `shared` into
  `features/run-bar` (ST2), and it describes a button already named "Translating…".
- `IconButton` over `ReasonedButton` with a reason input — ST1 on that input, and two new phrases for
  the R16 word sweep.
- A re-entry guard in `translate()` — a second owner of "not operable" (ST4).
- A generic shared action button, a shared `Spinner`, a model file for the diagram's rows — ST1: one
  caller each.
- `localeChoicesOf` taking the admin language — edits the bulk server boundary (R25); not required by R3.
- Folding `rebuildConsequences` into the words file — breaks the bulk import, which R25 keeps unedited.
- Rewording `rebuildConsequences` in place — silently changes the bulk hint, and the Q3 words need the
  original's label.
- Replacing `RunButton` whole with the translate button — puts the translate icon on Run now, Cancel
  and Retry, against the design system's icon rule.
- A one-caller field-control hook — ST1; the budget is met by moving the body component out.
- An `icon` variant on `Button` — no required accessible name.
- No choice group — two hand-drawn radio groups for one concept is the missing abstraction ST1 allows.
- A translate button over `Button` — leaves `ReasonedButton` with one caller and writes a second
  not-operable-with-a-reason rule.
- A shared type partial and generic colour tones — ST5: renaming working colour names and adding an
  import to every stylesheet buys nothing the guard test does not.

Grafted in the first and second passes: the field control split without a hook; the header through the
translate button; the generic `ChoiceGroup<T>` with `disabled`; `localePairOf`; `RunRules`; the guard
test with a shrinking list of out-of-scope files; `onConfirm` that never rejects; `ReasonedButton`'s span
`hidden`; `rebuildLoss` beside the untouched `rebuildConsequences`; only the start command on the
translate button; `busy` on `ReasonedButton` with the run bar's other commands kept on `WAITING`; the
icon-only union with `adornment`; More's trigger rule in `MoreMenu`.

Re-check of the grafted whole: every new edge points down or stays within `shared/ui` without a cycle
(ST2, ST3); "panel open", "dialog open", Escape order, trigger focus, focus return, the overlay slot,
"not operable" and `aria-busy` each have one owner (ST4); `ConfirmDialog` holds one dialog, `SideDrawer`
its shell, slot and Escape rule, `MoreMenu` its trigger and items (ST6); `unmatchedBlockWords` stays one
subject within 8 functions (ST6); UI1–UI6 hold. No known form attached to D1–D9 was missed.

### Next

A seam walk of the three seams this pass changed — the dialog and `SideDrawer`'s Escape, `MoreMenu` and
the dialog's focus, the overlay slot and the row — is recommended before step 5 is built. Step 1 no
longer depends on it and can be built first.
