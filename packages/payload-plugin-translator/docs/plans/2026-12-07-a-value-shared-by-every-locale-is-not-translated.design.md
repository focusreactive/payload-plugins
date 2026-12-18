## Architecture Design — a value shared by every locale is not translated

### The ask (ground truth)

The plugin never writes a translation into a value that Payload stores once for all locales, even
where its pre-sanitize schema copy says `localized: true`. Every reader skips such a field, and one
startup warning names it.

Constraints that shaped the design:

- The copy (`schemaMapOf`, `src/plugin.ts`) is projected in the plugin factory, before Payload
  sanitizes. The truth about storage exists only after `sanitizeConfig`, from `onInit` on.
- Payload's rule moves with `PAYLOAD_DO_NOT_SANITIZE_LOCALIZED_PROPERTY`, with
  `NEXT_PUBLIC_PAYLOAD_COMPATIBILITY_allowLocalizedWithinLocalized` and with 4.0, so the plugin reads
  Payload's result instead of re-implementing the rule.
- Routes, the runner, the fingerprinters and the hooks hold the copy by reference from config time.
- Field selection stays on `localized` (owner decision 2026-12-06).
- Config-level blocks can carry the mismatch. Their field objects are shared by reference, so a
  field that is also used under a localized container loses `localized` in place. A Block object
  inside `blockReferences` is sanitized in place with the context of its first use. D3 was
  re-decided on this basis; D1, D2 and D4–D6 stand as approved.

Requirements: 2026-12-07-a-value-shared-by-every-locale-is-not-translated.md

**Vectors:** structure + contract (leading: structure).

- structure: the question is where the honest target set is computed and how readers that already
  hold the copy receive it.
- contract: Payload's sanitized config is an outside contract that varies with env flags and with
  Payload 4.0.

Stack packs: headless-cms.

### Decision points

- D1 [load-bearing] The storage truth is read from Payload's sanitized config in an `onInit` step owned by a flat module (axis: contract-shape · reversible)
- D2 [load-bearing] The post-init answer reaches readers by correcting the copy in place (axis: dataflow-state · reversible)
- D3 [load-bearing] Pairing per use by `walkSchema` path keys, with block references resolved on both trees: the sanitized walk resolves them through `payload.config.blocks`, and the copy holds one projection per use (axis: abstractions · reversible)
- D4 [minor] The per-field route answers its own `stored-once` reason (axis: contract-shape · reversible)
- D5 [minor] One startup warning per pass, listing the corrected paths (axis: failure-backpressure · reversible)
- D6 [minor] Fail-open, idempotent, registered before every other plugin `onInit` step (axis: failure-backpressure · reversible)

### How it lands on the system

**Reuse:**

- Traversal: `walkSchema` and `inlineBlocks` (`src/core/kernel/field-traversal/walkSchema.ts`).
  Existing callers: `RowLinks.wiring.ts`, `schemaLeaves.ts`, `collectionPresentation.ts`.
- The predicate: `isLocalizedFieldLike` (`src/core/domain/content-projection/translatableLeaf.ts`).
- Wiring: `ConfigModifier` (`src/types/ConfigModifier.ts`),
  `PluginConfigBuilder.addConfigModifier`, `chain` (`src/server/shared/payload/contribute.ts`),
  and `payload.logger`.
- Reading Payload's fields as `FieldLike`, structurally (precedent: `RowLinks.wiring.ts`).
- The per-locale-by-path idiom of `RowLinks.wiring.ts:47-77`.
- The reference-resolving `blocksOf`, written twice today (`RowLinks.wiring.ts:51-57`,
  `collectionPresentation.ts:82-88`), promoted to one kernel helper.

**Touch:**

- `src/core/kernel/field-traversal/types.ts`: one optional marker on `LeafFieldLike` only.
- `src/core/kernel/field-traversal/projectFieldLike.ts`: one projection per use instead of one per
  slug per collection.
- `src/core/kernel/field-traversal/referencedBlocks.ts` (new) and the folder's `index.ts`.
- `RowLinks.wiring.ts` and `collectionPresentation.ts`: their lambdas are replaced by the helper.
- The per-field route: `src/server/features/translate-field/resolveFieldSubtree.ts`,
  `ResolveFieldSubtree.types.ts` and `fieldNotices.ts`.
- `src/types/wire/field-translation.ts`.
- `src/plugin.ts`: one registration.
- `apps/dev/src/integration/translator/`: a new integration test beside
  `rows-know-their-original.int.test.ts`.

