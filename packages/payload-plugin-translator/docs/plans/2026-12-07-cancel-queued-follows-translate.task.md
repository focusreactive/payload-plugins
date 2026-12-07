## Task — "Cancel queued" follows the same flow as the bulk Translate button

Source: 2026-12-07-cancel-queued-follows-translate.source.local.md

Evidence: findings A5 and B6 in `2026-12-07-the-admin-ui-holds-under-stress.task.md`.

Requirements: 2026-12-07-cancel-queued-follows-translate.task.md

Build step: 2026-12-07-cancel-queued-follows-translate.design.md #1

This one contract covers the design's build steps 1 to 6 together; step 6's README text is proposed to the owner, not edited as a side effect.

### Problem Statement

Above a collection's list, the bulk toolbar shows "Cancel queued" next to Translate. Translate acts
on the ticked rows, or, with nothing ticked, asks first whether to take everything the current view
shows and says how many documents that is. "Cancel queued" does neither: one click, with no
confirmation and no count, sends `select_all: true`, and the server stops every queued or running
run in the whole collection — whatever is ticked, whatever the filters say, and whoever started the
runs, as far as the caller's rights reach. It is shown even when nothing is live. The button has to
act on the same documents Translate would act on, say how many runs it stops before it stops them,
and disappear when there is nothing to stop.

### Requirements

- R1 (in) "Cancel queued" picks its documents the way the bulk Translate button does: the ticked
  rows; "select all across pages" means the whole view; nothing ticked opens the step that offers
  the whole view.
- R2 (in) With rows ticked, it cancels only the live (queued or running) runs of the ticked
  documents. When none of the ticked documents has a live run, the button is disabled.
- R3 (in) With nothing ticked, the click opens the same "nothing ticked" step Translate uses, worded
  for cancelling: it names how many runs cancelling the whole view stops, and the request is sent
  only after the user confirms there.
- R4 (in) When no document of the collection has a live run, the button is not shown.
- R5 (in) The button's label carries the count of runs it would stop, for example "Cancel 3
  queued".
- R6 (in) The counts come from reads the admin already makes, as decided under "Where the counts
  come from" below: the page's list read for ticked rows, and the existing collection-status read
  intersected with the view's ids for the whole view. No new server route.
- R7 (in) The whole-view case sends the listed document ids, not `select_all`; the admin stops
  sending `select_all` to the cancel route. The server keeps accepting `select_all` for other
  callers.
- R8 (in) [inferred] rests on: the repo rule that a behaviour change a host sees updates the package README in the same change. The README describes the bulk toolbar's Cancel as acting on the
  ticked rows or the confirmed view; today it says only that `translateInBulk` covers cancelling a
  whole collection.
- R9 (out) Cancelling one locale inside a run; the server cancels per document.
- R10 (out) The document panel's own Cancel.
- R11 (in) [inferred] rests on: the cancel route answering per document. When the server refuses
  some documents (runs another user queued that the caller may not manage), the toolbar says how
  many were not stopped instead of reporting success. The route answers `{ refused: [...] }` per document (`server/features/cancel/handler.ts:96-97`)
  and today's bulk Cancel drops that answer (`HttpTranslationRepository.cancelByCollection` returns `void`).

### Where the counts come from (the open question, answered)

- **One run per document.** `admitWork` (`core/domain/runs/admitWork.ts:18-26`) refuses a second
  run on a document that has one unsettled, so "runs it stops" equals "documents with a live run".
  The counts are counts of documents; the label and the step can say "runs" truthfully.
- **Ticked rows → the page's list read.** Payload's selection is per page: it is rebuilt from the
  page's rows and cleared when the query changes (`@payloadcms/ui/dist/providers/Selection/index.js:50-105, 193-196`).
  So the ticked documents are always among the page's rows, and the dashboard already reads their
  state: `useListTranslationState({ collection, ids: pageIds })` (`BulkTranslationDashboard.tsx:66`),
  the same query key the list status column uses (`TranslationStatusCell.tsx:41`), polled every 20 s
  while a row is live. `liveDocumentsOf(list)` (`entities/translation/model/collectionBatch.ts:11`)
  already yields the page's live documents for Translate's "skipped" list. Count = live ∩ ticked. No
  new read.
