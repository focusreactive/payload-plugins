## Task — the translator admin holds under stress (UI audit)

Source: 2026-12-07-the-admin-ui-holds-under-stress.source.local.md

Screenshots were taken during the walk and not kept; a finding without one says so.

### Problem Statement

The translator's admin UI (the document Translations panel, the list status column, the bulk
collection panel and the per-field Translate control) has been checked only with short labels,
three locales and a shallow tree. Before the current changes are committed, the owner needs to
know where the UI breaks with realistic data — long locale and field names, many locales, deep
trees, long provider errors, a narrow drawer, both admin themes — and where an action's visible
label promises a different scope than the code carries out. This document is the findings report;
the fixes are a later task, chosen from it.

### Requirements

- R1 (in) The states showcase gains stress cases: a long locale label (also as the source), a 60-character field label, a multi-line provider error, 12 locales, 5-level nesting.
- R2 (in) Stress data lives in the showcase only; the plugin source is not changed. A case the stub world cannot express is recorded instead.
- R3 (in) Every showcase panel is walked at a normal and a narrow width, in the light and dark themes, for overflowing or clipped text, overlaps, controls under 32px and buttons without an accessible name.
- R4 (in) The screens not on the showcase are walked on the seeded documents: the list status column, the bulk collection panel, the per-field Translate control.
- R5 (in) Each action's visible label is checked against what the code does.
- R6 (in) Each finding names where, what is wrong, a screenshot path and a proposed fix.
- R7 (out) Fixing any finding.
- R8 (out) Re-deriving the failed-run Retry finding; it is folded in as known.

### What was done

- `apps/dev/src/components/translatorStates/TranslatorStates.tsx` (untracked, not staged) gains
  a section "Stress: long labels, deep trees, many locales" with four cases, plus a page-wide
  `?width=<px>` override of every panel frame for the narrow walk. Per-case locale choices and
  source are now passed to the panel, and the auto-translate config follows the case's locales.
  Type-check, lint and format pass for the app.
- All five stress shapes were expressible through `WorldRules.fixture`, `WorldLocales` and a
  pinned `RunState.message`; no plugin change was needed and none was made.
- Walk: 26 showcase panels at 520px and 360px, fields expanded and collapsed, light and dark,
  with a DOM measurement script (control heights, unnamed buttons, clipped or overflowing text,
  overlapping boxes, text contrast) plus screenshots; the real drawer measured 560px wide at a
  760px window and ~470px at 1456px. Seeded docs walked: Pages list with the Translations column
  on, "State: behind the source" (per-field control, drawer), "State: failed" (drawer, light and
  dark at 760px). Labels checked against the code and the server handlers.
- The dev seed user now has the `admin` role: `apps/dev/src/seed.ts` creates it with
  `roles: ["admin"]`, and the existing local dev database got the same role. Dev data only; no
  plugin code changed.
- Bulk collection panel walked on Pages (light theme, 1456px window, drawer 560px): the toolbar,
  the nothing-ticked step, the whole-view panel (21 documents) and a ticked selection holding an
  up-to-date, a queued and a translating document. Run controls walked on "State: queued" and
  "State: translating". Nothing that starts or cancels a run was clicked; the run records were
  checked unchanged afterwards and the ticked rows were cleared. The bulk panel was not walked in
  the dark theme or at a narrower window.

### Findings — layout, showcase (light theme unless noted; dark theme showed no extra defects)

