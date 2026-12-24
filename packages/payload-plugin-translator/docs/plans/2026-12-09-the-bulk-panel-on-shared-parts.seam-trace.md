# Seam trace, round 2 — the collection bulk panel on the shared parts

Source: `docs/plans/2026-12-09-the-bulk-panel-on-shared-parts.design.md`, revised D2 and D9, plus the new seam they add (`POST view-documents/:slug`). Payload contract read from installed `@payloadcms/ui` / `@payloadcms/next` / `payload` 3.90.1.
Saved: `docs/plans/2026-12-09-the-bulk-panel-on-shared-parts.seam-trace.md` (this file replaces the round-1 report; round 1 is summarised below)
Model: 14 parts · 9 seams (6 global) · 5 shared values
Confirmed by: nobody. Assumptions carried are listed under Open questions.
Lenses: ui-state, contract, concurrency, security · stack packs: headless-cms (HC2, HC6)
Runs: runtime + growth, scoped to D2, D9 and the view-documents seam
Scenarios: 8 traced (S1–S8). Skipped: `cold` (D1's read-after-mount closes it, unchanged since round 1); D1 and D3–D8 seams were not re-traced except where D2 or D9 cross them.
Growth axes: 3 traced, 1 added by the breaker.
Breaker: 7 runtime breaks and 4 growth breaks. Admitted: B5, B6(a), growth G4. Dropped: 8, each cited below.

**Verdict.** All seven round-1 findings are closed by the revision. The server route reads the list's own set, the widget is off in the drawer and the trash, the freeze is keyed to the editor's edge, the bound reads `totalDocs`, and Retry on a dead run answers 409. What is left:
- one dead end that D9's new rule creates for a queued run whose job is gone (Finding 1, reopens D9);
- four build notes on D2 and D1 (Findings 2–5);
- one growth note: the run route becomes a fifth place that knows the run outcomes (Finding 6, touches D9).

## Round 1 — findings and their resolution

| # | Round-1 finding | Resolution in the revision | Status |
|---|---|---|---|
| 1 | "Select all" froze a different set than the list shows (REST, no drafts, no base filter) | D2.1: the list's own read moves to `POST view-documents/:slug`, with base filter, search merge, `draft: true`, `fallbackLocale: false`, as the caller. S3 held. | Closed. Residual: Finding 2 (the base filter sees the route's `req.locale`). |
| 2 | The follower ran inside the relationship "choose" drawer | D2.6: client shell returns nothing on `isInDrawer`; `.server.tsx` returns nothing in trash; the cell has no mark in the drawer; follower off in a grouped list. S5 held. | Closed |
| 3 | A freeze outlived its trigger (R2) and could not re-run on the same `query` (R3b) | D2.4: `freezeEdge` starts on the rising edge, withdraws only on a falling edge classified `ticks`; abort token checked before the write. S1 held for both. | Closed. Residual: Finding 3 (classification on a page of locked rows). |
| 4 | The over-limit refusal read the lagging `count` | D2 build note: `totalDocs`, guarded over the installed provider. S2 held. | Closed |
| 5 | D9's 204 silenced Retry | D9: decided from rows read before the call; settled + failed → 409. S7B held. | Closed. Residual: Finding 1 (the same silence moved to a queued run). |
| 6 | A missing `unmatchedLists` meant two things | D4 build note: `unmatchedListsOf` reads it with `content.kind`; tests named. Not re-traced. | Closed |
| 7 | The user id became null in the tab | D1 build note: keep the last non-null user. | Closed. Related new case: Finding 5. |

## Findings

### 1. mismatch — Run now on a queued run whose job is gone answers 204 and nothing happens

Seam: DocRunBar ⇢ RunRoute → RunEngine · Scenario: S7 path C, step "runner → not_found"
At that step: rows read before the call `{de: pending, fr: pending}`; job J3 deleted outside the plugin's own cancel (an admin deleting jobs, a host's job clean-up); `runner.run` → `not_found`.
Guarantee (D9): "some row unsettled (`outcome === null`) → 204. The queue took the run while the request was on its way." · Assumption it makes about the runner: an unsettled row plus `not_found` means the scheduler took the job. Here nobody took it.
Consequence: every Run now press answers 204 with no line; the refresh still shows "queued"; the scheduler never picks the run because it has no job. Today the same press shows "No run found for this document" (wrong words, but visible). The editor can still Cancel, then Start.
Also, a wording point the build must fix: "every row settled, one `failed`" must read "at least one `failed`". With `{de: failed, fr: failed}` and the job gone, a literal "exactly one" gives 204 and repeats round-1 Finding 5 (breaker B6a).
Decision needed: accept a silent Run now for a jobless queued run, or tell the two cases apart (for example, a re-read of the rows only when the rows before the call were unsettled: in the race they are settled by then, in the dead case they are still pending — the false-409 objection that rejected the re-read applies to the failed case only) — design decision, reopens **D9**.

