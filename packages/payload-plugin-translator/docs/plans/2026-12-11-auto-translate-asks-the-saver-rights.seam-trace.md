## Seam trace — auto-translate asks the saver's rights

Round 2

Source: packages/payload-plugin-translator/docs/plans/2026-12-11-auto-translate-asks-the-saver-rights.design.md, revision 2. Code was read for interfaces only: `enqueueAfterSave.ts`, `AutoTranslate.policy.ts` `passesPublishGate`, `memoised.ts`, `TranslatorAccess.types.ts`, `wireTranslateRunner.ts`, `translateDocument.ts` `publishIfAsked`, `recordThenNotify.ts`, `RunRecord.store.ts` (`patch`, `recordStarted`, `findLive*`), and Payload's `collections/operations/utilities/update.js` l.197-315.
Saved: packages/payload-plugin-translator/docs/plans/2026-12-11-auto-translate-asks-the-saver-rights.seam-trace.md
Re-trace: round 2. Re-decided: D2, D3, D4, and new D8. The model was updated only where those changed it.
Model: 10 parts · 9 seams (5 global) · 6 shared values
Confirmed by: NOBODY. The run was under a caller; the assumptions are listed under Open questions.
Lenses: concurrency, security, contract, structure, evolution · stack packs: headless-cms (HC4)
Runs: runtime + growth (G2 re-run because D4 touched it; G4 is new with D8; G1 and G3 are unchanged since round 1)
Scenarios: 4 traced (the scenarios behind round-1 findings 1–4) · no new scenario, because the cap was reached and the breaker covered the withdraw and re-read seams
Breaker: 8 runtime breaks and 2 growth breaks returned · 3 admitted (B8 → finding 1, B5 → finding 2, B2 and B4 → finding 3) · 4 dropped (listed below) · growth breaks folded into the growth table

### Round-1 findings

1. **Race on the stored publish decision (T6, B3).**
   - Closed by D8 for the traced interleavings: R2-T6a/b/c and R2-B3 in both orders, with transactions.
   - New finding 1 reopens D8's mechanism: the withdraw can be undone by the worker's own row write.
2. **World list kept in two parts, failing open.** Closed by D4: the publish ask has no world check, and R2-B7 held.
3. **Gate asked about a user without a collection.** Closed by D2: R2-T5 held.
4. **Bulk: asks per document, no memory, bound per ask.** Closed by D3 for one shared `req` (R2-T7 held). New finding 2 is the proxy-`req` case.
5. **No test catches a swapped gate mapping.** Closed: build step 4 carries the test.
6. **Docs for the scheduled publish channel and for drafts without `documentTranslation`.** Closed: build step 5 carries both.

### Your worry

None given.

### Findings

Findings 1 and 2 need a design decision; they reopen D8 and D3. Finding 3 is a build-time note on the docs, plus an open question about scope.

#### 1. mismatch + race — the worker's `recordStarted` writes the whole run row back and undoes a withdraw, so content saved by a user refused `publish` is published in de/fr

Seams: S5 (auto → store, withdraw), S6/S9 (store ⇢ worker) · Scenario: R2-T6, a new interleaving (breaker B8).

**Verified fact.** Payload's `update` operation writes the whole merged document, not just the fields passed:
- `beforeChange` merges `data` into the stored document (`utilities/update.js` l.197).
- `dataToUpdate = { ...result }` is then sent to `db.updateOne` (l.284, l.312).
- `RunRecord.store.ts` `patch` (l.261) is a `payload.update({ where, data })`, and `recordStarted`, `recordSettled` and the planned `withdrawPublish` all go through it or the same operation.

