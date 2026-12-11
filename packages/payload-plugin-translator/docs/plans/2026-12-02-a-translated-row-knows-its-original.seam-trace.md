## Seam trace — a translated row knows its original

Source: `docs/plans/2026-12-02-a-translated-row-knows-its-original.design.md`
Saved: `docs/plans/2026-12-02-a-translated-row-knows-its-original.seam-trace.md`
Model: 8 parts · 10 seams (5 global) · 4 shared values
Confirmed by: the owner, with three corrections — concurrent editing between read and write is an
accepted limitation with its own future design; the legacy rule is traced as written; API clients
are in scope. Two facts were added after the adversarial pass, from code: one run per document at a time,
and draft-aware read/write.
Lenses: data-model, concurrency, contract, evolution, structure · stack packs: headless-cms
Runs: runtime + growth
Scenarios: 8 traced · kinds skipped: actor — the link changes no access decision, the requester's
write is checked on the data as today; cold — covered by T1 with an empty target
Growth axes: 3 traced · none cut
Adversarial pass (given the model only): 9 runtime + 4 growth breaks returned · 7 admitted (merged into findings) · 6 dropped (listed below)

### Resolution in the design

- Findings 1 and 2 — answered by D8 (a list with no links is a question for the editor; position
  never hands out links) and D9 (the rebuild mode).
- Findings 3 and 6 — answered by D4 (one pairing function, read by the reconciler, the collector
  and the field tree) and D3 (a pair requires the same `blockType`).
- Finding 4 — accepted by the owner: staleness follows the source only; recorded under the
  design's Accepted deviations with its consequences.
- Finding 5 — left to the separate design on concurrent editing.
- Finding 7 — dropped: Payload's row lists are `array` and `blocks`; no change to the design.

### The worry — does the design stop losing target data?

Partly. For the ordinary cases the design was written for — hand edits, target-only rows, reorder in
the target, rows copied in the admin, a deleted source row, a provider failure — the traces close
(T1, T3, T7; adversarial pass confirmed S2 duplicate-row and S7 retry). Four places still lose or corrupt
target content, all at edges the design names but does not close: the legacy rule (D8), the
document-duplicate hook (D1), the pairing rule being re-applied by a second part (D3/D4), and
status that cannot see the target (D5).

### Findings

#### 1. half-done — the legacy rule fires on lists that are not legacy, and deletes or overwrites the editor's own rows

Seam: Reconciler (S5→S6) · Scenarios: T6 step 1, T6b; adversarial pass B1 steps 1–5
At that step: de `[h1 hero "Eigener Held", h2 cta "Eigener CTA"]`, no links, because the editor
deleted every linked row (T6); or B's de after duplicating document A, all links cleared by
`beforeDuplicate: null` (B1). "Non-empty and no link" is the only test D8 has.
Relies on: "a non-empty per-locale target list in which no row carries a link" means "translated
before links existed" — UNSTATED; nothing in the model records that a list predates links.
Consequence: same shape → the editor's rows are adopted and overwritten with translations (T6);
different shape → "rebuilt as today", and a row with no link is deleted (T6b: `h1` gone; B1:
"DE only" gone). R4 — "the absence of a link never permits removing a row" — is broken on a routine
action (duplicate document).
Decision needed: how a list is recognised as legacy (a per-document, per-locale record that links
were never written, rather than the absence of links); and what document duplication does with links
— clear (falls into this rule), keep (every row dangles, every row duplicates), or remap old row ids
to new ones (needs a collection-level duplicate hook) — design decision, reopens D8 and D1.

#### 2. half-done — positional adoption of a legacy list bakes a wrong pairing in for good

Seam: Reconciler · Scenario: T5 step 2
At that step: en `[a1 hero "Alpha", a2 hero "Bravo"]`, legacy de `[x1 hero "de:Bravo-reviewed",
x2 hero "de:Alpha-reviewed"]` → shape matches → links x1=a1, x2=a2.
Consequence: a partial run writes `[x1 "de:Bravo-reviewed" link=a1, x2 "de:Bravo-2" link=a2]` — the
target shows Bravo twice, the reviewed Alpha translation is gone, and every later edit of a1
overwrites x1, which holds Bravo. No step detects or repairs the link.
Decision needed: whether adoption is allowed on a partial run at all, or the adopting run must
translate the whole list so that each row's content matches its new link — design decision, reopens D8.

