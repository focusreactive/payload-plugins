## Architecture Design — auto-translate asks the saver's rights

Revision 2. The seam trace (`2026-12-11-auto-translate-asks-the-saver-rights.seam-trace.md`) reopened D2, D3 and D4. This revision re-decides them, splits D4 into D4 (what the stored flag means) and D8 (a second save while a run is live), and answers findings 1–6 (see "Seam-trace findings answered"). D1, D5, D6 and D7 stand as first decided.

### The ask (ground truth)
A save queues an auto-translate run only when the saver passes the host's `translate` gate; a save with no user queues nothing; a run queued by a publish publishes only when the saver passes `publish` of `documentTranslation({ access })`, and writes a draft when that module is absent. The decision is made at save time and stored in the run. Constraints: the hook runs inside the editor's save transaction and must never fail or roll it back on a refusal (R9); `configureAutoTranslate` is wired in `plugin.ts` outside the modules; the release is a patch with no new public option and no schema change to `translator-runs`.
Requirements: 2026-12-11-auto-translate-asks-the-saver-rights.md
**Vectors:** structure + concurrency + security (leading: concurrency) — concurrency: the seam trace found a race between the saver whose decision a run stores and the content another saver writes before the job (finding 1), and a bulk save that serves many documents from one request in parallel (finding 4); security: who may queue a paid run and who may publish is the point of the change, and the gate must be asked about the actor the run acts as (finding 3). Contract is not reloaded: its decisions for D1 (gates as plain functions) and the `askGate` verdict stand; the time bound and memory are re-decided under concurrency.

### Decision points
- D1 [load-bearing] How the `translate` and `publish` gates reach `enqueueAfterSave` from the module-less wiring (axis: authz-placement · reversible) — stands
- D2 [load-bearing] Which actor and request the host gate is asked about at save time (axis: authn-identity · reversible) — re-decided
- D3 [load-bearing] The save-time ask under one request serving many documents: memory, time bound, failure logging (axis: contention-cost · reversible) — re-decided
- D4 [load-bearing] What the stored `publishOnTranslation` of an auto run means in every world (axis: writers-ordering · reversible) — re-decided
- D8 [load-bearing] A save whose publish is not granted while a publishing run for the document is live (axis: writers-ordering · reversible) — new, split from D4
- D7 [load-bearing] Run rows queued before the upgrade with no requester (axis: authz-placement · reversible) — stands
- D5 [minor] Order of the checks in `enqueueAfterSave` (axis: placement · reversible) — stands, the withdraw sits in the `findLive` slot
- D6 [minor] New dependencies required or optional in `EnqueueAfterSaveDeps` (axis: abstractions · reversible) — stands

### How it lands on the system
Paths under `packages/payload-plugin-translator/src`.
- **Reuse:** `server/shared/access/holdsGate.ts`, `channelOf.ts`, `panelRequest.ts` with `createLocalReq`; `server/shared/access/memoised.ts` and `PerRequestMemory` (`PanelCollaborators.types.ts`) — the panel already memoises gate verdicts per request; `server/modules/plugin-config/RightTable.ts` `resolve(TRANSLATE | PUBLISH)`; `identityOf` / `requesterOf`; `AutoTranslate.policy.ts` `passesPublishGate`; the run row's `publishOnTranslation`, `requesterId`, `requesterCollection` (no schema change); `RunRecord.store.ts`'s private `patch` and `find(key)`.
- **Touch:** `server/modules/auto-translate/enqueueAfterSave.ts` (order, remap, withdraw), new `server/modules/auto-translate/askAtSave.ts` (the save-time ask), `AutoTranslate.wiring.ts`, `plugin.ts` (call moved below `setUpModules`), `server/shared/access/holdsGate.ts` (over the new verdict, same behaviour), `server/shared/access/authorised.ts` (doc comment), `server/modules/runs/RunRecordStore.interface.ts` and `RunRecord.store.ts` (`withdrawPublish`), `server/features/translate-document/wireTranslateRunner.ts` and `translateDocument.ts` (`publishIfAsked` re-reads the row), `types/TranslatorAccess.types.ts` (gate JSDoc), tests, apps/dev integration tests.
- **No change:** admission (`core/domain/runs/admitWork.ts`), run grouping (`PayloadJobsTaskRunner.ts`), the `translator-runs` schema, the routes.
- **Verified facts the decisions rest on:**
  - Payload's bulk `update` operation (`node_modules/payload/dist/collections/operations/update.js` l.217, l.316-325) serves every document from one `req` and runs `afterChange` for them in parallel, or one after another with `bulkOperationsSingleTransaction`.
  - The worker reads the run row once at job start (`wireTranslateRunner.ts` l.50, then `recordStarted`), then reads the source's latest layer (`shared/payload/documentLocale.ts` → `latestOf`), then publishes (`translateDocument.ts` l.12). It runs with no transaction (`PayloadJobsRunnerProvider.ts` l.142).
  - `payload.update({ where })` is a find followed by an update per id (`update.js` l.178, l.247): the condition is not re-checked at write time.
  - A failed run-table statement inside the save's transaction rolls the save back (`killTransaction`, `swallowOrThrow` rethrows inside a transaction) — the same exposure `findLive` already has.