| # | Where | What is wrong | Screenshot | Proposed fix |
|---|---|---|---|---|
| L1 | Panel row, locale name column (`widgets/translate-document/ui/styles.module.scss:109-114`, `.name` fixed 6rem) | "Português (Brasil)" and "中文（台灣，繁體）" wrap to two lines at 520px; the column cannot grow. | — | Size the column to the longest label up to a cap, then ellipsis with the full label in `title`. |
| L2 | Failed row message (`LocaleStatus`) | Line breaks in a provider message are collapsed into one run of text; a long unbroken token (URL) is not broken. At 360px the message runs under the Retry button and the panel scrolls sideways. | — | `white-space: pre-line; overflow-wrap: anywhere; min-width: 0` on the message; clamp to 3 lines with a "Show details" toggle. |
| L3 | Queued row "No news since …" at 360px (`features/locale-actions/ui/styles.module.scss:1-12`) | Run now + Cancel do not fit; Cancel is clipped outside the panel. | — | Let the row's actions wrap onto their own line (`flex-wrap`, `min-width: 0` on the status). |
| L4 | Row header, unlinked-list notice ("Sidebar: blocks without links — skipped; choose in the fields") | Squeezed into an ~80px column: 3 lines at 520px, 4–6 lines at 360px. | — | Move the notice to a full-width second line under the row. |
| L5 | Field tree, a list with blocks without links (`entities/translation/ui/FieldTree/styles.module.scss:55-61, 87-90`) | The "2 of 2" counter wraps to three lines; at 360px "· N blocks without links" and the "Replace the list" radio overflow the panel. | — | Put the Add beside / Replace answers on their own line under the node; `white-space: nowrap` on the counter. |
| L6 | Field tree, a 60-character label at level 5 | At 360px the label wraps to five lines in ~80px, because the tag and "· added whole" note do not shrink (`.name` has no `min-width: 0`, `.note` is `flex-shrink: 0`). | — | `min-width: 0` on the name; let the tag and note drop under the label when space runs out. |
| L7 | Row note "from Deutsch — former original" (`.formerOriginal`, `flex-shrink: 0`) | Overflows the panel at 360px. | — | Allow it to shrink and wrap, or move it under the status. |
| L8 | Row buttons Translate / Update / Translate again / the menu arrow, at 360px | Measured 30px tall at 360px (32px at 520px). | — | Keep a fixed 32px height for the split button at every width. |
| L9 | Controls under 32px, every width: Close panel (20×20), info popover triggers (11×11), "N fields excluded" summary (20px), Filter fields input (24px), field checkboxes (13px, not wrapped in a label per the code), panel "Try again" (~31px) | Below the 32px rule; the 11px info targets are below WCAG 2.2's 24px minimum too. | — | Extend hit areas with padding to 32px without changing the drawn icon; wrap checkbox and field name in one `<label>`. |
| L10 | Auto-translate note (`TranslationsPanel.tsx:158-161`) | Targets are raw codes ("de · fr · es", "en · de · zh-Hant-TW") while the source and every row use labels. | — | Map targets through `labelOf`. |
| L11 | Counted Empty tag (`DriftTag.tsx:36-38`) | Reads "1 ! Empty": the count lands before the glyph. | — | Render the glyph first ("! 1 Empty") or drop the glyph from the counted form. |
| L12 | Light theme, 9.75px secondary text: footer "Saved as drafts…", "2 days ago", "queued just now", the auto-translate note | Contrast 3.95:1 at under 10px; below 4.5:1. Dark theme passes. | — | Use a darker elevation token for small text, or raise it to 12px. |

No button without an accessible name was found on any showcase panel; no element overlapped
another at 520px (the only overlap is L2 at 360px).

### Findings — screens on the seeded documents

| # | Where | What is wrong | Screenshot | Proposed fix |
|---|---|---|---|---|
| S1 | List status column, "State: failed" | The not-started sibling is drawn exactly like the failed locale (red "! fr") and its text reads "fr — the run failed: Not started: de failed first". Same root as the known Retry finding. | — | Give not-started its own chip state, in line with the pending "Skipped — the run stopped at <locale>" wording. |
| S2 | List status column | "Written by hand", "behind the source" and "came back empty" all read "translated (12 hours ago)", indistinguishable from up to date. The list read carries only filled or empty (`ListLocaleState.content`). | — | Decide whether the list should flag behind; if so, add a behind bit to the list read. Otherwise state in the README that the column shows presence, not freshness. |
| S3 | List status chips | 19px tall, 8.9px text, codes instead of labels (labels only in `title`). | — | Raise the text to 11–12px; keep codes but expose the label in the screen-reader text (already done) and the tooltip. |
| S4 | Per-field control, after a translation | Undo and Again are 24px tall; their names do not say which field ("Undo", "Again"), and Again drops the "From English" title Translate had. | — | `aria-label="Undo translation of {field}"` / `"Translate {field} again from {Original}"`; 32px hit area. |
| S5 | Per-field control, Undo | After Translate then Undo the value equals the saved one, yet the form stays modified: leaving the page raises "Leave site?". | — (browser dialog) | Restore the field's pristine flag when Undo returns to the value the form loaded with. Declined by the owner on 2026-12-08 (see Decisions by the owner). |
| S6 | Drawer on a real document | At 760px the drawer is 560px and at 1456px ~470px, so the 520px and 360px walks bracket it; no new defect beyond L1–L12. | — | — |
| S7 | Pages list after sign-in | Next.js dev overlay reported a runtime TypeError "Cannot read properties of undefined (reading 'value')", all frames library-internal; not reproduced on later loads. | — | Not assigned to the plugin; watch for it. |

