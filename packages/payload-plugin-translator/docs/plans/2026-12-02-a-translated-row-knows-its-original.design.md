# Architecture Design — a translated row knows its original

### The ask (ground truth)

Translate content that lives in **per-locale rows** — elements of an `array` or `blocks` field whose
container, or any ancestor, is `localized` — without losing what the target locale already holds,
and without writing source-language text into the target.

Per-locale rows have independent ids in each locale, so nothing pairs a target row with its source
row. Today the plugin copes by rebuilding the whole target list from the source list on every run
(`DataReconciler.ts`, `enterList` + `combine`), which has three consequences, all reproduced on
SQLite, Postgres and MongoDB:

1. **Source text in the target.** A run that translates only some leaves (the `stale` rule, or a
   leaf filter) takes every other leaf of an unpaired row from the source. The target ends with
   untranslated source text: `[hero "Alpha"] [hero "de:Bravo-3"] [cta "Charlie"]` after only the
   second block was behind.
2. **Target-only rows are deleted.** A row the author added in the target locale is gone after any
   run, as is any hand edit in a row whose source did not change.
3. **Target row ids change on every run**, breaking anything that references them.

The regime where container and ancestors are non-localized (shared rows, one id across locales) is
not affected and stays exactly as it is.

This is the "author-managed correlation key" left out of scope in
`2026-06-12-cross-locale-block-identity.md` and confirmed as a requirement in
`2026-06-15-translator-audit-findings.md`. The key is not author-managed: the plugin writes it.

Requirements:
- R1 (in) A per-locale target row created by the plugin records which source row it translates.
- R2 (in) A run updates only target rows paired with a source row, and only the leaves the run
  selected. Every other target row, and its position, is left as it is.
- R3 (in) A source row with no pair, touched by the run's selection, is translated in full and
  inserted into the target list; no leaf of it reaches the target untranslated. An untouched one is
  not inserted.
- R4 (in) In the default mode a lost or broken link never deletes or overwrites a target row. The
  worst outcome of a broken link is a duplicate row, never a missing one.
- R5 (in) Works at any depth and in every combination of `array`, `blocks`, named `group` and named
  tab, wherever the rows are per-locale.
- R6 (in) A host whose schema already uses the plugin's field name fails at boot, with a message,
  on every adapter.
- R7 (in) Documents translated before this change are handled no worse than today.
- R12 (in) The editor can ask for the whole target document to be rebuilt as a translated mirror of
  the source — the one mode that removes target rows.
- R13 (in) The field tree shows what a selection will actually do: a source row with no pair is
  selected whole, and the rebuild mode selects everything.
- R8 (out) Shared rows. Their shared id is already the link.
- R9 (out) Blocks inside a rich-text value. Rich text is one leaf and is replaced whole.
- R10 (out) The per-field route. It keeps refusing paths under a per-locale list
  (`translate-field/handler.ts:122`); lifting that refusal is a follow-up built on this design.
- R11 (out) Following links transitively when the source locale of a target changes.

**Vectors:** data-model + structure (leading: data-model) — the change adds a stored field to the
host's schema, which is irreversible once hosts have data in it; structure because the pairing rule
moves from position to link in two pipeline places at once.

### What this starts from (measured)

Payload 3.90.1, every probe run on SQLite, Postgres and MongoDB with identical results unless noted.

- **A per-locale row sent back with its own id is updated in place.** The id survives, the source
  locale is untouched, reordering and appending in the target work. Holds at depth.
- **A hidden field (`admin.hidden`) is not part of the admin form state**
  (`@payloadcms/ui` `addFieldStatePromise.js:90`). Saving rows without it keeps the stored value of
  every row matched by id; a row with a new id (the admin's duplicate-row action regenerates ids,
  `fieldReducer.js` `DUPLICATE_ROW`) gets none. Same for a draft save.
- **Duplicating a document** gives every row a new id and copies the hidden field verbatim. A
  `beforeDuplicate` field hook returning `null` clears it.