#### 3. mismatch — a row "left as it is" is translated anyway because it still carries a link

Seam: Reconciler → Collector (S6) · Scenario: T4 steps 1–3; adversarial pass B7
At that step: script-saved de `[x7 link=a1, c1 "de:Alpha (promo copy, edited)" link=a1, x9 link=a2]`;
Reconciler leaves `c1` as it is (link already claimed) but `c1` keeps `link=a1`; Collector reads the
link off the row and collects `c1` under address `a1.heading`.
Guarantee: "rows left as they are unchanged" · Assumption: "a row with a link is paired with the
source row the link names".
Consequence: `c1` is overwritten with "de:Alpha" — the script's edited copy loses its text. Same
seam, B7: a link whose source row now has a different `blockType` (id reused by a migration) is
paired anyway; the translated leaf has no field to land in, the receipt says answered, the target
never changes. A link naming no source row is not stated either (B3).
Decision needed: who owns the pairing decision — the Reconciler alone, with the Collector consuming
its result (which D4 rejected as a "side map"), or both re-deriving it; and whether a pair requires
the same `blockType`, as today's `matchElementById` does — design decision, reopens D4 and D3.

#### 4. owner-missing — status and the stale rule cannot see the target, so missing or undone translations read as "up to date"

Seam: Receipts → Run (S4), Receipts → Editor (S9) · Scenarios: T2 steps 1–3, T2b; adversarial pass B6, B1 step 2
At that step: en unchanged, de `[x7 link=a1]` after the editor deleted `x9 link=a2`; drift = `[]`;
the run ends "rules-kept-nothing" before the Reconciler runs, so D5's insertion of `a2` never happens.
B6: restoring a version puts "MANUAL" back into `x7`; receipts still match; status "up to date".
B1: a fully translated duplicated document reads "behind".
Guarantee (S9): "up to date = every source leaf's receipt matches its fingerprint" · Assumption
(Editor): "up to date = de holds a translation of everything en holds".
Consequence: the editor sees "up to date" on a target missing a block, or holding untranslated text;
"translate what is behind" does nothing; the block returns only if an unrelated source edit makes
the selection non-empty (T2b).
Decision needed: whether, for per-locale lists, "behind" includes "a source row no target row is
linked to" — which makes the stale rule read the target — or the design accepts receipts as
source-only and says so — design decision, reopens D5. The version-restore case (B6) predates this
design and applies to every field.

#### 5. race — the accepted read-then-write limitation reaches shared structure in every locale, not only the target

Seam: Run → Payload (S3/S7) · Scenario: adversarial pass B9
At that step: shared list `[s1, s2]` read at T0; the editor adds `s3` in en and saves; at T1 the run
writes the whole document with `[s1, s2]`; `s3` is absent and is deleted.
Consequence: the editor's new shared row disappears from every locale. T8 framed the limitation as
"a de edit reverted"; the blast radius is wider. Predates this design.
Decision needed: input for the separate design on concurrent editing (re-read before write) — the
owner; not this design.

#### 6. growth — the pairing rule has no owner: two parts hold it now, four after the next two features

Axis: G1 + G2 · rows G2.1–G2.3, adversarial pass G1 and G2 tables
At that step: pairing (link for per-locale, id for shared, scoped to the paired parent, first claim
wins, plus the legacy position rule) is held by Reconciler and Collector (2); a de-reading selection
rule ("only empty leaves") or the per-field route adds a third; per-row status a fourth. The legacy
rule follows it 1 → 2 → 3.
Consequence: every feature that touches a per-locale row re-implements pairing; findings 3 and 4
are the first two disagreements this produces.
Decision needed: one part that owns "which target row is which source row" and that every consumer
asks — design decision, reopens D4.

#### 7. growth — Payload's "keep the hidden value by row id" is a property of `array` and `blocks`, not of every field that stores rows