### 2. unstated — the base filter is called with the route's request, whose locale is not the list's

Seam: ViewRoute → PayloadLocal (V2) · Scenario: S3 variant b, step 2
At that step: list page `req.locale = de` (admin locale); the route's `req.locale` comes from the endpoint URL's `?locale=` (`payload/dist/utilities/createPayloadRequest.js:35`), absent → the default locale `en`. A `baseListFilter` reading `req.locale` returns a constraint for `en`; `find` then runs with `locale: de`.
Consequence: the frozen set differs from the list (37 against 40), and the panel shows "Added 37 — the list showed 40; it has changed since" although nothing changed. The same applies to Cancel by view.
Decision needed: the route must hand the base filter a request whose locale is the asked one (send `?locale=` on the request, or set it on `req` before the call), and the handler test should carry a base filter that reads `req.locale` — build note for **D2**; no design change.

### 3. unstated — on a page whose rows are all locked, Payload's reset is read as the editor's untick

Seam: ListHost ⇥ BulkWidget (A) · Scenario: S4 variant b, steps 1–3
At that step: `toggleAll(true)` skips rows locked by another user (`Selection/index.js:67-75`), so `selectAll: allAvailable` with an empty Map; the freeze starts (`totalDocs 40`). A page change: `list-changed` with ticks ∅, so `resetPending ← false`. The reset commit: `none`, ∅, same query, `resetPending false` → classified `ticks` → falling edge → withdraw.
Consequence: the "Select all" freeze is dropped silently on a page change; the panel keeps only what was there before.
Decision needed: "ticks not empty" in rule 1 must count `selectAll ≠ none`, not only the Map; one case in the installed-provider sync test — build note for **D2**.

### 4. race — Translate pressed while a freeze is pending brings the queued documents back

Seam: BulkWidget → SelectionStore (B), enqueue · Scenario: S8, steps 1–4
At that step: `sel [1..10]`, F1 pending (slow host); Translate · 10 queues 1..10 and removes them; F1 answers `[1..40]` and adds them all, including 1..10.
Consequence: the ten queued documents return to the selection; after their runs finish they are "to queue" again ("Translate · 40"), and a second Translate queues runs with nothing behind for them. Recoverable by remove or Clear; nothing wrong is stored on the server.
Decision needed: make Translate not operable while "Adding…" (the bar already has a reason slot), or accept it — build note for **D2/D6**; the owner may accept it.

### 5. race — a freeze that lands after a user change writes into a store that was swept

Seam: AppRoot → SelectionStore (J) + freeze · Scenario: breaker B5
At that step: u7 starts F1 (40 posts); u7 logs out and u8 signs in within the read (≤ 15 s). AppRoot builds u8's store, whose first read sweeps u7's keys. F1 answers; nothing aborts a freeze on a user change, and its write runs through the `add` it was started with, so it writes `translator.bulk-selection.v1:u7:posts` again.
Consequence: u7's titles are back in the tab's storage while u8 works, against D1's rule "other users' keys are swept from the tab"; u7 later finds 40 documents preselected. If the write instead goes to the current store, u8's selection gains 40 documents of u7's view.
Decision needed: a freeze writes only when the user it was started for is still the current user (or it is aborted on a user change) — build note for **D2** (with **D1**). Narrow window; the owner may accept it.

### 6. growth — the run route becomes a fifth part that knows the run outcomes

Axis: a new run outcome (breaker G4, not listed in the model) · rows: RunEngine, RunRoute, shown run state, DocRunBar, CancelViewStep's "live"
Counts: 5 parts for the first addition (e.g. `partial`), 5 for the next; before D9 it was 4. Class: invasive, flat.
Consequence: each new outcome must also be classified in the run handler's new function, or Run now / Retry fall into the wrong status.
Decision needed: should D9 decide from the existing shown run state (`queued` / `failed` from `runStateOf`) instead of reading raw outcomes, so the outcome list keeps its current owners — design decision, touches **D9**; can be decided together with Finding 1.

## Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why |
|---|---|---|---|---|---|---|
| G1 enabled collection | `events` → `articles` with drafts, base filter, preset | 0 → 0 | 0 | 0 | plug-in | The route reads the config per slug; the preset's `where` arrives in `query.where` with the mount sync (B2 dropped, below). Finding 2 applies to base filters that read `req.locale`. |
| G2 Payload changes the list | a new list-read argument → folders render the slot | 2 → 2 (route + pin; shell + pin) | V2, S | the route's mirror of the list read | invasive | Accepted in D2 and pinned by `listSlotSites.test.ts`; seam A changes are pinned by the installed-provider sync test. |
| G3 caller of the view read | freeze → "Mark selected up to date" | 1 → 1 | 0 | 0 | plug-in | Each caller still owns the `docs: null` branch, the timeout line and, when it adds ids, the 64 KB body limit. |
| G4 run outcome (breaker) | `partial` → `skipped` | 5 → 5 | H | outcome names in 5 parts | invasive | Finding 6. |

## Model smells

- **Reaching through** — BulkWidget knows three internals of Payload's list providers (reset keyed on `query` identity, one commit later; the `count` lag; locked rows skipped by `toggleAll`), and ViewRoute knows the list view's read. Count: 2 parts reaching past their seam. Accepted in D2 and guarded by the installed-provider test and `listSlotSites.test.ts`; Finding 3 is the case the guard must add.
- **Central switch** — run outcomes kept in 5 parts (Finding 6).

## Seams that held

| Seam | Scenarios | Result |
|---|---|---|
| A (ListHost ⇥ BulkWidget) | S1, S2, S4 | Held; Finding 3 on a locked page. |
| S (shell guards) | S5 | Held; breaker tried a drawer on a document whose id is "trash". |
| B (store) | S1, S4 | Held; scope order kept. |
| V1 (view-documents, client side) | S1, S3, S6 | Held; body cap accepted (D2). |
| V2 (route → Payload) | S3 | Held for a base filter of `req.user`; Finding 2 for `req.locale`. |
| T (REST titles) | S3 | Held. |
| H, R (run) | S7 A, B | Held; Finding 1 on S7 C. |

## Breaks dropped

| Break | Dropped because — the row that stops it |
|---|---|
| B1: unticking "Select all" after the freeze settled leaves the rest of the view selected | Accepted: D2 Consequences, "After it answers, the frozen view stays (open question 5)". |
| B2: "Select all" before the preset's `where` reaches `query` | `ListQuery/index.js` `syncPropsToURL` runs in the mount effect, which React flushes before the next input event; no click can land between. |
| B3: Cancel by view over the 64 KB body cap | Accepted: D2 Consequences, "More than about 2,000 live documents exceed the 64 KB body cap and show the read's failure line". |
| B4: `page` / `limit` as strings fail the route's parse | `ListQuery/sanitizeQuery.js:16-19` turns `limit` and `page` into integers before they reach `query`. |
| B6(b): Retry on a run whose rows are all `cancelled` | `runs/runStatus.ts:15` maps `cancelled` to `null`, so the run is not reported and Retry is not offered. |
| B7: Run now on an older pending run reruns a newer failed one | The enqueue reports a document with a live run under `busy` (design, "The enqueue answer names who was left out"), so a newer run cannot be queued beside a pending one. |
| "RunRoute picks the newest by `queuedAt`, absent from the row shape" | Model omission only; `runs/newestRun.ts` reads `queuedAt` from the row. |
| G2: seam-A changes are not pinned | D2 Guarded by, step 4: the sync test runs over the installed `SelectionProvider`, with a source-check fallback. |

## Open questions

1. S7 path D: Retry in tab A while tab B's Retry finishes the run between A's row read and A's runner call gives a false 409 line beside a "done" bar. The window is milliseconds; assumed acceptable — depends on: S7.
2. With two Select-all freezes in flight from two views (S4 then a new "Select all"), which tokens does an untick withdraw — only the current view's, or all? Assumed: only the freeze started from the current `query`; otherwise the kept view-1 freeze is dropped by a view-2 untick — depends on: S4.
3. Cancel by view with no `query.where`: the request's `and` carries an absent member; assumed the client omits it — depends on: S6.
4. Round 1's open question on a collection switch (same widget instance) is still open; walked in step 5.

## Not knowable from the model

- Whether the route's read and the list's read return the same set on a real host with drafts, a base filter and a preset — walk in apps/dev (step 4 walk list).
- How long a freeze read takes on a large collection with a base filter — measure; it sizes the windows of Findings 4 and 5.

## Next

