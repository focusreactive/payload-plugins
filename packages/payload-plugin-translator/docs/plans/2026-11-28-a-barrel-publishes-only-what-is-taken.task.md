# A barrel publishes only what is taken

- **Date:** 2026-11-28
- **Risk:** High — the trimmed barrels carry up to 43 outside importers each, and a wrong
  removal that still compiles would shrink the published surface silently.
- **Rule being applied:** [CLAUDE.md](../../CLAUDE.md), *What goes into any other `index.ts`*.
- **Related:** [ADR-0002](../../../../docs/adr/0002-publish-only-what-a-consumer-must-name.md)
  governs `src/index.ts`, which this task does not touch.

## The problem

`CLAUDE.md` states the rule — a barrel re-exports only what is used outside its own module —
and nothing checks it. Measured on the current tree: 91 barrels publish **684** names, of which
**253** are never taken through their own barrel by any file outside that barrel's directory.

Six barrels have no importer at all. The largest, `src/server/index.ts`, republishes 55 names
through three `export *` lines and no module in the package resolves to it.

The cost is the one the rule names: every published name is a commitment, so a rename inside a
module becomes a cross-module change, and a reader cannot tell a module's face from its insides.

## Decisions

### D1 — "Used" is decided by a chain-aware fixpoint, not a per-barrel count

A name published by barrel `B` is **needed** when a file outside `B`'s own directory imports it
by name from `B`, or when a file re-exports it from `B` (named or `export *`) and the name is
needed there in turn, to a fixpoint. The two published entry points — `src/index.ts` and
`src/testing/index.ts` — are seeded as needed in full, because their consumers live outside the
package where no edge is visible.

*Rejected:* counting importers per barrel in isolation. It is not a stylistic preference — it is
measurably wrong in this package. A per-barrel count reports 293 surplus names; 40 of those are
reached through an `export *` chain. `askOpenAI` is the clearest: it is public API, re-exported
by `src/index.ts` from `translation-providers/index.ts`, which reaches it by `export *` from
`translation-providers/openai/index.ts`. A per-barrel count calls all four names in that barrel
surplus and removing them breaks the published package.

*Constraint:* `export *` chains exist here — `server/index.ts` and `translation-providers/index.ts`
both use them — so chain-blindness is not a tolerable approximation.

### D2 — A test outside the module is a consumer; a test inside it is not

`CLAUDE.md` defines *outside* for a module barrel as "a file that is not under the barrel's own
directory", and says explicitly that "a test under the module's own `__tests__/` is inside it".
A test living elsewhere is therefore outside, and the name it takes is in use.

*Rejected:* treating every test as a non-consumer. That sentence — "a test or fixture in this
repository is not a consumer" — belongs to the `src/index.ts` section, where the outside is every
consumer of the published package. Applying it to module barrels would force about fifteen test
imports to be repointed under a rule that was never written for them.

This reverses a working assumption the task started from, so it is recorded rather than left
implicit.

### D3 — The re-export goes; the code stays

Only the re-export line or name is removed. Nothing is moved, renamed or deleted behind it.

*Rejected:* also deleting code that becomes unreferenced. That carries a different proof — a
sibling may import it by path — and is a separate task.

*Precedent:* the same operation in this package, where three names stopped being exported and the
function that used all three was left exactly where it was.

### D4 — A barrel no module resolves to is deleted

Six files publish names nobody imports and are resolved by nothing:

| File | Publishes |
|---|---|
| `server/index.ts` | 55 |
| `types/index.ts` | 6 |
| `core/kernel/utils/index.ts` | 2 |
| `client/widgets/bulk-translation-dashboard/index.ts` | 1 |
| `client/widgets/bulk-translation-dashboard/ui/index.ts` | 1 |
| `client/widgets/translate-document/ui/index.ts` | 1 |

Deleting `server/index.ts` makes two more surplus in full, because it is their only outside
importer: `server/features/index.ts` (10 names) and `server/modules/index.ts` (16). Both consist
of nothing but `export *` lines, so trimming them leaves an empty file, and an empty barrel is
worse than none — it still has to be opened before it answers. They are deleted too, for **eight**
files in all. The folders they name stay, and the submodule barrels inside them are untouched:
what dies is only the aggregate.

`server/modules/index.ts` earns it twice over — both its lines re-export from `core/`, so it was a
second path to names that already had one in their own module.

*Tension, recorded:* `CLAUDE.md` also says "each folder carries an `index.ts`; cross-folder imports
go through it". That sentence governs how a cross-folder import travels. Where a folder has no
cross-folder importer, there is nothing for its barrel to carry, and keeping it is keeping a second
path to names that already have one.

### D5 — The documented-next-step exception was claimed, examined, and withdrawn

`FoldAddress` and `PathSegments` were first kept in `traversal/index.ts` under the rule's exception
for a name published ahead of its consumer. They are now removed, with `UnitPiece` beside them.

The exception requires a consumer that is **a designed, documented next step that names it**. What
actually exists is a placement decision taken two weeks ago, whose stated reason was that these are
"the names a language has to produce and read". That is the shape of claim the rule explicitly
refuses — "someone might" waits. No plan names a consumer for them; the four that mention these
types discuss the kernel's design, a type's reachability into the emitted declarations, and a
review of the `@public` tags.

