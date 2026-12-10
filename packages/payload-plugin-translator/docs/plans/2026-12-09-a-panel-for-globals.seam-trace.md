## Seam trace — a translation panel for Payload globals

### Round 2

Re-trace of D7, re-decided after round 1. Round 1 traced 8 scenarios and 4 growth axes; every table and trace below that is not marked "round 2" is carried from round 1 as recorded.

Round 1 findings:
- **Finding 1 (row links lost on a global's per-locale rows; nobody owns the managed-documents list): closed by D7.** `configureRowLinks` now walks managed globals through `managedDocumentsOf`, so T1 stores the link and T2 pairs rows (traces below). The ownership half is closed for walks that change field trees; it stays open for the rest, see new finding 1.
- **Finding 2 (never-saved global under a query read rule shows not-found): landed as criteria.** Build step 3 has the unit test, build step 6 has the integration test ("answers 404 until its first save"), and open question 4 asks the owner to accept it. One leftover: the contract gate "(c) `findGlobal` returns `{}` for a never-saved global rather than null, which reads as no translations yet, not 404" is still written without the qualifier "when the read rule answers `true`". It contradicts the step 6 test as worded; a build-time wording fix, no decision.

Source: ./2026-12-09-a-panel-for-globals.design.md (design, round 2 of D7), with code read for interfaces only
Saved: ./2026-12-09-a-panel-for-globals.seam-trace.md
Model: 11 parts · 13 seams (4 global) · 9 shared values (round 2 changed P3, S3, the row-link row of table 3, and added the enumerator, the guards and the module context)
Confirmed by: NOBODY. Assumptions carried are listed under Open questions.
Lenses: contract, structure, evolution · stack packs: headless-cms
Runs: runtime + growth, limited to the change
Scenarios: 3 traced (T1, T2 re-run; T9 new) · cut: the other round-1 scenarios, whose seams D7 did not touch
Growth axes: 1 traced (G2), G3 re-checked · G1, G4 unchanged since round 1
Breaker: 6 runtime + 4 growth breaks returned · 3 admitted (B4, B5 and the growth break on G2, merged into findings 1 and 2) · 7 dropped (listed below)

Code read this round, interfaces only:
- `server/modules/row-links/RowLinks.wiring.ts` (the in-place push into row arrays and into blocks referenced by slug);
- `plugin.ts` (the order of config modifiers);
- `server/modules/stored-once/StoredOnce.wiring.ts`, `server/modules/plugin-config/applyComponents.ts`, `server/modules/auto-translate/AutoTranslateEnqueue.hook.ts:130-170`;
- `server/modules/plugin-config/types.ts`, `moduleContextFor.ts`, `setUpModule.ts` (`ModuleContext.collections`);
- `field-config.ts` (`withFieldTranslation` is a field wrapper, not a config modifier);
- a repo-wide grep of `.collections` reads.

### The model

Round 2 changes only. Everything else is as in round 1 (kept below the round-2 rows for reference).

**1. Parts (round 2 rows)**
| Part | Responsibility | Runs |
|---|---|---|
| P3 Plugin config time | Builds `managed = {collections, globals}` once in `plugin.ts`, then runs the config modifiers, which mutate the host's field and hook objects in place | server boot |
| P3e Enumerator `managedDocumentsOf(source, managed)` | Yields `{kind, slug, config: {slug, fields, hooks?, custom?, admin?}}` for every managed document of both kinds found in `source` (the host config, the sanitized config at `onInit`, or the plugin options) | server boot |
| Guards | (a) import scan of `server/modules/**` and `plugin.ts` for reads of `.collections` / `.globals` on a Payload config, with an allow-list; (b) the field-tree parity test over a collection and a global "with identical fields", extended in step 8 by the auto-translate hook marker; (c) the two-run integration test on a global | CI |

Round 1 parts P1–P11 stand unchanged.

**2. Seams (round 2 rows)**
| # | Between | What crosses |
|---|---|---|
| S3 G | P3→P11 config | as round 1, and `translatorKitSource` is now declared on the per-locale rows of managed globals too |
| S3e | config modifiers → P3e | each modifier asks the enumerator and gets both kinds; the two delete cleanups read `managed.collections` directly |
| S13 | Guards → P3 | the guards observe the config after `applyTo` |
| S14 | P3 → host translation modules | `ModuleContext.collections: readonly string[]` (collection slugs today; the design does not say what it becomes) |

**3. Shared state (round 2 rows)**
| Value | Owner | Writers | Readers |
|---|---|---|---|
| Row-link field in the schema of per-locale rows | `configureRowLinks`, over the enumerator, both kinds | P3 at boot | P11 on write; P8 on the next run |
| `managed` sets | P3 (`plugin.ts`), built once | P3 | the enumerator, `isDocumentAvailable`, the cleanups |
| Host field and block objects | the host | the host; config modifiers mutate them in place | P11, the modifiers |

**4. Promises (round 2 rows)**
| Seam | Provider guarantees | Consumer assumes |
|---|---|---|
| S3 / S11 | P3 declares `translatorKitSource` on per-locale rows of every managed document of both kinds; Payload stores declared fields | P8: a row link written into a per-locale row is still there on the next run |
| S3e | The enumerator yields every managed document of both kinds present in the source | Each modifier serves globals unless it is collection-only by design |
| S13 | D7 Consequences: "One that hand-walks `config.collections` fails the import scan; one that enumerates and then drops globals fails the parity test." | A future modifier that skips globals is caught by CI |
| S14 | ? unstated | Host modules: `ctx.collections` lists the managed documents |

**5. Growth axes (round 2 correction)**

Round 1 named the per-field control (R6) as the next G2 instance. It is not a config modifier: `withFieldTranslation` wraps a field on the host side (`field-config.ts`), so it does not walk the managed documents. G2's instances are replaced:

| Axis | Next | After |
|---|---|---|
| G2 a config-time modifier that attaches to every managed document | a second per-row field (for example a per-row source fingerprint) | an `afterChange` hook on every managed document (for example marking provenance stale when an editor edits a target locale by hand) |

G1, G3, G4: as round 1.

### Findings

#### 1. guard-gap: a config modifier that skips globals passes both D7 guards when it changes no field tree, or reads the config in a form the import scan does not match

Axis: G2, 3rd addition (growth trace below, row 2) · Seam: S13 · Breaker: B4, B5

**At that step:**
- The next hook-attaching modifier must branch on kind. A collection gets `CollectionAfterChangeHook` with `{doc, collection}`, a global gets `GlobalAfterChangeHook` with `{doc, global}`. This is why auto-translate needs a second injector (D9).
- The short path is `for (const d of managedDocumentsOf(config, managed)) { if (d.kind !== "collection") continue; … }`.
- Import scan: no hand-walk of `config.collections`, so it passes.
- Parity test: it compares field trees, plus the auto-translate marker that step 8 adds by hand. A hook, a `custom` stamp or an `admin` component leaves the field trees equal, so it passes.
- Two more ways past the import scan (breaker B4):
  - destructuring, `const { collections = [] } = config`, has no textual `.collections`;
  - a modifier outside `server/modules/**` and `plugin.ts`. `composition/modules/documentTranslation.ts:53` reads `internals.collections` today and sits outside the scanned folders.

**Guarantee and assumption:**
- Guarantee: D7 Consequences, "one that enumerates and then drops globals fails the parity test".
- Reality: this holds only for field changes and for the one hook the test names.

**Consequence:**
- A global gets no stale mark on a hand edit, or has no policy stamp. Every reader of that hook or stamp then treats `header` as a document without it, and CI stays green.
- Each non-field modifier must add its own parity clause by hand. That clause list is a central point that grows with each such modifier, and nothing forces anyone to add to it.

**Decision needed** (`/sp-architect`, reopens D7, its `Guarded by` only):
- What does the parity test compare?
  - Option 1: the whole document entry. That means fields, the hook keys per event with plugin markers, the plugin's `custom` keys and the slot paths. Collection-only items go on an allow-list with a reason each: the delete cleanups, the list columns, and the slots that opt in.
  - Option 2: keep the field trees and narrow the D7 claim. Every non-field modifier then names its own parity clause.
- What exactly does the import scan match? Destructuring and `managed.collections`, and over which folders (at least `composition/`)?

#### 2. guard-gap: the parity test passes without the global arm when its fixture shares field objects or a block referenced by slug

Seam: S13 · Scenario: T9, steps 1–3 · Breaker: the growth break on G2

**At that step:**
- `linkRows` pushes `translatorKitSource` into the row's own field array and into the shared top-level block definition (`RowLinks.wiring.ts`: `if (!row.some(isTheLink)) row.push(rowLinkField())`).
- Suppose the fixture builds "identical fields" by reusing one array object, or references one block by slug from both documents. Then the collection arm alone gives the global's tree the link.
- The trees come out equal with the global arm deleted.

**Consequence:**
- The guard that D7 adds for G2 can pass with the defect present.
- The same applies to every later field-adding modifier (G2, 2nd addition).

**Decision needed:** a build-time note for step 6, with no design reopened. The fixture must build the two trees from a factory, so no field object is shared. It must also give each document its own referenced block of the same shape. And it must be proven red by deleting the global arm.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why |
|---|---|---|---|---|---|---|
| G2 config-time modifier (round 2) | a per-row field, then an `afterChange` hook on every managed document | 1 → 1 (the modifier) + 0 → 1 (a hand-added parity clause) | S3, additive | the enumerator (read only), the parity clause list for non-field modifiers | field modifiers: plug-in, guarded once finding 2's fixture holds. Non-field modifiers: registered, but the registration is not enforced | Finding 1 |
| G3 a new managed global | `footer`, then a global with localized blocks referenced by slug | 0 → 0 plugin parts; host: the option plus a SQL migration for the link columns | none | the host's `globals` list | plug-in | Round 1's caveat closed by D7. The migration is stated in D7 Consequences. |
| G1, G4 | — | — | — | — | unchanged since round 1 | |

### Model smells

- **Central switch** (round 1: the managed list re-derived in 9 walks): closed. All walks go through one enumerator; the cleanups are allow-listed with a reason.
- **Per-kind hook branch** inside modifiers: 1 today (auto-translate, D9), threshold 2+. Not admitted. It is the mechanism behind finding 1 and will cross the threshold with the next hook modifier.
- Unchanged since round 1: the accepted D3 switches and the G1 shotgun addition.

### Seams that held

| Seam | Scenarios | Result |
|---|---|---|
| S3 / S11 | T1, T2 | The link is declared on the global's per-locale rows. It is stored on the first run and pairs rows on the second, with no unlinked-list note. Guarded by the step 6 two-run test. |
| S3e | T1 | The enumerator yields `{kind:"global", slug:"header"}` from the host config. `linkRows` walks it with the same localized-ancestor rule as collections. |
| S11, read mode | T1 step 2 | The target is read with `fallbackLocale: false` (`worldOfCollection.ts:15,55`), so a never-written de reads as empty, not as en rows. |

### Breaks dropped

| Break | Dropped because |
|---|---|
| B1. A global removed from `globals` and added back loses its links (SQL column dropped), so the next run is unlinked | Design open question 8 and D7 Consequences: rows without a link ask append or replace, as collections do today. The owner is asked to confirm. The column is dropped only by the host's own migration. |
| B2. A global listed in `globals` but not registered in `buildConfig`: `managed` and Payload disagree | Design open question 9: the enumerator yields nothing and the routes answer 404 through `registeredConfigOf`. The owner is asked to confirm. |
| B3. A block referenced by slug from a managed global and an unmanaged collection gets the link in both, so the unmanaged collection needs a migration | Not introduced by this design. `linkRows` already pushes into shared referenced blocks for managed collections (`RowLinks.wiring.ts`), and the push is idempotent. Globals reuse the same mechanism. |
| B6. `ModuleContext.collections` with globals: (a) collection-only, so host modules skip globals; (b) mixed slugs, so the collection Local API throws | Depends on an unstated cell (S14). Moved to open questions. `ModuleContext` is `@internal` and has no reader in the package. |
| "Target read with locale fallback makes T1 unlinked" | `fallbackLocale: false` at `worldOfCollection.ts:15,55`. |
| Growth G3, "a migration per new global is not flat" | It is a host cost stated in D7 Consequences; the plugin parts edited stay at 0. |
| Unlisted axis: admin contributions need both slot paths and an opt-in decision | D8's `applyComponents` test (step 7) covers placement with and without the opt-in; the decision per contribution is the opt-in D8 chose. |

### Open questions

1. What `ModuleContext.collections` (`moduleContextFor.ts:49`, filled at `setUpModule.ts:26`) becomes once `ConfigTimeContext.collections` is `managed`. Scenarios: none traced; depended on by breaker B6. Assumed: it stays collection slugs only, and it is not public. Owner to confirm, or the design names it.
2. Whether the import scan counts `managed.collections` as "a read on a Payload config". Depended on by finding 1. Assumed: no.
3. Round 1 questions 2 (Mongo) and 3 (note wording): settled by D7, because the field is now declared on globals.

### Not knowable from the model

- Round 1 items stand: the `[1]` shift under a concurrent write, and `id` in a global's serverProps.

### Traces

<details><summary>T1 (round 2) — path: first de run on global `header`, link declared</summary>

Start: `header`, localized array `nav`. en `nav:[{id:"r1",label:"Home"},{id:"r2",label:"Blog"}]`. de never written. On SQL, the host's migration has added `translator_kit_source` to the nav rows table.

| # | Part | Does | Crosses / changes | State after | Relies on | If fails |
|---|---|---|---|---|---|---|
| 1 | P3 row links | enumerates | `{kind:"global", slug:"header"}` → `nav` is localized → each row gains the hidden text field `translatorKitSource` | schema declares the link | S3e | without the global arm: round-1 finding 1. Caught by the parity test only with finding 2's fixture |
| 2 | P8 | reads de | `fallbackLocale:false` → `nav: []` → not unlinked (`target.length > 0` is false) | | S11 | — |
| 3 | P8 | reconciles | `nav:[{label:"Startseite", translatorKitSource:"r1"}, {label:"Blog", translatorKitSource:"r2"}]` | | | |
| 4 | P6→P11 | `updateGlobal(de)` | the field is declared, so it is stored | de nav `[r3→r1, r4→r2]` | S3 / S11 | SQL host without the migration: write error, run failed, shown in the panel |
</details>

<details><summary>T2 (round 2) — edge: second run after an en list edit</summary>

Start: after T1. en nav `[r1 "Start", r2 "Blog", r5 "Shop"]`.

| # | Part | Does | Crosses / changes | State after | Relies on |
|---|---|---|---|---|---|
| 1 | P8 | reads de | rows carry links r1 and r2 → linked | | S11 |
| 2 | P8 | pairs | r3↔r1 (re-translates "Start"), r4↔r2, r5 has no partner → insert | | |
| 3 | P6→P11 | write | `[{…link r1}, {…link r2}, {label:"Shop"(de), link r5}]` | de has 3 rows, no unlinked note | S3 |

Closes. Guarded by the step 6 two-run integration test, which is this trace.
</details>

<details><summary>T9 (round 2) — guard check: the parity fixture</summary>

Start: collection `pages` and global `settings` "with identical fields" (a localized array, blocks, a group).

1. The fixture passes one `fields` array object, or one block referenced by slug, to both documents.
2. Row links on `pages` pushes `translatorKitSource` into the shared row array or block. Suppose the global arm is deleted: `settings` still shows the link.
3. The trees are equal and the test passes (finding 2). With separate objects from a factory, the deleted global arm makes `settings` lack the link and the test fails.
</details>

<details><summary>Growth — G2 (round 2): a per-row field, then an afterChange hook on every managed document</summary>

| # | Part | Must change | Because it knows | Seam contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | new modifier (per-row field) | enumerate, apply the localized-ancestor walk to both kinds | the shared row shape | S3, additive | flat. A skip is caught by parity, given finding 2's fixture |
| 2 | new modifier (hook) | enumerate; a collection arm with `CollectionAfterChangeHook`, a global arm with `GlobalAfterChangeHook` | the two hook signatures | S3, additive | flat per addition, but the kind branch is required. A dropped global arm passes the import scan and the field-tree parity test (finding 1) |
| 3 | parity test | a new clause for this hook's marker | it compares only what it is told to | — | grows by one clause per non-field modifier, by convention |
</details>

---

### Round 1 model and traces (carried, for reference)

**1. Parts**
| Part | Responsibility | Runs |
|---|---|---|
| P1 Panel (client) | Shows the locale rows and the run, cancel and dismiss controls. The repository picks the endpoint by address variant and normalizes the answers. | browser |
| P2 Panel server component + GuardedTarget | Applies the capability gate, then renders the target with Payload's serverProps plus the slot's props from boot (`collectionSlug` or `globalSlug`). | server (RSC) |
| P3 Plugin config time | Reads the options, builds the managed sets, the schema map and the policy map, and runs the config modifiers. | server boot |
| P4 Route edges + shared handlers | Two edges per action over one handler. Each edge parses with a strict per-kind schema, runs the managed check and requires the `ReadableDocument` brand. | server |
| P5 Access layer | Holds `docAccess` (both arms), `mayInitiate`, `mayWrite` and `requireReadableDocument`. | server |
| P6 Payload document functions | Per-kind read, write and publish, previous published version, and `registeredConfigOf`. | server |
| P7 Stores + codec | `storedKeyOf` / `addressOfStoredKey`, run records, provenance, the `admitWork` key and the in-memory maps. | server |
| P8 Worker + pipeline | Decodes the address from the run record, re-asks `mayWrite`, then reconciles, translates, writes and settles. | worker |
| P9 Auto-translate hooks | One shared body `enqueueAfterSave`, with a collection hook and a global hook. | server, inside the save |
| P10 Host extensions | Custom runner, lifecycle callbacks, prompt builders, providers, host slot contributions. | host |
| P11 Payload 3.90.1 | Local API, access evaluators, admin view, router, DB. It stores only declared fields. | third party |

**2. Seams** (G = global seam): S1 G P1→P4 HTTP · S2 P11→P2→P1 render · S3 G P3→P11 config · S4 P4→P5 · S5 P5→P11 · S6 P4/P8/P9→P6→P11 · S7 →P7 codec · S8 G P4/P9→P8 · S9 G P8→P10 · S10 P11→P9 global afterChange · S11 P8→P6→P11 reconciled data · S12 P3→P1 client config. Shapes as in the design and round 1.

**Round 1 growth axes:** G1 a new per-document panel action (registered, accepted) · G3 a new managed global (plug-in) · G4 a host extension point (plug-in).

**Round 1 seams that held:** S1 (T1, T5, T6), S2 (T1), S4/S5 (T5, T6, T7 case A), S6 (T3), S7 (T1, T4, T5), S8/S9 (T8), S10 (T3, T4), S12 (T1). D7 did not touch them.

**Round 1 dropped breaks:** run killed after its write (boot sweep, `PayloadJobsRunnerProvider.ts:107,217`); bodiless global cancel (parity with collections, `cancel/handler.ts:56`); hook firing twice (`RunRecord.store.ts:172`); `[1]` moved by a concurrent write (same as collections); empty target list (`isUnlinkedList` needs `target.length > 0`); untyped host keying by `collection/id` (D2, T8); `/revert` cost (not designed); a third document kind (accepted by D3); host provider cache key (CT3).

### Next

`/sp-architect` on this slug: reopens D7, its `Guarded by` only (finding 1: what the parity test compares and what the import scan matches). Finding 2 and the contract-gate (c) wording are build-time notes for step 6.