- **Whole view and "anything live at all" → the collection-status read.** The page read cannot
  answer either: it covers one page of at most 100 ids (`get-list-state/model.ts:7`), and the view
  and the collection span every page. The server already registers
  `GET {basePath}/collection/:collection_slug` (`server/features/get-collection-status/`): it
  returns every live run in the collection plus recent failures, filtered to the documents the
  caller may read, guarded by the `collection-status` action (capability `translate`, the same one
  `cancel` asks). The admin does not call it today; it is left out of `types/wire/endpoints.ts`
  on purpose ("routes the admin does not call"). It is not deprecated. Using it means adding it to
  `ENDPOINTS`, a repository method and a query — client work only. Whole-view count = live
  documents from that read ∩ the view's ids (`useViewIds`, already fetched when the step opens).
  Shown or hidden = whether that read holds any queued or running entry.
- **Rejected: a new count route.** It would duplicate the collection-status read, which is bounded
  by live rows plus the failure window rather than by the collection's size.

### `select_all` against listed ids (decided here)

- **Its documented reason** (`server/features/cancel/model.ts:10-17`): the admin's list was fetched
  before the click, so a run queued since would survive a sweep made from that list; `select_all`
  lets the server find the live runs at request time.
- **Why it no longer fits:** `select_all` means the whole collection. The server cannot narrow it
  to a view's filters, so it would stop more than the count the step named — the defect A5 reports.
- **Decision:** the whole-view case sends the ids of the view's documents that were counted as live.
  The request stops what the user confirmed, or less if a run settled meanwhile. A run queued after
  the count is not stopped; the user was not told about it, and the button stays visible with its
  new count once the reads refresh. The stale-list risk `select_all` guarded against is accepted
  because the confirmation fixes the scope.
- **Side effect:** the whole-view request then needs only `translate`, not `translateInBulk`
  (`cancel/handler.ts:71`). The toolbar is shown only to callers who may `enqueue-list`
  (`BulkTranslationDashboard.server.tsx:16-22`), so nobody gains a button.

### Codebase map

- `src/client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.tsx` — the toolbar:
  `CancelQueued` (lines 33-54), the `Stage` machine Translate uses (`closed`, `nothing-selected`,
  `selection`, `view`), the page list read (line 66), `useViewIds` (line 68).
