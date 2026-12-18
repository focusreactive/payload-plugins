Requirements: 2026-12-07-a-value-shared-by-every-locale-is-not-translated.md

Design: 2026-12-07-a-value-shared-by-every-locale-is-not-translated.design.md (build steps 1–5 as
revised with D3; step 6 is deferred, see Decisions by the owner).

# Task — a value shared by every locale is not translated

Target: translator 1.0 (`major/translator`). Kind: defect, data loss in the source locale.

## Requirements / Task restatement

The plugin decides what to translate from a projection of the collection schemas taken in the
plugin factory, before Payload sanitizes them. Payload sanitizes field objects in place: under a
localized container it deletes the nested fields' `localized`. A second, non-localized use of the
same object then stores those fields once for every locale, while the projection still says
`localized: true`. A run writes every target locale into that single value.

A first build is in the tree (staged, not committed). It reads Payload's sanitized config in an
`onInit` step, removes `localized` from every projection node Payload stores once, marks corrected
leaves `storedOnce`, refuses them on the per-field route with the reason `stored-once`, and names
them in one startup warning. Its review found that it does not follow `blockReferences`: two shapes
still lose their source text.

- **A field constant shared through a config-level block.** A `title` object sits in config block
  `cta`, which a non-localized `pages.sections` reaches by `blockReferences: ['cta']`, and the same
  object sits in a localized group `posts.meta`. Sanitizing `posts.meta` deletes `localized` on the
  shared object, so `pages.sections.cta.title` is stored once while the projection says
  `localized: true`. Reproduced on the staged tree, 2026-12-07: no correction, no warning.
- **A Block object inside `blockReferences`,** used in a localized and a non-localized blocks field.
  Payload sanitizes it once with the context of its first use. Reproduced on the staged tree: no
  correction, no warning.

This task is the remaining work on top of the first build: walk block references on both trees (the
sanitized walk resolves slugs against Payload's sanitized `config.blocks`; the projection holds one
projection per use, so a correction to one use never reaches another), move the `storedOnce` marker
to `LeafFieldLike` only, replace the two duplicated reference resolvers with one kernel helper, and
drop the `as never` casts from the integration test.

Scope: R1–R8 of the requirements. R9–R12 stay out.

A second review of the built change found no defect in the code and four gaps in its tests: the
recursive-block case checks only that the walk ends, over a fixture that does not match what Payload
leaves behind; no test reaches a named tab; the `referencedBlocks` tests accept copies where the
cycle guard needs the same object; and AC20's filter skips the self-reference case. Those four are
closed by tests (AC28–AC31) before the commit; the code is not changed unless one of them exposes a
defect.

One refactor follows before the commit. `projectFieldsToFieldLike` still resolves block entries with
its own slug map and its own `blockReferences ?? blocks` read, while the sanitized walk resolves them
through `referencedBlocks`. The stored-once comparison pairs the two trees, so the two readings must
not drift apart without a test noticing. The projection now reads its block entries through
`referencedBlocks` as well. No behaviour changes; the existing projection and stored-once tests are
the guard.

Two more tests close the change before the commit, because overwriting the source text must not
happen in any shape, and two shapes are not yet checked. A reused container is tested only as an
array (AC16 and the "reused localized container" cases); a localized group object reused under a
localized group and at the top level is not (AC32). And the end-to-end runs cover only block shapes;
no run against a real database checks a plain field constant shared by a localized group and a top
level (AC33). Tests only: the code is not changed unless one of them exposes a defect.

## What already exists

- **Platform / Payload 3.90.1.** Payload exposes its result, not its rule. The sanitized
  `payload.config.collections[].fields` and `payload.config.blocks[].fields` are readable from
  `onInit` on. `fields/config/sanitize.js:143-150` deletes `localized` under a localized parent;
  `:211-243` sanitizes an object entry of `blocks` / `blockReferences` once (`_sanitized`) and skips
  a string entry (`:222-224`). The sanitized tree keeps `blockReferences` and an empty `blocks`
  (checked on 2026-12-07: a Block object in `blockReferences` came back as an object entry, `blocks`
  empty). A config block's field object shared with a localized container shows the deletion in
  `config.blocks` (checked: `config.blocks[0].fields[0].localized` was `undefined`).
  A named tab is not a field to sanitize: `:265-298` passes `isNamedTab && tab.localized` down as
  the parent's flag and never deletes the tab's own `localized`, so the fields under a localized
  named tab lose theirs while the tab keeps it, and Payload 3.90 never leaves a named tab
  disagreeing with the copy. Payload reads a blocks field as `blockReferences ?? blocks`
  (`utilities/traverseFields.js:19`), so an empty `blockReferences` wins over a non-empty `blocks`.
- **Installed libraries.** Nothing in Payload reports which fields lost `localized`.
- **Project.**
  - `walkSchema` with a caller-given `blocksOf` and a cycle guard keyed by block identity
    (`src/core/kernel/field-traversal/walkSchema.ts`).
  - The same reference resolver is written twice as a `blocksOf` lambda:
    `src/server/modules/row-links/RowLinks.wiring.ts:51-57` and
    `src/server/features/get-document-state/collectionPresentation.ts:82-88`.
  - `projectFieldsToFieldLike` (`src/core/kernel/field-traversal/projectFieldLike.ts`) caches one
    projection per slug per call (`projectedShared`); its callers are `schemaMapOf` and
    `embedDefinitions` in `src/plugin.ts`.
  - The first build: `src/server/modules/stored-once/` (wiring, shapes, barrel, two test files),
    the marker in `types.ts`, the refusal and its wire reason, the registration in `plugin.ts`, and
    `apps/dev/src/integration/translator/a-value-shared-by-every-locale.int.test.ts`.
  - `bootTestPayload` already accepts `blocks` (`bootTestPayload.ts:61,203`).
- **Verdict.** One new kernel helper with three callers (two existing), one change of the
  projection's sharing rule, and edits to the first build. No new walker, predicate or dependency.

## Investigation summary

- **Data flow.** `schemaMapOf` projects the host's original collections into `schemaMap`, and the
  same `Map` is handed by reference to the run, the fingerprinter, auto-translate, the document-state
  handler and the per-field route. The stored-once step corrects it in place at `onInit`. Readers go
  through `isLocalizedFieldLike` / `isTranslatableLeaf`, or read container `localized` raw
  (`ReconcileWalk.ts`, `findFieldByPath.ts`, `pathWalk.ts`, `documentTree.ts`).