### Findings — bulk collection panel and run controls (walked)

| # | Where | What is wrong | Screenshot | Proposed fix |
|---|---|---|---|---|
| B1 | Bulk panel, whole view (`CollectionPanel.tsx:59, 93-94`) | Confirms A8: the heading reads "Translate 21 documents", the footer "19 documents into 3 locales". In the whole-view mode the two skipped documents are not named anywhere; only the ticked-selection mode tags each one "queued or translating — skipped". | — | Count the queued set in the heading, and name or count the skipped ones in both modes. |
| B2 | Bulk panel footer (`CollectionPanel.tsx:94`) | "A document already queued or translating is skipped." is fixed text: it stays singular with two documents skipped and does not say how many. | — | "2 documents already queued or translating are skipped", through `plural`. |
| B3 | Nothing-ticked step (`NothingSelected.tsx:49, 65-66`) | While the view is being counted the text says "Counting" but the button reads "Continue with all 0" (disabled), which reads as an empty view. | — | Show "Counting…" on the button until the count is known. |
| B4 | Bulk panel with an up-to-date document ticked | "State: up to date" is queued into all three locales: "Only what is behind the source" is off by default and nothing says that an up-to-date document will be translated again. Same root as A2, at collection scale. | — | Decide together with A2: tag up-to-date documents in the list, or default to "Only what is behind the source". |
| B5 | Bulk panel controls | Close panel 20×20, info triggers 13px and 10px, locale checkboxes and radios 13px (inside 20px-tall labels), option text 10.6px, footer 9.75px. Same root as L9. | — | Fix with L9 in the shared controls. |
| B6 | Bulk toolbar (`BulkTranslationDashboard.tsx:89`) | Confirms A5's visibility: "Cancel queued" sits beside Translate with nothing ticked, with no count, while the collection holds live runs. Not clicked. | — | See A5. |
| B7 | Run now, Cancel on a row (aria-labels) | Screen readers hear "Run now the run for de" and "Cancel the run for de": the verb is glued to "the run for", and the locale is a code. | — | Fix with A1's aria-labels: "Run the queued translation of Deutsch now", "Cancel the translation of Deutsch". |
| B8 | Row status, queued against translating | A queued run and a run a worker holds both read "No news since 02:06"; only the missing Run now tells them apart. Cancel means something different for each (A4). | — | Prefix the state: "Queued — no news since …" and "Translating — no news since …". |

No button without an accessible name was found in the bulk panel or the nothing-ticked step.

### Findings — label against what the code does