- **Two field names mapping to one column** (`translatorKitSource` and `translator_kit_source`) are
  not caught by Payload: SQLite boots and silently stores one value in both; Postgres boots and
  fails on the first insert (`42701`); MongoDB stores both.
- **Fifteen container combinations**, up to three levels deep (per-locale by own `localized`, by a
  localized `group`, by a localized named tab, under a shared row, and a fully shared control), pass
  the sequence first-write / own-id write with edit and reorder / admin-like save with a copied row:
  stickers survive, copies carry none, the source locale never changes.
- **Localizable containers** are exactly `array`, `blocks`, named `group` and named tab. Unnamed
  group, `row`, `collapsible` and unnamed tab cannot carry `localized`. Payload strips `localized`
  under a localized ancestor (unless the MongoDB-only `allowLocalizedWithinLocalized` is set).
- **Known Payload defect, not ours:** a config-level block used through `blockReferences` in both a
  localized and a non-localized container of one collection loses the localized container's data on
  SQL adapters. Either use alone works.

### Decision points

- D1 [load-bearing] What the link is and where it is stored (axis: data-model · irreversible)
- D2 [load-bearing] Which rows carry it (axis: data-model · irreversible)
- D3 [load-bearing] How the target list is built: target as the base (axis: dataflow · reversible)
- D4 [load-bearing] One owner of the pairing rule (axis: structure · reversible)
- D5 [load-bearing] What an unpaired source row means for the selection (axis: correctness ·
  reversible)
- D6 [minor] Where a new row is inserted (axis: dataflow · reversible)
- D7 [load-bearing] Name, mark and clash check (axis: contract · irreversible)
- D8 [load-bearing] A list with no links at all: asked, not guessed (axis: evolution · reversible)
- D9 [load-bearing] The rebuild mode (axis: dataflow · reversible)
- D10 [minor] What the field tree locks (axis: ui-state · reversible)
- D11 [minor] Where Rebuild and the no-link answer are chosen (axis: contract + ui-state · reversible)
- D12 [minor] A list with no links is answered per list, in the field tree (axis: contract +
  ui-state · reversible)

### The design

```
source list (en)          target list (de), as stored            target list written
a1 hero "Alpha"           x7 hero "MANUAL"     link=a1      →     x7 hero "MANUAL"        (a1 not behind: untouched)
a2 hero "Bravo-3" ←stale  x8 cta  "DE only"    link=—       →     x8 cta  "DE only"       (no link: untouched)
a3 cta  "Charlie"         x9 hero "de:Bravo-2" link=a2      →     x9 hero "de:Bravo-3"    (paired + selected: translated)
                                                                  new cta "de:Charlie" link=a3 (no pair: inserted, translated in full)
```

The rule that makes every case safe: **a link permits touching a row; the absence of a link never
permits removing one.** Its companion: **position never decides which target row pairs with which
source row** — not on a run, not to hand out links. Order is the one thing an editor changes freely
in a per-locale list.

Two modes:

| | Update (default) | Rebuild (chosen by the editor) |
| --- | --- | --- |
| Target rows with no link | kept as they are | removed |
| Order | the target's | the source's |
| Paired rows | selected leaves translated, the rest kept | every leaf translated, id kept |
| Source rows with no pair | inserted when the selection touches them, next to their neighbours | inserted in source order |
| Field tree | free choice; rows with no pair selected whole | locked, everything selected |
| Auto-translate | always this mode | never |

### Decisions (ADRs)

#### D1. The link is a hidden text field inside the target row, holding the source row's id

- **Context:** a per-locale target row has an id of its own that no source row shares; the link has
  to live somewhere that survives everything Payload does to a document.
- **Options considered:**
  - a hidden field inside the target row
  - a plugin collection mapping target row ids to source row ids
  - keeping the source row's id as the target row's id