Two further facts settled it:

- The engine's extraction, which is the consumer such names would serve, was deliberately moved out
  of this major release, on the reasoning that publishing a surface turns it into a promise before
  anyone needs it. Holding barrel entries open for it contradicts that.
- The split was incoherent. `UnitPiece` is the more load-bearing of the three for a language
  author — a `pieces` unit both produces `readonly UnitPiece[]` and takes it back in `resolve` —
  so removing it while keeping the other two drew the line in the wrong place and by accident.

Removing an internal barrel name costs nothing to reverse, and the rule says the cheap direction is
to start narrow. If the extraction is picked up, the names go back with a document naming who reads
them.

*Not an exception either:* the `@public` tags these types carry. A review in this package has
already settled that here `@public` marks the contract's documented surface, not barrel membership.
The tags are left alone.

### D6 — The rule gets a guard, and the guard uses the compiler

A scan is added that recomputes D1's fixpoint and fails when a barrel publishes a name nothing
takes. It reads the module graph through the TypeScript compiler rather than by regular expression.

*Rejected:* a regex scan, matching the file-scanning idiom of the guards already here. It cannot
state this rule: `export *` publishes names that appear nowhere in the barrel's text, and a regex
pass over this package is wrong by 40 names — the figure is measured, not estimated.

*Rejected:* no guard. The rule is written down and 253 names accumulated under it; that is the
evidence it does not hold unaided.

*Rejected:* an allowlist for the documented-next-step exception. It was built, and then D5 emptied
it. A list of standing excuses that nothing audits is the state this scan exists to end: an entry
survives the barrel it names, the name it excuses, and the reason it claims. An exception should
cost a conversation instead, so the scan simply fails and the author answers for it.

The scan counts a dynamic `await import(...)` as taking the whole module. Which names it
destructures is not followed — that keeps it from accusing a barrel that is genuinely in use, and
the type-checker already catches a name a dynamic import cannot find.

*Cost:* one test file and about 3.4 seconds.

## Acceptance criteria

| # | Criterion | How it is checked |
|---|---|---|
| AC1 | No non-entry-point barrel publishes a name nothing outside it takes, and no barrel is left that nothing resolves | the scan reports zero surplus and zero unreached barrels |
| AC2 | The published surface is byte-identical: the same names, with the same declaration kinds, at all seven entry points of `package.json` `exports` | exported names read from the built `.d.ts` of every entry point, compared against the snapshot taken before the change |
| AC3 | `bun run check-types` exits 0 | run it |
| AC4 | `bun run test` — no test fails, and no test file is lost | run it; compare against 270 files / 3072 passed / 16 skipped |
| AC5 | `bun run lint` — 0 errors and no more than 26 warnings | run it |
| AC6 | The real declaration build succeeds | `turbo run build` for the package, which runs `tsc --emitDeclarationOnly` |
| AC7 | The six barrels of D4 are gone and nothing resolves to them | files absent; AC3 green |
| AC8 | Nothing outside a barrel was edited | `git diff --name-only` lists only `index.ts` files, the deleted six, the guard, and this document |
| AC9 | The guard discriminates on both arms: a reintroduced surplus export, and a recreated barrel nothing imports | mutate each in turn, run the guard, see the offending barrel named; revert |
| AC10 | The admin component paths still resolve | the existing client-surface guard passes |

## Pre-flight — each check run against the untouched tree

| # | Polarity | Result before the change |
|---|---|---|
| AC1 | must FAIL now | FAILS — 253 surplus names, 6 unreached barrels |
| AC2 | must PASS now | PASSES — snapshot taken: 61 names across 7 entry points (53 · 2 · 1 · 1 · 1 · 1 · 2) |
| AC3 | must PASS now | PASSES — exit 0, no diagnostics |
| AC4 | must PASS now | PASSES — 270 files, 3072 passed, 16 skipped, 0 failed |
| AC5 | must PASS now | PASSES — 26 warnings, 0 errors |
| AC6 | must PASS now | PASSES — 424 files compiled, declaration build clean |
| AC7 | must FAIL now | FAILS — all six files present |
| AC8 | n/a | nothing changed yet |
| AC9 | must FAIL now | FAILS — no guard exists |
| AC10 | must PASS now | PASSES — part of the suite in AC4 |

## Risk notes

- **The silent failure is a removal that still compiles.** Dropping a name from a barrel that an
  `export *` chain republishes leaves the package compiling while the published surface shrinks.
  AC2 is the criterion that catches it, and it is the reason the surface is snapshotted before any
  edit rather than reasoned about afterwards.
- **Cascades.** Removing a name from one barrel can make a name in another barrel unused. The
  fixpoint in D1 already converges on this, so one pass suffices; it is re-run afterwards to
  confirm convergence rather than assumed.
- **Deep imports are left as they are.** Several files outside `traversal/` import from
  `traversal/errors/index.js`, bypassing the module barrel. Trimming the module barrel cements
  that pattern. It is out of this task's scope — reported, not fixed.
- **A trimmed barrel is not a smaller public surface.** ADR-0002 is explicit that reachability,
  not barrel membership, decides what is public. This task buys a smaller commitment surface and a
  readable module face; it does not make anything private that was not.
