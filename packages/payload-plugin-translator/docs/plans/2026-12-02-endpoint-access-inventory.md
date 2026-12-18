# Endpoint access inventory

Read against package **0.19.0**. A security check of the translator against the hole the comments
plugin closed in PR #270: a request with no session, no check of the caller, a read with full rights,
and a collection or field chosen by the caller.

## What the plugin exposes

**No server actions.** Nothing under `src/` declares `"use server"`, so there is no function Next.js
lets a plain web request call. The admin talks to the server only through the endpoints below.

**Two server-rendered admin widgets**, `TranslateDocument.server.tsx` and
`BulkTranslationDashboard.server.tsx`, run the host's `access` guard, render nothing when it refuses,
read no documents and pass only flags derived from the config to the client. They sit behind
Payload's admin login.

**Two plugin collections.** The provenance sidecar denies every operation (`access` all
`() => false`, `Provenance.collection.ts`). `payload-jobs` is closed by Payload itself.

**Nine endpoints** under `/api{basePath}` (default `/translate`), all built as
`withAccessCheck(withErrorHandler(handler), access)`. `POST /field` registers only with `fieldLevel()`.

## Endpoints

"Caller check" is what runs before the handler. Every collection slug a caller sends is checked
against the plugin's `collections` setting (`isCollectionAvailable`; `/field` uses the schema map), so
no endpoint reaches a collection the plugin does not manage, such as `users` or an API-key collection.
A read "with the caller's rights" had full rights when the request carried no session (finding 1).

| Method and path | Handler | Caller chooses | Full-rights reads and writes | Caller check before | Caller check after |
|---|---|---|---|---|---|
| `POST /enqueue` | `enqueue-translation/handler.ts` | managed collection, document ids or `select_all`, locales (validated), strategy, publish | queues one job per id and locale; the job runs later as the recorded requester | host guard only | session required (401); every explicit id must be readable by the caller, else 403 and nothing queued; `select_all` already reads ids with the caller's rights |
| `POST /run/:id` | `run-translation/handler.ts` | job id | reads and runs the job, scoped to the plugin's jobs | host guard only | session required; the job's document must be readable by the caller, else 404, the same answer as a missing job |
| `DELETE /cancel` | `cancel/handler.ts` | job ids | cancels and deletes the jobs, scoped to the plugin's jobs | host guard only | session required; jobs whose document the caller cannot read are skipped; jobs whose document was deleted are still cancelled; always 204 |
| `DELETE /cancel-by-collection/:collection_slug` | `cancel-by-collection/handler.ts` | managed collection | reads the collection's queued jobs, cancels and deletes them | host guard only | session required; same skip rule as `/cancel`; always 204 |
| `GET /document/:collection_slug/:collection_id` | `get-document-status/handler.ts` | managed collection, document id | reads the document's jobs | host guard; document filtered by `visibleIds` with the caller | session required; unchanged otherwise |
| `GET /collection/:collection_slug` | `get-collection-status/handler.ts` | managed collection | reads the collection's open jobs | host guard; jobs filtered by `visibleIds` with the caller | session required; unchanged otherwise |
| `GET /stale/:collection_slug/:collection_id` | `staleness/getDocumentStaleness.handler.ts` | managed collection, document id | reads provenance rows | host guard; source document read with the caller's rights | session required; unchanged otherwise |
| `POST /stale/dismiss` | `staleness/dismissStaleness.handler.ts` | managed collection, document id, `target_lng` (not validated) | writes one provenance row | host guard; source document read with the caller's rights before the write | session required; `target_lng` must be a configured locale, else 400 |
| `POST /field` | `translate-field/handler.ts` | field-level collection, `field_path`, document id, locales (validated) | none: the saved draft is read with the caller's rights and only one translatable leaf comes back | host guard only | session required; unchanged otherwise |

## Findings