- **Decision:** field `translatorKitSource`, `type: "text"`, `admin.hidden: true`,
  `hooks.beforeDuplicate` returning `null`, carrying the plugin's field mark; the value is the bare
  source row id. Inside the row because versions and restore, draft saves, duplication and export
  all carry the row's own fields; a side table would have to be reconciled by hand with each of
  them, and every missed path is a silently lost link. Keeping the source id collides on insert on
  SQL adapters, where the per-locale rows of all locales share one table. No locale prefix: row ids
  are ObjectIds, unique across locales, so a prefix adds nothing to matching and would be a grammar
  to parse; the case it would serve is R11, and such rows read as unlinked, which R4 makes safe.
- **Consequences:** a new column in each affected row table on SQL adapters — the host runs a
  Payload migration. The field is visible through REST and GraphQL.
- **Reversible:** no — once hosts store data in it, renaming or dropping the field loses every
  link and the next run duplicates every row (R4 bounds the damage to duplicates).
- **Guarded by:** the acceptance suite of build step 1 on SQLite, Postgres and MongoDB — the
  admin-like save and the duplicated-document cases fail if the field stops surviving a save or
  starts surviving a duplication.

#### D2. Only per-locale rows carry the link

- **Context:** shared rows already have one id across locales; adding the field everywhere would
  add a column to every row table of every host.
- **Options considered:**
  - every `array`/`blocks` row in a managed collection
  - only rows whose container or any ancestor is `localized`
- **Decision:** only per-locale rows — container or any ancestor (`group`, named tab, `array`,
  `blocks`) `localized`, the same condition `DataReconciler` computes as `sharedRow === false`,
  evaluated over the raw config at boot. A config-level block (`blockReferences`) used anywhere as a
  per-locale row gets the field in its single definition, so it also appears, unused, where the
  block is a shared row.
- **Consequences:** hosts that keep the recommended regime see no schema change at all. The config
  walk and the reconciler must agree on the condition.
- **Reversible:** no — narrowing the set later drops stored links; widening it later is free.
- **Guarded by:** a unit test over the config walk running the fifteen probe combinations, asserting
  the field appears exactly on the per-locale row types; the same fixtures feed the reconciler's
  `sharedRow` tests, so the two cannot drift silently.

#### D3. The target list is the base of the written list

- **Context:** today the written list is the source list with target values grafted where an id
  matches; for per-locale rows nothing ever matches, so the target is replaced wholesale.
- **Options considered:**
  - keep the source list as the base and graft paired target rows into it
  - make the stored target list the base and patch it
- **Decision:** the stored target list, in its order, is the base. (1) A target row the pairing function
  (D4) pairs with a source row is **paired**: leaves the run selected are replaced
  by their translation, every other leaf keeps its target value. (2) A target row the pairing
  function leaves alone — no link, a link to no source row, a link already claimed by an earlier
  target row, or a different `blockType` — is **left as it is**, id and content. (3) A source row that no target row claims is **inserted** (D6) when the run's
  selection touches any leaf in it or in its descendants — built from the source row, its link set,
  no id of its own; an untouched one is not inserted. Target rows are written with their own ids — the
  measured in-place update. A target row is paired only within the corresponding list of its paired
  parent (the paired per-locale row, or the same shared row). The source base was rejected because
  it cannot keep a target-only row or the target's order without re-deriving the target as the base
  anyway.
- **Consequences:** shared lists keep today's behaviour exactly (their id is the link and their
  order is global). The output order of per-locale lists is now the target's, not the source's.
- **Reversible:** yes — internal to the reconciler; no stored shape depends on it.
- **Guarded by:** reconciler unit tests on the output shape for every row of "The design" table,
  plus the acceptance cases "target-only row survives" and "reorder in the target survives".

#### D4. One function decides which target row pairs with which source row; every part reads its answer

