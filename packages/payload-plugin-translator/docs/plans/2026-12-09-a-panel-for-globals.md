# A translation panel for globals — research

Source: 2026-12-09-a-panel-for-globals.source.local.md

## Problem statement

The translator works only on collection documents. Payload globals (singletons such as a header, footer or site settings) hold localized content too, but an editor cannot translate them: the document panel does not render on a global's edit view, and no server route can read, write or track a global. The need is the same document panel, with the same run, cancel and staleness behaviour, on a global.

## Requirements

- R1 (in) A global's edit view shows the document translation panel, and it translates that global's localized fields into the other locales.
- R2 (in) [inferred] A project opts globals in the same way it opts collections in — rests on: the plugin receives its collections as an explicit list (`src/plugin.ts:39`) and has no globals option.
- R3 (in) [inferred] Who may translate a global follows the global's own Payload access, as for collections — rests on: document access is checked per document in `src/server/shared/access/permission.ts` (`mayWrite`, `mayInitiate`).
- R4 (in) [inferred] Run history, cancel and staleness work for a global as they do for a document — rests on: the panel reads them through `/document-state`, `/run`, `/cancel` and `/stale` for the same address.
- R5 (out) [inferred] Bulk translation and list view for globals — rests on: a global has no list view in Payload.
- R6 (out) [inferred] The per-field control (`withFieldTranslation`) on globals — rests on: the request names the panel only; it can follow once globals have an address on the server.
- R7 (in) Auto-translate on save works for a global opted in to it, in the same step as the panel.

## Decisions by the owner

- 2026-12-09 — decided by the owner: auto-translate on save ships together with the panel, not as a later step.
- 2026-12-09 — decided by the owner: globals get their own routes (`/global/:slug/...`); the collection routes stay unchanged, and both sets are thin over one shared handler per action, so no handler logic is copied.
- 2026-12-09 — decided by the owner: globals reuse the existing translation pipeline (no separate flow); the work lands in three steps, so the address change is proven on collections before globals arrive.

## Codebase map

Paths relative to `packages/payload-plugin-translator/`.

### Identity today
- No single type names "the document". The pair collection slug + id is spelled out separately in about 100 server files.
- Type-level seams: `DocumentRef` (`src/core/domain/translation-providers/TranslationProvider.interface.ts:83`, prompt context only), `RunTarget` (`src/server/modules/translation-run/TranslationRun.interface.ts:13`, the main server seam), client `DocumentAddress` (`src/client/entities/translation/model/TranslationRepository.ts`).
- Client outliers that do not use `DocumentAddress`: `MaybeSavedDocument` in `useDocumentTranslationState.ts`, `Variables` in `useDismissStaleness.ts`, `CancelDocumentsRequest` (bulk-shaped `ids`).
- The job queue is already neutral: job input stores only `{handle, locales}` (`payload-jobs-runner/store/jobInput.schema.ts`).

### Payload calls that need a global branch
- Read locale: `src/server/shared/payload/documentLocale.ts:25` (`findByID`) → `findGlobal`.
- Write and publish: `src/server/features/translate-document/targetDocument.ts:110,157` (`update`, `publishSpecificLocale`) → `updateGlobal` (accepts `publishSpecificLocale`).
- Published version: `src/server/shared/payload/worldOfCollection.ts:90` (`findVersions` by parent) → `findGlobalVersions`; drafts world built from `payload.collections[slug].config` (`:58-70`).
- Document access: `permission.ts:104-126,179-193` (`docAccessOperation`) → `docAccessOperationGlobal`.

### Routes (`src/types/wire/endpoints.ts`, `src/types/wire/ActionBodies.ts`)
- Document routes all take `:collection_slug/:collection_id`: `/document-state`, `/run`, `/document`, `/stale`, `/stale/dismiss`, `/enqueue`, `/cancel`, `/field`. `DocumentIdSchema` (`src/server/shared/validation/documentId.ts:15`) requires an id.
- List routes (`/list-state`, `/view-documents`, `/collection`) stay collection-only.

### Storage
- Run records (`src/server/modules/runs/RunRecord.collection.ts:27-28`) and provenance (`Provenance.collection.ts:26-33`, unique index on slug + document + locale) keep the document as plain text, no relationship. A global fits without a schema change if its key cannot collide with a collection slug.

### Admin wiring
- The panel mounts through `PluginConfigBuilder.attachToSlot()` (`src/server/modules/plugin-config/PluginConfigBuilder.ts`) into `collection.admin.components.edit.beforeDocumentControls`, collections only.
- The panel's server component returns nothing without an id (`src/client/widgets/translate-document/ui/TranslateDocument.server.tsx`).
- Collection-keyed panel config and wording: `collections[...]?.autoTranslate` in `TranslationsPanel.tsx`, "This collection has nothing to translate into."
- Hooks attach only to collections: auto-translate `afterChange` (`AutoTranslateEnqueue.hook.ts:141`), provenance cleanup, run-record cleanup, row links. Delete and duplicate do not exist for globals.