- **Root cause of the remaining defect.** Both walks in `StoredOnce.wiring.ts:29,47` use
  `inlineBlocks`. On the sanitized tree a reference field has an empty `blocks`, so no key exists
  under it and nothing is compared. On the projection, every use of one slug in a collection shares
  one projected block (`projectFieldLike.ts:39-50`; checked on 2026-12-07: two uses returned the
  same object), so correcting it would also refuse a localized use (R6).
- **Where the state belongs.** The projection stays the single owner of "is this a target"; the
  correction edits it in place once per `onInit` pass.
- **Blast radius.** Every translation route and the staleness fingerprint read the corrected
  projection. The projection change also reaches `embedDefinitions` (rich-text block definitions)
  and every test that pins one shared projection per slug. `RowLinks.wiring.ts` and
  `collectionPresentation.ts` change their resolver. `LeafFieldLike` and `FieldLike` are internal
  (not exported from `src/index.ts`).
- **Risk: high.** Shared kernel code read by five readers, the defect destroys data, and the
  correction runs inside Payload's startup.

## Decisions

D1, D2, D4, D5 and D6 stand as approved for the first build, and their code is in the tree. D3 is
re-decided by the design; its parts are the work of this task.

- **D1 — read Payload's sanitized config in an `onInit` step, in the flat module
  `src/server/modules/stored-once/`.** Built. Now also reads `payload.config.blocks`.
  Lost: re-implementing Payload's rule at plugin time (drifts with two env flags and Payload 4.0).
- **D2 — correct the projection in place: delete `localized` on every mismatched node, containers
  included; mark corrected leaves `storedOnce`.** Built. Lost: keeping `localized` and teaching the
  predicate a marker (the four raw container readers would keep planning per-locale rows).
- **D3 (re-decided) — pair the two trees per use by `walkSchema` path keys, with block references
  resolved on both.**
  - The sanitized walk uses `blocksOf: referencedBlocks(payload.config.blocks ?? [])`: a string
    slug resolves to its sanitized block, an object entry is read as it is, an unknown slug is
    skipped without throwing. A node is per-locale when its parent key is, or when
    `isLocalizedFieldLike` holds on the node itself; an element inherits from its list.
  - `projectFieldLike` drops the per-collection `projectedShared` cache. Its map holds only blocks
    open on the current path, keyed by the identity of the block `referencedBlocks` resolves (a
    string entry resolves to its config block, an object entry is itself, so an inline block is
    never keyed by its slug); every other encounter gets a fresh projection. The projection then cuts a block revisit exactly
    where `walkSchema` cuts the sanitized walk, so path keys coincide, through A→B→A as well.
  - The copy is walked with `inlineBlocks`, which now reaches every reference use.
  - Corrections are applied after the walk. A correction is a union of a leaf (from
    `classifyField(...)` of kind `leaf`, typed `LeafFieldLike`) and a container, so the marker is
    written without a cast.
  - Lost: (A) keeping the shared projection and cloning the affected use down to the corrected node
    at `onInit` — a third, structural write to the copy that reopens D2; (B) keeping references
    undescended — breaks R1 on both reproduced shapes.
- **`storedOnce` lives on `LeafFieldLike` only.** `FieldLike` loses it. A container never carries
  it (a container answers `not-translatable`, so the marker would have no reader). Lost: the first
  build's marker on `FieldLike`, picked into `LeafFieldLike` — it admits a container state nothing
  writes.
- **`referencedBlocks(blocks)` in `src/core/kernel/field-traversal/referencedBlocks.ts`,** exported
  from the folder's `index.ts`, generic over the caller's field type. It reads
  `blockReferences ?? blocks`, resolves a slug, skips an unknown slug, passes an object through. It
  replaces the lambdas in `RowLinks.wiring.ts` and `collectionPresentation.ts`. Lost: a third copy
  of the lambda in the stored-once module.
- **The projection resolves block entries through `referencedBlocks` too** (owner decision,
  2026-12-07). In `projectFieldLike.ts` the `FieldProjection` class drops its own slug map
  (`definitions`), its `blockReferences ?? blocks` read and the slug branch of `block()`; it builds
  `referencedBlocks(sharedBlocks)` once per call and maps each resolved block through `block()`.
  The presence check `if (field.blockReferences || field.blocks)` stays, so a field with neither
  list still gets no `blocks`. `block()` takes a resolved block only: no slug branch, no `undefined`
  result. The open-path cycle guard keeps working because `referencedBlocks` hands back the very
  object it was given or resolved (AC30). Four callers, three of them existing. Lost: keeping the
  projection's own resolver — the two sides of the stored-once comparison would then read blocks by
  two copies of one rule that can drift silently. Pure refactor: no public signature, output or side
  effect changes; no new test is written, and the existing projection and stored-once tests (AC20–
  AC23, AC28, AC30) must stay green before and after.
- **One commit, the helper included.** The design suggests the helper as its own commit before the
  fix. This change lands as one commit: the refactor is small, behaviour-preserving, and proven by
  the `RowLinks` and `collectionPresentation` suites, which stay green. The files are separable
  except `field-traversal/index.ts`, so the commit can still be split by hand at commit time. Lost:
  two commits, which this delivery does not make.
- **The integration test drops `as never`.** The two casts at
  `a-value-shared-by-every-locale.int.test.ts:76,103` go; one local create helper gets a named
  signature, and the function, not the data, is cast to it once.
- **The earlier "block references are left untouched" case stays as a negative, with the reason
  changed.** Two uses that both reference a config block by slug, with no field object shared
  elsewhere, carry no mismatch: Payload sanitizes the config block alone and skips string entries
  (`sanitize.js:222-224`). Once references are walked the case checks something; it passes because
  the trees agree, not because they are skipped. The inversion the design names lands on the new
  Block-object-in-`blockReferences` case (AC22). See Open questions.
- **D4** — the per-field route answers `stored-once`, a warning, after `excluded` and before
  `not-localized`. Built.
- **D5** — one `payload.logger.warn` per pass, only when something was corrected, sorted paths,
  block element tokens as the slug, array element tokens dropped. Built; reference uses print the
  same way (`pages.sections.cta.title`).
- **D6** — fail-open, idempotent, registered before the modules' `setup` loop, its hook runs before
  the hook it wraps. Built.