- **Context:** the question "which target row is the translation of which source row" is asked by
  three parts: the reconciler (what to patch, keep, insert), the collector (where the source text of
  a written row is) and the field tree (which source rows have no pair, D10), and by the per-field
  route once R10 is built. The rule is not trivial — link for per-locale rows, id for shared rows, searched only
  within the paired parent, the first claimant wins, the same `blockType` is required, a link naming
  no source row pairs nothing. Re-derived in each part, the answers diverge: a row the reconciler
  leaves alone because its link is already claimed still carries that link, and a collector that
  reads links off rows translates it anyway (seam trace, finding 3). `PayloadFields.language.ts`
  `intoList` today pairs by index, which held only because the reconciler emitted source order.
- **Options considered:**
  - each part reads the link off the row and applies the rule itself
  - one pairing function; the reconciler and the collector both receive its result for the run
  - the reconciler decides and annotates the rows it emits; other parts read the annotations
- **Decision:** one pairing function, the only place the rule lives. Given a source list and a
  target list (and, recursively, the pairs of their parents) it answers, for one document and one
  target locale:
  - for each target row — paired with source row X, or left alone (no link · link claimed by an
    earlier row · link names no source row · `blockType` differs);
  - for each source row — paired, or without a pair.
  A translation run computes this answer once, after reading both locales, and hands the same
  answer to the reconciler and the collector. The field tree calls the same function when the
  panel opens, over the document as it stands then. The collector finds a written row's source
  through the answer, never by reading the link itself, and never by index; the element segment of
  the address stays the source row's id, so selection, receipts and staleness are unchanged.
  Reading links in each part was rejected: finding 3 is that divergence, and every further consumer
  (the tree, the per-field route) would multiply it. Annotating the reconciler's output was
  rejected: the tree does not run the reconciler, so it would need the rule again.
- **Consequences:** a new module with no Payload dependency, beside the reconciler. The earlier
  reading of this decision — "a side map is a second carrier of the same fact the row holds" — was
  wrong: the link is a fact on one row, the pair is a decision over the whole list.
- **Reversible:** yes — internal.
- **Guarded by:** unit tests of the pairing function over every case in its answer (claimed link,
  dangling link, type mismatch, nesting under a paired and under a shared parent); a test that the
  reconciler's output and the collector's targets for the same run agree row for row with one
  answer, including a copied row carrying a claimed link, which must yield no translation target.

#### D5. A row with no pair is translated in full, whatever the selection

- **Context:** an inserted row is built from source values; any of its leaves not selected would
  reach the target untranslated — the reproduced source-text bug.
- **Options considered:**
  - widen the selection to every translatable leaf of every inserted row
  - insert only the selected leaves and leave the rest empty
  - refuse a partial run when it would insert rows
- **Decision:** widen the selection, at any depth of the inserted row; and upward — a touched source
  row whose parent has no pair inserts that parent whole, since a child cannot be written without
  it. Leaving leaves empty writes a
  half-built row and fails required fields; refusing blocks a run whose result is computable.
- **Consequences:** a "stale only" run can translate more than what was behind — exactly the rows
  that had no translation at all.
- **Reversible:** yes.
- **Guarded by:** the acceptance case "the stale rule never writes source text", which asserts no
  leaf of the target equals its source value after a partial run.

#### D6. An inserted row goes after the pair of its nearest preceding source sibling

- **Context:** a source insertion has no target position of its own.
- **Options considered:**
  - always at the end of the target list
  - next to the pair of its nearest source neighbour
- **Decision:** after the pair of the nearest preceding source sibling; if none is paired, before
  the pair of the nearest following one; if none is paired, at the end. No target row moves.
- **Consequences:** a source block inserted in the middle appears in the middle of the target.
- **Reversible:** yes.
- **Guarded by:** a reconciler unit test inserting at the start, middle and end of the source list.

#### D7. The name is plugin-prefixed, marked, and checked at boot in column form

- **Context:** Payload does not catch two names that map to one column: SQLite silently stores one
  value in both, Postgres fails on the first insert.