| # | Control | What the label says | What the code does | Proposed fix |
|---|---|---|---|---|
| A1 | Retry on a failed and on a not-started locale (`RunControls.tsx:20`, `useLocaleCommands.ts:25`) | Retry this locale | Known: both re-run the whole run via `runNow`. Also: the aria-label lists codes ("Retry the run for de, fr, es"), not labels. | The owner's pending proposal ("Retry · N" on the failed locale only; "Skipped — the run stopped at <locale>" on the others), with labels in the aria-label. |
| A2 | Translate all (panel footer, `TranslateAllLocales.tsx:34-46`) | Translate all | Re-enqueues every target, up-to-date ones included, and overwrites hand-written text, with no confirmation. "Translate all N" (`WholeDocument.tsx:44`) means every field of one locale — same words, different scope. | Either exclude up-to-date locales and say so ("Translate the rest · N"), or confirm when the set includes up-to-date or hand-written locales; rename one of the two "Translate all"s. |
| A3 | Run now (`RunControls.tsx:23-34`; server `run-translation/handler.ts:27-71`) | Run now (on a row) | Runs the document's newest run, every locale in it. The title says so; the visible text does not. | Show the scope when the run covers more than one locale ("Run now · 3"). |
| A4 | Cancel (row; `RunControls.tsx:35-46`; server `cancel/handler.ts:24-30, 63-104`) | Cancel this locale | Cancels every live run of the document; a locale a worker already has in hand is not stopped, yet its record is marked cancelled. | "Cancel · N" for multi-locale runs; for a translating locale, say "Stops after the current locale" or keep the record running until the worker settles. |
| A5 | Cancel queued (bulk toolbar; `BulkTranslationDashboard.tsx:44-51`, `HttpTranslationRepository.ts:94-95`) | Cancel what is queued (here) | Sends `select_all: true`: cancels every live run in the collection, queued and running, regardless of ticked rows or filters, started by anyone the caller may touch; no confirmation, no count, shown even when nothing is queued. | Scope it to the ticked rows; with nothing ticked, confirm with the number of runs it stops (owner's decision, Q2); hide it when nothing is live. Walked: see B6. |
| A6 | Hide until the source changes (`menuItems.ts:26`; server `DocumentStaleness.service.ts:100-124`) | Hide the notice until the source moves | Re-bases every leaf to the current source, Empty leaves included: an empty field is never flagged again unless its own source field changes, and Update / "Only what is behind the source" skip it from then on. Silently does nothing (and reports success) when the source cannot be read. | Re-base only changed leaves and keep Empty ones flagged, so the label stays true (owner's decision, Q3); surface the no-op as an error. |
| A7 | Hide, reachability (`LocaleActions.tsx:47`, `PickFields.tsx:46`) | — | With the field tree open and the translate right denied, the menu holding Hide is not rendered. | Render the row menu independently of the translate button. |
| A8 | Bulk panel heading vs footer (`CollectionPanel.tsx:45, 59, 93`) | "Translate N documents" | N counts documents that will be skipped as busy; the footer counts only those queued. | Count the same set in both, and name the skipped ones. Confirmed in the browser: see B1. |
| A9 | "Only what is behind the source" hint (`IntoSection.tsx:13-14`) | Fields whose source changed | The stale rule also takes Empty and New fields (`core/domain/provenance/leafVerdicts.ts:21`). | Reword the hint to include fields that came back empty or were added. |

All icon-only buttons in the client code carry an accessible name (checked across
`TranslateDocument`, `TranslationsPanel`, `CollectionPanel`, `NothingSelected`,
`DocumentsSection`, `MoreMenu`, `InfoPopover`, `LocaleToggle`).

### Codebase map

All paths under `packages/payload-plugin-translator/src/client/` unless noted.

- Panel: `widgets/translate-document/ui/TranslationsPanel.tsx`, `LocaleToggle.tsx`, `styles.module.scss`.
- Row status and tags: `entities/translation/ui/LocaleStatus/`, `entities/translation/ui/DriftTag/`.
- Row actions: `features/locale-actions/ui/RowControls.tsx`, `RunControls.tsx`, `menuItems.ts`, `LocaleActions.tsx`; split button `shared/ui/SplitButton/`.
- Field tree: `entities/translation/ui/FieldTree/` (`TreeItem.tsx`, `UnlinkedListAnswers.tsx`, `styles.module.scss`); pick and whole-document footers `features/translate-fields/ui/`.
- Translate all: `features/translate-all-locales/ui/TranslateAllLocales.tsx`.
- List column: `widgets/translation-status-column/ui/TranslationStatusCell.tsx`.
- Bulk panel: `widgets/bulk-translation-dashboard/ui/` (`BulkTranslationDashboard.tsx`, `CollectionPanel.tsx`, `IntoSection.tsx`, `NothingSelected.tsx`).
- Per-field control: `widgets/translate-field-control/ui/TranslateFieldControl.tsx`.
- Server: `src/server/features/{cancel,run-translation,staleness,enqueue-translation}/`, `src/server/modules/provenance/DocumentStaleness.service.ts`.
- Dev seed user and roles: `apps/dev/src/seed.ts`, `apps/dev/src/access.policy.ts`.
- Showcase: `apps/dev/src/components/translatorStates/` (rebuild the compiled copy with `bun run translator-states:build` after plugin changes).
- Prior art: `2026-12-07-the-tags-are-explained-once.task.md` (tags legend; L11 touches the same component), `2026-12-06-a-rebuild-sits-beside-translate.task.md` (row menu).

### External dependencies

None.

### Non-functional scan

- Accessibility — relevant: L9, L12, S3, S4 and the aria-labels in A1 are the accessibility findings.
- Security / access — relevant: A5 cancels runs of other users within the caller's rights; the scope is a product decision (Q2).
- i18n — relevant: L1, L10 (labels vs codes), the CJK label in the stress data.
- Performance — N/A: no measured problem; 12 locales expanded render without delay.
- Observability — relevant: A6 reports success on a no-op.

### Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | /admin/translator-states shows the section "Stress: long labels, deep trees, many locales" with the four cases, Português (Brasil) as a source, a 60-character label, a three-line error, 11 targets and a leaf five levels deep. | manual: open the page |
| AC2 | R2 | `git status` shows no change under `packages/payload-plugin-translator/src` from this work; the showcase file passes check-types, oxlint and oxfmt. | command: `git status`, `bun run check-types`, `bunx oxlint`, `bunx oxfmt --check` |
| AC3 | R3 | Each showcase panel has a measurement at 520px and 360px, and the light/dark walk is recorded in the layout table. | review of this document and screenshots |
| AC4 | R4 | The list status column, the per-field control and the drawer on seeded documents each have findings with screenshots; the bulk panel and the run controls have walked findings (B1–B8) with screenshots. | review of this document |
| AC5 | R5 | Every action named in the input (Retry, Translate all, Run now, Cancel, Hide until the source changes) has a row in the label table with file:line on both sides. | review of this document |
| AC6 | R6 | Every finding row has where, what, screenshot (or a stated reason there is none) and a proposed fix. | review of this document |

### Open Questions

1. **Q1 — Bulk panel walk** *[resolved]* — the signed-in dev user has `roles: []`, so the bulk toolbar renders nothing and Run now / Cancel are unavailable (`apps/dev/src/access.policy.ts:24-26, 53-56`). Walking it means giving that user the `admin` role (a data change on the dev database). Recommended: yes — have the seed give its user `admin`, then walk the bulk panel and the run controls on "State: queued". Matters because: A5 and A8 are code-only until then.
2. **Q2 — Cancel queued scope** *[resolved]* — keep "every live run in the collection" and make the label and a confirmation say so, or scope it to the ticked rows? Recommended: scope to the ticked rows when any are ticked, otherwise confirm with a count for the whole collection. Matters because: today it can stop other people's runs with one unconfirmed click.
3. **Q3 — Hide and empty fields** *[resolved]* — should Hide until the source changes also clear "came back empty"? Recommended: no — re-base only drifted leaves and keep Empty, so the label stays true. Matters because: today it permanently hides untranslated fields from Update and the bulk stale filter.
4. **Q4 — List column freshness** *[non-blocking]* — should the list column show behind / came back empty (S2)? Recommended: not in this round; document that the column shows presence only.
5. **Q5 — Runtime TypeError after sign-in** *[non-blocking]* — S7 was seen once; worth a look only if it recurs.
6. **Q6 — Retry wording** *[non-blocking]* — the owner's pending Retry proposal (A1, S1) is assumed; S1 should follow whatever wording it lands with.

### Decisions by the owner

- 2026-12-07 — decided by the owner: the dev seed user gets the `admin` role, so the bulk panel and the run controls can be walked; dev data only.
- 2026-12-07 — decided by the owner: Cancel queued cancels only the ticked rows; with nothing ticked it asks for confirmation naming how many runs it stops.
- 2026-12-07 — decided by the owner: Hide until the source changes re-bases only changed fields; fields that came back empty stay flagged.
- 2026-12-07 — decided by the owner: this report ends at the findings; no fix is designed or built from it here, and the fixes are chosen later one at a time.
- 2026-12-08 — decided by the owner: S5 is declined and not fixed; a Payload field edited and then changed back also leaves the form modified, so the per-field control behaves the same as Payload's own fields.

### Risks & Constraints

- L-findings touch shared styles (`shared/ui/SplitButton`, `shared/ui/InfoPopover`) used by the bulk panel and the per-field control too; fix once there, not per widget.
- The README describes the actions; A2, A4, A5, A6 change behaviour a host sees and need README updates in the same change.
- The showcase runs on a compiled copy; after plugin fixes run `bun run translator-states:build` before re-walking.

### Readiness

Unresolved [blocking] questions: 0. IN requirements without a criterion: 0.
The audit is complete. Not covered: the bulk panel in the dark theme and at a narrower window.

### Suggested Next Step

None. This document is the findings report; the owner picks the fixes from it one at a time.
When a fix is picked: the layout findings (L1–L12, B2, B3, B5, B7, B8, S3, S4) need structure
only; A2/B4, A4, A5 and A6 change what an action does and its contract with the server, so they
go through design first — likely vectors: `ui-state`, `contract`.

Next: none