Axis: G3 · adversarial pass G3 table
At that step: a third-party field that stores rows saves its whole value from its own admin
component; nothing guarantees the hidden key survives, or that rows have ids.
Consequence: links wiped on every editor save; every run falls into the legacy rule (finding 1).
Each new kind needs its own S2 and S7 guarantees — 5 rows per kind, not one registration.
Decision needed: declare per-locale rows of `array` and `blocks` the only supported carriers of
links, and leave any other row-holding field to today's behaviour — design decision, reopens D2.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why — smell or step |
|---|---|---|---|---|---|---|
| G1 selection rule | "only empty leaves" → "named in a comment" | 1 → 1 for source-only rules; 3 → 4 for rules about the target | S4 for target-reading rules | criteria registry | registered (source-only) · entangled (target-reading) | pairing rule re-held per rule (finding 6) |
| G2 consumer of pairing | per-field route → per-row status | 2 → 3 → 4 holders of the pairing rule | field-route request, S9 | none — each re-derives | entangled | central switch smell |
| G3 row-holding kind | third-party field → new Payload type | 5 → 5 per kind | S2, S7 per kind | kernel classification | invasive | S2/S7 guarantees are per kind (finding 7) |
| (unlisted) source locale of a run | de → fr | 4 parts + S1 | S1 field shape, receipt addresses | — | out of scope (design R11) | link stores an id, not its locale |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Central switch | pairing rule in Reconciler (D3) and Collector (D4) | 2 parts now, 4 projected | same rule kept in 2+ parts | findings 3 and 6 |
| Orphan value | the link (table 3): Run sets it, Payload keeps/clears it, API clients write any value | 3 writers, no part that validates it | a shared value with two owners | finding 3 (T4), dropped break B2 |

### Seams that held

| Seam | Scenarios run through it | Result |
|---|---|---|
| S1 | clash in column form; field present on rows the run never links | held |
| S2 duplicate-row, delete/restore of a de row | adversarial pass; T3 | held — copies lose the link, restored rows regain it by id |
| S3→S7 ordinary path | T1, T1 with empty target | held — order kept, target-only row kept, insertion placed by D6 |
| S7 retry after a landed write | T1 step 7; adversarial pass | held — inserted row carries its link, the retry pairs it |
| Collector per-value failure | T7; adversarial pass (all leaves of a row failing) | held — source text visible until the next run, receipt marks it behind |
| R4 duplicates | T3, B2, B3 | held as designed — duplicate, never loss |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| B2 clone script carries another document's links → duplicates and permanent orphans | design, Accepted deviations: "a broken link produces a duplicate row"; orphan reporting is design open question 2 |
| B3 en row deleted and recreated → orphan + duplicate | same accepted deviation; the unstated "link names nothing" case is folded into finding 3 |
| B4 two overlapping runs make receipts lie | table 2 note: at most one run is owed per document at a time (enqueue turns the second away as busy) |
| B5 receipts fail after a landed write, a reviewed text is later overwritten | not introduced by this design: write/receipt ordering is unchanged by D1–D8 and applies to every leaf today; the link part converges (T1 step 7) |
| B8 a draft goes live through the run | table 2, S3/S7: read the latest version, write into the draft layer unless the request asks to publish — existing draft-safe behaviour |
| Unlisted axis, source locale | design R11, out of scope; R4 bounds the outcome to duplicates |

### Open questions

1. Are receipts copied when a document is duplicated? — B1, finding 4 · assumed: no (outcome of B1 is the same either way)
2. Does restoring a version keep per-locale row ids on SQL adapters? — finding 4 (B6), every link after a restore · assumed: yes
3. Behaviour under `allowLocalizedWithinLocalized` (MongoDB legacy) — not traced

### Not knowable from the model

- Real admin behaviour for the hidden field (form state, duplicate-row) — settled from `@payloadcms/ui` source and an API imitation; a browser check settles it.
- Whether a collection-level duplicate hook can see the old→new row id mapping needed to remap links (finding 1) — read Payload's duplicate operation.
- Whether third-party row-holding fields preserve unknown keys (finding 7) — per field; read their admin component.

### Next

A design revision reopening D1, D3, D4, D5, D8 and D2.


### The model (as confirmed), scenarios and traces

#### Model

##### 1. Parts