- **Options considered:**
  - a plugin-prefixed fixed name with a boot-time clash check
  - a host-configurable name
  - an underscore-prefixed name
- **Decision:** `translatorKitSource`. Not underscore-prefixed (Payload's own space: `_status`,
  `_order`, `_parent_id`, `_path`, `_locale`), not `blockName`. The plugin recognises its own field
  by the field mark, as `isPluginField` already does. The clash check looks through `row`,
  `collapsible`, unnamed group and unnamed tab, and compares names after Payload's column
  conversion; a clash throws at boot. No rename option until a host needs one: adding it later is
  not breaking, and a rename carries D1's duplication cost.
- **Consequences:** the existing `hasFieldNamed` (`PluginConfigBuilder.ts:70`) does not look through
  presentational containers either; the same helper serves both.
- **Reversible:** no — the name is stored data.
- **Guarded by:** a boot test per adapter with a host field `translator_kit_source` in a per-locale
  block, and one with `translatorKitSource` inside a `row`, both expecting the boot to fail.

#### D8. A list with no links at all is a question for the editor, not a guess

- **Context:** a per-locale target list in which no row carries a link has three origins the plugin
  cannot tell apart — translated before links existed, a duplicated document (links cleared by D1's
  hook), or rows the editor rebuilt by hand. Update mode would insert every source row beside the
  existing ones and double the list; rebuilding would delete rows that may be the editor's own.
- **Options considered:**
  - treat them as unlinked — the list doubles, the editor cleans up by hand
  - hand out links by position when the shapes match, rebuild otherwise
  - recognise legacy lists by a mark in the receipts and rebuild only those
  - ask the editor: rebuild, or add beside
- **Decision:** ask, in the field tree and only there (D12). A run that carries no answer for such a
  list — Update, a whole-document Translate, auto-translate, a batch with the default answer —
  leaves it as it is, and the locale's row says the list was skipped and where to choose. The
  question never takes the place of the locale's status or its actions: a list nobody touched must
  not block the update of the fields around it. A list is asked about only when the source holds a
  row a run could add; with nothing to add there is nothing to decide. Position was rejected as a way to hand out links: a same-type swap pairs the wrong rows
  and the wrong link is followed for good. A receipt mark was rejected: a duplicated document and a
  list rebuilt by hand have receipts too, and the mark would still guess.
- **Consequences:** the first run on each legacy document asks once; after a rebuild every row
  carries a link and the question never returns for that list. Hosts without receipts behave the
  same — the question needs no receipts.
- **Reversible:** yes.
- **Guarded by:** the acceptance cases "a list with no links is not changed by Update without an
  answer", "auto-translate skips it and the locale row says so", "Rebuild on it writes every link",
  and a reconciler case where an empty source list raises no question.

#### D9. Rebuild makes the whole target document a translated mirror of the source

- **Context:** an editor who wants a clean translation needs one action that discards what the
  target holds; Update by design never removes a target row.
- **Options considered:**
  - a rebuild scoped to one list
  - a rebuild of the whole target document
- **Decision:** the whole document. Every translatable leaf is translated; every per-locale list
  takes the source's rows and order; a target row paired with a source row keeps its id (references
  to it survive) and takes its source position; target rows with no link, a dangling link or a
  claimed link are removed; every row written carries its link. A field that is not translated
  keeps the target's value in a paired row, as in Update: the plugin rewrites text, never a
  host's choices, references or media; it fills such a field from the source only where the
  target's is empty, and a row inserted from the source carries the source's. A source row of a
  block type the config no longer has is not written — by this mode, by a list's replace answer
  (D12) or by Update: nothing in it can be translated, and copying it would put source text in
  the target. "Translate anew" has this one
  meaning wherever it appears — the locale's actions menu and the collection panel. A list-scoped
  rebuild as a run mode was rejected as a second meaning for the same action; replacing one list
  with no links is an answer given to that list in the field tree (D12), not a mode.
