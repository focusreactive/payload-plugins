## Task — a locale's checkbox mirrors its field tree

Source: 2026-12-08-the-locale-checkbox-mirrors-its-fields.source.local.md

Revisits: decisions D3, D7 and Q4/Q7 of `2026-12-07-one-bar-for-the-run.task.md` (an edited pick
ticks the row, unticking keeps the pick; "Update · k" / "Whole document · n" grey text; the
2026-12-07 owner decision that a written-by-hand row reads "Whole document · 8 fields").

Requirements: 2026-12-08-the-locale-checkbox-mirrors-its-fields.task.md

### Problem Statement

In the document Translations panel each locale row has a checkbox that says whether the locale
joins the run, and an expandable field tree that says what the locale gets. Today the two are
separate states: the row checkbox has its own tick (with per-locale overrides of a default), the
tree has its own pick, and editing the pick ticks the row while unticking the row keeps the pick.
The row's grey text is computed from the defaults ("Update · 3 fields", "Whole document · 8
fields"), so it can disagree with the tree: a written-by-hand row reads "Whole document · 8" while
its tree shows "0 of 8 fields", and the run would send the whole document. The editor cannot tell
from the row what will be sent. The row checkbox must become the parent of its tree — checked,
indeterminate or unchecked according to the ticked fields — so there is one state per locale, the
grey text always matches the tree, and the scope sent to the server follows from the ticked fields.
The bar's idle texts must follow the same rule.

### Requirements

- R1 (in) A locale's checkbox shows the state of its fields: every field ticked → checked, some → indeterminate, none → unchecked.
- R2 (in) Clicking the locale checkbox while unchecked or indeterminate ticks every field of that locale; clicking it while checked unticks every field. Clicking a field changes only that field (plus the whole parts it locks, as today), and the locale checkbox recomputes.
- R3 (in) A locale joins the run exactly when at least one of its fields is ticked. No tick state is kept apart from the ticked fields.
- R4 (in) The implicit tick on editing a pick (`withPickTicked`) and the per-locale tick overrides (`tickOverrides`, `withTick`) are removed; after unticking a locale nothing of its earlier pick is remembered.
- R5 (in) The row's grey text is always "k of n fields", with k and n the same numbers the open tree's footer shows.
- R6 (in) Defaults are initially ticked fields: a behind row starts with its changed fields ticked (indeterminate), a not-translated row with every field (checked), a written-by-hand, translated or up-to-date row with none (unchecked).
- R7 (in) A locale whose tree is read-only (tree mode "whole", today the not-translated row) gets a plain checked/unchecked checkbox: ticked sends the whole document, unticked leaves the locale out.
- R8 (in) The scope sent for a ticked locale in `locale_scopes` is chosen from its ticked fields: every field ticked → the whole document (no filter); exactly the row's default changed set → the stale rule, which the server re-evaluates at run time; anything else → the ticked leaves. When both of the first two hold, the whole document wins.
- R9 (in) Whole-part locking keeps working with the new rule: ticking a field inside a missing row or a list without links ticks that part whole; "all ticked" reaches every such part; every scope form (whole, stale rule, leaves) carries the answers given for the lists without links it reaches, and Translate is blocked while a reached list has no answer, whichever form the scope takes.
- R10 (in) The bar's idle states are right for the new rule: "Every locale is up to date" appears only when it is true, nothing claims a locale is up to date when it is not, and the bar does not read "0 locales · 0 fields" as its summary.
- R11 (in) `runPlan.ts` and `barState.ts` (`idleStateOf`) lose what the old two-state model needed (`pickOf`, `sameSelection` as a test of "edited", `edited`, `tickOverrides`); both files are handed to the owner for review after the change.
- R12 (in) [inferred] A locale whose tree has no fields (a collection with no schema in the plugin) also gets the plain checkbox of R7 and goes in whole when ticked — rests on: `documentTree` builds the tree from `schemaMap.get(collection) ?? []` (`server/features/get-document-state/handler.ts:122-130`), so such a tree is empty, R3 alone would make the locale impossible to tick, and R8 names collections without a schema as a case the whole document must serve.
- R13 (out) Per-locale cancel, and the collection list and its bulk panel.
- R14 (out) [inferred] Any server change — rests on: the per-locale scope schema already accepts list answers with no filter and beside a rule filter (`server/features/enqueue-translation/model.ts`, `LocaleScopeSchema`, both members optional), and the stale rule is `verdict !== "current"` on the same verdicts the read sends (`core/domain/provenance/staleness.ts` `driftedAddresses`, `leafVerdicts.ts` `isOwed`).
- R15 (in) [inferred] The README sentence on translating one document (README.md line 97) is updated to the new rule, as text proposed to the owner — rests on: the repository rule that a behaviour change for a host project updates the package README in the same change, and the line says "Tick the locales … and open a locale's field tree to narrow what it gets".

