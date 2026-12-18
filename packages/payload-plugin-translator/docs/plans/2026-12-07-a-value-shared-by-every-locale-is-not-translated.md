# Task definition — a value shared by every locale is not translated

Source: 2026-12-07-a-value-shared-by-every-locale-is-not-translated.source.local.md

Target: translator 1.0 (`major/translator`). Kind: defect — data loss in the host's source locale.

## Problem statement

The plugin decides what to translate from a copy of the collection schemas taken before Payload
sanitizes them. Payload sanitizes each field object once and edits it in place: a field under a
localized container loses its own `localized` flag, because the container already stores it per
locale. When the same Block object also sits in a second, non-localized blocks field — in the same
collection or in another one — that second use inherits the already-edited object, so its fields are
stored once for every locale. The plugin's copy still says `localized: true` there, so a run writes
each target locale into that single value: after translating into de, fr and es, the English shared
quote in the Blocks lab reads `es:fr:de:One row for every locale.` The source text is destroyed in
every locale at once, silently. The plugin must recognise that the copy and the stored shape
disagree, leave such a field alone, and say so when the server starts.

## Parsing summary

- Source: a defect brief with a confirmed reproduction in `apps/dev` (Blocks lab).
- Stakeholder: the plugin owner; affected party is any host that reuses one Block object in a
  localized and a non-localized blocks field.
- Explicit: never write into a value stored once for all locales; such a field is not translated;
  it is named at startup; the cross-collection case is the same defect.
- Implicit: the localized use of the same Block keeps being translated; every route that can write
  (document run, per-field route, auto-translate) obeys the same rule.
- Constraint: the truth about storage exists only after Payload sanitizes; the plugin's copy is
  taken before.
- No contradictions in the input.

## Requirements

- R1 (in) No route of the plugin writes a translation into a value that is stored once for all
  locales — not the document run, not the per-field route, not auto-translate.
- R2 (in) A field that the plugin's schema copy marks localized but that Payload stores once for all
  locales is not a translation target.
- R3 (in) Every such field is named, by its path, when the server starts.
- R4 (in) The reproduced case is covered: one Block object used in a localized and a non-localized
  blocks field of the same collection (`blocks-lab`: `quote` in `localizedSections` and
  `sharedSections`).
- R5 (in) The same Block object shared between collections — localized use in one, non-localized in
  another — is covered the same way.
- R6 (in) [inferred] The localized use of a shared Block keeps being translated — rests on: a
  localized blocks field stores its rows per locale, so there the schema copy and the stored shape
  agree; refusing it would remove working translation to fix a different use.
- R7 (in) [inferred] Every reader of "is this field a target" agrees on such a field — rests on:
  a walk and a fingerprint that disagree make a document look stale forever or never. The readers
  are the document run, per-field route, staleness fingerprint, document-state view and
  auto-translate; this is the open question "one predicate everywhere" in
  `2026-12-02-a-field-is-translated-because-it-says-so.design.md`.
- R8 (in) [inferred] A plain reused field object is caught by the same rule — rests on: `sanitizeField`
  deletes `localized` in place on any field under a localized parent, not only block fields
  (`node_modules/payload/dist/fields/config/sanitize.js:143-150`), and R2 is stated about the stored
  shape, not about blocks. The case is a field object (not a block) reused under a localized
  container and outside one.
- R9 (out) [inferred] Repairing values a past run already overwrote — rests on: the brief asks to
  stop future writes; the plugin cannot know the lost source text.
- R10 (out) [inferred] Changing what selects a field: selection stays on `localized` — rests on: the
  2026-12-06 decision to keep field selection on `localized` after the wrapper-as-selector design was
  measured and dropped.
- R11 (out) [inferred] The reverse mismatch is left as it is — rests on: a field stored per locale
  that the schema copy does not mark localized is not selected today, so nothing is written;
  untouched text is not data loss.