- **Consequences:** target-only rows and hand edits to translated text anywhere in the document are
  lost — the editor chose that. The confirmation says so in full: every translated text is
  replaced, blocks only the target has are removed, fields that are not translated keep their
  values. The collection panel asks the same before it sends a run that translates documents anew —
  the "Translate anew" option, or "Translate them anew" for documents whose blocks have no links.
- **Reversible:** yes — a run option.
- **Guarded by:** an acceptance case running Rebuild on a target with a target-only row, a reordered
  pair and a hand edit, asserting the result equals a translated copy of the source with the paired
  ids kept.

#### D10. The field tree locks in one case only

- **Context:** the tree is built from the source document (`get-document-state/documentTree.ts`),
  so a target row with no source never appears in it; but a selection inside a source row with no
  pair translates more than was ticked (D5).
- **Options considered:**
  - let the tree stay free and report the widening after the run
  - lock what the run will do anyway
- **Decision:** a leaf ticked inside a source row with no pair selects and locks every leaf of that
  row, and of each ancestor row with no pair, with a note that the row is missing from the target
  and will be added whole. Nothing else is locked, save a list with no links once picked (D13). Rebuild needs no lock: it is an action with a
  confirmation, not a mode of the tree.
- **Consequences:** the server that builds the tree must know which source rows have a pair — it
  calls the pairing function (D4) over the document as it stands when the panel opens.
- **Reversible:** yes.
- **Guarded by:** a component test of the tree over a document with an unpaired row and over
  Rebuild; an integration test that the tree's pairing answer matches the run's.

#### D11. Rebuild and the no-link answer are run options, offered on the document and on the collection

- **Context:** Rebuild (D9) and the answer to a list with no links (D8) must be reachable for one
  document and for a collection batch, and auto-translate must have a fixed answer.
- **Options considered:**
  - document panel only
  - request options, surfaced in the document panel and the collection panel alike
- **Decision:** two options on the enqueue request: `rebuild` (boolean, default false) and
  `unlinked_lists` (`"skip"` · `"append"` · `"rebuild"`, default `"skip"`). Auto-translate always
  sends the defaults. Where they appear:
  - **Document panel, per locale:** "Translate anew" in the locale's actions menu, with a
    confirmation naming what is lost (every translated text replaced, target-only blocks
    removed) and what is kept (fields that are not translated). The locale keeps its own status and actions; a list with no links adds a note to the
    row — skipped by runs without an answer, choose in the fields (D8).
  - **Field tree:** a source row with no pair is selected whole and marked "missing in <locale> —
    added whole" (D10); a list with no links carries its two answers (D12).
  - **Collection panel:** what to translate — only what is behind · everything · translate anew;
    and "Documents whose blocks have no links": skip (default) · add beside · translate anew.
    Skipped documents are listed in the result as needing a decision.
  - **Collection list:** the translation column shows "needs a decision" for such a document.
- **Consequences:** the request contract gains two optional members (additive). The no-link answer
  is per run, not stored: a list keeps asking until a run writes links into it.
- **Reversible:** yes — optional request members with defaults equal to today's behaviour.
- **Guarded by:** a route test that both options default as stated and that auto-translate never
  sends a non-default; the acceptance cases of D8 and D9 run through the request options.

#### D12. A list with no links is answered per list, in the field tree

- **Context:** D8 asks the editor about a list with no links. The common case after an upgrade is a
  list translated before links existed: adding beside doubles it, and "Translate anew" (D9) fixes
  it only by re-translating the whole document. One answer per run cannot serve a document with two
  such lists that need different answers.
- **Options considered:**
  - one answer per run (`unlinked_lists`), offered as locale actions
  - one answer per list, given where the list is picked