- **Fit:** the ask is module behaviour in `modules/auto-translate`; the verdict is access plumbing in `server/shared/access`; the withdraw is a run-store operation in `modules/runs`; the re-read is worker behaviour in `features/translate-document`.

### The design
- **Abstractions:**
  - `askGate(gate, req) → GateVerdict` in `server/shared/access/askGate.ts`; `GateVerdict = granted | refused | threw(cause) | signalled(cause)` in `AskGate.types.ts`. Callers: `holdsGate` (existing, rewritten over it, route behaviour identical) and the save-time ask. Unchanged from revision 1.
  - `SaveGates = { translate: TranslatorGate | undefined; publish: TranslatorGate | undefined }` in `server/modules/auto-translate/EnqueueAfterSave.types.ts`. Unchanged from revision 1.
  - `RunRecordStore.withdrawPublish(document) → number` — a new operation on the existing run store, the only owner of run rows. It sets `publishOnTranslation: false` on the unsettled rows of that document whose flag is `true`, and returns how many it changed. Invariant: the flag only goes down.
  - No other new abstraction. The per-request memory is a `WeakMap<object, Map>` used through the existing `memoised` and `PerRequestMemory`; one file needs it, so it stays unexported in `askAtSave.ts`.
- **Dependency direction:** `plugin.ts` → `modules/plugin-config` (`rights.resolve`) and → `modules/auto-translate` (`configureAutoTranslate`) → `server/shared/access` (`askGate`, `panelRequest`, `memoised`), `modules/runs` (store), `core`. `features/translate-document` → `modules/runs` (existing edge). No `modules/*` → `modules/plugin-config`; no cycles.
- **Placement:**
  - `plugin.ts`: `configureAutoTranslate(...)` moved below `setUpModules`, with `gates: { translate: rights.resolve(TRANSLATE), publish: rights.resolve(PUBLISH) }` (D1).
  - `askAtSave.ts` (new): builds the gate's request for the named identity (D2), memoises the verdict per request, right and identity, races `askGate` against 5 s, logs the cause once (D3). Split out of `enqueueAfterSave.ts` because of the package's 80-statement and 8-function ceilings.
  - `enqueueAfterSave.ts`, order: (1) the existing cheap checks up to "no tasks"; (2) `identityOf` without a logger; (3) nobody → skip; (4) unnameable → skip; (5) translate ask, not granted → skip; (6) publish ask whenever translate was granted and the tasks carry intent, in every world — undefined gate or not granted → tasks remapped to `publishOnTranslation: false` (D4); (7) `findLive`, plus `withdrawPublish(document)` for every save that passed `passesPublishGate` and is not a granted publish, including the skips at (3), (4) and (5) (D8); `admitWork`; (8) `authorisedByTheSave`; (9) `enqueue`. Each document's skip is one log line, with the withdraw count in it.
  - `wireTranslateRunner.ts`: builds a "still asked to publish?" function from `runs.find(key)`; `translateDocument.ts` `publishIfAsked` awaits it only when `asked && layer.kind === "drafts"` and publishes only if the row still reads `true`.