The design reopens **D9** (Findings 1 and 6, which can be decided together). Findings 2–5 are build notes for D2 (and D1) that the contract must carry; none changes a decision.

---

# Appendix — model, scenarios and traces


Notation: `→` sync call, `⇢` async, `⇥` render boundary. M = enqueue limit (500).

## Table 1 — Parts

| Part | Responsibility | Runs | Deployed by |
|---|---|---|---|
| ListHost | Host's collection list: `query` object (where, search, sort, page, limit, groupBy, preset) from `useListQuery`, `data.docs`, its own ticks (`selected: Map<id,bool>`, `selectAll: none/some/allInPage/allAvailable`, `count`, `totalDocs`). Same list also renders in a relationship "choose" drawer (own ListQuery + own Ticks), in the trash view, and grouped (each group with its own Ticks the slot cannot see). Reads its rows on the server with: base filter `baseFilter ?? baseListFilter` called with `{limit, page, req, sort}`, search merged, `draft: true`, `fallbackLocale: false`, `locale: req.locale` (the admin page's locale), as the caller. | browser + server | third party |
| WidgetShell | Server part: returns nothing in the trash view (`params.segments[2] === "trash"`). Client part: returns nothing when `isInDrawer === true`; otherwise renders BulkWidget. | server + browser | plugin |
| BulkWidget | Follower (`useLayoutEffect`): classifies each commit as `list-changed` (new `query` object; baseline ← ticks; `resetPending ← ticks not empty`), `reset` (same query, resetPending, ticks empty; adopt silently), or `ticks` (add new ticks with row title, remove baseline ids no longer ticked). Freeze edge function `(before, after, change, totalDocs, M)` → start (rising edge into allAvailable, totalDocs number ≤ M) · refuse (rising edge, totalDocs > M) · withdraw (falling edge out of allAvailable whose change is `ticks`) · none (falling edge whose change is `reset`, or totalDocs not a number). Freeze = mutation keyed (user, collection) with its own abort token; reads `matching` with the query captured at the edge; checks `signal.aborted` immediately before writing; writes via SelectionStore `add`. "Add all N the list shows" = its own freeze, never withdrawn. Freeze line derived from the mutation states (pending → "Adding…"; latest settled too-many → "N match, at most M — narrow the filter"; added with total ≠ listed → "Added K — the list showed N; it has changed since"; failure → "Couldn't add all N"). In a grouped list follower + freeze off, "Add all" not operable. Panel, run bar, enqueue. | browser | plugin |
| StatusCell | "Selected" mark from SelectionStore; no mark when `isInDrawer === true`. | browser | plugin |
| SelectionStore | Per (user, collection) list of `{id, title|null}`, synchronous read-modify-write, writes serialized by a mutation scope, query cache holds only what storage returned. | browser | plugin |
| DocLookup | `matching({collection, query, signal})` → POST view-documents (plugin request, 15 s timeout), zod at edge. `titles(ids, default locale)` → Payload REST `find` with `draft=true`, `fallback-locale=none`. | browser | plugin |
| CancelViewStep | Cancel by view: reads live run ids for the collection, then `matching` with `where = {and: [query.where, {id: {in: live}}]}`; refuses before confirming when `docs: null`; then cancels those ids. | browser | plugin |
| ViewRoute | `POST view-documents/:slug`, gate `collection-status` (capability `translate`), JSON body ≤ 64 KB. Parses `{where?, search? ≤500, sort? ≤200, page? int ≥0, limit? 1..1000, locale}`; locale must be configured else 400. Reads `baseFilter ?? baseListFilter` with `{limit, page, req, sort}` (req = this route's request), `mergeListSearchAndWhere({search, where: combine([where, baseFilter])})`, then `find({draft: true, fallbackLocale: false, locale, overrideAccess: false, user, req, page: 1, limit: M, sort, select: {useAsTitle}})`. Answers `{total, docs: {id, title|null}[] | null}`, `docs` null exactly when total > M. QueryError → 400. | server | plugin |
| PayloadLocal | Payload Local API `find` + collection config (base filter function). | server | third party |
| PayloadREST | `GET /api/<c>` for titles. | server | third party |
| DocRunBar | Document panel bar. Run now offered on `queued`, Retry on `failed`; both send `POST run/:c/:id`. 204 settles and refreshes; any error status shows its message as the bar line (404 "No run found for this document", 409 message, 429 "already in progress"). | browser | plugin |
| RunRoute | `POST run/:c/:id`: reads the document's run rows; newest run by `queuedAt`; no row → 404; access; `runner.run(handle)`. Runner answer `not_found` or `already_completed` → decided from the rows read BEFORE the call: some row unsettled (`outcome === null`) → 204; all settled with one `failed` → 409 "This run can no longer be retried — start the translation again"; all settled none failed → 204. `already_running` → 429. success → 204. | server | plugin |
| RunEngine | Run rows `{handle, targetLng, startedAt, outcome: null|delivered|failed|abandoned|cancelled}` + Payload jobs. Runner `run(handle)`: job missing → not_found; job.completedAt → already_completed; processing and not stale → already_running; else clears blockers and runs the job. A finally-failed job is kept (no completedAt); a succeeded job may be deleted on completion. A row is settled inside the job before the job completes. Plugin cancel settles rows `cancelled` then deletes jobs. Run state shown: any running → running; any pending → queued; else failed (Retry). | server/worker | plugin + Payload |
| AppRoot | One query cache; user id from Payload auth (keeps last non-null user; a different non-null user rebuilds the store and its first read sweeps others' keys); `maxDocumentsPerRequest = M` to the client. | browser | plugin |

## Table 2 — Seams

| # | Seam | Dir | What crosses | Sync | Deploys | Global |
|---|---|---|---|---|---|---|
| A | ListHost ⇥ BulkWidget | host→widget | `Ticks {selectAll, selected, count, totalDocs}`, `query` object (identity matters), `isGroupingBy`, rows `{id, title}` | render | two | yes |
| S | ListHost ⇥ WidgetShell | host→shell | server: `params.segments`; client: `useListDrawerContext().isInDrawer` | render | two | yes |
| B | BulkWidget → SelectionStore | widget→store | `add/remove/clear` → full list | sync | one | no |
| V1 | BulkWidget / CancelViewStep → DocLookup ⇢ ViewRoute | client→server | `POST {where?, search?, sort?, page?, limit?, locale}` → `{total, docs|null}` | async | one deploy | yes |
| V2 | ViewRoute → PayloadLocal | route→Payload | base filter call `{limit, page, req, sort}`; `find` args above | async | two | yes |
| T | DocLookup ⇢ PayloadREST | client→REST | `?where[id][in]=…&draft=true&fallback-locale=none&locale=<default>` → titles | async | two | no |
| H | DocRunBar ⇢ RunRoute | client→server | `POST run/:c/:id` → 204/404/409/429/403/501 | async | one | yes |
| R | RunRoute → RunEngine | route→engine | rows read; `runner.run(handle)` → success / not_found / already_completed / already_running | async | one | no |
| J | AppRoot → all | root→all | userId, repositories, M | render | one | no |

## Table 3 — State

| Value | Owner | Writers | Readers | Lives | How a reader learns it changed |
|---|---|---|---|---|---|
| Selection `(user, collection) → [{id,title|null}]` | sessionStorage via SelectionStore | follower, freeze write, panel remove/clear, enqueue success (sent − refused − busy) | BulkWidget, StatusCell | per tab | cache write on each confirmed write |
| Payload ticks + `query` | ListHost | ListHost only (plugin never calls setSelection/toggleAll) | BulkWidget | ListHost state | render |
| Follower baseline `{query, ticks, resetPending}` | BulkWidget | BulkWidget | BulkWidget | ref | — |
| Freeze mutations (pending/settled, abort tokens) | BulkWidget | BulkWidget | BulkWidget (line) | mutation cache (gc 5 min) | mutation state |
| Run rows + jobs | RunEngine | enqueue, scheduler, run route, cancel | RunRoute, list/doc state reads | database | poll / refresh |

## Table 4 — Promises

| Seam | Provider guarantees (its own side) | Consumer assumes (its own side) | Knows about the other |
|---|---|---|---|
| A | A new `query` object on every page/search/filter/sort change and also from an effect that syncs server props to the URL (`syncPropsToURL`) when they differ; on first mount `query` is the URL's, then the server's preset where/limit/sort arrive in a later commit. Tick reset (`selectAll none`, new empty Map) runs in an effect keyed `[query]`, one commit after. `toggleAll(true)` for allAvailable sets `selectAll: allAvailable` and ticks only unlocked page rows (rows locked by another user are not ticked). `toggleAll(false)` from allAvailable/allInPage → none + empty Map, query unchanged. A row untick under allAvailable → `some`. `count` lags one commit; `totalDocs` is a prop, current. | The follower rules and freeze edge function in table 1. `totalDocs` is current at the rising edge. A falling edge with `change = reset` is never the editor's act; `change = ticks` always is. | widget knows reset is keyed on `query` identity, lands one commit later, and the count lag |
| S | Trash view passes `params.segments = ["collections", slug, "trash"]`; drawer sets `isInDrawer: true`; collection list neither. Folder views never render the slot (3.90.1). | These are all the places the slot renders. | shell knows Payload's slot sites (pinned by a test reading the installed dist) |
| B | Each method one synchronous read-modify-write; `add` is a union; writes in one scope run in order. | A returned write has landed. | — |
| V1 | Server owns the bound M; `docs` null iff total > M; title null unless non-empty string; 400 on bad locale or forbidden `where` field. 15 s timeout client-side; abort rejects the fetch. | The answer is the list's own set for the captured query: same base filter, search, drafts, locale as the list showed. | DocLookup sends the list's raw `query` fields |
| V2 | Base filter is the host's function of `{limit, page, req, sort}` (it may read `req.user`, `req.locale`, anything on `req`). `find` applies access as the caller. | Calling the base filter with the route's `req` gives the same constraint the list page got. | route mirrors the list view's read (pinned by a test reading the installed dist) |
| T | Titles in the asked locale, latest draft, no fallback. | — | — |
| H | As RunRoute in table 1. | 204 → settled, the refresh draws the truth; any error → its message as the bar's line. | — |
| R | Runner answers as in RunEngine. Rows read before the call may be stale by the time the runner answers. | not_found / already_completed with an unsettled row read before = the scheduler took the run (race); all settled with one failed = the failed run's job is gone. | route knows the runner's answer vocabulary |
| J | Last non-null user kept; different user → new store + sweep. | userId stable within a sign-in. | — |

## Table 5 — Growth axes

| Axis | How often | Next instance | The one after |
|---|---|---|---|
| G1 A newly enabled collection | per host | `events`, plain | `articles` with drafts, `baseListFilter`, a query preset |
| G2 A Payload upgrade that changes the list | each minor | the list read gains an argument (e.g. a new `admin.listFilter` hook or a `trash`/`joins` default) | folder views start rendering `beforeListTable` |
| G3 A new caller of the view read | rare | Cancel by view (exists) → the freeze | "Mark selected up to date" over the whole view |

## Scenarios

1. S1 interleave — "Select all (40)", then untick the header before the read answers; then re-tick on the same `query` (Round-1 R2, R3b).
2. S2 interleave — "Select all (2000)" with M = 500 (Round-1 T2).
3. S3 edge — "Select all" on a collection with drafts and a `baseListFilter` (Round-1 T3), including a base filter that reads `req.locale`.
4. S4 interleave — a page change while the freeze read is in flight; variant: every row on the page locked by another user.
5. S5 actor — the widget in the relationship drawer and in the trash view (Round-1 T4).
6. S6 path — Cancel by view through the route.
7. S7 failure — Run now race (R16), Retry on a failed run whose job is gone (Round-1 T6B), Run now on a queued run whose job is gone.
8. S8 interleave — Translate pressed while a freeze is still pending.

## Runtime traces

### S1 — interleave: Select all, untick before the answer, re-tick
Start: posts, list filtered `status=draft`, `query` q1, `totalDocs 40`, page rows 1..10, ticks ∅, baseline `{q1, ∅, false}`, sel(u7,posts) = [], M 500.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | ListHost | editor ticks header (allInPage), then "Select all (40)" → `toggleAll(true)` | commit X: `selectAll allAvailable`, selected 1..10, `count` 10 (lags), `totalDocs` 40 | — | A | — |
| 2 | BulkWidget | layout effect, change `ticks`: rule 3 adds 1..10 (already added at allInPage) | sel [1..10] | — | A, B | quota → line |
| 3 | BulkWidget | freezeEdge(allInPage→allAvailable, ticks, 40, 500) → start | freeze F1 {q1, de, 40, token1}; POST view-documents {where: status=draft, sort, page 1, limit 10, locale de} | F1 pending, line "Adding…" | A totalDocs current; V1 | — |
| 4 | ListHost | editor unticks header → `toggleAll(false)` | commit Y: `selectAll none`, selected ∅, query q1 | — | A | — |
| 5 | BulkWidget | change `ticks` (same q1, resetPending false); rule 3 removes 1..10; freezeEdge falling edge, ticks → withdraw → abort token1 | sel [] | F1 aborted | A "toggleAll(false) keeps query" | — |
| 6 | DocLookup | fetch rejects (abort) or resolves; F1 checks `signal.aborted` = true → resolves `withdrawn`, no write | — | sel [] ; line ignores withdrawn | B | — |
| 7 | ListHost/BulkWidget | editor re-ticks header, "Select all (40)" again, same q1 | rising edge → start F2 {q1, token2} | F2 pending | A | — |
| 8 | ViewRoute → PayloadLocal | read | `{total 40, docs [1..40]}` | — | V1, V2 | fail → "Couldn't add all 40" |
| 9 | BulkWidget | not aborted → `add(1..40)` → `added {40, total 40, listed 40}` | sel [1..40] | list: All 40 selected; panel 40 | B | — |
End: R2 and R3b both close. Held.

### S2 — interleave: Select all over the limit
Start: `totalDocs 2000`, page rows 1..10, M 500.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | ListHost | "Select all (2000)" | commit X: allAvailable, selected 1..10, `count` 0 or 10, `totalDocs` 2000 | — | A | — |
| 2 | BulkWidget | rule 3 adds page rows; freezeEdge(…, 2000, 500) → refuse | no request | sel 10 | A totalDocs current | — |
| 3 | BulkWidget | line derived on render: `selectAll === allAvailable && totalDocs > M` | "2000 documents match; a translation takes at most 500 at a time — narrow the filter" | — | — | — |
| 4 | ListHost | commit X+1 `count` 2000 | freezeEdge not re-run (no edge) | — | — | — |
End: zero requests, refusal line, 10 stored. Held (Finding 4 closed). The line holds only while `selectAll === allAvailable`; after a page change it disappears, and the page ticks stay.

### S3 — edge: drafts + baseListFilter, freeze through the route
Start: `articles` with drafts; `baseListFilter: ({req}) => ({tenant: {equals: req.user.tenant}})`; user tenant t1. Doc 9 published title "Old", latest draft "New"; doc 11 tenant t2; doc 12 title empty in de, "Twelve" in en. Admin locale de. Search "New". List shows 40.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | BulkWidget | Select all (40) → start | POST {where: undefined, search: "New", sort, page 1, limit 10, locale de} | — | A, V1 | — |
| 2 | ViewRoute | base filter `{limit 10, page 1, req, sort}` → {tenant t1}; merge search; find draft:true, fallbackLocale:false, locale de, page 1, limit 500 | total 40, docs include 9 ("New"), exclude 11, doc 12 title null | — | V2 | QueryError → 400 → "Couldn't add all" |
| 3 | BulkWidget | add 40 | sel = the list's 40; 12 stored null → D8 default-locale title "Twelve" shown | — | B | — |
End: held for a base filter of `req.user`.
Variant S3b: `baseListFilter: ({req}) => ({[`title.${req.locale}`]: {exists: true}})` or any filter reading `req.locale`. List page req.locale = de (admin locale). The route's `req.locale` comes from the endpoint URL's `?locale=`, absent → the default locale en. Step 2: base filter returns a constraint on en, not de; `find` then runs with locale de. **UNSTATED (V2):** the route's `req` is not the list page's `req`. Answer differs from the list: total 37 vs list 40 → drift line "Added 37 — the list showed 40; it has changed since" though nothing changed.

### S4 — interleave: page change during the read
Start: as S1 step 3, F1 pending with q1.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | ListHost | page 2: `setQuery(q2)` | commit P: query q2, still allAvailable, selected 1..10 | — | A | — |
| 2 | BulkWidget | change list-changed; baseline ← {q2, {1..10}, resetPending true} | — | — | A | — |
| 3 | ListHost | reset effect | commit P+1: none, ∅ | — | A | — |
| 4 | BulkWidget | change reset (resetPending, ticks empty); falling edge with reset → none | F1 kept | — | A | — |
| 5 | ViewRoute | F1 answers 40 | add 1..40 | sel 40 | V1 | — |
End: held; the snapshot of q1 lands (open question 11 in the design).
Variant S4b: the 10 page rows are all locked by another editor. Step 1 of S1: `toggleAll(true)` ticks no row (locked rows skipped): selectAll allAvailable, selected ∅; freeze starts (totalDocs 40). Page change: list-changed with ticks ∅ → `resetPending ← false`. Reset commit: selectAll none, ∅, same q2, resetPending false → classified `ticks` (rule 3) → falling edge with `ticks` → **withdraw** F1. Freeze lost silently on a page change. Depends on whether "ticks not empty" counts `selectAll ≠ none` (unstated).

### S5 — actor: drawer and trash
Start: editor on `pages/5`, relationship `related → posts`, opens the choose drawer. sel(u7,posts) = [3].

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | WidgetShell (client) | `isInDrawer === true` → null | no follower, no toolbar | — | S | — |
| 2 | StatusCell (drawer) | isInDrawer → no mark (doc 3 unmarked in drawer) | — | — | S | — |
| 3 | editor | ticks 21, 22 | relationship set | sel [3] | — | — |
| 4 | WidgetShell (server) | trash view, segments[2] "trash" → null | — | — | S | — |
End: held (Finding 2 closed). The cell keeps its mark in trash.

### S6 — path: Cancel by view through the route
Start: live runs for posts {4, 7, 99}; list `where: status=draft` shows 4 and 7 (99 is published-only status in this view); M 500.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | CancelViewStep | live read settles → [4,7,99] | — | — | — | fail → line |
| 2 | DocLookup ⇢ ViewRoute | POST {where: {and: [status=draft, {id in [4,7,99]}]}, search, sort, page, limit, locale} | base filter + search merged on server | — | V1, V2 | — |
| 3 | ViewRoute | find | {total 2, docs [4,7]} | — | V2 | — |
| 4 | CancelViewStep | confirm "Cancel 2" → cancel [4,7] | — | runs 4,7 cancelled | — | — |
End: held. When `query.where` is undefined the `and` carries one absent member (build detail).

### S7 — failure: run route
A (R16 race): rows R1 {de pending}, job J1 queued. Route reads rows (pending); scheduler runs J1 to delivery, J1 deleted on completion; runner → not_found; rows-before had an unsettled row → 204; refresh shows done. Held.
B (Retry, job gone): rows R2 {de failed}; job J2 deleted. Retry → rows-before all settled, one failed; runner not_found → 409 "This run can no longer be retried — start the translation again"; bar line; Start still offered. Held (Finding 5 closed).
C (Run now, job gone, rows pending): rows R3 {de pending, fr pending}; job J3 deleted by someone other than the plugin's cancel (an admin deleting jobs, a host's job cleanup). Run now → rows-before unsettled → runner not_found → **204**. Refresh: still queued; scheduler never picks it (no job). Every Run now press: 204, no line. Before this change the same press answered 404 "No run found for this document". The bar offers Run now and Cancel on queued.
D (Retry while another tab's Retry finishes): rows R4 {de failed}; tab B's Retry ran J4 to delivery and J4 was deleted, between tab A's row read and tab A's runner call → rows-before failed → 409 while the run is delivered; the refresh shows done with the 409 line.

### S8 — interleave: Translate while a freeze is pending
Start: S1 steps 1–3: sel [1..10], F1 pending (slow host, 6 s), panel opened, Into de ticked.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | BulkWidget | Translate · 10 (bar not blocked by "Adding…") | enqueue [1..10] → {queued 10} | — | — | — |
| 2 | BulkWidget → SelectionStore | remove sent − refused − busy | sel [] | — | B | — |
| 3 | BulkWidget | F1 answers [1..40], not aborted → add | sel [1..40] incl. 1..10 just queued | — | B | — |
| 4 | BulkWidget | to queue = sel − live = 11..40 while 1..10 run; after they finish, 1..10 are "to queue" again | "Translate · 40" | — | — | — |
End: the ten queued documents come back into the selection. Recoverable by remove/Clear; a second Translate with the `stale` rule queues runs with nothing behind for 1..10.

## Growth traces

### G1 — `events`, then `articles` with drafts + baseListFilter + a preset
| # | Part | Must change | Because it knows | Contract? | Grows? |
|---|---|---|---|---|---|
| 1 | — | nothing (route reads the config per slug) | generic | no | flat |
| 2 | — | nothing; the preset's where arrives in the client's `query.where` after the mount sync | — | no | flat |
Class: plug-in.

### G2 — Payload changes the list read, then folders render the slot
| # | Part | Must change | Because it knows | Contract? | Grows? |
|---|---|---|---|---|---|
| 1 | ViewRoute | mirror the new argument | the list view's read | V2 | flat |
| 2 | slot-sites test | new pin | Payload's internals | — | flat |
| 3 | (after) WidgetShell | decide on/off for folders | slot sites | S | flat |
Class: invasive (each Payload change edits the route and the pin; count flat).

### G3 — the freeze, then "Mark selected up to date" over the view
| # | Part | Must change | Because it knows | Contract? | Grows? |
|---|---|---|---|---|---|
| 1 | new caller | call `matching` | entity contract | no | flat |
Class: plug-in.
