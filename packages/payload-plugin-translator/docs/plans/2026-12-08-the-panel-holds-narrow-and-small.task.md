## Task — the document panel holds at a narrow width and its small controls can be hit

Source: 2026-12-08-the-panel-holds-narrow-and-small.source.local.md
Requirements: 2026-12-08-the-panel-holds-narrow-and-small.task.md

### Problem Statement

The 2026-12-07 stress audit (`2026-12-07-the-admin-ui-holds-under-stress.task.md`) found that the
document Translations panel breaks with realistic data: long locale labels wrap, notes squeeze the
status, small text fails contrast and several controls are far below a 32px target. Since then the
panel was reworked — one run bar under the header replaced the per-row translate buttons and run
controls, and each locale row gained an "Include in the run" checkbox. This task re-checks the
layout and small-control findings against the reworked panel, records which ones the rework
already removed, and defines the fixes for what remains, so the panel stays readable at a 360px
drawer and every control in it is large enough to hit and named well enough to hear.

### Re-walk (2026-12-08)

Walked on the seeded dev document Pages / 9 ("Rows: the original grew") with the drawer at its
natural 560px and forced to 360px, light theme. The stress data was injected into the rendered DOM
only (labels "Português (Brasil)" and "中文（台灣，繁體）", a former-original note, Not linked tags,
a 60-character leaf label at level 5, a group label with "· added whole", a failed run bar with a
long provider message, Retry · 3 and the new-run warning, and a queued bar with Run now and
Cancel · 3). Nothing was saved, no translation was started, run or cancelled, and no file was added
to `apps/dev`. Measurements came from a DOM script (box sizes, overflow, computed text contrast);
screenshots were looked at and not kept.

| Audit # | State after the rework | Evidence |
|---|---|---|
| L1 locale name column | **Remains.** `.name` is still `width: 6rem` (`widgets/translate-document/ui/styles.module.scss:123-128`); both long labels wrap to two lines at 560px and 360px (78×40). | walk |
| L2 failed message | **Moved to the run bar, partly remains.** The message wraps and a URL breaks at 360px, with no sideways scroll; line breaks are still collapsed (`failedLine` renders into a plain `<p>`, `features/run-bar/ui/FailedControls.tsx:27-29`). The bar sits outside the scrolling body (`TranslationsPanel.tsx:160-162`) and measured 229px tall at 360px with a five-line message. | walk + code |
| L3 queued row actions clipped | **Removed.** The row has no run controls now; in the bar, Run now and Cancel · 3 (32px tall) fit beside a three-line status at 360px. | walk |
| L4 unlinked-list notice squeezed | **Removed** as worded; replaced by the Not linked tag — see N1. | walk |
| L5 tree, list without links | Not re-walked (not part of this task); stays in the audit. | — |
| L6 60-character label five levels deep | **Leaf: removed** (wraps to three lines in 143px at 360px; the tag stays beside it). **Group with a note: remains** — "· added whole" and the count do not shrink (`entities/translation/ui/FieldTree/styles.module.scss:56-62`), so a long group label gets ~104px and three lines. | walk |
| L7 former-original note | **Remains, worse.** `.formerOriginal` is `flex-shrink: 0` (`styles.module.scss:130-134`); at 360px it crushes the status column so "9 of 9 fields" breaks one word per line, the note collides with it, and the panel body gains a horizontal scrollbar. | walk |
| L8 row control heights | **Removed.** The split button is gone; bar buttons measure 32px at both widths and the row's ⋯ menu 32×32. | walk |
| L9 controls under 32px | **Remains**, plus one new control: Close panel 20×20, info triggers 11×11, field checkboxes 13×13 (0 of 19 wrapped in a label), Filter fields input 302×24, and the new "Include <locale> in the run" checkbox 13×13. The excluded summary and panel "Try again" were not on screen; by code unchanged (`FieldTree.tsx:50-53`, `TranslationsPanel.tsx:93-95`). | walk + code |
| L10 auto-translate note codes | **Remains** (`TranslationsPanel.tsx:172-177`, `auto.targets.join(" · ")`). | code |
| L12 small secondary text contrast | **Remains and spread.** `--theme-elevation-500` text at 9.75px measured 3.95:1 on white, now also on the new scope line under each status ("0 of 9 fields", `styles.module.scss:80-84`). `--theme-elevation-600` text measured 5.83:1. | walk |
| S4 per-field Undo / Again | **Remains** (`widgets/translate-field-control/ui/TranslateFieldControl.tsx:61-71`): names "Undo" / "Again", `$size="sm"` = 24px. Not exercised in the browser: it needs a real translation. | code |
| S5 Undo leaves the form modified | Declined by the owner on 2026-12-08; recorded in the audit report. | — |
| **N1 (new)** status beside a Not linked tag | At 360px "Written by hand ⓘ" runs into the Not linked tag: `LocaleStatus` `.status` is `white-space: nowrap; flex-shrink: 0` (`entities/translation/ui/LocaleStatus/styles.module.scss:1-10`) inside a 74px column. | walk |
| **N2 (new)** failed bar grouping | At 560px Retry · 3 and the next run's "2 locales · 18 fields" share one line, so Retry reads as part of the new run; the warning about the failed locales sits under the Translate button. | walk |