- **Decision:** per list, in the field tree. A list with no links is tagged with the number of
  blocks the locale has, and picking it asks for
  one of two answers: add the source's blocks beside the locale's own, or replace this list's blocks
  with the source's, translated (paired ids are kept, every block written carries its link, every
  field of the list is translated). Neither is preselected — adding doubles a list translated before
  links existed, replacing removes blocks the editor wrote — and the tree's translate action waits
  until every picked list has its answer. The answers travel on the document enqueue request as
  `unlinked_list_answers` (list address → `"append"` · `"replace"`) and are stored with the run;
  a list without an answer is skipped (D8). The chosen answer is stated in both counts ("2 English
  blocks are added after these 3"), which the document state reports per list as the source rows a
  run could add and the rows the locale has. The collection panel keeps the single per-run answer of
  D11, because one batch covers documents whose lists the editor has not seen.
- **Consequences:** the reconciler takes a per-list answer beside its run mode; the client finds a
  list's node in the tree from the list address the document state reports.
- **Reversible:** yes — an optional request member.
- **Guarded by:** a reconciler case per answer; a panel test that translating waits for the answer
  and sends it; an integration case that "replace" on one list leaves a second list and the plain
  fields as they are.

#### D13. A per-locale list is picked field by field

- **Context:** before links, a partial run inside a list whose rows are the locale's own wrote
  source text into the leaves left out and changed the rows' ids, so the field tree offered such a
  list as one checkbox, "translated as a whole". Links (D1, D4) take that cause away: a run pairs
  each target row with its source row and writes only the leaves picked. The rule also stood only
  where the list itself is `localized`; a list made per-locale by a localized group or named tab was
  already picked field by field.
- **Options considered:**
  - keep the single checkbox for a list that is itself `localized`
  - pick every per-locale list field by field, as a group
- **Decision:** field by field. The document tree no longer has a whole-list node: the outermost
  list along a path whose rows are the locale's own — `localized` itself or under a localized
  ancestor — is a node of kind `own-rows`, which holds children like a group and lets the panel say
  once that the locale has its own blocks there. A list with no links (D8) is the one exception that
  stays whole: picking any leaf of it picks and locks every leaf of it, because both answers of D12
  act on the whole list. The "added whole" note stays for a missing source row (D10) only.
- **Consequences:** the wire tree changes kind (unreleased, on the 1.0 branch); every reader of a
  node's children treats `own-rows` as a group.
- **Reversible:** yes.
- **Guarded by:** a document-tree case for both ways a list becomes per-locale; a field-tree case
  for a partial pick and for the lock of a list with no links; an integration case that a partial
  run inside a linked per-locale list keeps the locale's values in the leaves left out.

#### D14. The field control follows the link

- **Context:** the per-field Translate control sends the field's form path, which counts rows by
  position, and the server reads the source value at the same path. Inside a per-locale list the
  position names a different row in each locale, so the route refused every such field.
- **Options considered:**
  - keep refusing inside per-locale lists
  - send the row ids from the form instead of positions
  - map the path on the server: the target row at that position, its link, the source row with that
    id
- **Decision:** map on the server. The route reads the document in the locale being edited, and at
  every per-locale list the path crosses replaces the target row's position with its pair's
  position in the source, by the pairing function (D4). A row with no pair — no link, a link to a
  deleted row, a link another row already claims, a block of another type, or a row not yet saved —
  answers `noop` with the reason `unpaired-row` and a message naming which; the control is disabled
  with that message. A list per-locale through an ancestor is mapped too, where today it is read by
  position.
- **Consequences:** the route makes a second read, of the target locale. The path counts the
  saved rows, as it already does in shared lists: rows moved in the form and not saved map by their
  saved positions.
- **Reversible:** yes.
- **Guarded by:** route integration cases on three adapters for a paired row whose position
  differs between locales, for a row under a localized group, and for each kind of row with no pair.

### Requirement coverage

| Req | Covered by |
| --- | --- |
| R1 | D1, D3.3 |
| R2 | D3.1, D3.2 |
| R3 | D3.3, D5 |
| R4 | D3.2 (unlinked, dangling and duplicate links are left alone) |
| R5 | D2, D3 scope of the search; the fifteen-combination probe |
| R6 | D7 |
| R7 | D8 |
| R12 | D9 |
| R13 | D10 |
| R12, R13 surfaced | D11, D12 |

### Build sequence

1. **Acceptance tests, red** — the cases of "The design" table plus: hand edit survives a run whose
   source row did not change; target-only row survives; reorder in the target survives; a copied
   row is left alone; a deleted source row leaves its target row alone; duplicated document; the
   nested combinations of the probe; an untouched unpaired row not inserted; a list with no links
   asks and is not changed without an answer; Rebuild mirrors the source with paired ids kept; the
   stale rule never writes source text. On SQLite, Postgres and MongoDB
   · covers: R1, R2, R3, R4, R5, R7, R12 · incremental
2. **Schema contribution** — the field, its mark, the boot-time clash check (D1, D2, D7)
   · covers: R1, R5, R6 · incremental
3. **Reconciler** — target as base, insertion position, the no-link question, Rebuild (D3, D6, D8,
   D9)
   · covers: R2, R4, R7, R12 · incremental
4. **Pairing, collector and selection** — the pairing function, the collector reading its answer,
   widening for inserted rows (D4, D5)
   · covers: R3 · incremental
5. **Field tree and run options** — the request options, the document and collection panels, the
   tree's locks (D8, D9, D10, D11)
   · covers: R12, R13 · incremental
6. **README note** on the migration a host must run — text proposed to the owner, not written by
   the build
   · covers: R1 · incremental

### Open questions / unresolved

- How a row left alone because its source row was deleted is reported to the editor, if at all.
- Behaviour under `allowLocalizedWithinLocalized` (MongoDB legacy) is unprobed.
- Seam trace finding 5 is not decided here: the concurrent-edit blast radius belongs to the separate
  design on concurrent editing. Findings 1 and 2 are answered by D8 and D9, findings 3 and 6 by D4,
  finding 4 is accepted as stated under Accepted deviations; finding 7 needs no change — Payload's
  row lists are `array` and `blocks`.
- Out of this design: restoring an older version of the target puts back untranslated text while
  receipts still read "up to date". It applies to every field, not only rows, and needs its own
  design.

### Accepted deviations

- The stale-rule bug (consequence 1) is not patched separately on the current line: it is fixed by
  D3 and D5 in the next major, together with the rest of this design.

- Staleness follows the source only. A row the editor removed from the target does not make the
  target "behind", and status and the `stale` rule never read the target for it. Counting a source
  row with no pair as behind was rejected: the plugin cannot tell a row removed on purpose from one
  removed by accident, and every "only what is behind" run would bring back rows removed on purpose.
  Consequences, under D3's "inserted only when the selection touches it":
  - a full Update run touches every source row, so it brings back target rows the editor removed;
  - a `stale` run brings back a removed target row only when its source row changed since the last
    translation — the source moved, so the translation is behind;
  - a `stale` run never brings back a removed row whose source did not change, whatever else changed.
  (Seam trace, finding 4.)
- In Update, a broken link produces a duplicate row in the target. Chosen over any rule that could
  remove a row the plugin cannot prove it owns; Rebuild is the editor's way out.
- Hosts with per-locale rows run a migration.

### Rejected / grafted (for the record)

- **Pair by position, type, field overlap or content similarity** — rejected in the 2026-06-12
  design; nothing here changes that analysis. Position is also rejected as a one-time way to hand
  out links (D8).
- **Keep the source row's id in the target row** — collides on insert on SQL adapters, where
  per-locale rows of all locales share one table.
- **A plugin collection mapping target row ids to source row ids** — needs stable target ids (which
  D3 now gives) but must be reconciled by hand with restore, duplication and every write the plugin
  does not see.
- **Stop deleting target rows without adding links** — every run would append a full second copy of
  the list.
- **Refuse to translate per-locale lists** — safe but leaves the confirmed requirement unmet.