| Part | Responsibility | Runs |
|---|---|---|
| Editor | edits source (en) and target (de) in the admin; duplicates rows and documents; reads translation status | browser |
| Payload | stores documents, per-locale rows with their ids, versions; keeps a hidden field's stored value for a row matched by id when the save omits it; runs `beforeDuplicate` on document duplication | server + database |
| API client | any writer of `de` that is not the admin form: import script, migration, another plugin, REST/GraphQL consumer. Receives the hidden field on read and may send it back | server or third party |
| Schema contribution | at boot, adds the link field to every per-locale row type; fails boot on a name clash | server boot |
| Run | accepts a request, selects leaves, reads en and de (latest version), calls Reconciler and Collector, writes de, writes receipts | server job |
| Reconciler | builds the written list: target list as base; paired rows patched, unclaimed source rows inserted, others left as they are; legacy rule for lists with no links | pure function |
| Collector | for each written row finds its source row (link for per-locale, id for shared); collects selected leaves plus every leaf of inserted rows; provider call; writes answers into the written list | pure function + provider |
| Receipts | per (document, target locale): for each source leaf address, the source fingerprint it was last translated from; answers "which source leaves drifted"; feeds status | server + plugin collection |

##### 2. Seams (★ global)

| # | From → to | What crosses | Mode |
|---|---|---|---|
| S1 | Schema contribution → Payload | field `translatorKitSource { type: text, hidden, beforeDuplicate: null }` in per-locale row types | boot |
| S2 ★ | Editor → Payload | save of de rows without the hidden field; duplicate-row = copy with new id; duplicate-document | sync |
| S2a ★ | API client → Payload | save of de rows, possibly with `translatorKitSource` values | sync |
| S3 ★ | Run → Payload | read en and de, latest version (draft if one exists) | sync, time T0 |
| S4 | Run → Receipts | "which source addresses drifted" → `LeafAddress[]` (source row ids in the address) | sync |
| S5 | Run → Reconciler | `{ source: en, target: de, selection: LeafAddress[] }` | call |
| S6 | Reconciler → Collector | written list; rows carry `id` (own, for target rows), `translatorKitSource` (paired, inserted, and rows left as they are keep whatever they had) | call |
| S7 ★ | Run → Payload | `update(de, whole document data)` into the draft layer, or published when the request asks to publish; rows with own ids; inserted rows without id | sync, time T1 = T0 + provider latency |
| S8 | Run → Receipts | per source address: answered / failed | sync, after S7 |
| S9 ★ | Receipts → Editor | per locale: "behind" / "up to date" | read |

At most one run is owed per document at a time: a second request for a document with a run in flight is turned away as busy.

Run order: S4 (only for rule filters) → if the selection is empty the run ends with "rules-kept-nothing" and nothing below happens → S3 → S5 → S6 → provider → S7 → S8.

##### 3. Shared state

| Value | Writers | Readers | How a reader learns of change |
|---|---|---|---|
| de rows (id, content, link) | Editor, API client, Run | Run, Editor | Run reads once at T0 |
| en row ids | Editor, API client, Payload (new ids on copy / duplicate) | Run (via link match), Receipts (addresses) | read per run |
| link value | Run (sets), Payload (keeps by row id, clears on document duplicate), API client (may send any value) | Reconciler, Collector | read per run |
| receipts | Run | S4 criterion, S9 status | read per request |

##### 4. Promises

| Seam | Provider guarantees | Consumer assumes | Knowledge across |
|---|---|---|---|
| S1 | Field exists exactly on per-locale row types; boot fails on a clash in column form | Reconciler/Collector: every per-locale row can hold a link | Schema contribution and Reconciler share the per-locale condition |
| S2 | Hidden field kept for a row whose id matches; a copied row (new id) has none; duplicate-document clears it | Reconciler: a link exists only on a row the Run created or adopted | — |
| S2a | Payload stores whatever value is sent | Reconciler: a link names the source row this row translates | — |
| S3 | latest de at T0; no other run of this document is in flight | Reconciler: "left as it is" = write the row as read at T0 | Run does not see writes between T0 and T1 (accepted limitation, separate design) |
| S4 | drifted = source fingerprint differs from receipt; nothing about de's content | Run: empty answer = no work for this document/locale | Receipts know nothing of de rows |
| S5 | — | Reconciler: selection addresses use source row ids | — |
| S6 | Reconciler: paired rows patched, inserted rows carry link and no id, rows left as they are unchanged | Collector: a row with a link is paired with the source row the link names; a row with no link yields nothing | Collector re-applies the pairing rule (link / shared id / scope of parent) |
| S7 | Payload: own-id rows updated in place, no-id rows inserted, rows absent from the data are deleted | Run: writing the whole list as built is safe | — |
| S9 | "up to date" = every source leaf's receipt matches its fingerprint | Editor: "up to date" = de holds a translation of everything en holds | — |

