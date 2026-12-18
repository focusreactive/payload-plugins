# Code only its own test reaches

- **Date:** 2026-11-29
- **Risk:** Low for each removal, Medium for the set — eight declarations go, and the proof
  that each is unreached is mechanical, but the two scans that produce it are blind in
  different places, which is why the exclusions below were decided by reading.
- **Follows:** [a name nothing reaches goes](2026-11-28-a-name-nothing-reaches-goes.task.md),
  which removed eight names from a list rather than from a sweep.

## The problem

The previous pass checked the reachability of names it had been handed. It did not ask the
question of the package as a whole, and a question raised about one line — why does
`setByPath` create a container from the next key? — turned out to have the answer "because
nothing calls it".

Swept with the compiler, eleven declarations in shipped files were reached by nothing but
their own tests. A test that exercises a unit nothing else uses proves only that the unit
still does what it did; it is a closed loop, and it reads from the outside as coverage.

Three of the eleven are kept, for reasons given below. The other eight go, and one more
follows them by cascade.

## What already exists

- platform: the TypeScript compiler resolves every identifier to its declaration, following
  aliases, which is what decides reachability.
- project: the barrel scan added a week ago already answers the neighbouring question — does
  a barrel publish a name nothing takes. The two together close the loop; neither does alone.
- verdict: no new guard. The sweep is a one-off measurement, and the standing check that keeps
  this from returning is the barrel scan that already exists.

## Decisions

### D1 — Dead means nothing reaches it, including its own file

A declaration is **removed** when no shipped file outside it refers to it **and** its own file
never uses it either. A name a file uses internally but exports for nobody is alive code
carrying a false claim: the `export` says the name is part of the file's face when no face is
needed. That is a smaller finding and it is fixed differently — the keyword goes, the code
stays.

*Constraint:* this is the distinction that was got wrong once before, when a raw count of
"exported but not imported" was reported as dead code and was mostly nothing of the kind.

### D1a — The surplus keyword is split by who needs it, not counted as one pile

140 declarations are used inside their own file with no shipped importer. They are not one
group:

| | Count | What the `export` does |
|---|---|---|
| imported by their own test | 42 | the only way the test can reach them — kept |
| imported by nothing at all | 98 | serves nobody — removed |

The 98 lose the keyword and nothing else. The declarations, their names, their types and every
use of them stay exactly where they were.

*Rejected:* leaving all 140 as a separate question. 98 of them are precisely the surplus this
work is about, and the only thing that made them look like a different problem was counting
them together with the 42 that a test needs.

*Rejected:* removing the keyword from the 42 as well and having the tests reach in another way.
A test must import what it tests, so the export is doing a job; changing how tests reach
internals is a decision about the suite, not about surplus.

### D2 — The two scans are run to a joint fixpoint, not once each

Removing a unit can take the last outside consumer away from a barrel entry, and removing a
barrel entry can leave a declaration reached only by its own test. Both happened here:
deleting `filterLocalizedFields` left `isLocalizedField` published by the guards barrel with
nothing outside taking it, which the barrel scan caught; that in turn left `isLocalizedField`
reached only by its own test.

*Rejected:* teaching the sweep to discount barrel re-exports, so one scan would answer both.
It was tried and it is wrong: the package's whole public API reaches `src/index.ts` through
barrels, so discounting them reports `translatorPlugin` and every composition helper as dead.

### D3 — Three of the eleven stay, and each for a different reason

| Kept | Why |
|---|---|
| `TranslationStatusCell`'s default export | a published entry point in `package.json`, which Payload loads by string path. No scan over the module graph can see that edge. |
| `WorldKind` | a decision eight days old says it keeps its export, so that the guard's record is written in the term rather than in `World<unknown>["kind"]` inlined at the use site. The question was already answered. |
| `FieldTranslationInput` | its consumer is the translate-field handler's own test, which types its request fixtures against it. That test exercises a live route, so the type describes something real; the loop is not closed. |

The distinction that decides the third case: a test that is the only consumer of a unit it
*also* tests is circular, and the unit goes. A test that uses a type to describe input to a
different, live unit is a consumer like any other.

### D4 — What goes, and what it was