- **Data flow & ownership:** `RightTable` owns which gate guards which right. `publishOnTranslation` is decided at save time — stored `true` exactly when the save is a publish and the saver's `publish` verdict is `granted` — and written once at insert by `recordThenNotify` (auto) or by the panel route. Only save-time writers lower it, and only from `true` to `false`; nobody raises it. The worker reads it at job start and again just before publishing. The requester stored on the run and the actor the gate is asked about come from one `identityOf` result.
- **Concurrency:**
  - Atomicity unit: the withdraw runs in the saver's own transaction, so the new content and the downgrade become visible together.
  - Writer set and ordering rule: auto at insert, the panel route at insert, auto's withdraw (down only). The worker only reads. The flag is monotone, so the writers commute (CC3) and a repeated withdraw changes nothing (CC4).
  - Why no window remains (read committed): if the worker's source read saw B's content, B had committed, so the later pre-publish read sees `false`. If the source read came before B's commit, the job translated content a granted saver published.
  - Collision outcome: the queued run degrades to a draft, never to an unasked publish (CC2). Two first saves at the same moment are serialised by the document row lock on Postgres and SQLite with transactions (reasoned from `utilities/update.js`, which writes the main row before `afterChange`), and by a write conflict on Mongo with a replica set; without transactions the window stays (Open question 1).
  - Cost (CC5): one indexed update per save that passes the publish check but is not a granted publish; one row read per publishing job in the layered world; at most two gate asks per request.
  - Lock order (CC6): the save takes the document row, then run rows; the worker autocommits.
- **Security:**
  - Where access is decided: `translate` and `publish` on the server at save time, about the identity the run will act as; the per-record `update` rule at job time (unchanged).
  - The withdraw targets only runs of the saved document (the address comes from the save, not from request input) and can only remove a publish.
  - Fields that leave: to the gate, a local request for the saver — the user object with `collection` filled from the identity, the same `_strategy`, headers, i18n, a default locale; no transaction, body, query or context. To logs: document fields, reason, right, channel, `userId`, `userCollection`, withdraw count; `err` only for threw, signalled or timed-out. Never email, headers, body or content.

### Requirement coverage
| R | Design element |
|---|---|
| R1 | `askAtSave` translate ask, request built for the named identity, channel from `req.user._strategy`, after the cheap checks; not granted → nothing queued (D1, D2, D3) |
| R2 | identity nobody → one warn per document, nothing queued; may withdraw a live run's publish, never queues (D5, D8) |
| R3 | no option added to `withAutoTranslate`; type-level test |
| R4 | worker unchanged apart from the pre-publish re-read (`rebuildRequester`, `mayWrite`); every new row records a named requester; apps/dev test for AC7 |
| R5 | stored `true` only when the publish verdict is `granted` (D4); a non-granted publishing save withdraws live runs' publish and the worker re-reads before publishing (D8) |
| R6 | `rights.resolve(PUBLISH)` undefined without `documentTranslation` → stored `false` (D1, D4) |
| R7 | job time asks only requester-exists and the `update` rule; the pre-publish re-read reads the run's own stored save-time decision, not a right (D8, Open question 4); pre-upgrade rows as today (D7) |
| R8 | both hooks share `enqueueAfterSave` and `askAtSave`; `withdrawPublish` takes the stored document key, so globals are covered |
| R9 | refusals, timeouts and request-build failures never throw; each skip is one line per document and the cause one line per request; a database fault on the run table inside the save's transaction rolls the save back as `findLive` already does (D3, D8) |
| R10 | build step 5: README, UPGRADING, DEPRECATIONS text proposed to the owner; `TranslatorGate` JSDoc; `authorisedByTheSave` doc comment |
| R13 | build step 5: the dedicated-user route; D2 makes it work with a user from `findByID` that carries no `collection` |