##### 5. Growth axes

| Axis | Frequency | Next instance | The one after |
|---|---|---|---|
| G1 selection rule | occasional | rule "only empty leaves" | rule "only leaves an editor named in a comment" (proposed) |
| G2 a consumer of row pairing | per feature | the per-field route translating a leaf under a per-locale list (R10) | per-row status in the admin ("this block is behind") (proposed) |
| G3 a container kind that holds rows | rare | a field from a third-party plugin storing rows (proposed) | Payload adding a new list-like field type (proposed) |

#### Scenarios

1. T1 path — full run after a source edit and a source insertion
2. T2 edge/worry — stale run after the editor deleted a linked de row, en unchanged
3. T3 edge — the editor deleted a de row and recreated it by hand
4. T4 edge — an API client copies a de row together with its link
5. T5 edge — legacy list, two rows of one type swapped in de, then a stale run
6. T6 edge — linked rows all deleted by the editor, only hand-made rows remain
7. T7 failure — the provider fails one leaf of an inserted row
8. T8 interleave — editor saves de between T0 and T1 (accepted limitation, traced for the record)

Skipped kinds: actor — the link changes no access decision; the requester's write is checked on the
data as today. cold — covered by T1's first-run variant (empty de, everything inserted).

#### Traces

##### T1 — path
Stored: en `[a1 hero "Alpha", a2 hero "Bravo-3", a3 cta "Charlie"]`; de `[x7 hero "MANUAL" link=a1, x8 cta "DE only" link=—, x9 hero "de:Bravo-2" link=a2]`; receipts: a1, a2 (hash of "Bravo-2"). Trigger: full run (no filter).

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Run | select | selection = a1.heading, a2.heading, a3.caption | — | — | — |
| 2 | Run→Payload | read | en, de as stored | — | S3 | read fails → run fails, nothing written |
| 3 | Reconciler | build | x7 paired a1; x8 left; x9 paired a2; a3 unclaimed → insert after x9 (pair of a2) | list `[x7, x8, x9, new(link=a3)]` | S5 | — |
| 4 | Collector | collect | x7←a1 "Alpha", x9←a2 "Bravo-3", new←a3 "Charlie" | 3 texts | S6 | — |
| 5 | Collector | apply | x7 "de:Alpha", x9 "de:Bravo-3", new "de:Charlie" | — | provider | see T7 |
| 6 | Run→Payload | write | `[x7, x8, x9, {link:a3}]` | de `[x7 "de:Alpha", x8 "DE only", x9 "de:Bravo-3", y1 "de:Charlie" link=a3]` | S7 | write fails → nothing stored, receipts not written, retry re-reads |
| 7 | Run→Receipts | record | a1, a2, a3 answered | all up to date | S8 | fails after write → retry re-reads de, a3 now paired (no duplicate) |

End: x8 kept, order kept, "MANUAL" overwritten (full run = overwrite by request). Holds.

##### T2 — stale run after a linked de row was deleted (worry)
Stored: en `[a1 "Alpha", a2 "Bravo"]` unchanged since last run; de `[x7 "de:Alpha" link=a1]` (editor deleted x9 link=a2); receipts a1, a2 match. Trigger: "translate only what is behind".

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Run→Receipts | ask drift | fingerprints a1, a2 = receipts → `[]` | — | S4 | — |
| 2 | Run | empty selection | ends "rules-kept-nothing" | nothing read, nothing written | UNSTATED: empty drift ⇒ no work | — |
| 3 | Receipts→Editor | status | de "up to date" | editor sees "up to date"; de lacks a2 | S9 | — |

Variant 2b: en a1 also edited → selection = [a1.heading] non-empty → run proceeds → Reconciler: a2 unclaimed → insert, D5 widens → de `[x7 "de:Alpha-2", new "de:Bravo" link=a2]`. Whether the deleted row returns depends on an unrelated edit.

##### T3 — de row deleted and recreated by hand
Stored: en `[a1, a2 "Bravo"]`; de `[x7 link=a1, z1 hero "Bravo DE handmade" link=—]`. Trigger: full run.

