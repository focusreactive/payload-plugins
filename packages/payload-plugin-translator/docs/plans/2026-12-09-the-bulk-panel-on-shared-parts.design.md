## Architecture Design — the collection bulk panel on the shared parts

### The ask (ground truth)

The collection bulk-translation panel is rebuilt on task A's shared parts. Documents are picked in Payload's own list and flow one way into a per-collection selection repository kept in sessionStorage. The panel is non-modal and tucks half off the right edge. It offers the document panel's answers and words for blocks that don't match the original, and a rebuild behind Translate's split arrow, confirmed in the shared dialog over the panel. It shows a per-document count of unmatched lists from the list-state read, and uses collection labels instead of slugs. Two bugs are fixed: an id shown for an empty title, and Run now racing the scheduler into a false "No run found".

Constraints:
- **Client layers:** `app > widgets > features > entities > shared`, pinned by `layersHold.test.ts`.
- **Design rules** (`designRulesHold.test.ts`):
  - only `SideDrawer.tsx` and `ConfirmDialog/useDialogKeys.ts` add a `keydown` listener;
  - only `SideDrawer.tsx` and `ConfirmDialog.tsx` call `createPortal`;
  - `ConfirmDialog` imports only React and the parts it is built on;
  - `type="radio"` appears only in `ChoiceGroup`.
- **No new part is drawn** in `shared/ui` (R17).
- **Files:** one component or hook per file; types in `*.types.ts`; 80 statements and 8 functions per file.
- **Wire changes are additive** (CT1).
- **Owner's decisions S1–S10 (2026-12-08)** stand and are not reopened.

Requirements: 2026-12-09-the-bulk-panel-on-shared-parts.task.md

Seam trace: 2026-12-09-the-bulk-panel-on-shared-parts.seam-trace.md. This revision answers that report.
- **Findings 1, 2, 3 and 5** reopened D2 and D9. Both went back through three candidates and an adjudication, and are decided again below.
- **Findings 4, 6 and 7** are recorded as build notes on D2, D4 and D1.
- **Round 2** of the seam trace reopened D9 (round-2 Findings 1 and 6). The owner decided it (2026-12-09): the run route decides from the run's stored state after the runner answers. Round-2 Findings 2–5 are build notes on D2 and D1. Below, a bare "Finding N" is round 1; round 2 is always named "round-2 Finding N".

**Vectors:** structure + ui-state + contract (leading: ui-state)
- **ui-state** leads, because the ask is about where each value lives on the client: the selection, panel mode, Into, the answer, titles and counts. Every screen has a slow, failed and partial state.
- **contract** covers the list-state field, the enqueue answer set, the run route's answers, and Payload's REST `find` as a foreign source.
- **structure** is always loaded: two new entities, a mode on the shared drawer, and a computation moving out of a sibling feature.

Stack packs:
- **headless-cms:** HC2 and HC6 refine CT3 and CT6, so they bind.
- **nextjs:** NX1 and NX5 refine vectors that are not loaded, so they are advisory.

NFR dispositions:

- **Failure and consistency — decided.**
  - Nothing is shown as done before its store or the server confirms.
  - A failed list-state read opens the panel with stored titles and a failure line (AC24).
  - Unavailable storage falls back to memory with a line; corrupt storage reads as empty (AC25).
  - A failed enqueue keeps the selection (UI6).
- **Security — decided.**
  - The list-state read keeps the `visibleIds` filter.
  - The unmatched count reads content as the caller, at the latest version.
  - The gate stays `collection-status`, which asks the same capability as `document-status` (D4).
  - Selection keys carry the user id, and other users' keys are swept from the tab.
- **Migration and rollout — N/A for stored data.** sessionStorage is new and per tab. Queued run rows can now hold `unlinked_lists: "replace"`; their rollback is stated in D5.
- **Contract versioning — decided.** The list-state flag and field are optional and additive. `replace` is a new enum member; `rebuild` stays accepted (D5).
- **Performance — decided.**
  - The page read is unchanged: O(1) queries per page.
  - The unmatched count is computed only for ids asked with the flag: at most 100 ids per request and (1 + L) extra reads, where L is the number of target locales holding content.
  - The panel asks for counts only while the selection fits one enqueue.
  - "Select all" is one request, bounded by the enqueue limit.
- **Accessibility — decided.**
  - The panel is a non-modal dialog and is `inert` while tucked.
  - "Show · N selected" is a full-cover button.
  - The toggle carries `aria-expanded`.
  - Targets are 32px through `IconButton`.
  - The "Selected" mark is a word plus an icon, not colour alone.

Triggering trace (R16): replayed under Vector gates.

### Decision points

- D1 [load-bearing] The selection repository: interface, keys (collection, user), entity placement, how React Query fronts sessionStorage, the mutation scope, corrupt or unavailable storage, the titles stored (axis: state-kind + abstractions · reversible)
- D2 [load-bearing] The one-way sync from Payload's list selection. It decides:
  - how an untick is told from Payload's reset, and where the effect lives;
  - how "Select all (N)" freezes the list's own set through a server read: what the freeze is keyed to, and what withdraws it;
  - where the widget is off;
  - that nothing is fed back into the list.

  (axis: sync-lifetime + contract-shape · reversible · revised after the seam trace)
- D3 [load-bearing] The non-modal tucking panel as a mode of `SideDrawer`: backdrop, aria, focus, outside pointer and focus detection, inert, "Show · N selected", Escape, the dialog while tucked, the toolbar toggle (axis: screen-states + placement · reversible)
- D4 [load-bearing] The list-state unmatched count: which ids, wire shape, access gate, cost bound and chunking, where the shared computation lives (axis: contract-shape + versioning-compat · reversible)
- D5 [load-bearing] The enqueue answer set for blocks that don't match in a batch, and what happens to the old `rebuild` spelling (axis: versioning-compat + contract-shape · reversible)
- D6 [load-bearing] The collection run bar and Translate split with rebuild: compose versus generalise `features/run-bar`, who owns the dialog, one line with Help, the footer, the pairs count, the enqueue bound, clearing queued documents (axis: placement + mutation-feedback · reversible)
- D7 [minor] Labels resolved in `.server.tsx` and passed as strings; "documents" as the fallback (axis: placement · reversible)
- D8 [minor] Titles: stored at tick time; a default-locale read when empty; "Untitled · id" last (axis: state-kind · reversible)
- D9 [minor] Run now racing the scheduler (R16), and Retry on a run whose job is gone: what the server answers (axis: failure-backpressure + contract-shape · reversible · revised after both seam traces; decided by the owner 2026-12-09)
- D10 [minor] The "selected" mark in `TranslationStatusCell`, read from the selection entity (axis: placement · reversible)

No decision is irreversible. D5 has a stated cost on rollback.

### How it lands on the system

Paths are relative to `packages/payload-plugin-translator/src/`.

**Reuse**
- Shared parts: `client/shared/ui/{SideDrawer,ConfirmDialog,SplitButton,TranslateButton,IconButton,ChoiceGroup,InfoPopover,ReasonedButton,Checkbox}`.
- `client/features/run-bar/ui/BarLine.tsx`, which gets exported from the feature barrel.
- From `client/entities/translation`: `unmatchedBlockWords.ts`, `rebuildConsequences.ts`, `ui/{UnmatchedTag,BlockExample}`, `collectionBatch.ts` (`batchOf`, `liveDocumentsOf`, `collectionEnqueue`), `HttpTranslationRepository.getListState`.
- `client/shared/lib/payload/hooks/{useListView,usePayloadRequest}.ts`.
- `server/features/_lib/stateReads.ts`.
- `server/shared/payload/{enforcedAtTheRead,worldOfCollection}.ts` (`latestOf`).
- `DataReconciler`.

**New**
- `client/entities/bulk-selection/`: the selection repository (D1).
- `client/entities/collection-documents/`: the list's matching documents, read through the plugin's view route, and titles over Payload REST (D2, D8).
- `server/features/get-view-documents/`: the list's own read, on the server (D2).
- A `side` variant of `SideDrawer` (D3).
- The `unmatched` flag on list-state (D4).
- `replace` in `unlinked_lists` (D5).
- `CollectionRunBar` in the bulk widget (D6).

**Delete**
- `client/shared/api/findMatchingIds.ts` and its test.
- `client/shared/ui/Confirm/`, which loses its last caller.
- Bulk widget files: `NothingSelected.tsx`, `NothingSelected.types.ts`, `PanelActions.tsx`, `UnlinkedSection.tsx`, `batchOptions.ts`.
- The ticks for "Only what is behind" and rebuild in `IntoSection.tsx`.

**Facts read in the installed code that shape the design**

- **The list reads on the server with things REST cannot apply** (added after the seam trace).
  - The list's read applies `admin.baseFilter ?? admin.baseListFilter`, `draft: true` and `fallbackLocale: false` (`@payloadcms/next/dist/views/List/index.js:115-125, 196-212`). The base filter runs only on the server.
  - `payload/shared` exports `mergeListSearchAndWhere` and `combineWhereConstraints`.
- **`beforeListTable` renders in more than the collection list.**
  - It renders in the collection list, the trash view (`CollectionTrash/index.js:7-12`) and the relationship "choose" drawer (`List/handleServerFunction.js:92-126`).
  - The drawer can be detected only on the client, through `useListDrawerContext().isInDrawer`. Trash can be detected on the server, from `params.segments[2] === "trash"`.
- **`useSelection()` exposes `totalDocs`, current in the same commit** (`Selection/index.js:41, 207`). `count` lags one commit (`:180-192`).
- **A run's state is read across its rows.**
  - A newest run is `queued` when any row is pending, even beside a failed row (`server/modules/runs/runStateOf.ts:99-105`).
  - Run now is offered only on `queued` (`LiveControls.tsx:29`), and Retry only on `failed`. Both send the same request (`useRunCommands.ts:67-68`).

- **One shared query cache.** `CacheProvider` makes one `QueryClient` per mount (`client/app/cache/CacheProvider.tsx:39`). It is mounted once, as the admin provider (`plugin.ts:337-347`), and no widget mounts its own. So the bulk widget and every `TranslationStatusCell` share one query cache. No cross-mount notifier is needed.
- **The URL can't hold our state.** Payload's `ListQueryProvider.refineListData` rebuilds the whole search string from its own query and calls `router.replace` on every page, search, filter or sort change (`@payloadcms/ui/dist/providers/ListQuery/index.js:67-79`). A plugin URL parameter does not survive, so UI2 has no URL to use for panel state.
- **Payload resets the selection on `query` identity.**
  - `SelectionProvider` clears `selectAll` and its map in an effect whose only dependency is `query` (`providers/Selection/index.js:193-196`).
  - `refineListData` calls `setQuery(newQuery)` with a new object even when the URL search does not change (`ListQuery/index.js:73-79`).
  - So a reset follows every new `query` object, including one whose content equals the last. A rule comparing serialised queries reads such a reset as unticks.
  - The provider is an ancestor of the widget, so in the commit where `query` changes, the widget's effect runs first and still sees the old ticks. The reset lands one commit later.
  - `toggleAll(false)` after "Select all" empties the map with `query` unchanged (`Selection/index.js:78-82`).
- **Plugin popovers render outside the panel's DOM.** `InfoPopover` (`InfoPopover.tsx:49`) and `MoreMenu` (`MoreMenu.tsx:48`) portal their content to `body`; `SplitButton`'s menu is a `MoreMenu`. A DOM-containment test would count a click on "Rebuild from the source…" or inside the Help as outside the panel.
- **The two status gates ask the same thing.** `collection-status` and `document-status` both ask the host's guard for the `translate` capability (`server/shared/access/capabilities.ts:28-29`).
- **The document panel reads the latest version.** `fetchDocumentLocale` reads with `enforcedAtTheRead(user)` and `latestOf(...)` (`server/shared/payload/documentLocale.ts:25-33`). A batch read without `latestOf` would count unmatched lists on a different version than the document panel.
- **Batch `rebuild` is not "replace".** `unlinked_lists: "rebuild"` rebuilds the whole document when any unmatched list exists (`DataReconciler.stage.ts:22-25`). A list's own `replace` answer mirrors only that list (`ReconcileWalk.ts:74-77`).
- **The list policy is stored per run.** On read, anything the schema refuses falls back to the default policy (`server/modules/runs/storedLists.ts:20-24`).
- **`rebuild: true` stands alone.** `rebuildStandsAlone` refuses any `unlinked_lists` sent beside `rebuild: true` (`server/features/enqueue-translation/model.ts:49-70`). `collectionEnqueue` already sends `{ rebuild: true }` by itself (`collectionBatch.ts:53`).
- **Batch size limits.**
  - A list enqueue is refused above `maxDocumentsPerRequest`, default 500 (`settings.ts:68`); the admin client does not know this value today.
  - A body may declare at most 64 KB.
- **The enqueue answer names who was left out.** It carries `refused?` and `busy?` id lists (`types/wire/ActionBodies.ts:41-47`).
- **List rows carry no drift.** `ListLocaleState` has `content: empty | filled{translatedAt}` and `run` (`types/wire/ListTranslationState.ts:4-9`). The list wire cannot tell how many pairs are behind.
- **Rendered on the server first.** The widget is rendered by a server component (`BulkTranslationDashboard.server.tsx`), and the cell is server-rendered too. sessionStorage is absent there.
- **Package state.** The version is `1.0.0-next.20`. `unlinked_lists` is not documented in `README.md`; only `unlinked_list_answers` is (line 325).

### The design

**Abstractions**