- R12 (out) [inferred] Changing the host's block declarations or Payload's sanitization — rests on:
  the host's schema and Payload are not the plugin's to change; the plugin only reads them.

### Non-functional scan

| Dimension | Verdict |
|---|---|
| Performance | N/A — a one-time comparison of two schema trees at startup. |
| Security / access control | N/A — no right, route or gate changes; a refusal only narrows what is written. |
| Accessibility | N/A — no new admin UI; the per-field notice already exists. |
| i18n / localization | Relevant — this is the defect: the source locale is overwritten. Every criterion is about locale storage. |
| Observability | Relevant — the startup message is the only way a host learns that a field marked localized is not translated (R3). |

## Codebase map

| Path | Role in this defect |
|---|---|
| `src/plugin.ts:278` (`schemaMapOf`) | Builds the schema copy from `pluginConfig.collections` before Payload sanitizes; the copy every reader uses. |
| `src/plugin.ts:200` (`embedDefinitions`) | Same pre-sanitize projection for blocks embedded in rich text. |
| `src/core/kernel/field-traversal/projectFieldLike.ts` | Copies `localized` by value at projection time — the reason the copy keeps `localized: true` on the shared use. |
| `src/core/domain/content-projection/translatableLeaf.ts:20-28` | `isLocalizedFieldLike` / `isTranslatableLeaf`: the selection predicate (document path, fingerprint). |
| `src/languages/payload-fields/PayloadFields.language.ts:26` | Second caller of the predicate (the fields walk that writes). |
| `src/server/features/get-document-state/excludedLabels.ts:13` | Third caller (document-state view). |
| `src/server/features/translate-field/resolveFieldSubtree.ts:35` | Per-field route; already refuses `not-localized`, but reads the copy, so a shared-stored field resolves. |
| `src/server/features/translate-field/ResolveFieldSubtree.types.ts`, `fieldNotices.ts:48`, `src/types/wire/field-translation.ts:5` | The per-field refusal statuses and their notices; `not-localized`'s text says "not marked localized itself", which is untrue for this field. |
| `src/core/domain/content-projection/sourceFingerprinter.ts` | Staleness fingerprint over the copy (R7). |
| `src/server/modules/auto-translate/` | Auto-translate; takes `collections` and the fingerprint. |
| `src/server/modules/task-runner/payload-jobs-runner/PayloadJobsRunnerProvider.ts:128` | Existing precedent for a `config.onInit` chain — the first point where the sanitized config exists. |
| `src/server/modules/plugin-config/PluginConfigBuilder.ts:134` | Where config modifiers (including `onInit` setup) are registered. |
| `apps/dev/src/collections/BlocksLab.ts` | The reproduction: `feature` and `quote` Block objects in `localizedSections` (localized) and `sharedSections` (not). |
| `apps/dev/src/integration/translator/rows-know-their-original.int.test.ts` | Existing integration runs against Blocks lab; the place for the end-to-end criteria. |

Reuse: `isLocalizedFieldLike` is the single named predicate for "stored per locale" and already has
four callers; `findFieldByPath` resolves a path in either tree. The startup refusal precedent is
`refuseAWorldWeCannotServe` (`src/plugin.ts`), which throws — this task names and continues instead.

Prior art:

- `2026-12-05-a-field-with-one-value-is-not-a-target.task.md` — added the `not-localized` refusal to
  the per-field route. Same family of defect (writing into the one value every locale reads), but it
  trusts the copy's flag, so it does not catch this case.
- `2026-12-02-a-field-is-translated-because-it-says-so.design.md` — proposed a startup check that
  every selected field is stored per locale; its selection change was dropped on 2026-12-06, the
  startup-check idea was not built.
- `git log` shows no prior attempt at this defect.

### Constraints

- The schema copy is taken in the plugin factory, before Payload sanitizes; the truth about storage
  exists only after `buildConfig` sanitizes (`payload/dist/config/sanitize.js`), i.e. from `onInit` or
  later. Routes and the runner receive the copy at config time.