**Fit:**

- A new flat module, `src/server/modules/stored-once/`, with the same form as
  `server/modules/row-links/`: a config-time wiring, its shapes slice, a barrel and a test.
- Nothing new in `src/index.ts`.

### The design

- **Abstractions:**
  - **`storedOnce?: true` on `LeafFieldLike` only.** It says why a leaf that the host
    declared localized is not a target. It exists only on leaves, so `FieldLike` does not carry it.
    The writer reaches the leaf through `classifyField(...)` of kind `leaf` (as
    `findFieldByPath.ts:126` does), so no cast is needed.
    - Invariant: set only together with `delete localized`, by one writer.
    - Parties: the writer is `StoredOnce.wiring.ts` (new). The reader is `resolveFieldSubtree.ts`
      (existing).
  - **The `stored-once` member** of `UnresolvedBecause` and `FieldTranslationReason`.
    - Producer: `fieldNotices.UNRESOLVED` (existing).
    - Consumer: `client/widgets/translate-field-control/model/fieldControl.ts` (existing; renders
      notices generically).
  - **`configureStoredOnce(schemaMap): ConfigModifier`.** A new implementation of an existing
    contract that already has many implementations, so no new seam. Its caller is `plugin.ts`.
  - **`StoredOnce.shapes.ts`.** A narrow slice:
    `{ config: { collections: readonly { slug; fields: FieldLike[] }[]; blocks?: readonly BlockLike[] }; logger: { warn; error } }`.
    It exists because of the package rule against Payload's god types, not as an abstraction.
  - **`referencedBlocks(blocks)`** in `core/kernel/field-traversal/`, beside `inlineBlocks`. It
    returns a `blocksOf` for `walkSchema`: it reads `blockReferences ?? blocks`, resolves a string
    slug against `blocks`, skips an unknown slug without throwing, and passes an object entry
    through unchanged. Callers: the stored-once sanitized walk, `RowLinks.wiring.ts` and
    `collectionPresentation.ts` (ST1: two existing callers).
  - No new walker, holder, set or predicate.
- **Dependency direction:**
  - `src/plugin.ts` → `server/modules/stored-once`.
  - `server/modules/stored-once` → `core/kernel/field-traversal`, `core/domain/content-projection`,
    `server/shared/payload` (`chain`), `types/ConfigModifier` and `types/CollectionSchemaMap`.
  - `server/features/translate-field` → `core/kernel` types (an existing edge).
  - Every edge points down. No module imports a feature, core imports no server code and no
    payload, and there are no cycles.
- **Placement:**

  | Responsibility | Layer | Module | File |
  |---|---|---|---|
  | The copy-versus-storage correction at startup | server/modules | `stored-once` (flat) | `StoredOnce.wiring.ts` |
  | The Payload slice it reads | server/modules | `stored-once` | `StoredOnce.shapes.ts` |
  | The node marker | core/kernel | `field-traversal` | `types.ts` (`LeafFieldLike`) |
  | Resolving block references for a schema walk | core/kernel | `field-traversal` | `referencedBlocks.ts` |
  | One projection per use | core/kernel | `field-traversal` | `projectFieldLike.ts` |
  | The refusal | server/features | `translate-field` | `resolveFieldSubtree.ts`, `ResolveFieldSubtree.types.ts`, `fieldNotices.ts` |
  | The wire reason | types/wire | — | `field-translation.ts` |

  `StoredOnce.wiring.ts` has 6 top-level functions by the ceiling test's count
  (`a-file-stays-small-enough-to-read.test.ts:58-68`), so the reference change needs no split.
- **Data flow & ownership:**
  - **Owner.** The copy (`schemaMap`) stays the single source every reader uses. Its only writer
    after projection is the stored-once step, once per `onInit` pass.
  - **Invariant after the step.** A copy node with `localized === true` is stored per locale in that
    use, unless the node has no sanitized partner (fields added after projection, such as `id`,
    `blockName` and `_rowLink`). Nodes reached through block references are paired like any other.
  - **Flow:**
    1. Payload calls `config.onInit(payload)`.
    2. For each managed slug, the step finds the sanitized collection in `payload.config.collections`.
    3. It walks the sanitized tree, resolving block references through `payload.config.blocks`,
       and builds a map from path key to "stored per locale".
    4. It walks the copy and collects every node that has `localized === true` while its partner
       exists and is not stored per locale.
    5. After the walk, it applies the corrections: `delete localized`, plus `storedOnce` on leaves.
    6. It logs once.
  - **Derived.** These read the same corrected `localized` and need no edit:
    - target-ness: `isTranslatableLeaf`, `isLocalizedFieldLike`, `isOfferable`;
    - row storage: `ReconcileWalk.ts:46,62`, `findFieldByPath.ts:43,66`, `pathWalk.ts:28`,
      `documentTree.ts:39,61`;
    - `sourceFingerprinter` (both instances), `collectionsThatCanHoldText` and
      `translatableTextPresence`.
  - **Embeds** need no correction. Rich-text blocks open only under an offerable (localized)
    rich-text leaf, and a rich-text leaf stored once is corrected like any other leaf.