### Codebase map

Prior art: `docs/plans/2026-12-07-one-bar-for-the-run.task.md` / `.design.md` (built in 790e09cb7)
define today's draft, plan and bar; `2026-12-07-the-read-carries-the-run.task.md` defines the read
the plan is built from. No earlier attempt at a tri-state locale checkbox.

Model (`src/client/entities/translation/model/`):

- `RunDraft.types.ts`, `runDraft.ts` — `RunDraft = { runKey, tickOverrides, editedPicks }`; `withTick`, `withPickTicked` go (R4). The draft keeps the run-key reset (`draftUnder`, `runKeyOf`): a new live run clears it. What stays per locale is the stored pick (selection + list answers) for a locale whose fields were changed by hand.
- `runPlan.ts` (84 lines) — `defaultPickOf` (default selection = `initialSelection` + whole parts) is the R6 default and stays; `pickOf`/`sameSelection`/`edited` (lines 28-47) and the unedited branch of `plannedOf` (lines 56-63, which sends "whole" with fields = total for an unedited non-behind row whatever the tree shows — the mismatch in the problem statement) are replaced by the R8 choice. `RunPlan.types.ts` `PlannedLocale` loses `edited`; `ticked` becomes "selection is not empty" (or the R7/R12 boolean).
- `runOffer.ts`, `RunOffer.types.ts` — `defaultTicked`/`defaultScope` exist to drive the old tick; under R6 the default is a selection, so these fields likely go and the offer only says whether the row may join (behind needs the staleness ability, run rows none).
- `rowScopeText.ts` — becomes "k of n fields" only (R5); `rowScopeText.test.ts` changes.
- `barState.ts`, `BarState.types.ts`, `barText.ts`, `BarText.types.ts` — idle states (R10). `empty-pick` becomes unreachable under R3 (a locale with no field ticked is not in the run) and goes.
- `fieldSelection.ts` — `checkStateOf` / `toggleNode` already compute checked / unchecked / mixed for a node and toggle it; the locale checkbox is the same rule over the whole tree.
- `wholeParts.ts` — `withWholeParts`, `lockedAddresses`: reaching a missing row or a list without links adds all its leaves.
- `listAnswers.ts` — `listAnswersFor` computes answers to send and `unanswered` from a selection; today only used on the edited branch.
- `documentEnqueue.ts` — `localeScopeOf`: whole → `{}`, behind → `{ filters: [rule stale] }`, leaves → filters + answers. Whole and behind send no answers today (R9).

UI:

- `src/client/widgets/translate-document/ui/LocaleRowView.tsx` — renders the row checkbox from `planned.ticked` and calls `drafting.tick`; calls `drafting.pick` from the tree.
- `useRunDraft.ts`, `RunDraft.types.ts` (widget) — `tick`/`pick` commands.
- `LocaleFields.tsx`, `TranslationsPanel.tsx` (`Rows`) — pass the plan into rows.
- `src/client/features/translate-fields/ui/PickFields.tsx`, `useFieldPick.ts`, `WholeDocument.tsx` — tree footer "k of n fields" and the list-answer prompt.
- `src/client/entities/translation/ui/FieldTree/NodeCheckbox.tsx` — the existing tri-state checkbox (native `indeterminate` set by ref); `src/client/shared/ui/Checkbox` has no indeterminate support of its own.
- `src/client/features/run-bar/ui/IdleControls.tsx` — "Every locale is up to date" for `nothing-tickable`; otherwise `planSummary(...)` plus the Translate button with `idleReason`. `FailedControls.tsx:39` hides idle controls for `nothing-tickable`.

Server (read only, no change — R14):