### Requirements

- R1 (in) A long locale label does not wrap in the row: the name column sizes to its label up to a cap, then shortens with an ellipsis and keeps the full label available (title and accessible name).
- R2 (in) The former-original note never squeezes the row's status and never causes sideways scroll; it gets its own line in the status column when there is no room beside it.
- R3 (in) The row status and the Not linked tag never overlap (N1); when they do not fit side by side, the tag moves to its own line.
- R4 (in) In the field tree, a long group label keeps a readable width: the note ("· added whole", "· own <locale> blocks"), the tag and the count drop under the label when space runs out. Leaf labels keep today's behaviour.
- R5 (in) The run bar at 360px: the failed message keeps the provider's line breaks, breaks long tokens, and is clamped to three lines with a control to show the rest; the failed run's message and Retry · N read as one group, the new run's summary and its Translate button as another, with the new-run warning under the group it warns about (N2). Run now + Cancel · N keep today's wrapping.
- R6 (in) [inferred] The clamp in R5 exists because the bar is fixed above the scrolling list — rests on: `TranslationsPanel.tsx:160-162` places the bar outside `.body`, and it measured 229px at 360px with a five-line message.
- R7 (in) The audit report is not re-derived: the re-walk table above is the record of what the rework removed (L3, L4, L8, L6 for leaves) and what remains.
- R8 (in) Every control in the document panel has a hit area of at least 32×32 without changing what is drawn: Close panel, every info "?" trigger (header Tags, Written by hand, added whole, own blocks, Why every field is translated), the "Include <locale> in the run" checkbox, field checkboxes, the Filter fields input (32px tall), the "N fields excluded" summary and the panel's "Try again".
- R9 (in) In the field tree, a field's checkbox and its name are one label: clicking the name toggles the checkbox. The locale row is not changed this way, because its name is the expand button.
- R10 (in) Secondary text in the panel reaches at least 4.5:1 in the light theme and still passes in the dark theme: the scope line, time-ago text, the footer, the auto-translate note, tree counts and muted notes, the pick count and the excluded list.
- R11 (in) The per-field control's Undo and Again are named "Undo translation of <field>" and "Translate <field> again from <source>", with <field> the field's label as the editor sees it and <source> the original locale's label, and have a 32px hit area.
- R12 (in) The auto-translate note names target locales by their labels, as the source and every row already do.
- R13 (in) The audit report records S5 as declined by the owner on 2026-12-08, because Payload's own fields behave the same.
- R14 (in) Verifying the layout leaves no test-only page, fixture or script in `apps/dev`.
- R15 (out) The collection list status column and the bulk collection panel. Shared controls fixed for R8 (`shared/ui/InfoPopover`, `shared/ui/Checkbox`) reach them as a side effect; they are not walked or changed on purpose.
- R16 (out) A "Needs a decision" status.
- R17 (out) Cancelling one locale of a run.

### Non-functional scan

- Accessibility — relevant: R8–R11 are the accessibility items (target size, label association, contrast, accessible names).
- i18n / localization — relevant: R1, R12 (labels vs codes; a CJK label in the walk); R11's <field> must read a localized Payload label.
- Security / access — N/A: no endpoint, access rule or rendering of untrusted HTML changes; the provider message is still rendered as text.
- Performance — N/A: no measured problem.
- Observability — N/A.

### Codebase map

All paths under `packages/payload-plugin-translator/src/client/`.

