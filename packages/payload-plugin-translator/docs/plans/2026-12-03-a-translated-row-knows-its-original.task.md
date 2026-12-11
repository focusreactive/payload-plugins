# A translated row knows its original — build

Build step: 2026-12-02-a-translated-row-knows-its-original.design.md #1

This one contract covers the design's build steps 1 to 5 together; step 6 of the design (the README note) is text proposed to the owner, not part of this build.

## Task restatement

Build the design's steps 1 to 5: a hidden link field on every per-locale `array`/`blocks` row type,
a pairing function that decides which target row translates which source row, a reconciler that
patches the stored target list instead of replacing it, a collector that finds each written row's
source through the pairing answer, two request options (`rebuild`, `unlinked_lists`), and the admin
surfaces that offer them. Shared rows keep today's behaviour exactly.

## What already exists

- **Platform.** Payload keeps a hidden field's stored value for a row matched by id when a save
  omits it, regenerates ids on the admin's duplicate-row action, and runs `beforeDuplicate` field
  hooks — all measured in the design. Nothing in Payload pairs per-locale rows across locales.
- **Installed.** Nothing to add.
- **Project.** `PluginConfigBuilder` already adds marked fields to managed collections
  (`PLUGIN_FIELD_MARK`, `CollectionFieldClashError`); the reconciler already computes
  `sharedRow`; `makeIdPath` / `elementSegment` already render an element's address from its id;
  `translatableFields` already enumerates every leaf address of a document.
- **Verdict.** New code only where the design places it: the pairing function, the schema
  contribution walk, the reconciler's list branch, the collector's source lookup, two request
  options and their admin controls.

## Decisions

The design's D1-D11 are adopted as decided there. What this build adds, where the design left the
shape open:

- **B1 — how the collector receives the pairing answer.** Chosen: the reconciler builds its output
  from the pairing function's answer and records, for every element object it emits, the source
  element it came from (or none, for a row left alone); the collector's list step reads that record.
  Lost: calling the pairing function again over the reconciled output — it reaches the same pairs
  only because the output keeps the target's order, an invariant nothing would hold. Lost: reading
  the link off each row — the divergence the seam trace's finding 3 describes. Constraint: the
  collector walks the reconciled data, not the stored target, and the language is registered at
  config time, so the answer has to travel with the data.
- **B2 — what `unlinked_lists: "rebuild"` rebuilds.** Chosen: the whole document, as D9 defines
  Rebuild, when the run's selection touches at least one list with no links. Lost: rebuilding only
  that list — D9 rejected a list-scoped rebuild as a second notion of scope.
- **B3 — where "needs a decision" comes from.** Chosen: derived when the state is read, by running
  the pairing function over the stored source and target. Lost: storing a flag when a run skips a
  list — a stored flag goes stale the moment the editor fixes the list by hand, and the derived
  state already covers both the panel and the auto-translate case.
- **B4 — where the selection is widened (D5).** Chosen: in the reconciler stage, which is the first
  place that knows which source rows are inserted; it hands the collector the widened selection.
  Lost: widening in `selectLeaves` — it runs before the target is paired.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | A first translation into an empty target writes, on every per-locale row it creates, the source row's id in the link field | `rows-know-their-original.int.test.ts -t "first translation"` on SQLite, Postgres and MongoDB | green on all three |
| AC2 | R2 | A hand edit in a paired row whose source did not change, a target-only row, the target's order and the target rows' ids all survive a run | same suite, `-t "survives"` | green on all three |
| AC3 | R3 | A source row with no pair that the selection touches is inserted, translated in full, after the pair of its preceding source sibling; an untouched one is not inserted; the stale rule never writes a source value into the target | same suite, `-t "inserted"` and `-t "source text"` | green on all three |
| AC4 | R4 | A copied row carrying a claimed link, a row whose source was deleted, and a duplicated document's rows are left alone and no target row is removed | same suite, `-t "left alone"` | green on all three |
| AC5 | R5 | The same guarantees hold for per-locale rows under a localized group, a localized named tab, a localized array, and nested lists two levels deep | same suite, `-t "nested"` | green on all three |
| AC6 | R6 | A host field `translator_kit_source` in a per-locale block, or `translatorKitSource` inside a `row`, stops the plugin at config time with a message naming the collection | `translatorKitSource.boot.test.ts` | green |
| AC7 | R7 | A per-locale target list with rows and no links is left unchanged by a default run; `unlinked_lists: "append"` adds beside; `unlinked_lists: "rebuild"` rebuilds; the document state reports the locale as needing a decision | same integration suite, `-t "no links"`; `document-state` unit tests | green |
| AC8 | R12 | `rebuild: true` makes the target a translated mirror of the source: source order, every leaf translated, unlinked rows removed, paired rows keep their ids, every row carries its link | same suite, `-t "rebuild"` | green on all three |
| AC9 | R13 | The document tree marks a source row with no pair in a locale, and the field tree selects and locks such a row whole, and everything under Rebuild | `documentTree` unit tests; field-tree component tests | green |
| AC10 | — | `rebuild` defaults to false and `unlinked_lists` to `"skip"`; auto-translate never sends a non-default | enqueue `model.test.ts`; auto-translate unit tests | green |
| AC11 | — | The pairing function answers every case of D4: claimed link, dangling link, `blockType` mismatch, no link, shared rows by id | `pairRows.test.ts` | green |
| AC12 | — | No regression: the package suite, type-check, lint and the translator integration suite on three adapters | `bunx vitest run`; `bun run check-types`; `bunx oxlint`; `test:integration:{sqlite,postgres,mongo} src/integration/translator` | green, except the two failures recorded in Pre-flight |