- **Contract:**
  - **Shape.** A synchronous, in-process read of `payload.config.collections[].fields` and
    `payload.config.blocks[].fields` through
    `FieldLike`, the plugin's own vocabulary (CT3). It is read once, at one edge (CT2, HC2). Payload's
    result is read; Payload's rule is never re-implemented.
  - **Version story.** Two additive changes (CT1): the wire gains one union member, `stored-once`,
    and the client ships in the same package; `FieldLike` gains one optional property. The dependency
    on the sanitized config is the published `config.collections[].fields`, which
    `collectionPresentation` and Payload's own admin already read.
  - **Failure at the seam.** It degrades to today's behaviour for the affected collection, never to
    a startup error (CT6). The four cases are under "Vector gates".

### Requirement coverage

| R | Design element |
|---|---|
| R1 | Document run: `PayloadFields.language` (`selects: isTranslatableLeaf`, boundary `isOfferable`) reads the corrected `localized`. Per-field route: `resolveFieldSubtree` answers `stored-once` and writes nothing. Auto-translate enqueues a run over the same corrected copy, and the fingerprint excludes the leaf (D2, D4). |
| R2 | `StoredOnce.wiring.ts` deletes `localized` on every copy node whose sanitized partner is not stored per locale (D2, D3). |
| R3 | One `payload.logger.warn` per `onInit` pass names `<collection>.<path>` (D5). |
| R4 | Per-use pairing by path key: `sharedSections.#quote.text` and `localizedSections.#quote.text` are separate keys. `projectFieldLike` projects every block entry per use, inline and referenced, so correcting one use never touches the other (D3). |
| R5 | The rule runs per collection over that collection's own sanitized tree, references included; a field constant shared across collections through a config-level block is caught (D3). |
| R6 | In the localized use, the sanitized ancestor is localized, so the node counts as per-locale and is left alone. A localized use of the same referenced block is a separate projection, so a correction elsewhere does not reach it (D3). |
| R7 | One encoding: every target reader and every row-storage reader reads the same corrected `localized`, and none needs the marker (D2). |
| R8 | The rule is not specific to blocks: every `walkSchema` node kind (leaf, group, list, named tab) is paired and corrected (D3). |
| R9 | out: a value already overwritten cannot be repaired. |
| R10 | out: selection stays on `localized`, and the predicate is unchanged (D2). |
| R11 | out: a copy node without `localized` is never examined. |
| R12 | out: the host's schema and Payload are only read. |

### Vector gates

- **structure:** no gate beyond the invariants. The grafted design was re-checked against ST1–ST6:
  - ST1: no abstraction with a single caller.
  - ST2 and ST3: every edge points down; no cycles.
  - ST4: one writer and one encoding.
  - ST5: each choice cites a constraint.
  - ST6: the module does one thing.
- **contract (other-side-misbehaves):**
  - (a) Slow: N/A. The sanitized config is already in memory, and the step makes no I/O and has no
    await, so there is no timeout to name (CT4: no remote call).
  - (b) Down:
    - A managed collection missing from the sanitized config is skipped, and today's behaviour stays
      for it.
    - A throw is caught and logged with `logger.error`, and startup continues.
    - `onInit` is skipped by HMR `reload()` and by `disableOnInit`: see OQ-H.
  - (c) Unpromised shape:
    - An env flag, or 4.0, that keeps nested `localized` gives no mismatch, by construction.
    - A node with no partner gets no claim: other plugins' fields, `id`/`blockName`, `_rowLink`.
    - An unknown block slug, or a missing `config.blocks`, resolves to nothing and yields no claim;
      it never throws (HC2).
    - Pairing only matches leaf with leaf.
  - (d) Twice: idempotent. The first pass deleted `localized`, so a second pass finds nothing and
    logs nothing.