- **`client/entities/bulk-selection/`**
  - Contract: `model/BulkSelectionRepository.interface.ts`, synchronous:
    - `read(collection) → readonly SelectionEntry[]`
    - `add(collection, entries) → readonly SelectionEntry[]`: union by id, keeps an existing entry, keeps insertion order
    - `remove(collection, ids) → readonly SelectionEntry[]`
    - `clear(collection) → readonly SelectionEntry[]`
    - `readonly persisted: boolean`
  - `model/SelectionEntry.types.ts`: `{ id: DocumentId; title: string | null }`, where `null` means the title was empty in the list's locale at tick time.
  - Implementations:
    - `api/SessionStorageBulkSelectionRepository.ts`, built with the user id. Key `translator.bulk-selection.v1:<userId>:<collection>`. Every method is one synchronous read-modify-write. Reads are parsed with zod: corrupt data reads as `[]` and the key is removed.
    - Storage that is unusable on first touch (a security error, or a probe write that throws) gives an in-memory backing for the instance's life, with `persisted: false`.
    - A quota error on a write rejects that write and leaves the stored list unchanged.
    - The first read sweeps `v1` keys that belong to other user ids.
    - The constructor touches no storage, so the provider renders on the server.
  - `__tests__/InMemoryBulkSelectionRepository.fixture.ts`, plus `__tests__/BulkSelectionRepository.contract.ts` run against both implementations.
  - Context: `api/BulkSelectionContext.tsx` provides `{ repository, userId }` and throws outside its provider.
  - Read: `queries/useBulkSelection.ts`, keyed `bulkSelectionKeys.of(userId, collection)`, `staleTime: Infinity`, runs only in the browser. `queries/useSelectedIds.ts` selects a `Set`.
  - Writes: `mutations/useBulkSelectionWrites.ts`, with `scope: { id: bulkSelectionKeys.scope(userId, collection) }`. `onSuccess` writes the list the repository returned into the cache. Nothing is optimistic.
  - Invariant: storage is the only owner. The query cache holds only what storage returned.
  - Callers: the bulk widget (sync, panel, toolbar count) and the status column cell, both existing modules (ST1, S2).
- **`client/entities/collection-documents/`**
  - Contract: `model/CollectionDocumentsRepository.interface.ts`:
    - `matching({ collection, query: ViewDocumentsQuery, signal? }) → ViewDocuments`, read through the plugin's `POST view-documents/:slug` (D2).
    - `titles({ collection, ids, locale, titleField }) → ReadonlyMap<DocumentId, string | null>`, read through Payload REST `find` with `draft=true` and `fallback-locale=none`.
  - `api/HttpCollectionDocumentsRepository.ts` is built with two named request functions, `{ plugin, payloadRest }`.
    - Answers are parsed with zod at this edge.
    - An id becomes a string, and a title that is not a non-empty string becomes `null` (CT2, CT3).
  - Context, fixture and contract mirror the translation entity.
  - Callers: `useViewIds` (existing, `CancelViewStep`), the freeze and "Add all N the list shows" (D2), and the default-locale title read (D8) (ST1).
- **`shared/ui/SideDrawer`** gains a discriminated `variant` in `SideDrawer.types.ts`:
  - `{ variant?: "modal" }`, today's drawer, unchanged;
  - `{ variant: "side"; tucked; onTuck; onRestore; restoreLabel; keepOpenFor: RefObject<HTMLElement | null> }`.
  - The pointer and focus listeners live in a sibling `SideDrawer/useTuckOnOutside.ts`. Escape stays in `SideDrawer.tsx`, so the keydown rule is untouched.
  - No new part (R17).
- **Wire, core and server**
  - `types/wire/ViewDocuments.ts`:
    - `ViewDocumentsQuery { where?, search?, sort?, page?, limit?, locale }`;
    - `ViewDocuments { total, docs: { id, title | null }[] | null }`.
  - The route lives in `server/features/get-view-documents/` (D2).
  - `types/wire/ListTranslationState.ts`: `ListLocaleState.unmatchedLists?: number`.
  - `core/domain/row-pairing/listPolicy.ts` and `types/wire/ActionBodies.ts`: `unlinked_lists` becomes `skip | append | replace | rebuild`.
  - `server/features/_lib/localeRows.ts`: `localeRowsOf`, moved unchanged from `get-document-state`, with two callers.
- **Words**
  - `entities/translation/model/unmatchedBlockWords.ts` gains `KEEP_LABEL` ("Keep them as they are") and a batch consequence function over `(answer, pagesWithSuchLists, pickedPages, original)`. The per-list `consequenceOf` needs row counts that the list wire does not carry.
  - `entities/translation/model/rebuildConsequences.ts` replaces the old bulk `rebuildConsequences` with the batch rebuild dialog's words. Rebuild words keep one home.
- **Bulk widget, concrete code with no new seam**
  - `ui/useFollowListSelection.ts` and `model/tickChanges.ts` (D2)
  - `ui/CollectionRunBar.tsx` (D6)
  - `ui/UnmatchedAnswersSection.tsx`
  - `model/collectionWords.ts` (D7)
  - `ui/useDisplayTitles.ts` (D8)

**Dependency direction**

All edges point down and there are no cycles.
- `app/cache/CacheProvider` → `entities/{translation,bulk-selection,collection-documents}` (providers), `shared/*`; it reads the user through `@payloadcms/ui` `useAuth`.
- `widgets/bulk-translation-dashboard` → `features/run-bar` (`BarLine`), `entities/{translation,bulk-selection,collection-documents}`, `shared/ui/*`, `@payloadcms/ui` (`useSelection`, `useListQuery`).
- `widgets/translation-status-column` → `entities/bulk-selection`, `entities/translation`.
- `entities/bulk-selection` and `entities/collection-documents` → `types/wire` and `shared/api` (types only). Neither imports the other; the widget maps one shape onto the other.
- `server/features/get-list-state` and `server/features/get-document-state` → `server/features/_lib` (`localeRowsOf`) → `core/translation-pipeline` (`DataReconciler`). `core` imports nothing from `server`.

**Placement**

| Responsibility | Layer → file(s) |
|---|---|
| Selection storage and its contract | entity `bulk-selection/{model,api,queries,mutations,__tests__}` |
| User id and repository construction | app `app/cache/CacheProvider.tsx` |
| Matching documents with titles; titles by ids | entity `collection-documents/{model,api,__tests__}` |
| One-way tick sync | widget `bulk-translation-dashboard/ui/useFollowListSelection.ts` + `model/tickChanges.ts` |
| The freeze ("Select all", "Add all N") | widget `model/freezeEdge.ts` + `ui/useFreezeView.ts` |
| The list's own read of a view | `server/features/get-view-documents/{route,handler,model,index}.ts`; `types/wire/ViewDocuments.ts` |
| Where the widget is off | `BulkTranslationDashboard.server.tsx` (trash) + `BulkTranslationDashboard.tsx` shell (drawer) → `ui/BulkPanelHost.tsx` |
| Panel mode (closed, open, tucked) | widget `BulkTranslationDashboard.tsx` component state |
| Non-modal tucking | shared `SideDrawer/{SideDrawer.tsx,SideDrawer.types.ts,useTuckOnOutside.ts,styles.module.scss}` |
| Selection read in chunks with counts | entity `translation/queries/useSelectionListState.ts`; `HttpTranslationRepository.getListState` gains `unmatched` |
| Run bar, split, rebuild dialog | widget `ui/CollectionRunBar.tsx` |
| Answers for blocks that don't match | widget `ui/UnmatchedAnswersSection.tsx` over `ChoiceGroup`, `UnmatchedTag`, `InfoPopover`, `BlockExample` |
| Enqueue body (answer → wire) | entity `translation/model/collectionBatch.ts` |
| Labels | widget `.server.tsx` (strings) + `model/collectionWords.ts` |
| Display titles | widget `ui/useDisplayTitles.ts` over `collection-documents` |
| "Selected" mark | widget `translation-status-column/ui/TranslationStatusCell.tsx` |
| Unmatched count on the server | `server/features/get-list-state/{model.ts,handler.ts,unmatchedCounts.ts}`; `server/features/_lib/localeRows.ts` |
| Run-level `replace` | `core/domain/row-pairing/listPolicy.ts`, `core/translation-pipeline/stages/data-reconciler/ReconcileWalk.ts` |
| Run now race and the dead run | `server/features/run-translation/handler.ts` |
| Enqueue limit known to the admin | `types/wire/TranslateKitConfig.ts` (`maxDocumentsPerRequest`), filled in `plugin.ts` |

**Data flow and ownership**

- **Selection** (ids + titles per user and collection): owned by sessionStorage, through the repository. The query cache is its read view, written only from what a confirmed write returned.
- **Payload's ticks:** owned by Payload. They are read only and never written: no `setSelection`, no `toggleAll`.
- **Panel mode:** widget component state.
- **Into (ticked locales) and the chosen answer:** widget component state, lost on close as today.
- **Selection rows' translation state and unmatched counts:** server cache (`useSelectionListState`), never copied (UI1).
- **The page's state for the column:** server cache, unchanged (`useListTranslationState`).
- **Derived on render (UI4):**
  - "k selected — h on this page";
  - documents to queue: the selection minus live runs minus documents the read no longer returns;
  - pairs: documents to queue × ticked locales;
  - "x of n picked pages have such blocks": documents with a count above zero in any ticked locale;
  - the per-document tag count: the largest count over ticked locales;
  - display titles;
  - whether Translate is operable and its reason.

**ui-state**

State kinds:
- selection: client store (sessionStorage), per tab;
- panel mode, Into, answer: component state, because the URL cannot hold them (Payload rewrites the search on every list change, and the rebuild question must not survive a reload);
- the matching documents read at the freeze: a one-shot server read, written into the selection as a snapshot (S4); the freeze's progress is mutation state, never stored;
- list state and counts: server cache;
- fallback titles: server cache.

Screens and their states (UI3):

**Toolbar** (left edge)
- "Translate" until the first selection read settles, then "Translate · N".
- `aria-expanded` is true when the panel is open or tucked.
- Closed → open; tucked → restored; open → closed.

**Panel**

Mode:
- closed;
- open;
- tucked: content `inert`, one full-cover "Show · N selected";
- open with the rebuild dialog: the panel can't tuck, so the list can't be reached.

Selection read (sessionStorage):
- pending, for the first frame: Documents is empty and the bar draws nothing;
- not persisted: one quiet line, "The selection is kept only until this page reloads";
- write refused (quota): a line, and the selection is unchanged.

Documents:
- empty: one sentence, then "Add all N the list shows";
- with a selection: "Add all N the list shows", "Clear selection", "k selected — h on this page", then rows with a "this page" pill and a remove `IconButton`.

Freeze ("Select all" or "Add all"). Every line is derived from the freeze mutations (D2):
- adding: "Adding…";
- withdrawn by the editor's untick before the answer: no line, nothing added;
- failed: "Couldn't add all N — the K on this page were added", retried through "Add all N the list shows";
- refused above the enqueue limit, before any request (from `totalDocs`) or by the server (`docs: null`): "N documents match; a translation takes at most M at a time — narrow the filter". The page's ticks are still added;
- drift: "Added K — the list showed N; it has changed since";
- grouped list: "Add all N" is not operable, with "Ungroup the list to add all".

Where the widget is off: in the trash view and in a relationship field's "choose" drawer, nothing renders. In that drawer the status cell draws no mark.

List-state read for the selection:
- reading: rows show stored titles; the bar line reads "Reading the translations…"; Translate is not operable and gives the reason;
- failed, wholly or in some chunks: the rows that did arrive show; a failure line names how many could not be read, with Retry; Translate is not operable and gives the reason (AC24);
- a document missing from an answered read (deleted, or no longer visible): stored title, "Not available", remove button; left out of the queue and the pairs (HC6).

Unmatched counts:
- checking: "Checking blocks…";
- none: the section is absent;
- some: tag, the three answers (Keep preselected — see Open questions), consequence line, Help example for append and replace;
- failed: the section shows the three answers with "Couldn't check which pages have such blocks", Keep preselected, Translate still operable (CT6);
- not asked because the selection is over the enqueue limit: the section waits, with the over-limit reason in the bar.

Bar:
- no locale ticked: Translate not operable, "Tick a locale";
- over the limit: Translate not operable, "Translate at most M documents at a time";
- ready: "N <noun> · L locales", Help, "Translate · P";
- enqueue pending: Translate busy and not operable;
- failed: error line in the bar; selection, Into and answer kept (UI6);
- succeeded: queued documents leave the selection; refused or busy ones stay, with a line naming how many were not queued;
- bar position: under the panel's header, before the body
- footer: "Saved as drafts — publish with Payload's Publish."

**Status cell**
- not selected: no mark;
- selected: the word "Selected" with a check icon;
- selection pending: no mark.

Feedback (UI5): nothing is optimistic, so no rollback is owed.
- A selection write shows when storage returns, which is synchronous, within the same task.
- An enqueue shows success only after the server answers.

Sync and lifetime:
- **Selection:** lives while the tab does. It survives page, search, filter and sort changes and reloads. A duplicated tab copies it once and then diverges. A different user in the tab never reads it, and the first read sweeps it away.
- **Run states:** refresh through the existing `pollWhileRunning` and focus refetch.
- **Panel mode:** lives while the widget stays mounted (see Open questions on a remount).

**contract**

Seams:
- **list-state** (own route; both sides ship together): optional query flag and optional field. Absent means unknown. That covers an admin bundle older or newer than the server during a deploy.
- **enqueue-list** (own route, documented): `replace` is a new enum member. `rebuild` keeps its meaning.
- **view-documents** (own route, admin-internal, new): POST `ViewDocumentsQuery` → `{ total, docs | null }`; the server owns the bound (D2).
- **run** (own route, documented): when the runner finds no job to run, the answer comes from the run's stored state read after that answer: running or done answers 204; queued or failed with its job gone answers 409, instead of 404 (D9).
- **Payload REST `find`** (foreign, titles only): parsed at the `collection-documents` edge, the one place it is parsed.
- **sessionStorage** (untrusted bytes): parsed at the repository edge.