- **The second review's test gaps are closed by tests only (AC28–AC31).** The code stays as built.
  Each new case that is the only guard of its behaviour is proven with one mutation of the code it
  guards, reverted after; a defect a new case exposes is fixed within D1–D6 and recorded under
  Found while building. The tab-correction case is written over a hand-built sanitized tree,
  because Payload 3.90 never produces that shape (see What already exists) and the branch must still
  be driven. Lost: leaving the tab branches unchecked as "unreachable today" — Payload 4.0 changes
  this sanitize step, and the branch would then run untested.
- **The last two test gaps are closed by tests only (AC32, AC33).** No production file changes.
  AC32 sits in the wiring test beside the reused array, over Payload's `sanitizeConfig`, with one
  `seo` group object (`localized: true`, holding a localized `title`). AC33 joins the existing
  integration file and its single boot (a second boot in one file fails, see Found while building)
  as two new collections: `articles`, whose localized group `meta` holds the shared `title` object,
  and `banners`, which holds the same object at the top level beside a localized `summary` of its
  own. The `summary` proves the `banners` run did translate something, so the unchanged `title`
  cannot pass merely because no run happened. Each case that is the only guard of its behaviour is
  proven with one mutation of the code it guards, reverted after. Lost: a `banners` collection
  holding only the shared `title` — its run would have nothing to translate, and the test could not
  tell a correct refusal from a run that never started.
