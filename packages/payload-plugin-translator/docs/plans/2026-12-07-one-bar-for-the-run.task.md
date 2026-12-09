## Task — one bar starts and steers the document's run

Source: 2026-12-07-one-bar-for-the-run.source.local.md

Evidence: findings A1–A4 in `2026-12-07-the-admin-ui-holds-under-stress.task.md`. Revisits decision 12
of `2026-12-06-a-rebuild-sits-beside-translate.task.md`.

Requirements: 2026-12-07-one-bar-for-the-run.task.md

Build step: 2026-12-07-one-bar-for-the-run.design.md #1

This one contract covers the design's build steps 1 to 6 together; step 6's README text is proposed to the owner, not edited as a side effect.

### Problem Statement

The document Translations panel starts translations from many places: each locale row has its own
Translate / Update / Translate again button, each row of a live run has Retry, Run now and Cancel,
an open field tree has its own "Translate · N", and the panel footer has "Translate all". Yet the
server allows one run per document, so every start but one is blocked while a run is live, and the
run controls on a row act on the whole run although they read as if they acted on that locale
(audit A1, A3, A4). "Translate all" translates every locale whole, hand-written and up-to-date ones
included (A2). The panel needs one place that starts the run and steers it: a sticky bar under the
header that says what the run will do or is doing and acts on the whole run, with counters. The
rows become the place where an editor chooses which locales join the run and, through the field
tree, what each locale gets. For that, one enqueue request must carry a different scope for each
target locale.

### Requirements

The bar

- R1 (in) A sticky bar under the panel header holds the run-level actions; it shows one state at a time.
- R2 (in) With nothing running, the bar's button reads "Translate N locales", or names the locale when exactly one is ticked ("Translate Español"), beside a summary of the ticked locales and their fields ("2 locales · 9 fields").
- R3 (in) While the run is queued, the bar reads "Queued: <locales>" with Run now and "Cancel · N".
- R4 (in) While the run is translating, the bar reads "Translating <locale> — k of N locales" with "Cancel · N".
- R5 (in) When the run failed, the bar reads "<locale> failed — <message>" with "Retry · N"; one Retry serves the whole run.
- R6 (in) The busy line under the header (`role=status`, naming the run every start waits on) is merged into the bar and no longer drawn on its own.
- R7 (in) The panel footer's "Translate all" (`TranslateAllLocales`) is removed; the bar replaces it. The footer's "Saved as drafts" note stays.

The rows

- R8 (in) Each locale row gets a checkbox meaning "this locale joins the run" — not "all fields".
- R9 (in) Behind and not-translated rows are ticked by default; written-by-hand rows and rows translated without records are offered unticked.
- R10 (in) Up-to-date rows and rows of a live run get no checkbox.
- R11 (in) [inferred] While any run of the document is live, no row can be ticked and the rows outside the run read as muted — rests on: the mockup's state 3 caption, and the server's one-run-per-document rule (`core/domain/runs/admitWork.ts:18-37`) which refuses any start while a run is live.
- R12 (in) Grey text on a ticked-or-tickable row says what that locale will get: "Update · 1 field" for a behind row, "Whole document · 8 fields" for an empty one, "k of n fields" when its tree's pick was edited.
- R13 (in) The row's own Translate / Update / Translate again button is removed.
- R14 (in) The row's run controls (Retry, Run now, Cancel) are removed.
- R15 (in) The row's arrow menu stays for single-locale actions: "Rebuild from <source>…" and "Keep the current translation".
- R16 (in) A locale of a failed run that never started reads "Skipped — the run stopped at <locale>".

The field tree

- R17 (in) An open field tree only changes that locale's scope: it loses its "Translate · N" footer button and keeps the "k of n fields" count. This replaces decision 12 of the rebuild task (an open row translated only from under its tree).
- R18 (in) [inferred] The whole-document view of an empty locale (`WholeDocument`, "Translate all N") loses its footer button the same way — rests on: R17 and the mockup, where the empty locale contributes "Whole document · 8 fields" to the bar and the tree "has no button of its own".

The server

- R19 (in) One enqueue request for a document accepts a scope per target locale (field filters and unlinked-list answers today shared by every `target_lng` in `EnqueueDocumentRequest`, `src/types/wire/ActionBodies.ts:7-19`).
- R20 (in) A run remembers each locale's scope, so Retry repeats it.
- R21 (in) One run per document stays (`admitWork`).

Supporting

- R22 (in) [inferred] The README's panel description (`README.md:97`, "translates one locale, all of them, or chosen fields") and its `/enqueue` filters passage (around `README.md:323`) describe the bar, the row checkboxes and the per-locale scope; the text is proposed for the owner's review — rests on: the repository rule that a behaviour change a host sees updates the package README in the same change.
- R23 (in) [inferred] The bar's buttons name their locales by label in their accessible names ("Cancel the translation of Español and Français"), not by code — rests on: audit findings A1 and B7, whose recommended fix is labels in the aria-labels of exactly these controls.

Out of scope

- R24 (out) Cancelling one locale out of a run.
- R25 (out) The collection list and its bulk panel.
- R26 (out) [inferred] What Cancel does to a locale a worker already holds (audit A4, the record is marked cancelled while the worker finishes) — rests on: the owner's list names only the bar's label "Cancel · N", not a change in what cancel does on the server.

### The "stale" rule on a locale with no record — answer

