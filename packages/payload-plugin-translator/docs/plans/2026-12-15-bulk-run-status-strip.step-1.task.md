Build step: /Users/FocusReactive/Documents/Projects/payload-plugins-run-status-strip/packages/payload-plugin-translator/docs/plans/2026-12-15-bulk-run-status-strip.md #1

# Bulk run status strip, step 1: the data

Paths are under `packages/payload-plugin-translator/src/client/entities/translation/` unless stated.

## Requirements / Task restatement

Give the client one read of the collection status that answers three questions at once: how many documents are queued, how many are translating, how many can be retried; and give it the retry call. Step 1 builds no strip and no button. It builds what they will read and call:

- a selector over `CollectionStatus` (R2, R3, R11);
- `retryCollection` on the repository interface, the HTTP client and every test double, and a mutation that refreshes translation reads on settle (R6).

Existing consumers of the live-documents read (Cancel, its view step) move to the new read with no change in behaviour.

"Live document" means a document with at least one pending or running entry. "Failed" means `CollectionStatus.retry.documents`, never failed entries in `docs`.

## What already exists

- Platform: nothing relevant.
- Installed: TanStack Query already provides `select`, `refetchInterval` and `invalidateQueries`; the selector rides on `select`, no second query or store.
- Project: `liveIdsOf` (selector precedent), `useCollectionLiveDocuments` (the one query), `useCancelTranslations` (mutation pattern), `useRefreshTranslation`, `HttpTranslationRepository.cancel` (call pattern), the repository contract suite, `StubWorld` and its HTTP stub routes. The server route and `CollectionRetryResponse` exist on this branch.
- Verdict: extend these; add no dependency and no new abstraction.

## Decisions

1. **One selector returns all four answers.** `collectionRunsOf(status): CollectionRuns` in `model/collectionStatus.ts`, with the type in `model/CollectionRuns.types.ts`: `{ queued: number; translating: number; liveIds: ReadonlySet<DocumentId>; failed: number }`.
   - One document counts once: a document with a running entry is translating, otherwise a document with a pending entry is queued. So `queued + translating === liveIds.size`.
   - `failed` is `status.retry?.documents ?? 0`.
   - Rejected: `failed: number | undefined`. The design makes absent and zero behave the same (no mark, no Retry button), so the distinction would be an optional field nobody reads. Rejected: computing the counts in each component from `liveIdsOf` plus `docs`; three readers would repeat the one-document-one-mark rule.
   - Cites: the design's "One document, one mark" and "Failed mark comes from the retry count".
2. **The hook is renamed, not extended.** `useCollectionLiveDocuments` becomes `useCollectionRuns`, with `select: collectionRunsOf`. A hook named for live documents that returns marks would misname what it returns. Polling is unchanged: `POLL_INTERVAL_MS` while `liveIds.size > 0`, stopped otherwise; a failed count alone does not poll. `liveIdsOf` stays as the helper `collectionRunsOf` and the polling check use. Rejected: a second hook with its own `select` beside the old one (two observers and two names for one read; R11 says one query).
   - Consumers `CancelQueued.tsx` and `CancelViewStep.tsx` read `data.liveIds` where they read the set; `CancelViewStep`'s prop type becomes `Pick<UseQueryResult<CollectionRuns>, "data" | "isError" | "refetch">`. Their behaviour does not change; step 2 reworks Cancel's labels.