| # | Part | Does | Crosses / changes | State after | Relies on |
|---|---|---|---|---|---|
| 1 | Reconciler | build | x7 paired a1; z1 left (no link); a2 unclaimed → insert after x7 | `[x7, new(link=a2), z1]` | D3, D6 |
| 2 | Run→Payload | write | | de `[x7, y2 "de:Bravo" link=a2, z1 "Bravo DE handmade"]` | S7 |

End: duplicate of the Bravo block in de, editor's text kept. R4 as designed. Status before the run said "up to date" (same as T2 step 3).

##### T4 — API client copies a row with its link
Stored: en `[a1 "Alpha", a2 "Bravo"]`; script saves de `[x7 "de:Alpha" link=a1, c1 "de:Alpha (promo copy, edited)" link=a1, x9 link=a2]`. Trigger: full run.

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Reconciler | build | x7 claims a1; c1 link a1 already claimed → left as it is (keeps link=a1); x9 paired a2 | `[x7, c1(link=a1), x9]` | D3.2 | — |
| 2 | Collector | collect | reads link off each row: x7→a1, **c1→a1**, x9→a2; address of c1's leaf = a1.heading, which is selected | 3 targets, two share address a1.heading | S6 "a row with a link is paired" | — |
| 3 | Collector | apply | c1 heading := "de:Alpha" | c1 overwritten | — | — |
| 4 | Run→Payload | write | | de `[x7 "de:Alpha", c1 "de:Alpha", x9 ...]` — the script's edited copy lost its text | S7 | — |

MISMATCH at S6: Reconciler guarantees "left as it is unchanged"; Collector assumes "a row with a link is paired".

##### T5 — legacy list with a same-type swap, then a stale run
Stored: en `[a1 hero "Alpha", a2 hero "Bravo"]`; legacy de (no links) `[x1 hero "de:Bravo-reviewed", x2 hero "de:Alpha-reviewed"]` (editor swapped them before the upgrade); receipts a1, a2 match; editor then edits en a2 → "Bravo-2". Trigger: stale run.

| # | Part | Does | Crosses / changes | State after | Relies on |
|---|---|---|---|---|---|
| 1 | Run→Receipts | drift | [a2.heading] | — | S4 |
| 2 | Reconciler | legacy rule | 2 rows, types hero,hero = en → adopt by position: x1↔a1, x2↔a2 | links x1=a1, x2=a2 (wrong) | D8 |
| 3 | Collector | collect | x2←a2 "Bravo-2" (selected) | — | S6 |
| 4 | Run→Payload | write | | de `[x1 "de:Bravo-reviewed" link=a1, x2 "de:Bravo-2" link=a2]` | S7 |

End: de shows Bravo twice; reviewed Alpha translation gone; wrong link x1=a1 is permanent — the next edit of en a1 overwrites x1, which holds Bravo text. Nothing in the model detects or repairs it.

##### T6 — linked rows all deleted, hand-made rows remain
Stored: en `[a1 hero, a2 cta]`; de (links existed, editor deleted both and authored) `[h1 hero "Eigener Held", h2 cta "Eigener CTA"]`, no links. Trigger: full run.

| # | Part | Does | Crosses / changes | State after | Relies on |
|---|---|---|---|---|---|
| 1 | Reconciler | legacy rule | non-empty, no link → shape hero,cta = en → adopt by position h1↔a1, h2↔a2 | links stamped on the editor's own rows | D8 |
| 2 | Collector | collect all | h1←a1, h2←a2 | — | S6 |
| 3 | Run→Payload | write | | de `[h1 "de:Hero", h2 "de:CTA"]` — editor's text overwritten | S7 |

Variant 6b: de `[h1 hero "Eigener Held"]` (shape differs) → "rebuilt as today" → de `[new a1, new a2]`, h1 deleted. R4 broken: a row with no link was removed.

##### T7 — provider fails one leaf of an inserted row
Stored: as T1. Provider answers a3.caption failed.