- `server/modules/provenance/Provenance.criterion.ts` — the stale rule throws `TranslatorConfigError` when the collection has no schema.
- `core/translation-pipeline/stages/data-reconciler/ReconcileWalk.ts:67-91` — a list without links that the scope touches and has no answer is skipped and reported; a missing row the scope touches is inserted.
- `server/features/enqueue-translation/scopesByLocale.ts` — each locale's own filters and answers.

Tests that change: `model/__tests__/runDraft.test.ts`, `runPlan.test.ts`, `rowScopeText.test.ts`, `barState.test.ts`, `barText.test.ts`, `runOffer.test.ts`, `documentEnqueue.test.ts`; `widgets/translate-document/ui/__tests__/TranslateDocument.runBar.test.tsx`, `TranslateDocument.test.tsx`, `panel.fixture.tsx`.

Constraints: client layers (entity model takes only types from Payload; a feature does not import a
feature); 80 statements / 8 functions per file; types in `*.types.ts`; no new export from
`src/index.ts`; plugin admin UI follows the shared UI rules.

### Findings on the scope rule (R8, R9)

- **"Exactly the changed set" must be compared with the default selection, not with the raw verdicts.** The default for a behind row is `withWholeParts(initialSelection(...))`, so it already holds every leaf of a missing row or a list it reaches. The stale rule on the server is `verdict !== "current"`, the same set `initialSelection` reads from the same verdicts. Comparing the current selection with the row's default selection (the thing R6 ticks) is the test; it is the only remaining use of `sameSelection`.
- **Recommended order: all ticked → whole; else equal to the default changed set → stale rule; else leaves.** Every field changed (an unreadable receipt) satisfies both; whole sends no filter and cannot fail on a collection without a schema.
- **The stale rule is offered only where it can run:** behind rows exist only with the staleness ability and verdicts, which a collection without a schema never has, so the rule never reaches the case where it throws.
- **List answers are lost today in two forms.** Whole and stale-rule scopes send no answers (`documentEnqueue.ts:29-30`), and the plan computes `unanswered` only for an edited pick (`runPlan.ts:65`). A behind row whose changed fields reach a list without links therefore starts without asking, and the server skips that list. Under the new rule "all ticked" reaches every list, so the same loss would hit whole. Recommended: compute `unanswered` from the selection for every locale and send the reached answers in every form; the server already accepts them.
- **Edge accepted, not fixed:** a target row deleted by hand whose source leaves are still "current" is in the client's whole-part default but not in the server's stale set; the server decides at run time, which is the point of sending the rule.

### External dependencies

None. Only this package's own enqueue endpoint is involved, and its schema already accepts what R8 and R9 send (R14).

### Non-functional scan

- Performance — N/A: selections are sets over one document's leaves; comparisons are linear in the tree.
- Security / access control — N/A: no endpoint, right or access rule changes; the translate and staleness abilities gate rows as today.
- Accessibility — relevant: the indeterminate locale checkbox must expose a mixed state (native `indeterminate`, as `NodeCheckbox` does) and keep its name "Include <locale> in the run".
- i18n / localization — N/A: admin strings are English today; plural via the shared helper.
- Observability — N/A.

### Task restatement

Make each locale row hold one value: the fields ticked in its tree. The row checkbox stops being a
second state and becomes the tree's parent — checked, mixed or unchecked from the ticked fields, and
clicking it ticks or unticks them all. The defaults become ticked fields, the grey text becomes the
tree's own "k of n fields", the scope sent for a locale is read off its ticked fields (whole, the
stale rule, or leaves) and always carries the list answers it reaches, and the bar's idle line says
only what is true. Two kinds of row keep a plain on/off checkbox because they have no fields to
tick: a locale that holds nothing (its tree is read-only, it goes in whole) and a document whose
tree has no fields.

Risk: **high**. The change rewrites what the panel sends to `/enqueue` for every locale (the stale
rule and the whole document now carry list answers; which form a locale takes moves from its row
kind to its ticked fields), and it touches the plan that the rows, the tree and the bar all read.
Coverage is good (289 tests over these files, green before the change), so the risk is in the
rule, not in an untested area.

### What already exists

- Platform: the native `indeterminate` property of a checkbox input exposes the mixed state to
  assistive technology; it can only be set from script, which `NodeCheckbox.tsx` already does
  through a callback ref.