Failure at each seam is listed under Vector gates.

**structure** — re-checked over the grafted whole:
- ST2: no edge runs upward and no sibling slices import each other.
- ST3: no cycles.
- ST4: one owner per value (above).
- ST6: selection storage, foreign document lookup, and translation reads sit in three entities.

### Requirement coverage

| R | Design element |
|---|---|
| R1 | No list or filters of its own in the panel; `SideDrawer` `side` variant with no backdrop, no `aria-modal`, and a root that does not take pointer events; the list stays usable (D3) |
| R2 | `BulkSelectionRepository` with sessionStorage and in-memory implementations under one contract suite; context + React Query; writes in a mutation `scope`; `{ id, title }` per user and collection (D1) |
| R3 | `useFollowListSelection` (a `useLayoutEffect`) + `tickChanges`, keyed on `query` identity and reporting the change kind; panel removal touches only the repository; the follower is off in the relationship drawer (`isInDrawer`), the trash view (`.server.tsx` from `params.segments`) and a grouped list (D2) |
| R4 | `TranslationStatusCell` reads `useSelectedIds`; "Selected" word + icon (D10) |
| R5 | "Select all (N)" starts a freeze on the editor's rising edge into `allAvailable` (`freezeEdge` over `tickChanges`). `useFreezeView` reads `matching` → `POST view-documents/:slug`, the list's own read on the server (base filter, search merge, `draft: true`, `fallbackLocale: false`, as the caller). The answer `{ total, docs \| null }` is bounded by `maxDocumentsPerRequest`. The freeze is refused before any request when `totalDocs` > M. It is written only if the editor's untick did not withdraw it; Payload's reset does not withdraw it. `findMatchingIds.ts` is deleted (D2) |
| R6 | `IntoSection` loses "Only what is behind" and rebuild ticks; `collectionEnqueue` always sends the `stale` rule where the plugin can tell what is behind (`abilities.staleness`), otherwise the whole document as today (D6) |
| R7 | `CollectionRunBar`: `SplitButton` menu "Rebuild from the source…" opens `ConfirmDialog` in the drawer's overlay slot, naming what is lost; confirm sends `{ rebuild: true }` only; Keep sends nothing (D6) |
| R8 | `UnmatchedAnswersSection`: `ChoiceGroup` with Keep / Add after / Replace, `UnmatchedTag`, batch consequence line, `InfoPopover` + `BlockExample`; answers map to `skip` / `append` / `replace` (D5, D6) |
| R9 | `unmatched=1` on list-state; `unmatchedLists?: number` per document × locale (D4) |
| R10 | Labels resolved with `getTranslation` in `.server.tsx`; `collectionWords` with "documents" as the fallback (D7) |
| R11 | `side` variant: outside pointer or focus by React tree, or the move-aside `IconButton` → tucked `translateX(50%)`, content `inert`, full-cover "Show · N selected" (D3) |
| R12 | Toolbar "Translate · N" `TranslateButton` with `aria-expanded`, toolbar at the left edge in the widget stylesheet (D3) |
| R13 | "Add all N the list shows" is rendered for an empty and a non-empty selection. It starts its own freeze, which ticks never withdraw. It is not operable above M or in a grouped list, and gives the reason (D2, D6) |
| R14 | `BarLine` from `features/run-bar` with the notes behind Help; run bar under the panel's header, drafts sentence in the panel footer (D6) |
| R15 | Title stored as `null` when empty; display = stored → default-locale read → "Untitled · <id>" (D8) |
| R16 | `run-translation/handler.ts`, on runner `not_found` / `already_completed`, re-reads the run's rows and takes its shown status from `documentRunStatusOf` (the rule the document read already uses): `running` or no shown state gives 204 (the race); `queued` or `failed` gives 409 with a line naming what to do. 404 is answered only when there is no run row. The client is unchanged (D9) |
| R17 | Built from `SideDrawer`, `ConfirmDialog`, `SplitButton`, `TranslateButton`, `IconButton`, `ChoiceGroup`, `InfoPopover`, `BarLine`; no new folder in `shared/ui`; bulk entries removed from the `designRulesHold` migration lists (D3, D6) |
| R18 | out |
| R19 | out |
| R20 | Enqueue `onSuccess` removes the documents sent minus `refused` minus `busy`; never unticks the list (D6) |
| R21 | Proposed README text under "Proposed text"; `README.md` unchanged (build step 6) |

Coverage gate notes:
- **R21 was named by no option**, and R6 only by optimistic-local, so neither disqualifies anyone. The decided design closes both.
- **R18 and R19 are out of scope.** Each build step's diff leaves `apps/dev/src/seed.ts` untouched.

### Vector gates

- **structure — no gate beyond ST1–ST6.**
  - The grafted whole was re-checked for ST2/ST3 (above), ST4 (one owner per value), ST1 (each new contract has two callers, one existing) and ST5 (each pattern cites its constraint in its ADR).
- **ui-state — bad-network gate, toolbar and panel.**
  - (a) Slow first load:
    - The selection read is local and synchronous; it runs after mount, so the toolbar shows "Translate" for one frame.
    - The panel opens at once with stored titles; the bar shows "Reading the translations…" and Translate is not operable with its reason.
    - The unmatched section shows "Checking blocks…".
    - A freeze shows "Adding…".
    - Close, tuck and remove all still work.
  - (b) Load fails:
    - list-state, wholly or in chunks: a failure line with Retry, stored titles, Translate not operable (AC24);
    - counts: answers shown with "Couldn't check…", Translate operable with Keep;
    - freeze: a line, with retry through "Add all N";
    - fallback titles: "Untitled · <id>";
    - storage unavailable: memory backing and a line; storage corrupt: empty selection (AC25).
  - (c) A save fails after the screen moved on:
    - Nothing is shown before it is confirmed.
    - A refused selection write leaves the list as it was, with a line.
    - A failed enqueue keeps the selection, Into and answer, with an error line in the bar.
    - A partly refused enqueue removes only the queued documents.
    - A run that fails after being queued shows as failed through polling, in the column and the panel.
  - (d) A second tab changed the data:
    - The selection is per tab, so another tab cannot change it; a duplicated tab diverges from its copy.
    - Another editor queuing a selected document shows as a live run after the next poll or focus refetch, and that document is skipped.
    - If the enqueue arrives first, the server reports it under `busy`, and it stays in the selection with a line.
    - A document deleted elsewhere shows "Not available" with a remove button.
- **ui-state — bad-network gate, status cell.**
  - (a) No mark until the selection read settles.
  - (b) The selection can't fail to load: corrupt reads as empty, unavailable falls back to memory, so no mark is shown.
  - (c) The mark appears only after storage confirms.
  - (d) Same tab, same cache: the panel's changes reach the cell through the one `QueryClient`.
- **ui-state — bad-network gate, document panel (Run now).**
  - (a) and (b) are unchanged.
  - (c) The race answers 204, and the refresh draws the real state. Run now on a queued run, or Retry on a failed run, whose job is gone answers 409, and its message shows in the bar's line.
  - (d) The scheduler's progress shows through polling.
- **contract — other-side-misbehaves gate.**
  - **list-state:**
    - (a) slow: 15 s request timeout (`REQUEST_TIMEOUT_MS`), reading line, Translate not operable;
    - (b) down: failure line + Retry, stored titles;
    - (c) unpromised shape: a non-JSON answer is refused by `createRequest` as before, and a missing `unmatchedLists` reads as unknown (no tag, answers still offered); the count failing on the server drops only the field, not the read (CT6);
    - (d) twice: a GET, idempotent.
    - Chunks are independent queries with distinct keys, so one failing chunk does not blank the others, and the page's column key is untouched (CT6).
  - **enqueue-list:**
    - (a) slow: Translate busy until the 15 s timeout, then "No answer from the server — showing what it now reports" and a list-state refetch;
    - (b) down: error line, selection kept;
    - (c) unpromised shape: `refused` and `busy` are optional and an absent one reads as empty;
    - (d) twice: a busy `TranslateButton` swallows a second press; the server reports documents with a live run under `busy`; mutations are never retried automatically.
  - **run:**
    - (a)(b) the existing bar error lines;
    - (c) 204, 409, 429 or 404, each mapped; anything else shows its message;
    - (d) a second Run now gets 204 or 429.
  - **view-documents:**
    - (a) slow: "Adding…" until the 15 s timeout; a withdraw aborts it;
    - (b) down, 5xx or 403: the failure line; the selection and the list are untouched (CT6);
    - (c) an unpromised shape is refused by zod at the repository edge and reads as a failure; a non-string title becomes `null`; a `QueryError` answers 400 with its message;
    - (d) twice: an idempotent read; `add` is a union; an answer after a withdraw is dropped by the `signal.aborted` check.
  - **Payload REST `find` (titles only):**
    - (a) slow: "Untitled" placeholders until timeout;
    - (b) down: titles fall back to "Untitled · <id>";
    - (c) a host's title field of any type is parsed at the edge, and non-strings become `null` (CT2, CT3);
    - (d) delivered twice: a read; the result is never written back.
  - **sessionStorage:** unavailable → memory + line; corrupt → empty + key removed; quota → write refused, list unchanged, line; a duplicate write is a union, a no-op.