## Pre-flight

- AC1-AC5, AC7, AC8 — the integration suite is written in build step 1 and must be red on every
  adapter before step 2 starts; result recorded at the end of step 1. change
- AC6, AC9-AC11 — the unit tests do not exist yet; each is written red before its step. change
- AC12 — run on the untouched tree, 2026-12-03: package suite 3339 passed; type-check clean; lint 0
  errors; integration SQLite 333 passed; Postgres 1 failure (`document-state.int.test.ts` "answers 404
  for a document that is not there", 500 for a string id); MongoDB 1 failure
  (`how-deep-the-baseline-sits.int.test.ts`, `undefined` where `null` is expected). Both fail on
  `major/translator` before this work. invariant, with those two excluded

## Risk notes

High risk: the reconciler decides what is written over the host's documents, and a wrong pairing
removes or overwrites content. Every behaviour change is covered by the integration suite on three
adapters, and the existing suites that pin shared-row behaviour must stay green unedited.

Existing integration tests that pin today's per-locale rebuild (the target list replaced on every
run) change meaning by design; each such edit is listed in the closing note with the design
decision that changes it.

## Decisions by the owner

- 2026-12-03 — the build runs unattended: nothing is committed or pushed, and a design decision
  that does not hold against the code is recorded, not redesigned.

## Second pass — after the owner's review

### Decisions

- **B5 — where the counts of a list with no links come from.** Chosen: the reconciler reports each
  such list as `{ address, sourceRows, targetRows }` at the point it decides the list has no links;
  `sourceRows` counts the source rows a run could add, `targetRows` the rows the locale has. The
  document state passes them through. Lost: reading the two lists again by address in the state
  reader — a second resolver of an id path, which could disagree with the walk.
- **B6 — where the collection panel asks.** Chosen: the panel's Translate button opens an inline
  confirmation, worded as the document panel's, whenever the request would translate documents
  anew — the "Translate anew" checkbox, or the "Translate them anew" answer for documents whose
  blocks have no links. Lost: confirming when the option is ticked — a tick is reversible, a run is
  not.
- **B7 — the reconciled document and its origin travel as one value** in the pipeline context, so
  no stage can read one without the other; the collector's fallback to the raw source goes.
- **B8 — the run's answer for lists with no links reaches the reconciler as the stored type**
  (`skip | append | rebuild`); the reconciler's narrower copy and the stage's mapping go.
- **B9 — apps/cms gets one migration**, generated by Payload from the current config: a link column
  on every per-locale row table, and the runs table, which no earlier migration of that app created.

### Acceptance criteria

| AC | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC13 | The document state reports, for a list with no links, the source rows a run could add and the rows the locale has | `localeRows.test.ts`, `rowsNameTreeNodes.test.ts`; integration `-t "no links"` | green |
| AC14 | The field tree's tag shows the locale's row count, and the chosen answer states both counts | `TranslateDocument.test.tsx` | green |
| AC15 | Translate in the collection panel with "Translate anew" ticked, or with "Translate them anew" chosen, sends nothing until confirmed; Keep sends nothing; the default sends at once | `BulkTranslationDashboard.test.tsx` | green |
| AC16 | The jobs runner records each locale's list policy on its run | `PayloadJobsTaskRunner.test.ts` | green |
| AC17 | A draft save of a document with per-locale rows keeps the links and the locale's own rows | integration `-t "draft"` on three adapters | green |
| AC18 | apps/cms migrations apply from an empty database and roll back, and leave no schema difference | `migrate`, `migrate:down`, `migrate:create` on a scratch Postgres | applied, rolled back, "No schema changes" |
| AC19 | No regression | as AC12 | as AC12 |

## Third pass — per-locale lists picked by field

### Decisions

- **B10 — a per-locale list is picked field by field** (design D13). Chosen: a tree node of kind
  `own-rows` that holds children like a group; a list with no links locks whole once picked. Lost:
  keeping one checkbox for a list that is itself `localized` — its cause, a run writing source text
  into leaves left out, is gone with the links.
- **B11 — the field control follows the link** (design D14). Chosen: the route maps the form path
  through each per-locale list to the paired source row. Lost: sending row ids from the form — a new
  request member for a case the server can answer from what it already reads.

### Acceptance criteria

| AC | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC20 | The document tree has no whole-list node; a list `localized` itself and a list under a localized group each come as `own-rows` with their leaves as children | `documentTree.test.ts` | green |
| AC21 | In the field tree a single leaf inside a linked per-locale list can be picked alone; picking a leaf of a list with no links picks and locks all of its leaves and asks for the answer; "added whole" shows only for a missing row | `FieldTree.test.tsx`, `fieldSelection.test.ts`, `TranslateDocument.test.tsx` | green |
| AC22 | A run that picks one leaf inside a linked per-locale list translates that leaf only; the locale's other leaves of that row keep their values and the rows keep their ids | integration `rows-know-their-original` `-t "one field"` on three adapters | green on all three |
| AC23 | The field route translates a field in a paired per-locale row whose position differs between locales, and in a row under a localized group, from the paired source row | integration `field-in-own-rows` on three adapters | green on all three |
| AC24 | The field route answers `noop` / `unpaired-row` for a row with no link, a dangling link, a claimed link, and a row past the saved rows | same suite | green on all three |
| AC25 | The field control shows the server's message on a disabled button for `unpaired-row` | `fieldControl.test.ts` | green |
| AC26 | No regression | as AC12 | as AC12 |