- **Design build step 6** — deferred (owner decision, see below).
- **The leaf node carries its leaf type; the stored-once step classifies once (readability, no
  behaviour change).** Three parts, in two files:
  - In `walkSchema.ts` the `leaf` variant of `SchemaNode` gains `leaf: LeafFieldLike`, filled at
    the leaf visit from the `classifyField` result the sweep already holds (`structure.field`, the
    same object as `field`). No cast is added anywhere.
  - In `StoredOnce.wiring.ts`, `disagreements` stops calling `classifyField`: a leaf node yields a
    leaf correction with `declared: node.leaf`; every other node yields a container correction.
    D3's reason for the union (write the marker without a cast) holds unchanged: the leaf is typed
    `LeafFieldLike` by the walk instead of by a second classification.
  - The local type `StoredPerLocale` becomes `StoredByPath`, so it no longer differs from the
    function `storedPerLocale` by case only.
  - Lost: (A) keeping the second `classifyField` call — the step classifies every node twice, and a
    reader has to see that both calls agree; (B) narrowing `node.field` to a leaf with a guard or a
    cast in the step — a cast is ruled out, and a guard repeats the kernel's own leaf rule.
  - Pure refactor: no public signature, output or side effect changes (`SchemaNode` is not exported
    from `src/index.ts`; its other readers ignore the new key). No red step; the existing suite is
    the guard and stays green before and after. The write relies on `leaf` being the very object
    in the copy: that is guarded by the existing stored-once cases that read `storedOnce` and the
    missing `localized` off the copy (AC21's "trace", AC28, AC32). A kernel test is added only if
    the mutation in AC37 leaves those cases green.
  - Out of scope, for a later investigation: the "stored per locale" rule repeated in
    `RowLinks.wiring.ts`, a shared path-key helper, a `declaredBy(node)` helper.
- **README** — the host-visible text is proposed below for the owner to place; the README is not
  edited by this change.

**Placement.** `src/core/kernel/field-traversal/{referencedBlocks.ts, index.ts, projectFieldLike.ts,
types.ts}`; tests beside them (`__tests__/referencedBlocks.test.ts`,
`projectFieldLike.blockReferences.test.ts`, `__tests__/fieldLike.types.test.ts`);
`src/core/kernel/field-traversal/walkSchema.ts` (the leaf node's `leaf`);
`src/server/modules/stored-once/{StoredOnce.wiring.ts, StoredOnce.shapes.ts}` and its two test
files; `RowLinks.wiring.ts`; `collectionPresentation.ts`; the apps/dev integration file.
`StoredOnce.wiring.ts` has 6 top-level functions by the ceiling test's count, so the change needs
no split; `correctStoredOnce.ts` beside it only if the ceilings demand it.

**New surface.** `referencedBlocks` (four callers: the stored-once walk, `RowLinks.wiring.ts`,
`collectionPresentation.ts`, `projectFieldLike.ts`). `StoredOnce.shapes.ts` gains
`blocks?: readonly BlockLike[]` under `config`. No new export from `src/index.ts`.

**Shape check — fired twice.**

- *The optional marker.* Settled in the first build (`storedOnce?: true` beside `localized`, not a
  `localized: boolean | "stored-once"` union, which any truthy read would re-select). This task
  narrows where it sits: on `LeafFieldLike` only, which removes the one state nothing produces (a
  container with the marker).
- *A new exported function's signature.* `referencedBlocks(blocks)` returning a `blocksOf` versus
  `referencedBlocks(field, blocks)` called inside each lambda: the curried form lets each caller
  pass it as `blocksOf` directly and builds the slug index once per walk; the two-argument form
  keeps a lambda at every caller and rebuilds the lookup per field. Curried chosen.

**Written contract.** Yes, three units owe callers what their signatures cannot say:

- `referencedBlocks` — an unknown slug yields nothing and never throws; an object entry is returned
  as the same object (identity matters to `walkSchema`'s cycle guard and to the projection's
  open-path guard).
- `projectFieldsToFieldLike` — every use gets its own projection except a revisit of a block open on
  the current path, which returns that open projection; it terminates on any cycle, inline or by
  reference.
- the stored-once step — as before (runs first, never throws, idempotent, leaves the projection
  unchanged when nothing disagrees), now over references too.
- `walkSchema`'s leaf node — `leaf` is the same object as `field`, never a copy; a caller that
  writes through `leaf` writes into the walked tree.

Their tests are written from these contracts against a stub before the code.

**Escalate.** No — the revised design covers this task.

## Acceptance Criteria

`WT` = `packages/payload-plugin-translator`; `DEV` = `apps/dev`. Integration runs need a fresh
plugin build (`bunx turbo run build --filter=@focus-reactive/payload-plugin-translator`) first.
AC1–AC17 belong to the first build and must stay true; AC15 is restated. AC18 onward are new.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R2, R4 | One `quote` Block object in a localized and a non-localized blocks field; translated into de, fr and es, the English shared quote is byte-for-byte unchanged and no locale reads a prefixed value. | In `DEV`: `DB_ADAPTER=sqlite bunx vitest run -c vitest.integration.config.ts src/integration/translator/a-value-shared-by-every-locale.int.test.ts -t "shared quote byte for byte"` | exit 0, the case runs |
| AC2 | R4, R6 | In the same run the localized quote reads the translated value in each of de, fr and es. | same file, `-t "translates the localized quote"` | exit 0, the case runs |
| AC3 | R3 | Over the Blocks-lab-shaped config sanitized by Payload's `sanitizeConfig`, exactly one warning names exactly `blocks-lab.sharedSections.feature.title`, `…feature.text`, `…feature.points.text`, `…quote.text`, and no `localizedSections` path. | In `WT`: `bunx vitest run src/server/modules/stored-once/__tests__/StoredOnce.wiring.test.ts -t "blocks lab"` | exit 0, the cases run |
| AC4 | R5 | A Block object in a localized blocks field of collection A and a non-localized one of B: B's leaves lose `localized` and are named; A's keep it. | wiring file, `-t "across collections"` | exit 0, the cases run |
| AC5 | R1, R7 | The per-field route on a corrected leaf answers `noop`, warning, reason `stored-once`, a message without "not marked localized", and translates nothing. | In `WT`: `bunx vitest run src/server/features/translate-field/__tests__/resolveFieldSubtree.test.ts src/server/features/translate-field/__tests__/handler.test.ts -t "stored once"` | exit 0, the cases run |
| AC6 | R1, R7 | A source save of an auto-translated collection with the shared-quote shape leaves the English shared quote unchanged after the triggered run. | `DEV` file of AC1, `-t "auto-translate"` | exit 0, the case runs |
| AC7 | R7 | Over a projection corrected by the real step, editing the shared quote leaves the source fingerprint unchanged; editing the localized quote changes it. | In `WT`: `bunx vitest run src/server/modules/stored-once/__tests__/readersAgree.test.ts -t "fingerprint"` | exit 0, the case runs |
| AC8 | R7 | Over the same projection, the document-state tree and the document walk hold the localized quote and not the shared one. | same file, `-t "document state"`, `-t "document walk"` | exit 0, the cases run |
| AC9 | R8 | A plain `text` object inside a localized group of A and at top level of B loses `localized` in B and is named; it keeps it in A. | wiring file, `-t "plain field"` | exit 0, the cases run |
| AC10 | R2, R3 | Negative: a config with no mismatch gives no warning and a projection deep-equal to the one before the step. | wiring file, `-t "no mismatch"` | exit 0, the cases run |
| AC11 | R1–R8 | The package stays green: all tests (file ceilings and types-file tests included), types, lint with no new error and no warning on a changed line, and the real build. | In `WT`: `bun run test`; `bun run check-types`; `bun run lint`; repo root: `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` | each exits 0; lint 0 errors and no warning on a changed line |
| AC12 | R2 | With `PAYLOAD_DO_NOT_SANITIZE_LOCALIZED_PROPERTY=true` while Payload sanitizes the Blocks-lab-shaped config, the step corrects and warns nothing. | wiring file, `-t "keeps nested localized"` | exit 0, the cases run |
| AC13 | R1, R3 | The step runs before the host's `onInit` and before a later-chained step; a second pass warns and changes nothing; a throw is logged with `logger.error` and `onInit` resolves. | wiring file, `-t "runs first"`, `-t "second pass"`, `-t "fails open"` | exit 0, the cases run |
| AC14 | R6 | Declaration order reversed: the field keeps `localized: true` in both uses and nothing is named. | wiring file, `-t "declared first"` | exit 0, the cases run |
| AC15 | R2, R6 | (restated twice) Two uses that reference one config block by slug, with no field object shared elsewhere, leave the projection as it was and warn nothing, now with references walked. The self-containing inline Block moved to AC28. | wiring file, `-t "block references"` | exit 0, the cases run |
| AC16 | R7, R8 | A localized array object reused under a localized group and at top level of another collection: after correction the reconcile walk plans the top-level use as shared rows. | `readersAgree.test.ts`, `-t "reused list"` | exit 0, the case runs |
| AC17 | R3 | The host-facing README text is proposed in this file. | In `WT`: `grep -n "^## Proposed README text" docs/plans/2026-12-07-a-value-shared-by-every-locale-is-not-translated.task.md` | one match |
| AC18 | R4, R5 | `referencedBlocks` resolves a slug, skips an unknown slug without throwing, returns an object entry as the same object, and prefers `blockReferences` over `blocks`. | In `WT`: `bunx vitest run src/core/kernel/field-traversal/__tests__/referencedBlocks.test.ts` | exit 0, four or more cases run |
| AC19 | R4, R5 | (extended) No hand-written reference resolver is left: `RowLinks.wiring.ts` and `collectionPresentation.ts` pass `referencedBlocks(...)` as `blocksOf`, `projectFieldLike.ts` resolves its block entries through `referencedBlocks` with no slug map, `blockReferences ??` read or string branch of its own, and the suites that read these stay green. | In `WT`: `grep -rn "blocksOf: (field)" src --include='*.ts'`; `grep -n "Map<BlockSlug\|blockReferences ??\|typeof entry" src/core/kernel/field-traversal/projectFieldLike.ts`; `grep -c "referencedBlocks" src/core/kernel/field-traversal/projectFieldLike.ts`; `bunx vitest run src/server/modules/row-links src/server/features/get-document-state src/core/kernel/field-traversal src/server/modules/stored-once` | both first greps: no match; the count is 2 or more (import and call); vitest exit 0 |
| AC20 | R4, R6 | The projection gives one projection per use: two uses of one slug are distinct objects; a self-referencing block and A→B→A return the open ancestor; an inline `X` holding the string `'X'` resolves to the definition; an inline Block that holds itself terminates; on a diamond fixture the projected node count equals the nodes `walkSchema` visits. | In `WT`: `bunx vitest run src/core/kernel/field-traversal/projectFieldLike.blockReferences.test.ts -t "per use"` | exit 0, the cases run |
| AC21 | R1, R2, R3, R5 | The reproduced trace over Payload's `sanitizeConfig`: `pages.sections.cta.title` loses `localized`, is marked `storedOnce` and is named in the warning; `posts.meta.title` keeps `localized`; a localized `pages.localizedSections` with `blockReferences: ['cta']` keeps `localized` on its `cta.title`. | wiring file, `-t "trace"` | exit 0, the cases run |
| AC22 | R2, R4, R6 | A Block object inside `blockReferences`, used first in a localized and then in a non-localized blocks field: the shared use's leaf loses `localized` and is named; the localized use's keeps it. | wiring file, `-t "object in block references"` | exit 0, the cases run |
| AC23 | R2, R8 | A reference nested inside a referenced block is paired (its mismatched leaf is corrected and named); a block that references itself by slug terminates; an unknown slug and a missing `config.blocks` produce no throw and no claim. | wiring file, `-t "nested reference"`, `-t "references itself"`, `-t "unknown slug"` | exit 0, the cases run |
| AC24 | R1, R7 | Over the trace config corrected by the real step: editing `pages.sections.cta.title` leaves the fingerprint unchanged, and the document walk selects only the localized use of `cta`. | `readersAgree.test.ts`, `-t "trace"` | exit 0, the cases run |
| AC25 | R1, R5, R6 | End to end over a config shaped like the trace (`bootTestPayload` with `blocks`): one `title` object in config block `cta` and in the localized group `posts.meta`; `ctas.sections` references `cta` without `localized`, `landing.localizedSections` with it. A run into de and fr leaves the English `ctas` `cta` title byte-for-byte unchanged in every locale and translates the `landing` use. The two uses sit in two collections because Payload 3.90's SQLite adapter cannot store one config block under a localized and a non-localized blocks field of the same collection; the same-collection shape is covered by AC21 and AC24. | `DEV` file of AC1, `-t "config block"` | exit 0, the cases run |
| AC26 | — | The integration test carries no `as never`. | In `DEV`: `grep -c "as never" src/integration/translator/a-value-shared-by-every-locale.int.test.ts` | prints 0 |
| AC27 | R2, R7 | `storedOnce` is declared on `LeafFieldLike` only: assigning it on a `FieldLike` literal is a type error, on a `LeafFieldLike` it is accepted. | `@ts-expect-error` and a positive line in `src/core/kernel/field-traversal/__tests__/fieldLike.types.test.ts`, checked by `bun run check-types` in `WT` | exit 0 |
| AC28 | R2, R6, R8 | A recursive inline Block — `nest`, holding a localized `text` and a `children` blocks field that holds `nest` — used under a localized and a non-localized blocks field of `pages`. The sanitized tree is built by hand as Payload leaves it (Payload 3.90 cannot sanitize this shape): the one `nest` object, its `text` without `localized`. The copy is `projectFieldsToFieldLike` of the declared fields, taken before that deletion. `onInit` resolves; `pages.sharedSections.nest.text` loses `localized`, is marked `storedOnce`, and the warning names exactly it; `pages.localizedSections.nest.text` keeps `localized` and has no marker. This replaces the fixture whose source `text` was never localized while its copy said it was. | wiring file, `-t "holds itself"` | exit 0, four or more cases run; no fixture in the file declares `localized` in the copy on a field its source never declared localized |
| AC29 | R2, R6, R8 | Named tabs, over Payload's `sanitizeConfig` unless said otherwise. (a) One non-localized named tab object `seo` holding a localized `title`, in a tabs field inside the localized group `a.meta` and at the top level of `b`: `b.seo.title` loses `localized`, is marked `storedOnce`, and the warning names exactly it; `a.meta.seo.title` keeps `localized`. (b) One localized named tab object `meta` holding a localized `summary`, inside a localized group of `a` and at the top level of `b`: Payload keeps the tab's `localized` and deletes `summary`'s; the copy keeps `localized` on `b`'s tab and `summary`, and nothing is warned or logged as an error. (c) Over a hand-built sanitized tree, a shape Payload 3.90 does not produce: a top-level named tab `seo` declared `localized` in the copy and not in the sanitized tree loses `localized` in the copy, gets no `storedOnce`, and the warning names exactly `d.seo`. (d) A block `card` holding an unnamed tab, inside it a row, inside that a collapsible holding a localized `title`, used under a localized and a non-localized blocks field: the warning names exactly `pages.sharedSections.card.title`, and the localized use keeps `localized`. | wiring file, `-t "named tab"`, `-t "transparent"` | exit 0, the cases of (a)–(d) run |
| AC30 | R4, R5 | `referencedBlocks` never hands back a copy: every assertion on a returned block uses `toBe` (resolved slug, object entry, `blockReferences` preferred, `blocks` read, unknown slug skipped); one object listed both in the config blocks and as an object entry of `blockReferences`, next to its own slug, comes back as that same object for both entries; `blockReferences: []` beside a non-empty `blocks` yields nothing. | In `WT`: `bunx vitest run src/core/kernel/field-traversal/__tests__/referencedBlocks.test.ts`; `grep -n "toEqual" src/core/kernel/field-traversal/__tests__/referencedBlocks.test.ts` | exit 0, eight or more cases run; every `toEqual` match compares with `[]` |
| AC31 | R4, R6 | AC20's filter runs the case of a block that references itself by slug. | In `WT`: `bunx vitest run src/core/kernel/field-traversal/projectFieldLike.blockReferences.test.ts -t "per use" --reporter=verbose` | exit 0; the self-reference case is listed as passed; six or more cases run |
| AC32 | R2, R6, R8 | One `seo` group object, `localized: true`, holding `{ name: 'title', type: 'text', localized: true }`, used inside the localized group `first.box` and at the top level of `second`, over Payload's `sanitizeConfig`: in the copy `second.seo` loses `localized` and has no `storedOnce`; `second.seo.title` loses `localized` and is marked `storedOnce`; the one warning names exactly `second.seo` and `second.seo.title`; `first.box.seo` and `first.box.seo.title` keep `localized` and have no marker. | In `WT`: `bunx vitest run src/server/modules/stored-once/__tests__/StoredOnce.wiring.test.ts -t "reused group"` | exit 0, four or more cases run |
| AC33 | R1, R4, R6, R8 | End to end over a real database (sqlite), a non-block shape: one field constant `title = { name: 'title', type: 'text', localized: true }` inside the localized group `articles.meta` and at the top level of `banners`, beside a localized `summary` of `banners`' own. After the `banners` and `articles` documents are translated into de, fr and es: the `banners` `title` reads the English source text byte for byte in en, de, fr and es, and no locale reads a prefixed value; `banners.summary` reads the translated value in each target; `articles.meta.title` reads the translated value in each target. | `DEV` file of AC1, `-t "plain field"` | exit 0, three or more cases run |
| AC34 | — | `walkSchema`'s leaf node declares `leaf: LeafFieldLike`, and neither `walkSchema.ts` nor `StoredOnce.wiring.ts` holds a cast. | In `WT`: `grep -c "leaf: LeafFieldLike" src/core/kernel/field-traversal/walkSchema.ts`; `grep -nE '\bas ([A-Z]\|never\b\|unknown\b\|const\b\|\{)' src/core/kernel/field-traversal/walkSchema.ts src/server/modules/stored-once/StoredOnce.wiring.ts`; `bun run check-types` | count 1 or more; the second grep finds nothing; check-types exit 0 |
| AC35 | — | The stored-once step classifies no field itself: `disagreements` takes the leaf correction from `node.leaf`. | In `WT`: `grep -c "classifyField" src/server/modules/stored-once/StoredOnce.wiring.ts`; `grep -c "declared: node.leaf" src/server/modules/stored-once/StoredOnce.wiring.ts` | prints 0; prints 1 |
| AC36 | — | No local type differs from a function name by case only: `StoredPerLocale` is gone, `StoredByPath` holds the map, the function `storedPerLocale` stays. | In `WT`: `grep -c "StoredPerLocale" …/StoredOnce.wiring.ts`; `grep -c "StoredByPath" …/StoredOnce.wiring.ts`; `grep -c "function storedPerLocale" …/StoredOnce.wiring.ts` (`…` = `src/server/modules/stored-once`) | 0; 1 or more; 1 |
| AC37 | R1, R2, R7 | Behaviour unchanged, and the identity of `leaf` is guarded: the scoped suites pass with the same count as before the change; filling `leaf` with a copy (`{ ...structure.field }`) at the leaf visit turns at least one stored-once case red (reverted after); if it does not, a kernel case asserting `node.leaf` is `node.field` (`toBe`) is added and shown red under that mutation. | In `WT`: `bunx vitest run src/core/kernel/field-traversal src/server/modules/stored-once src/server/modules/row-links src/server/features/get-document-state src/server/features/_lib`; the mutation run of the same command | exit 0 with 25 files and 362 tests or more; under the mutation, exit non-zero |

## Pre-flight

Run against the current staged tree (the first build) on 2026-12-07.

- AC1, AC2, AC6 — the integration file on a fresh build, sqlite: 3 passed · invariant (passes now).
- AC3, AC4, AC5, AC7–AC10, AC12–AC14, AC16 — inside `bun run test`: green · invariant.
- AC11 — `bun run test`: 313 files passed, 1 skipped, 3880 tests passed; `bun run check-types`: exit
  0; `bun run lint`: 189 warnings, 0 errors; plugin build: 1 successful · invariant.
- AC15 — passes now, but only because references are not walked · invariant; it starts checking
  something once AC21 lands, and must stay green for the right reason (`sanitize.js:222-224`).
- AC17 — the section exists · invariant.
- AC18 — the test file and `referencedBlocks.ts` do not exist · change.
- AC19 — `grep -rn "blocksOf: (field)"` finds 2 (`collectionPresentation.ts:82`,
  `RowLinks.wiring.ts:51`) · change.
- AC20 — a temporary check: two uses of `'hero'` returned the same projected object
  (`SAME projection = true`), and an inline Block that holds itself overflows the stack in
  `projectFieldsToFieldLike` (recorded in the first build) · change.
- AC21 — a temporary test over `sanitizeConfig` with the trace config: the sanitized
  `config.blocks` `cta.title` has no `localized`, the copy's `pages.sections.cta.title` has
  `localized: true`, and the step warned 0 times · change (red for the right reason). Removed after.
- AC22 — the same temporary test with a Block object in `blockReferences` of a localized then a
  non-localized field: warned 0 times · change (red for the right reason). Removed after.
- AC23 — new cases. The nested reference is not paired today (same root cause as AC21) · change;
  the self-reference and unknown-slug cases pass today only because references are not walked ·
  change (new cases; they guard the walk this task adds).
- AC24 — the cases do not exist; the fingerprint includes the trace title today because the copy
  keeps `localized: true` (AC21's red) · change.
- AC25 — the case does not exist; same root cause as AC21 · change (written red against the
  current build first).
- AC26 — prints 2 (lines 76 and 103) · change.
- AC27 — `FieldLike` declares `storedOnce` (`types.ts:47`), so the `@ts-expect-error` line would be
  unused and fail the type check · change.

Added after the second review, run against the staged second build on 2026-12-07. The scenarios
of AC28 and AC29 were run once in a temporary test file (removed after) to learn whether the new
cases would pass on the current code:

- AC28 — the "holds itself" cases exist and pass, but assert only that the walk ends, over a copy
  that declares `localized` on a `text` its source never declared · change. Probe with the fixture
  restated: one warning naming exactly `pages.sharedSections.nest.text`; that leaf has `storedOnce`
  and no `localized`; the localized use keeps `localized`; no error. The new cases will pass on the
  current code.
- AC29 — no case matches "named tab" or "transparent" · change. Probe: (a) warned exactly
  `b.seo.title`, marked, `a`'s kept; (b) nothing warned, `b`'s tab and `summary` kept `localized`;
  (c) warned exactly `d.seo`, the tab lost `localized` and has no marker; (d) warned exactly
  `pages.sharedSections.card.title`. No error in any.
- AC30 — 6 cases; 3 compare returned blocks with `toEqual` (unknown slug, precedence, `blocks`
  read); no same-object case and no empty-`blockReferences` case · change. The current helper keeps
  `[]` (`??`), so the new case passes on the current code.
- AC31 — `-t "per use"` runs 5 and skips "projects a block that references itself without
  recursing forever" · change.

Added for the projection refactor, run against the staged third build on 2026-12-07:

- AC19 (extension) — `grep -n "Map<BlockSlug\|blockReferences ??\|typeof entry"` on
  `projectFieldLike.ts` finds 3 (`:4` the `definitions` map, `:17` the list read, `:35` the slug
  branch); `grep -c "referencedBlocks"` prints 0 · change. The first part stays met: `grep -rn
  "blocksOf: (field)"` finds nothing · invariant.
- AC20–AC23, AC28, AC30 — `bunx vitest run src/core/kernel/field-traversal
  src/server/modules/stored-once`: 12 files, 250 tests passed · invariant (the guard of the
  refactor; must be green before and after).

Added for the last two tests, run against the staged fourth build on 2026-12-07. Each scenario was
run once in a temporary test file (removed after) to learn whether the new cases would pass on the
current code:

- AC32 — no case matches "reused group" · change. Probe over `sanitizeConfig`: Payload deleted
  `localized` on both the shared `seo` and its `title`; in the copy `second.seo` has no `localized`
  and no marker, `second.seo.title` has `storedOnce` and no `localized`; `first.box.seo` and its
  `title` keep `localized`; one warning naming exactly `second.seo, second.seo.title`; no error. The
  new cases will pass on the current code.
- AC33 — no case matches "plain field" in the integration file · change. Probe on a fresh plugin
  build, sqlite, the two collections booted alone: the startup warning named exactly
  `banners.title`; every enqueue answered 200; `banners.title` read `Shared.` in en, de, fr and es;
  `banners.summary` read `de:Sum.`, `fr:Sum.`, `es:Sum.`; `articles.meta.title` read `de:Own.`,
  `fr:Own.`, `es:Own.`. The new cases will pass on the current code.

Added for the readability change, run against the staged tree with the owner's working copy of
`StoredOnce.wiring.ts` on 2026-12-07:

- AC34 — `grep -c "leaf: LeafFieldLike"` on `walkSchema.ts` prints 0 · change. The cast grep finds
  nothing in either file · invariant (must stay so); for contrast it finds the existing
  `field as LeafField` in `kernel.ts:41`, so the pattern does catch a cast.
- AC35 — `grep -c "classifyField"` prints 2 (the import and the call at `:62`); `grep -c "declared:
  node.leaf"` prints 0 · change.
- AC36 — `StoredPerLocale` 4, `StoredByPath` 0, `function storedPerLocale` 1 · change (the last is
  invariant).
- AC37 — the scoped command: 25 files, 362 tests passed · invariant. The mutation half runs after
  the change.

## Risk notes

- **High risk.** Tests come first, from the written contracts, against stubs; review takes three
  angles.
- **The projection change reaches every reader.** Tests that pin one shared projection per slug
  change; `embedDefinitions` also gets per-use projections. A block that references itself still
  gets the open projection back (`projectFieldLike.blockReferences.test.ts:56`).
- **Copy size.** Each collection's copy grows by its repeated uses of a block; a diamond block graph
  grows as every schema walk over it already does (AC20 pins the bound to `walkSchema`'s visits).
- **Recursive blocks (OQ-R).** Where the copy cuts a recursive block at its back-edge while storage
  goes deeper, the inner level shares the outer projection. The only possible error is refusing a
  field at the inner level, never writing into a value stored once.
- **The walk commits to `walkSchema`'s path-key format** on both trees.
- **Fingerprints recorded before the fix** include the shared-stored text; affected documents read
  stale once (accepted, 1.0 is unreleased).
- **Paths that skip `onInit`.** HMR `reload()` and `getPayload({ disableOnInit: true })` leave an
  uncorrected copy; in development the defect returns after a config edit until restart. Deferred.
- **`getPayload({ onInit })`** passed by a caller runs before config-level hooks.
- **A host with no `localization`.** Payload deletes every `localized`; the warning would be long
  rather than wrong. The plugin requires localization today.
- **Rows already overwritten** by past runs are not repaired (R9).
- **Lazy memo.** `collectionsThatCanHoldText` caches on first call, at request time, after `onInit`.

## Proposed README text

For the owner to place and edit, near the field-selection section:

> **A field marked `localized` that Payload stores once.** When the same block or field object is
> used both under a localized field and somewhere that is not localized — inline, through
> `blockReferences`, or inside a block in `config.blocks` — Payload sanitizes the object once: inside
> the localized use its fields lose their own `localized` flag, and the other use then stores them
> once for every locale. The translator does not translate such a field — writing a translation
> there would replace the text in every locale — and names each one in a warning when the server
> starts. To translate it, give each use its own object (for example, a function that returns a
> fresh block or field). In development, restart the server after editing a collection: a hot reload
> skips the startup check.

## Open questions

- [non-blocking] OQ-E — accept AC25 in its two-collection form. Payload 3.90's SQLite adapter fails
  to store a config block used by a localized and a non-localized blocks field of one collection
  (`NOT NULL constraint failed: <collection>_blocks_cta_2._locale`), so the end-to-end run puts the
  two uses in two collections; the same-collection shape is checked over `sanitizeConfig` (AC21,
  AC24). Recommended: yes.
- [non-blocking] OQ-F — accept that a block graph whose blocks all reference each other grows the
  copy with every path, as every `walkSchema` pass over it already does. Measured with 8 such
  blocks: 328,801 schema nodes, the existing config-time walk 88 ms, the projection 69 ms; each
  further block multiplies both. Recommended: yes, as AC20 already pins the copy to the walk's
  visits; bounding both is a separate change.

- [non-blocking] OQ-L — name the leaf node's typed key for what it is. `leaf: LeafFieldLike` sits
  beside `field: F` and is the same object, and the stored-once write depends on that; nothing in
  the type says so (only AC37's mutation guards it). A name such as `asLeaf` would say it. Not done
  here, because the approved decision and AC34–AC35 name the key `leaf`. Recommended: keep `leaf`
  for this commit; rename in a later change if wanted.

## Found while building

First build:

- `isTranslatableField` narrowed a leaf to Payload's field type and dropped the `storedOnce` marker;
  the guard now keeps the caller's own field type (`field is F & TranslatableField`).
- `src/plugin.ts` sat at the 80-statement ceiling; `provenanceSection` became a single return so the
  registration fits without listing the file as an exception.
- Payload 3.90.1 cannot sanitize an inline Block that holds itself (stack overflow), and neither
  could `projectFieldsToFieldLike`; the step's termination case is checked over hand-built trees.
- The startup warning was seen on a real boot in `apps/dev`, naming
  `docs.sharedSections.quote.text, quotes.sharedSections.quote.text`.
- Not covered by a check: a corrected named tab (treated as a container), and a managed collection
  missing from the sanitized config (skipped, per D6). The named tab is now covered by AC29; Payload
  3.90 never deletes a named tab's own `localized`, so that correction is checked over a hand-built
  tree.
- Review: fields reached through `blockReferences` still lost their source text, in two shapes (a
  field constant shared through a config block, and a Block object inside `blockReferences`). D3
  was re-decided on that basis.

Second build:

- Payload 3.90's SQLite adapter cannot store a config block referenced by a localized and a
  non-localized blocks field of the same collection; AC25 was restated to two collections (OQ-E).
- Booting `bootTestPayload` twice in one integration file failed inside drizzle on the second boot;
  the integration file boots once for both of its suites.
- A fully cross-referencing block graph makes the copy grow with every path, as the schema walk
  already does (OQ-F).
- The comment pass shortened the `projectFieldsToFieldLike` and `LeafFieldLike` docblocks, removed
  unused-binding guards from `fieldLike.types.test.ts`, and renamed the trace fixture to
  `titleSharedByBlockAndLocalizedGroup`.

Third build (tests only, AC28–AC31):

- No new case exposed a defect; the code is unchanged.
- The hand-built setup the "unknown slug", "holds itself" and tab-correction cases share became one
  test helper.

Fourth build (projection reads blocks through `referencedBlocks`):

- The refactor changed no output: the projection and stored-once suites stayed green, and both
  guards were shown to bite (dropping the presence check, or copying a resolved block, turns them
  red).
- The presence check repeats which two keys hold blocks; it stays, as decided, so a field without a
  list gets no `blocks`.

Fifth build (tests only, AC32–AC33):

- No new case exposed a defect; no production file changed.
- The reused group cases and the plain-field run were each shown to bite: keeping `localized` on a
  corrected container, marking a container `storedOnce`, ignoring an inherited per-locale parent, or
  leaving a corrected leaf unmarked turns a "reused group" case red; skipping the startup correction
  turns the plain-field source check red, with the English `banners.title` read as
  `es:fr:de:<source>`.
- The plain-field run depends on declaration order: `articles` is declared before `banners`, so
  Payload sanitizes the shared `title` under the localized group first (the AC14 case).

Sixth build (the leaf node carries its leaf type, AC34–AC37):

- A pure refactor: the scoped suites stayed at 25 files and 362 tests before and after. Filling
  `leaf` with a copy turned 20 stored-once cases red, so no kernel case was added.
- The comment pass renamed `leaf` to `asLeaf` to show that it is the same object as `field`; the
  rename was reverted because the approved decision names the key `leaf` (OQ-L).

## Decisions by the owner

- 2026-12-07 — decided by the owner with the first build, and kept: D1, D2, D4–D6 and the answers to OQ1 (warn and keep
  running, no option to silence), OQ3 (path format `blocks-lab.sharedSections.quote.text`), OQ4 (a
  reason of its own, `stored-once`), OQ5 (accept a one-time stale fingerprint), OQ6 (the
  declaration-order case stays a target), OQ-P (the step runs before the hook it wraps) and OQ-H
  (paths that skip `onInit` are a development gap for this task; "restart after editing a
  collection" goes into the README text; design build step 6 is a follow-up).
- 2026-12-07 — approval withdrawn: the review showed fields reached through `blockReferences` still
  lose their source text; D3's premise was wrong. D1, D2, D4–D6 and the answers above stand; D3 is
  re-decided in the design and this contract needs a new approval.
- 2026-12-07 — approval withdrawn 2026-12-07: the round-2 review left untested branches (a recursive
  block under a localized and a shared list, named tabs); the owner asked for those tests before the
  commit. The answers to OQ-R (accept refusing a field at the inner level of a recursive block), OQ-T
  (the slug-only references case stays a negative; the inversion lands on AC21 and AC22) and OQ-C (one
  commit, split by hand if wanted) stand.
- 2026-12-07 — approval withdrawn 2026-12-07: the owner asked that the projection resolve block
  entries through `referencedBlocks` too, so both sides of the comparison read blocks one way. The
  answer to OQ-G (keep the hand-built tab-correction case) stands.
- 2026-12-07 — decided by the owner: `FieldProjection` in `projectFieldLike.ts` resolves block
  entries through `referencedBlocks` in place of its own slug map, its `blockReferences ?? blocks`
  read and the slug lookup in `block()`. The presence check stays, so a field without a list gets no
  `blocks`; `block()` takes a resolved block only; the identity `referencedBlocks` guarantees keeps
  the open-path cycle guard working. Reason: the stored-once comparison then reads blocks the same
  way on the sanitized tree and on the projection, so the two cannot drift silently. AC19 extends to
  `projectFieldLike.ts`. One commit (OQ-C). No new behaviour and no new test: a pure refactor of a
  rule this change already rewrote, guarded by AC20–AC23, AC28 and AC30. Everything else stays as
  approved.
- 2026-12-07 — approval withdrawn 2026-12-07: the owner asked for two more tests before the commit
  (a reused localized group object; an end-to-end run on a non-block shape), because corrupting the
  source text is not acceptable anywhere.
- 2026-12-07 — decided by the owner: before the commit, add two tests, tests only. (1) A reused
  localized group object used inside a localized group of one collection and at the top level of
  another, over Payload's real `sanitizeConfig`: the top-level use of the group loses `localized`,
  gets no marker and is named in the warning; its leaf follows; the use inside the localized group
  keeps `localized` (AC32). (2) An apps/dev integration test on a real database (sqlite) with a
  shared field constant `title` inside a localized group of one collection and at the top level of
  another: after translating the top-level collection's document into de, fr and es, its English
  source text is byte-for-byte unchanged and no locale reads a prefixed value; the localized group's
  field is translated (AC33). No `as never`. Everything else stays as approved.
- 2026-12-07 — approval withdrawn 2026-12-07: the owner asked for a readability change after three report-only
  audits — the leaf node carries its leaf type so the stored-once step stops classifying it twice.
- 2026-12-07 — decided by the owner: one readability change, behaviour unchanged. (1) The `leaf`
  variant of `SchemaNode` in `walkSchema.ts` gains `leaf: LeafFieldLike`, filled at the leaf visit
  from `structure.field`, the same object as `field`; no cast anywhere. (2) `disagreements` in
  `StoredOnce.wiring.ts` stops calling `classifyField`: a leaf node gives a leaf correction with
  `declared: node.leaf`, any other node a container correction. (3) The local type
  `StoredPerLocale` is renamed `StoredByPath`. Out of scope, for a later investigation: the
  repeated "stored per locale" rule in `RowLinks.wiring.ts`, a shared path-key helper,
  `declaredBy(node)`. Every existing test stays green; a kernel test only if the criteria need it
  (AC34–AC37). D3's reason for the union stands. Everything else stays as approved.
- 2026-12-07 — approved by the owner: build as written.
