## Architecture Design — "Cancel queued" follows the bulk Translate flow

### The ask (ground truth)
The bulk toolbar's Cancel acts on the documents Translate would act on — the ticked rows, or the whole view after a step that names how many runs it stops — carries its count in the label, is disabled when no ticked row is live, is hidden when nothing in the collection is live, sends listed ids instead of `select_all`, and reports the documents the server refused. A client change to one toolbar plus reuse of the existing `GET {basePath}/collection/:collection_slug` read; no new server route.
Requirements: 2026-12-07-cancel-queued-follows-translate.task.md
**Vectors:** structure + ui-state (leading: ui-state) — structure is always in; ui-state because the work is a button and a step with loading, empty, error, disabled and hidden states, and a choice of where each client value lives. `contract` was considered and dropped: the admin and the server ship together in this package, and the public cancel contract does not change (the admin stops using one of its two arms).

NFR dispositions:
- Failure and consistency — decided: a failed collection-status or view-ids read never leaves a confirmable cancel; a failed cancel shows the server's message; a partial refusal shows how many documents were not stopped.
- Security — decided, no change of rights: the scope narrows from the whole collection to what was ticked or confirmed; the collection-status read asks the same `translate` capability as cancel; the toolbar renders only for callers who may `enqueue-list`.
- Migration and rollout — N/A: nothing is stored; the server keeps accepting `select_all`.
- Contract versioning — N/A: no wire change; one route is added to the admin's route table.
- Performance — decided: one extra request per list view for callers who may cancel, polled every 20 s only while it holds a live run.

### Decision points
- D1 [load-bearing] Where the collection's live set lives on the client and how it stays fresh (axis: state-kind · reversible)
- D2 [load-bearing] Who owns Cancel's scope and stages, and how the "nothing ticked" step serves both actions (axis: screen-states · reversible)
- D3 [load-bearing] The repository's cancel surface and the mutation that replaces the collection-wide cancel (axis: abstractions · reversible)
- D4 [minor] Mutation feedback: failure, partial refusal, a disabled button with a reason (axis: mutation-feedback · reversible)
- D5 [minor] Where the derived counts are computed (axis: state-kind · reversible)