- **headless-cms:**
  - HC2 (refines CT3/CT6, binding): CMS shapes are read in one module, and an odd node, including
    an unknown block slug, yields no claim. Pass.
  - HC1 (refines DM3/EV5, those vectors not loaded): advisory only. No stored shape changes, and
    fingerprints recorded before the fix read stale once (OQ5).

### Decisions (ADRs)

#### D1. The storage truth is read from Payload's sanitized config in an onInit step owned by a flat module

- **Context:**
  - The copy is projected before `sanitizeConfig` (`src/plugin.ts`), so the truth exists only after.
  - Payload's rule depends on two env flags and changes in 4.0
    (`node_modules/payload/dist/fields/config/sanitize.js:143-150`), so a re-implementation drifts.
  - `onInit` is the first point where `payload.config` is sanitized (precedent:
    `PayloadJobsRunnerProvider.ts:128`).
- **Options considered:**
  - Re-implement Payload's rule over the original configs at plugin time (the research definition's rejected option, OQ2).
  - Read the sanitized result in `onInit` (all three candidates). On placement they differed:
    - `server/modules/storage-agreement/`, flat (max-reuse);
    - `server/shared/payload/StoredOnce.wiring.ts` (min-new-abstraction);
    - `server/modules/stored-once/` split into `store/` and `model/` role folders, about 9 files (cleanest-boundaries).
- **Decision:** read `payload.config.collections[].fields` in an `onInit` step owned by
  `src/server/modules/stored-once/`, kept flat.
  - ST2: the module imports only core and shared code, and `plugin.ts` wires it.
  - ST5: `onInit` is chosen because the sanitized tree exists nowhere earlier. The module stays flat
    because the package convention keeps a small module flat (`row-links/`, `sync-runner/`).
  - ST6: one responsibility.
  - CT3 and HC2: the foreign tree is read once, at one edge, in the plugin's vocabulary.
  - `server/shared/payload/` was rejected because that folder holds subject-free helpers, and a
    `.wiring.ts` is a module role.
  - The role folders were rejected under ST1: a `SanitizedField` type and reader would have one
    caller, and Payload's `Field` already assigns to `FieldLike`.
- **Consequences:**
  - The correct target set exists only after `onInit`. Paths that skip `onInit` keep today's
    behaviour (OQ-H).
  - The plugin depends on `config.collections[].fields` staying readable after init.
- **Reversible:** yes — remove one `addConfigModifier` line and the module. No stored data depends on it.
- **Guarded by:** two checks.
  - A unit test in `src/server/modules/stored-once/__tests__/` that sanitizes the same config with
    `PAYLOAD_DO_NOT_SANITIZE_LOCALIZED_PROPERTY=true` and expects no correction. It fails if someone
    replaces "read the result" with a re-implementation. Added in build step 2.
  - The existing `src/core/__tests__/no-payload-boundary.test.ts` keeps the core edit type-only.

#### D2. The post-init answer reaches readers by correcting the copy in place

The step deletes `localized` on every mismatched node and sets `storedOnce` on leaves.

- **Context:**
  - Readers hold `schemaMap` by reference from config time.
  - Every target reader goes through `isLocalizedFieldLike`.
  - Four row-storage readers read raw `.localized` on containers: `ReconcileWalk.ts:46,62`,
    `findFieldByPath.ts:43,66`, `pathWalk.ts:28` and `documentTree.ts:39,61`.
  - Owner rules: one predicate per question, and selection stays on `localized`.
- **Options considered:**
  - Keep `localized`, add `storedOnce`, and change `isLocalizedFieldLike` to `localized === true && storedOnce !== true`, marking leaves only (max-reuse; cleanest-boundaries marked any node).
  - Delete `localized` on every mismatched node, containers included, and keep a marker only so the per-field route can give its reason. The predicate is unchanged (min-new-abstraction).
  - A WeakSet or refusal set in core, a holder object replacing the Map, or `localized = false` (considered and rejected by cleanest-boundaries).
- **Decision:** delete `localized` on every mismatched node, with the marker on leaves only.
  - ST4: "stored per locale in this use" keeps one encoding, `localized`, which every reader already
    reads.
  - Keeping `localized` plus a marker would leave a reused container saying `localized: true` while
    Payload stores it once. The four raw readers would keep planning per-locale rows for it, a shadow
    value that contradicts the authoritative storage. That option is disqualified for the container
    case of R8.
  - R7: present and future readers agree without knowing about the marker.
  - R10: the selection predicate is untouched.
  - ST1: the marker has one writer (new) and one reader, `resolveFieldSubtree` (existing).
  - A container marker would have no reader, because a container answers `not-translatable`.