- `.../ui/NothingSelected.tsx` — the "nothing ticked" step; worded for Translate today ("Translate
  {collection}", "Continue with all N", "Locales and options are chosen on the next step").
- `.../ui/useViewIds.ts` — every id the view's search and filters match; read only while wanted.
- `src/client/entities/translation/model/collectionBatch.ts` — `liveDocumentsOf`, `batchOf`.
- `src/client/entities/translation/mutations/useCancelCollectionTranslations.ts` and
  `api/HttpTranslationRepository.ts:94-96` (`cancelByCollection`), `model/TranslationRepository.ts:31`
  — the path that sends `select_all`; `cancel()` (line 90) already sends `collection_id` and
  returns `{ refused }`.
- `src/client/entities/translation/queries/` — `translationKeys` (a new collection key belongs under
  `all` so `useRefreshTranslation` reaches it), `polling.ts` (`pollWhileRunning`).
- `src/types/wire/endpoints.ts` — the admin's route table; `collection-status` would be added.
  `src/types/wire/ActionBodies.ts:41-44` — `CancelRequest` keeps both arms.
- `src/server/features/get-collection-status/{handler,route,model}.ts` — the read to reuse.
- `src/server/features/cancel/{model,handler}.ts` — unchanged; `maxDocumentsPerRequest` (default
  500, `settings.ts:68`) caps `collection_id`.
- Tests: `bulk-translation-dashboard/ui/__tests__/BulkTranslationDashboard.test.tsx:181-196`
  pin today's behaviour ("cancels the collection's queued runs" via `cancelByCollection`) and change
  with it; fixtures `InMemoryTranslationRepository.fixture.ts`, `ThrowingTranslationRepository.fixture.ts`
  implement `cancelByCollection`.
- Prior art: findings A5, B6 and question Q2 in `2026-12-07-the-admin-ui-holds-under-stress.task.md`;
  commit 7887b3baf (whole-collection cancel asks `translateInBulk`). No earlier plan for this change.

### External dependencies

- Payload's list selection (`@payloadcms/ui` `SelectionProvider`): the ticked ids are per page and
  cleared on a query change — confirmed in the installed package
  (`node_modules/@payloadcms/ui/dist/providers/Selection/index.js:50-105, 193-196`).

### Non-functional scan

- Performance — relevant: the collection-status read is one more request per list view; it reads
  live rows plus the failure window, not the collection's history. Poll it only while something is
  live, like the list read.
- Security / access — relevant: the count shows runs the caller may read; the cancel may still
  refuse runs others queued (`manageJobs`). The scope narrows from the whole collection to what the
  user ticked or confirmed. No new route.
- Accessibility — relevant: the count goes into the accessible name; a disabled button needs a
  reason a screen reader hears; the step keeps the dialog semantics Translate's has.
- i18n — N/A: the plugin's admin strings are English-only today.
- Observability — N/A: no server change.

### What already exists

- Platform: `aria-disabled` with `aria-describedby` keeps a disabled control focusable with a
  spoken reason; `aria-busy` marks the in-flight state. No new dependency.
- Installed: TanStack Query (`select`, `refetchInterval` as a function of the query state, the
  mutation's `data`), already used by every translation read; Payload's `useSelection`
  (`selectedIDs`, `count`, `selectAll`) and `SelectAllStatus.AllAvailable`, already read by the
  toolbar (`BulkTranslationDashboard.tsx:63, 79`).
- Project: the server's `GET {basePath}/collection/:collection_slug` read
  (`server/features/get-collection-status/`), registered with the translation routes whenever the
  plugin is (`server/features/createTranslationRoutes.ts:81`), so it exists wherever
  `abilities.cancel` is true; `useListTranslationState` and `liveDocumentsOf` for the page's live
  rows; `useViewIds` for the view; `NothingSelected` and `ViewCountError` for the step;
  `useActionError` for the failure line; `plural`; `useCancelDocumentTranslation`, whose mutation
  already returns `CancelResponse`; `useRefreshTranslation` over `translationKeys.all`;
  `POLL_INTERVAL_MS`; `SideDrawer`.
- Verdict: no new dependency and no new server route. New units are those the design names: the
  collection read (method, key, query, the `liveIdsOf` helper, the wire type) and the toolbar's
  `CancelQueued` file. Everything else is a change to an existing unit.

### Decisions

The design `2026-12-07-cancel-queued-follows-translate.design.md` is adopted as written: its
decisions D1 to D5 and build steps 1 to 6 settle placement and abstractions and are not re-argued
here. In short:

1. **D1 — one server-cache read for the collection's live set** (`useCollectionLiveDocuments`,
   keyed `translationKeys.collection(c)` under `translationKeys.all`, `select: liveIdsOf`, polled
   every `POLL_INTERVAL_MS` only while it holds a live document); `liveIdsOf` in
   `entities/translation/model/collectionStatus.ts`, not exported from the barrel. Rejected: the
   predicate in `collectionBatch.ts` (two subjects in one file), an `enabled` flag (always true
   where it mounts).
2. **D2 — Cancel owns its step** in a new `widgets/bulk-translation-dashboard/ui/CancelQueued.tsx`
   with a boolean `open`; one `NothingSelected` takes `words: StepWords`, `count`, `isError`,
   `onRetry` (and `ViewCountError` takes `onRetry`), with `StepWords` in
   `NothingSelected.types.ts`. Rejected: one shared `Stage` machine carrying the action (an
   action test in every branch), a separate Cancel step (two copies of one layout drift).
3. **D3 — one cancel method and one mutation by listed ids:**
   `TranslationRepository.cancel({ collection, ids }: CancelDocumentsRequest)` with
   `ids: readonly [DocumentId, ...DocumentId[]]`, `sendCancel` inlined; `useCancelDocumentTranslation`
   renamed `useCancelTranslations`; `cancelByCollection` and `useCancelCollectionTranslations`
   deleted. Rejected: a second `cancelDocuments` method and mutation beside the first (no existing
   caller, near-copy).
4. **D4 — no optimistic update;** disabled states use `aria-disabled` plus a visually hidden reason
   linked by `aria-describedby`; `Button`'s `:disabled` rules also match `[aria-disabled="true"]`.
5. **D5 — the two intersections are inline in `CancelQueued`** (ticked ∩ page-live, view ∩
   collection-live). Rejected: a shared `liveAmong` or `useCancelScope` (only new callers, one
   module).

Two decisions added here, both within the design's placement:

6. **The collection-status route reads its path from `ENDPOINTS`**, as the list-state, cancel,
   document-state and staleness routes already do (`server/features/get-list-state/route.ts:25-26`).
   Constraint: `types/wire/endpoints.ts` states that a path exists in that file and nowhere else;
   once `collectionStatus` is in the table, the literal `${basePath}/collection/:collection_slug` in
   `get-collection-status/route.ts:23` would be a second spelling. Rejected: leaving the literal —
   `theAdminIsToldWhatRegistered.test.ts` would still pass, but only by the two spellings agreeing
   by hand. The registered path and method do not change.
7. **The step's every-row-ticked variant is decided at render from `useSelection().selectAll`**
   (design D2), and the toolbar's ticked-row path uses `selection.selectedIDs`, which Payload keeps
   to the current page's rows (`@payloadcms/ui/dist/providers/Selection/index.js:50-105`). So the
   ticked case never needs the collection read; only "anything live at all" and the whole view do.

Shape check: fired on `TranslationRepository.cancel` (an implemented interface whose parameter
changes) and on `NothingSelected` (new props). Both were compared in the design (D3: fold vs. a
second method; D2: words object vs. separate heading, lead, tail and confirm props) and are not
re-run here. `TranslationRepository` is implemented only inside this package (the HTTP repository
and two test doubles), so nothing outside the repository breaks.

Written contract: `liveIdsOf` — `pending` and `running` are live, `completed`, `failed` and
`abandoned` are not, and a document with several live locale rows counts once. Its signature
cannot say this; a unit test states it.

Escalate: no — the design covers every step.

Risk: high. The change touches a shared interface (`TranslationRepository`, three implementations
and the document panel's cancel), adds a polled read to every list view where cancelling is
possible, and narrows what a destructive action stops. The document panel's cancel and Translate's
nothing-ticked path must keep their behaviour.

### Acceptance Criteria

All component cases live in
`src/client/widgets/bulk-translation-dashboard/ui/__tests__/BulkTranslationDashboard.test.tsx`
unless stated; "the toolbar" is `BulkTranslationDashboard` rendered over the in-memory repository.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2, R5 | Given 3 ticked rows of which 2 have a live run, the button reads "Cancel 2 queued"; clicking sends `cancel({ collection: "pages", ids })` with exactly those 2 ids and opens no step. | component test, a spy on the repository's `cancel` | the case runs and passes |
| AC2 | R2 | Given ticked rows none of which is live while another document of the collection is live, the button is shown with `aria-disabled="true"`, an accessible description "None of the ticked documents has a queued or running run.", and a click sends nothing. | component test | the case runs and passes |
| AC3 | R1, R3, R6 | Given nothing ticked, 4 of the view's documents live and the collection read holding 6 live (2 outside the view), the button "Cancel queued" has `aria-haspopup="dialog"`; the click opens a dialog labelled by its heading that names 4 runs; nothing is sent until "Stop 4 runs" is pressed; pressing it sends those 4 ids and closes the dialog. | component test, `getByRole("dialog", { name })` and a spy on `cancel` | the case runs and passes |
| AC4 | R1 | Given every row ticked across pages (`SelectAllStatus.AllAvailable`), the click opens the same whole-view step, its lead says every row is ticked, the "Pick them in the list" way is absent, and confirming sends the view's live ids. | component test | the case runs and passes |
| AC5 | R4 | Given the collection read holds no `pending` or `running` entry, no Cancel button is in the toolbar; after a run is queued and the reads refresh, it appears. | component test | the case runs and passes |
| AC6 | R7 | No admin code sends `select_all` to the cancel route; `cancelByCollection` and `useCancelCollectionTranslations` are gone from the client; the HTTP repository's cancel body is `{ collection_slug, collection_id: [...] }` with no `select_all` key. | `grep -rn -e select_all -e cancelByCollection -e useCancelCollectionTranslations src/client --exclude-dir=__tests__`; a case in `entities/translation/__tests__/HttpTranslationRepository.test.ts`; `bun run check-types` | grep prints nothing; the case passes; no type error |
| AC7 | R11 | Given the server answers `{ refused: ["2"] }`, the toolbar shows a `role="status"` line "1 document not stopped: you may not cancel runs another user queued." and no success message. | component test, the repository's `cancel` stubbed to answer `{ refused: ["2"] }` | the case runs and passes |
| AC8 | R3 | Given the collection read or the view ids fail while the step is open, the step shows the error with "Try again" and offers no confirm button; given the cancel request itself fails, a `role="alert"` line shows the server's message and the label keeps its count. | component tests (a rejecting read; a rejecting `cancel`) | the cases run and pass |
| AC9 | R6 | `ENDPOINTS.collectionStatus` names the registered route, the server route reads its path from it, and no new server route is registered. | `src/server/modules/plugin-config/__tests__/theAdminIsToldWhatRegistered.test.ts` with `"collectionStatus"` added to `ACTIONS`; `src/server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts` unchanged; `grep -n "/collection/" src/server/features/get-collection-status/route.ts` | both tests pass; the grep prints nothing |
| AC10 | R4, R6 | `liveIdsOf` counts `pending` and `running` only, one entry per document; `getCollectionStatus` answers the same live set on the in-memory and the HTTP repository. | a unit test beside `model/collectionStatus.ts`; a case in `entities/translation/__tests__/TranslationRepository.contract.ts`, run by both repository suites | the cases run and pass |
| AC11 | — | The document panel's cancel keeps its behaviour after the call-shape change: the run for a locale is cancelled and the panel's cancel cases stay green. | `src/client/widgets/translate-document/ui/__tests__/TranslateDocument.test.tsx` (cases at lines 281 and 332) and the repository contract's "cancels a run on every locale it covered" | the cases pass |
| AC12 | R1 | Translate's nothing-ticked step keeps its words and behaviour after `NothingSelected` takes words: "Translate pages", "Continue with all N", the view-count error with Try again. | the existing nothing-ticked cases in `BulkTranslationDashboard.test.tsx`, unchanged | the cases pass |
| AC13 | R8 | README text describing the bulk Cancel's scope is proposed to the owner, and the owner applies or rewrites it in this change. | owner review of the proposed text (Risk notes) | the owner has applied or explicitly declined it |
| AC14 | R1, R3 | In `apps/dev`, on a collection with queued runs, the toolbar shows the count with rows ticked, and with nothing ticked the step opens and names the view's count — walked without pressing any confirm or Cancel that sends a request. | manual walk in the dev app, built plugin, seed admin user | both observed; no cancel request sent |
| AC15 | — | The package stays green. | in the package: `bun run test`, `bun run check-types`, `bun run lint` | all tests pass; no type error; 0 lint errors and no new warning in a changed file |

### Pre-flight

Run against the tree before any change (2026-12-07):

- AC1–AC5, AC7, AC8 — the toolbar's only cancel case sends `cancelByCollection("pages")` on one
  click with no count (`BulkTranslationDashboard.test.tsx:189-196`); the label is the constant
  "Cancel queued" (`BulkTranslationDashboard.tsx:50`), there is no step, no collection read and no
  refusal handling (`cancelByCollection` returns `void`) · change.
- AC6 — the grep prints 4 lines (`HttpTranslationRepository.ts:94, 95`,
  `useCancelCollectionTranslations.ts:15`, `TranslationRepository.ts:31`) · change.
- AC9 — `grep -c collectionStatus src/types/wire/endpoints.ts` → 0; `route.ts:23` holds the literal
  path · change. `everyRegisteredRouteIsGuarded.test.ts` passes now · invariant.
- AC10 — `model/collectionStatus.ts` and `getCollectionStatus` do not exist · change.
- AC11 — `TranslateDocument.test.tsx`: 40 passed, the two cancel cases among them; the contract
  case passes in both repository suites · invariant.
- AC12 — `BulkTranslationDashboard.test.tsx`: 14 cases, all passing, the nothing-ticked ones
  among them · invariant.
- AC13 — README line 98 says the dashboard "translates the selected documents, or everything the
  view shows"; nothing describes Cancel's scope; line 263 describes the server's `select_all` arm,
  which stays true · change, owner's.
- AC14 — not run before the change; the same-day stress walk recorded the one-click collection-wide
  cancel (A5) and the button shown with nothing live (B6) · change.
- AC15 — `bun run test`: 314 files passed, 1 skipped (3885 tests passed, 16 skipped);
  `bun run check-types`: clean; `bun run lint`: 0 errors, 189 warnings (the script exits 1 on
  warnings, as it does on the untouched tree) · invariant, the baseline is these counts.

### Risk notes

- High risk, as classified above: the repository interface changes for three implementations and
  the document panel's mutation is renamed; AC11 and AC12 guard the two existing behaviours.
- `CancelRequest` and the server's `select_all` stay: they are public HTTP contract documented in
  the README (line 263, line 325). Only the admin stops using `select_all`. The stub world's
  `select_all` branch (`__tests__/stub-world/http/actions.ts:71`) stays for the same reason.
- `server/features/cancel/model.ts:10-17` says `select_all` "is how the admin says" everything
  queued; after this change the admin no longer does. See open question 6.
- The collection read returns at most 500 run rows (`server/modules/runs/RunRecord.store.ts:22`),
  per locale, so above roughly 500 ÷ locales-per-run live documents the step's count is a lower
  bound; the button stays with the remainder.
- A run queued after the step counted is not stopped by that confirmation; the button stays with
  its new count once the reads refresh.
- The count includes runs the caller may read but not manage; AC7 reports the refused ones.
- One more request per list view for callers who may cancel, polled only while something is live.
- The dev app runs against the built plugin and holds a real provider key: build before the walk,
  and never press a confirm, Cancel, Translate, Update or Rebuild during it.
- Proposed README text, for the owner to apply or rewrite (line 98, after the Translate bullet):
  "The bulk toolbar's Cancel stops the queued or running runs of the ticked documents. With nothing
  ticked, it first names how many runs the current view holds and stops them only after you
  confirm. A locale already being translated finishes." The `translateInBulk` row (line 263)
  describes the server route and stays true; no edit proposed there.

- Built: the shared step leaves out its confirm button while the count has failed, for
  Translate as for Cancel; Translate used to show it disabled at "Continue with all 0".
- Built: the whole-view step is its own component, `CancelViewStep.tsx`, and reads the view's
  ids itself, so they are fetched only while the step is open.
- Found in review and fixed: the open step stayed mounted only while something was live, so when
  every run settled before the confirm the dialog vanished and reopened by itself on the next
  queued run; the step now stays open and says nothing is queued. Translate's step had lost the
  collection name while counting ("Counting pages"); the words now carry it.
- Built: notes the change made untrue or that only restated the code were removed or rewritten
  in the files it touched — the route table's docblock, the collection-status route's, the
  `select_all` note on the cancel schema. Translate's `Stage` value `"view"` became
  `"whole-view"` so the name says what its deleted note said; behaviour is unchanged.

### Open questions

- [non-blocking] R5 with nothing ticked: the owner's decision says the label carries the count;
  the design gives a count only when it is the count the click acts on (ticked rows), and with
  nothing ticked or every row ticked the label reads "Cancel queued" and the step names the count.
  Recommended: accept — a collection-wide count in the label names runs the click will not stop,
  the defect this task removes. Changing it stays inside `CancelQueued`.
- [non-blocking] The label word: "Cancel N queued" also stops the queued locales of a running run.
  Recommended: keep "Cancel N queued"; the step says "queued or running" and that a locale already
  being translated finishes.
- [non-blocking] Over 500 live run rows the step's count is a lower bound. Recommended: accept,
  with no "at least" wording, since the read gives no truncation signal; the button stays for the
  remainder.
- [non-blocking] A host that lowered `maxDocumentsPerRequest` below the live count gets a 400.
  Recommended: show the server's message through the alert; do not split requests.
- [non-blocking] Freshness while idle: with nothing live the collection read stops polling, so a
  run another user queues appears on a refresh, a window focus or this user's own enqueue.
  Recommended: accept.
- [non-blocking] `server/features/cancel/model.ts:10-17` explains `select_all` as the admin's way
  to sweep a collection; after this change that sentence is false. Recommended: reword it in this
  change to name "a caller" and keep the reason (prose only; no behaviour or schema change).
  Applied as recommended.
- [non-blocking] AC14 is not verified: the dev database held no queued or running run, so the
  walk saw only the idle case — the collection-status read is made from the list view, answers
  no live entry, and no Cancel button is shown. The count with rows ticked and the whole-view
  step were not seen in the dev app. Recommended: walk them once a run is queued there by hand,
  or accept the component tests (AC1, AC3, AC4) as their evidence and drop AC14's busy half.

### Decisions by the owner

- 2026-12-07 — decided by the owner: with rows ticked, Cancel acts only on the ticked documents'
  live runs, and is disabled when none of them has one.
- 2026-12-07 — decided by the owner: with nothing ticked, the "nothing ticked" step asks to cancel
  for the whole view and names how many runs it stops; the request goes only after that.
- 2026-12-07 — decided by the owner: the button is hidden when nothing in the collection is live,
  and its label carries the count.
- 2026-12-07 — approved by the owner: build as written, including the proposed README text.