- Panel shell, header, close, auto note, footer: `widgets/translate-document/ui/TranslationsPanel.tsx`, `styles.module.scss` (`.close`, `.name`, `.formerOriginal`, `.scope`, `.auto`, `.drafts`, `.action`).
- Locale row: `widgets/translate-document/ui/LocaleRowView.tsx` (include checkbox, status column), `LocaleToggle.tsx` (name), `LocaleNotes.tsx` (former original, Not linked tag).
- Row status: `entities/translation/ui/LocaleStatus/` (`.status` nowrap, `.when`); tags: `entities/translation/ui/Tag/`, `NotLinkedTag/`, `DriftTag/`.
- Run bar: `features/run-bar/ui/` (`RunBar.tsx`, `FailedControls.tsx`, `LiveControls.tsx`, `IdleControls.tsx`, `IdleLine.tsx`, `styles.module.scss`); bar text from `entities/translation/model/barText.ts` (`failedLine`, `liveLine`).
- Field tree: `entities/translation/ui/FieldTree/` (`TreeItem.tsx`, `NodeCheckbox.tsx`, `FieldTree.tsx` excluded summary, `styles.module.scss`); filter and counts: `features/translate-fields/ui/PickFields.tsx`, `WholeDocument.tsx`, `styles.module.scss`.
- Shared controls: `shared/ui/InfoPopover/` (trigger has `padding: 0`), `shared/ui/Checkbox/` (1rem box), `shared/ui/Button/` (`$size` sm = 24px, md = 32px), `shared/lib/assets/icons/CloseIcon.tsx` (1em).
- Per-field control: `widgets/translate-field-control/ui/TranslateFieldControl.tsx`, `styles.module.scss`.
- Tests to update: `widgets/translate-field-control/ui/__tests__/TranslateFieldControl.test.tsx:106,123,127` (names "Undo", "Again"); `widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx:55` (auto note text with codes).
- Audit report: `docs/plans/2026-12-07-the-admin-ui-holds-under-stress.task.md`.
- Prior art: the audit above; `2026-12-07-one-bar-for-the-run.task.md` / `.design.md` (the bar's states and wording); `2026-12-08-the-locale-checkbox-mirrors-its-fields.task.md` (the include checkbox).

### External dependencies

- Payload passes the client field to a `beforeInput` component as the `field` client prop, beside `path` (`node_modules/@payloadcms/ui/dist/forms/fieldSchemasToFormState/renderField.js:47-52, 243-249`, @payloadcms/ui 3.90.1). R11 can read `field.label` from there; the label may be a string, a per-language record, a function or `false`, so it is resolved with Payload's translation helper and falls back to the field name.
- Correction at design: the client field's label is never a function — `createClientField` calls a label function on the server and passes its result (`node_modules/payload/dist/fields/config/client.js:141-151`), so the client sees a string, a per-language record, `false` or nothing (`StaticLabel`, `payload/dist/config/types.d.ts:442`). Payload's translation helper lives in `@payloadcms/translations`, which this package does not depend on and `@payloadcms/ui` does not re-export (its `shared` and `client` exports checked); see decision 8.

### Task restatement

Make the document Translations panel hold at a 360px drawer and make every control in it big
enough to hit and named well enough to hear. In the locale row: the name column sizes to its label
up to a cap and then shortens with an ellipsis; the former-original note and the Not linked tag
move into the status column and drop to their own line when there is no room beside the status. In
the field tree: a field's checkbox and its name become one label, and a long group label keeps its
width by letting its note, tag and count wrap under it. In the run bar's failed state: the failed
run (message and Retry) and the next run (summary, Translate and the warning) become two groups,
and the message keeps the provider's line breaks, breaks long tokens and is clamped to three lines
with a control that shows the rest. Every small control gets a 32×32 hit area without changing what
is drawn, small secondary text reaches 4.5:1, the per-field control's Undo and Again say which
field and which original they mean, and the auto-translate note names locales by their labels.

Risk: **high**. The change touches shared code with several consumers — `InfoPopover` (also in the
bulk panel and the per-field control), the stub world every panel and list test runs on, and a new
shared hit-area style — and its main criteria are layout, which the jsdom suite cannot see: they
are witnessed only in a browser. Coverage of behaviour is good (327 files, 4093 tests green before
the change); the risk is in what the suite cannot measure.

### What already exists

- Platform: `text-overflow: ellipsis` with `white-space: nowrap` shortens one line; `title` keeps
  the full text; `white-space: pre-line` keeps line breaks; `overflow-wrap: anywhere` breaks long
  tokens; `-webkit-line-clamp` clamps to N lines; a `<label>` wrapping an input makes the label's
  whole box toggle it and gives the input its name; a disabled input ignores clicks on its label;
  a `::before` on a non-replaced element (a button, a label, a summary) extends where it can be hit
  without changing its layout; `ResizeObserver` reports a box's size change. Nothing here needs a
  library.
- Installed: `@payloadcms/ui` gives `useTranslation()` (`i18n.language`, `i18n.fallbackLanguage`;
  `exports/client/index.d.ts:265`); it does not re-export `getTranslation`. No browser test runner
  is installed for this package (vitest runs in node and jsdom only, `vitest.config.ts`); Playwright
  exists in the repository only through `apps/cms`.
- Project: the panel fixture (`widgets/translate-document/ui/__tests__/panel.fixture.tsx`) already
  takes a tree (`world({ tree })`), contents with a former original (`sourceLocale`), unlinked list
  rows and seeded runs; it does not take locale labels (a fixed `CHOICES`) or a failure message (the
  stub world's constant `FAILURE_MESSAGE`, `stub-world/model/StubWorld.ts:73`). The precedent for a
  hit area larger than the drawing does not exist in the package; the nearest is the row toggle's
  `height: 32px` with negative inline margin (`widgets/translate-document/ui/styles.module.scss:93-107`).
  `LocaleStatus` and `FieldTree` render only inside the document panel, so changing their styles
  reaches no other screen.
- Verdict: no dependency, no route, no data or wire change. New units: one shared hit-area style,
  one run-bar component for the clamped message, one label-resolving function for the per-field
  control; everything else is a change to an existing component, stylesheet or test double.

### Decisions

1. **The notes live in the status column.** `LocaleNotes` renders inside the row's `.status`
   column, on one wrapping line with `LocaleStatus`; the former-original note and the Not linked tag
   drop under the status when they do not fit beside it. `.formerOriginal` loses `flex-shrink: 0`
   and may wrap its words; `LocaleStatus`' `.status` loses `flex-shrink: 0` and `white-space:
   nowrap` so it can never push the column wider than the row; the scope line ("9 of 9 fields")
   keeps `white-space: nowrap`. Rejected: a CSS grid for the whole row — it rewrites the row for a
   problem that sits in one column; `flex-wrap` on the row — the notes would drop under the whole
   row, not under the status, and the ⋯ menu would move with them. Constraint: R2, R3, the 360px
   walk (L7, N1).
2. **The name column sizes to its label up to a cap.** `.name` drops `width: 6rem` for
   `max-width: 10rem` (the definition's Q4; the walk may lower it so the 360px row keeps the scope
   line on one line), `white-space: nowrap`, `overflow: hidden`, `text-overflow: ellipsis`; the name
   span carries `title={label}`. The include checkbox and the expand button already name the full
   label. Rejected: a wider fixed column — it wastes room beside short labels and still clips a CJK
   label; letting the label wrap — the defect itself. Constraint: R1, L1.
3. **A long group label keeps its width.** A tree item becomes `flex-wrap: wrap`; the label
   (checkbox and name) takes `flex: 1 1 60%`; the note, the tag and the count wrap under it, indented
   to the name. A leaf keeps its layout, apart from decision 4. Rejected: shrinking the note and the
   count — "· added whole" and "3 of 9" read worse cut than wrapped. Constraint: R4, L6.
4. **A field's checkbox and name are one label.** In `TreeItem`, the checkbox and the name sit in
   one `<label>`; `NodeCheckbox` stops setting `aria-label`, so the name comes from the label's text.
   The note, tag and count stay outside the label, so clicking them toggles nothing. The locale row
   is unchanged: its name is the expand button. Rejected: an `onClick` on the name span with
   `aria-labelledby` — hand-written what the platform's label already does, and it would also need
   the disabled rule by hand. Constraint: R9, L9.
5. **One shared hit-area style.** `client/shared/ui/HitArea/styles.module.scss` holds one class:
   `position: relative` and a centred `::before` of at least 32×32 (at least the element's own size
   each way). It is added to the `InfoPopover` trigger (every "?" in the panel, R15 accepts the
   side effect elsewhere), the panel's Close and "Try again", the "N fields excluded" `<summary>`,
   every button of the per-field control (Translate, the disabled Translate, Undo, Again, Try again —
   the definition's Q2), a new `<label>` around the row's include checkbox, and the tree labels of
   decision 4. Tree items get `min-height: 32px` so neighbouring hit areas do not overlap, and the
   header's gap grows where the Tags "?" and Close would otherwise meet. The Filter fields input is
   drawn 32px tall, as R8 asks. The shared `Checkbox` and `Button` are not changed. Rejected: a SCSS
   mixin pulled in with `@use` — no file in the package does it, and the host's build would compile a
   partial import nobody has tested; a copy of the rule in each stylesheet — five copies of one rule;
   wrapping the input in a label inside the shared `Checkbox` — the tree's label of decision 4 would
   nest labels, which HTML forbids; a larger `Button` `$size` — changes what is drawn, in the bulk
   panel too. Constraint: R8, R11, R15.
6. **The failed bar is two groups and its message is clamped.** `FailedControls` renders the failed
   run (message and Retry) and the next run (`IdleControls` and, under them, the warning that a new
   run replaces the failed one) as two groups, each on its own line. The message moves into a new
   `FailedMessage` component in `features/run-bar/ui/`: `white-space: pre-line`, `overflow-wrap:
   anywhere`, clamped to three lines; it measures itself (`scrollHeight` over `clientHeight`, again
   on resize) and shows "Show details" only when the text is cut, then "Show less" (the definition's
   Q3). The `role="alert"` paragraph holds the whole text, so a screen reader hears all of it while
   it is clamped. The words come from `failedLine` unchanged. Rejected: showing the control by a
   character count — wrong at one width or the other; a scrolling message box — a scroll inside a
   bar that is fixed above another scroll, and it needs a focusable region for the keyboard; a
   `<details>` — the summary and the body would repeat the message. Constraint: R5, R6, N2.
7. **Secondary text moves from `--theme-elevation-500` to `--theme-elevation-600`, size unchanged**
   (the definition's Q1): the row's scope line, `LocaleStatus`' time-ago, the auto-translate note,
   the footer, the tree's muted notes, counts and excluded list, and the pick count. The chevron is a
   graphic, held to 3:1, and keeps its colour. Rejected: raising the size to Payload's 12px meta — every
   row would grow. Constraint: R10, the repository's own 4.5:1 rule, the 3.95:1 measurement.
8. **The per-field control names its field.** `TranslateFieldControl` takes Payload's `field`
   client prop, narrowed to `{ name: string; label?: StaticLabel | false }`. A function
   `fieldLabelOf(field, i18n)` in `widgets/translate-field-control/model/fieldLabel.ts` returns: a
   string label as it is; a per-language record's entry for `i18n.language`, else for
   `i18n.fallbackLanguage`; otherwise — no label, `false`, an empty string or no entry — the field's
   name. `i18n` comes from `useTranslation()`. The buttons are named "Undo translation of <field>"
   and "Translate <field> again from <original label>". Rejected: `getTranslation` from
   `@payloadcms/translations` — a new peer dependency for one lookup (Open questions); reading
   Payload's rendered `<label>` through `aria-labelledby` — couples the name to Payload's markup.
   Shape check: an exported component gains a prop. One shape survives: Payload always passes
   `field` to a `beforeInput` component (`renderField.js:47-52`), so the prop is required, and no
   hook gives the field's label instead (`useField` returns value and path only). Constraint: R11,
   S4, the file ceiling (the resolver leaves the component's file, which is near 8 functions).
9. **The auto-translate note names its targets by label**: `auto.targets.map(labelOf).join(" · ")`.
   Constraint: R12, L10.
10. **The test doubles express every scenario the criteria name.** Shape check fired twice.
    - Locale labels: the panel fixture's `show()` takes `choices` (default `CHOICES`), as every other
      member of its options already does. Rejected: a second `show` for long labels — two entry
      points to one fixture.
    - Failure message: `WorldRules` gains `failureMessage: string`, required; the stub world uses it
      for every failed run, seeded or stepped, and `FAILURE_MESSAGE` goes. The two places that build
      rules from nothing set it (`stub-world/scenarios/scenarios.ts` `MIXED`, from which every
      scenario spreads, and `StubWorld.test.ts`' `worldOf`). Rejected: a `message` on the failed
      `SeededRun` — a stepped failure would still carry the constant, so one world would hold two
      messages. Next field of this kind: one line in two places; states admitted equal states
      produced; no implementor outside the repository (test code).
    - A long label five levels deep: `world({ tree })` already takes any tree. A former original:
      contents with `sourceLocale` already do.
11. **Layout is witnessed in a browser on the real components.** The walk runs `apps/dev` on the
    built package. The document-state read is answered in that browser session with a crafted state
    (a `fetch` override set before the panel reads, never written to a file) holding a former
    original, Not linked tags, a five-level tree with a 60-character leaf and a 40-character group
    with "· added whole", and a failed run with a multi-line message and a 120-character URL; locale
    labels, which come from the server config, are replaced in the rendered DOM. Translate, Run now,
    Cancel and Retry are never pressed. The measurement and contrast scripts stay outside the
    repository. Rejected: injecting every state into the DOM — it bypasses the components whose
    layout is under test; a real-browser component test — needs a browser test runner this package
    does not have (Open questions).

Placement: everything stays in the files the codebase map names; new files are
`shared/ui/HitArea/styles.module.scss`, `features/run-bar/ui/FailedMessage.tsx` and
`widgets/translate-field-control/model/fieldLabel.ts` (+ `.test.ts`).

New surface: the hit-area class (callers: `InfoPopover`, the panel, `FieldTree`, the per-field
control, the include checkbox — five stylesheets' worth). `FailedMessage` and `fieldLabelOf` each
have one caller and exist for the file ceilings and the one-component-per-file rule, not as
abstractions. Shape-check triggers fired: a prop on an exported component (decision 8), a field on
the stub world's `WorldRules` and an optional option on `show()` (decision 10).

Written contract: `fieldLabelOf` — its fallback order (string, the editor's language, the fallback
language, then the field's name; an empty result is never returned). Tested as a table.

Escalate: no — presentation inside existing components, no new seam, no data or wire change.

### Acceptance Criteria

Commands run from `packages/payload-plugin-translator`. "The walk" is the browser walk of
decision 11, at a drawer of 560px and of 360px, light theme unless stated.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | With "Português (Brasil)" and "中文（台灣，繁體）" as labels, each locale name is one line at 560px and 360px; a label longer than the cap ends in an ellipsis; the name's `title` and the row's include checkbox and expand button carry the full label. | panel test seeded through `show({ choices })` reading `title` and accessible names; the walk measuring each name's height against one line | the test passes; every name is one line high, a capped one has `scrollWidth > clientWidth` |
| AC2 | R2, R3 | At 360px, with a former-original note on one row and a Not linked tag on another: the panel body's `scrollWidth` equals its `clientWidth`; no two boxes in a row overlap; "9 of 9 fields" is one line; the note and the tag sit inside the status column, under the status when they do not fit beside it. | panel test: the note and the tag render inside the row's status column; the walk with the overlap script | the test passes; the walk finds no overlap, no sideways scroll, a one-line scope |
| AC3 | R4 | At 360px a 40-character group label with "· added whole" gets at least 60% of its row's width and the note sits under it; a 60-character leaf five levels deep still shows its tag beside it. | the walk | both measurements hold |
| AC4 | R5, R6 | A failed message with two line breaks keeps them; a 120-character URL breaks inside the bar; a message cut at three lines shows "Show details", which reveals all of it and turns into "Show less"; a message that fits shows no control; until revealed the bar is no taller than three lines plus the control; Retry · N sits in the failed message's group and the summary, Translate and the new-run warning in the next run's group. | panel test seeded through `failureMessage` (grouping, line breaks in the text, the control with the measured heights stubbed both ways); the walk at 560px and 360px | the test passes; in the walk the breaks show, the URL wraps, the bar's height holds and Retry is never on the summary's line |
| AC5 | R8 | Close panel, every "?" trigger on screen (header Tags, Written by hand, added whole, own blocks, Why every field is translated), the include checkbox, field checkboxes, the "N fields excluded" summary and the panel's "Try again" each have a hit area of at least 32×32, and no two hit areas overlap; the drawn icon and checkbox keep their sizes; the Filter fields input is 32px tall. | the walk with the measurement script: `elementFromPoint` 1px inside each edge and corner of a 32×32 box centred on the control returns the control or an element inside its label; "Try again" walked with the read failing in the browser session | every control passes at 560px and 360px |
| AC6 | R9 | Clicking a field's name toggles its checkbox; `getByLabelText(<field label>)` returns the checkbox; the checkbox has no `aria-label`; the name of a locked field does not toggle it. | panel test opening a tree | the case passes |
| AC7 | R10 | Every text node of the idle panel — R10's items included — computes to at least 4.5:1 against its background in the light and the dark theme; text of disabled controls is exempt, as WCAG exempts it. | the walk with the contrast script, both themes | no node below 4.5:1 |
| AC8 | R11 | After a translation the per-field buttons are named "Undo translation of <label>" and "Translate <label> again from English"; a per-language label reads the editor's language, then the fallback language; with no label, `false` or no matching entry the field's name is used, never an empty name. The ready Translate button has a 32×32 hit area; Undo, Again and Try again carry the same hit-area class. | `bunx vitest run src/client/widgets/translate-field-control`; the walk measuring Translate on a dev field; review of the diff for the other buttons (they need a real translation to appear) | the tests pass; Translate measures 32×32; the review finds the class on each |
| AC9 | R12 | With auto-translate into de and fr from en, the note reads "Auto-translates into Deutsch · Français when English is published…". | panel test with `show({ autoTranslate: { source: "en", targets: ["de", "fr"] } })` | the case passes |
| AC10 | R13 | The audit report's S5 row says it is declined and its "Decisions by the owner" has the 2026-12-08 line with the reason. | review of `2026-12-07-the-admin-ui-holds-under-stress.task.md` | both are present |
| AC11 | R7 | This document's re-walk table names every audit finding listed in the input with removed / remains and evidence. | review of this document | every finding has a row |
| AC12 | R14 | No new or changed file under `apps/dev` from this work. | `git status --short ../../apps/dev` | prints nothing |
| AC13 | — | The suite, types and file ceilings hold; the changed files report no lint error and no format issue. | `bun run test`; `bun run check-types`; `bunx ultracite check <changed files>` | tests and types exit 0; no error or format issue in a changed file |

### Pre-flight

Run against the tree before any change (2026-12-08):

- AC1 — `LocaleToggle.tsx:13` renders the name with no `title`; `.name` is `width: 6rem` and both
  long labels wrapped to two lines (78×40) in the definition's walk · change.
- AC2 — `LocaleNotes` renders beside the status column (`LocaleRowView.tsx:87`), and at 360px the
  body gained a horizontal scrollbar and "9 of 9 fields" broke per word (L7, N1) · change.
- AC3 — a long group label got ~104px and three lines at 360px (L6) · change.
- AC4 — `FailedControls.tsx:27-29` renders the message in a plain `<p>` with no clamp and no
  control; the bar measured 229px at 360px with a five-line message; Retry shared a line with the
  next run's summary at 560px (N2); the stub world cannot carry another message
  (`StubWorld.ts:73`) · change.
- AC5 — Close 20×20, "?" triggers 11×11, checkboxes 13×13, Filter fields 302×24 (L9) · change.
- AC6 — `NodeCheckbox.tsx:28` sets `aria-label` and the name is a `<span>` (`TreeItem.tsx:29`), so
  `getByLabelText` finds the checkbox already but clicking the name does nothing · change (the
  click and the no-`aria-label` halves fail).
- AC7 — `--theme-elevation-500` text at 9.75px measured 3.95:1 on white · change.
- AC8 — `TranslateFieldControl.test.tsx:106,123,127` find the buttons by the names "Undo" and
  "Again", and pass · change.
- AC9 — `TranslateDocument.test.tsx:55` asserts "Auto-translates into de when English is
  published" and passes · change.
- AC10 — the working tree already holds both edits (`git diff` of the audit report: the S5 row and
  the 2026-12-08 line) · holds before implementation; it is the definition's own edit and must
  survive.
- AC11 — the re-walk table names L1–L10, L12, S4, S5, N1 and N2 · holds; must stay true.
- AC12 — `git status --short ../../apps/dev` prints nothing · invariant, holds.
- AC13 — `bun run test`: 327 files, 4093 tests passed, 17 skipped; `bun run check-types`: exit 0 ·
  invariant, holds. `bun run lint` exits 1 before any change: 0 lint errors, but three committed
  SCSS files fail the format check (`entities/translation/ui/LocaleStatus/styles.module.scss`,
  `features/run-bar/ui/styles.module.scss`, `widgets/bulk-translation-dashboard/ui/styles.module.scss`);
  the first two are edited by this change and get formatted, the third is left · invariant,
  pre-existing failure recorded under Open questions.

### Risk notes

- High risk, as classified above. Most criteria are witnessed only in the walk; the panel tests
  guard the structure each layout depends on (where the notes render, the grouping of the failed
  bar, the label around a field), so a later edit that breaks the structure fails the suite even
  though no test measures a box.
- The walk must not start, run, cancel or retry a translation: the dev app holds a real provider
  key. The crafted read is set in the browser session only; the package is built before the walk,
  since `apps/dev` runs the package's `dist`.
- `InfoPopover`'s hit area reaches the bulk panel and the per-field control (R15 accepts it): a
  32px area around an 11px icon can overlap a neighbour there. The bulk panel is not walked on
  purpose; a defect found there by chance is recorded, not fixed here.
- Tree rows grow to a 32px pitch (from about 28px) so neighbouring hit areas do not overlap.
- The stub world's new required `failureMessage` touches every test that builds rules from
  nothing; two places do today.
- `--theme-elevation-600` is chosen against the measured light theme; the dark theme is checked in
  the walk (AC7), not assumed.
- No README change: no option, export or host-visible behaviour changes. The per-field control's
  new `field` prop is passed by Payload itself; hosts do not render the control by hand.

### Found in the build

- The walk at 360px with a tree open found a row's own failed message overflowing the body by
  4px on an unbreakable URL token; `LocaleStatus`' message now breaks long tokens
  (`overflow-wrap: anywhere`), as the bar's message does (R2, AC2).
- A group label with `flex: 1 1 60%` kept its note beside it while the label wrapped to two
  lines; the label now takes `flex: 1 1 auto` with `min-width: 60%`, so the note drops under a
  long label and stays beside a short one (R4, AC3).
- With a 13px root, the tree's hit areas overlapped their neighbours by up to 10px and a field
  checkbox sat at the left edge of its label. Tree rows lost their vertical padding: the label,
  the note and the count are each at least 32px tall, and the label reaches 10px left of its
  checkbox, so every 32×32 box centred on a control lands on it (R8, AC5). The header's Close
  gap is 0.75rem, not 0.5rem.
- The dot between two drift counts (`DriftTag` `.separator`, `--theme-elevation-400`,
  `aria-hidden`) is a decoration, held like the chevron to the graphic rule and left unchanged;
  the walk's idle state had no row with two drift kinds, so AC7 did not measure it.
- Rows muted during a live run were measured: their text falls to 2.45–3.34:1 (former-original
  note, "Written by hand", tags, locale names). Not changed here; see Open questions.

### Open questions

- [non-blocking] Resolving the per-field label: by hand over `StaticLabel` (decision 8), or with
  `getTranslation` from `@payloadcms/translations` added as a peer dependency? Recommended: by
  hand — the client label is never a function, the lookup is three cases, and a new peer
  dependency changes what every host installs.
- [non-blocking] Layout criteria are witnessed once, in the walk. A real-browser test (a browser
  test runner over the panel fixture) would keep them true after this change, but needs a new dev
  dependency and a new kind of test. Recommended: not in this task; propose it separately if the
  panel's layout keeps regressing.
- [non-blocking] Rows muted during a live run are drawn at 55% opacity
  (`widgets/translate-document/ui/styles.module.scss:63-65`) and fall below 4.5:1 — measured
  2.45–3.34:1 in the walk; AC7 checks the idle panel only. Recommended: a separate decision about
  how a live run mutes the other rows (for example muting colour instead of opacity).
- [non-blocking] The shared `InfoPopover` hit area reaches the bulk panel (R15): there a "?"
  follows a checkbox label's text, so its 32px area covers the last ~10px of that label. Not
  walked. Recommended: record it and leave it to the bulk panel's own pass.
- [non-blocking] The definition's recommended answers, all adopted above: colour, not size, for
  contrast (Q1, decision 7); the 32px hit area for every button of the per-field control (Q2,
  decision 5); "Show details" / "Show less" (Q3, decision 6); a 10rem cap, lowered in the walk if
  needed (Q4, decision 2); the shared controls' side effects accepted (Q5). Recommended: confirm.
- [non-blocking] `bun run lint` already fails on three committed SCSS files' formatting. Recommended:
  format the two this change edits, leave the bulk panel's file to a separate formatting commit, and
  judge this change by its own files (AC13).

### Decisions by the owner

- 2026-12-08 — approved by the owner: build as written.