- **contract — triggering trace (R16), replayed.**
  1. The editor presses Run now on a queued run.
  2. The client sends `POST run`.
  3. The handler finds the run (`newestRun`) and a requester.
  4. Meanwhile the scheduler's runner claims it and starts or finishes it.
  5. `runner.run(handle)` returns `not_found` or `already_completed`.
  6. **The false message is prevented here:** the handler re-reads the run's rows; the scheduler has taken them, so their shown status is `running`, or there is none because the run is delivered, and `handler.ts:66-67` answers `204` instead of `404 "No run found for this document"`.
  7. The client's run mutation resolves; `onSettled` refreshes the document read; the bar draws translating or done.
  - Round-2 seam trace, S7 path B (Retry on a failed run whose job is gone): the re-read shows `failed`, so the answer is `409` with "This run can no longer be retried — start the translation again". The bar shows the line and still offers Start.
  - Round-2 seam trace, S7 path C (Run now on a queued run whose job was deleted outside the plugin): the re-read still shows `queued`, so the answer is `409` with "This run has lost its job — cancel it, then start the translation again". The bar shows the line and still offers Cancel. This closes round-2 Finding 1.
  - Round-2 seam trace, S7 path D (Retry in tab A while tab B's Retry delivers the run): the re-read shows no state, so the answer is `204` and the refresh shows done. The round-2 open question 1 is closed.
- **Stack packs:**
  - HC2 (refines CT3): a host's collection shape is read only in `collection-documents` and the server's batched read.
  - HC6 (refines CT6): a deleted selected document resolves to "Not available", never a crash.
  - NX5 (advisory): `.server.tsx` passes label strings and the limit, never config objects.
  - NX1 (advisory): the widget's client boundary is unchanged.

### Decisions (ADRs)

#### D1. The selection repository

- **Context:**
  - S2 fixes the shape: a `BulkSelectionRepository` with sessionStorage and in-memory implementations, reached through context and React Query, writes serialized with a mutation scope, id + title per collection.
  - AC2, AC3 and AC25 test it.
  - Open question 4 asks that another user in the same tab never sees the previous user's titles.
  - The widget and the status cell share one `QueryClient` (`plugin.ts:337-347`).
  - Both components are rendered on the server first, where sessionStorage does not exist.
  - An entity's `api/` and `queries/` may take only types from `@payloadcms/*`, so the user id must come from the app layer.
- **Options considered:**
  - Synchronous interface, storage as truth, React Query as a read view, scoped mutations with no optimistic update, unavailable storage throwing on write (server-cache-first).
  - The same record also holding panel mode and Into, a `subscribe` method and a module-level emitter for other caches, a sweep of other users' keys, a memory fallback reported as `persisted: false` (url-as-state).
  - Synchronous interface, the cache painted optimistically, an inverse operation on failure, first paint from storage through `initialData`, a silent memory fallback (optimistic-local).
  - An asynchronous interface mirroring `TranslationRepository` (considered by all three).
- **Decision:**
  - The server-cache-first shape as the spine, with storage as the single owner and a synchronous interface.
    - ST5: both implementations S2 requires are synchronous, so each write is one read-modify-write that cannot interleave. AC3 then holds inside the repository, and the contract suite can test it there.
    - An asynchronous signature would make AC3 rest on the scope alone, for an implementation nobody names (ST1).
    - The mutation `scope` stays: S2 sanctions it, and it orders the cache writes that follow each write.
  - Not optimistic. The store answers in the same task, so an optimistic copy buys no visible time and costs a second copy with inverse operations (ST4, UI5). `onSuccess` writes the returned list into the cache, so the cache never holds anything storage did not confirm.
  - No `initialData`: the read runs after mount. A server render without storage would otherwise differ from the first client render.
  - The query keys and the scope carry the user id; the one `QueryClient` lives across sign-ins in a tab.
  - Grafted from url-as-state:
    - the sweep of other users' `v1` keys on first read (closes open question 4 without a sign-out hook);
    - the memory backing with `persisted: false` and a visible line, rather than a dead feature or a silent degrade (AC25, UI6).
  - One backing at a time per instance, so there is no second source of truth (ST4).
  - A quota error rejects only that write.
  - The record holds only `{ id, title }` (S2). Rejected:
    - panel mode and Into in the record: that reopens S2 and gives one store two unrelated clusters (ST6);
    - the emitter: it rests on a second `QueryClient` that does not exist (ST4, ST5).
  - The user id is read with `useAuth` in `CacheProvider` (app layer) and handed to the repository and context. With no user, the repository is in-memory.
  - ST1: two callers, the bulk widget and the status column cell.
- **Consequences:**
  - The toolbar count and the cell mark appear one frame after mount.
  - Titles are a snapshot and can go stale while a document is selected (S2 accepts this).
  - A duplicated tab copies the selection once and then diverges.
  - Changing the stored shape means a `v2` key; old keys are ignored.
  - Payload's auth provider is an ancestor of the plugin's admin provider (seam trace: `next/dist/layouts/Root/index.js:127-137`, `ui/dist/providers/Root/index.js:81-99`).
  - **Build note, Finding 7 (the user id becomes null in the tab).** Payload sets the user to `null` on logout or expiry before it redirects (`Auth/index.js:74`).
    - Chosen: once a real user has been seen in this mount, a null user does not rebuild the store.
    - `CacheProvider` keeps the last non-null user id in state, adjusted during render (React's pattern for adjusting state when a prop changes).
    - A null user after a real one keeps that repository. A different non-null user rebuilds it, and its first read sweeps the old keys.
    - The in-memory store is used only when no user has been seen in this mount.
    - Rejected: accepting the loss. It drops ticks made in the logout window and makes the counts flicker during the redirect (UI6). Keeping the store shows nothing new: it is the same tab, and the next user's first read sweeps it.
  - **Build note, round-2 Finding 5 (a freeze that lands after a user change).** The provider exposes the kept user id to the freeze, which writes only while it is still that user (D2, build notes). Without that check a late freeze writes the old user's key back after the sweep.
- **Reversible:** yes — per-tab storage under a versioned key; removing it loses only open tabs' selections.
- **Guarded by:** the checks listed below.
  - `BulkSelectionRepository.contract.ts`, run against both implementations, built in step 1. It covers:
    - add, remove, clear;
    - two collections and two users kept apart;
    - two adds in one tick both landing (AC3);
    - corrupt JSON read as empty with the key removed;
    - a throwing `setItem` giving `persisted: false`;
    - a quota error leaving the list unchanged.
  - A mutations test that two concurrent writes in one tick both land and leave the cache equal to storage.
  - A provider test in step 1 (Finding 7):
    - user u7 writes;
    - the user becomes `null`: the same repository, and the entry is still read;
    - user u8 signs in: a new repository, and u7's keys are swept on its first read.
  - The existing `layersHold.test.ts` and lint zones keep `@payloadcms/ui` values out of the entity's `api/`, `queries/` and `mutations/`.

#### D2. The one-way sync and the freeze

Revised after the seam trace. This ADR answers Findings 1, 2 and 3, and carries Finding 4 as a build note.

- **Context:**
  - R3, R5, R13; S3 and S4 (Select all freezes a snapshot of what the view matched at that moment).
  - **Payload's reset.** Payload clears its ticks in an effect keyed on the `query` object (`@payloadcms/ui/dist/providers/Selection/index.js:193-196`). A new object comes with every list change, even one with equal content (`ListQuery/index.js:79`). The reset lands one commit after the commit that shows the new `query`.
  - **The editor's own acts.**
    - Unticking "Select all" sets `none` with `query` unchanged (`Selection/index.js:78-82`).
    - A row untick under "Select all" sets `some` (`:115-117`).
    - `count` is set in its own effect and lags one commit (`:180-192`). `totalDocs` is a prop and is current in the same commit (`:41`, `:207`).
  - **The list's own read.** The list reads with:
    - its base filter, `admin.baseFilter ?? admin.baseListFilter`, called with `{ limit, page, req, sort }`;
    - the search merged in;
    - `draft: true` and `fallbackLocale: false`;
    - the caller's access (`@payloadcms/next/dist/views/List/index.js:115-125, 196-212`).
  - **Payload REST cannot apply the base filter.** So the first design's freeze, and today's Cancel by view (`CancelViewStep.tsx:44-46`), read a different set than the list shows (Finding 1).
  - **Where the slot renders.**
    - The collection list.
    - The trash view (`next/dist/views/CollectionTrash/index.js:7-12`, the same `DefaultListView`).
    - The relationship "choose" drawer (`List/handleServerFunction.js:92-126`), with its own `SelectionProvider` (Finding 2).
    - A grouped list gives each group its own provider, which the slot cannot see (`ui/dist/utilities/renderTable.js:150`). The outer docs are placeholders with no id (`next/dist/views/List/handleGroupBy.js:60-64`).
    - Folder views map the slot but never render it in 3.90.1 (`CollectionFolders/buildView.js:107`).
  - **Limits.**
    - A list enqueue and a cancel are refused above `maxDocumentsPerRequest` (M), at `cancel/handler.ts:75-78` for cancel.
    - A body may declare at most 64 KB (`withJsonBody.ts:10`).
  - The sync must never write back into Payload's selection. The task's Risks require a test for the rule, because a Payload upgrade can change the order.
- **Options considered (second pass):**
  - **server-cache-first:**
    - a plugin route taking a client-chosen bound (no bound reads unbounded), answering `{ docs, truncated }`;
    - a freeze "episode" ended by any exit from `allAvailable`, the query reset included;
    - a mismatch line;
    - off in drawers.
  - **url-as-state:**
    - a POST route with a server-owned bound that carries the list's `where`, `search`, `sort`, `page` and `limit` for the base filter;
    - a pure edge function that starts on the rising edge into `allAvailable` and withdraws on any falling edge;
    - a token with abort;
    - a mismatch line;
    - off in drawers;
    - a test that pins where the slot renders.
  - **optimistic-local:**
    - a GET route that takes `where` as JSON and a `cap`, answering `{ total, docs | null }`; the server merges the search and `useListView` stops merging;
    - the follower in `useLayoutEffect`;
    - a stored `FreezeStatus`;
    - a newer start or unmount supersedes the freeze;
    - off in drawers and trash, with trash detected from the client's pathname.
  - **The first-pass answer:**
    - a REST `find` with no draft, fallback or base filter;
    - frozen once per `query` object;
    - bounded by `count`.
    - Rejected by Findings 1, 3 and 4.
  - **Raised at adjudication:**
    - keep a freeze across Payload's reset;
    - narrow Cancel's view read to live documents;
    - detect trash on the server from `params.segments`;
    - turn the follower off in a grouped list.
- **Decision:** url-as-state is the spine, with grafts.
  1. **The list's own read moves to the server** (Finding 1).
     - **Files.** A new feature, `server/features/get-view-documents/{route,handler,model,index}.ts`, modelled on `get-list-state`. The wire type goes in `types/wire/ViewDocuments.ts`. `ENDPOINTS.viewDocuments = { method: "post", path: "/view-documents/:collection_slug" }`, registered in `createTranslationRoutes.ts`.
     - **Route wrapping.** `withAccessCheck(withErrorHandler(withJsonBody(handler)), access, "collection-status")`, with a `security-allow raw-endpoint` note as at `get-list-state/route.ts:23`.
     - **Why POST.** The Cancel read below carries up to M ids, which is past common URL limits.
     - **Request** `ViewDocumentsQuery`, parsed with zod in `model.ts`: `{ where?, search? (≤500), sort? (≤200), page? (int ≥ 0), limit? (int 1..1000), locale }`.
       - `locale` must be one of `readLocales(req).configured`, otherwise 400.
       - `sort`, `page` and `limit` are the list's own values (`List/index.js:112-114`). They are passed to the base filter exactly as the list passes them, and `sort` orders the answer.
     - **Handler.** This is the one place the full collection config is read (HC2, CT3).
       - It reads `baseFilter ?? baseListFilter`.
       - It builds `mergeListSearchAndWhere({ collectionConfig, search, where: combineWhereConstraints([where, baseFilter]) })` from `payload/shared`.
       - It then calls `payload.find({ depth: 0, draft: true, fallbackLocale: false, locale, overrideAccess: false, user: req.user, req, page: 1, limit: M, sort, select: { [useAsTitle]: true }, where })`, under a `security-allow local-api` note.
       - It does not use `enforcedAtTheRead`, which reads unchecked when there is no user: a route always reads as the caller.
       - It does not pass `trash`, as the list does not.
     - **Answer** `ViewDocuments = { total: number; docs: { id: DocumentId; title: string | null }[] | null }`.
       - `docs` is `null` exactly when `total > M`. An empty array could not be told from a real zero.
       - `title` is `null` unless it is a non-empty string, and always `null` when `useAsTitle` is `id` (R15).
       - A `where` on a field the caller may not query raises Payload's `QueryError`, which `withErrorHandler.ts:25-26` answers as 400.
     - **Bound.** The server owns the bound (CT6, trust boundary). The client's `TranslateKitConfig.maxDocumentsPerRequest` is a pre-check filled from the same setting.
     - **README.** The route is admin-internal, like `list-state`, and gets no row.
  2. **`entities/collection-documents`.**
     - `matching({ collection, query: ViewDocumentsQuery, signal? }) → ViewDocuments` goes over the plugin's own request (15 s timeout), with zod at this edge (CT2).
     - `titles` (D8) stays on Payload REST and gains `draft=true` and `fallback-locale=none`. Payload maps `none` to `false` (`payload/dist/.../sanitizeFallbackLocale.js:22-27`).
     - The HTTP implementation is built with two named request functions, `{ plugin, payloadRest }`.
  3. **`useListView` stops merging.**
     - `ListView.where` is replaced by the raw `query` (`where`, `search`, `sort`, `page`, `limit`) from `useListQuery()`.
     - The server is the one place that merges, as in the list itself.
     - Rows with no `id` (grouped-list placeholders) are skipped.
     - `title` is `null` when `useAsTitle` is `id`.
  4. **The follower and the freeze** (Finding 3).
     - `ui/useFollowListSelection.ts` runs the unchanged rules 1–3 in `useLayoutEffect`, so a withdraw lands in the commit that shows the editor's act.
     - `model/tickChanges.ts` also reports which kind of change the commit was: `list-changed` (rule 1), `reset` (rule 2) or `ticks` (rule 3). That keeps one decider for "reset or untick" (ST4).
     - `model/freezeEdge.ts({ before, after, change, totalDocs, limit }) → "start" | "refuse" | "withdraw" | "none"`:
       - **start** on a rising edge into `allAvailable` when `totalDocs` is a number ≤ M;
       - **refuse** on that edge when `totalDocs` > M;
       - **withdraw** only on a falling edge whose change is `ticks`, which is the editor's own untick with `query` unchanged;
       - a falling edge whose change is `reset` keeps the freeze. Payload's reset is not the editor's act, and the read carries the query captured at the edge;
       - a non-number `totalDocs` gives **none**.
     - `ui/useFreezeView.ts`, instantiated once at the panel host.
       - A freeze is a mutation keyed `["bulk-freeze", userId, collection]`.
       - Its token is its own `AbortController`. Its variables carry the captured query, locale, `totalDocs` and signal.
       - The mutation calls `matching`.
         - If the signal was aborted, it resolves `withdrawn`, also when the fetch rejected because of the abort.
         - Else, when `docs` is `null`, it resolves `too-many { total }`.
         - Else it writes through `useBulkSelectionWrites().add` (its scope, and its `onSuccess` cache write) and resolves `added { count, total, listed }`.
       - Correctness rests on the `signal.aborted` check made immediately before the write. The abort only saves the network.
       - A newer start does not cancel an older one, and unmount does not abort. The write is a union and the repository lives at the app root.
       - "Add all N the list shows" starts its own freeze, which ticks never withdraw (R13).
     - **The panel's freeze line is derived** with `useMutationState` over that key, with withdrawn freezes ignored (UI4). The first matching case wins:
       - any pending → "Adding…";
       - the latest settled is `too-many` → "N documents match now; a translation takes at most M at a time — narrow the filter";
       - `added` with `total ≠ listed` → "Added K — the list showed N; it has changed since";
       - a failure → "Couldn't add all N — the K on this page were added", retried through "Add all N".
     - The refusal before any request is derived on render: `selectAll === allAvailable && totalDocs > M`.
     - The drift line is an honest note that the data moved between the list's render and the read. It is not a set check: the set is now the list's own.
  5. **Cancel by view.**
     - `CancelViewStep` → `useViewIds` calls `matching` with `where = { and: [query.where, { id: { in: live } }] }`, enabled once the live read has settled.
     - The set is the list's own. Its size is bounded by the live set.
     - Above M (`docs: null`), the step refuses before confirming. Today the cancel route refuses the same request after confirming.
  6. **Where the widget is off** (Finding 2).
     - `BulkTranslationDashboard.server.tsx` returns `null` when `props.params?.segments?.[2] === "trash"`, checked before the access ask (`List/index.js:282`, `Root/getRouteData.js:244-251`).
     - `BulkTranslationDashboard.tsx` becomes a shell that returns `null` when `useListDrawerContext().isInDrawer === true`. The context defaults to `{}` (`ListDrawer/Provider.js:3, 10`). The body moves to `ui/BulkPanelHost.tsx`, so hook order stays legal.
     - In a grouped list (`useListQuery().isGroupingBy`), the follower and the freeze do not run, and "Add all N" is not operable, with "Ungroup the list to add all". The panel and the stored selection stay usable.
     - `TranslationStatusCell` draws no "Selected" mark when `isInDrawer === true`, because there the ticks mean "relate these". In trash the mark stays, because it is true there.
  7. No `setSelection` or `toggleAll` call exists anywhere in the client.
  - **Invariants.**
    - ST4: one decider for reset versus untick, one owner of M, and the selection's owner is unchanged.
    - ST1:
      - the route has Cancel by view (existing), the freeze and "Add all N" as callers;
      - `collection-documents` has `useViewIds`, the freeze and the D8 titles.
    - ST5:
      - the server read exists because the base filter cannot run on the client;
      - POST is used because of the size of the Cancel read;
      - the bound is owned by the server.
    - UI4: the lines are derived. UI6: nothing is lost silently on a page change.
    - CT2: the answer is parsed at both edges. CT3 and HC2: the list config is read only in the handler. HC6: a later deletion still shows "Not available".
- **Build note, Finding 4.**
  - The bound reads `useSelection().totalDocs`, which is current in the commit that sets `allAvailable`.
  - It never reads `count`.
  - The server's `docs: null` is the second check.
  - The guard is the installed-provider case "commit X: `count` 0, `totalDocs` 2000, M 500 → zero view-documents requests and the refusal line". A fake provider that updates `count` in the same commit must not stand in for it.
- **Build notes from the round-2 seam trace.** None changes a decision; each is a rule the build must carry, with its test.
  - **Round-2 Finding 2 — the base filter sees the asked locale (step 2a).**
    - The route's own `req.locale` comes from the endpoint URL's `?locale=` (`payload/dist/utilities/createPayloadRequest.js:35`) and falls back to the default locale. A `baseListFilter` that reads `req.locale` would then filter for a locale the list is not showing.
    - The handler sets `req.locale` to the parsed, configured `locale` before it calls the base filter and `find`, so the filter, the merge and the read all see the list's locale. The same holds for Cancel by view.
    - Test (step 2a): a base filter that reads `req.locale` excludes a document only in `de`; a request with `locale: "de"` and no `?locale=` in the URL returns the same set as the list read in `de`.
  - **Round-2 Finding 3 — a page of locked rows (step 4).**
    - `toggleAll(true)` skips rows locked by another user (`Selection/index.js:67-75`), so "Select all" can commit `allAvailable` with an empty Map.
    - In `model/tickChanges.ts`, rule 1's "ticks not empty" counts `selectAll !== "none"` as well as the Map, so a page change on such a page is `list-changed`, Payload's reset that follows is `reset`, and the freeze is kept.
    - Test: one case in the installed-provider sync test — every row on the page locked, "Select all", a page change: the freeze is kept and lands.
  - **Round-2 Finding 4 — Translate while "Adding…" (steps 4 and 6).**
    - Chosen: Translate is not operable while a freeze is pending, with the reason "Adding the documents the list shows…" in the bar's reason slot. The pending state is the same `useMutationState` read that draws "Adding…", so no second flag exists (UI4).
    - Rejected: accepting it. A freeze landing after an enqueue would bring the queued documents back into the selection, and a second Translate would queue runs with nothing behind (UI6).
    - Test (step 6): with a freeze pending, Translate is not operable and shows the reason; when it settles, Translate is operable.
  - **Round-2 Finding 5 — a freeze across a user change (steps 1 and 4, with D1).**
    - A freeze captures the user id it was started for. Immediately before its write, beside the `signal.aborted` check, it writes only when that user is still the current one; otherwise it resolves `withdrawn`.
    - The current user is the one D1's provider keeps (the last non-null user), so a logout without a new sign-in does not drop the freeze, and a different user does.
    - The freeze mutation key already carries `userId`, so a stale freeze's line is not shown to the next user.
    - Test (step 4): u7 starts a freeze; u8 signs in before it answers; the answer writes nothing under u7's or u8's key.
- **Consequences:**
  - The snapshot is the list's set at the moment of the read. A change since the list drew shows the drift line. A change that keeps the count equal goes unseen, as it does in the list until a reload.
  - One freeze costs two server queries (count and find) and returns at most M rows.
  - The route mirrors Payload 3.90.1's list read. An upgrade that changes the list's read is caught by `listSlotSites.test.ts` (below).
  - Cancel by view stops runs only among documents the list shows. For a host with a base filter, or with drafts that differ from the published version, that is fewer than before.
  - More than about 2,000 live documents exceed the 64 KB body cap and show the read's failure line.
  - Unticking "Select all", or a row under it, before the read answers drops the freeze, so only the page rows' untick applies. After it answers, the frozen view stays (open question 5).
  - A list change during the read keeps the freeze (open question 11).
  - A grouped list loses tick following and "Add all N" (open question 13).
  - With the panel closed, a refused or failed freeze shows only as the toolbar count. The line shows when the panel opens.
  - The rule still depends on Payload 3.90.1's reset being keyed on `query`. The test fails if that changes.
  - Unverified until the walks:
    - switching to another collection's list inside the same `[[...segments]]` segment (open question 6);
    - a real host with drafts plus `baseListFilter`.
- **Reversible:** yes. The route is admin-internal and ships with the admin bundle that calls it. Removing it is one release of this package, with nothing stored.
- **Guarded by:** the checks listed below.
  - **Step 2a:** `server/features/get-view-documents/__tests__/handler.test.ts`:
    - a draft-only match is included while its published version would not match the search;
    - a document hidden by `baseListFilter` is excluded, and the filter receives `{ limit, page, sort }` as sent;
    - a document the caller may not read is absent;
    - an empty title in the asked locale gives `null`, not the fallback locale's title;
    - `useAsTitle: "id"` gives `null`;
    - `total > M` gives `docs: null`;
    - an unconfigured locale gives 400;
    - a `where` on an unknown field gives 400.

    The existing `everyRegisteredRouteIsGuarded.test.ts` pins the gate, and `bun run check-security` checks the two `security-allow` notes.
  - **Step 2b:**
    - `CollectionDocumentsRepository.contract.ts` over the HTTP implementation and the fixture:
      - `matching` POSTs the raw query, passes `signal`, parses `{ total, docs | null }` and refuses another shape;
      - `titles` sends `draft=true` and `fallback-locale=none`.
    - The `findMatchingIds` import search in `designRulesHold.test.ts`.
    - A `CancelViewStep` test: the read ANDs the live ids, and `docs: null` refuses before confirming.
  - **Step 4:** the sync test over the installed `SelectionProvider`, with its auth, locale, list-query and search-params imports stubbed. Cases:
    - a same-page untick removes;
    - a page, search and filter change keep the selection (AC4);
    - a `query` of equal content keeps it;
    - a panel removal keeps the tick, and a page change does not re-add it (AC5);
    - two pages stay listed (AC6);
    - "Select all" freezes, and a later view change does not alter the snapshot (AC8);
    - T2: commit X gives zero requests and the refusal line;
    - R2: an untick before the answer adds nothing;
    - R3b: untick and re-tick on the same `query` start a second freeze;
    - a page change during the read keeps the freeze, and it lands;
    - "Add all N" is not withdrawn by an untick.
  - **Step 4, other guards:**
    - a drawer test under `ListDrawerContextProvider drawerSlug="x"`: nothing renders and the cell draws no mark;
    - a `.server.tsx` test: `segments = ["collections", "posts", "trash"]` gives `null`;
    - the `designRulesHold.test.ts` rule that no `setSelection(` or `toggleAll(` call exists in `src/client`;
    - `widgets/bulk-translation-dashboard/__tests__/listSlotSites.test.ts`, which reads the installed dists. It pins:
      - only `@payloadcms/ui/dist/views/List/index.js` renders `BeforeListTable`;
      - `renderListView(` is called only from `List/index.js`, `CollectionTrash/index.js` and `List/handleServerFunction.js`;
      - `renderFolderViewSlots(` has no live call;
      - the list's read still passes `draft: true` and `fallbackLocale: false` and combines `baseFilter ?? baseListFilter`.
  - Fallback if the installed provider's imports cannot all be stubbed under jsdom: a fake provider that copies the reset effect, plus a source check that the installed effect still lists `[query]` and sets `count` in its own effect.

#### D3. The non-modal tucking panel

- **Context:**
  - R1, R11, R12, R17, S9 and task open question 5: the same drawer, no new part.
  - `SideDrawer` today: modal; a backdrop whose click closes; `aria-modal`; focus moved to the panel on open; Escape on `document` closes unless the default was prevented; an overlay slot as the panel's last child (`SideDrawer.tsx:30-60`).
  - `ConfirmDialog` portals into that slot, and its catcher covers the area left of the panel.
  - `InfoPopover` and `MoreMenu` portal to `body`.
  - The design rules allow `keydown` listeners only in `SideDrawer.tsx` and `useDialogKeys.ts`, and portals only in `SideDrawer.tsx` and `ConfirmDialog.tsx`.
  - The bulk toolbar's `CancelViewStep` opens a modal `SideDrawer` of its own.
- **Options considered:**
  - `mode: "modal" | "docked"` with loose props, `role="region"`, outside detection by DOM containment plus a `[data-drawer-keep]` attribute, Escape closing the panel from anywhere (server-cache-first).
  - A discriminated `variant` union in `SideDrawer.types.ts`, `role="dialog"` without `aria-modal`, `inert` on children only, no tuck while the slot has children, focus only on a user-initiated open (url-as-state).
  - An optional `pinned` object with `keepOpenFor` as a ref, focus on open, opening the panel also untucking it (optimistic-local).
  - Deciding "inside" through the React tree — a capture handler on the panel root marks events that pass through it, which includes Radix popover content portaled from inside — and closing on Escape only when the key's target is inside the panel (not proposed — raised at adjudication; forced by `InfoPopover.tsx:49` and `MoreMenu.tsx:48`).
- **Decision:**
  - url-as-state's discriminated `variant`, so `tucked` cannot exist on a modal drawer (types express the invariant). `keepOpenFor` is a ref to the toolbar toggle (optimistic-local).
  - The `side` variant:
    - no backdrop; the root takes no pointer events and the panel does;
    - `role="dialog"` with `aria-labelledby` and no `aria-modal`;
    - tucked = `translateX(50%)`, the children's wrapper `inert`, and a full-cover button named by `restoreLabel` outside the inert wrapper;
    - the overlay slot is never inert.
  - Outside interaction: `useTuckOnOutside.ts` adds `pointerdown` and `focusin` listeners on `document` while the panel is open and not tucked. The panel root's `onPointerDownCapture` and `onFocusCapture` mark an event as inside. React dispatches synthetic events along the React tree, so a click in the split arrow's menu, in a Help, or in the dialog's catcher counts as inside. A target inside `keepOpenFor` counts as inside too.
    - DOM containment would tuck the panel, and make it inert, at the very click that chooses "Rebuild from the source…".
    - The rebuild dialog therefore can never open on a tucked panel: it opens only from live content, and its catcher is inside.
  - Escape: `SideDrawer.tsx` keeps its one listener. In the `side` variant it closes only when the key's target is inside the panel, and not when the default was prevented. The order stays dialog → menu or Help → panel. A Payload control or the cancel drawer on top keeps its own Escape. This also settles stacking with `CancelViewStep`: its modal drawer takes the key, and the panel, tucked by the click that opened it, stays.
  - Focus:
    - opening or restoring moves focus into the panel;
    - the move-aside button tucks and focuses "Show · N selected";
    - closing returns focus to the toggle (the widget focuses `keepOpenFor`).
  - Panel mode is the widget's `useState<"closed" | "open" | "tucked">`.
  - The toggle is a `TranslateButton` with `aria-expanded`: closed → open, tucked → open, open → closed.
  - The toolbar sits at the left edge through the widget stylesheet.
  - ST2: the shared drawer learns nothing about the bulk widget; the variation is passed in (a ref and callbacks). R17: a variant of an existing part, not a new part.
- **Consequences:**
  - A click in Payload's own popups (column picker, filters) tucks the panel. That is intended: the editor is working in the list.
  - `SideDrawer.tsx` gains about 15 statements; listeners and outside detection live in the sibling hook to stay within the file ceilings.
  - The modal variant's behaviour and its three callers are unchanged.
  - Seen only in a browser: `inert` with Payload's focus styles, the tuck transform with the dialog's ground, and Safari's `focusin` on a portaled Radix item.
- **Reversible:** yes — an additive variant; the modal default is unchanged.
- **Guarded by:** the checks listed below.
  - The `SideDrawer.types.ts` union, checked by check-types (step 5).
  - The existing `designRulesHold.test.ts` keydown and portal rules. The variant adds no portal and no keydown listener outside `SideDrawer.tsx`.
  - Component tests in step 5:
    - a pointer or focus outside tucks;
    - a pointer on the split arrow's menu item and inside the Help content does not tuck;
    - the toggle does not tuck-then-restore;
    - tucked content is `inert` and "Show · N selected" restores it (AC16);
    - Escape with focus in the list does not close; Escape in the panel closes and focus returns to the toggle;
    - Escape with the rebuild dialog open closes only the dialog;
    - the list behind stays clickable (AC1);
    - the toggle's `aria-expanded` (AC17).

#### D4. The unmatched count on the list-state read

- **Context:**
  - R9 needs a count per document without opening each one.
  - Today the only computation is `localeRowsOf` in `get-document-state`, a sibling feature (ST2 forbids the import), reading one document per locale.
  - The list-state read is gated by `collection-status` and costs O(1) queries per page (`stateReads.ts`), capped at 100 ids.
  - The document panel reads the latest version, as the caller.
  - The panel's selection can span pages.
- **Options considered:**
  - An opt-in flag, counts only for asked ids; the computation wrapped as `_lib/unlinkedLists.ts`; read with `user` and `overrideAccess: false` (server-cache-first).
  - A `unmatched=1` flag, only filled target locales counted, a failure dropping only the field (CT6), `localeRowsOf` moved to `_lib` (url-as-state).
  - A `unmatched=1` flag, a new `useSelectionTranslationState` with `useQueries` over chunks of ≤100 (optimistic-local).
  - Counting every row of every page (task open question 1, rejected there for column cost).
- **Decision:**
  - `GET list-state/:slug?ids=…&unmatched=1`, with the ≤100 refusal kept. Each `ListLocaleState` gains `unmatchedLists?: number`, present only when asked and the target locale holds content. Absent means unknown, never zero (CT1: an additive optional field).
  - In the handler, after `visibleIds`:
    - `get-list-state/unmatchedCounts.ts` reads the kept ids with one `payload.find` per locale: the source, plus each target that holds content.
    - The read uses `where: { id: { in } }`, `depth: 0`, `pagination: false`, `enforcedAtTheRead(user)` and `latestOf(payload, collection)`. That is (1 + L) queries per request.
    - The counts come from `localeRowsOf(...).unlinkedLists.length`. `localeRowsOf` moves unchanged to `server/features/_lib/localeRows.ts` (url-as-state), with two callers and no wrapper.
    - A throw inside the count drops the field from the answer and keeps the rows (CT6).
  - The gate stays `collection-status`:
    - it asks the same capability, `translate`, as the `document-status` read that already shows these lists (`capabilities.ts:28-29`);
    - content is read as the caller, so Payload's collection and field read rules decide what is counted;
    - only numbers leave the server.
  - `latestOf` is required, so the count agrees with the document panel on documents with drafts. This was a cost every option missed.
  - The client reads with `useSelectionListState(collection, ids)` in `entities/translation/queries`. It splits the selection into chunks of ≤100 in insertion order, uses one `useQueries` entry per chunk keyed `translationKeys.list(collection, chunkIds, "unmatched")`, and polls while a run is live.
  - The panel asks only while the selection fits one enqueue (≤ `maxDocumentsPerRequest`), at most five requests at the default limit.
  - The column's page read and key are untouched.
- **Consequences:**
  - The column stays at O(1) queries per page.
  - The panel's count costs (1 + L) finds plus a reconcile walk per document and locale, bounded by 100 ids a request.
  - Removing a document shifts chunk boundaries, so later chunks refetch (at most five).
  - A field the caller may not read is absent from the data, so it counts as matching. This is the same as the document panel.
  - `GetListStateConfig` gains the schema map that the document-state config already carries.
  - **Build note, Finding 6 (a missing `unmatchedLists` means two things).** The client reads a missing field together with `content.kind`:
    - with `content: empty`, nothing is to count. It counts as 0 for "x of n picked pages" and shows no failure line;
    - with `content: filled` and the flag asked, the count is unknown. The section shows "Couldn't check which pages have such blocks", with Keep preselected.
    - The rule lives in one pure widget function, `model/unmatchedListsOf.ts`: `(state: Pick<ListLocaleState, "content" | "unmatchedLists">) → UnmatchedListCount | null`, where `UnmatchedListCount = number` and `null` means unknown.
- **Reversible:** yes — an optional flag and an optional field read only by this package's admin, which ships with the server. The route is not in the README.
- **Guarded by:** the checks listed below.
  - `get-list-state/__tests__/handler.test.ts` cases, added in step 3:
    - a seeded document with one unmatched list returns 1 (AC14);
    - a document without one returns 0;
    - an empty target has no field;
    - without the flag no field appears;
    - ids the user may not see stay absent;
    - a draft-only unmatched list is counted;
    - a throwing count drops the field and keeps the rows;
    - Finding 6: an empty target has no field and `content.kind === "empty"`; a throwing count on a filled target has no field and `content.kind === "filled"`.
  - Step 6's section test:
    - a selection whose ticked locales are all empty targets shows neither the section nor a failure line;
    - a filled target with the field missing shows "Couldn't check…".
  - The existing `everyRegisteredRouteIsGuarded.test.ts` keeps the gate.
  - `bun run check-security` keeps the `security-allow local-api` annotation on the new read.
  - The existing `get-document-state` `localeRows.test.ts` follows the function to `_lib`.

#### D5. The answer set for blocks that don't match in a batch

- **Context:**
  - R8 and S7 want the document panel's three answers.
  - The batch wire today is `skip | append | rebuild` (`ActionBodies.ts:12`, `listPolicy.ts:11`).
  - `rebuild` there rebuilds the whole document whenever any list does not match (`DataReconciler.stage.ts:22-25`), so "Replace them" has no wire spelling.
  - The list policy is stored in each queued run and read back through `ListPolicySchema.safeParse`, falling back to the default (`storedLists.ts:20-24`).
  - `rebuildStandsAlone` refuses `unlinked_lists` beside `rebuild: true`.
  - The package is on `1.0.0-next.20`, and `unlinked_lists` is not in the README.
- **Options considered:**
  - Add `replace`, keep `rebuild` accepted, and list it as deprecated (server-cache-first, optimistic-local).
  - The same, with the rebuild confirm sending `rebuild: true` plus `unlinked_lists: "skip"` (url-as-state). This fails: `model.ts:58-70` refuses that body with 400.
  - Map "Replace them" to `rebuild` (task open question 2's fallback). This is rejected: the words would claim one list's fate while every field is rebuilt.
  - Remove `rebuild` in this major, by the ledger's precedent for unused surfaces before a stable release (raised from `DEPRECATIONS.md`, `cancel-by-collection-route`).
- **Decision:**
  - Add `replace` to `UnlinkedListsAnswerSchema` and to the wire union.
  - In `ReconcileWalk.planPerLocale`, an unmatched list's answer is its own per-address answer if given, otherwise `replace` when the run-level answer is `replace`. That reuses the existing per-list branch: `replacedLists` plus `mirror()` of that list only, so it is neither reported nor widened to the whole document (`DataReconciler.stage.ts` widens everything only for `rebuild`).
  - Keep → `skip` (omitted from the body), Add after → `append`, Replace → `replace`. The mapping lives in `collectionEnqueue`; the client type drops `rebuild`.
  - The rebuild behind the arrow sends `{ rebuild: true }` alone, as `scopeOf` already does.
  - `rebuild` stays accepted with its meaning. Its future is the owner's (Open questions).
  - CT1: one new enum member, additive.
- **Consequences:**
  - A run-level `replace` mirrors every unmatched list in the document, whatever the run's field selection. That matches how the panel counts them (`selection: "all"`).
  - Batch requests still refuse per-address answers.
  - A host that adopts `replace` on `/enqueue-list` holds a published value from then on.
  - Queued runs store `replace`. A rollback to a version without it reads those runs as the default policy (Keep), silently, through `listsFromStore`. Their unmatched lists are kept rather than replaced, and nothing is lost.
- **Reversible:** yes — removing the member needs the queue drained of `replace` runs (they would run as Keep) and is breaking for any host that adopted it. In the 1.0 prerelease line nobody outside is known to.
- **Guarded by:** the checks listed below.
  - Reconciler tests in `DataReconciler.rows.test.ts`, added in step 3:
    - a run-level `replace` mirrors each unmatched list and leaves matching lists untouched;
    - `widened.everything` is false;
    - a per-address `append` still wins.
  - An enqueue model test that `replace` parses on `/enqueue-list`, and the existing test that `unlinked_lists` beside `rebuild: true` is refused.
  - A type-level test that the zod enum's inferred type equals `EnqueueCommon["unlinked_lists"]`, so the two spellings cannot drift (ST4) (step 3).
  - An enqueue body test for the three answers (AC12, step 6).

#### D6. The collection run bar, the rebuild and clearing what was queued

- **Context:**
  - R6, R7, R14, R20, S6 and S9.
  - `RunBar` is bound to one document: `BarState` and `RunPlan` come from `DocumentTranslationState`, and `RunCommands` from `useRunCommands(DocumentAddress)`.
  - Its one rebuild dialog serves both `IdleControls` and `FailedControls` through one `rebuild` menu item (`RunBar.tsx:98-130`, `IdleControls.tsx:48-72`).
  - `ConfirmDialog` takes words and handlers. Its opener must stay mounted while it is open (task A's D4 consequence).
  - The enqueue answer names `refused` and `busy`.
  - A list enqueue is refused above `maxDocumentsPerRequest`, which the admin does not know.
  - The list wire carries no drift.
- **Options considered:**
  - Extract `RebuildStart` (split button + menu + dialog) into `features/run-bar` for `RunBar` and the bulk widget; pairs = documents × locales whose target is behind; enqueue in a mutation scope (server-cache-first).
  - Extract `RebuildConfirm` (a dialog with words) into `features/run-bar`; a widget `CollectionRunBar` from `BarLine`, `SplitButton` and `RunButton` (url-as-state).
  - Compose in the widget from `BarLine`, `SplitButton`, `TranslateButton`, `InfoPopover` and `ConfirmDialog`; pairs as an upper bound; queued documents removed from the cache optimistically and re-added on failure (optimistic-local).
- **Decision:**
  - Compose in the widget: `widgets/bulk-translation-dashboard/ui/CollectionRunBar.tsx` (optimistic-local's composition).
    - `BarLine` is exported from `features/run-bar/index.ts` and reached through the barrel.
    - The main command is `TranslateButton` ("Translate · P", busy while the enqueue is pending).
    - The menu holds "Rebuild from the source…" ("Translate every field anew and replace every list").
    - The notes go in an `InfoPopover` Help beside the line.
    - The bar owns `asking`, so the `ConfirmDialog` renders in the overlay slot with the split button still mounted.
  - The words live in `entities/translation/model/rebuildConsequences.ts`: "Rebuild N <noun> from <original>?", the loss sentence, "Keep", "Rebuild N <noun>".
  - Rejected extractions:
    - `RebuildStart`: it splits `RunBar`'s one dialog between idle and failed controls, or drags `FailedControls` into the new part, for a second caller whose state type differs (ST1 nominal only, ST5 no constraint).
    - `RebuildConfirm`: a pass-through over `ConfirmDialog` (the repository rule against same-argument wrappers; ST5).
  - The line reads "N <noun> · L locales". Pairs = documents to queue × ticked locales, shown as an upper bound: the list wire cannot tell which pairs are behind, and the server's behind-only rule decides.
  - Translate is not operable, with its reason, when:
    - no locale is ticked;
    - the list-state read is pending or failed;
    - the documents to queue exceed `maxDocumentsPerRequest`. The limit reaches the admin as an additive `TranslateKitConfig.maxDocumentsPerRequest`, filled in `plugin.ts` from settings.
  - The enqueue is not optimistic:
    - On success, the repository removes the documents sent minus `refused` minus `busy` (R20), and the list-state keys are invalidated.
    - On failure, nothing is removed: the error is in the bar, and the selection, Into and answer are kept (UI6).
    - Rejected: optimistic-local's optimistic removal. Its re-add by union would also re-add a document the editor removed while the request was in flight (UI5).
    - A second press is swallowed by the busy button, so no enqueue scope is needed (ST5).
  - The run bar and its notice line sit directly under `PanelHeader`, before the body, where the document panel puts its `RunBar` (owner's decision 2026-12-09). The drafts sentence moves to `CollectionPanel`'s footer, which keeps only that sentence.
  - Deleted with this step: `PanelActions.tsx`, `NothingSelected.*`, `UnlinkedSection.tsx`, `batchOptions.ts`, and `shared/ui/Confirm/`, which loses its last caller.
- **Consequences:**
  - The bulk bar and `RunBar` each hold a small open-state for their own dialog with their own words. The shared part is `ConfirmDialog` itself.
  - The pairs count can be higher than what is queued. The bar says what the server reported after it answers.
  - Documents that are refused or busy stay selected, with a line.
  - `TranslateKitConfig` grows one number.
- **Reversible:** yes — client composition plus one additive config field.
- **Guarded by:** the checks listed below.
  - `designRulesHold.test.ts`, step 6:
    - `BULK_PANEL_ICON_IMPORTS_TO_MIGRATE`, `BULK_PANEL_BUTTON_RULES_TO_MIGRATE` and `BULK_PANEL_RADIOS_TO_MIGRATE` become empty;
    - the rule "leaves the inline Confirm to the bulk panel alone" becomes "no `ui/Confirm/` import", with the folder gone;
    - a directory check finds no new folder in `shared/ui` (AC22).
  - `CollectionRunBar` component tests, step 6:
    - one line under the panel's header, with the notes only behind Help, and the drafts sentence in the footer (AC19);
    - the arrow opens the dialog over the panel; Keep sends nothing; Rebuild sends `{ rebuild: true }` and nothing else (AC11);
    - no "Only what is behind" control, and the default body carries the `stale` rule (AC10).
  - The R20 test: refused and busy stay, queued leave, rows stay ticked (AC23).
  - The over-limit reason.

### The minor decisions

- **D7 — labels.**
  - `.server.tsx` resolves `labels.singular` and `labels.plural` with `getTranslation(label, props.i18n)` into strings, passing `null` when unset.
  - `model/collectionWords.ts` builds the heading "Translate <plural>", "Translate N <noun>", the toolbar and the dialog nouns through `shared/lib/text/plural.ts`. "document"/"documents" appear only when no label is set (R10, AC15).
  - NX5 (advisory): only strings cross.
- **D8 — titles.**
  - `useListView`'s `ListRow.title` becomes `string | null`, and `titleOf` no longer returns the id. The status cell adds no fallback because it does not show titles.
  - The display name, in `ui/useDisplayTitles.ts`, is derived:
    1. the stored title;
    2. for entries stored as `null`, a default-locale title from `CollectionDocumentsRepository.titles` (chunks of ≤100, query cache, never written back to storage);
    3. "Untitled · <id>", which also shows while that read is pending or after it fails (R15, AC20).
  - A deleted or unreadable document keeps its stored title and is marked "Not available" (HC6).
- **D9 — Run now racing the scheduler (R16), and Run now or Retry on a run whose job is gone.** Decided by the owner on 2026-12-09, after the round-2 seam trace.
  - **History.** The first answer was 204 for every `not_found` / `already_completed`, which silenced Retry (round-1 Finding 5). The second answer decided from the rows read before the call. It could not tell the race from a queued run whose job was deleted, and answered 204 to every Run now on that run (round-2 Finding 1). It also made the run route a fifth place that names run outcomes (round-2 Finding 6).
  - **Rule.** The answer comes from the run's stored state, not from what the runner returned. The runner's `not_found` / `already_completed` (`handler.ts:66-67`) says only that it found no job it could run; the stored state says why.
    - **Running, or no shown state** (delivered, or nothing left to show) → `204`, no line. The queue took the run while the request was on its way.
    - **Queued** → `409`, "This run has lost its job — cancel it, then start the translation again." The rows are still pending and no job exists, so the scheduler will never pick the run.
    - **Failed** (at least one row failed or abandoned, none pending or running) → `409`, "This run can no longer be retried — start the translation again."
  - **How the state is read.**
    - Only on `not_found` / `already_completed`, the handler reads the document's rows again with the same `findByDocument`, keeps the rows of the handle it asked the runner about, and maps them with `reportedRuns`.
    - The status comes from `documentRunStatusOf(reported)`, a function extracted in `server/modules/runs/runStateOf.ts` from `documentRunStateOf`, which then calls it. It holds the one existing order: any `running` → `running`; any `pending` → `queued`; any row not delivered → `failed`; otherwise `null`. It takes only the rows, because the status does not depend on the configured locales or the shown window.
    - `documentRunStatusOf` is exported through `server/modules/runs/index.ts`, its second caller being outside the module.
    - The handler does not name outcomes or row fields. A new outcome is classified once, in `runStatus.ts` and `runStateOf.ts`, as today (round-2 Finding 6: four places, not five).
  - **Why a second read is safe now.** The round-1 adjudication rejected a re-read because a run the scheduler fails during the request would get a false 409 on Run now. That case no longer holds: the re-read runs only after the runner found no job, or a completed one, so `runner.run` cannot run that run again either. The 409's words are true.
  - **Unchanged:**
    - the `404` at `:48` (no run row), whose words are now true;
    - the `429` for `already_running`;
    - the fall-through for other runner errors at `:74`, noted for later.
  - **The client does not change.**
    - `useRunCommands` keeps no `not-found` special case.
    - `204` settles, and `onSettled` refreshes.
    - `409` maps to reason `rejected` with the server's message (`createRequest.ts:22-28, 36-41`). It reaches the bar's line on both Run now and Retry.
  - **Why this option.** Each status names one cause, and the server is the only side that knows it (ST4). The route reads the state the panels already show, so the editor's line and the bar agree.
    - A 404 with a message for a dead run was rejected: it puts two causes on one code.
    - A client-only mapping per command was rejected: it leaves the documented route answering "No run found" for a run that exists.
    - Deciding from the rows read before the call was rejected: round-2 Findings 1 and 6.
  - **Cost.** One more read of the document's run rows, only on the two runner answers that used to give 404.
  - **Contract:** not additive (CT1). On a documented route, 404 becomes 204 in the race and 409 for a queued or failed run whose job is gone. The proposed README line is below (open question 10).
  - **Reversible:** yes. A status change on a prerelease route, with no stored data.
  - **Guarded by** (step 7):
    - `run-translation/__tests__/handler.test.ts`, as a table. "After" is the rows the second read returns:

      | Runner answer | Rows after | Status |
      |---|---|---|
      | `not_found` | one running | 204 |
      | `already_completed` | all delivered | 204 |
      | `not_found` | pending before, delivered after (the race) | 204 |
      | `not_found` | all pending (job deleted) | 409, lost-job message |
      | `not_found` | failed and pending | 409, lost-job message |
      | `not_found` | one failed, one delivered | 409, retry message |
      | `not_found` | two failed | 409, retry message |
      | `not_found` | all cancelled | 204 |
      | — | no row | 404 |
      | `already_running` | — | 429 |

    - `runs/__tests__/documentRunStateOf.test.ts`: the existing cases keep passing, and `documentRunStatusOf` gives the same status for each.
    - A run-bar test over a fake repository:
      - Run now answered 204 shows no line;
      - Run now answered 409 shows the lost-job message;
      - Retry answered 409 shows the retry message;
      - Run now answered 404 shows "No run found for this document".
- **D10 — selected mark.**
  - `TranslationStatusCell` reads `useSelectedIds(collection)` from `entities/bulk-selection` and renders "Selected" with a check icon.
  - The one shared `QueryClient` updates it as soon as the panel writes. No widget imports another.

### Build sequence

1. **The selection repository.**
   - Build `entities/bulk-selection` with:
     - the synchronous interface and `SelectionEntry.types.ts`;
     - the sessionStorage implementation: a user-keyed `v1` key; a zod read; corrupt data read as empty with the key removed; a memory backing with `persisted: false`; the quota refusal; the sweep of other users' keys; no storage touched in the constructor;
     - the in-memory fixture and the shared contract suite;
     - the context, `useBulkSelection` and `useSelectedIds`;
     - `useBulkSelectionWrites`, with `scope` and an `onSuccess` that writes the returned list.
   - Mount the provider in `CacheProvider`, with the user id from `useAuth`. The seam trace confirmed that the auth provider is its ancestor.
   - Add the Finding 7 rule (D1) and its provider test.
   - Unblocks steps 4–6 · covers: R2 · one task · incremental
2. **The view read and the collection documents repository.** Two parts, built in order.
   - **2a. The server route.**
     - Build `server/features/get-view-documents/{route,handler,model,index}.ts`, `types/wire/ViewDocuments.ts` and `ENDPOINTS.viewDocuments`.
     - Register the route in `createTranslationRoutes.ts` with `availableCollections` and `maxDocumentsPerRequest`.
     - Add D2's handler test, with the round-2 Finding 2 case: `req.locale` set to the asked locale before the base filter.
     - Add `TranslateKitConfig.maxDocumentsPerRequest`, filled in `plugin.ts` (moved here from step 3).
   - **2b. The client repository.**
     - Build `entities/collection-documents`:
       - `matching` over the plugin request, with `signal`;
       - `titles` over REST, with `draft=true` and `fallback-locale=none`;
       - zod at the edge, the fixture and the contract suite.
     - Add its provider to `CacheProvider` with `{ plugin, payloadRest }`.
     - Change `useListView`: it exposes the raw `query` and stops merging; `title` is `null` for `useAsTitle: "id"`; rows without an id are skipped.
     - Move `useViewIds` and `CancelViewStep` to `matching`, with the live-narrowed `where` and the refusal above M.
     - Delete `shared/api/findMatchingIds.ts` and its test, and add the import-search guard.
   - 2a depends on no client step · unblocks steps 4–5 · covers: R5 · one task · incremental
3. **Server and core.**
   - `replace` in `listPolicy.ts`, `ActionBodies.ts` and the `ReconcileWalk` run-level branch, with reconciler, model and type-equality tests.
   - Move `localeRowsOf` to `server/features/_lib/localeRows.ts`.
   - In `get-list-state`:
     - the `unmatched` flag in `model.ts`;
     - `unmatchedCounts.ts`, with the batched latest-version read as the caller;
     - `unmatchedLists?` on the wire;
     - the schema map in `GetListStateConfig`;
     - handler tests, including the two Finding 6 cases (D4).
   - The hand-off carries the proposed `DEPRECATIONS.md` entry below, not applied.
   - Unblocks steps 5–6 · covers: R8, R9 · one task · incremental
4. **One-way sync, freeze and mark.**
   - `model/tickChanges.ts` (now reporting the change kind), `model/freezeEdge.ts`, and `ui/useFollowListSelection.ts` in `useLayoutEffect`.
   - `ui/useFreezeView.ts`: the abort-token mutation, with the line derived through `useMutationState`. The bound comes from `totalDocs`.
   - The shell `BulkTranslationDashboard.tsx` → `ui/BulkPanelHost.tsx`.
   - The widget is off in three places:
     - trash, decided in `.server.tsx` from `params.segments`;
     - a grouped list;
     - a drawer, where the cell draws no mark.
   - `ListRow.title` becomes `string | null`.
   - The "Selected" mark in `TranslationStatusCell` (AC7).
   - The round-2 build notes on D2: `selectAll` counted as ticks in rule 1 (Finding 3), and the freeze's user check before its write (Finding 5, with D1).
   - Tests:
     - the installed-provider sync test, with the locked-page case and the user-change case;
     - the drawer test;
     - the `.server.tsx` trash test;
     - `listSlotSites.test.ts`;
     - the `designRulesHold.test.ts` rule against `setSelection(` and `toggleAll(`.
   - Walks:
     - tick across two pages, search, filter, untick;
     - "Select all" on a collection with drafts and a `baseListFilter`, then a page change during the read;
     - the relationship "choose" drawer;
     - the trash view;
     - a grouped list.
   - Needs steps 1 and 2 · covers: R3, R4, R5 · one task · incremental
5. **The non-modal panel shell.**
   - The `SideDrawer` `variant` union:
     - `useTuckOnOutside.ts` with React-tree containment;
     - scoped Escape, `inert` and the restore button;
     - the focus rules, and D3's tests.
   - The toolbar `TranslateButton` toggle with `aria-expanded`, at the left edge.
   - Labels through `.server.tsx` and `collectionWords`.
   - The Documents section:
     - rows, the "this page" pill and the remove `IconButton`;
     - "Add all N the list shows", wired to `useFreezeView`. It is not operable above M or in a grouped list, and shows the reason;
     - "Clear selection", the counts and "Not available".
   - `useSelectionListState` with the flag on, in chunks; `useDisplayTitles`; the AC24 failure line; the storage line; the footer.
   - `NothingSelected.*`: `CancelViewStep.tsx:10` still imports it. Fold its body into `CancelViewStep`, its last caller, then delete it.
   - Walks:
     - an outside click or focus tucks the panel, while a click in the Help or the split menu does not;
     - the Escape order;
     - `CancelViewStep` opened over a tucked panel;
     - switching to another collection's list (open question 6).
   - Needs steps 1–4 · covers: R1, R10, R11, R12, R13, R15, R17 · one task · incremental
6. **Bar, options, answers and rebuild.**
   - `CollectionRunBar` with `BarLine` (barrel export), `SplitButton`, `TranslateButton`, Help and the rebuild `ConfirmDialog`. The batch rebuild words go in `rebuildConsequences.ts`.
   - `IntoSection` without the two ticks.
   - `UnmatchedAnswersSection`:
     - built over `ChoiceGroup`, with `KEEP_LABEL`, `ANSWER_LABEL`, the batch consequence, `UnmatchedTag` and `BlockExample`;
     - `model/unmatchedListsOf.ts` (Finding 6, D4);
     - the answer mapping in `collectionEnqueue`.
   - Pairs; the over-limit reason; R20 clearing from `refused` and `busy`.
   - Translate not operable while a freeze is pending, with its reason, and its test (round-2 Finding 4).
   - The Finding 6 section test.
   - Delete `PanelActions.tsx`, `UnlinkedSection.tsx`, `batchOptions.ts` and `shared/ui/Confirm/`, and empty the `designRulesHold` migration lists.
   - The hand-off carries the proposed README text below; `README.md` is unchanged (AC27).
   - Walk: stop before confirming a Rebuild.
   - Needs step 5 · covers: R6, R7, R8, R14, R17, R20, R21 · one task · incremental
7. **The Run now race and the dead run.**
   - Extract `documentRunStatusOf` in `runs/runStateOf.ts`; `documentRunStateOf` calls it; export it from `runs/index.ts`.
   - The `handler.ts` rule: on `not_found` / `already_completed`, re-read the handle's rows and answer from `documentRunStatusOf` (204 / 409 lost job / 409 retry).
   - The handler table test, the `documentRunStateOf` test addition and the run-bar test (AC21), replaying the triggering trace and round-2 S7 paths B, C and D.
   - `useRunCommands` is unchanged.
   - covers: R16 · one task · incremental

Order:
- Steps 2a, 3 and 7 depend on no client step and can go first.
- 2b needs 2a.
- Step 4 needs steps 1 and 2.
- Step 5 needs steps 1–4.
- Step 6 needs step 5.

### Open questions / unresolved

1. **The default answer for blocks that don't match in a batch.**
   - The document panel requires an answer before Translate. The bulk panel had a `skip` default.
   - Assumed: Keep them as they are, preselected — owner to confirm.
   - Blocks nothing; step 6 builds the assumption.
2. **The `rebuild` spelling of `unlinked_lists`.**
   - The package is `1.0.0-next.20`, the value is undocumented, and the ledger's precedent removes unused surfaces before a stable release.
   - Assumed: kept accepted in this change, ledger entry `planned` — owner to confirm, or to remove it in this major. Removing it would make a queued `rebuild` run read as Keep.
   - Blocks nothing.
3. **Framing gap: the toolbar's Cancel and Translate act on different selections.**
   - Cancel acts on Payload's ticks or the whole view (`CancelQueued`, `CancelViewStep`). Translate acts on the panel's selection.
   - Assumed: unchanged in this task — owner to confirm.
4. **Framing gap: the enqueue limit.**
   - A frozen view can exceed `maxDocumentsPerRequest`, default 500.
   - Assumed — owner to confirm:
     - a freeze above the limit is refused, and the page ticks are still added;
     - Translate is not operable above the limit;
     - the counts wait until the selection fits.
   - Chunked enqueues were not taken: they would make one action half-succeed (CT5).
5. **Unticking "Select all" in the list.**
   - Unticking "Select all", or a row under it, before the freeze's read answers drops the freeze, and only the page's untick applies.
   - After the read answers, the frozen view stays until removed in the panel or cleared.
   - Assumed: acceptable — owner to confirm.
6. **The widget across a collection switch.**
   - A page, search, filter or sort change does not remount the widget (seam trace, settled from `layout-router.js:361-385`).
   - Still open: whether switching to another collection's list keeps the same widget instance. `createSegmentKey` drops param values.
   - Walked in step 5. If the instance is kept, the follower's baseline resets on a collection change.
   - May add work to step 4.
7. **The Keep answer's example.**
   - `BlockExample` takes `append | replace`.
   - Assumed: Keep shows its consequence line and no example — owner to confirm.
8. **The design-system artifact** (task open question 7). It has still not been compared against the panel; carried to the owner.
9. *(settled by the seam trace)* Payload's auth provider is an ancestor of the plugin's admin provider (`next/dist/layouts/Root/index.js:127-137`, `ui/dist/providers/Root/index.js:81-99`).
10. **`/run` changes status in two cases on a documented route.**
    - 404 → 204 when the queue took the run during the request.
    - 404 → 409 when a queued or failed run's job is gone (owner's rule, D9).
    - Assumed: acceptable on the 1.0 prerelease line, with the README line below — owner to confirm.
11. **A "Select all" still in flight across a list change.**
    - Its read survives a page or search change and lands.
    - Assumed: yes, the snapshot was asked for (S4) — owner to confirm.
12. **Cancel by view stops fewer runs than before.**
    - It now stops runs only among the documents the list shows: its base filter, its drafts.
    - It refuses before confirming when more than M live documents match.
    - Assumed: correct — owner to confirm.
13. **Where the bulk widget is off.**
    - No bulk widget in the trash view or in a relationship field's "choose" drawer.
    - No "Selected" mark in that drawer.
    - In a grouped list the ticks are not followed and "Add all N" is not operable.
    - Assumed: acceptable — owner to confirm.
14. **Not knowable from the model; walked in step 4.**
    - Whether the route's read and the list's read agree on a real host with drafts and `baseListFilter`. Both use the same arguments, so they should.
    - Pinned by `listSlotSites.test.ts` against the installed dist.
15. **Two "Select all" freezes in flight from two views** (round-2 seam trace, open question 2).
    - Assumed: an untick withdraws only the freeze started from the current `query`; a freeze from an earlier view stays — owner to confirm.
16. **Cancel by view with no `query.where`** (round-2 seam trace, open question 3).
    - Assumed: the client omits the absent member from the `and` — build detail in step 2b.

### Accepted deviations (if any)

None.

### Proposed text (for the owner to place; not applied)

**README.md, "What you can do", replacing the "Translate a collection" bullet:**

> - **Translate a collection** — tick documents in the list; the pick is kept for the collection in this browser tab across pages, searches and filters, and the list's "Select all" adds every document the list shows at that moment, up to `maxDocumentsPerRequest`; above that only the rows on the page are added. **Translate · N** at the left of the toolbar opens a panel beside the list; clicking or tabbing back into the list slides it half aside, and **Show · N selected** brings it back. Pick the locales and press Translate: with `provenance` on, only what is behind the original is translated; documents already being translated are skipped. The arrow next to Translate rebuilds the documents from the original instead, after a dialog names what is lost. When some picked documents hold lists whose blocks don't match the original, choose to keep them as they are, add the original's blocks after them, or replace them. Translations are saved as drafts. Queued documents leave the pick, and their rows stay ticked in the list. A picked row shows **Selected** in the Translations column. At most `maxDocumentsPerRequest` documents are translated at a time. The bulk toolbar's Cancel stops the queued or running runs of the ticked documents. With nothing ticked, it first names how many runs the documents in the current view hold, as the list shows them, and stops them only after you confirm. A locale already being translated finishes. The panel is not offered in the trash view or in a relationship field's list drawer.

**README.md, the routes table row for `/run`:**

> | `POST` | `/run/:collection_slug/:collection_id` | Run a document's queued translation now. Payload Jobs runner only. Answers `204` also when the queue already started or finished that run; `409` when the run is still queued or ended in failure but its job is gone, so it can't be run again — cancel a queued run, then queue the translation again; `404` when the document has no run. |

**README.md, after the paragraph on the enqueue routes' fields (line 321), only if the owner wants the batch answer documented:**

> `/enqueue-list` also takes `unlinked_lists` for lists whose blocks don't match the original: `"skip"` (the default) leaves them as they are, `"append"` adds the original's blocks after them, `"replace"` replaces them with the original's blocks. It cannot be sent with `rebuild: true`.

**docs/DEPRECATIONS.md, a new entry:**

> ### unlinked-lists-rebuild
>
> - **What:** `unlinked_lists: "rebuild"` on `POST {basePath}/enqueue` and `POST {basePath}/enqueue-list`.
> - **Status:** planned
> - **Deprecated:** 2026-12-09 / PR #<n>
> - **Replacement:** `"replace"`, which replaces only the lists whose blocks don't match the original; or `rebuild: true`, which translates the whole document anew.
> - **Why:** the value rebuilt the whole document whenever one list did not match, so it said less than it did. The admin's bulk panel no longer sends it.
> - **What a host must do:** nothing, unless it sends `"rebuild"` itself. A run queued with it keeps its meaning.
> - **Code refs:** `src/core/domain/row-pairing/listPolicy.ts`, `src/core/translation-pipeline/stages/data-reconciler/DataReconciler.stage.ts`

### Rejected / grafted (for the record)

Scores against the ask (H/M/L):

| Axis | server-cache-first | url-as-state | optimistic-local |
|---|---|---|---|
| requirement-coverage | H | H | H |
| placement | H | M | H |
| dependencies | H | H | H |
| abstractions | M | M | H |
| dataflow-state | H | L | M |
| state-kind | H | M | M |
| screen-states | H | H | H |
| mutation-feedback | H | H | M |
| sync-lifetime | M | M | H |
| contract-shape | H | M | H |
| versioning-compat | H | H | H |
| failure-backpressure | M | H | M |
| trust-boundary | M | M | M |

Spine: **server-cache-first**. It has single ownership, nothing optimistic, and it relied on the one shared cache, which exists.

**Disqualified or rejected**
- url-as-state D1, panel mode and Into in the selection record — disqualified: reopens S2 (id + title per collection) and ST6.
- url-as-state D1/D10, the module-level emitter — rejected: built on its F2, which is wrong in effect (`plugin.ts:337-347` mounts `CacheProvider` once); a second notification path for one value (ST4, ST5).
- url-as-state D5, the rebuild confirm sending `rebuild: true` with `unlinked_lists: "skip"` — disqualified (contract): `enqueue-translation/model.ts:58-70` refuses it with 400.
- url-as-state D6, `RebuildConfirm` — rejected: a pass-through over `ConfirmDialog` (ST5, the repository rule against same-argument wrappers).
- server-cache-first D6, `RebuildStart` — rejected: splits `RunBar`'s one dialog between idle and failed controls for a second caller with another state type (ST1 nominal only, ST5).
- server-cache-first D1, add throwing when storage is unavailable — replaced by url-as-state's memory backing with a line (AC25, UI6).
- server-cache-first D1, query keys without the user id — corrected: one `QueryClient` lives across sign-ins in a tab.
- server-cache-first D2, the two-commit quiet window — rejected: it ignores a real untick inside the window and rests on a fixed order.
- server-cache-first D6, pairs "whose target is behind" — not computable: the list wire carries no drift (`ListTranslationState.ts:4`). Kept as an upper bound.
- optimistic-local D1, `initialData` from storage — rejected: both components render on the server first, where storage is absent, so the first client render differs.
- optimistic-local D1, optimistic cache with inverse operations — rejected: a second copy (ST4) and owed rollbacks (UI5) for no visible gain over a synchronous store.
- optimistic-local D6, optimistic enqueue removal — rejected: its re-add by union restores documents removed while the request was in flight (UI5).
- optimistic-local, the silent memory degrade — rejected: the loss must be visible (UI6).
- Every option's serialised list-query key for the tick rule — corrected to `query` identity: Payload resets on identity (`Selection/index.js:193-196`; `ListQuery/index.js:79`).
- Every option's DOM containment for "outside the panel" — corrected to React-tree containment: the split menu and the Help portal to `body` (`MoreMenu.tsx:48`, `InfoPopover.tsx:49`).
- Every option's batched content read without `latestOf` — corrected: counts must agree with the document panel on drafts (`documentLocale.ts:25-33`).
- Every option's per-list `consequenceOf` in the batch — not possible: row counts are not on the list wire. A batch consequence function is added beside it.

**Grafted**
- From optimistic-local:
  - the `resetPending` baseline and the test over the installed `SelectionProvider` (D2);
  - the `collection-documents` entity (D2);
  - `keepOpenFor` as a ref and the toggle's three transitions (D3);
  - composing the bar in the widget, upper-bound pairs, and clearing only what was queued (D6);
  - the chunked selection read in `entities/translation/queries` (D4).
- From url-as-state:
  - the discriminated `variant` union, `inert` on children only, and focus on a user-initiated open (D3);
  - the sweep of other users' keys, the memory backing with `persisted: false`, and the quota refusal (D1);
  - the freeze as a mutation shared with "Add all" (D2);
  - `localeRowsOf` moved to `_lib`, and a count failure dropping only the field (D4);
  - a bound on the freeze, re-based on the enqueue limit.
- From server-cache-first:
  - the synchronous read-modify-write repository, the scope and no optimistic update, the entity layout, the fixtures and the contract suite (D1);
  - the D9 server-side fix and the D10 mark.
- Missed-shape check: no shape in the companion list met both conditions (a decision point and a named constraint that no option already answered). None raised.

### Second pass after the seam trace (for the record)

The seam trace reopened D2 and D9. Each went back through three candidates (server-cache-first, url-as-state, optimistic-local) and an adjudication.

**What each finding got:**
- Finding 1: the list's own read moved to the server.
- Finding 2: the widget is off in the drawer and the trash view, and the follower is off in a grouped list.
- Finding 3: the freeze is keyed to the editor's edge into `allAvailable`, with a token in an `AbortController`.
- Finding 5: the run handler decides 204 or 409 from the rows it read before the call. Superseded in the third pass (D9).
- Findings 4, 6 and 7: build notes on D2, D4 and D1.

**Scores (H/M/L):**

| Axis | D2 A | D2 B | D2 C | D9 A | D9 B | D9 C |
|---|---|---|---|---|---|---|
| requirement-coverage | H | H | H | H | H | H |
| abstractions | M | H | M | H | H | M |
| state-kind | H | H | M | — | — | — |
| screen-states | M | M | H | M | H | H |
| mutation-feedback | H | M | H | M | H | H |
| contract-shape | M | H | M | M | H | L |
| versioning-compat | H | H | H | M | M | H |
| failure-backpressure | M | H | M | H | M | H |
| trust-boundary | M | H | M | H | H | H |

Legend: A is server-cache-first, B is url-as-state, C is optimistic-local.

**Rejected, D2:**
- Every candidate's withdraw on Payload's reset. It silently drops a "Select all" when the editor pages during the read (UI6, S4).
- The bound chosen or left out by the client (A and C). CT6 and the trust boundary: the server owns the bound.
- `truncated` without `total` (A).
- `limit` in the answer, a second copy of M (B, ST4).
- `docs: []` over the bound (B). It cannot be told from a real zero.
- A design rule that `count` is never read (B). `CancelQueued.tsx:85-86` reads it legitimately.
- A stored `FreezeStatus` (C, UI4).
- GET with `where` in the URL (C). The Cancel read carries up to M ids.
- "Superseded by a newer start or unmount" (C, UI6).
- A pathname check for trash (C). Replaced by server `params.segments`.

**Rejected, D9:**
- Re-reading the rows after the runner answers (B). It gives a false 409 when the scheduler fails the run during the request.
- A 404 with a message for a dead run (A). It puts two causes on one code and gives wrong words in the mixed failed-and-queued case.
- A client-only mapping per command (C). The documented route would keep answering "No run found" for a run that exists.

**Grafted:**
- D2, spine B:
  - from C: the server merges the search, `useListView` stops merging, `useLayoutEffect`, `useSelection().totalDocs`, `docs: null`, and trash coverage;
  - from A: the write inside the freeze after the withdraw check, and no cell mark in a drawer.
- D9, spine B: from A, the decision from the rows read before the call, with no new file. Superseded in the third pass (D9).

**Raised at adjudication:**
- keep the freeze across Payload's reset;
- narrow Cancel's view read to live ids;
- detect trash from `params.segments`;
- turn the follower off in a grouped list.

**Missed-shape check:** none raised.

### Third pass after the round-2 seam trace (for the record)

The round-2 seam trace closed all seven round-1 findings and raised six.

**What each finding got:**
- Round-2 Finding 1 (Run now on a queued run whose job is gone answered 204) and round-2 Finding 6 (the run route as a fifth place naming outcomes): D9 decided by the owner. The route re-reads the run and answers from the shown status the document read already computes. No fan-out was run: the owner's answer is the decision.
- Round-2 Findings 2–5: build notes on D2 and D1, in steps 2a, 4 and 6.
- Round-2 open question 1 (S7 path D): closed by D9's re-read.
- Round-2 open questions 2 and 3: open questions 15 and 16.

**Rejected, D9 (round 2):** deciding from the rows read before the call — it cannot tell the race from a jobless queued run, and it names outcomes in the route.

### Next

Two seam traces have been walked, and this revision answers the second.
- Only D9 changed in this pass. Its seam (run bar → run route → runner and run rows) was traced in both rounds, and the new rule is walked here against S7 paths A–D.
- The design still has more than three seams between parts, and `contract` is loaded, so the rule names a seam trace as the next step. A third trace scoped to D9 alone is optional; the owner may go to step 1.