- **Consequences:**
  - Corrected nodes no longer show what the host declared. The startup warning is the record of
    that declaration.
  - A leaf without its own `localized` under a corrected container answers `not-localized`, which is
    true of that leaf.
  - Fingerprints recorded before the fix read stale once (OQ5).
- **Reversible:** yes — the change lives in memory only; revert the step. A revert makes fingerprints read stale once more.
- **Guarded by:** two sets of tests.
  - Reader-agreement tests over a copy corrected by the real step: fingerprint (AC7), document state
    (AC8), the document-run walk, and `ReconcileWalk` on a reused localized array. Added in build
    step 3.
  - The apps/dev integration tests AC1 and AC6, added in build step 4.

#### D3. Pairing per use by walkSchema path keys, with block references resolved on both trees

- **Context:**
  - The same Block object is a target in one use and not in another, so the answer is per use.
  - Payload appends `id` and `blockName`, and the plugin appends `_rowLink`, so pairing by position
    misaligns.
  - Config-level blocks are sanitized first, with `parentIsLocalized: false`
    (`payload/dist/config/sanitize.js:163-188`), but their field objects are shared by reference.
    A field constant that is also used under a localized container loses `localized` in place when
    that container is sanitized later (`fields/config/sanitize.js:143-150`; plain fields have no
    `_sanitized` guard). `payload.config.blocks[].fields` holds those same objects (`flattenBlock`
    spreads the block), so it shows the result.
  - A Block object inside `blockReferences` is sanitized in place, once, with the context of its
    first use (`fields/config/sanitize.js:211-243`).
  - The sanitized tree keeps `blockReferences` and an empty `blocks`, so a walk with `inlineBlocks`
    sees no element under a reference field.
  - The copy shared one projection per slug per collection (`projectFieldLike.ts`, `projectedShared`).
    Correcting a node in it would refuse every use of that slug, including a localized one (R6).
  - Triggering trace: a shared `title` constant sits in `config.blocks` `cta`, which a non-localized
    `pages.sections` reaches by `blockReferences: ['cta']`, and the same constant sits in a localized
    group `posts.meta`. Sanitizing `posts.meta` deletes `localized` on `title`, so `cta.title` is
    stored once. The walks used `inlineBlocks`, found no key under `pages.sections`, corrected
    nothing and warned about nothing, and a run wrote a translation into the once-stored value.
  - Names are unique within a data scope, and unnamed containers take no key.
- **Options considered:**
  - B — resolve references on the sanitized walk through one kernel helper, and project the copy per use at projection time, reusing a projection only while its block is open on the current path (max-reuse, min-new-abstraction, cleanest-boundaries).
  - A — keep the shared projection and, at `onInit`, replace the affected use's `blocks[i]` with a clone cloned down to the corrected node (landing-site map; rejected by all three candidates).
  - Keep references undescended (the earlier decision): breaks R1 on the trace.
- **Decision:** B.
  - Walk the sanitized tree with `walkSchema` and `blocksOf: referencedBlocks(payload.config.blocks ?? [])`.
    A string slug resolves to its sanitized block, an object entry is read as it is, and an unknown
    slug is skipped. A node counts as per-locale when its parent key is per-locale, or when
    `isLocalizedFieldLike` is true on the node itself (group, list, leaf, named tab). An element
    inherits from its list.
  - `projectFieldLike` drops the per-collection `projectedShared` cache. The map it keeps holds only
    blocks open on the current path, keyed by slug for a string entry and by identity for an object
    entry; an inline block is never keyed by its slug. Every other encounter, including a sibling use
    of the same slug in the same collection, gets a fresh projection. The copy is then cut at a block
    revisit exactly where `walkSchema` cuts the sanitized walk, whose blocks keep a stable identity,
    so the path keys of both walks coincide, through the indirect cycle A→B→A as well.
  - Walk the copy with `inlineBlocks`, which now reaches every reference use. Collect each node with
    `localized === true` whose key exists in the index and is not per-locale.
  - Apply the corrections after the walk, never during it. A correction is a union, leaf (taken from
    `classifyField(...)` of kind `leaf`, typed `LeafFieldLike`) or container, so the marker is written
    without a cast.
  - Rationale:
    - ST1: `walkSchema` already encodes the field dispatch, transparent unnamed containers,
      block-slug element tokens and a cycle guard. `referencedBlocks` has two existing callers,
      `RowLinks.wiring.ts:51` and `collectionPresentation.ts:82`, which it replaces in this change.
    - ST5: a sanitized config keeps slugs rather than definitions, as `walkSchema.ts:46` already
      notes, so the sanitized walk must resolve them.
    - ST2: the helper takes `BlockLike` and `FieldLike` only; core imports no server or Payload code.
    - D2 kept: with one projection per use, the existing per-node correction (two writes, delete
      `localized` and mark the leaf) is per use. A would add a third, structural write to the Map,
      which reopens D2.
    - HC2: an unknown slug or a missing `config.blocks` yields no claim and never throws.
    - Performance: bounded by construction, so no measurement is owed. Every projection is reached
      by one path, so the copy has as many nodes as one `walkSchema` pass visits, which every schema
      walk already pays, including `collectionPresentation` on each document-state request.
    - OQ6 holds by construction.