- Installed: nothing new is needed; no library is asked for anything it does not already do.
- Project: `defaultPickOf` (`runPlan.ts:33-37`) already yields the R6 defaults for every row with a
  tree to pick from — behind → changed fields plus the whole parts they reach; written-by-hand,
  translated → no verdicts, so nothing; up to date → all current, so nothing. `listAnswersFor`
  (`listAnswers.ts`) already computes the answers to send and `unanswered` from any selection.
  `withWholeParts` / `lockedAddresses` already lock missing rows and lists without links.
  `localeRowOf` / `treeModeOf` already say which rows hold nothing. The server already accepts list
  answers beside any filter or none (`LocaleScopeSchema`, `scopesByLocale.ts`). The stub world
  already takes a per-locale `rows` seed and a `fixture.tree` (`StubWorld.ts:35-45`).
- Verdict: no dependency, no route, no stored-data change. New units are one draft entry type, two
  draft operations, and a `mixed` prop on the shared checkbox; everything else is a change to or a
  deletion from an existing unit.

### Decisions

1. **One draft entry per locale.** `RunDraft = { runKey, locales: Record<LocaleCode, LocaleDraft> }`
   with `LocaleDraft = { kind: "fields"; pick: LocalePick } | { kind: "whole"; ticked: boolean }`.
   No entry means the row's default. `tickOverrides`, `editedPicks`, `withTick`, `withPickTicked`
   and the `TickChange` / `PickChange` types go; one `withLocale(draft, locale, entry)` replaces
   both operations; the run-key reset (`draftUnder`, `runKeyOf`) stays. An entry whose kind does not
   match the row's current mode (the row changed mode between two reads) is ignored and the default
   used. Rejected: keeping `editedPicks` alone with the tick derived from it — it cannot hold a
   locale with no field to tick (R12); two maps, one of picks and one of plain ticks — both could
   hold an entry for the same locale; a plain locale stored as an all-leaves or empty selection —
   on a tree with no fields both are the same empty set. Constraint: R3, R7, R12.
2. **A row is plain when its tree mode is `whole` or its tree has no leaves.** A plain row's default
   tick is "the row is not translated"; a fields row's default pick is `defaultPickOf`, unchanged.
   Rejected: a separate default table per row kind — `defaultPickOf` already gives R6 from the
   verdicts. Constraint: R6, R7, R12.
3. **The plan carries the checkbox state, counted from what it already counts.**
   `PlannedLocale.check: CheckState` — fields row: `unchecked` at k = 0, `checked` at k = n,
   `mixed` between; plain row: `checked` or `unchecked` from its tick. `PlannedLocale.ticked` and
   `edited` go; `RunPlan.ticked` keeps its meaning (offered locales whose check is not `unchecked`).
   `CheckState` moves from a local type in `fieldSelection.ts` to `FieldSelection.types.ts`, so the
   tree's nodes and the locale row name one type. Rejected: running `checkStateOf` over a synthetic
   root group wrapping the tree — it reuses code by inventing a node with no address; a separate
   `localeCheckStateOf(tree, selection)` — it recounts what `plannedOf` has just counted.
   Constraint: R1, R5.
