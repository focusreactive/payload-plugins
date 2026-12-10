## Architecture Design — a translation panel for Payload globals

### The ask (ground truth)
Make the translator's document panel and everything behind it work on Payload globals the way it works on collection documents, through the same translation pipeline. That covers run, cancel, document state, stale and dismiss, enqueue, run history, provenance and staleness, and auto-translate on save. The constraints that shaped the design:
- Globals get their own routes (`/global/:slug/...`). The collection routes do not change. Both route sets are thin layers over one shared handler per action.
- Auto-translate ships together with the panel.
- The work lands in three task steps, and the address change is proven on collections first.
- The translator keeps its own access layer.
- The global panel uses the same layout as the bulk panel and the document panel. It differs only where its context level requires it.
- The plugin is 2.0.0-next.1 and unreleased. Public breaks are allowed, but each one must be named.

Requirements: ./2026-12-09-a-panel-for-globals.md
Seam trace answered: ./2026-12-09-a-panel-for-globals.seam-trace.md — round 2 reopened D7 (finding 1: a global's per-locale rows lose their row links; growth axis G2: nothing owns the list of managed documents). Finding 2 is answered as test notes in build steps 3 and 6. All other decisions stand as decided in round 1.
  - plus R8 (in): the build sequence has an explicit UI-design step for the panel on a global's edit view, derived from the existing panel designs.

**Decisions by the owner** (boundaries; no decision below reopens them):
- 2026-12-09 — auto-translate on save ships together with the panel, not as a later step.
- 2026-12-09 — globals get their own routes (`/global/:slug/...`); the collection routes stay unchanged; both sets are thin over one shared handler per action.
- 2026-12-09 — globals reuse the existing translation pipeline; the work lands in three task steps, and the address change is proven on collections first.
- 2026-12-09 — the design covers how the panel looks on a global's edit view: the build sequence has an explicit UI-design step (placement in the global edit view, what differs from the collection document panel, the states no translations yet / running / stale / no access), following the payload-plugin-ui skill and the translator design system (R8).
- 2026-12-09 — the global panel's design is derived from the existing panel designs, not invented: the "Translator admin UI" design system, the "Translator UI Mockups" artifact, and the two shared-parts designs (`./2026-12-08-the-panel-on-shared-parts.design.md`, `./2026-12-09-the-bulk-panel-on-shared-parts.design.md`). The UI step reuses the document panel's shared components and wording, lists only what differs on a global and why, and adds the global panel's screens and states to the design system the same way as the existing panels.
- 2026-12-09 — one panel layout is shared by the three context levels (collection/bulk panel, document panel, global panel): the same header, the same place for the locale rows and the run controls, the same run bar and footer, in the same order and positions. A level differs only in details its context forces, listed in a table where each difference is justified by the level itself (a global has no list and no selection), never by taste. Acceptance criterion of the UI-design step: a reviewer lays the three panels side by side and finds the same elements in the same places.
- 2026-12-10 — `apps/dev` gets two globals close to real site data, and task step 2 makes them translatable (the "two `apps/dev` globals" of build step 7). `Header` replaces today's one-field global: a logo upload (not localized); a localized `nav` array of `label` (localized) and `link` (not), each with a nested `children` array of the same shape; a `cta` group of `label` and `link`; a localized `announcement` text. `Footer`: a localized `columns` array of `title` and a nested `links` array; a blocks field (social links, newsletter signup, a text block); a localized rich-text `legal`; a localized `copyright`. Both are seeded by `apps/dev/src/seed.ts`: `en` complete, `de` partial and older than `en`, `fr` empty, so the panel opens with work to do and a stale locale. The seed's current `header` upsert is replaced. This lands with task step 2, not in the task step 1 commit.
- 2026-12-10 — the per-field control (`withFieldTranslation`) works on globals too (R6 moves in). It lands as a fourth task step, after auto-translate (build step 9): the three steps above keep their scope.
- Standing — the translator keeps its own access layer; the shared guard package is not used on this branch.

**Vectors:** structure + contract + security (leading: structure).
- **structure:** where the address lives and where the kind-specific Payload calls go.
- **contract:** public types reach hosts through runners, lifecycle callbacks, prompt builders and providers; the plugin options change; the client/server wire bodies change.
- **security:** a new address kind passes through every route and job, and the global's own access must decide on each path.
- **data-model:** read as advice only, for the storage key (D5).
- **Stack packs:** headless-cms and nextjs. NX4 and NX5 refine SC1 and SC4, which are loaded, so they bind. HC1 refines a vector that is not loaded, so it is advice only.

### Decision points
- D1 [load-bearing] The document address type: its shape, where it lives, and what it replaces (axis: structure/abstractions · reversible)
- D2 [load-bearing] How the public types that carry collection+id change (axis: contract-shape · irreversible)
- D3 [load-bearing] Where the kind-specific Payload calls live (axis: structure/placement · reversible)
- D4 [load-bearing] Where global access is decided, and how every path is forced through it (axis: security/authz-placement · reversible)
- D5 [load-bearing] The storage key of run records, provenance and the in-memory schema map for a global (axis: data identity · irreversible)
- D6 [load-bearing] The global routes, wire bodies, the endpoint registry and the shared handlers (axis: contract-shape · reversible)
- D7 [load-bearing] The `globals` plugin option, the auto-translate opt-in for globals, and who owns the list of managed documents so every config-time consumer serves globals — reopened in round 2 (axis: contract-shape, structure/dataflow-state · irreversible)
- D8 [load-bearing] The panel on a global's edit view: slot, gate, client config, wording, and the UI-design step (axis: structure/placement · reversible)
- D9 [load-bearing] Auto-translate on a global's save (axis: structure/placement · reversible)
- D10 [minor] Bulk and list code refuse globals by type (axis: structure/abstractions · reversible)
- D11 [minor] A sandbox global for the walk, and the README and deprecation entries (axis: placement · reversible)

### How it lands on the system
- **Reused as is:**
  - the translation pipeline, field walking and the job queue (job input is only `{handle, locales}`);
  - the panel gate and panel request;
  - `worldOfCollection` (it takes any `{versions}`-shaped config, so a GlobalConfig fits);
  - `enforcedAtTheRead` (verified: `findGlobal` accepts `disableErrors`);
  - `guardedRoute`, plus the three route census tests;
  - the run-record and provenance collections, with no schema change.
- **Changed in core:**
  - `core/domain/document-address/` is new: the address type and the storage-key codec.
  - `DocumentRef` (`core/domain/translation-providers/TranslationProvider.interface.ts:90`) is replaced.
  - `admitWork` keys by the codec.
  - `SchemaLookup` and `sourceFingerprinter` are keyed by document key.
- **Changed in server:**
  - `shared/payload/` gains the managed-documents owner (`ManagedDocuments.types.ts`, `ManagedDocument.shapes.ts`, `managedDocuments.ts`, D7);
  - `modules/row-links` (`configureRowLinks` over the enumerator; `RowLinkClashError` names the kind), `modules/plugin-config/types.ts` (`ConfigTimeContext.collections` becomes `managed`) and `composition/modules/documentTranslation.ts` (the managed check reads `managed`), D7;
  - `shared/payload/` (documentLocale, worldOfCollection, localesHoldingContent, plus the write and publish moved out of `features/translate-document/targetDocument.ts`);
  - `shared/access/` (new `docAccess.ts`; `permission.ts`, `refusedTargets.ts`, `refusedPerCollection.ts`, `authorised.ts` move to the address);
  - `shared/validation/` (address schemas per kind);
  - `features/*/route.ts` (two edges over one handler), `features/_lib/requireReadableDocument.ts`;
  - `modules/runs`, `modules/provenance` (stores take the minted key);
  - `modules/translation-run` (`RunTarget`, `payloadForModules`);
  - `modules/plugin-config` (`applyComponents`, `ComponentSlot.props`, `builtInNames`, `createTranslationRoutes`);
  - `modules/auto-translate` (shared body, plus a global hook file);
  - `modules/stored-once`;
  - `plugin.ts`, `auto-translate-config.ts`.
- **Changed in client (FSD):**
  - `entities/translation` (own address union, repository, query keys, mutations);
  - `widgets/translate-document` (server component, panel wording and config);
  - `shared/config` (a globals map).
- **Changed in wire:** `src/types/wire/endpoints.ts` and `ActionBodies.ts` gain global entries and bodies.

### The design
- **Abstractions** (each passes ST1: at least two callers, at least one of them existing):
  - **`DocumentAddress`** in `core/domain/document-address/DocumentAddress.types.ts`. It is `{ kind: "collection"; collection: string; id: string } | { kind: "global"; global: string }`, with `CollectionAddress` and `GlobalAddress` as its two variants.
    - Invariant: a global never carries an id, and a collection document always does. The union declares both variants from step 1.
    - Callers: prompt building, the pipeline context, `RunTarget`, `TaskInput`, `AuthorisedWork`, permission, the stores, and the route edges. All of these exist today.
  - **The storage-key codec** in `core/domain/document-address/documentKey.ts`. `storedKeyOf(address)` returns a branded `StoredDocumentKey {slug, id}`; `addressOfStoredKey(slug, id)` reads it back.
    - A collection keeps its bare slug and its id. A global becomes `global:<slug>` with the fixed id `global`.
    - The reader throws `TranslatorBug` on a `global:` key whose id is not `global`.
    - Callers: `RunRecord.store`, `Provenance.store`, `admitWork` and the schema-map key. All exist.
  - **`docAccess.ts`** in `server/shared/access/`. It is the only place that asks Payload's access evaluator, with one switch:
    - a collection goes to `docAccessOperation`;
    - a global goes to `docAccessOperationGlobal({ globalConfig, data, req })` (signature verified at `node_modules/payload/dist/globals/operations/docAccess.d.ts`);
    - a missing config throws `PermissionCheckFailed`.
    - Callers: `mayWrite`, `mayInitiate`. Both exist.
  - **The `ReadableDocument` brand**, minted only by `requireReadableDocument(address)`. Every shared document handler takes it, so no handler can be reached without the caller's read having been checked. Callers: the document-state, document, stale and run handlers, all existing.
  - **`registeredConfigOf(payload, address)`** in `server/shared/payload/`. It returns a collection config or a global config. It is the one lookup for drafts, versions and field labels. Callers: `worldOfRegistered`/`latestOf` and the document-state presentation (`get-document-state/handler.ts:92`).
  - **A shared auto-translate body**, `enqueueAfterSave(address, {doc, previousDoc, req})`. Callers: the existing collection `afterChange` hook, and the global hook named by R7.
  - **The client's own `DocumentAddress`** in `client/entities/translation/model/TranslationRepository.ts`, widened to the same union. The client may not import core (oxlint `CLIENT_ROOTS`), so a type-level test pins the two definitions as identical.
  - **No document adapter port.** See D3.
- **Dependency direction:**
  - `core/domain/document-address` is a leaf with no imports. `server/**`, `translation-providers/**` and `client` boundary files (`*.server.tsx`) import it, which the boundary rule allows.
  - `core` never imports `src/types`. `src/types/CollectionSchemaMap.ts` already imports core, so the reverse edge would close a cycle.
  - The client imports only its own entity types and `src/types/wire`.
  - All edges point down, and there are no cycles.
- **Placement** (each responsibility goes to one layer, module and file):
  - **Address and codec:** core / domain / `document-address/`.
  - **Payload document reads and writes per kind:** server / shared / payload. These are `documentLocale.ts`, `worldOfCollection.ts` (`previousPublished` switches on kind), `localesHoldingContent.ts`, and a new write-and-publish file moved out of `targetDocument.ts`.
  - **Access evaluation:** `server/shared/access/docAccess.ts`. The questions stay in `permission.ts`.
  - **Request parsing into an address:** `server/shared/validation/documentAddress.ts`, with strict collection-param and global-param schemas.
  - **Managed check:** `features/_lib/collection-utils.ts`, where `isCollectionAvailable` becomes `isDocumentAvailable(address, managed)`.
  - **Route edges:** each `features/*/route.ts` builds one handler instance and returns a collection route and a global route.
  - **Slot placement:** `modules/plugin-config/applyComponents.ts`, which gains a second target under `admin.components.elements.beforeDocumentControls`.
  - **Global save hook:** `modules/auto-translate/AutoTranslateGlobal.hook.ts`, which also holds its own injector, because `AutoTranslate.wiring.ts` is on the frozen size list (94 statements / 12 functions) and may not grow.
  - **Client address, repository and keys:** `entities/translation`. Panel wording and config: `widgets/translate-document`, `shared/config`.
- **Data flow & ownership:**
  - The address is minted once: at the route edge from params, from the save hook's own owner (`collection.slug` + `doc.id`, or `global.slug`), or by the codec from a stored row. Nothing else builds one.
  - The stored key is derived only by the codec and exists only inside stores and in-memory lookups. Hosts and the wire never see it.
  - `ManagedDocuments` (collection slugs, global slugs) is built once in `plugin.ts` from the options and enumerated only by `managedDocumentsOf` (D7). The two delete cleanups read `managed.collections` and nothing else.
  - Run records are the single source of truth for run outcomes, and provenance for staleness. A global row is the same shape under its derived key.
  - The schema map, the source fingerprinter and the auto-translate policy map are keyed by the document key. This is what keeps a same-slug collection and global apart (AC6).

- **Contract:**
  - **Shape:** the public types carry the address union. The two types that already nest a `document` keep nesting it. The flat ones spread it, or nest it where the type is being renamed anyway (D2).
  - **New public surface:**
    - `globals?: GlobalConfig[]`;
    - `withAutoTranslate<T extends CollectionConfig | GlobalConfig>(config: T, rule): T`;
    - `ComponentSlot.props(owner)` with `owner.kind` added;
    - an optional slot field that opts a contribution into globals.
  - **Version story:**
    - These breaks are named, inside the 2.0 prerelease, with a DEPRECATIONS.md entry each: `TranslationTask`, `AuthorisedWork` / `RunAssignment` / `EnqueueAssignment.work`, `SystemPromptContext.document`, `TranslationRequest.document`, and the first segment `global` joining `FIRST_SEGMENTS_IN_USE` (`builtInNames.ts` says adding a name later is breaking).
    - Everything else is additive.
    - Both address variants are declared in step 1, so prerelease users see one break, not two.
  - **Failure at the seam:** see Vector gates. No new remote call and no new distributed write. A global run fails exactly as a collection run does: the run record settles the outcome, and a refused write writes nothing.
- **Security:**
  - **Where the decision is made:**
    - On every route, the plugin's capability gate (`guardedRoute` + `rights.ts`) runs first.
    - Next comes the managed check. An unlisted global answers 404 (AC3); an unmanaged collection keeps today's 400.
    - Then the record decision: `requireReadableDocument` reads as the caller for reads; `mayInitiate` decides run, enqueue, cancel and dismiss; `mayWrite` runs before every write in the worker. All of them go through `docAccess.ts`.
    - Auto-translate is authorised by the save (`authorisedByTheSave`) and re-checked by the worker's `mayWrite`.
    - The module write guard (`payloadForModules`) refuses writes to the run's own document by address. For a global target that means `updateGlobal` (and `restoreGlobalVersion`) on that slug.
  - **Tenant isolation:** not applicable as a plugin concern. Payload's own access rules are the owner filter, applied by `docAccess.ts` and by reading as the caller. Native globals are one per project.
  - **Fields that leave the server:**
    - Document state for a global carries the same fields as for a collection document, read as the caller with field read rules applied (`overrideAccess: false`).
    - The client config carries only `{label, autoTranslate, drafts}` per managed global (NX5).
    - No storage key and no fixed id appears on the wire.
- **Storage-key note:**
  - `global:<slug>` sits in the existing `collectionSlug` column, with `documentId = "global"`.
  - Collection rows are byte-identical to today. No migration, and no global rows exist yet.
  - Provenance's unique index `(collectionSlug, documentId, targetLocale)` covers globals unchanged.
  - At boot, a managed collection whose slug starts with `global:` is refused (`TranslatorConfigError`). That is the only possible collision.
  - Advice from DM5/DM6: identity is (kind, slug[, id]). The global slug is defined in code; renaming it orphans its rows, exactly as renaming a collection does today. The store cannot express the union, so the one write path (the codec) is the constraint that enforces it.

### Requirement coverage
| R | Design element |
|---|---|
| R1 | The global slot target in `applyComponents` plus the server component building a `GlobalAddress` (D8). The shared pipeline is reached through the address, with the global read, write and publish arms (D3) and schema-map entries for globals under the document key (D5). The row-link field on a global's per-locale rows, so a re-run pairs rows instead of asking append or replace (D7). |
| R2 | `globals?: GlobalConfig[]` beside `collections: CollectionConfig[]` in `plugin.ts`: the same original-config objects, the same meaning. `ManagedDocuments` is built once, and every config-time consumer reaches globals through `managedDocumentsOf`, so listing a global gives it what listing a collection gives (D7). An unlisted global gets no panel and its routes answer 404 (D6). |
| R3 | `docAccess.ts` global arm (`docAccessOperationGlobal`) behind `mayInitiate` and `mayWrite` on every route and in the worker. Global twins in the guard, body and anonymous-caller census tests, plus a same-named-collection refusal test (D4). |
| R4 | Global routes for document-state, run, document, stale, stale/dismiss, enqueue and cancel, each over the collection route's one handler (D6). Run records and provenance stored under the derived global key (D5). |
| R5 | Out of scope. Bulk and list code takes `CollectionAddress` only, so a global cannot reach it (D10). |
| R6 | In, by the owner's decision of 2026-12-10: a global `/field` route over the collection route's handler, and the field control on a global's edit view (build step 9). Not covered by D6, which predates the decision. |
| R7 | `AutoTranslateGlobal.hook.ts` over the shared `enqueueAfterSave` body, with the address from `global.slug`; `withAutoTranslate` accepts a GlobalConfig (D9, D7). |
| R8 | Build step 5: the UI design of the global panel, derived from the existing panel designs, with the one-layout rule and the table of level differences (D8). |

### Vector gates
- **structure** — no gate beyond ST1–ST6. Re-run over the grafted whole:
  - ST2/ST3 hold: core imports neither `src/types`, server nor client.
  - ST4 holds: the address is minted at one edge per source, and the stored key is derived by one codec.
  - ST1 holds for every new type (see Abstractions).
  - ST6 holds: no module absorbs another's operations.
- **contract** — the other side misbehaves:
  - **The host's custom runner given global work:**
    - (a) slow: enqueue is awaited as today, with no new timeout;
    - (b) down: the route answers the error, and the auto-translate hook logs it through `swallowOrThrow` so the editor's save stands;
    - (c) an unpromised answer: work handed back that was never given throws `TranslatorBug` in `askOf`, and the worker resolves the document from the run record, never from the runner;
    - (d) twice: the run record's unique `(handle, targetLng)`, `admitWork` (one live run per document key) and the worker's `already_running` / `already_completed`.
  - **Lifecycle callbacks, prompt builders and providers given a global address:**
    - (a) slow: blocks that run, as documented today;
    - (b) throwing: callbacks are caught and logged, while a builder or provider throw fails the run with its code, shown in the panel;
    - (c) a builder written only for collections and given a global no longer type-checks, which is why D2 refuses to overload `collection`;
    - (d) callbacks fire once per locale, unchanged.
  - **Payload's Local API for globals:**
    - (a)/(b) in-process database, failure is the same as for collections;
    - (c) `findGlobal` on a never-saved global answers by the read rule (`globals/operations/findOne.js:68-74`): under a rule that answers `true` it returns `{}`, which reads as "no translations yet"; under a rule that answers a query, `disableErrors` makes it return `null`, which reads as 404 until the first save (open question 4);
    - (d) `afterChange` firing twice is stopped by the hook's idempotency marker and the busy check.
  - **The host's config at plugin time (D7):**
    - (a) slow and (b) down do not apply: everything happens at config time;
    - (c) an unpromised shape: a sanitized global has lost its nested `localized`, the same caveat as `collections`, so the `globals` JSDoc repeats it; a global listed but not registered is open question 9;
    - (d) twice: the row link (`row.some(isTheLink)`) and the hook marker are idempotent, and a global listed twice collapses in the set.
  - **Client/server wire:** strict schemas at each edge answer 400 to an unknown shape, and a double-submitted run or enqueue answers busy or already running.
- **security** — the wrong caller, on every new or changed path:
  - (a) No session: 401 before any gate (`anonymousCaller.test.ts`, extended to the global routes).
  - (b) A valid user without read or update on the global: reads answer 404, and run, enqueue, cancel and dismiss answer refused with nothing written. The worker's `mayWrite` refuses before any write.
  - (c) Guessing: a global has no id. Guessing a slug gives 404 for an unlisted global and the global's own rule for a listed one. A user with update on a collection of the same slug is refused on the global, because the address kind picks the rule. Another tenant does not apply to native globals: they are one per project, and Payload's multi-tenant plugin turns per-tenant settings into collections, which keep their existing path.
  - (d) Permission revoked a minute ago: access is evaluated on each request from Payload's own rules, with no cached grant. A queued run rebuilds its requester from the user row and re-asks `mayWrite`, so it settles refused.
- **Gate answers in the candidates:** the condensed candidate reports do not carry their gate answers, and all three are equally silent. No candidate was disqualified on that alone. The answers above are the decided design's.

### Decisions (ADRs)

#### D1. One address union in core, replacing every collection+id pair; the client keeps a pinned twin
- **Context:**
  - About 57 server files and 15 client files pass slug and id as a separate pair.
  - Core is the bottom layer. `src/types/CollectionSchemaMap.ts` already imports `core/kernel`, so a core file importing `src/types` would close a layer cycle.
  - The oxlint `CLIENT_ROOTS` rule forbids the client from importing core.
- **Options considered:**
  - Keep the pair as the canonical identity, with a global encoded inside it and a parsed union used only at edges (max-reuse).
  - One union in `src/types/DocumentAddress.types.ts`, shared by core, server and client (min-new-abstraction).
  - One union in `core/domain/document-address`, with the client keeping its own union (cleanest-boundaries).
- **Decision:** the union lives in `core/domain/document-address` and replaces `DocumentRef`, the `RunTarget` pair, the `TaskInput` pair and the `AuthorisedWork` pair. The client widens its existing `DocumentAddress` to the same union.
  - ST2/ST3: no core-to-`src/types` edge. The min-new-abstraction placement fails here.
  - ST4: one shape, with the client copy pinned by a test.
  - ST1: many existing callers.
  - The max-reuse option fails with D2: it leaves two spellings of identity and pushes the encoded string to hosts.
- **Consequences:**
  - Every kind-sensitive function takes the union and switches exhaustively, so a missing arm is a compile error.
  - About 15 lines of type exist twice (core and client), on purpose.
  - The step-1 diff is wide but mechanical.
- **Reversible:** yes — internal types; renaming or moving them is a refactor inside one package.
- **Guarded by:** an architecture test that no file under `src/core` resolves an import into `src/types` (step 1). A type-level test in `client/entities/translation/__tests__/` that the client and core address types are mutually assignable (step 7; test files are exempt from the import zones). The existing oxlint core and client zones.

#### D2. Public types carry the union: a named break, not an overloaded `collection`
- **Context:**
  - `TranslationTask {collection, id}` has been public since 0.7.0.
  - `SystemPromptContext.document` (since 0.18.0) is documented as something a builder "may answer with a promise, so a builder can read from the CMS".
  - `TranslationRequest.document` reaches every host-written `TranslationProvider`. This one was missing from the framing.
  - `AuthorisedWork` reaches custom runners.
  - `RunTarget` reaches only built-in modules ("writing your own is not supported yet", `TranslationModule.interface.ts:26`), so it is internal.
  - The plugin is 2.0.0-next.1, and named breaks are allowed.
- **Options considered:**
  - Overload `collection` with `global:<slug>` and `id` with `global`, and call it additive (max-reuse).
  - Replace the pair with a nested `document: DocumentAddress` in every type (min-new-abstraction).
  - Spread the union into the flat types (`TranslationTask = Common & DocumentAddress`), make the nested `document` fields the union, and nest it in `AuthorisedWork`, whose fields are renamed anyway (cleanest-boundaries).
  - Additive optional `kind?` beside an overloaded `collection` (max-reuse's fallback).
- **Decision:** the cleanest-boundaries shapes.
  - `TranslationTask` spreads the union. The collection variant keeps `task.collection` / `task.id`, so a host's fix is one narrowing on `kind`.
  - `SystemPromptContext.document` and `TranslationRequest.document` become the union, and the collection variant keeps its field names.
  - `AuthorisedWork`, `RunAssignment` and `EnqueueAssignment.work` carry `document: DocumentAddress`. They were never in a final release.
  - `RunTarget` becomes `{document, sourceLocale, targetLocale}`.
  - CT1: this is a breaking change, named as one, inside the major with DEPRECATIONS entries.
  - The overload is disqualified on CT1 and CT3. It changes the meaning of an existing field while presenting the change as additive. It makes the plugin's storage encoding the host's contract. And a documented consumer (a builder or provider reading the CMS by `collection` and `id`) would call `findByID({collection: "global:header"})` and fail at runtime with no type warning.
  - The nested-everywhere option is legal, but it breaks `task.collection` for no gain.
- **Consequences:**
  - Hosts with lifecycle callbacks, prompt builders, providers or custom runners must narrow on `kind` when upgrading to 2.0.0.
  - The compiler shows them every site.
  - It rules out ever shipping globals as fake collections.
- **Reversible:** no — once 2.0.0 ships, undoing it is another major with its own DEPRECATIONS cycle.
- **Guarded by:** the checks below, each added in the build step named with it:
  - A public-surface type test that compiles a scratch consumer outside the package's internals: a runner reading `work.document.kind`, a lifecycle callback and a prompt builder narrowing on `kind`. It fails if the union is narrowed back (step 2).
  - DEPRECATIONS.md entries for each changed type (step 2).

#### D3. Kind switches inside the existing shared Payload functions; no adapter port
- **Context:**
  - Payload has exactly two kinds of document, and there is no third in sight.
  - The kind-specific operations are: read one locale, write and publish, previous published version, drafts/versions config lookup, the list-shaped "which locales hold content", and access (D4).
  - Each already has one owning function in `server/shared/payload/`, except write and publish, which sit in `features/translate-document/targetDocument.ts:110,157`.
  - `permission.ts` is already at the 8-function ceiling of `a-file-stays-small-enough-to-read.test.ts`.
- **Options considered:**
  - A `documentsOf(payload, address)` adapter object with one switch in the factory, built over the existing functions (max-reuse).
  - An exhaustive switch inside each existing function, with no new interface (min-new-abstraction).
  - A `DocumentAdapter` port with `CollectionDocument.store` and `GlobalDocument.store` absorbing documentLocale, worldOfCollection, localesHoldingContent and targetDocument's calls (cleanest-boundaries).
- **Decision:** min-new-abstraction, plus a graft from max-reuse: write and publish move out of `targetDocument.ts` into `server/shared/payload/`, so every kind switch on a Payload document call lives in that one folder.
  - One `registeredConfigOf(payload, address)` feeds the world, `latestOf` and the presentation.
  - List-shaped reads take a collection with ids, or one global, never ids for a global.
  - ST5: with two variants, a port and two implementations buy nothing that exhaustive switches plus the architecture test below do not already give. The cleanest-boundaries port also moves four files during step 1, which must change nothing visible, and its merged store would cross the size ceilings.
  - ST6: each function keeps one operation.
  - ST1: no indirection with a single caller.
- **Consequences:**
  - There are about six switch sites, each exhaustive over a `never` default.
  - A new Payload document call written outside `shared/payload` is caught by the test below, not by review.
  - A third kind would mean editing six places; accepted, because none exists.
- **Reversible:** yes — the switches can later be gathered into an adapter without changing any caller's signature.
- **Guarded by:** an architecture test, added in step 3:
  - `findGlobal`, `updateGlobal` and `findGlobalVersions` are named only under `server/shared/payload/`;
  - no file under `server/features/` calls `findByID`, `update` or `findVersions` on a host document;
  - `check-security`'s `local-api` rule already lists the global calls by name (`packages/security-check/src/rules.ts:37-45`), so each new call needs its `security-allow local-api` reason (existing, pre-push).

#### D4. Access is evaluated in one file; every path asks through it and handlers require proof of the read
- **Context:**
  - SC1 and SC2 require one record decision on every route, action and job.
  - `docAccessOperationGlobal` takes `{data?, globalConfig, req}` and no id (verified).
  - `payload.globals.config` holds the sanitized global configs.
  - `permission.ts` holds two subjects (rebuilding the requester, and asking the rules) and already has 8 functions.
  - The standing owner decision is that the translator keeps its own access layer.
- **Options considered:**
  - A private branch function inside `permission.ts` (max-reuse).
  - Branches inside `mayWrite` and `mayInitiate` in `permission.ts`, with `isDocumentAvailable` before access (min-new-abstraction).
  - A new `shared/access/docAccess.ts` as the only file naming the two Payload evaluators, plus a `ReadableDocument` brand every shared handler requires, plus an architecture test (cleanest-boundaries).
- **Decision:** cleanest-boundaries, with min-new-abstraction's `isDocumentAvailable(address, managed)` as the managed check at the edge.
  - SC2: one place answers.
  - SC1: the brand makes a shared document handler impossible to call without the caller's read having passed. `mayInitiate` and `mayWrite` keep guarding run, enqueue, cancel, dismiss and the worker's writes.
  - ST1: two existing callers (`mayWrite`, `mayInitiate`).
  - ST5: the cited constraint is the function ceiling plus SC2's single place.
  - The max-reuse placement would push `permission.ts` to 9 functions and fail the ceiling test.
- **Consequences:**
  - The `payloadForModules` module-write guard also moves to the address (a framing gap, see Open questions), so a built-in module cannot write the global it is translating.
  - The policy file of the security skill gains entries for the global routes.
- **Reversible:** yes — internal placement.
- **Guarded by:** the checks below, each added in the build step named with it:
  - An architecture test that only `server/shared/access/docAccess.ts` names `docAccessOperation` or `docAccessOperationGlobal` (step 3).
  - The `ReadableDocument` brand (step 4a).
  - `everyRegisteredRouteIsGuarded.test.ts`, `anonymousCaller.test.ts` and `everyBodyRouteChecksTheBody.test.ts` run over a config with globals (step 6).
  - An integration test: a user with update on a collection `header` but not on the global `header` is refused on `/global/header/run` and nothing is written (step 6).

#### D5. A global is stored as `global:<slug>` with the fixed id `global`, keyed through one core codec, in memory too
- **Context:**
  - Run records and provenance store `collectionSlug` and an id as plain text.
  - Provenance is unique on `(collectionSlug, documentId, targetLocale)`.
  - A `kind` column would need a migration and an index change on SQL adapters.
  - AC6 requires a collection and a global with the same slug to stay apart.
  - The in-memory schema map (`plugin.ts:190`), the source fingerprinter, the auto-translate policy map (`resolvePolicy(collection.slug)`) and the StoredOnce correction are all keyed by bare slug. They would collide the same way. This was missing from the framing.
- **Options considered:**
  - The prefix in the existing column with a startup guard; codec placement left open (max-reuse, min-new-abstraction).
  - The same prefix through a branded `StoredDocumentKey` minted only by a core codec, with stores never taking a bare slug (cleanest-boundaries).
  - A new `kind` field (named in the framing, proposed by no candidate; its migration is the cost).
- **Decision:** cleanest-boundaries' branded codec, with min-new-abstraction's fixed id `global`.
  - The same document key also keys the schema map, the fingerprinter, the policy map, and `admitWork`'s busy key.
  - StoredOnce's correction walks `payload.config.globals` too.
  - At boot, a managed collection slug starting with `global:` is refused.
  - CT3: the key never leaves the stores and lookups.
  - ST4: derived by one function, so there is no second owner.
  - DM5/DM6 as advice: identity is explicit, and the one write path enforces the variant the store cannot express.
- **Consequences:**
  - Existing collection rows and lookups are unchanged, and the existing suite proves it.
  - Collection-only store methods (`findLiveInCollection`, `findRecentlyFailedInCollection`, cleanup) take `CollectionAddress`.
  - A global's records can never be deleted by the cleanup hooks, because globals are never deleted; accepted.
- **Reversible:** no — once global rows exist, changing the scheme needs a data migration of those rows.
- **Guarded by:** the checks below, each added in the build step named with it:
  - A unit test: the codec round-trips, and a collection and a global sharing a slug get different keys (AC6), in step 1.
  - The `StoredDocumentKey` brand on store signatures, and the startup refusal of the reserved prefix (step 4a).
  - The existing unique index on provenance.

#### D6. Global routes: one handler instance per action, two edges, strict per-kind bodies
- **Context:**
  - The owner decided on own routes for globals, both route sets thin over one shared handler.
  - Only `/document-state` and `/run` carry the pair in the path through `ENDPOINTS`. `/enqueue`, `/cancel` and `/stale/dismiss` carry it in the body. `/document` and `/stale` are registered but outside `ENDPOINTS`, because the client does not call them.
  - An unmanaged collection answers 400 today (`get-document-state/handler.ts:65`), but AC3 wants 404 for an unlisted global.
  - Payload's router reads a first segment starting with `globals` before plugin endpoints (`routerDispatchClash.ts`). `global` does not match that, but it must join `FIRST_SEGMENTS_IN_USE`.
- **Options considered:**
  - Second ModuleRoute exported from the same `route.ts`, global bodies derived from the collection schemas, the repository picking the endpoint by variant (max-reuse).
  - Each `route.ts` builds one handler and returns two ModuleRoutes, with `addressOfRequest` in `shared/validation` (min-new-abstraction).
  - Separate `globalRoute.ts` files, strict per-kind schemas, global cancel as a bodiless DELETE, global routes registered only when globals are listed (cleanest-boundaries).
- **Decision:**
  - The route shape is min-new-abstraction's: one handler instance and two edges in each `route.ts`. The routes are:
    - GET `/global/:global_slug/document-state`
    - POST `/global/:global_slug/run`
    - GET `/global/:global_slug/document`
    - GET `/global/:global_slug/stale`
    - POST `/global/:global_slug/stale/dismiss` with `{target_lng}`
    - POST `/global/:global_slug/enqueue` with the document enqueue body minus `collection_slug` / `collection_id`
    - DELETE `/global/:global_slug/cancel` with no body
  - Grafted from cleanest-boundaries:
    - strict `CollectionAddressSchema` / `GlobalAddressSchema` in `shared/validation/documentAddress.ts`;
    - global responses with no id lists: enqueue answers `{success, queued, refused?: true, busy?: true}` and cancel answers `{refused: boolean}`, normalized in `HttpTranslationRepository` so the panel sees one shape;
    - the global set is registered only when `globals` is non-empty.
  - Grafted from max-reuse: the global wire types are derived with `Omit` from the collection ones, so no field list is written twice.
  - `ENDPOINTS` gains `globalDocumentState`, `globalRunNow`, `globalEnqueue`, `globalCancel`, `globalDismissStaleness`.
  - The global edge answers 404 for an unlisted global, and the collection edge keeps its 400.
  - The owner's decision is satisfied (no handler logic copied). CT2: parsed once at the edge into a trusted address. ST1: one handler, two callers.
- **Consequences:**
  - Not built for globals: `/field` (until build step 9), `/enqueue-list`, `select_all`, the list routes.
  - A host module named `global` is now refused. This is a named break, in DEPRECATIONS.
  - A collection-only project's registered route list is unchanged.
- **Reversible:** yes — the client ships in the same package. The HTTP paths are visible to headless hosts, but they are new.
- **Guarded by:** the checks below, each added in the build step named with it:
  - The registered-route census pinned twice: unchanged for a collection-only config, and with the global set for a config with globals.
  - `actionBodiesConformToTheRoutes.test.ts` over the global bodies.
  - The body-check census (all in step 6).

#### D7. `globals?: GlobalConfig[]` mirrors `collections`; one enumerator owns the managed documents, and a parity test catches a consumer that skips globals
*Reopened in round 2 by seam-trace finding 1 and growth axis G2.*
- **Context:**
  - R2 says "the same way it opts collections in". `collections` is `CollectionConfig[]` of the original objects, because the originals keep nested `localized` flags that the schema map needs (`plugin.ts:42-47`). `withAutoTranslate` stamps `custom` on the config object.
  - Payload stores only declared fields. `configureRowLinks` declares `translatorKitSource` on managed collections only (`RowLinks.wiring.ts:92`), so a global's per-locale arrays and blocks lose their row links on the first write, and every later run, manual or automatic, stops pairing rows (seam trace T1, T2).
  - Nine config-time walks each re-derive the managed list from `config.collections`, and four more slug derivations come from `ConfigTimeContext.collections` (`PluginConfigBuilder.applyTo:105`, `setUpModule.ts:26`, `composition/modules/documentTranslation.ts:53`, `Provenance.module.ts:51`). No check fails when one of them serves collections only.
  - `plugin-config` already imports `runs`, `provenance`, `task-runner` and `translation-run` as types (`plugin-config/types.ts:9-11`, `PluginConfigBuilder.ts:9-10`), and `provenance` imports `plugin-config`. An enumerator placed in `plugin-config` and called from `runs/` or `provenance/` adds to that cycle.
  - `AutoTranslate.wiring.ts` is on the frozen size list (94 statements / 12 functions).
- **Options considered:**
  - Round 1: `globals` as a list of slugs (max-reuse), disqualified by the coverage gate; `globals: GlobalConfig[]` with a generic `withAutoTranslate` (min-new-abstraction, cleanest-boundaries), kept.
  - Visitors `eachManagedDocument` / `eachManagedCollection` in `plugin-config`, an architecture test, a census of named outcomes (max-reuse).
  - One function `managedDocumentsOf(config, managed)` in `plugin-config`, an import scan with an allow-list that gives a reason per entry, a behaviour test on the row-link field (min-new-abstraction).
  - `server/shared/payload/managedDocuments/` with entries carrying a `DocumentAddress`, `addConfigModifier(modifier, scope)` with a `COLLECTION_ONLY_MODIFIERS` list, a census per modifier (cleanest-boundaries).
  - A field-tree parity test, raised at adjudication as a widening of the max-reuse census.
- **Decision:**
  - **The option:** `globals?: GlobalConfig[]`, the original global objects passed to `buildConfig`, optional. `withAutoTranslate<T extends CollectionConfig | GlobalConfig>(config: T, rule): T`. `refuseAWorldWeCannotServe` runs over globals too, because a global can enable `localizeStatus`. Listing a global opts it into every document-scoped consumer; there is no second knob.
  - **The owner**, flat files in `server/shared/payload/`:
    - `ManagedDocuments.types.ts`: `ManagedDocuments = {collections: ReadonlySet<string>; globals: ReadonlySet<string>}` and `ManagedDocument = {kind: "collection"; slug; config: CollectionSlice} | {kind: "global"; slug; config: GlobalSlice}`.
    - `ManagedDocument.shapes.ts`: the two narrow slices, `{slug, fields, hooks?, custom?, admin?}`.
    - `managedDocuments.ts`: `managedDocumentsOf(source, managed)`, where `source` is `{collections?, globals?}`: the Payload config, the sanitized `payload.config` (StoredOnce), or the plugin options (schema map, `refuseAWorldWeCannotServe`, auto-translate policies). Also `managedSetOf(options)`.
  - `ManagedDocuments` is built once in `plugin.ts`. It replaces `collectionSlugs` and `ConfigTimeContext.collections`, which becomes `managed`. D4's `isDocumentAvailable(address, managed)` reads it.
  - The two delete cleanups take `managed.collections` as a plain set, so they gain no import edge. They stay collection-only because Payload has no delete on a global.
  - `RowLinkClashError` takes `{kind, slug}`.
  - ST4: one derivation of the managed list, one owner. ST2/ST3: `server/shared/payload` imports no module, so every consumer's new edge points down; the `plugin-config` placement would add to the existing `plugin-config`/`provenance` cycle. ST1: six existing callers. ST5: the cited constraint is finding 1 plus G2. ST6: the function enumerates and does nothing else. CT1: the option is additive.
- **Who serves globals:**

  | Consumer (file) | Kinds | Through | Global arm lands in |
  |---|---|---|---|
  | `applyComponents` (`plugin-config/applyComponents.ts`) | both: slots that opt in (D8); list columns collection-only (D10) | enumerator | 4b neutral; arm in step 7 |
  | `configureRowLinks` (`RowLinks.wiring.ts:92`) | both | enumerator | step 6 |
  | `injectAutoTranslateHook` (`AutoTranslateEnqueue.hook.ts:135`) | collections; the global injector is in `AutoTranslateGlobal.hook.ts` (D9) | enumerator | step 8 |
  | `propagateAutoTranslateCustom` (`:156`) | both | enumerator, policy by document key | step 8 |
  | StoredOnce correction (`StoredOnce.wiring.ts:76`, sanitized config) | both | enumerator | step 6 |
  | client config facts (`plugin.ts:319`) | both (`globals` map, D8) | enumerator | step 7 |
  | schema map and `refuseAWorldWeCannotServe` (`plugin.ts`) | both | enumerator over the options | step 6 |
  | route managed check (`documentTranslation.ts:53`, `Provenance.module.ts:51`) | both | `managed` + `isDocumentAvailable` | 4b neutral; globals in step 6 |
  | `RunRecordCleanup` / `ProvenanceCleanup` (`:47`, `:59`) | collections only | `managed.collections`, allow-listed | unchanged |

- **Consequences:**
  - Every new config-time consumer enumerates through one function. One that hand-walks `config.collections` fails the import scan; one that enumerates and then drops globals fails the parity test.
  - SQL hosts: listing a global with localized arrays or blocks adds a `translator_kit_source` column to that global's row tables, so they run a migration. Mongo needs nothing. It is not a break, so it gets no DEPRECATIONS entry; the README text for `globals` (proposed, not written) and the `@since 2.0.0` JSDoc say it.
  - Rows written before a global was listed carry no link, so the first re-run asks append or replace, as collections do today (open question 8).
  - SC4: the link holds source row ids and appears in the global's API reads, as it already does on collections.
  - The `managedSlugs` filter in `AutoTranslate.wiring.ts` moves into the injectors, so the frozen file shrinks or stays the same.
- **Reversible:** no — the option name and shape freeze at 2.0.0, and removing the link column from a global's rows needs a migration.
- **Guarded by:** the checks below, each added in the build step named with it:
  - `src/__tests__/managed-documents-are-listed-in-one-place.test.ts` (step 4b): scans `server/modules/**` and `plugin.ts` for reads of `.collections` / `.globals` on a Payload config and fails on any read outside `managedDocuments.ts`. Each allow-list entry carries its reason: the plugin adding its own collection (`RunRecord.collection.ts:63`, `Provenance.collection.ts:50`), the slug-collision checks (`RunRecord.wiring.ts:29`, `Provenance.wiring.ts:110`), the router clash over every slug (`PluginConfigBuilder.ts:142`, `RouterDispatch.ts:56`), and the two cleanups.
  - `src/__tests__/a-global-gets-what-a-collection-gets.test.ts` (step 6): boots the whole plugin over a collection and a global with identical fields (a localized array, blocks, a group). After `applyTo`, the two whole entries are compared, not only the field tree: the stored fields (ignoring `type: "ui"` fields, which store nothing and are list columns (D10)), the hooks per event, the `custom` keys, the admin slot paths (each kind in its own slot) and the leaves the stored-once correction names are equal, apart from what only a collection can have (its delete hook). Step 8 extends it: with `withAutoTranslate` on both, the global carries the auto-translate `afterChange` marker.
  - The `withAutoTranslate` type test: still assignable to `CollectionConfig`, accepts a GlobalConfig (step 8).
  - The AC3 integration test: an unlisted global gets no panel and a 404 (step 6).

#### D8. The same panel in the global slot, opted in per contribution, designed first in task step 2
- **Context:**
  - The global slot is `GlobalConfig.admin.components.elements.beforeDocumentControls` (Payload 3.90.1, `globals/config/types.d.ts:131`), not under `edit`.
  - `ComponentSlot.props` is called once per managed collection, and host-written components reach `ComponentContext`.
  - The server component returns null without an id (`TranslateDocument.server.tsx:12`).
  - The empty-state wording says "This collection has nothing to translate into." (`TranslationsPanel.tsx:118`), but its cause is the project's locale configuration.
  - The owner requires one layout across the collection (bulk), document and global levels, with differences justified by the level only.
- **Options considered:**
  - Contributions flagged as global-capable go to globals; the UI design runs alongside the server work and finishes before the client work (max-reuse).
  - An applies-to-globals flag set only by the document panel; kind-neutral wording for both kinds; UI design first in task step 2 (min-new-abstraction).
  - A slot-path table by kind placing every `beforeDocumentControls` contribution on globals; kind-specific wording ("This global has nothing to translate into."); UI design first, reviewed before the client work (cleanest-boundaries).
- **Decision:**
  - `applyComponents` gains the second target, and only contributions that opt in through an optional slot field are placed on globals. The document panel opts in.
  - `ComponentSlot.props` receives `{kind, slug}` (additive).
  - The server component builds a `GlobalAddress` from `globalSlug`.
  - The client config gains a `globals[slug]` map (`label`, `autoTranslate`, `drafts`), and the drafts footer follows the global's own versions config.
  - The query key for a global is `["translation", "global", slug]`; collection keys are unchanged.
  - The wording is kind-neutral, assumed and to be confirmed by the owner in the UI review.
  - The UI-design step is the first build step of task step 2. The client step does not start until the owner accepts it. The server step does not depend on it.
  - Cleanest-boundaries' slot table is disqualified on CT1: it would start rendering host-written document controls on globals, where they get no id, without those hosts asking.
  - SC1: hiding the panel is not the check; D4 is.
  - The kind-neutral wording follows the owner's rule: a noun swap is not justified by the level, because the condition is project-wide.
- **Consequences:**
  - The collection panel's empty-state title changes visibly in task step 2, if the owner confirms.
  - Host components stay collection-only unless they opt in.
- **Reversible:** yes — admin UI inside the package.
- **Guarded by:** the checks below, each added in the build step named with it:
  - An `applyComponents` test that a contribution without the opt-in is not placed on a global and one with it is placed under `elements` (step 7).
  - `widgets/__tests__/componentPaths.test.ts` (existing).
  - Not mechanically guarded: the layout rule. The UI step's acceptance (a reviewer finds the same elements in the same places across the three panels) is a review, not a check.

#### D9. One auto-translate body, extracted in step 1; a global hook supplies the address from the global's slug
- **Context:**
  - `AutoTranslateEnqueue.hook.ts` reads `collection.slug` and `doc.id`, resolves the policy by slug and checks drift by slug.
  - `GlobalAfterChangeHook` gives `{doc, previousDoc, req, global}`, with no stable `doc.id`.
  - `AutoTranslate.wiring.ts` is frozen at its size and may not grow.
  - The owner's step plan wants the address change proven on collections before globals arrive.
- **Options considered:**
  - Extract `enqueueAfterChange` in step 3, add a global hook file (max-reuse).
  - Extract `afterSave(address, …)` in step 3, with the global hook closed over the slug at wiring (min-new-abstraction).
  - Extract `enqueueAfterSave` in step 1 with the collection hook as its only caller, and add one global hook file plus wiring in step 3 (cleanest-boundaries).
- **Decision:** cleanest-boundaries.
  - ST1: the second caller is named and traced to R7 in a sanctioned step.
  - The global hook takes the address from `global.slug`, never from `doc`.
  - Its injector lives in `AutoTranslateGlobal.hook.ts`, not in the frozen wiring file, and enumerates through `managedDocumentsOf` (D7); the wiring file's `managedSlugs` filter moves into the injectors.
  - The policy and the fingerprint are looked up by document key (D5).
- **Consequences:**
  - The refactor's risk is carried by step 1 under the existing collection suite, and step 3 is purely additive.
  - The idempotency marker and the busy check cover a global save that fires twice.
- **Reversible:** yes — internal.
- **Guarded by:** the checks below, each added in the build step named with it:
  - An AC7 integration test in step 8: a save of the source locale queues one run per target locale; with auto-translate off, nothing is queued; under drafts, only a publish queues.
  - The frozen-size test keeps `AutoTranslate.wiring.ts` from growing (existing).

**D10 (minor):** bulk, list, cleanup and collection-only store methods take `CollectionAddress`, so a global is refused by type. Every candidate agreed.

**D11 (minor):**
- `apps/dev` gains two localized globals, one with drafts and one without.
- README text for `globals`, the global panel and the 2.0 breaks is proposed to the owner, not written into the file.
- DEPRECATIONS.md gets one entry per named break (D2, D6).

### Build sequence
1. **The address type and its storage codec in core** (task step 1) — establishes `DocumentAddress` with both variants, `CollectionAddress`/`GlobalAddress`, the `documentKey` codec and the `StoredDocumentKey` brand. `admitWork` keys by the codec. Adds the architecture test that core imports nothing from `src/types`, and the AC6 codec unit test. Unblocks 2–4 · covers: R1, R4 · incremental.
2. **The public types take the address** (task step 1) — `TranslationTask` (spread), `SystemPromptContext.document` and `TranslationRequest.document` (union), `AuthorisedWork`/`RunAssignment`/`EnqueueAssignment.work` (nested `document`), `RunTarget`, `TaskInput`. `DocumentRef` is deleted. Adds the public-surface type test and the DEPRECATIONS entries, and proposes the README text. Unblocks 3–4 · covers: R1, R4 · big-bang (one named public break for hosts; its plan is the DEPRECATIONS entries and the README upgrade note, landing once inside the 2.0 prerelease).
3. **The Payload-facing functions and the access decision speak the address** (task step 1):
   - `fetchDocumentLocale`, `registeredConfigOf`, `worldOfRegistered`/`latestOf`, `previousPublished` (global arm: `findGlobalVersions` on published versions, sorted newest first, limit 2) and `localesHoldingContent` switch on kind;
   - write and publish move out of `targetDocument.ts` into `server/shared/payload/` (global arm: `updateGlobal` with `publishSpecificLocale`);
   - `docAccess.ts` with both arms; `permission.ts` over the address; `payloadForModules` guards by address;
   - global arms are unit-tested against a stub, and each Local API call carries its `security-allow local-api` reason;
   - adds both architecture tests from D3 and D4;
   - seam-trace finding 2: a unit test of `docAccessOperationGlobal` and of `findGlobal` with `disableErrors` on a never-saved global under a read rule that answers a query.
   Unblocks 4, 6 · covers: R1, R3 · incremental.
4a. **Stores, in-memory keys, route edges and the save body over the address** (task step 1):
   - run-record and provenance stores take `StoredDocumentKey` (`CollectionAddress` for collection-only methods);
   - the schema map, fingerprinter and auto-translate policy map are keyed by document key;
   - the startup refusal of a `global:` collection slug;
   - collection route edges parse into a `CollectionAddress` and call handlers taking an address;
   - the `ReadableDocument` brand; `enqueueAfterSave` extracted; bulk and list typed `CollectionAddress` (D10).
   The existing suite stays green and the registered-route list is unchanged. Unblocks 6, 8 · covers: R4, R7 · incremental.
4b. **One owner of the managed documents** (task step 1, D7):
   - `ManagedDocuments.types.ts`, `ManagedDocument.shapes.ts` and `managedDocuments.ts` in `server/shared/payload/`;
   - `plugin.ts` builds `managed` with `globals` empty; `ConfigTimeContext.collections` becomes `managed`;
   - every consumer in D7's table moves onto `managedDocumentsOf`; the cleanups take `managed.collections`; `isDocumentAvailable` reads `managed`;
   - adds the import-scan test with its allow-list;
   - checks `plugin.ts` against the 80-statement ceiling (open question 10).
   The existing suite and the registered-route list stay unchanged. Unblocks 6, 7, 8 · covers: R2 · incremental.
5. **The UI design of the panel on a global** (task step 2) — this step must:
   - derive the design from the design system artifact U3xDSUCMP4pTBC1SZcjX82, the mocks artifact D6K6yr84p5Zbcu8NC5LWXd, `docs/plans/2026-12-08-the-panel-on-shared-parts.design.md`, `docs/plans/2026-12-09-the-bulk-panel-on-shared-parts.design.md` and the payload-plugin-ui skill;
   - reuse the document panel's shared components and wording;
   - state the rule "one panel layout shared by the three context levels (collection/bulk, document, global)": the same header, the same place for the locale rows and the run controls, and the same run bar and footer, in the same order;
   - give a table of level-specific differences, each justified by the level itself. Candidate rows to confirm: no list and no selection column on a global, because a global has no list; the heading names the global's label; the drafts footer follows the global's own versions config; the empty-state wording (open question 1);
   - cover the states no translations yet, running, stale, and no access (the panel is absent when the plugin's gate says no, and shows the document panel's refusal state when the record's access refuses);
   - fix the placement in the global edit view (`elements.beforeDocumentControls`);
   - add the global screens and states to the design system the same way as the existing panels.
   Acceptance: a reviewer lays the three panels side by side and finds the same elements in the same places. The owner reviews it before step 7 starts. Unblocks 7 · covers: R8, R1 · incremental.
6. **The globals option and the global routes on the server** (task step 2):
   - the `globals` option fills `managed.globals`;
   - through the enumerator: schema-map entries for globals, StoredOnce over globals, `refuseAWorldWeCannotServe` over globals, and the row-link field on a global's per-locale rows (D7);
   - the parity test `a-global-gets-what-a-collection-gets.test.ts`;
   - a two-run integration test: run de, edit en `nav` (rename one row, add one), run de again; the new row is inserted, the renamed row is carried over, and no unlinked-list note appears (seam-trace T2);
   - seam-trace finding 2: a never-saved global under a read rule that answers a query answers 404 until its first save (open question 4);
   - the global route set (registered only when globals are listed), the `ENDPOINTS` keys, the strict global schemas and the derived wire types;
   - `global` joins `FIRST_SEGMENTS_IN_USE`, with its DEPRECATIONS entry, and an unlisted global answers 404;
   - the three census tests run over a config with globals, plus the same-named-collection refusal test;
   - AC3, AC4, AC5 and AC6 integration tests against `apps/dev`.
   Does not depend on step 5 · covers: R1, R2, R3, R4 · incremental.
7. **The panel in the global slot** (task step 2):
   - the slot opt-in field and `applyComponents`'s second target; `ComponentSlot.props` gains `kind`;
   - the server component builds a `GlobalAddress`;
   - the client address union and its pin test; the repository chooses the global endpoints and normalizes the responses; the global query key;
   - the `globals` client config map, the wording and states from step 5, the drafts footer;
   - the two `apps/dev` globals, at least one with a localized array; the AC1 browser walk, and the AC2 walk run twice with a list edit between the runs.
   Covers: R1, R2, R4 · incremental.
8. **Auto-translate on a global's save** (task step 3) — `AutoTranslateGlobal.hook.ts` with its injector over `enqueueAfterSave` and `managedDocumentsOf`, the address taken from `global.slug`; `propagateAutoTranslateCustom` and the policy map over both kinds; `withAutoTranslate` made generic, with its type test; the parity test extended to the hook marker; the AC7 integration test; the README text proposal completed, including the SQL migration note for globals with localized lists. Covers: R7 · incremental.
9. **The per-field control on a global** (task step 4, R6) — this step must:
   - add `/translator/global/:global_slug/field` over the collection `/field` route's one handler, registered only when globals are listed and `fieldTranslation()` is on, with a strict global body, its `ENDPOINTS` key and the derived wire type (the D6 shape);
   - make the field control reach a global: it takes the document address instead of a collection slug and id, and it appears on a saved global (it still waits for the first save, as on a collection document);
   - check `mayInitiate` and the global's own read access on the route, as on the other global routes (D4), and extend the census tests to it;
   - keep `{ exclude: true }` effective on a global's fields, with a test;
   - add an integration test against `apps/dev`: one localized field of `Header` translated through the control, the other locales unchanged, and a browser walk on the global's edit view;
   - propose the README change: the sentence that the control does not appear on a global goes, and the control's section names globals.
   Covers: R6 · incremental.

### Open questions / unresolved
1. **D8, the empty-state wording:** "Nothing to translate into." for every level changes the collection panel's text. Assumed: kind-neutral, because the condition is the project's locales, not the level — owner to confirm in step 5. Blocks the wording in step 7 only.
2. **D6, global `/document` and `/stale`:** the admin calls neither. They are built because the ask names stale and run history. Assumed: build both — owner to confirm. Dropping them shrinks step 6.
3. **D6, the unmanaged answer:** an unmanaged collection keeps today's 400 and an unlisted global answers 404 (AC3). Assumed: leave collections at 400 — owner to confirm. Changing it is a visible change to the collection routes.
4. **D4, not verified:** whether `docAccessOperationGlobal` with empty `data` on a global that was never saved answers from the rule without throwing `NotFound`. Assumed: it does (it reads the global with `id: undefined`) — checked by the step 3 unit test and the step 6 integration test. Blocks nothing; if wrong, `mayInitiate`'s absence rule gets a global arm.
   - Seam-trace finding 2: on a never-saved global whose read rule answers a query, `findGlobal` with `disableErrors` returns `null` (`globals/operations/findOne.js:68-74`), so the panel shows not-found until the first save. Assumed: acceptable, nothing is written wrongly — owner to confirm. Tested in steps 3 and 6.
5. **D5, not verified:** whether Payload accepts `:` in a collection slug. Assumed: it may — the startup refusal is kept either way.
6. **Framing gaps found here and now decided in the design:**
   - the schema map, fingerprinter, auto-translate policy map and StoredOnce correction were keyed by bare slug (D5);
   - `TranslationRequest.document` on the public provider port (D2);
   - `payloadForModules` guarded only collection writes (D4);
   - the `global` first segment is a named break (D6);
   - `AutoTranslate.wiring.ts` is frozen (D9);
   - `permission.ts` is at the function ceiling (D4);
   - `hostCoverage.ts` checks host endpoints, not managed documents. All three candidates placed a startup check there (D7).
   - Round 2: the row-link field was declared on collections only, and the managed list was re-derived in nine config-time walks plus four `ConfigTimeContext.collections` derivations (D7). `plugin-config` already imports `runs`, `provenance`, `task-runner` and `translation-run` as types, which ruled out placing the enumerator there.
8. **D7, rows written before a global is listed:** they carry no row link, so the first re-run asks append or replace. Assumed: the same as collections today — owner to confirm.
9. **D7, a global listed in `globals` but absent from `buildConfig` globals:** the enumerator yields nothing, and its routes answer 404 through `registeredConfigOf`. Assumed: no boot refusal, matching collections today — owner to confirm. A refusal for both kinds would be a visible change for collections.
10. **D7, `plugin.ts` against the 80-statement ceiling:** not counted. Assumed: moving `managedSetOf` and the options enumeration into `managedDocuments.ts` keeps it under — checked in step 4b.
11. **Seam-trace open question 2** (whether Mongo drops an undeclared key) is settled: the field is now declared on globals too.
7. **Missed-shape check:** nothing raised. For D1–D9, every form that attaches to a decision point and that a named constraint forces was proposed by at least one candidate:
   - for D3: a union with exhaustive switches, and a per-kind adapter;
   - for D2: a versioned break in the major;
   - for D4/D5: branded parsed types;
   - for D4: one policy function.

### Accepted deviations
None.

### Rejected / grafted (for the record)
- **Coverage gate:**
  - Max-reuse is disqualified as a whole. Its `globals` option is a list of slugs, not the config objects `collections` takes, so R2 ("the same way") is unmet, and it leaves no original global fields for the schema map.
  - Min-new-abstraction and cleanest-boundaries cover R1–R8.
- **Scores** (requirement-coverage / placement / dependencies / abstractions / dataflow-state / contract-shape / versioning-compat / failure-backpressure / trust-boundary / authz-placement / data-exposure; authn-identity and secrets-privilege do not apply):
  - min-new-abstraction: H / M / L / H / H / H / M / M / H / M / H
  - cleanest-boundaries: H / M / H / M / H / M / H / M / H / H / H
  - The spine is cleanest-boundaries: its D1, D2, D4, D5 and D9 survive intact.
- **Disqualified decisions:**
  - Max-reuse D2 (overloaded `collection`): CT1 (a change of meaning presented as additive) and CT3 (the storage encoding becomes the host's contract).
  - Min-new-abstraction D1 placement in `src/types`: ST2/ST3 (core would import a layer that already imports core).
  - Cleanest-boundaries D8 slot table placing every document control on globals: CT1 (host components rendered on globals without opting in).
  - Max-reuse D4 private function in `permission.ts`: blocked by the package's 8-function ceiling, which is a hard test.
- **Grafted:**
  - D3 from min-new-abstraction (switches, no port): ST5, two kinds and no third; no file moves during a step that must change nothing visible.
  - The D3 move of write and publish out of `targetDocument.ts` from max-reuse: puts every kind switch in one folder, which the architecture test can pin.
  - The D6 route shape from min-new-abstraction (one `route.ts`, one handler, two edges): no new file per action.
  - The D6 bodiless DELETE cancel and conditional registration from cleanest-boundaries.
  - The D6 global wire types derived with `Omit` from max-reuse.
  - The D8 opt-in slot field from min-new-abstraction and max-reuse.
  - The D8 kind-neutral wording and UI-first ordering from min-new-abstraction.
  - The D5 fixed id `global` from max-reuse and min-new-abstraction.
  - The D4 managed check `isDocumentAvailable` from min-new-abstraction.
  - The same-named-collection refusal test from max-reuse.
- **Round 2 (D7 only):**
  - Coverage gate: all three candidates stop T1 and T2 by declaring the link on globals in step 6. On catching a G2 consumer that skips globals: max-reuse weak (`eachManagedCollection` is an open escape hatch, its census works by convention); min-new-abstraction weak (cannot see a consumer that enumerates both kinds and drops globals); cleanest-boundaries partial (its census misses StoredOnce at `onInit` and `applyComponents`, which is not a modifier). The field-tree parity test closes the gap.
  - Scores (same columns): max-reuse H/M/L/M/H/H/M/M/H/H/M; min-new-abstraction H/M/M/H/H/H/H/M/H/H/M; cleanest-boundaries H/H/H/L/H/H/M/M/H/H/M. The spine is min-new-abstraction's single function.
  - Disqualified: max-reuse's `eachManagedCollection` in `plugin-config` called from the cleanup hooks (ST3: adds to the `plugin-config`/`provenance` cycle); cleanest-boundaries' `ManagedDocument.address: DocumentAddress` (a config-time collection has no id, which breaks D1's invariant).
  - Rejected without a broken invariant: cleanest-boundaries' `addConfigModifier(modifier, scope)` (config-wide modifiers have no true answer, and it changes every call for a check the parity test gives without registration); the DEPRECATIONS upgrade note from max-reuse and cleanest-boundaries (not a break); cleanest-boundaries' sub-folder (`shared/payload` is flat); min-new-abstraction's `plugin-config` placement (adds edges into a module already in a cycle); min-new-abstraction's 6a/6b split (leaves the refactor risk in task step 2).
  - Grafted: placement below the modules and `RowLinkClashError` naming the kind (cleanest-boundaries); step 4b inside task step 1 (max-reuse, cleanest-boundaries), with D9's reasoning; the census widened to field-tree parity (max-reuse); the allow-list with reasons, the second-run test and no DEPRECATIONS entry (min-new-abstraction).
- **Rejected without a broken invariant:**
  - The cleanest-boundaries port with four files moved: legal, but heavier for no added guarantee.
  - The cleanest-boundaries throwing `kindNotServed` placeholder in step 1: not needed once the global arms are real and unit-tested in step 3.
  - The min-new-abstraction nested `document` on `TranslationTask`: a bigger break than the spread for the same safety.

### Next
`/sp-seam-trace ./2026-12-09-a-panel-for-globals.design.md` — the contract vector is loaded and the design has more than three seams. Round 2 changed only D7 and its build steps (3, 4b, 6, 7, 8), so a re-trace can be limited to growth axis G2 and scenarios T1/T2.

## Progress

- Step 1 — built 2026-12-10 · contract: 2026-12-09-a-panel-for-globals.step-1.task.md · partial, accepted by the owner: 28 of 30 criteria met; the server addresses a document by kind, access and Payload calls switch on kind, one enumerator owns the managed documents, guarded by the import scan.
  For the next step: AC22 (the `ReadableDocument` brand on the document, stale and run handlers) and AC25 (`isDocumentAvailable(address, managed)`) were not met and move to task step 2, with the global routes; `ConfigTimeContext.collections` is now named `managed`. Before task step 3: a database-side live-run read for a key (the global arm of `enqueueAfterSave` reads at most 500 rows in memory). The package still resolves zod 3.25.76 (6 failing tests, 2 type errors at baseline).
- Step 2 — built 2026-12-10 · contract: 2026-12-09-a-panel-for-globals.step-2.task.md · partial, accepted by the owner: 34 of 37 criteria met; the `globals` option, seven global routes over the shared handlers, the `ReadableDocument` brand and `isDocumentAvailable`, `findLiveByDocument`, the client address union and the panel in the global slot; the UI design is written in `2026-12-09-a-panel-for-globals.ui-design.md`.
  For the next step: AC28 (the owner's acceptance of the UI design), AC34 (the global panel's wording, states and layout test — it still shows the collection wording) and AC36 (the browser walk) are not met, and AC29a (the global screens in the two design artifacts) is not verified; they need the owner's review of the UI design before step 3 or alongside it. Contract open questions 11–17 were accepted as recommended (unreadable global: `/document` and `/stale` answer an empty 200; refused enqueue and cancel answer 200 with `refused`). The README text for `globals` is proposed in the build report and not written.
- Step 3 — built 2026-12-10 · contract: 2026-12-09-a-panel-for-globals.step-3.task.md · done: 19 of 19 criteria met; a listed global wrapped in `withAutoTranslate` queues one run per target locale on a save of the original locale, with the collection's gates; the global busy check reads live rows from the database; `withAutoTranslate` is generic over both kinds.
  For the next step: the hook slice in `AutoTranslate.shapes.ts` is typed `((args: never) => unknown)[]` and the new tests use `as never` doubles, against the no-`never` rule; `.refusals.ts` is not in the role-tag vocabulary; no unit test yet for a first publish under drafts, nor for a live global row not blocking a same-named collection. The integration test "refuses a body carrying leaf addresses" fails, likely the baseline zod message, not confirmed on the pre-change tree. Step 2's open UI criteria (AC28, AC34, AC36) still wait on the owner's UI review. README proposal for global auto-translate is in the step 3 build report, not written.
- Step 4 — built 2026-12-10 · contract: 2026-12-09-a-panel-for-globals.step-4.task.md · partial, accepted by the owner: 21 of 22 criteria met; `POST /global/:global_slug/field` over the shared field handler, the field control takes the document address and shows on a saved, listed global; `Header.announcement` and `nav[].label` wrapped in `apps/dev`.
  For the next step: AC19 (the browser walk on `Header`'s edit view) is not verified. A never-saved global under a query read rule answers 403 from `mayInitiate`, not the 404 AC8 assumed; the test pins 403. "Saved" for a global is read from `data.id`, checked on SQLite only. `apps/dev/src/access.policy.ts` gained the new route's exception, accepted by the owner. README text proposal is in the step 4 build report, not written.