R11 (out) is kept: `holdsGate` behaviour is identical. R12 (out) is kept for a permitted saver's own save; D8 lets a later non-granted save lower a permitted saver's queued run (Open question 3).

### Vector gates
- **structure** — ST1–ST6 hold for the merged design: no new abstraction beyond a store operation and the verdict type with two callers; root → module → shared/runs, acyclic; one owner per value.
- **concurrency, trace gate:**
  - T6 (B publishes without `publish` while A's publishing run is queued): prevented at the withdraw in B's transaction and, if the job already read its row, at the pre-publish re-read.
  - B3 (two first saves at once): prevented with transactions by the document row lock or write conflict; accepted without (Open question 1).
  - B7 (drafts turned on while a `single-layer` run is queued): prevented at the save — `publish` is asked in every world, so a refused author stores `false`.
  - T5 (import bot from `findByID`): prevented at request building — the gate sees `collection: "users"`.
  - T7 (bulk publish of 50): two gate calls per request, one cause line, one skip line per document, at most 5 s per right per request.
- **security, wrong-caller:** (a) no session — nothing asked or queued; a live run's publish may be withdrawn, which only removes rights. (b) a valid user not entitled — translate refused → nothing queued; publish refused → draft, and live runs' publish withdrawn. (c) another collection or a guessed id — no id comes from the request; the address comes from the save that host access allowed; a forged requester fails `RequesterMissing`. (d) revoked a minute ago — refused at the next save; a queued run keeps its stored decision (owner decision 3) unless a later non-granted save lowers it; a reused `req` keeps one verdict for its life.
- **headless-cms stack pack:** HC4 (refines SC1) holds on every path this change adds. The later-draft case predates this change (Open question 2).

### Decisions (ADRs)

#### D1. Gates reach auto-translate as plain functions from the composition root
Stands as decided in revision 1.
- **Context:** `configureAutoTranslate` is called in `plugin.ts` before `rights` exists; `server/modules/*` must not import `modules/plugin-config`; `RightTable.resolve(PUBLISH)` is `undefined` without `documentTranslation`.
- **Options considered:**
  - Move the call below `setUpModules` and pass `{ translate, publish }` from `rights.resolve` (centralised-policy, least-privilege, data-minimisation).
  - Hand the gates to the later `configure(managed, gates)` call (centralised-policy).
  - A lazy holder read at request time (least-privilege) — rejected: a late-bound gate can be forgotten.
- **Decision:** move the call and pass `gates: SaveGates`, required in the shared deps. Undefined `translate` is a refusal; undefined `publish` is a draft. ST2, ST4, SC2.
- **Consequences:** auto-translate depends on the rights table being built first.
- **Reversible:** yes — internal wiring.
- **Guarded by:** `gates` and `buildRequest` required in `EnqueueAfterSaveDeps`; `AutoTranslate.wiring.test.ts`; an architecture test that no file under `src/server/modules/` other than `plugin-config` imports `modules/plugin-config` (build step 3); the plugin-level test that a translate-but-not-publish user's publish stays a draft through the real wiring, which catches a swapped `rights.resolve` (finding 5, build step 4).

#### D2. The gate is asked about the identity the run will act as
- **Context:** seam-trace finding 3 (T5). A Local API user from `payload.findByID` carries no `collection`; `identityOf` infers it when one auth collection exists (`identityOf.ts` l.44-45), and the run records that inferred identity, but a request built from the raw user shows the gate no collection. Revision 1's request shape (a local request built per ask, no transaction, body, query or context) stands; only the actor changes.
- **Options considered:**
  - Fill `collection` from the named identity when it is missing (strict-atomicity).
  - Always set it from the named identity (min-contention, detect-and-recover) — equivalent, since a named identity equals `user.collection` when present.
  - Tell scripts in the README to set `collection` themselves (from the trace) — moves the failure to hosts; R13's route would still fail silently for a host that skips it.
- **Decision:** `panelRequest({ ...req.user, collection: identity.requester.userCollection }, { headers, payload, i18n }, { buildRequest })`, `_strategy` unchanged, built from the single `identityOf` result. ST4: one actor for the gate and the run. SC1. ST1: `panelRequest` gains its second caller.
- **Consequences:** the gate sees an inferred collection; the JSDoc says so. The gate reads the other fields of the user object the caller passed, while the run rebuilds the user from the database — that Local API trust predates this change.
- **Reversible:** yes; the request shape is documented to hosts, so a later change needs a README note.
- **Guarded by:** a unit test with a `findByID`-style user without `collection` → the gate sees `users` and requester `(7, users)` is queued (build step 3); the T5 integration test (build step 4); the revision 1 transaction test that the gate sees no `transactionID` and an empty context (build step 4).

#### D3. One verdict per request, right and identity; 5 s per request; the cause logged once, each skip once
- **Context:** seam-trace finding 4 (T7, breaker B5). One `req` serves every document of a bulk operation, in parallel or one after another. The panel already memoises verdicts per request; revision 1 did not, so 50 documents meant 100 asks, up to 250 s on sequential Mongo, and mixed verdicts from a rate-limited service. `memoised` stores the promise, so parallel callers share one in-flight ask.
- **Options considered:**
  - Per-request memory in `server/shared/access`, later documents silent (strict-atomicity, detect-and-recover).
  - The same memory, the cause logged once and each document's skip logged once (min-contention).
  - `req.context` as the memory — rejected: host code and the skip key share it (ST4).
  - No memory (revision 1) — rejected by finding 4.
- **Decision:** a `WeakMap` keyed on the hook's `req`, unexported in `askAtSave.ts`, used through `memoised`; key `${right}:${collection}:${id}`. The memoised function builds the request inside its catch, races `askGate` against 5000 ms with the timer cleared, never rejects, and logs threw, signalled or timed-out once with `err`. Each document logs its own skip once. Publish is not asked after a non-granted translate. ST1 (reuses `memoised` and `PerRequestMemory`), SC2, CC5, R9 read per document.
- **Consequences:** at most 10 s per request; a bulk of 50 gives one error line and 50 skip lines; a cached failure fails closed for the whole request; a reused `req` keeps one verdict; a bulk edit of an upload collection with a file gets a proxy `req` (`isolateObjectProperty`), so the memory misses and the bound is per document there. 5 s is unmeasured.
- **Reversible:** yes — an internal map and constant.
- **Guarded by:** `askGate.test.ts` and the unchanged `holdsGate.test.ts` (build step 1); unit tests in build step 3 — 50 parallel hooks on one `req` → one translate call and one publish call; a hung gate with fake timers → one error line and 50 skip lines; sequential mode at most 5 s per right; a throwing gate → one shared verdict.

#### D4. The stored publish flag means "this saver was granted publish", in every world
- **Context:** seam-trace finding 2 and breaker B7. Revision 1 asked `publish` only in the `layered` world and left `single-layer` runs with an inert `true`, so the list of worlds where publishing acts was kept in two parts on opposite sides of the run row, and a world added or switched on later failed open. `passesPublishGate` already makes every auto task's intent `true`; `publishIfAsked` acts only in the drafts layer (`translateDocument.ts` l.12).
- **Options considered:**
  - Ask whenever translate was granted and a task carries the intent, in every world; remap otherwise (strict-atomicity, min-contention).
  - Ask only in `layered`, store `false` elsewhere without asking (detect-and-recover) — closes B7 but keeps a world list in auto and changes the stored value for permitted savers in `single-layer`.
  - Ask only in `layered`, keep `true` elsewhere (revision 1) — rejected by finding 2.
- **Decision:** ask `publish` (memoised, D3) whenever translate was granted and a task carries the intent, with no world check; an undefined gate or a non-granted verdict remaps the tasks once to `false` before `authorisedByTheSave`. ST4: one derivation, no world knowledge in auto. SC2: the same gate the routes ask. HC4. Fails closed for any future world. R12 holds for permitted savers.
- **Consequences:** one more host ask per request in the no-drafts world. A refused saver's `single-layer` run has a different job-group key. A granted saver keeps `true`, so after a drafts switch it publishes, which that saver was allowed to do.
- **Reversible:** yes — no schema change; rows keep their value.
- **Guarded by:** a table test over worlds {layered, single-layer, an unknown kind} × verdicts {granted, refused, threw, gate undefined} asserting stored flag ⇔ granted (build step 3); the finding-5 integration test (build step 4).

#### D8. A save whose publish is not granted withdraws live runs' publish; the worker re-reads before publishing
- **Context:** seam-trace finding 1 (T6, breaker B3, the mirror case). A run stores one saver's decision but translates the document's latest content when the job runs; a later saver without `publish` is skipped by `admitWork` and its decision discarded. The worker reads its row once at job start. Owner decision 3 (no rights re-asked at job time); no migration in a patch; admission unchanged.
- **Options considered:**
  - Withdraw in the saver's own transaction when the document is busy and the saver was refused, plus a pre-publish re-read of the row (strict-atomicity).
  - Narrow on a fresh request before identity, also on draft saves, plus a job-time read of sibling rows (min-contention) — rejected: it commits even when the editor's save rolls back; it moves a run-table write before identity; on SQLite with transactions it waits on the lock its own enclosing save holds (CC6); its draft trigger lowers permitted savers' runs; it leaves a window in T6.
  - Compare-and-set on `startedAt IS NULL` across every non-granted exit, plus a sibling read in `recordStarted` (detect-and-recover) — rejected: a window between the row read and `recordStarted` remains, it adds a job-time writer, and its claim that a failed heal lets the save commit is false (`killTransaction`).
  - Store the source version with the run — rejected: a schema migration in a patch.
  - Re-queue the busy save — rejected: changes admission.
- **Decision:** the strict-atomicity mechanism with the detect-and-recover set of exits. Every save that passes `passesPublishGate` and is not a granted publish — nobody, unnameable, translate not granted, publish not granted — calls `withdrawPublish(document)` on the save's own scope, in the `findLive` slot (D5 order kept). `publishIfAsked` publishes only if the row still reads `true`. No upgrade: in the mirror case the run stays a draft and the saver's skip line says so. CC1 (revalidated at use), CC2, CC3, CC4, CC6; SC1; HC4.
- **Consequences:** a permitted saver's queued run loses its publish when a non-granted publishing save lands before the job publishes (Open question 3). Nothing re-signals a withdrawn or mirror run except the next granted publish or the panel. A database fault on the withdraw rolls back the refused save, the same exposure `findLive` has. AC9 holds when no non-granted save intervenes. The guarantee needs transactions (Open question 1).
- **Reversible:** yes — code only; rows keep their values.
- **Guarded by:** in build step 2 — a store test that `withdrawPublish` lowers only unsettled `true` rows of that document and leaves `startedAt` and `settledAt` intact when interleaved with `recordSettled` (pins that Payload's `updateOne` writes only the given columns); a worker test that a withdraw between the source read and publishing prevents the publish. In build step 3 — a transaction test that the withdraw rolls back with the save; a table test that every non-granted exit calls it. In build step 4 — apps/dev on Postgres: T6 with the run queued and with it started, and B3.

#### D7. Run rows queued before the upgrade with no requester keep running as today
Stands as decided in revision 1. *assumed: accept and document — owner to confirm.*
- **Context:** owner decision 3; after this change no new no-requester row comes from auto-translate, so only pre-upgrade rows remain and drain once. `access-control-queue.int.test.ts` l.142-154 pins that such a row writes.
- **Options considered:**
  - Refuse at job time with `RequesterMissing` (centralised-policy) — reopens owner decision 3.
  - Refuse with a new error and remove the no-requester branches (least-privilege) — the same, plus the published `./testing` helper.
  - Accept and document (data-minimisation).
- **Decision:** accept and document; UPGRADING tells hosts to cancel pending no-requester runs before upgrading if a write with access off is unacceptable.
- **Consequences:** for one drain window, pre-upgrade no-user runs still write with access off and may publish.
- **Reversible:** yes.
- **Guarded by:** the existing `access-control-queue.int.test.ts` l.142-154.

D5 (minor): the order in Placement above; the withdraw joins the `findLive` slot, so the run table is never read before identity is resolved. D6 (minor): `gates` and `buildRequest` required; `AutoTranslateEnqueue.identity.test.ts` rewritten to "nobody queues nothing and logs once".

### Seam-trace findings answered
- Finding 1 (race on the stored publish decision): D8 — withdraw plus pre-publish re-read; B3 answered with transactions; residuals in Open questions 1 and 2.
- Finding 2 (the world list kept in two parts, failing open): D4 — auto keeps no world list and fails closed.
- Finding 3 (gate asked about a user without a collection): D2.
- Finding 4 (bulk: asks per document, no memory, bound per ask): D3.
- Finding 5 (no test catches a swapped gate mapping): build step 4, through the real `plugin.ts` wiring.
- Finding 6 (scheduled publish on channel `other`; drafts without `documentTranslation`): build step 5.

### Build sequence
1. Shared gate verdict — `askGate.test.ts` red first, then `askGate.ts` and `AskGate.types.ts`; `holdsGate` rewritten over it with `holdsGate.test.ts` unchanged; `panelRequest`'s collaborator parameter narrowed. Establishes the verdict D3 builds on; unblocks step 3 · covers: R1, R9 · via /sp-task · incremental
2. Run side — `withdrawPublish` on `RunRecordStore.interface.ts`, `RunRecord.store.ts` and the in-memory fixture; the "still asked to publish?" function built in `wireTranslateRunner.ts` and awaited in `publishIfAsked`; the D8 store and worker tests red first. Establishes D8's writer and reader; unblocks step 3 · covers: R5, R7 · via /sp-task · incremental
3. Save-time ask and wiring, in one step because the required deps fail the type check until both land — tests red first for AC1–AC6, AC10, AC11, the D2 `findByID` case, the D3 bulk and timeout cases, the D4 world table, the D8 exit table and transaction test; then `EnqueueAfterSave.types.ts`, `askAtSave.ts`, the order and remap and withdraw in `enqueueAfterSave.ts`, `configureAutoTranslate(…, gates)` with `buildRequest: createLocalReq`, the moved call in `plugin.ts`, the `authorisedByTheSave` doc comment, updated fixtures, the type-level "no no-user option" test and the "modules never import plugin-config" architecture test. Contract item: the finding-5 test is named here and lands in step 4. Establishes D1, D2, D3, D4, D5, D6 · covers: R1, R2, R3, R5, R6, R8, R9 · via /sp-task · incremental
4. Integration in apps/dev (build the plugin dist first; SQLite with transactions on, and Postgres) — the gate cannot touch the save (no `transactionID`, empty context, a gate that writes); `auto-translate*.int.test.ts` and `global-auto-translate*.int.test.ts` saving as a signed-in user; `access-control-unattributed.int.test.ts` inverted; AC7, AC8, AC9; finding 5 (a translate-but-not-publish user publishes through the real `plugin.ts` wiring → row `false`, translations stay drafts); T5 import bot; T6 with the run queued and started; B3; T7 bulk of 50; `access-control-queue.int.test.ts` l.142-154 left as is (D7). Establishes the D2, D4 and D8 end-to-end guards · covers: R2, R4, R5, R7, R8, R9, R13 · via /sp-task · incremental
5. Docs — the `TranslatorGate` JSDoc (the save call site, the request shape with `collection` filled from the identity, asked once per right per request, 5 s, repeatable, Payload's scheduled publish arrives on channel `other`); proposed to the owner: README (no user, nothing; the dedicated-user route; a later save without `publish` keeps translations drafts, publish from the panel), UPGRADING (scripts without a user stop getting translations; without `documentTranslation` translations become drafts; cancel pending no-requester runs, D7; the no-transactions caveat), DEPRECATIONS (the pinned no-user note narrowed to routes). Covers: R3, R10, R13 · via /sp-task · incremental
6. Walk in the running apps/dev (AC13, and T6 on Postgres) — a user without `translate` saves → nothing queued, one line; an editor without `publish` publishes → drafts; a seed save with no user → nothing queued; a slow or throwing gate → the save commits; a bulk publish → one gate call per right. Covers: R1, R2, R5, R6, R9 · via /sp-task · incremental

### Open questions / unresolved
1. **T6 and B3 on hosts without transactions** (SQLite default, Mongo without a replica set). Assumed: accepted and documented — owner to confirm. Options: a job-time read of sibling rows (outside the letter of owner decision 3), or a unique in-flight index (schema migration). Blocks nothing.
2. **A later draft save published by a queued publishing run.** The worker reads the latest layer, so draft content saved after a publish and before the job goes public. This predates the change (2.0.0 and 1.0.1) and is outside R5's letter. Assumed: out of this patch, a follow-up — owner to confirm. Options: withdraw on content-changing draft saves (autosave cost; lowers permitted savers' runs), or have a publishing run read the published layer. Blocks nothing.
3. **R12 (out) narrowed by D8.** A permitted saver's queued run loses its publish when a non-granted publishing save lands first. Assumed acceptable, since it fails closed — owner to confirm. Blocks nothing.
4. **The pre-publish re-read versus owner decision 3.** It reads the run's own stored save-time decision, not a right. Assumed: within decision 3 — owner to confirm. Blocks step 2 only if the owner says no.
5. **AC2 wording.** Assumed amendment (carried from revision 1): "the gate is called with a request carrying the hook's `req.user`, with `collection` filled from the resolved identity (same `_strategy`, so the same channel), without the save's transaction or context" — owner to confirm. Non-blocking.
6. **Unverified behaviour.** Payload's `updateOne` writing only the given columns (step 2 test); B3 on Mongo (write conflict) and on globals (step 4); whether a gate that writes blocks behind the save's lock (step 4); whether 5 s is the right bound (measure in step 6).
7. **Save entry points not traced** (Payload's restoreVersion and duplicate). Assumed: they behave like a Local API save with the request's user. Non-blocking.

### Accepted deviations (if any)
None.

### Rejected / grafted (for the record)
- min-contention D8 (fresh-request narrow before identity, draft-save trigger, job-time sibling read): rejected — commits on rollback, breaks the D5 order, CC6 self-wait on SQLite, lowers permitted savers' runs on draft saves, leaves a T6 window; the sibling read is carried as an option in Open question 1.
- detect-and-recover D8 (`startedAt IS NULL` compare-and-set, `recordStarted` sibling read): rejected — leaves a T6 window, adds a job-time writer, and its heal-failure claim is false.
- detect-and-recover D4 (layered-only ask, `false` elsewhere): rejected — keeps a world list in auto and changes permitted savers' rows.
- strict-atomicity and min-contention per-request memory files in `server/shared/access`: moved beside their one caller (package helper rule).
- Revision 1 D2 (raw user), D3 (no memory, bound per ask), D4 (layered-only ask, inert `true` elsewhere): superseded by findings 3, 4 and 2.
- Grafted from detect-and-recover: the full set of non-granted exits that withdraw (strict-atomicity covered only the busy refused publisher); the world-kind table test.
- Grafted from min-contention: one skip line per document, the cause once per request (R9).
- Re-check of the merged design: ST1–ST6, CC1–CC6, SC1, SC2 and HC4 hold; the grafted exits do not reorder D5; the graph stays root → module → shared/runs, acyclic.
- Missed-shape check: a source version checked at write time, re-queueing a busy save, and a unique in-flight constraint were each considered by a candidate and rejected; request-scoped memoisation was proposed by all three.

### Next
A second seam walk before build step 1 — concurrency is loaded and the design crosses five seams (composition root → module, module → host gate, save → run row, run row → job, job → run row re-read).