4. **The locale checkbox's click is a model rule.** `toggledLocale(planned, tree): LocaleDraft` in
   `runDraft.ts`: plain → the tick flips; fields, `checked` → an empty selection with no answers
   (R4: nothing of the earlier pick is remembered); fields, `mixed` or `unchecked` → every leaf,
   keeping the answers already given. A tree edit stores the tree's pick through `withLocale` with no
   tick of its own — R3 makes the row follow. The widget's `useRunDraft` exposes one `set(locale,
   entry)` instead of `tick` and `pick`. Rejected: computing the toggle in the row component — a
   rule in the UI, while `toggleNode` already lives in the model. Constraint: R2, R4, client layers.
5. **The scope is chosen from the ticked fields (R8).** For an offered fields row, with the
   selection being the stored pick narrowed to the tree's leaves (as today) or else the default:
   k = n → `whole`; the row is behind and the selection equals its default selection → `behind` (the
   stale rule); otherwise → `leaves` in tree order. `sameSelection` survives only for that test.
   A plain row → `whole`. Rejected: comparing with the raw verdicts — the default already holds the
   whole parts the changed fields reach, so a raw comparison would never match it; keeping the
   edited / unedited fork — it is the mismatch the problem statement describes. Whole goes first
   when both hold: on a behind row whose every field changed the two forms are equal in effect, and
   whole needs no schema. Constraint: R8, `Provenance.criterion.ts` (the stale rule needs a schema).
6. **List answers ride on every scope.** `TranslationScope`'s `whole` and `behind` members gain
   `answers`, as `leaves` has; `localeScopeOf` adds `unlinked_list_answers` for any form when there
   are answers. `unanswered` and the answers to send come from `listAnswersFor(selection, …)` for
   every offered fields row, not only an edited one. A plain row sends none: a locale holding
   nothing has no target rows to disagree with, and a tree with no fields has no lists. `anew` is
   unchanged. Rejected: answers beside the scope as a third member of each `start` tuple — two
   values always sent together, kept apart. Constraint: R9, R14.
7. **Whether a row may join is a boolean.** `runOfferOf(row, abilities)` returns `boolean` (behind
   needs the staleness ability; not translated, written by hand, translated and up to date are
   offered; rows of a run never); `RunOffer` and `OfferedScope` go; `PlannedLocale.offered: boolean`
   replaces `offer`. Rejected: keeping `{ kind: "offered" }` with no fields — a boolean in disguise.
   Constraint: R11 (`defaultTicked` and `defaultScope` exist only for the old tick).
8. **One text for the row and the tree footer.** `rowScopeText({ fields, total })` returns
   "<k> of <n> fields"; `PickFields`' footer calls it too, so the two show the same numbers by
   construction. Rejected: two templates for one sentence. Constraint: R5.
9. **Idle bar states (R10, the definition's Q4 adopted).** `idleStateOf`, in order: no translate
   right → `no-right`; no locale offered → `nothing-joinable` (no idle line and no Translate;
   replaces `nothing-tickable`); nothing ticked and every locale's row up to date → `up-to-date`
   ("Every locale is up to date", Translate disabled with "No locale is ticked."); nothing ticked →
   `nothing-ticked` (no summary line, Translate disabled with its reason); a ticked locale with an
   unanswered list → `unanswered`; else `ready` (summary and Translate). `empty-pick` goes — R3
   makes it unreachable. The up-to-date test needs the rows' kinds, which the plan does not carry:
   `RunPlan.upToDate: boolean` is computed once in `runPlanOf` from `localeRowOf`. `FailedControls`
   hides the idle controls for `nothing-joinable` as it did for `nothing-tickable`. Rejected:
   widening `BarInput.read.data` to the locales and deriving the rows again in `barState.ts` — a
   second derivation of the same fact. Constraint: R10; `nothing-joinable` comes before
   `up-to-date` so a document with no target locale never claims it.
10. **The shared `Checkbox` draws the mixed state.** It gains `mixed?: boolean`, setting the native
    `indeterminate` property; `NodeCheckbox` and the locale row both use it. The row keeps its name
    "Include <locale> in the run". Rejected: copying `NodeCheckbox`'s ref callback into the row — the
    second copy of a piece that knows no subject is the moment to share it (package guide, Helpers).
    Constraint: accessibility scan, R1.
11. **The panel's test double can seed every scenario the criteria name.** `panel.fixture.tsx`
    gains `world({ contents?, rows?, tree?, run? })` beside `seeded(run)`, which becomes a call to
    it, so a panel test can seed a behind row whose changed fields reach a list without links, a
    missing row, every locale up to date, and a tree with no fields; the stub world needs no change
    (it already reads `fixture.tree` and per-locale `rows`). Model tests build states directly.
    Rejected: changing `seeded`'s signature — it rewrites every existing call for no gain.
12. **Placement.** `entities/translation/model` (`runDraft`, `runPlan`, `runOffer`, `rowScopeText`,
    `barState`, `barText`, `documentEnqueue` and their types), `entities/translation/ui/FieldTree/
    NodeCheckbox.tsx`, `shared/ui/Checkbox`, the `translate-document` widget (`LocaleRowView`,
    `useRunDraft`), the `run-bar` feature (`IdleControls`, `FailedControls`, `RunBar`), and the
    `translate-fields` feature (`PickFields`' footer). The entity barrel loses `withTick` and
    `withPickTicked` and gains `withLocale` and `toggledLocale`, both imported by the widget. No
    server file, no `src/index.ts` export. If `runPlan.ts` would cross 80 statements or 8 functions,
    the scope choice of decision 5 moves to `runScope.ts` beside it (named for the `RunScope` it
    returns; `localeScopeOf` is already the name of the wire builder in `documentEnqueue.ts`).

New surface: `LocaleDraft`, `withLocale`, `toggledLocale`, `Checkbox`'s `mixed`,
`RunPlan.upToDate`, `PlannedLocale.check` and `offered`, the fixture's `world`. Shape checks that
fired: fields added to shared types (`PlannedLocale`, `RunPlan`, `TranslationScope`) — each compared
above; fields always set together (`ticked` and `check`) — one kept; an optional prop (`mixed`) —
compared in decision 10. Written contract: `runPlanOf`'s scope choice (decision 5) and the draft
operations (decision 4) owe callers more than their signatures say; their tests are written from
this table first and seen red. Escalation to a separate design: no — one client slice, no new seam,
and the wire shape is already accepted by the server.

### Acceptance Criteria

Commands run from `packages/payload-plugin-translator`.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R6 | With no hand changes, a behind row with 3 of 8 fields changed shows a mixed checkbox, a not-translated row a checked one, and written-by-hand and up-to-date rows unchecked ones. | panel test in `widgets/translate-document/ui/__tests__/TranslateDocument.runBar.test.tsx` reading `checked` and `indeterminate` | the case passes |
| AC2 | R2 | Given a behind row (mixed), when its checkbox is clicked, every field is ticked and it is checked; clicked again, every field is unticked and it is unchecked; ticking one field of an unchecked row makes it mixed; ticking its last unticked field makes it checked. | panel test, same file | the case passes |
| AC3 | R3, R4 | A locale with no field ticked is not in `plan.ticked`; ticking a field adds it; unticking the locale and ticking it again ticks every field, not the earlier pick, and clears the earlier list answers. | `bunx vitest run src/client/entities/translation/model/__tests__/runPlan.test.ts src/client/entities/translation/model/__tests__/runDraft.test.ts` | exit 0, the cases run |
| AC4 | R4, R11 | `tickOverrides`, `editedPicks`, `withTick`, `withPickTicked`, `pickOf`, `edited`, `defaultTicked`, `defaultScope` and `empty-pick` no longer exist in the client's source. | `grep -rnwE "tickOverrides\|withTick\|withPickTicked\|pickOf\|edited\|editedPicks\|defaultTicked\|defaultScope\|empty-pick" src/client --exclude-dir=__tests__ \| grep -v TranslateFieldControl`; `bun run check-types` | grep prints nothing; check-types exits 0 |
| AC5 | R5 | Every offered row's grey text reads "<k> of <n> fields" with the k and n of its open tree's footer; a written-by-hand row reads "0 of 8 fields", a behind row "3 of 8 fields". | `rowScopeText.test.ts`; panel test opening each tree | the cases pass |
| AC6 | R7 | A not-translated row has a plain checkbox, checked by default, that never shows mixed; unticked, the locale is not in the run; ticked, it is sent with no filter. | panel test; `runPlan.test.ts` | the cases pass |
| AC7 | R12 | With a tree of no fields, a written-by-hand row has a plain checkbox, unchecked by default; ticked, it joins the run and is sent with no filter. | `runPlan.test.ts`; panel test seeded through `world({ tree: [] })` | the cases pass |
| AC8 | R8 | `runPlanOf` gives: every field ticked → `whole`; a behind row's default selection → `behind`; any other non-empty selection → `leaves` with the ticked addresses in tree order; a behind row whose every field changed → `whole`; an empty selection → not ticked. | table test in `runPlan.test.ts` | every row of the table passes |
| AC9 | R9 | A behind row whose changed fields reach a list without links shows the unanswered reason in the bar and blocks Translate until answered; after answering, the request carries the answer beside the stale rule; with every field ticked the request has no filter and carries the answers; each such body parses under the route's `EnqueueDocumentInputSchema`. | `runPlan.test.ts`; `documentEnqueue.test.ts`; panel test with a spy on the repository's `enqueueDocument` | the cases pass |
| AC10 | R9 | Ticking one field inside a missing row ticks and locks every field of that row, and the locale checkbox recomputes from the result. | panel test seeded through `world({ rows })` | the case passes |
| AC11 | R10 | Every target locale up to date and nothing ticked → "Every locale is up to date" and no "0 locales · 0 fields"; only behind rows without the staleness ability, or only rows of a failed run → no "Every locale is up to date" and no Translate; nothing ticked with some locale not up to date → the nothing-ticked reason and no zero summary. | `bunx vitest run src/client/entities/translation/model/__tests__/barState.test.ts`; panel test | the cases pass |
| AC12 | R10 | Unhappy path: when the read fails the panel shows its alert and the bar shows no idle text and no Translate button, as today. | `TranslateDocument.test.tsx` "says the status could not be read, with no run controls" and `barState.test.ts` "shows unread when the read failed", unchanged | both pass |
| AC13 | R11 | `idleStateOf` has no `empty-pick` branch and `runPlan.ts` has no edited / unedited fork; both files are named in the hand-over for the owner's review. | review of the diff; hand-over note | both hold |
| AC14 | R15 | `README.md` line 97 reads the text the owner approved (Risk notes below), word for word. | `git diff -- README.md` | the only change is line 97, replaced by the approved text |
| AC15 | R1, R2, R5, R8 | In the dev app, a document with a behind, a not-translated and a written-by-hand locale shows the states of AC1 and the texts of AC5, and clicking the checkboxes behaves as AC2; Translate, Run now, Cancel, Retry, Rebuild and Keep are never pressed. | manual walk in `apps/dev` on :4040 after `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` | each item observed; no enqueue, run, cancel or dismiss request sent |
| AC16 | — | The package's suite, types and file ceilings hold; the change adds no lint error and no format issue. | `bun run test`; `bun run check-types`; `bunx ultracite check <changed files>` | tests and types exit 0; the changed files report no error and no format issue |

### Pre-flight

Run against the tree before any change (2026-12-08):

- AC1, AC2, AC6, AC10 — the row checkbox is a plain `checked={planned.ticked}` with no mixed state
  (`grep -n indeterminate LocaleRowView.tsx` → 0); the panel test "tick a row whose pick is edited,
  and keep the pick through an untick" asserts the opposite of AC2 and AC3 · change.
- AC3 — `runDraft.ts` keeps `tickOverrides` and `editedPicks`; `runPlan.test.ts` "keeps an unticked
  row out of the run" passes on the override model · change.
- AC4 — the grep prints 50 lines · change.
- AC5 — `rowScopeText.ts` returns "Update · k fields" and "Whole document · n fields"; the panel test
  "names the fields of a behind row, the whole document of an empty or hand-written one" asserts
  "Update · 3 fields" and "Whole document · 8 fields" and passes · change.
- AC7 — `plannedOf` gives an unedited written-by-hand row `offer.defaultTicked: false` and a whole
  scope with no way to tick it except the override; no test seeds a tree with no fields · change.
- AC8 — `plannedOf` (`runPlan.ts:56-63`) sends `whole` for an unedited non-behind row whatever its
  tree shows · change.
- AC9 — `localeScopeOf` (`documentEnqueue.ts:24-31`) sends answers only with `leaves`; `unanswered`
  is computed only on the edited branch (`runPlan.ts:65`) · change.
- AC11 — `idleStateOf` returns `nothing-tickable` ("Every locale is up to date") whenever no row is
  offered, a behind row without the staleness ability included (`barState.ts:6-8`) · change.
- AC12 — both named tests pass (`bunx vitest run` over the model, widget and run-bar folders: 24
  files, 289 tests passed) · invariant, holds.
- AC13 — `barState.ts:12-13` holds the `empty-pick` branch; `runPlan.ts:58-70` the fork · change.
- AC14 — `README.md:97` reads "Tick the locales that join the run — behind and untranslated ones are
  ticked for you — and open a locale's field tree to narrow what it gets" · change (owner applies).
- AC15 — manual; today the written-by-hand row reads "Whole document · 8 fields" with its tree at
  "0 of 8 fields" (the problem statement) · change, verified at the walk.
- AC16 — `bun run test`: 327 files, 4065 tests passed; `bun run check-types`: exit 0 · invariant,
  holds. `bun run lint` exits 1 before any change: 0 lint errors, but three committed files fail the
  format check (`entities/translation/ui/LocaleStatus/styles.module.scss`,
  `features/run-bar/ui/styles.module.scss`, `widgets/bulk-translation-dashboard/ui/styles.module.scss`).
  The package-wide lint command therefore cannot tell this change's breakage from the repository's,
  which is why AC16 checks only the changed files · invariant, pre-existing failure recorded under
  Open questions.

### Risk notes

- High risk, as classified above: the request body changes for every locale form. AC8 and AC9 pin
  the forms; AC9 also parses each body under the route's own schema, so a body the server would
  refuse fails in the client's suite.
- The 2026-12-07 owner decision on the written-by-hand grey text ("Whole document · 8 fields") is
  superseded by R5; the one-bar task file is history and is not edited.
- `runPlan.ts` sits at 84 lines, near its function budget; decision 12 names where the scope choice
  goes if it does not fit.
- The stored rule name `stale` is persisted in run rows; the client keeps sending the same name.
- A stored pick that equals every leaf, or the default, after a poll re-reads verdicts can change
  form (leaves → whole or stale rule) between the read and the click; that is intended — the form
  follows the ticked fields.
- A behind row whose default reaches a list without links now opens with Translate blocked until
  the list is answered, where before it started and the server skipped the list (definition Q3,
  recommended: accept).
- After unticking a behind locale, ticking it again ticks every field, not the changed ones; the
  defaults come back when the panel is reopened or a run starts (definition Q5, recommended:
  accept).
- A target row deleted by hand whose source leaves are still current is in the client's whole-part
  default but not in the server's stale set; the server decides at run time (accepted edge).
- `features/run-bar/ui/styles.module.scss` is one of the three files failing the format check; if
  this change edits it, the formatter's fix to it lands here too.
- The dev app holds a real provider key: build before the walk, and never press Translate, Run now,
  Cancel, Retry, Rebuild or Keep during it (AC15).
- Proposed README text for line 97, for the owner to apply or rewrite: "**Translate one document** —
  the Translations panel lists every target locale with its state (not translated, queued,
  translating, behind the source, failed). Open a locale's field tree and tick the fields it gets;
  the locale's own checkbox ticks or unticks all of them, shows a dash when only some are ticked,
  and the locale joins the run when at least one field is ticked. A behind locale starts with its
  changed fields ticked and an untranslated one with the whole document. One bar under the panel's
  header starts the run and, while it is queued, translating or failed, offers Run now, Cancel or
  Retry for the whole run."
- Files handed to the owner for review after the change (R11): `runPlan.ts`, `barState.ts`.

### Open questions

- [non-blocking] Grey text on a tree with no fields: R5's "k of n fields" would read "0 of 0
  fields" on a written-by-hand row of a collection without a schema, and the bar's summary would
  read "1 locale · 0 fields" once it is ticked. Recommended: keep R5 literally everywhere else, and
  for n = 0 have the row read "Whole document" and the summary count the locale only; a change in
  `rowScopeText` and `planSummary` alone.
- [non-blocking] `bun run lint` already fails on three committed SCSS files' formatting, before
  this change. Recommended: leave them to a separate formatting commit and judge this change by
  its own files (AC16); format `features/run-bar/ui/styles.module.scss` here only if this change
  edits it.
- [non-blocking] The definition's recommended answers, all adopted above: the plain checkbox for a
  tree with no fields (Q1, R12); whole before the stale rule when both hold (Q2, decision 5);
  Translate blocked by a list the default reaches (Q3); the idle states (Q4, decision 9); no way
  back to the default after unticking short of reopening the panel (Q5). Recommended: confirm.
- [non-blocking] The dev app may hold no document with a behind, a not-translated and a
  written-by-hand locale at once, and making a locale behind would need a translation, which the
  walk must not start. Recommended: walk the states the dev data holds and record any missing one
  as not verified, with the panel test as its only evidence, rather than seeding provenance by hand.

### Decisions by the owner

- 2026-12-08 — approved by the owner: build as written, including the proposed README text.
- 2026-12-08 — the owner approved the proposed README text to go into `README.md` as written; AC14 changes from "proposed in the hand-over, README untouched" to "README line 97 holds the approved text".
