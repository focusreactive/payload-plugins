# The client stops naming the run

Decided 2026-11-16, for 1.0. Every `file:line` below was read on 2026-11-16 at `6a83f4d5`.

Closes the ledger entry `cancel-by-collection-route`, and corrects what that entry says.

## The problem

Two of the plugin's routes are addressed by a run handle:

| Route | Takes | Reads |
|---|---|---|
| `DELETE {basePath}/cancel` | `{ ids: string[] }` in the body | `findByHandles` (`cancel/handler.ts:33`) |
| `POST {basePath}/run/:id` | the handle in the path | `findByHandles([id])` (`run-translation/handler.ts:28`) |

A handle is minted by the runner — `PayloadJobsTaskRunner.ts:95` and `SyncTaskRunner.ts:32` both
call `crypto.randomUUID()`. So the admin addresses work by a name a particular runner invented,
and a host's own runner must mint the same kind of name for the admin to keep working. That is the
cost: the runner's internal naming has become part of the admin contract.

The handle also leaves the server in both status payloads, as `id`
(`get-document-status/model.ts:89`, `get-collection-status/handler.ts:58`), which is where the
admin picks it up.

## The decision

**Both routes are addressed by the document — collection slug plus document id — and the handle
stops crossing to the client at all.**

A document is a sufficient address because of a rule already in force: one unsettled run per
document at a time (`core/domain/runs/admitWork.ts:18-21`). While a run is unsettled no second run
is admitted on that document, so at most one live run exists per document and the pair names it
without ambiguity.

Nothing is lost by dropping per-handle addressing: a handle already covers a run's whole locale
list (`task-runner/types.ts:17-19`), so cancelling one locale alone was never possible.

### The request shape

Cancel takes the shape the enqueue route already uses:

```
{ collection: <slug>, ids: [<document id>, …], select_all?: boolean }
```

`ids` is required and non-empty. `select_all` raised means the whole collection: the server
resolves the documents itself and ignores `ids`, exactly as enqueue does today
(`enqueue-translation/model.ts:20-21` for the shape, `handler.ts:109-124` for the branch).

Both store readers this needs already exist: `findLiveForDocuments(collectionSlug, ids)` and
`findLiveInCollection(collectionSlug)` (`RunRecord.store.ts:38,173,179`).

### One route, not two

With `select_all` carrying "everything here", `DELETE {basePath}/cancel-by-collection/:collection_slug`
has nothing left to express and goes. The collection-level control sends what the list view has
selected plus the flag, the same two values the bulk-translate control already sends
(`BulkTranslationDashboard.tsx:68,82-84`).

`run` moves to the same address and keeps its own route.

## Why this shape rather than the alternatives

- **`ids` optional, absence meaning "the whole collection"** — rejected. An optional field that
  silently changes the operation reads as a smaller difference than it is, and the enqueue route
  had already answered the same question the other way. Matching it keeps one idea in one shape.
- **`ids` required with no flag, the client listing every document** — rejected on two counts. The
  list is a snapshot taken before the click, so a run queued in between survives a cancel that
  claimed to clear the collection; and the case where the control is reached for is a bulk run, so
  the list is exactly when it is longest.
- **Keeping the handle and leaving addressing alone** — rejected: it is the coupling this work
  exists to remove.

## Deliberately not done

**The stale-click race.** Addressed by document, a click on a row the user has been looking at
cancels whatever run is live *now*, which may be a run someone else queued after the one on screen
settled. Addressed by handle, the same click was a no-op. The window is narrow — the one-run rule
means no second run exists until the first settles — and closing it would mean sending the queued
time the client saw and refusing a mismatch. Not worth it at this size; recorded so the next reader
does not take it for an oversight.

## Scope

- `src/server/features/cancel/` — new input shape, document-addressed lookup, `select_all` branch.
- `src/server/features/cancel-by-collection/` — deleted, route removed from
  `createTranslationRoutes.ts`.
- `src/server/features/run-translation/` — document-addressed path and lookup.
- `src/types/TranslatorAction.ts` — the `cancel-by-collection` member. It is published and carries
  `@since 1.0.0`, and a host's access guard refuses an action it does not answer for, so removing
  the member is a breaking change to a contract written against 1.0. Keep the member; decide its
  removal with the rest of the 2.0 tail.
- `src/server/features/get-document-status/model.ts:89` and
  `get-collection-status/handler.ts:58` — the `id` field carrying the handle. While it is there a
  host can still build on the handle, so it goes with the rest.
- Client: `useCancelDocumentTranslation`, `useCancelCollectionTranslations`,
  `useRunDocumentTranslation`, and the two controls that call them
  (`TranslationStatusList/rowActions.tsx:67-69`, `CollectionTranslationProgress.tsx:95-101`).
- `docs/DEPRECATIONS.md`, entry `cancel-by-collection-route` — see below.

## What the ledger entry gets wrong

Three corrections, to be made when the work lands rather than now:

- It names `POST` for both routes. Both are `DELETE` (`cancel/route.ts:23`,
  `cancel-by-collection/route.ts:25`).
- Its stated reason — "two routes differing only in the where-clause shape" — is false. They also
  differ in which runs they stop (the collection route skips any run with a started locale,
  `cancel-by-collection/handler.ts:15-18`) and in what they answer (the collection route answers
  204 even when access refused some, the id route names them).
- Its replacement is `{ ids } | { collection }`. The decided shape is one object carrying both,
  plus `select_all`.

## A note the handler comments should stop claiming

`cancel-by-collection/handler.ts:15-18` skips runs with a started locale. It does not prevent a
running translation from being stopped — nothing does. Cancelling never stops work in flight, which
the event contract states plainly (`task-runner/types.ts:116-118`): a locale already being
translated may be reported cancelled and still settle as delivered. The filter only avoids writing
a cancellation that the delivery will contradict. With the routes merged the filter goes, and the
id route's behaviour — cancel what was named, report it — applies to both.