- Payload's rule is not fixed: `PAYLOAD_DO_NOT_SANITIZE_LOCALIZED_PROPERTY` and
  `NEXT_PUBLIC_PAYLOAD_COMPATIBILITY_allowLocalizedWithinLocalized` change whether `localized` is
  deleted (`sanitize.js:145-150`), and the code marks the default as changing in Payload 4.0. A check
  that re-implements the rule instead of reading its result inherits that drift.
- Config-level blocks (`config.blocks`, reached through `blockReferences`) are sanitized first with
  `parentIsLocalized: false` (`payload/dist/config/sanitize.js:163-188`), but their field objects are
  shared by reference: a field that is also used under a localized container loses `localized` in
  place when that container is sanitized, and a Block object inside `blockReferences` is sanitized
  in place with the context of its first use (`fields/config/sanitize.js:211-243`). Both produce this
  mismatch, so blocks reached through `blockReferences` are checked like inline blocks.
- The `collections` option must remain the original objects (`src/plugin.ts:36`) unless the design
  decides otherwise.
- Package rules: one predicate per question, file ceilings (80 statements / 8 functions), types apart
  from code, README updated for host-visible behaviour (as proposed text — the owner edits README).

## External dependencies

| System | Capability needed | Evidence |
|---|---|---|
| Payload 3.90.1 sanitization | Each inline Block object is sanitized once (`_sanitized`), with the localization context of its first use | `node_modules/payload/dist/fields/config/sanitize.js:225-240` |
| Payload 3.90.1 sanitization | `localized` is deleted in place under a localized parent, subject to two env flags | `node_modules/payload/dist/fields/config/sanitize.js:143-150` |
| Payload config lifecycle | A hook that runs after sanitization with the sanitized config reachable (`config.onInit`) | used in-repo at `src/server/modules/task-runner/payload-jobs-runner/PayloadJobsRunnerProvider.ts:128` |
| Payload logger | A startup channel to name the fields | `payload.logger`, already used by the plugin (e.g. `src/server/modules/provenance/bestEffortIn.ts`) |

## Acceptance criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1, R2, R4 | Given a Blocks lab document with an English `sharedSections` quote, when it is translated into de, fr and es, then the English shared quote text is byte-for-byte unchanged and no locale reads a prefixed value. | Integration test in `apps/dev` against Blocks lab |
| AC2 | R4, R6 | In the same run, the `localizedSections` quote text is translated into each target locale. | Same integration test |
| AC3 | R3 | Starting Payload with the Blocks lab config emits one startup message that names `sharedSections.quote.text` and `sharedSections.feature.*` leaves of `blocks-lab` by path, and nothing for the `localizedSections` uses. | Integration or unit test capturing the logger over the real sanitized config |
| AC4 | R5 | Given a Block object used in a localized blocks field of collection A and a non-localized blocks field of collection B, B's leaves are not targets and are named at startup; A's are targets. | Unit test over configs sanitized by Payload's own `sanitizeConfig` |
| AC5 | R1, R7 | The per-field route on `sharedSections.<row>.text` answers a no-op warning and writes nothing; its text does not claim the field is unmarked. | Handler test, or integration test reading the document back |
| AC6 | R1, R7 | An auto-translate run triggered by saving the Blocks lab document leaves the shared quote text unchanged. | Integration test in `apps/dev` |
| AC7 | R7 | Editing the shared quote text does not change the document's source fingerprint; editing the localized quote text does. | Unit test on the fingerprint |
| AC8 | R7 | The document-state view does not list the shared-stored field as a translation target. | Handler or model test |
| AC9 | R8 | A plain `text` field object used inside a localized group in collection A and at top level in collection B is not a target in B and is named at startup. | Unit test over Payload-sanitized configs |
| AC10 | R2, R3 | Negative: a config with no shared-storage mismatch produces no startup message and the same target set as before the change. | Unit test; existing suites unchanged and green |
| AC11 | R1–R8 | The package stays green: tests, types, lint delta, file ceilings. | `bun run test`, `bun run check-types`, lint delta, `a-file-stays-small-enough-to-read.test.ts` |