Yes. The rule `stale` (`src/server/modules/provenance/Provenance.criterion.ts:24-38`) returns every
leaf of the source fingerprint when the locale has no receipt
(`if (previous === null) return Object.keys(currentFields);`, line 36). The fingerprint covers every
translatable leaf that holds text in the source — the set a whole-document run translates. For a
behind locale it returns every leaf whose verdict is not current (Changed, Empty, New). So with no
tree edited, one `{kind: "rule", name: "stale"}` scope serves a not-translated row and a behind row
alike, and today's shared-scope request could already carry the default bar run for those two kinds.

It does not remove the server change (R19), for two reasons:

- an edited tree contributes a leaves filter and list answers for its one locale, which the other
  locales in the run must not get;
- a ticked written-by-hand row or a row translated without records has no receipt, so `stale` also
  gives it every leaf; that matches "Whole document", but a whole run sent as `stale` would be
  refused on a collection without a schema (`Provenance.criterion.ts:29-32`), where a filterless
  whole run works.

Two caveats for the design: a `leaves` filter aimed at a locale that holds nothing refuses the whole
request on a non-draft collection (`localesHoldingNothing`, `server/features/enqueue-translation/handler.ts:53-78, 166-173`),
which must become a per-locale check; and the staleness read (`DocumentStaleness.service.ts:51-99`)
reports only locales with records, so the row's "Update · k fields" count for a behind locale comes
from the drift counts, while "Whole document · n fields" for an empty one comes from the tree size.

### Codebase map

All paths relative to `packages/payload-plugin-translator/`.

Client — the panel (`src/client/widgets/translate-document/ui/`)

- `TranslationsPanel.tsx`: header `:146-160` (outside the scrolling body), busy line `role=status` `:55-60` inside `Rows` (`liveRunLocales` `:50`, `startBlocked` `:51`), body `:162-170` (`styles.body`, overflow auto), footer with `TranslateAllLocales` and the drafts note `:172-181`; `targets` `:137-139`.
- `LocaleRowView.tsx`: per-row `expanded` state `:43`, `localeRowOf` `:44`, `treeModeOf` `:45`, `useLocaleActions` `:50`, `useTreeMenu` `:51`; row parts `:66-99` (toggle, status, former-original note, `NotLinkedTag`, `LocaleActions`); tree `:100-109`.
- `useTreeMenu.tsx:18-53`: the arrow menu, disabled on `startBlocked || pending`; glued to the tree footer's button today.
- `styles.module.scss`: `.head :6`, `.body :44`, `.busy :49`, `.rows :58`, `.row :72`, `.foot :173`.

Client — actions (`src/client/features/locale-actions/ui/`)

- `useLocaleCommands.ts:13-30`: `translate(scope)` → enqueue for one locale, `runNow`, `cancel` (whole document), `keep` (dismiss staleness); each mutation refreshes all translation reads.
- `RowControls.tsx:29-110`: start button per row kind (`:72-105`) with the split button (`:47-70`); `RunControls` for queued / translating / failed / not-started.
- `RunControls.tsx:16-49`: Run now (waiting), Retry (ended — the same `runNow` endpoint), Cancel; gated by `abilities.runNow` / `abilities.cancel`.
- `LocaleActions.tsx:20-59`: rebuild confirmation `:32-46`; `RowControls` hidden while the tree is open `:47-55`.
- `menuItems.ts:20-30`: Rebuild from <source>… and Keep the current translation.

Client — field tree (`src/client/features/translate-fields/ui/`)

- `useFieldPick.ts:17-55`: the pick is local `useState` inside the tree (lost when the tree closes); initial pick = leaves not current, plus whole parts; returns `picked`, `answersToSend`, `unanswered`.
- `PickFields.tsx:16-64`: count "k of n fields" `:42-45`; "Translate · N" `FooterAction` `:47-56`; menu only without the translate right `:58`.
- `WholeDocument.tsx:17-51`: "Translate all {total}" `:35-47`.
- `FooterAction.tsx:16-29`, `StickyFooter.tsx:15-38` (the only sticky component; bottom-sticky, `IntersectionObserver` for the stuck shadow); `useTranslate.ts:9-16` (a second enqueue copy).

Client — entity (`src/client/entities/translation/`)

- `model/localeRow.ts:10-19`: row kinds `up-to-date`, `behind`, `not-translated`, `written-by-hand`, `translated`, `queued`, `translating`, `failed`, `not-started` (`failedLocale`, `locales`); `treeModeOf :71-74`.
- `model/documentEnqueue.ts:12-36`: one `TranslationScope` (`whole` | `leaves` | `behind` → rule `stale` | `anew` → `rebuild`) for every target.
- `model/DocumentEnqueue.types.ts:4-8`; `model/documentPanelStatus.ts` (`hasLiveRun :14`, `liveRunLocales :19`).
- `queries/useDocumentTranslationState.ts:14-21` + `queries/polling.ts:12-14`: polling every 20 s while a locale is queued or running.
- `ui/LocaleStatus/LocaleStatus.tsx:34-97`: row status text; "Not started — X failed first" `:89-95`.
- Run state on the wire: `src/types/wire/RunState.ts:3-18` — each locale carries status, the run's `locales`, `queuedAt`, `message` or `failedLocale`. A delivered locale drops `run` to null, so "k of N" is derivable from the run's locale list and which of them still carry a live status; there is no progress counter.

Client — reusable