| # | Part | Does | Crosses / changes | State after | Relies on |
|---|---|---|---|---|---|
| 1 | Collector | apply | a3.caption failed → value keeps source "Charlie" (existing per-value rule) | new row link=a3 caption "Charlie" | existing contract |
| 2 | Run→Payload | write | | de y1 "Charlie" link=a3 (English visible) | S7 |
| 3 | Run→Receipts | record | a3.caption failed → no receipt | a3 behind | S8 |
| 4 | next stale run | | drift includes a3.caption → y1 paired → "de:Charlie" | repaired | S4 |

Holds (English visible until the next run — today's per-value failure behaviour).

##### T8 — editor saves de between T0 and T1 (accepted limitation)
Stored: de `[x7 link=a1, x8 "DE only"]`. T0 run reads; editor changes x8 → "DE only v2" and saves; T1 run writes `[x7', x8 "DE only"]`.
End: editor's x8 change reverted, although x8 is "left as it is". Accepted; separate design (re-read before write, non-blocking banner with cancel).

#### Growth traces

##### G1 — selection rule: "only empty leaves", then "named in a comment"
| # | Part | Must change | Because it knows | Contract change? | Grows? |
|---|---|---|---|---|---|
| 1 | Receipts/criteria | add a criterion unit | the rule's own question | no (registered by name) | flat |
| 2 | Collector | nothing — D5 widening is independent of the rule | — | no | flat |
| 3 | Run (empty-selection exit) | nothing today; but T2 shows every rule's empty answer skips unpaired rows | the exit treats "no selected leaves" as "no work" | — | flat |
Class: registered.

##### G2 — consumer of row pairing: per-field route under a per-locale list, then per-row status
| # | Part | Must change | Because it knows | Contract change? | Grows? |
|---|---|---|---|---|---|
| 1 | Field route | stop refusing; map the target row in the request path to its source row | the pairing rule (link, scope of parent, first claim wins) | yes: request path addresses a target row | — |
| 2 | Collector | — (already pairs) | pairing rule | — | — |
| 3 | Per-row status (next) | map each source row to its target row to say "missing/behind" | pairing rule again | yes: status gains per-row shape | grows |
Pairing rule held in: Reconciler, Collector (now), Field route, Status (next) — 2 → 4. Class: entangled unless one part owns pairing.

##### G3 — a container kind holding rows (third-party field)
| # | Part | Must change | Because it knows | Contract change? | Grows? |
|---|---|---|---|---|---|
| 1 | Field classification (kernel) | classify the new kind | list of container kinds | no | flat |
| 2 | Schema contribution | add the link field to its rows | per-locale condition + kinds | no | flat if it reuses the kernel classification, else grows |
| 3 | Reconciler / Collector | walk it | via kernel | no | flat |
Class: registered, provided the config walk reuses the kernel classification (the design does not say).

#### Adversarial traces admitted

**B1 — duplicate document, then the legacy rule.** A as T1 ends: en `[a1 hero, a2 hero, a3 cta]`, de
`[x7 hero link=a1, x8 cta "DE only", x9 hero link=a2, y1 cta link=a3]`. (1) Duplicate → B: en
`[b1, b2, b3]`, de `[w1, w2 "DE only", w3, w4]`, links cleared by `beforeDuplicate`. (2) No receipts
for (B, de) → status "behind" on a complete translation. (3) Stale run selects every leaf. (4) No
link anywhere → legacy rule; shape hero,cta,hero,cta ≠ hero,hero,cta → rebuilt. (5) Write
`[new b1, new b2, new b3]`; `w2 "DE only"` deleted.

**B6 — version restore.** V0: en a1 "Alpha", de x7 "MANUAL" link=a1. Full run → x7 "de:Alpha",
receipt a1 = hash("Alpha"). (1) Restore V0 → x7 "MANUAL", link kept by id. (2) Drift `[]` → status
"up to date"; a stale run ends "rules-kept-nothing".

**B7 — id reused with another block type.** en `[a1 hero]`, de `[x7 hero link=a1]`. (1) A migration
rewrites a1 as `cta` keeping the id. (2) Run selects `a1.caption`; Reconciler pairs x7 (hero) with
a1 (cta); the caption has no field in a hero row — dropped (receipt "answered", target unchanged)
or rejected by validation (every run fails), depending on Payload.

**B9 — concurrent edit of a shared list.** Shared list `[s1, s2]` read at T0; editor adds s3 in en
and saves; T1 write carries `[s1, s2]` → s3 deleted in every locale.