3. **`retryCollection(collection: CollectionSlug): Promise<CollectionRetryResponse>`** on `TranslationRepository`. The HTTP client sends `POST` to `ENDPOINTS.collectionRetry` with `collection_slug` in the path, no body, and returns `answer.data`; failures (501 included) surface as the client's `ApiRequestError` with the server message, as cancel's do. Rejected: a request object `{ collection }`; one field, and the route carries it in the path.
4. **The mutation** `useRetryCollectionTranslations` in `mutations/`: `mutationFn: (collection: CollectionSlug) => repository.retryCollection(collection)`, `onSettled: () => refresh()`. Same shape as `useCancelTranslations`.
5. **Test doubles.**
   - `InMemoryTranslationRepository.retryCollection` delegates to a new `StubWorld.retryFailed(collection)`: every document of the collection with a failed run gets its runs put back to queued; it answers `{ queued, skipped: 0, more: false }` with `queued` counting runs.
   - `StubWorld.collectionStatus` reports `retry: { documents }` (documents with a failed run) where the stub serves the retry route, and omits `retry` where it does not.
   - The stub's HTTP routes serve `collectionRetry` (right: `translateInBulk`) together with cancel, under `servesCancelAndRunNow`.
   - `ThrowingTranslationRepository.retryCollection` is `notImplemented`.
   - The shared repository contract gains a retry case so the doubles cannot drift from each other.
6. **Barrel.** `entities/translation/index.ts` exports `useCollectionRuns` and the type `CollectionRuns` (their consumers, the strip, are step 2). `useRetryCollectionTranslations` is not exported yet: `a-barrel-publishes-only-what-is-taken` refuses a name nothing outside the entity takes, so step 3 (`RetryFailed`) adds it to the barrel with its consumer. Nothing is added to `src/index.ts`.

Placement: selector and type in `model/` (pure, no framework), hook in `queries/`, mutation in `mutations/`, call in `api/`, doubles in `__tests__/`. The layers rule holds: widgets import the entity by its barrel only.

New surface: `collectionRunsOf`, `CollectionRuns`, `useCollectionRuns` (renamed), `useRetryCollectionTranslations`, `retryCollection`. Each has its consumers in this task's later steps, except the repository method, which has the HTTP client and the doubles as implementers. Shape check: no field added to a published type; `CollectionRuns` has no optional field and no always-together pair; the one new parameter is on a new method. None fired.

Written contract owed to callers: `retryCollection` answers `queued` and `skipped` in runs, not documents, and `more` when the request limit stopped it short; with nothing failed it answers `{ queued: 0, skipped: 0, more: false }`. The repository contract suite carries it.

Escalate: no; one slice, one layer, no new seam.

## Acceptance Criteria

Each criterion also names the criterion of the plan it serves.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2, R11 (plan AC1) | A document with a pending and a running locale counts once, as translating; a document with only pending locales counts as queued; `queued + translating` equals the size of `liveIds`; settled entries count for nothing | new `model/__tests__/collectionRuns.test.ts`: `bunx vitest run src/client/entities/translation/model/__tests__/collectionRuns.test.ts` (from the package) | exit 0, the cases run |
| AC2 | R3 (plan AC2) | `failed` equals `retry.documents`; failed entries in `docs` are ignored (three failed entries with `retry: { documents: 1 }` give 1; failed entries with `retry` absent give 0; `retry: { documents: 0 }` gives 0) | same file | exit 0, the cases run |
| AC3 | R11 | Two components reading `useCollectionRuns` for one collection cause one `getCollectionStatus` read and see the same counts; polling runs at `POLL_INTERVAL_MS` while a document is live and stops when none is, a failed count alone not keeping it going | new `queries/` test over `InMemoryTranslationRepository` with fake timers: `bunx vitest run src/client/entities/translation/__tests__/collectionRuns.query.test.tsx` | exit 0, the cases run |
| AC4 | R6 | `HttpTranslationRepository.retryCollection("pages")` sends `POST` `/retry/pages` and returns the answered `{ queued, skipped, more }`; a 501 or other failure rejects with `ApiRequestError` carrying the server message | `HttpTranslationRepository.test.ts`, new cases: `bunx vitest run src/client/entities/translation/__tests__/HttpTranslationRepository.test.ts` | exit 0, the cases run |
| AC5 | R6 | On the in-memory double and on HTTP over the stub (the one contract suite): with nothing failed, retry answers `{ queued: 0, skipped: 0, more: false }`; with one failed document, it answers `queued` for its runs and the next collection status has no failed document (`retry.documents === 0`) and the document live | `TranslationRepository.contract.ts` new cases, run by `InMemoryTranslationRepository.test.ts` and `HttpTranslationRepository.test.ts`; `ThrowingTranslationRepository.red.test.ts` still binds the suite and stays red | exit 0 for the first two files; the throwing file keeps failing its cases |
| AC6 | R6 (plan AC8) | After `useRetryCollectionTranslations` settles, by success and by failure, the collection status query is refetched | `__tests__/mutationsRefreshOnSettle.test.tsx`, new cases: `bunx vitest run src/client/entities/translation/__tests__/mutationsRefreshOnSettle.test.tsx` | exit 0, the cases run |
| AC7 | R11 | Cancel and its view step read the new hook with no change in behaviour: every test of the bulk panel passes unchanged | `bunx vitest run src/client/widgets` | exit 0, same 22 files green as before |
| AC8 | R6 | Every implementer of the repository has `retryCollection` | `bun run check-types` | exit 0 |
| AC9 | — (plan AC12) | No new export in `src/index.ts`; both ceilings hold; lint adds no finding in the changed files | `git diff -- src/index.ts` empty; `bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts`; `bunx ultracite check <changed files>` | empty diff; size test exit 0; no new finding |