**At that step (Postgres, transactions on).**
1. Rows R1/de and R1/fr read `{publishOnTranslation: true}`.
2. t0: the worker calls `find(R1,de)` and reads `true`.
3. t0.1: `recordStarted` → Payload `update`. Its internal find reads R1/de as `{publishOnTranslation: true, startedAt: null}`.
4. t0.2: B's transaction TB withdraws R1/de and so takes the row lock. The worker's `updateOne` waits on it.
5. t1: TB commits doc 42 as "Hello world" with R1/de `false`.
6. The worker's `updateOne` proceeds and writes the merged row it read at t0.1: `{publishOnTranslation: true, startedAt: t0.1, …}`.
7. The worker reads the source "Hello world" (B's content).
8. The pre-publish re-read returns `true`, and the worker publishes de.

**The reverse direction.** `withdrawPublish`'s own merged write can reset a `startedAt` or `settledAt` that the worker committed between the withdraw's find and its write. D8's step-2 test is aimed at this direction, but it states as fact the opposite of l.284 ("pins that Payload's `updateOne` writes only the given columns").

**Guarantee vs assumption.**
- Guarantee (needed by S5): "`withdrawPublish` … writes only that column".
- Assumption (S9): "if the worker's source read saw a non-granted saver's committed content, the re-read sees `false`". The flag is "only goes down" (D8 invariant).
- The run store's writes go through an operation that writes every column from a snapshot taken before the lock.

**Consequence.**
- de/fr translations of B's text go public, although B was refused `publish`. This is the exact outcome D8 exists to stop.
- The stored row reads `true`, so nothing records that a withdraw ever happened, apart from B's warn line ("withdrew 2").

**Decision needed.** How the run store writes one column without rewriting the others. Two options:
- a column-level write, through the database adapter rather than the `update` operation;
- the worker's writes never carry `publishOnTranslation`, and the withdraw's write never carries `startedAt` or `settledAt`, which the merged write cannot promise.

Either way, D8's "flag only goes down" must hold against the store's own other writers, not just against other savers. → /sp-architect, reopens D8.

#### 2. unstated — on an upload collection the memo misses for every document; a hung gate then holds a sequential Mongo bulk past the transaction lifetime and the whole bulk publish rolls back

Seams: save-op → auto (S3), auto → askAtSave (S4) · Scenario: R2-T7, upload variant (breaker B5).

**At that step.**
1. Upload collection `media` has opted in. Mongo runs with a replica set and `bulkOperationsSingleTransaction: true`, so the documents are processed one after another in one transaction. A bulk publish of 20 documents carries a file, and the `translate` gate hangs.
2. Payload gives each document a proxy `req` (`isolateObjectProperty`; D3 Consequences already states that the memo misses here).
3. Each document waits 5 s, so the transaction is still open after 20 × 5 s = 100 s.
4. Mongo's default `transactionLifetimeLimitSeconds` is 60. The transaction is aborted at about document 12, and the next statements fail.

**Assumption.** S3: "the same `req` object across a bulk → memo hits". D3: "at most 10 s per request". R9: "must never fail or roll it back".

**Consequence.**
- The editor's bulk publish fails and nothing is saved.
- The log shows about 12 `timed-out` lines and then the abort error.
- Before this change the save waited on no host code, so this failure mode is new.

**Decision needed.** What the memo is keyed on, so that one operation's documents share it even through Payload's per-document proxy. Candidates are the transaction id, or the proxy's target. The other option is to accept the case and document it next to the 5 s bound. → /sp-architect, reopens D3 (small: the memo key, not the policy).

#### 3. unstated (docs) — D8 protects only runs that a non-granted save on an auto-translate collection can withdraw; panel-queued publishing runs are outside it

Seams: routes → store (S8), auto → store (S5) · breakers B2 and B4.

**B2.**
1. `pages` has not opted into auto-translate.
2. Editor A (granted) queues "translate and publish" from the panel, so rows P1 are `true`.
3. Author B (`publish` refused by the plugin, allowed by Payload) publishes "Prices 2027".
4. No auto hook runs on `pages`, so nothing withdraws P1.
5. The worker publishes de/fr of B's text.

**B4** (the same on an opted-in collection, Postgres).
1. B's TB runs `findLive` → [] and withdraw → 0, and has not committed yet.
2. A's panel insert commits P2 `true`. The route does not write doc 42's main row, so it does not wait on TB's lock.
3. TB commits.
4. P2 publishes B's content.

**Status.** Both predate this change: a 2.0.0 auto run for B would have published too. Both are outside R5's letter, which speaks of "a run queued by a publish".

**Consequence.** The README text proposed in build step 5 ("a later save without `publish` keeps translations drafts, publish from the panel") is untrue for panel-queued runs and for collections that have not opted in. A host who reads it as a general rule will over-trust it.

**Decision needed.** Build-time note: build step 5's README and UPGRADING text must say "auto-translated runs" and must not promise anything for panel-queued runs. Whether panel runs should get the same protection is a scope question for the owner (Open question 2). → the contract of build step 5; reopens nothing.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why — smell or step |
|---|---|---|---|---|---|---|
| G1 a right asked at save time | unchanged since round 1 | 2 → 2 | S2 | `SaveGates` + root literal | registered | — |
| G2 a world kind | Payload per-locale status, then per-locale scheduled publish | 3 → 3 traced. The breaker counts 5 for per-locale status: a per-locale baseline and a locale check in auto's cheap checks. These are what counts as a publishing save, not where publishing acts | `World` union | none: the rule "where publish takes effect" now lives only in the worker | registered | Round-1 finding 2 closed: the ask is not gated by world, so omitting the new kind stores no unasked `true`. What remains: if `passesPublishGate` misclassifies a new world's publish as a non-publish, no withdraw runs. That is the shape of Open question 1 (draft saves never withdraw), not a new finding |
| G3 a call site of host gates | unchanged since round 1 | 1 + JSDoc | documented request shape | none | plug-in | — |
| G4 a writer of the publish flag | panel route (exists), then a "re-translate stale" job (proposed) | 3 → 4: the new writer's own publish ask, identity and busy check, plus the store | none | the rule "the flag is `true` only when publish is granted" is now copied twice (auto step 6, routes `mayPublish`); each writer adds one copy | registered | each new writer also inherits finding 3's race, because only auto withdraws |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| — | — | — | — | Round 1's central switch is gone: 1 part (the worker) now holds "where publish acts". The rule "the flag is `true` only when granted" is held in 2 writers (auto, routes), each at its own call site and not on opposite sides of a global seam, so it stays below the central-switch threshold. Threaded shape: the flag crosses S5, S6 and S9, which is 3 seams, all owned by the run store. Not counted as a smell, because one owner holds it. |

### Seams that held

| Seam | Scenarios | Result |
|---|---|---|
| S4, identity-filled request | R2-T5 | `findByID` bot → gate sees `collection: "users"` → queued `(7, users)` |
| S4, memo on one `req` | R2-T7 (Postgres parallel; Mongo sequential, hung gate) | 2 gate calls; ≤ 10 s / ≤ 5 s; 1 error line, 50 skip lines; identity in the key keeps users apart |
| S5, withdraw in the saver's transaction | R2-T6a, R2-B3 both orders | rows lowered and content committed together; the mirror order stays a draft (accepted) |
| S9, pre-publish re-read | R2-T6b, R2-T6c, retries | B's committed withdraw is seen; each retry attempt re-reads from `find` (`recordSettled` only on final outcome). Holds apart from finding 1 |
| S5/S6, publish ask in every world | R2-B7 | refused author's single-layer row stores `false`; drafts switch keeps it a draft |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| B1: a draft save never reaches the withdraw, so a queued publishing run publishes draft content | Table 1, auto step (1): `passesPublishGate` is the withdraw's precondition by design. Table 1, worker: "reads source (latest layer)". This is the source's Open question 2 (later draft save published by a queued run; predates 2.0.0; assumed a follow-up). It is not new to this round. Kept open below. |
| B3: T6 without transactions (the worker publishes before B's withdraw runs) | Table 4, S5: "statements run in the given transaction scope". The source's Open question 1 accepts T6 and B3 on hosts without transactions. |
| B6: SQLite's write lock is held by the save for up to 10 s while the gates run, so other writers wait or fail | The outcome depends on the adapter's busy timeout, which the model does not hold. Moved to Not knowable. |
| B7: one transient `threw` is cached for the whole request, skips 50 documents and withdraws 40 granted rows | Table 1, auto step 7: "every save … not a granted publish" withdraws. `threw` is not granted by design (fails closed). D3 Consequences: "a cached failure fails closed for the whole request". The source's Open question 3 accepts that a permitted saver's run loses its publish. The outcome is drafts, never an unasked publish. |

### Open questions

1. **Draft saves never withdraw.** Draft content saved after a publish goes public through a queued publishing run (breaker B1). The breaker also showed that the same hole widens with each future world whose publishing saves `passesPublishGate` does not recognise.
   - Scenarios that depended on it: B1, G2.
   - Assumed in this run: the source's Open question 2 (out of this patch, a follow-up).
2. **Are panel-queued publishing runs in D8's scope?** (finding 3)
   - Scenarios: B2, B4.
   - Assumed: no, since this predates the change and is outside R5's letter. Owner to confirm.
3. **Carried from the source.** Open question 1 (no transactions), Open question 3 (R12 narrowed), Open question 4 (the re-read versus owner decision 3), Open question 5 (AC2 wording), Open question 7 (restoreVersion, duplicate).
   - Assumed as the source assumes.

### Not knowable from the model

- **How long a save holds SQLite's database-wide write lock while the gates run (up to 10 s), against the adapter's busy timeout. Do other editors' saves and worker writes fail?** (breaker B6)
  - How to settle it: read the SQLite adapter's busy timeout, then measure in apps/dev with a 6 s gate in build step 4.
- **Whether a Mongo bulk with `bulkOperationsSingleTransaction` on an upload collection really gets one proxy per document within one session** (finding 2).
  - How to settle it: read `update.js` around the upload branch, or test in build step 4.
- **Whether 5 s is the right bound** (unchanged).
  - How to settle it: measure in build step 6.

### Traces

The model and traces below are the ones handed to the breaker (round 2; round-1 model rows not touched by D2, D3, D4 or D8 are carried as recorded).

<details><summary>Model (round 2) and traces</summary>

### Table 1 — Parts

| Part | Responsibility | Runs | Deployed by |
|---|---|---|---|
| root | composition at config time: builds the rights table, then wires auto-translate with `gates: { translate: rights.resolve(TRANSLATE), publish: rights.resolve(PUBLISH) }` | server, config time | plugin |
| rights | `resolve(TRANSLATE)` → host `translate` gate (always present); `resolve(PUBLISH)` → the `publish` gate of the `documentTranslation` module, `undefined` when that module is not configured | server, config time | plugin |
| save-op | Payload's save operation (REST save, Local API, scheduled-publish job, list-view bulk). Owns `req`, `req.user`, the save transaction; calls `afterChange` per document. Writes the document's main row before `afterChange` | server | Payload |
| auto | `afterChange` hook (only on collections/globals that opted into auto-translate) → `enqueueAfterSave`: (1) cheap checks — skip-context key, policy, localization, `req.locale === sourceLocale`, `passesPublishGate(doc, world)` (single-layer → true; layered → `_status === "published"`), source content changed against previous published (layered) or previousDoc, tasks non-empty, every task `publishOnTranslation: true`; (2) `identityOf`; (3) nobody → skip; (4) unnameable → skip; (5) translate ask, not granted → skip; (6) publish ask (in every world) — undefined gate or not granted → tasks remapped `false`; (7) `findLive(document)` and, for every save that reached here and is not a granted publish (including the skips at 3–5), `withdrawPublish(document)`; `admitWork` (any unsettled row → whole save skipped, one warn line with the withdraw count); (8) `authorisedByTheSave`; (9) `enqueue`. All run-table statements use the save's transaction scope | server, inside the save transaction | plugin |
| askAtSave | inside auto: per-request memory `WeakMap<req, Map>`; key `${right}:${identity.collection}:${identity.id}`; stores the promise; builds the gate's request `panelRequest({ ...req.user, collection: identity.userCollection }, { headers, payload, i18n }, { buildRequest: createLocalReq })` inside its catch; races `askGate` against 5000 ms (timer cleared); never rejects; logs threw/signalled/timed-out once per memo entry with `err` | server | plugin |
| access | `askGate(gate, req) → granted | refused | threw(cause) | signalled(cause)`; `holdsGate` (routes) rewritten over it, behaviour unchanged | server | plugin |
| gate | host gate functions `translate`, `publish`: `({ req, channel }) → boolean | Promise<boolean>`; no document argument | server, host code | host |
| store | run store: `findLive*`, `enqueue` (one row per (run handle, targetLng); run grouped by `{document, sourceLng, publishOnTranslation, requesterId, requesterCollection}`), `withdrawPublish(document) → number` (sets `publishOnTranslation: false` on that document's rows with `settledAt` unset and flag `true`; implemented as find then update per id; writes only that column), `recordStarted` (sets startedAt, attempts, settledAt null), `recordSettled` (only on final outcome: delivered/failed after last attempt/abandoned/cancelled), `find({handle, targetLng})` | server | plugin |
| worker | Payload job, per (handle, targetLng), no transaction around the handler: `find(key)` → row; `recordStarted`; reads source (latest layer) as requester; translates (can take minutes); `saveTranslation` to target locale (its own Payload operation); then `publishIfAsked`: if row flag at start was `true` and layer is drafts → re-reads `find(key)` and publishes only if it still reads `true`. Each retry attempt starts again from `find(key)` | worker | plugin |
| routes | HTTP routes and panel controls; `enqueue-translation` asks `mayPublish(req)` when `publish_on_translation` is requested and writes rows with that flag; available on collections whether or not they opted into auto-translate | server | plugin |

### Table 2 — Seams

| # | Seam | Kind | What crosses | Global |
|---|---|---|---|---|
| S1 | root → rights | → config time | `resolve({module, right}) → TranslatorGate | undefined` | no |
| S2 | root → auto | → config time | `configureAutoTranslate(..., gates: SaveGates)` with `SaveGates = { translate: Gate|undefined; publish: Gate|undefined }`; deps get `buildRequest: createLocalReq` | no |
| S3 | save-op → auto | → sync, in save transaction | `{ doc, previousDoc, req: { user?: {id, collection?, _strategy?, ...}, transactionID?, context, locale, headers, i18n, payload }, versions }` once per document; one `req` may serve many documents (bulk: parallel by default, sequential with Mongo `bulkOperationsSingleTransaction`; upload collections with a file get a proxy `req` per document) | yes |
| S4 | auto → askAtSave → gate | → sync, raced against 5000 ms, memoised per req/right/identity | gate receives `{ req: LocalReq { user: {...req.user, collection: <identity collection>}, headers, i18n, payload, locale default|null, no transactionID, context {}, no body/query }, channel: channelOf(req.user._strategy) }`; `granted` only for `=== true` | yes |
| S5 | auto → store | → sync, in save transaction | `findLive*(document) → unsettled rows`; `withdrawPublish(document) → n`; `enqueue(AuthorisedWork[])` each `{ publishOnTranslation, requester {userId, userCollection}, filters, lists }` | yes |
| S6 | store ⇢ worker | ⇢ async (Payload jobs) | job input `{ handle, targetLng }`; row `{ document, sourceLng, targetLng, publishOnTranslation, requesterId, requesterCollection, filters, lists, startedAt?, settledAt? }` read at attempt start | yes |
| S9 | worker → store, pre-publish re-read | → sync, autocommit | `find({handle, targetLng}) → row | null`; publish iff `row?.publishOnTranslation === true` | yes |
| S7 | worker → host collection access | → sync | `update` rule asked as the rebuilt requester before each write | no |
| S8 | routes → access / store | → sync | `holdsGate(gate, req)`; panel enqueue writes rows with its own flag | no |

### Table 3 — Shared state

| Value | Owner | Writers | Readers | Lives | How a reader learns it changed |
|---|---|---|---|---|---|
| run row `publishOnTranslation` | store | auto `enqueue` (insert: `true` ⇔ save is a publish and publish verdict granted); panel route (insert); auto `withdrawPublish` (`true`→`false` only, on unsettled rows, in the saver's transaction) | worker at attempt start; worker again just before publishing | DB run row | the pre-publish re-read |
| run row requester | auto / panel | insert only | worker | DB | never changes |
| unsettled-run set per document | store/worker | insert; `recordStarted` (settledAt null); `recordSettled` on final outcome | auto `findLive` + `admitWork` (busy → skip the whole save) | DB | read at each save |
| source document content | save-op | every saver (including saves carrying the skip-context key, and saves on non-source locales) | worker reads latest layer at attempt start | DB | read when the job runs |
| `req.user` of the save | save-op | auth strategy sets `collection`, `_strategy`; Local API takes the caller's object; scheduled-publish job sets `collection` only | auto (`identityOf`), copied into the gate's request with `collection` filled from the identity | memory | per request |
| save-time verdict memo | askAtSave | first ask per (req, right, identity) | later documents of the same req | WeakMap keyed on req | lives as long as the req object |

### Table 4 — Promises

| Seam | Provider guarantees | Consumer assumes | Each side knows about the other |
|---|---|---|---|
| S2 | root passes `{ translate: resolve(TRANSLATE), publish: resolve(PUBLISH) }`, required keys | undefined translate = refusal; undefined publish = draft | auto knows nothing of the rights table |
| S3 | `afterChange` once per document with the operation's `req`; one `req` may serve many documents; `req.user` is what the caller supplied or the strategy produced; main row written before `afterChange` | the same `req` object across a bulk → memo hits; the document's main row lock is held by the save's transaction until commit (Postgres; SQLite with transactions); Mongo with replica set → write conflict | auto knows skip-context key, transactionID |
| S4 | gate returns boolean or throws, may be slow, may read `req.user.collection`, role, channel; no document argument | gate is repeatable; per-user verdict is valid for every document in the request; 5 s bound per right per request; never rethrown | gate knows the documented request shape |
| S5 | `findLive` returns every unsettled row; `withdrawPublish` lowers every unsettled `true` row of the document and only that column; statements run in the given transaction scope | after a non-granted publishing save commits, no unsettled row of that document reads `true`; a DB fault here rolls the save back (accepted) | auto knows that the worker re-reads the flag before publishing |
| S6 | row values as last committed; `settledAt` set only on final outcome | flag read at attempt start may be stale; the re-read is authoritative | — |
| S9 | `find` returns the committed row (read committed) | if the worker's source read saw a non-granted saver's committed content, the re-read sees `false` | worker knows the flag may be lowered |
| S8 | unchanged; panel enqueue writes `publishOnTranslation` from the route's `mayPublish` | — | — |

### Table 5 — Growth axes

| Axis | Next instance | The one after |
|---|---|---|
| G1 a right asked at save time | `translateInBulk` on a bulk save (proposed) | a cost-cap right (proposed) |
| G2 a world kind | Payload per-locale status (`localizeStatus`) (proposed) | per-locale scheduled publish (proposed) |
| G3 a call site of host gates | the save (this change) | an MCP tool or scheduled re-translate (proposed) |
| G4 a writer of the run row's publish flag (new with D8) | the panel route (exists) and auto withdraw | a future "re-translate stale" job queuing publishing runs (proposed) |

### Scenarios (round 2)

| # | Name | Kind |
|---|---|---|
| R2-T6 | A (publish granted) published "Hello" → run R1 queued `true`; B (translate yes, publish no) publishes "Hello world"; variants a: job not started; b: job read source before B commits; c: job re-read before B commits; B3: two first saves at once, Postgres with transactions, both orders | interleave |
| R2-T5 | import bot via Local API with `user = payload.findByID({collection:"users", id:7})` (no `collection`), one auth collection; gate requires `req.user.collection === "users"` | edge |
| R2-T7 | list-view bulk publish of 50 articles by one editor, one `req`; Postgres parallel; Mongo sequential with a hung gate | edge |
| R2-B7 | `pages` single-layer; author U2 translate yes, publish no, saves → run queued; deploy turns drafts on before the job | actor / evolution |

### Traces

R2-T6a — Postgres, transactions on, `articles` layered, doc 42 published "Hello" by A=U1; rows R1/de, R1/fr `{publishOnTranslation: true, requester (1, users), settledAt: null, startedAt: null}`; B=U2 `{id:2, collection:"users", _strategy:"local-jwt", role:"author"}`.
| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | save-op | B PATCH publish title "Hello world"; transaction TB; main row 42 written (row lock); version v2 | `{doc: {_status: published, title: "Hello world"}, req: {user: U2, transactionID: TB, locale: en}}` | uncommitted | S3 | — |
| 2 | auto | cheap checks: locale en; layered; published; baseline previous published "Hello" ≠ "Hello world"; tasks [de, fr] `true` | — | — | S3 | — |
| 3 | auto | identityOf → named (2, users) | — | — | S3 | — |
| 4 | askAtSave | translate, key `translate:users:2`; gate → true | granted | memo | S4 | timeout → skip, still withdraw |
| 5 | askAtSave | publish, key `publish:users:2`; gate → false | refused; tasks remapped `false` | — | S4 | — |
| 6 | store | findLive(articles,[42]) in TB → [R1/de, R1/fr]; withdrawPublish(42) in TB → 2 | R1 rows `false` (uncommitted) | — | S5 | DB fault → save rolled back (accepted) |
| 7 | auto | admitWork → busy; one warn with withdraw count 2; return | — | — | S5 | — |
| 8 | save-op | commit TB | doc v2 + R1 rows `false` visible together | — | S5 atomicity | — |
| 9 | worker | find(R1,de) → `false`; recordStarted; source "Hello world"; de draft; publishIfAsked(false) → no publish | de/fr drafts "Hallo Welt" | published de/fr unchanged | S6 | — |
End: B's content not published in de/fr. GUARD (D8 withdraw). A's "Hello" never published in de/fr (accepted, owner Open question 3).

R2-T6b — as a, but the worker's attempt started at t0: find → `true`; recordStarted; source read "Hello" (TB not committed). TB commits at t1 (R1 `false`). Worker t2: de draft "Hallo"; publishIfAsked: asked `true`, drafts → re-read find(R1,de) → `false` → no publish.
End: de "Hallo" draft; published de unchanged. GUARD (D8 re-read). Over-conservative for A, as in a.

R2-T6c — worker re-read at t1 reads `true` (TB uncommitted; read committed does not wait), publishes de "Hallo" (translation of A's "Hello", source read before TB). Its publish write waits on doc 42's row lock if it touches the main row; TB commits; publish proceeds.
End: de "Hallo" published — content A, granted, published. Held.

R2-B3 — no live run; A and B publish doc 42 at the same moment. Order A first: TA locks row 42; TB waits on the lock; TA: granted, findLive [] → enqueue R_A `true`, commit; TB proceeds; findLive (new statement snapshot) → [R_A]; B not granted → withdraw R_A → `false`; busy → skip; commit. Worker: R_A `false` → draft of latest (B's) content. Held. Order B first: TB: refused, findLive [] → withdraw 0 → enqueue R_B `false`; commit; TA: granted, findLive [R_B] → busy skip, no withdraw, no upgrade. Worker: draft of latest (A's) content. Mirror accepted (no upgrade). Without transactions (SQLite default, Mongo without replica set) both findLive may return [] → both rows queued; accepted Open question 1.

R2-T5 — one auth collection `users`; B7 = findByID → `{id:7, email, role:"import-bot"}` no `collection`, no `_strategy`; `payload.update({collection:"articles", id:44, data:{_status:"published",...}, user: B7})`.
1 save-op Local API req `{user: B7}`. 2 auto identityOf → named (7, users) inferred. 3 askAtSave builds `{...B7, collection: "users"}`; channel `other`. 4 gate `req.user.collection === "users" && role ∈ {editor, import-bot}` → true → granted. 5 publish gate → true (bot role) → tasks stay `true`. 6 findLive [] → enqueue run `{true, (7, users)}`. 7 worker rebuilds (7, users), writes, publishes.
End: R13 route works. Held. GUARD (D2 unit + integration test).

R2-T7 — Postgres, one `req` R, 50 docs, parallel `afterChange`; editor U1 granted both.
1 save-op: 50 hooks on R. 2 auto ×50 cheap checks, identity (1, users). 3 askAtSave: first hook creates memo entry `translate:users:1` with the in-flight promise; 49 share it → 1 gate call → granted; same for publish → 1 call. 4 store ×50: findLive in T, no withdraw (granted publish), enqueue. End: 2 gate calls, ≤ 10 s. Mongo sequential, translate gate hangs: doc 1 waits 5 s → `timed-out`, one error line, memo holds it; docs 2–50 get the cached verdict at once; each logs its skip once and calls withdrawPublish (passes publish check, not a granted publish) → 50 indexed updates, 0 rows changed. End: ≤ 5 s, 1 error line, 50 skip lines, nothing queued. Held. GUARD (D3 tests).

R2-B7 — `pages` versions off (single-layer); U2 translate true, publish false. Save → passesPublishGate true (single-layer) → tasks `true` → publish asked (no world check) → refused → remap `false` → row R5 `false`; also withdrawPublish(page) (no live rows). Deploy turns drafts on while R5 queued. Worker: layer drafts; asked `false` → no publish.
End: de/fr drafts. Held. A granted saver's single-layer row stays `true` and publishes after the drafts switch — that saver was granted publish.

### Growth trace G2 (round 2) — a world kind (per-locale status), then another
| # | Part | Must change | Because it knows | Seam contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | core world | add the kind to `World` | the worlds | `World` union | flat |
| 2 | worker | `targetLayer` / `publishIfAsked` act in the new world | where publishing acts | no | flat |
| 3 | auto | `passesPublishGate` — what counts as a publishing save in that world | what a publish save is | no | flat |
If row 3 is forgotten: `passesPublishGate` falls through to `_status === "published"` for the new kind; the save is treated as a non-publish → nothing queued, or as a publish → publish is asked → flag ⇔ granted. No omission stores an unasked `true`.

</details>

### Next

/sp-architect on this slug — reopens D8 (finding 1, how the run store lowers one column without its other writers restoring it) and D3 (finding 2, the memo key under Payload's per-document proxy `req`). Finding 3 is a build-time note for the contract of step 5.