- **Consequences:**
  - Each collection's copy grows by its repeated uses of a block; a diamond-shaped block graph grows
    with branching to the power of depth, as every schema walk over it already does.
  - Tests that pin one shared projection per slug change. A block that references itself still gets
    the same open projection back (`projectFieldLike.blockReferences.test.ts:56`).
  - Where the copy cuts a recursive block at its back-edge while storage goes deeper, the inner level
    shares the outer projection. A deeper path is stored per locale at least as often as its prefix,
    so the only possible error is refusing a field at the inner level, never writing into a value
    stored once (OQ-R).
  - The walk commits to `walkSchema`'s path-key format.
- **Reversible:** yes — the change is in memory only: restore the cache and the `inlineBlocks` walk.
- **Guarded by:** tests, by build step:
  - step 2a: `referencedBlocks` resolves a slug, skips an unknown slug, passes an object through,
    and prefers `blockReferences` over `blocks`; the `RowLinks` and `collectionPresentation` suites
    stay green.
  - step 2b: two uses of one slug give distinct projections; a back-edge returns the open ancestor
    (self-reference and A→B→A); an inline `X` holding the string `'X'` resolves to the definition;
    projected node count equals the nodes `walkSchema` visits on a diamond fixture.
  - step 2c, over configs sanitized by Payload's own `sanitizeConfig`:
    - the trace: `pages.sections.cta.title` is corrected and named in the warning;
    - a localized `pages.localizedSections` with `blockReferences: ['cta']` keeps `localized` (R6);
    - a Block object in `blockReferences` shared by a localized and a non-localized use;
    - a reference nested inside a reference;
    - a self-referencing slug terminates, and an unknown slug does not throw;
    - the earlier cases: Blocks lab (AC3), a cross-collection Block (AC4), a plain reused `text`
      field (AC9), a reused localized group or array, no mismatch (AC10), the declaration-order case
      (OQ6), a self-containing inline Block.
    - The earlier test "a block-reference config is left untouched" is inverted.

#### Minor decisions

- **D4.** Add `stored-once` to `FieldTranslationReason` and `UnresolvedBecause`, with an
  `UNRESOLVED` notice at level `warning`. The notice says the field is stored once for every locale
  because the same block or field object is also used under a localized field, and points to one
  object per use. In `resolveFieldSubtree` the checks run in this order: `not-translatable` →
  `excluded` → `stored-once` → `not-localized`.
- **D5.** One `payload.logger.warn` per pass, only when something was newly corrected. It names every
  corrected path, containers included. Paths are sorted, block element tokens print as the slug, and
  array element tokens are dropped, for example `blocks-lab.sharedSections.quote.text`. There is no
  option to silence it.
- **D6.**
  - `configureStoredOnce(schemaMap)` is registered first in `src/plugin.ts`, before the
    `member.setup` loop. `applyTo` applies modifiers in order, and `chain` awaits the existing hook
    first (`PluginConfigBuilder.ts:142`, `contribute.ts:56-64`), so the step runs before every other
    plugin `onInit` step, including the runner's `reclaimStaleJobsOnBoot`.
  - The whole step sits in `try/catch`, which logs with `logger.error` and continues.
  - A managed collection missing from the sanitized config is skipped silently.
  - Guarded by an ordering and double-`onInit` wiring test in build step 2.