## Pre-flight

Run from `packages/payload-plugin-translator` against the untouched tree.

- AC1: `bunx vitest run src/client/entities/translation/model/__tests__/collectionRuns.test.ts` gives "No test files found", exit 1. Change. It is red by absence of the file, so the red step in the build must show each case failing on an empty selector, not on an import error.
- AC2: same file, same result. Change.
- AC3, AC4, AC5, AC6: the cases do not exist. For AC6, `mutationsRefreshOnSettle.test.tsx -t "retry"` reports 5 skipped, 0 run; the criterion cannot pass on an untouched tree. Change. AC4 and AC5 are added to files that exist and pass today (`HttpTranslationRepository.test.ts`, the contract suite); the new cases are red against a stubbed `retryCollection` returning an empty value.
- AC7: widget suites, 22 files, 206 tests, passed. Invariant (passes now).
- AC8: `bun run check-types` exit 0. Invariant (passes now).
- AC9: `src/index.ts` untouched; size test 4 passed; lint on the entities folder shows only existing `no-duplicate-imports` warnings (the new files must add none). Invariant.

## Risk notes

- Risk: low. A client-side slice with a unit-testable core; no data change; no shared server code. The one wide touch is the repository interface, which five implementers satisfy and the type-check names.
- Size: normal. A published-shape change on an interface with several implementers, and a contract owed to callers (the retry answer), so the light path does not apply.
- `HttpTranslationRepository.ts` gains one method; if it crosses the 80-statement ceiling the retry call moves to its own file beside it, not the ceiling up. Statement count before the change is not recorded here; the size test in AC9 decides.
- Renaming the hook touches `CancelQueued.tsx` and `CancelViewStep.tsx` only; a grep of `src` found no other reader.

## Open questions

1. [non-blocking] Panel header placement of the box (plan open question 1). Not step 1's work. Recommended: as the plan says, in `PanelHeader`, after the heading, in step 3.
2. [non-blocking] Retry while a retry is in flight (plan question 2). Not step 1's work. Recommended: no extra client guard; the button is busy while the request runs (step 2).
3. [non-blocking] Marks while the first read loads or fails (plan question 3). Step 1 only hands the components `data === undefined` in that state. Recommended: draw no marks until data exists (step 2).
4. [non-blocking] The stub reports `retry` where it serves the retry route and omits it elsewhere, which ties retry to `servesCancelAndRunNow`. Recommended: keep the tie; step 2 needs one scenario with retry and one without, and the existing `abilities-limited` scenario is the one without.

## Decisions by the owner

2026-12-15 - decided by the owner: the design in the task definition (layout, marks, actions, scope) is approved as written; every item in its Decisions section stays as is.
2026-12-15 — approved by the owner: build as written.