- `src/client/shared/ui/Checkbox/Checkbox.tsx`, `shared/ui/SplitButton`, `shared/ui/MoreMenu`.
- "Ticked by default, store the exceptions": `widgets/bulk-translation-dashboard/ui/IntoSection.tsx:35-42`, `useCollectionBatch.ts:41,50` (in a widget — not importable from another widget).
- A disabled bar button with its reason: `widgets/bulk-translation-dashboard/ui/CancelQueued.tsx:34-41, 95-107`.

Server (`src/server/`, `src/core/`)

- Wire type `src/types/wire/ActionBodies.ts:7-25`; zod `server/features/enqueue-translation/model.ts` (`rebuildStandsAlone :49-63`, `EnqueueDocumentInputSchema :65-74`).
- `server/features/enqueue-translation/handler.ts`: one shared `asked` and `lists` `:110-116`; `workFor :136-148` copies them into every (document × locale) task — the line that makes the scope shared; `localesHoldingNothing :53-78, 166-173`; `admitWork` then `runner.enqueue` `:175-181`.
- `core/domain/runs/admitWork.ts:18-37`: any unsettled run of the document blocks the whole request (`busy`); nothing merges.
- `server/modules/task-runner/payload-jobs-runner/PayloadJobsTaskRunner.ts`: run grouping key `:26-48` (document, source, publish flag, requester — not filters or lists), so one request is one run even with different scopes per locale; per-locale work reported `:92-109`; job input only `{handle, locales}`.
- Run record `server/modules/runs/RunRecord.collection.ts:14-47`: one row per (run, locale), each with its own `filters` and `lists` (`storedFilters.ts:11-26`, `storedLists.ts:16-24`; rebuild and list answers live in `lists`); written in `server/features/translate-document/recordThenNotify.ts:57-70`.
- Retry: the `/run/:slug/:id` route (`server/features/run-translation/handler.ts:27-71`) runs the document's newest run again; the workflow (`PayloadJobsRunnerProvider.ts:202-224`) skips delivered locales and re-reads each locale's own row (`wireTranslateRunner.ts:29-60`).
- Failure: the workflow stops at the first locale that throws; when retries are spent, the failing locale is reported `failed` and the rest `abandoned` (`PayloadJobsRunnerProvider.ts:215-221`), shown as `not-started` with `failedLocale` (`server/modules/runs/runStateOf.ts:54-73`).
- Cancel: `server/features/cancel/handler.ts:63-104` stops every live run of the document.
- Sync runner `server/modules/task-runner/sync-runner/SyncTaskRunner.ts:23-76`: gives each locale its own handle.

Tests that pin the parts being changed

- `src/client/widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx` (cases at :176, :192, :243, :277, :293, :304, :312, :328, :342, :357, :380, :539, :704, :732, :768, :791, :807).
- `features/locale-actions/ui/__tests__/menuItems.test.ts`, `features/translate-fields/ui/__tests__/StickyFooter.test.tsx`, `entities/translation/model/__tests__/{localeRow,documentEnqueue,documentPanelStatus}.test.ts`, `entities/translation/__tests__/stub-world/**`, `entities/translation/ui/LocaleStatus/__tests__/LocaleStatus.test.tsx`.
- Server: `src/types/wire/__tests__/actionBodiesConformToTheRoutes.test.ts`, `server/features/enqueue-translation/__tests__/{model,handler*,route}.test.ts`, `core/domain/runs/__tests__/admitWork.test.ts`, `server/modules/runs/__tests__/{storedFilters,storedLists,runStateOf}.test.ts`, `server/modules/task-runner/payload-jobs-runner/__tests__/PayloadJobsTaskRunner.test.ts` (`:158` — each locale keeps its own lists inside one run).
- Integration (`apps/dev/src/integration/translator/`): `multi-target`, `one-run-per-document`, `retry-after-a-final-failure`, `partial-into-an-empty-locale`, `field-selection`, `document-state`.

### What already exists

- The run record already stores filters and lists per locale, the Jobs runner already keeps different per-locale lists inside one run (pinned by a test), and Retry already re-reads each locale's own row. R20 is therefore already true below the HTTP layer; the change is the wire shape, its validation, `workFor`, and the per-locale `localesHoldingNothing` check.
- The client already knows which locale failed and which never started (`not-started` + `failedLocale`), so R16 is a text change on the row status.
- Retry already reruns the failed locale and every locale after it, and skips delivered ones; "Retry · N" can count the locales that are not delivered.
- Platform: `aria-disabled` with `aria-describedby` keeps a disabled control focusable with its
  reason read out; `aria-busy` marks a command in flight; `role=status` and `role=alert` carry the
  bar's live text. A bar placed between the header and the scrolling body stays in view with no
  sticky code. No new dependency.