### Reusable as is
- Field walking (`walkFields`, `projectFieldsToFieldLike`) takes any `fields` array.
- The capability guard (`askTheGuard.ts`) looks at request and capability only.
- The translation pipeline itself (core) is unaffected beyond `DocumentRef`.

### Prior art
None found: no plan mentions globals as a target, no commit tried it. The README says the field control does not appear on a global.

## External dependencies

- Payload 3.90.1, the global admin slot: `GlobalConfig.admin.components.elements.beforeDocumentControls` — confirmed, `node_modules/payload/dist/globals/config/types.d.ts:131`. Note the path differs from collections (`elements`, not `edit`).
- Payload global document access: `docAccessOperationGlobal` — confirmed, `node_modules/payload/dist/index.d.ts:602`.
- `updateGlobal` with `publishSpecificLocale` — confirmed, `node_modules/payload/dist/globals/operations/local/update.d.ts:54`.

## Non-functional scan

- Performance — N/A: one singleton per global, no list reads.
- Security / access control — relevant: a new address kind passes through every route; each must check global access, and the policy file needs entries (plugin-security skill).
- Accessibility — N/A: the panel is reused unchanged.
- i18n — relevant: panel wording names "collection"; the global label must be shown.
- Observability — N/A: run records already carry the outcome.

## Acceptance criteria (draft)

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | Given a localized global opted in, When its edit view opens in `apps/dev`, Then the document panel renders with one row per target locale | manual walk in apps/dev + browser check |
| AC2 | R1 | Given a global with source content, When the editor translates one locale, Then `findGlobal` in that locale returns the translated fields and other locales are unchanged | integration test against apps/dev |
| AC3 | R2 | A global not listed in the plugin options shows no panel and its routes answer not found | integration test |
| AC4 | R3 | Given a user without update access to the global, When they call the run route for it, Then the call is refused and nothing is written | integration test + policy contract test |
| AC5 | R4 | After a run, the panel shows the run's outcome; cancel stops a queued run; a source edit marks the locale stale and dismiss clears it | integration test |
| AC7 | R7 | Given a global with auto-translate on, When the editor saves (or publishes, under drafts) the source locale, Then a run is queued for each target locale; with auto-translate off, nothing is queued | integration test |
| AC6 | R1, R4 | A collection whose slug equals a global's slug keeps its own runs and provenance separate | unit test on the storage key |

## Open questions

1. **Address on the wire** *[resolved]* — a global gets its own routes (`/global/:slug/...`), or the existing routes take a discriminated address (`kind` + slug + optional id). Matters because: it fixes the shape of every wire body and the client repository; switching later breaks the API twice. Resolved: own routes for globals.
2. **Auto-translate for globals** *[resolved]* — in the first step or later. Matters because: it adds an `afterChange` hook on globals with a different argument type and changes R7.
3. **Scope of the first step** *[non-blocking]* — whether the per-field control on globals rides along (R6). It becomes cheap once the server knows the global address.
4. **Drafts on globals** *[non-blocking]* — a global with and without drafts must both work; the footer text "Saved as drafts" must follow the global's own config. Default: same rule as collections.
5. **Storage key** *[non-blocking]* — prefix convention (`global:<slug>`) versus a new `kind` field on run and provenance records (migration for SQL adapters). Default: decided in design.
6. **Where it lands** *[non-blocking]* — on `major/translator` like the other 1.0 work. Default: yes.

## Risks & constraints

- The address change touches about 100 server files; an incomplete pass leaves a route that resolves a global as a collection. The access check is the part that must not be missed.
- Bulk and list code must keep refusing globals by type, not by runtime check.
- Payload puts the global slot under `elements`, so the config builder needs a second target, not a renamed key.

## Effort estimate

- Server: 2–4 days — address type and adapter for read / write / publish / versions / access, routes, storage key, plugin option, hook wiring.
- Client: about 1 day — widen `DocumentAddress`, query keys, repository URLs and bodies, server component gate, wording.
- Tests and the walk in `apps/dev` (seed a localized global): about 1 day.
- Auto-translate on globals (`afterChange` hook on globals, its own argument shape): about 1 day.
- Total: roughly 5–7 days.

## Delivery steps

Globals go through the same pipeline as collections: field walking, provider calls and the job queue (whose input holds only a handle and locales) do not depend on the document kind. Only the edges differ — read / write / publish, access, routes, the storage key and the save hook — and they sit behind one address type with an adapter for each kind.

1. **The server addresses a document by kind.** Introduce the address type and the adapter; every server path goes through it. No visible change: collections behave as before, proven by the existing suite. About 2–3 days.
2. **The panel on globals.** The `globals` plugin option, the global routes, the panel in the global slot, global access on every route. About 2 days.
3. **Auto-translate on globals.** The save hook on globals and its queueing. About 1 day.

The steps may ship as separate pull requests or as ordered commits of one; step 1 must land first either way.

## Readiness

- Unresolved blocking questions: 0.
- IN requirements with no criterion: 0.

## Suggested next step

Next: sp-architect

This goes to `/sp-architect`: it introduces a new address kind across the client/server boundary and the storage key. Likely vectors: `contract` (the wire address), `data-model` (run and provenance keys), `security` (global access on every route).