| Removed | Last real consumer |
|---|---|
| `setByPath` | never had one; a note from September already recorded it as called nowhere, and the design it would have served chose rebuilding a tree over writing by path |
| `pipe` | none since the move into this repository |
| `filterLocalizedFields` | lost its caller in June, when field traversals moved onto the walk engine; two barrels kept re-exporting it until last week |
| `isEmptyRichText` | the skip-existing strategy, removed when auto-translate lost the strategy option |
| `handleOf` | superseded — both runners now mint a handle with `crypto.randomUUID()` rather than deriving it from a stored row id |
| `taskFromAssignment` | nothing builds a lifecycle task through it; the notifier is handed one already made |
| `isRelationshipField` | none; its two siblings in the same file are reached, it is not |
| `SerializedRootNode` | none; its conformance pin asserted a type the package does not use |
| `isLocalizedField` | the cascade of D2 |

### D5 — A removal takes its test with it, and nothing else

Six files went with their test files; three files were edited to drop one declaration each,
and the matching cases were removed from their tests. No assertion about anything that stays
was weakened, and no test file lost a case covering a unit that survives.

## Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC1 | None of the nine removed names is declared in `src/` any more | `grep -rn` for each | no match |
| AC2 | The sweep reports only the three kept names | re-run the package-wide reachability sweep | exactly those three, each with a recorded reason |
| AC3 | The barrel scan is green, so no barrel is left publishing what nothing takes | `bunx vitest run src/__tests__/a-barrel-publishes-only-what-is-taken.test.ts` | 161 cases, 0 failed |
| AC4 | `bun run check-types` exits 0 | run it | exit 0, no diagnostics |
| AC5 | No test fails, and every vanished case is accounted for | `bun run test`, then reconcile the drop against the deleted files and removed blocks | 0 failed, and the arithmetic closes exactly |
| AC6 | `bun run lint` — 0 warnings, 0 errors, exit 0 | run it | 0 and 0 |
| AC7 | The published surface is unchanged | exported names and declaration kinds from the built `.d.ts` of all seven entry points, against the snapshot from before | the comparison is empty |
| AC8 | The real declaration build succeeds | `turbo run build` for the package | exit 0 |
| AC9 | No declaration is left exported for nobody | re-run the sweep | the "imported by nothing at all" count is 0 |
| AC10 | Removing a keyword moved no code | `git diff` over the 98 declarations | every hunk is the loss of `export ` and nothing else |

## Pre-flight — each check run against the untouched tree

| # | Polarity | Result before the change |
|---|---|---|
| AC1 | must FAIL now | FAILS — all nine declared |
| AC2 | must FAIL now | FAILS — the sweep reports eleven |
| AC3 | must PASS now | PASSES — 161 cases green |
| AC4 | must PASS now | PASSES — exit 0 |
| AC5 | must PASS now | PASSES — 272 files, 3307 passed, 16 skipped, 0 failed |
| AC6 | must PASS now | PASSES — 0 and 0 |
| AC7 | must PASS now | PASSES — 61 names across 7 entry points |
| AC8 | must PASS now | PASSES — declaration build clean |
| AC9 | must FAIL now | FAILS — 98 exported for nobody |
| AC10 | n/a | nothing changed yet |

## Risk notes

- **A scan over the module graph cannot see a component path.** Payload resolves admin
  components by string, so a React component reachable only that way looks dead. One of the
  eleven was exactly that, and the `package.json` export map is what settled it. Any future
  sweep must check the export map before trusting the graph.
- **`setByPath` is removed rather than repaired, and it had something worth noting.** It wrote
  through `__proto__` without objection: a path beginning with that segment reached
  `Object.prototype` and assigned to it. Unreachable in this package, since nothing called it
  — but the sibling that reads by the same kind of path, `getByPath`, is called with a path
  taken straight from a request body. If writing by path is ever wanted, the thing to write
  must refuse `__proto__`, `constructor` and `prototype` as segments.
- **A type can be public without anyone importing its name.** Reachability, not export
  membership, decides what the declarations carry: a type named in an exported function's
  signature is emitted into the `.d.ts` whether or not it is exported. So removing the keyword
  from the 98 could in principle change what the built declarations say. It did not — the
  declaration build succeeds and the seven entry points carry the same 61 names with the same
  kinds — and that comparison, not reasoning, is what settles it.
- **The 42 a test imports are a standing cost, not a defect.** A unit that only its test
  reaches from outside must still be exported for the test to reach it. Whether tests should
  reach internals at all is a question about the suite, and it is not answered here.