1. **A request with no session gets full rights.** `withAccessCheck` asks only the host guard, and
   `AnyAccessGuard` lets every request through. With no user, `enforcedAtTheRead` and
   `enforcedAtTheWrite` omit `overrideAccess`, so Payload's default of full rights applies: an
   anonymous caller could read translated drafts through `/field`, enqueue and publish translations,
   and dismiss staleness. Fixed by decision 1; proved by `src/server/features/__tests__/anonymousCaller.test.ts`.
2. **Job actions skip the document.** `/run/:id`, `/cancel` and `/cancel-by-collection` act on job
   ids with full rights and never ask whether the caller may read the document the job translates;
   `/enqueue` queues explicit ids unchecked. Fixed by decisions 2 and 3; proved by
   `src/server/features/__tests__/callerDocumentAccess.test.ts`.
3. **`/stale/dismiss` accepts any `target_lng`.** Fixed by a check against the configured locales;
   proved by `src/server/features/staleness/dismissUnknownLocale.test.ts`.
4. **The documented guard admits any auth collection.** The README example and both sample apps
   accept any signed-in user, so a user or API key of any non-admin auth collection a project adds
   reaches the endpoints. Both sample apps have only the MCP keys collection besides `users`, and
   Payload does not sign those keys in to REST requests (`payload/dist/index.js`, the
   `payload-mcp-api-keys` exclusion), so there the guard is defence in depth. Fixed in the README
   example and the two apps: only users of `config.admin.user` pass. The plugin itself does not
   enforce it; the guard stays the host's. Proved for `apps/dev` by
   `apps/dev/src/integration/translator/dev-config-access.int.test.ts`, which boots the app's own
   config: a caller of the MCP keys collection gets 403, a user of `users` gets 200.

No endpoint lets the caller pick an unmanaged collection or a field outside the translatable leaves,
and no response carries raw document fields, user records or secrets
(`src/server/features/__tests__/unmanagedCollections.test.ts`).

## Decisions

1. **No session means 401, inside the plugin, before the host guard.** `withAccessCheck` refuses a
   request without `req.user`, whatever guard the host passed, so `AnyAccessGuard` now means "any
   signed-in user". This replaces the HTTP half of the 2026-10-02 amendment in
   `2026-10-02-stop-overriding-the-hosts-read-rules.task.md`: an anonymous HTTP caller no longer
   reaches a handler. Unattributed work inside the server process (saves, seeds, migrations) is
   unchanged and still runs unchecked, as decided then. A cron that drains the queue through
   `POST /run/:id` must now sign in. Leaving this to the host guard was rejected: the plugin would
   still answer anonymous requests whenever a host chose `AnyAccessGuard`.
2. **Read access to the document before any full-rights job or provenance action.** The handler asks
   Payload with the caller's rights (`visibleIds`) whether the caller can read the document concerned,
   and treats an unreadable document like a missing one: `/run/:id` answers 404, both cancel
   endpoints answer 204, `/enqueue` answers 403 for explicit ids. The answer never tells whether a
   document the caller cannot read exists. A queued job whose document was deleted can still be
   cancelled: only when `visibleIds` misses an id does one more full-rights look-up of those same ids,
   taken from the plugin's own job rows and never from the request, tell a deleted document from an
   unreadable one.
3. **A job's document is found through the runner's `findByCollection`.** The handler reads the jobs
   of each managed collection, keeps the requested ids and takes `collectionId` from them, with no
   completion filter, so a run that gave up stays cancellable. Rejected: a new `findByHandles(ids)`
   method on `TaskRunner`, exact but a required addition to a public interface that third-party
   runners implement, so not a patch; and making `/run` and `/cancel` require the collection and
   document id, exact and cheap but it breaks the documented `POST /run/:id` contract. Cost: each
   call reads the plugin's stored jobs of every managed collection; Payload deletes completed jobs by
   default, and this is optimised only once measured.

## Open risk

**No cap on documents per enqueue.** `collection_id` has no maximum length and `select_all` reads
every id the caller can see. One request fans out to documents × target locales × retries provider
calls (finding C of `2026-09-15-access-control-surface-research.md`). After decision 1 only a
signed-in user who passes the host guard can trigger it. Kept out of this fix.