- Installed: TanStack Query — `refetchInterval` as a function of the query state (already the
  document read's polling), a per-query `refetchOnWindowFocus` that overrides the app-wide `false`
  (`client/shared/providers/CacheClientProvider/CacheClientProvider.factory.ts:23`), mutations whose
  `onSettled` returns the refresh promise (`entities/translation/mutations/*.ts`, every one
  `onSettled: () => refresh()`); zod for the route body (`server/features/enqueue-translation/model.ts`).
- Project: `shared/ui/Checkbox`, `shared/ui/MoreMenu`, `shared/ui/ErrorLine`,
  `shared/lib/utils/react/useActionError`, `shared/lib/text/plural.ts`; the selection helpers in
  `entities/translation/model/` (`initialSelection`, `toggleNode`, `withWholeParts`,
  `lockedAddresses`, `listAnswersFor`, `allAddresses`, `driftCountsOf`, `hasLiveRun`,
  `liveRunLocales`, `localeRowOf`); the disabled-with-reason button in
  `widgets/bulk-translation-dashboard/ui/CancelQueued.tsx:34-41, 95-107`; the admin client's 15 s
  timeout with no automatic retry (`client/shared/api/createRequest.ts:32, 60`); `rejectBusyEnqueue`
  turning `busy` into a typed refusal.
- Verdict: no new dependency, no new route, no stored-data change. New units are the ones the
  design names (the `locale_scopes` member, `scopesByLocale`, the moved `localesHoldingNothing`, the
  entity's run rules, `ReasonedButton`, the `run-bar` feature, `useRunDraft`); everything else is a
  change to an existing unit or a deletion.

### Prior art

- `2026-12-06-a-rebuild-sits-beside-translate.task.md` decisions 10, 12, 13, 14 (sticky tree footer, open row translates from its tree, the busy line, the shared split button) — R6, R13, R17 replace 12 and 13 and leave the split button with fewer callers.
- `2026-12-07-the-admin-ui-holds-under-stress.task.md` A1–A4 and B7, B8.
- `2026-11-17-cancel-and-run-addressed-by-document.task.md`, `2026-11-19-the-runs-locales.task.md`, `2026-10-25-the-run-as-a-list.design.md` (run shape).
- No earlier attempt at a per-locale scope in `git log`.

### External dependencies

None. Payload's Jobs queue already carries the run; nothing new is asked of it.

### Non-functional scan

- Performance — N/A: the bar adds no request; the panel's reads and polling stay as they are.
- Security / access — relevant: the per-locale request goes through the same guards as today (translate right, publish right, collection availability, target resolution) for every locale it names; the bar shows each control only under its ability (translate, runNow, cancel), as the rows do now.
- Accessibility — relevant: the bar's state text keeps the `role=status` live region (alert for failure, per the mockup); checkboxes need labels naming the locale; R23.
- i18n — relevant: new strings ("Translate N locales", "Skipped — the run stopped at …", "k of N locales") go through the plugin's label set like the existing ones; plural forms for N = 1.
- Observability — N/A: the run record already records each locale's scope and outcome.

### Decisions

The design `2026-12-07-one-bar-for-the-run.design.md` is adopted as written: its decisions D1 to D8
and build steps 1 to 6 settle placement, abstractions and the wire shape, and are not re-argued
here. In short:

1. **D1 — `locale_scopes` on `/enqueue` only:** `Record<LocaleCode, { filters?, unlinked_list_answers? }>`
   on `EnqueueDocumentRequest`; keys a subset of `target_lng` (refused at parse, naming the key);
   entries strict; `{}` or no entry means the whole document; refused beside the top-level `filters`
   or `unlinked_list_answers` and beside `rebuild: true` (it joins `NARROWS_A_RUN`); `rebuild`,
   `unlinked_lists` and `publish_on_translation` stay per request, so one request stays one run; the
   list route refuses the member through `declaredToBeRefused`; a shared-only body behaves as today.
   Rejected: a missing entry falling back to the shared members (refusing the mix starts narrow on
   an irreversible public route), keys required to be resolved targets (inconsistent with
   `runLocales`, which drops an unknown target with a warning), a clean replacement of the shared
   form (breaks hosts, gives the panel nothing). Irreversible.
2. **D2 — one pure `scopesByLocale` called once in `enqueue()` after `runLocales`**, returning one
   `{ filters, lists }` per target; `workFor` reads it; the list route passes no locale scopes, so
   its tasks are unchanged. `localesHoldingNothing` moves to its own file and looks only at targets
   whose own filters hold a leaves filter, keeping its skips for collections that cannot hold text and
   for draft collections. Every guard still covers every locale. Rejected: normalising in both routes
   before `enqueue()` (two copies), a normaliser that also refuses (two jobs). Constraint:
   `handler.ts` sits at 78 of 80 statements.
3. **D3 — the draft lives in the widget** (`useRunDraft`: `{ runKey, overrides, picks }`, only the
   exceptions to the defaults), with pure operations in `entities/translation/model/runDraft.ts`:
   editing a pick or answering a list ticks the row; unticking keeps the pick. It resets during
   render when the read's live-run identity changes (our start, a Rebuild, another tab), with no
   remount; it is lost when the panel closes or the page reloads. The document read also refetches
   when the tab regains focus. Rejected: the page address (a private short-lived draft in a drawer
   whose own open state is not in the address; address length would limit large picks), a remount
   keyed on the run (loses open trees and scroll position).
4. **D4 — `barStateOf` returns one discriminated union**, in this order: loading; read failed (no
   controls, the body's alert speaks); a live run — translating, then queued; failed; idle — no
   translate right, nothing tickable ("Every locale is up to date"), nothing ticked, lists
   unanswered (naming the locale), an empty pick (naming the locale), ready. A live run goes before a
   failed one because Retry acts on the document's newest run. `RunBar` switches over it
   exhaustively.
5. **D5 — no optimistic state.** `useRunCommands` keeps one command in flight; the pressed button
   reads "Starting…" / "Running…" / "Cancelling…" / "Retrying…" with `aria-busy`, and the other bar
   buttons, the checkboxes and the row menus are disabled meanwhile. `busy` → "Another translation of
   this document started first"; 400, 403, 404 → the server's message; network failure or timeout →
   "No answer from the server — showing what it now reports"; `queued: 0` without `busy` is a
   refusal. Ticks and picks survive every failure. Rejected: patching the cached read (shows states
   the server may never reach, puts a client clock into server data, races the polls).
6. **D6 — placement:** wire in `types/wire`; validation and normalising in the enqueue feature's
   files; `runOffer`, `runDraft`, `runPlan`, `barState`, `barText`, `rowScopeText` in the entity's
   model, each with its `*.types.ts`; the bar as a new feature `features/run-bar/ui/`; the draft in the
   document widget, the only place above both rows and bar; `ReasonedButton` extracted to
   `client/shared/ui/` with two callers (`CancelQueued`, `RunBar`); the arrow menu moves into
   `LocaleActions` beside `menuItems.ts`. `runOfferOf` is the single switch from a row to what it
   offers the run (checkbox, default tick, scope, grey text). Deleted: `shared/ui/SplitButton`,
   `features/translate-fields/ui/{FooterAction,StickyFooter,useTranslate}` and `StickyFooter`'s test,
   `features/translate-all-locales/`, `features/locale-actions/ui/{RowControls,RunControls}` and
   `RunControls.types.ts`, `widgets/translate-document/ui/useTreeMenu.tsx`, the busy paragraph and the
   styles left unused.
7. **D7 — numbers:** behind and unedited → "Update · k fields", k = changed + empty + added from the
   drift counts; whole (not translated, written by hand, translated without records) → "Whole
   document · n fields", n = `allAddresses(tree).length`; edited → "k of n fields"; the bar sums the
   ticked rows.
8. **D8 — while a run is live:** no checkbox on any row; rows outside the run muted; chevrons kept and
   trees open read-only; row menus disabled.

Decided here, within the design:

9. **Every design clause is owed by this task** — walked one by one against the criteria below:
   the wire member and its refusals (AC12–AC14), `scopesByLocale` and the per-locale check (AC12,
   AC13), the draft and its reset (AC20, AC21), focus refetch (AC26), the bar states (AC2–AC6, AC24),
   the command feedback (AC22, AC23), `ReasonedButton` (AC3, AC25), the deletions (AC7, AC10, AC11).
   None is deferred.
10. **Accessible names follow the design, not the mockup's shorter drafts:** the checkbox is
    "Include <label> in the run", the row menu "More actions for <label>", the bar buttons list
    locale labels ("Run Español and Français now", "Cancel the translation of Español and Français",
    "Retry the translation of …", "Translate …"). Constraint: R23 and audit B7 ask for labels that
    say what the control acts on; "Include Español" does not say into what.
11. **The focus refetch is a per-query option on the document read only**, leaving the app-wide
    default (`refetchOnWindowFocus: false`) untouched for every other read. Rejected: changing the
    default (every list and status read would start refetching on focus, outside this task).
12. **The two integration tests that carry AC12 and AC15 run against the built plugin**, since
    `apps/dev` imports the package's `dist`; the package is built before they run.

Shape check: fired on `EnqueueDocumentRequest` (a published type gains an optional member) — the
four shapes were compared in the design (D1) and are not re-run; on `PickFields` and
`WholeDocument` (new controlled props; package-internal, no outside implementor); and on the split
between "can this row join the run" and "what does it get", which `runOfferOf` answers in one
switch. `barStateOf` takes one object (`read`, `abilities`, `plan`); the pressed command's
pending word is an overlay the bar draws from the command state, not part of the bar state. No
set of values travels through three signatures.

Written contracts — units owing callers more than their signatures say, built test-first against
a stub: `scopesByLocale` (no entry or `{}` means whole; shared members apply only without
`locale_scopes`; a key whose target `runLocales` dropped goes with it), `localesHoldingNothing` (only
a locale's own leaves filter can refuse), `runOfferOf` (every row kind × the translate and staleness
abilities), `barStateOf` (the order above), the run-draft operations (an edit ticks; an untick keeps
the pick; a changed run key resets), `rowScopeText` (D7).

Escalate: no — the adopted design covers every step.

Risk: high. The change alters a public HTTP route that hosts call directly, rewrites the document
panel (the main admin surface), refactors a control the bulk panel shares, and deletes about twelve
files. Review takes three angles; the regression sweep over the touched public surfaces is
mandatory.

### Acceptance Criteria

Paths relative to `packages/payload-plugin-translator/`. "The panel" is `TranslateDocument`
rendered over the stub world, in `src/client/widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx`
unless stated. Integration tests live in `apps/dev/src/integration/translator/` and run with
`DB_ADAPTER=sqlite npx vitest run -c vitest.integration.config.ts <file>` from `apps/dev`, after the
package is built.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R6 | The bar is rendered between the header and the scrolling body in the idle, queued, translating and failed states; no "is under way" paragraph is rendered in any state; in the dev app the bar stays in view when the rows scroll. | panel tests, one per state; the AC28 walk for the scroll | the cases pass; the bar is seen in view after scrolling |
| AC2 | R2, R9, R23 | Given a behind, an empty, a hand-written and an up-to-date locale, the behind and empty rows are ticked, the hand-written row is not, and the bar reads "Translate 2 locales" beside "2 locales · <F> fields", the button's accessible name listing both labels; unticking one makes it "Translate <the other label>". | panel test | the case passes |
| AC3 | R2 | With nothing ticked, the bar's button has `aria-disabled="true"`, an accessible description saying nothing is ticked, and a click sends nothing. | panel test, a spy on the repository's enqueue | the case passes |
| AC4 | R3, R23 | Given a queued run of two locales, the bar reads "Queued: <label>, <label>" in a `role=status` region, offers Run now and "Cancel · 2", and their accessible names name both locales by label. | panel test | the case passes |
| AC5 | R4 | Given a run of two locales whose first is translating, the bar reads "Translating <label> — 1 of 2 locales" with "Cancel · 2". | panel test | the case passes |
| AC6 | R5, R16, R23 | Given a run whose first locale failed and whose second never started, the bar reads "<label> failed — <message>" in a `role=alert` region with "Retry · 2" (accessible name naming the locales); the second row reads "Skipped — the run stopped at <label>"; pressing Retry calls the run-now endpoint once for the document. | panel test, a spy on the repository's run-now; `LocaleStatus.test.tsx` for the row text | the cases pass |
| AC7 | R7 | No "Translate all" button remains in the panel footer, which keeps "Saved as drafts — publish with Payload's Publish."; `TranslateAllLocales` is gone from `src`. | panel test; `grep -rn TranslateAllLocales src` | the case passes; grep prints nothing |
| AC8 | R8, R10, R11 | Up-to-date rows have no checkbox; while a run is live no row has a checkbox, rows outside the run are marked muted, and an open tree's checkboxes are disabled. | panel tests | the cases pass |
| AC9 | R12 | A behind row with one Changed field reads "Update · 1 field"; an empty row and a ticked hand-written row read "Whole document · <n> fields"; after unticking fields in a row's tree it reads "<k> of <n> fields" and the bar's field total drops by the same amount. | panel test; `rowScopeText` unit test | the cases pass |
| AC10 | R13, R14, R15 | No row renders Translate, Update, Translate again, Retry, Run now or Cancel; the arrow menu still offers "Rebuild from <source>…" and "Keep the current translation" where it did before, with the tree open or closed. | panel tests; `features/locale-actions/ui/__tests__/menuItems.test.ts` unchanged | the cases pass; `git diff --stat` shows `menuItems.test.ts` untouched |
| AC11 | R17, R18 | An open pick tree and an open whole-document view render the "k of n fields" count and no button. | panel tests | the cases pass |
| AC12 | R19 | One `/enqueue` request naming two locales with different scopes (one a leaves filter with list answers, one the `stale` rule) creates one run whose two rows store their own filters and lists. | a handler case in `server/features/enqueue-translation/__tests__/`; `multi-target.int.test.ts` extended | both pass |
| AC13 | R19 | On a non-draft collection, a leaves filter aimed at a locale holding nothing refuses the request naming that locale; a `stale` or whole scope on a locale holding nothing beside it is not the cause of a refusal. | handler cases | the cases pass |
| AC14 | R19 | A shared-only body behaves as today; the route refuses, with the member named, a `locale_scopes` key outside `target_lng`, an unknown key inside an entry, `locale_scopes` beside top-level `filters` or `unlinked_list_answers`, `locale_scopes` beside `rebuild: true`, and `locale_scopes` on `/enqueue-list`; the wire type matches the route schema. | `model.test.ts` cases; `types/wire/__tests__/actionBodiesConformToTheRoutes.test.ts`; the existing handler suites unchanged | all pass |
| AC15 | R20 | Given a two-locale run with different scopes whose first locale failed, Retry translates each undelivered locale with its own stored scope. | `retry-after-a-final-failure.int.test.ts` extended | the case passes |
| AC16 | R21 | A second enqueue while the document's run is live answers `busy` and creates nothing. | `one-run-per-document.int.test.ts`, unchanged | passes |
| AC17 | R22 | The README passages at line 97 and around line 323 describe the bar, the row checkboxes and the per-locale scope, with "Since v1.0.0" on `locale_scopes`. | owner's review of the text proposed in Risk notes, then `grep -n "locale_scopes" README.md` | the owner has applied or rewritten the text; grep prints the passage |
| AC18 | — | Without the translate right, no row has a checkbox and the bar has no Translate button; without `runNow` or `cancel` the bar hides that control; without the staleness ability a behind row has no checkbox. | panel tests; `runOffer` unit test | the cases pass |
| AC19 | — | The package stays green, its file-size and layer tests included, and builds. | in the package: `bun run test`, `bun run check-types`, `bun run lint`; from the root `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` | all tests pass (`a-file-stays-small-enough-to-read`, `layersHold` among them); no type error; 0 lint errors and no new warning in a changed file; build exits 0 |
| AC20 | R12, R17 | A pick survives closing and reopening its tree while the panel is open; editing the pick of an unticked row ticks it; unticking a row and ticking it again keeps its pick. | panel tests; `runDraft` unit test | the cases pass |
| AC21 | R17 | When the read's live run changes — a run this panel started, or one the read reports from elsewhere — ticks and picks return to their defaults with any open tree still open. | panel test over the stub world | the case passes |
| AC22 | R2 | While a command is pending, the pressed bar button reads its pending word with `aria-busy="true"` and the checkboxes and other bar buttons are disabled; on a `busy` answer the bar says "Another translation of this document started first"; on a 400 it shows the server's message; on a network failure it says "No answer from the server — showing what it now reports"; in each failure the ticks and picks are kept. | panel tests, the repository's enqueue stubbed per answer | the cases pass |
| AC23 | R2 | A run mutation stays pending until the document read has refetched. | a new case in `src/client/entities/translation/__tests__/mutationsRefreshOnSettle.test.tsx` | the case passes |
| AC24 | R3, R4, R5 | `barStateOf` chooses a live run over a failed one, shows loading with no buttons, "Every locale is up to date" when nothing is tickable, and names the locale whose lists are unanswered or whose pick is empty. | table test `entities/translation/model/__tests__/barState.test.ts` | the cases pass |
| AC25 | — | The bulk panel's Cancel behaves as before after it moves onto `ReasonedButton`. | `widgets/bulk-translation-dashboard/ui/__tests__/BulkTranslationDashboard.test.tsx`, unchanged | its 24 cases pass; `git diff --stat` shows the test file untouched |
| AC26 | R11 | The document read refetches when the tab regains focus; other reads keep the app-wide default. | a hook test firing TanStack's focus manager over `useDocumentTranslationState` | the case passes |
| AC27 | R19 | The panel's start sends one request with one `locale_scopes` entry per ticked locale: behind and unedited → `[{ kind: "rule", name: "stale" }]`; whole → `{}`; edited → a leaves filter plus its list answers; and no top-level `filters`. | `documentEnqueue` unit test; a panel test with a spy on the repository's enqueue | the cases pass |
| AC28 | R1, R2, R8, R9, R12, R17 | In `apps/dev`, with the plugin built, a document's panel shows the bar under the header, default ticks, grey scope text, a tree pick changing the bar's total, and the bar in view while the rows scroll — walked without pressing Translate, Retry, Run now, Cancel, Rebuild or Keep. | manual walk in the dev app, seed admin user | each item observed; no enqueue, run, cancel or dismiss request sent |

### Pre-flight

Run against the tree before any change (2026-12-07):

- AC1 — `TranslationsPanel.tsx:55-60` renders the busy paragraph; there is no bar
  (`grep -rn RunBar src` → 0) · change.
- AC2, AC3, AC8, AC9, AC20, AC22, AC27 — no row has a checkbox and no grey scope text exists; the
  row starts its own run (`RowControls.tsx:72-105`); the pick is local to the tree
  (`useFieldPick.ts:17-55`); `grep -rn locale_scopes src` → 0 · change.
- AC4, AC5, AC6 — run controls are per row (`RunControls.tsx:16-49`); the not-started row reads
  "Not started — <label> failed first" (`LocaleStatus.tsx:89-95`); `grep "Skipped — the run stopped"`
  → 0 · change.
- AC7 — `grep -rn TranslateAllLocales src` → 5 lines outside tests · change.
- AC10 — `RowControls` 5, `RunControls` 11, `SplitButton` 7 references outside tests · change.
  `menuItems.test.ts` passes · invariant.
- AC11 — `PickFields.tsx:55` "Translate · {n}", `WholeDocument.tsx:44` "Translate all {total}" · change.
- AC12, AC13, AC14 — `EnqueueDocumentRequest` has no per-locale member; `workFor` copies one
  `asked` and one `lists` into every target (`handler.ts:136-148`); `localesHoldingNothing` refuses
  the whole request when any leaves filter exists (`handler.ts:53-78, 166-173`) · change. The
  existing enqueue suites (model 29, handler 31 and six more files) and the conformance test (8)
  pass · invariant.
- AC15 — `retry-after-a-final-failure.int.test.ts` passes with the shared scope only · change for
  the new case, invariant for the existing ones.
- AC16 — `one-run-per-document.int.test.ts` passes (with `multi-target`, `retry-after-a-final-failure`,
  `field-selection`, `partial-into-an-empty-locale`: 5 files, 21 tests, sqlite, built plugin) · invariant.
- AC17 — `README.md:97` says the panel "translates one locale, all of them, or chosen fields";
  `README.md:321-323` documents shared `filters` only; `grep -n locale_scopes README.md` → nothing ·
  change, owner's.
- AC18 — abilities gate the row buttons today; no bar exists · change.
- AC19 — `bun run test`: 315 files passed, 1 skipped (3903 tests passed, 17 skipped);
  `bun run check-types`: clean; `bun run lint`: 0 errors, 189 warnings (the script exits 1 on
  warnings, as on the untouched tree); package build exits 0 · invariant, the baseline is these
  counts.
- AC21, AC24 — `runDraft` and `barState` do not exist · change.
- AC23 — every run mutation's `onSettled` returns `refresh()`
  (`mutations/useQueueDocumentTranslation.ts:44, 55`, `useRunDocumentTranslation.ts:15`,
  `useCancelTranslations.ts:15`); the suite's 4 cases pass; the new case pins behaviour that holds
  now · invariant.
- AC25 — `BulkTranslationDashboard.test.tsx`: 24 cases pass · invariant.
- AC26 — `useDocumentTranslationState.ts` sets no `refetchOnWindowFocus`, and the app default is
  `false` (`CacheClientProvider.factory.ts:23`) · change.
- AC28 — not walked before the change; the same-day stress walk recorded the many start points and
  the row-scoped run controls (audit A1, A3, A4) · change.

### Risk notes

- High risk, as classified above. AC14, AC16 and AC25 guard what must not move: shared-only bodies,
  one run per document, the bulk panel's Cancel.
- `/enqueue` is public: once released, `locale_scopes` and its refusal of the mix cannot change
  without a major release and a `docs/DEPRECATIONS.md` entry. A host on an older plugin that sends
  it silently gets whole runs, since unknown top-level keys are dropped.
- `admitWork` keys on the document only; per-locale scope must not change it (R21).
- `publish_on_translation` is part of the run grouping key, so it stays per request, or one request
  would split into two runs.
- Stored rule names are persisted in run rows: renaming `stale` strands queued runs
  (`Criterion.interface.ts:23`).
- `handler.ts` sits at 78 of 80 statements; moving `localesHoldingNothing` out is what makes room.
- The bulk panel (R25) keeps `EnqueueListRequest` and its shared-scope list request unchanged.
- The synchronous runner gives each locale its own run, so "k of N" and "Retry · N" hold for the
  Jobs runner; the synchronous runner settles within the request.
- A poll that changes the tree can narrow a pick under the editor; a run started in another tab or
  by Rebuild drops the draft (accepted loss, D3).
- An unedited behind row with missing rows or lists without links can show a tree count that
  differs from its "Update · k" (D7).
- A passing poll failure hides the bar's controls until Try again, as today's rows do.
- No new export from `src/index.ts`; the plugin UI and security guidance apply to the bar and the
  route change.
- The dev app holds a real provider key: build before the walk, and never press Translate, Retry,
  Run now, Cancel, Rebuild or Keep during it (AC28).
- Proposed README text, for the owner to apply or rewrite:
  - Line 97: "**Translate one document** — the Translations panel lists every target locale with
    its state (not translated, queued, translating, behind the source, failed). Tick the locales that
    join the run — behind and untranslated ones are ticked for you — and open a locale's field tree
    to narrow what it gets. One bar under the panel's header starts the run and, while it is queued,
    translating or failed, offers Run now, Cancel or Retry for the whole run."
  - After line 323: "`/enqueue` also takes `locale_scopes` (Since v1.0.0): an object keyed by target
    locale, each entry `{ filters?, unlinked_list_answers? }`, so one run gives each locale its own
    scope. A locale with no entry, or with `{}`, is translated whole. Every key must be one of
    `target_lng`. `locale_scopes` cannot be sent with the top-level `filters` or
    `unlinked_list_answers`, nor with `rebuild: true`, and `/enqueue-list` refuses it."

### Open questions

- [non-blocking] A failed run beside a new start: the design keeps checkboxes on the rows outside a
  failed run and lets the bar offer Translate after Retry, while the mockup's failed state draws those
  rows muted with no checkbox. Recommended: the design's — a failed run is settled and blocks no new
  start on the server, and muting would leave a document stuck behind a locale that keeps failing,
  since Cancel does not clear settled runs. Changing it later touches only `runOfferOf` and
  `barStateOf`.
- [non-blocking] A behind row without the staleness ability gets no checkbox, as it has no Update
  button today. Recommended: as designed.
- [non-blocking] Moving the bulk panel's Cancel onto `ReasonedButton` with no change in behaviour,
  although the bulk panel is otherwise out of scope (R25). Recommended: allow; AC25 guards it.
- [non-blocking] The definition's recommended answers, all adopted by the design: Rebuild stays a
  one-locale run outside the ticked set (Q2); the pick is kept while the panel is open and reset when
  a run starts (Q3); editing a pick ticks the row, unticking keeps the pick (Q4); unanswered lists
  disable the bar's button naming the locale (Q5); "Cancel · N" and "Retry · N" count undelivered
  locales (Q6); rows of a live run may open their tree read-only (Q8); the synchronous runner's
  one-run-per-locale is accepted (Q9); the bar keeps the rows' "no news since" rule (Q10); ticking
  a written-by-hand row asks for no extra confirmation (the rest of Q7).
  Recommended: confirm.
- [non-blocking] A background refresh that fails keeps today's rule (the error hides the rows and
  the bar's controls). Recommended: accept; keeping the last answer on screen is a separate change.
- [non-blocking] Accessible names follow the design (decision 10), not the mockup's "Include
  Español" and "More for Español". Recommended: as decided.

- [non-blocking] A written-by-hand row that is ticked but unedited goes in whole ("Whole document · 8
  fields"), while its open tree shows nothing ticked ("0 of 8 fields"), because its default pick is
  `initialSelection` with no verdicts (D3). Recommended: keep as designed; if the owner wants the
  tree to mirror "whole", the default pick of a whole-offered row becomes every leaf, a change in
  `runPlanOf` only.
- [non-blocking] The row's menu (Rebuild, Keep) now shows with the tree closed on every row that
  has an item, an up-to-date row included; before, an up-to-date row offered Rebuild only under its
  open tree (AC10 asks for the menu "with the tree open or closed"). Recommended: keep.
- [non-blocking] The staleness ability gates only a behind row's checkbox; not-translated,
  written-by-hand and translated rows are offered without it, as their Translate buttons were.
  Recommended: as built.

- [non-blocking] Found in review, sharpening the first question above: in the failed state the bar
  offers Retry and, when a row is ticked, Translate. A run started from there becomes the document's
  newest run, so a later Retry reaches the server's `/run` on that newer, delivered run and answers
  "No run found"; the failed locales are then left to Rebuild. Recommended: keep as designed for
  now; a follow-up makes `/run` act on the failed run itself, or the failed bar leaves its rows
  unticked by default.

### Review findings that changed the code

- A start the reads never show as live (the synchronous runner, or a run finishing between polls)
  now also returns the ticks and picks to their defaults once the start succeeds.
- In the failed state, the bar no longer says "Every locale is up to date" beside the failure when
  no other locale can join a run.

### Decisions by the owner

- 2026-12-07 — decided by the owner: a ticked-or-tickable written-by-hand row carries its field
  count in its grey text, as an empty row does ("Whole document · 8 fields") (definition Q7).
- 2026-12-07 — approved by the owner: build as written, including the proposed README text.