### Build sequence

Steps 1–5 were built once; the revision of D3 changes steps 1, 2 (split into 2a–2c), 3, 4 and 5.

1. **The refusal reason and the marker.**
   - Add `storedOnce?: true` to `LeafFieldLike` only, not to `FieldLike`; retype the marker
     literals in the tests as `LeafFieldLike`.
   - Add `stored-once` to the wire type, `ResolveFieldSubtree.types.ts` and `fieldNotices.ts`.
   - `resolveFieldSubtree` checks `storedOnce` before `not-localized`.
   - Handler and resolver tests on a hand-corrected schema answer a no-op warning whose text does not
     claim the field is unmarked (AC5).
   - Establishes D4 and unblocks step 2. · covers: R1, R7 · via /sp-task · incremental
2a. **Refactor: `referencedBlocks`.**
   - Add `core/kernel/field-traversal/referencedBlocks.ts`, exported from the folder's `index.ts`,
     and replace the lambdas in `RowLinks.wiring.ts:51-57` and `collectionPresentation.ts:82-88`.
   - Its own commit, before the fix. Tests as in D3 step 2a; existing suites stay green.
   - Establishes the reference resolver of D3. · covers: R4, R5 · via /sp-task · incremental
2b. **One projection per use in `projectFieldLike.ts`.**
   - Replace `projectedShared` with the open-on-path map keyed as D3 states.
   - Tests as in D3 step 2b, including the node-count bound.
   - Establishes the per-use copy of D3. · covers: R4, R6 · via /sp-task · incremental
2c. **The `stored-once` module follows references.**
   - The module (wiring, shapes, barrel) is registered first in `src/plugin.ts` and chains a
     synchronous `onInit` step: the sanitized index via `walkSchema` with
     `referencedBlocks(payload.config.blocks ?? [])`, the copy walk, the corrections, one warning,
     and `try/catch` → `logger.error`. `StoredOnce.shapes.ts` gains `blocks?: readonly BlockLike[]`;
     the correction is the leaf-or-container union of D3.
   - Tests over Payload's own `sanitizeConfig`, as in D3 step 2c, plus the env flag (D1 guard),
     idempotency, and ordering (D6 guard).
   - Establishes D1, D2, D3, D5 and D6. · covers: R2, R3, R5, R6, R8 · via /sp-task · incremental
3. **Reader agreement over a really corrected copy.** Tests only:
   - fingerprint (AC7);
   - document state (AC8);
   - the Payload-fields walk selects the localized quote and not the shared one;
   - `ReconcileWalk` plans a reused localized array as shared;
   - over the trace config: the fingerprint ignores `pages.sections.cta.title`, and the fields walk
     selects only the localized use of `cta`.
   - Establishes the D2 guard. · covers: R1, R4, R7 · via /sp-task · incremental
4. **End to end in apps/dev, against Blocks lab and the trace.**
   - A run into de, fr and es leaves the English shared quote byte-for-byte unchanged (AC1) and
     translates the localized quote (AC2).
   - The startup warning is captured over the real config (AC3).
   - An auto-translate save leaves the shared text unchanged (AC6).
   - The trace config (`bootTestPayload` accepts `blocks`): a run leaves the once-stored
     `pages.sections` title unchanged and translates the localized use of `cta`.
   - No `as never`: the casts at `a-value-shared-by-every-locale.int.test.ts:76,103` go; one local
     create helper gets a named signature, and the function, not the data, is cast to it once.
   - Rebuild the plugin dist first. · covers: R1, R3, R4, R5, R6 · via /sp-task · incremental
5. **Text, host-facing proposal and a green package.**
   - Replace the premise at requirements `.md:121-123` (done with this revision).
   - Propose README text for the owner to edit: what the warning means, and to use one object per
     use.
   - Run `bun run test`, `check-types`, the lint delta, the file ceilings and a real `turbo build`
     (AC11). · covers: R3 · via /sp-task · incremental
6. **(Blocked on OQ-H.)** Re-run the same idempotent correction on the paths where `onInit` is
   skipped. · covers: R1 · via /sp-task · incremental

### Open questions / unresolved