## Open questions

1. **Warn or refuse to start** *[non-blocking]* — the brief says the field "is not translated" and
   "named", which reads as: keep running, log a warning. Recommended: a warning via `payload.logger`,
   no option to silence it. Matters because: a thrown error at startup would stop every host that
   reuses a Block this way until they restructure the schema.
2. **Where the storage truth comes from** *[non-blocking]* — read Payload's sanitized config after
   init, or reproduce Payload's rule on the original configs at plugin time. Recommended: read the
   sanitized result (env flags and the 4.0 change make a re-implementation drift). Matters because:
   the copy reaches routes and the runner at config time, so reading later means the refusal must be
   delivered to readers that already hold the copy — the design question for `/sp-architect`.
3. **Path format in the startup message** *[non-blocking]* — recommended: collection slug, then the
   field path with the block slug in place of the row index (`blocks-lab.sharedSections.quote.text`).
   Matters because: the host must find the field in their schema from the message alone.
4. **Per-field refusal reason** *[non-blocking]* — reuse `not-localized` or add a reason of its own.
   Recommended: its own reason, since `not-localized`'s notice says the field is not marked localized,
   which is untrue here and points the host at the wrong fix. Matters because: the reason crosses the
   wire to the admin control.
5. **Fingerprints recorded before the fix** *[non-blocking]* — documents whose shared-stored text was
   part of the fingerprint will read stale once after upgrade. Recommended: accept, 1.0 is unreleased.
   Matters because: a one-time stale badge on affected documents.
6. **Declaration order** *[non-blocking]* — when the non-localized use is sanitized first, the field
   keeps `localized` and sits under a localized parent in the other use (stored per locale twice in
   Payload's terms). Not a mismatch by R2; recommended: no action, cover by a test that it stays a
   target. Matters because: a check written as "`localized` under a localized parent is suspect"
   would refuse a safe field.
7. **Coverage scan, answered** — failure states: a mismatch is a skip, not an error (OQ1); empty
   state: no mismatch, no message (AC10); limits: N/A; permissions: unchanged; concurrency: N/A —
   startup is single-shot; migration: OQ5. Globals: the plugin takes only `collections`, N/A.

Restate check: "stored once for all locales" = the sanitized field has no `localized` and no
localized container above it, in this particular use. "Snapshot" = the plugin's projection of the
original configs (`schemaMapOf`). "Named at startup" = one log line per server start, listing paths.

## Risks and constraints

- Two schema trees that are identical except for this mismatch: a comparison that walks them by
  position, not by path, will misalign on the block base fields Payload appends (`id`, `blockName`).
- The shared projection reuses one projected Block for every use (`projectFieldLike.ts`, cached by
  slug for references; inline blocks are copied per use) — the fix must make a per-use answer, since
  the same Block is a target in one use and not in another.
- Hosts may lose translation of fields they believed were translated; the startup message and README
  are what turns that into a schema fix rather than a bug report.

## Readiness

- Unresolved `[blocking]` questions: 0.
- IN requirements without an acceptance criterion: 0.
- Soft spot: how a refusal known only after init reaches readers that hold the copy from config time.

## Suggested next step

Ready for `/sp-architect`. The fix spans the plugin's startup lifecycle and every reader of the
schema copy (document run, per-field route, fingerprint, document state, auto-translate), and the
truth arrives later than the copy is handed out — a placement decision with more than one plausible
answer.

Likely vectors: `structure` (where the honest target set is computed and how all readers receive
it), `contract` (Payload's sanitization behaviour as an outside contract that varies with env flags
and with Payload 4.0).

Next: sp-architect