### How it lands on the system
- Reuse: the page list read `useListTranslationState` and `liveDocumentsOf` (ticked rows); `useViewIds` (the view's ids, same cache key as Translate); `NothingSelected` and `ViewCountError` (the step); `useActionError` and the toolbar's alert span; `plural`; `useCancelDocumentTranslation` (the mutation to generalise); the `translationKeys.all` refresh; `POLL_INTERVAL_MS`.
- Touch: `src/types/wire/endpoints.ts`; `src/client/entities/translation/{model/TranslationRepository.ts, api/HttpTranslationRepository.ts, queries/translationKeys.ts, mutations/, index.ts}`; the test doubles under `entities/translation/__tests__/`; `src/client/features/locale-actions/ui/useLocaleCommands.ts` (call shape only); `src/client/widgets/bulk-translation-dashboard/ui/{BulkTranslationDashboard.tsx, NothingSelected.tsx, styles.module.scss}`; `src/client/shared/ui/Button/styles.module.scss`; `src/server/features/get-collection-status/handler.ts` (type annotation only).
- Fit: the read and the mutation are entity work (`entities/translation`); the button, its step and its feedback are widget work (`widgets/bulk-translation-dashboard`); the response shape is a wire type (`src/types/wire`).

### The design
- **Abstractions:**
  - `TranslationRepository.cancel({ collection, ids }: CancelDocumentsRequest): Promise<CancelResponse>`, `ids: readonly [DocumentId, ...DocumentId[]]`. Replaces `cancel(DocumentAddress)` and `cancelByCollection`. Invariant: the admin can only send listed, non-empty ids. Callers through the mutation: the document panel (existing) and the toolbar (new) — ST1.
  - `useCancelTranslations()` — `useCancelDocumentTranslation` generalised to `{ collection, ids }`, renamed. Keeps `onSettled: () => refresh()`, which returns the refresh promise, so the mutation stays pending until the reads have refetched. Two callers, one existing — ST1.
  - `TranslationRepository.getCollectionStatus(collection): Promise<CollectionStatus>` — one method added to an existing seam; implemented by the HTTP repository and both test doubles, checked by the contract test.
  - `useCollectionLiveDocuments(collection)` — the read of the collection-status route, `select: liveIdsOf`, so the widget gets a `ReadonlySet<DocumentId>` and never sees the server's status words or the failure entries. It exists for placement (ST2): its key must sit under `translationKeys.all`, which is the entity's.
  - `liveIdsOf(status | undefined): ReadonlySet<DocumentId>` in `entities/translation/model/collectionStatus.ts` — live means `pending | running` (the server's words, not RunState's `queued`); one entry per document across its per-locale rows. Not exported from the barrel: both its uses are in the query file.
  - `NothingSelected` takes `words: StepWords` (heading, what is counted, the note, `confirmLabel(count)`), `count: number | undefined`, `isError`, `onRetry`, instead of the `viewIds` query. `ViewCountError` takes `onRetry`. Two callers: Translate (existing) and Cancel (new) — ST1. `StepWords` lives in `NothingSelected.types.ts`.
  - Wire type `CollectionStatus` in `src/types/wire/CollectionStatus.ts`: `{ failed_window_ms: number; docs: readonly { status: "pending" | "running" | "completed" | "failed" | "abandoned"; collection_id: DocumentId; target_lng: LocaleCode }[] }`, the status union written out, nothing imported from the server.
- **Dependency direction:** `BulkTranslationDashboard.tsx` → `./CancelQueued.tsx` → `./NothingSelected.tsx`, `./useViewIds.ts` (by path, inside the widget). `CancelQueued` → `entities/translation/index.ts` (`useCollectionLiveDocuments`, `useCancelTranslations`, `liveDocumentsOf`) and `shared/` (`Button`, `SideDrawer`, `useActionError`, `useListView`, `plural`). Entity queries and mutations → the repository interface; `HttpTranslationRepository` → `types/wire`. `get-collection-status/handler.ts` → `types/wire/CollectionStatus` (type only, as `get-list-state/handler.ts` already does). Every edge points down; no cycles (ST2, ST3).
- **Placement:**

| Responsibility | Layer | File(s) |
|---|---|---|
| Route entry `collectionStatus` | wire | `src/types/wire/endpoints.ts` — the docblock's list of routes the admin does not call shrinks to the document run-status read and the staleness read |
| Response shape | wire | `src/types/wire/CollectionStatus.ts` |
| Read and cancel methods | entity api/model | `model/TranslationRepository.ts` (interface, `CancelDocumentsRequest`); `api/HttpTranslationRepository.ts` (`getCollectionStatus`; `cancel` with the private `sendCancel` inlined; `cancelByCollection` removed) |
| What "live" means in the status words | entity model | `model/collectionStatus.ts` |
| Key, polling, `select` | entity queries | `queries/translationKeys.ts` (`collection: (c) => [...all, "collection", c]`); `queries/useCollectionLiveDocuments.ts` |
| Cancel mutation | entity mutations | `mutations/useCancelTranslations.ts` (renamed from `useCancelDocumentTranslation.ts`); `useCancelCollectionTranslations.ts` deleted |
| The button, its step, its feedback | widget | new `ui/CancelQueued.tsx`; `ui/NothingSelected.tsx` + `NothingSelected.types.ts`; the dashboard renders `<CancelQueued collection list={list} />` when `abilities.cancel` |
| Disabled-with-reason look | shared ui | `shared/ui/Button/styles.module.scss`: each `:disabled` rule also matches `[aria-disabled="true"]`, hover excludes it; one visually-hidden rule in the widget's `styles.module.scss` |
| Server answer typed against the wire | server, type only | `get-collection-status/handler.ts` payload annotated `CollectionStatus`; no behaviour change |

- **Data flow & ownership** (one owner per value, ST4):

| Value | Owner | Use |
|---|---|---|
| Which documents of the collection are live | collection-status read (server cache) | the only source of shown/hidden (R4) and, ∩ view ids, of the step's count |
| Which ticked rows are live | page list read (existing, passed down as `list`) | `liveDocumentsOf(list.data)` |
| Ticked ids, "every row across pages" | Payload's selection provider | read with `useSelection` |
| View ids | `useViewIds` (existing key, shared with Translate) | enabled only while Cancel's step is open |
| Ticked live ids | derived on render | `selectedIDs.map(String).filter((id) => pageLive.has(id))` |
| View live ids | derived on render | `viewIds.data.filter((id) => collectionLive.has(id))` |
| Step open | `useState<boolean>` in `CancelQueued` | — |
| Refused documents | the mutation's `data` | `cancel.data.refused.length` |

- **ui-state:**
  - State kinds: server cache for the collection live set, the page list state, the view ids and the cancel result; Payload's provider for the selection; the URL for Payload's own search and filters, read through `useListView` and never copied (UI2); local state for `open` only. No client store, no copy of server data (UI1); every count derived (UI4). Nothing new goes into the URL: a link must not reopen a destructive confirmation with a count that has expired, and the selection is per page anyway.
  - Button states:

| # | Situation | What the user sees and can do |
|---|---|---|
| 1 | No `cancel` ability | Not rendered |
| 2 | Collection read loading, first time | No button; the toolbar shifts when it appears |
| 3 | Collection read failed, no data | No button; `role="alert"` "Couldn't check for queued runs." with Try again (refetch) |
| 4 | Collection read holds nothing live | Hidden (R4); appears on the refetch that holds a live run |
| 5 | Something live; nothing ticked, or every row ticked across pages | Enabled "Cancel queued", `aria-haspopup="dialog"`, `aria-expanded`; click opens the step |
| 6 | Rows ticked, list read loading | `aria-disabled`, reason (`aria-describedby`, visually hidden) "Checking the ticked documents…" |
| 7 | Rows ticked, list read failed with no data | `aria-disabled`, reason "Couldn't read the ticked documents' state." |
| 8 | Rows ticked, none live | `aria-disabled`, label "Cancel queued", reason "None of the ticked documents has a queued or running run." |
| 9 | Rows ticked, K live | Enabled "Cancel K queued"; click sends exactly those K ids at once |
| 10 | Cancel in flight | `aria-disabled` + `aria-busy`, reason "Cancelling…"; lasts until the reads have refetched |
| 11 | Stale data after a failed refetch | The button follows the stale data; the step refuses to confirm |

  - Step states (own `SideDrawer`, own `headingId`, the dialog semantics Translate's has):

| Situation | What it shows |
|---|---|
| Counting | view ids or collection read loading: "Counting", confirm disabled |
| Error | either read failed, including a failed refetch over stale data: `ViewCountError` with Try again refetching both; no confirm button |
| Zero | "Nothing queued or running in this view"; confirm disabled |
| Ready | "N runs, queued or running, in this view of {collection} — the current search and filters, not the whole collection. A locale already being translated finishes." Confirm "Stop N runs" |
| Every row ticked across pages | The same step; the lead says every row is ticked and the "pick them in the list" way is left out (derived from `useSelection().selectAll` at render) |
| Confirm | Closes the drawer and starts the mutation; feedback moves to the toolbar |

  - Mutation feedback: nothing optimistic, so there is no rollback to name (UI5). Success shows no message: the mutation settles only after the reads refetch, so the label recounts or the button hides in the same render. Failure: `role="alert"` with the server's message through `useActionError`; counts never moved and the selection is kept (UI6). Partial refusal: `role="status"` "1 document not stopped: you may not cancel runs another user queued." (`plural`), replaced by the next cancel.

### Requirement coverage
| R | Design element |
|---|---|
| R1 | `CancelQueued` picks the scope on click: ticked rows act at once; every row across pages and nothing ticked open the whole-view step |
| R2 | Ticked live ids = ticked ∩ `liveDocumentsOf(list.data)`; `aria-disabled` with a reason at zero (button state 8) |
| R3 | Shared `NothingSelected` with the cancel words; count = view ids ∩ collection live; the request is sent only from confirm |
| R4 | Shown only while `useCollectionLiveDocuments(collection).data.size > 0` |
| R5 | Ticked case "Cancel K queued"; with nothing ticked the label reads "Cancel queued" and the step names the count — assumed, owner to confirm (Open question 1) |
| R6 | `ENDPOINTS.collectionStatus` + `getCollectionStatus` + `useCollectionLiveDocuments`; the page list read for ticked rows; no new server route |
| R7 | `cancel({ collection, ids })` sends only `collection_id`; `cancelByCollection` and `useCancelCollectionTranslations` deleted; the server's `select_all` untouched |
| R8 | README text proposed to the owner in build step 6, not edited as a side effect |
| R9 | out |
| R10 | out — only the call shape changes in `useLocaleCommands`; behaviour is the same |
| R11 | `CancelResponse.refused` returned through the mutation; the `role="status"` line |

### Vector gates
- structure: no gate beyond ST1–ST6, re-checked on the merged design — ST1 (`useCancelTranslations` and `NothingSelected` each have an existing caller; `liveIdsOf` is an unexported helper), ST2/ST3 (graph above), ST4 (one owner per value), ST5 (each seam cites placement or two callers), ST6 (Cancel leaves the dashboard file).
- ui-state, the bad-network gate: (a) slow first load — no button until the collection read answers, "Checking…" for ticked rows, "Counting" in the step; (b) a read fails — inline alert with Try again, the step never confirms over a failed or stale read, a failed list read disables the ticked case with its reason; (c) a save fails — success is never shown before the server answers, the alert shows the message, counts and selection are unchanged, refusals get the status line; (d) a second tab — 20 s polling while live plus refetch on focus; ids that went stale are harmless because the server finds no live run for them and neither stops nor refuses them (`server/features/cancel/handler.ts:89-103`); a run queued elsewhere while this tab is idle shows on focus or refresh (task question 3).

### Decisions (ADRs)

#### D1. The collection's live set is one server-cache read, keyed under the translation refresh
- **Context:** the page list read covers at most 100 ids (`get-list-state/model.ts:7`), so it cannot say whether anything in the collection or in the view is live. The task chose to reuse `GET /collection/:collection_slug`, which answers in the server's status words (`pending`, not `queued`). The key must be reached by every enqueue and cancel refresh.
- **Options considered:**
  - A query plus `liveCollectionDocumentsOf` added to `model/collectionBatch.ts` (server-cache-first).
  - `model/collectionStatus.ts` with an exported `isLiveTask` and a Set-returning `liveIdsOf` (optimistic-local).
  - The same file returning an array, with the read gated by an `enabled` flag on the cancel ability (url-as-state).
- **Decision:** `model/collectionStatus.ts` with a Set-returning `liveIdsOf`, applied in the query's `select` and polling rule, kept out of the barrel; `isLiveTask` stays private. No `enabled` flag: the query mounts only inside `CancelQueued`, which renders only with the cancel ability. Polling: `refetchInterval: ({ state }) => (liveIdsOf(state.data).size > 0 ? POLL_INTERVAL_MS : false)`. Clears ST4 (one owner for "anything live"), UI1 (server cache only), ST2 (the status words stay in the entity). `collectionBatch.ts` loses: it is about Translate's batch over `ListTranslationState`, and a file about two subjects is two files.
- **Consequences:** one more request per list view for callers who may cancel, polled only while something is live; no polling when idle (task question 3). The server's live read stops at 500 run rows and truncates silently (`server/modules/runs/RunRecord.store.ts:22`); rows are per locale, so above about 500 ÷ locales-per-run live documents the step's count is a lower bound (Open question 2). The same ceiling keeps a whole-view request within the default `maxDocumentsPerRequest`.
- **Reversible:** yes — remove the query, the method and the route entry; nothing is stored.
- **Guarded by:** `theAdminIsToldWhatRegistered.test.ts` gains `"collectionStatus"` in `ACTIONS`, pinning the route table to the real route, and the server handler's payload annotated `CollectionStatus` makes check-types fail on a drift of shape or status words (build step 1); a repository contract case run on the in-memory and HTTP repositories (the latter through a new stub route), and a `liveIdsOf` unit test — pending and running are live, the rest are not, one entry per document (build step 2).

#### D2. Cancel owns its step; one shared "nothing ticked" step takes the action's words
- **Context:** Translate's `Stage` (`closed | nothing-selected | selection | view`) leads to `CollectionPanel`; Cancel never opens it. `NothingSelected` hard-codes Translate's words. The owner decided that ticked rows act at once and nothing ticked goes through the step. `BulkTranslationDashboard.tsx` already holds two components.
- **Options considered:**
  - One shared `Stage` machine carrying which action — puts an action test into every branch.
  - Own `CancelQueued.tsx` with a boolean `open`; `NothingSelected` takes words, count, error and retry (server-cache-first).
  - Own three-value stage; a separate wording module for both actions; the dashboard's error heading moved into it (optimistic-local).
  - Own three-value stage kept as scope; separate heading, lead, tail and confirm props (url-as-state).
  - For the label with nothing ticked: the collection-wide count (optimistic-local, url-as-state); no count (server-cache-first); reading the view ids whenever the button shows; a Payload find narrowed to the view and the live ids.
- **Decision:** own `CancelQueued.tsx` with a boolean `open` — the step always means "the whole view", and whether every row is ticked is derived from `useSelection` at render (UI4); a stored scope buys nothing, since the drawer's backdrop closes it on any click behind it (`shared/ui/SideDrawer/SideDrawer.tsx:38`). One `NothingSelected` with a `words` object; each caller keeps its own words, so two copies of one layout cannot drift. Clears ST1, ST6, UI3, UI4. The label carries a count only when it is the count the click acts on: the collection-wide count names runs the click will not stop (the defect this task removes, moved into the label); reading the view ids on every render doubles the extra requests and scales with the view; the narrowed find reopens the decided count source and puts up to 500 ids into a GET query string.
- **Consequences:** R5 is met only for ticked rows until the owner confirms (Open question 1). Translate's machine is unchanged; its call site only passes words and `onRetry`. Rules out a Cancel step without the dialog semantics Translate's has.
- **Reversible:** yes — client code only.
- **Guarded by:** the component tests for AC1–AC8 in `BulkTranslationDashboard.test.tsx`, replacing today's collection-wide cancel test (build step 5), with Translate's nothing-ticked tests kept green through build step 4; the package's file-size test bounds `CancelQueued.tsx`. Nothing structural can say "Translate's `Stage` does not carry Cancel".

#### D3. One cancel method and one mutation, by listed ids
- **Context:** `cancelByCollection` sends `select_all` and drops the answer (`api/HttpTranslationRepository.ts:94-96`); `cancel({ collection, id })` already sends `collection_id` and returns `{ refused }`; `CancelRequest.collection_id` is a non-empty tuple (`src/types/wire/ActionBodies.ts:42`).
- **Options considered:**
  - Add `cancelDocuments({ collection, ids })` beside `cancel({ collection, id })`, both through the private `sendCancel`, plus a new `useCancelDocuments` (server-cache-first).
  - Fold into one `cancel({ collection, ids })` and one `useCancelTranslations` (optimistic-local, url-as-state), with `sendCancel` inlined (url-as-state).
- **Decision:** fold, with `sendCancel` inlined and `ids: readonly [DocumentId, ...DocumentId[]]`, so the type carries what the wire demands; callers narrow with the `[first, ...rest]` pattern `collectionEnqueue` uses. Clears ST1 — the folded mutation has an existing caller; a separate `useCancelDocuments` would have two new callers in one component and no existing one, and would near-copy `useCancelDocumentTranslation`. The document panel's call becomes `{ collection, ids: [id] }`; R10 excludes behaviour, not call shapes.
- **Consequences:** one cancel path for the whole admin. The contract test and `HttpTranslationRepository.test.ts` change their call shape. `StubWorld.cancelCollection` stays: the stub cancel route still serves the `select_all` arm the server accepts (`__tests__/stub-world/http/actions.ts:71`). Nothing reaches `src/index.ts`.
- **Reversible:** yes — an internal interface.
- **Guarded by:** a `HttpTranslationRepository.test.ts` case asserting the cancel body is `{ collection_slug, collection_id: [...] }` with no `select_all` key (build step 3); the argument type, which cannot express an empty or collection-wide cancel.

Minor decisions:
- D4: no optimistic update — the mutation already stays pending until fresh reads land, so optimism adds a rollback path and buys nothing. Disabled states use `aria-disabled` with `aria-describedby`, so the reason stays reachable by keyboard; `Button`'s styles match only `:disabled` today and are extended.
- D5: the two intersections are inline in `CancelQueued`, one expression each; a shared `liveAmong` or a `useCancelScope` hook would have only new callers in one module (ST1).

### Build sequence
1. Wire the read: `src/types/wire/CollectionStatus.ts`; `ENDPOINTS.collectionStatus` and the corrected docblock; `"collectionStatus"` in `ACTIONS` of `theAdminIsToldWhatRegistered.test.ts`; the server handler's payload annotated `CollectionStatus` (type only) — establishes the route and shape; unblocks 2 · covers: R6 · incremental
2. Entity read: `getCollectionStatus` on the interface, the HTTP repository and both test doubles (the in-memory one derives it from its world, a queued run read as `pending`); a `collectionStatus` stub route and reader; the contract case; `model/collectionStatus.ts` with `liveIdsOf` and its unit test; `translationKeys.collection`; `queries/useCollectionLiveDocuments.ts`, exported from the entity barrel — establishes the live set; unblocks 5 · covers: R4, R6 · incremental
3. Fold cancel: `cancel({ collection, ids })` with the non-empty tuple and `sendCancel` inlined; `CancelDocumentsRequest`; `useCancelDocumentTranslation` → `useCancelTranslations`; `useLocaleCommands` adapted; the contract and HTTP tests adapted, plus the no-`select_all` body case; `cancelByCollection` stays until step 5 so every step compiles — covers: R7, R11 · incremental
4. Parametrise the step: `NothingSelected` takes `words`, `count`, `isError`, `onRetry` and the every-row-ticked variant; `NothingSelected.types.ts` (`StepWords`); `ViewCountError` takes `onRetry`; the dashboard passes Translate's words; Translate's tests stay green — covers: R3 · incremental
5. Toolbar Cancel: new `CancelQueued.tsx` with every state above, rendered by the dashboard with `list`; remove `cancelByCollection` (interface, HTTP, both test doubles), `useCancelCollectionTranslations` and its barrel export; `Button` styles honour `aria-disabled`; one visually-hidden rule; replace the collection-wide cancel test with tests for AC1–AC8 — covers: R1, R2, R3, R4, R5, R7, R11 · incremental
6. README and walk: propose to the owner, for example, "The bulk toolbar's Cancel stops the queued or running runs of the ticked documents. With nothing ticked, it first names how many runs the current view holds and stops them only after you confirm. The admin sends the listed document ids; the cancel route still accepts `select_all` for other callers, which needs `translateInBulk`." — and the `translateInBulk` row stops implying the admin cancels a whole collection; walk AC11 in `apps/dev` without confirming a cancel — covers: R8 · incremental

### Open questions / unresolved
1. R5 with nothing ticked — assumed: the label carries a count only when it is the count the click acts on (the ticked rows, "Cancel K queued"); with nothing ticked or every row ticked across pages it reads "Cancel queued" and the step names the count — owner to confirm. If the label must always carry a count, the bounded way is a Payload find narrowed to the view and the live ids, which reopens the decided count source and needs the query-length risk settled. Blocks nothing; a change stays inside `CancelQueued`.
2. The server's live read stops at 500 run rows — assumed: accept; above about 500 ÷ locales-per-run live documents the step's count is a lower bound, and the button stays with the remainder, so a second confirmation stops the next batch — owner to confirm whether the step should say "at least N", which needs a signal the read does not give today. Blocks nothing.
3. Task question 1, the label word — assumed: "Cancel N queued", the step says "queued or running" — owner to confirm.
4. Task question 2, over the request limit — narrowed by the 500-row ceiling: only a host that lowered `maxDocumentsPerRequest` gets the 400, shown through the alert; no splitting — assumed, owner to confirm.
5. Task question 3, freshness while idle — accepted; the key sits under `translationKeys.all`.
6. Task question 4, the count includes runs the caller may not manage — accepted; the refusal line reports them.
7. Task question 5 — decided in D2: one shared `NothingSelected` with words.

### Accepted deviations (if any)
None.

### Rejected / grafted (for the record)
- Separate `cancelDocuments` + `useCancelDocuments` — disqualified: ST1 (no existing caller) and duplicated logic.
- A shared `liveAmong` and a `useCancelScope` hook — disqualified: ST1.
- The live predicate in `collectionBatch.ts` — loses: two subjects in one file.
- Shown when "the collection is live or a ticked row is live" — rejected: ST4, two answers to one question.
- Hiding silently on a failed collection read — loses: an error that looks like "nothing live" (UI3).
- Optimistic subtraction of the in-flight ids — valid under UI5, loses on proportion: the mutation already stays pending until fresh reads land.
- A wording module for both actions and moving the dashboard's error heading — out of scope.
- An exported `isLiveTask` — kept private (ST1).
- The collection-wide count in the label — rejected: names runs the click will not stop.
- An `enabled` flag on the read — dropped: always true where it mounts.
- A stored three-value stage — replaced by the boolean `open`.
- Grafted: the boolean `open` and no optimism (server-cache-first); the separate model file with a Set result and the `[first, ...rest]` shape (optimistic-local); the inline alert for a failed read and the fold (optimistic-local, url-as-state); `sendCancel` inlined, `CancelDocumentsRequest`, the URL analysis, `aria-busy` (url-as-state). Added in review: `select` in the query, the type annotation on the server handler, the contract case with its stub route, the `Button` `aria-disabled` styles.

### Next
Build from step 1. The design has two seams (the entity read and the toolbar), so no separate seam walk is needed before building.