- **OQ-H.** A framing gap found at adjudication. It blocks build step 6 only.
  - Payload's HMR `reload()` does not call `onInit` (`node_modules/payload/dist/index.js:473-531`).
    A config re-imported on HMR re-runs the plugin factory (inferred from `index.js:572-579`) and so
    produces a fresh, uncorrected copy. In dev, after any config edit, the defect returns until a
    restart. `getPayload({ disableOnInit: true })` has the same hole, but Payload's scripts that pass
    it do not translate.
  - Recommended: run the step's idempotent correction, with `req.payload`, at the two choke points
    every write passes through: the endpoint sink (`PluginConfigBuilder.registerEndpoints`) and the
    runner's task handler (`wireTranslateRunner`), once per copy.
  - Alternative: accept it as dev-only, and document "restart after editing a collection".
- **OQ-P.** Raised at adjudication; non-blocking.
  - With `chain`, the host's own `config.onInit` runs before the correction, so a host `onInit` that
    calls `payload.jobs.run()` would translate over the uncorrected copy.
  - Recommended: in build step 2, chain this step as "ours first, then the existing hook". It is
    synchronous and depends on nothing the host sets up. `getPayload({ onInit })` still runs first
    and cannot be reached from config.
- ~~**Unverified (D3).** The design assumes no nesting inside a config-level block can carry the
  mismatch. Block references are deliberately not checked.~~ Withdrawn: the assumption was false;
  D3 now checks block references.
- **OQ-R** assumed: accept refusing a field at the inner level of a recursive block, where the
  inner recursion sits under a localized list while the outer use is stored once — owner to confirm.
  Translation is lost there, never data. Non-blocking.
- OQ1 assumed: warn and keep running, with no option to silence — owner to confirm.
- OQ2 assumed: read the sanitized config after init, never re-implement Payload's rule — owner to confirm.
- OQ3 assumed: path format `blocks-lab.sharedSections.quote.text`, with array element tokens dropped — owner to confirm.
- OQ4 assumed: a refusal reason of its own, `stored-once` — owner to confirm.
- OQ5 assumed: accept a one-time stale fingerprint on affected documents — owner to confirm.
- OQ6 assumed: no action; a test pins that the declaration-order case stays a target — owner to confirm.

### Accepted deviations (if any)

None.

### Rejected / grafted (for the record)

- **Spine:** max-reuse. Grafted onto it:
  - D2 from min-new-abstraction (delete `localized`, with the marker narrowed to leaves);
  - "register first, pinned by a test" from cleanest-boundaries.
- **D3 revision.** Spine: max-reuse (helper plus per-use projection). Grafted: "an unknown slug
  never throws" and "a self-referencing slug terminates" from min-new-abstraction; "the lambda
  replacement in its own preceding commit" and "a reference nested inside a reference" from
  cleanest-boundaries. Added at adjudication: the open-on-path key rule and the leaf-or-container
  correction union.
- **Clone down to the path at `onInit`** (option A, D3 revision): disqualified, because rewriting a
  parent's `blocks` is a third write to the copy and reopens D2.
- **Split `StoredOnce.wiring.ts` into a rule file and a types file** (cleanest-boundaries, D3
  revision): rejected under ST5. The file has 6 top-level functions by the ceiling test's count,
  and its types are file-local.
- **Measure and fall back to A** (cleanest-boundaries, D3 revision): dropped. A is disqualified, and
  the per-use copy is bounded by the walk it pairs with.
- **Keep `localized` and change the predicate** (max-reuse D2, cleanest-boundaries D2): disqualified
  under ST4 for the container case. The four raw row-storage readers would trust a `localized` that
  Payload contradicts.
- **Placement in `server/shared/payload/`** (min-new-abstraction D1): rejected, because a wiring is a
  module role.
- **Role folders with a `SanitizedField` edge reader** (cleanest-boundaries D1): rejected under ST1
  and the small-module convention, since the shapes coincide.
- **Bespoke paired walks** (min-new-abstraction D3, cleanest-boundaries D3): rejected under ST1,
  because they duplicate the `walkSchema` dispatch. The order heuristic and the "no cycles"
  assumption are both unsafe.
- ~~**Resolving references through `payload.config.blocks`** (max-reuse D3): dropped, because it risks
  correcting a shared projection and refusing a localized use (R6).~~ Reinstated in the D3
  revision: the per-use projection removes that risk.
- **A second "could not verify" warning** (min-new-abstraction, cleanest-boundaries): dropped as
  noise.
- **Missed-shape check:** nothing raised.

### Next

`/sp-seam-trace packages/payload-plugin-translator/docs/plans/2026-12-07-a-value-shared-by-every-locale-is-not-translated.design.md`
— the contract vector is loaded.
