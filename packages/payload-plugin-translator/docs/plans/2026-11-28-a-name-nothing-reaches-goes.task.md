# A name nothing reaches goes

- **Date:** 2026-11-28
- **Risk:** Low — every name here is reached by nothing, which the compiler decides rather
  than a reader; the published surface is snapshotted either way.
- **Follows:** [a barrel publishes only what is taken](2026-11-28-a-barrel-publishes-only-what-is-taken.task.md),
  whose D3 kept that task to re-exports and left the code behind them standing.

## The problem

Trimming the barrels removed the last path to several names, and the scan that proved a
barrel surplus also showed which names no file reaches at all. D3 of that task deliberately
did not act on them: removing a re-export needs only the barrel's importers, while removing
the code behind it needs the whole module graph, and the two proofs are not the same.

The graph now answers it. Seven names in the package are reached by nothing at all — not by a
sibling importing by path, not by a test, not by a dynamic import:

| File | Name |
|---|---|
| `client/entities/translation/ui/AutoTranslateMarker/AutoTranslateMarker.tsx` | `AutoTranslateMarker` |
| `core/kernel/field-traversal/walkSchema.ts` | `dataPath` |
| `types/wire/RunState.ts` | `RunStatus` |
| `server/features/get-collection-status/model.ts` | `GetCollectionStatusInput`, `GetCollectionStatusOutput` |
| `server/features/get-document-status/model.ts` | `GetDocumentStatusInput` |
| `client/entities/translation/__tests__/stub-world/scenarios/scenarios.ts` | `isScenarioName` |

An eighth name goes with them rather than on its own merits: `CollectionStatusItem`, in the same
file as the collection-status pair, is reached only by `GetCollectionStatusOutput` and becomes
unreachable the moment that type does.

`AutoTranslateMarker` is the largest: a written React component, with its own stylesheet and
icon, that nothing renders. The barrel deleted by the previous task was its only path, and
it was never reached through that barrel either.

The cost of leaving them is the cost of any unreachable code — a reader cannot tell it from
code that matters, and the next person to change `walkSchema` or `RunState` pays to keep a
name correct that nobody reads.

## What already exists

- platform: the TypeScript compiler API resolves every module specifier and expands
  `export *`, which is what decides reachability here; nothing new is needed.
- project: the scan written for the previous task already computes the module graph. The
  reachability question is one query over the same graph.
- verdict: no new code. The deletions are proved with the existing scan, and the guard that
  keeps the result is the one already in place.

## Decisions

### D1 — Reachability is decided by the compiler, not by a name search

A name goes only when no file resolves to its declaring module and takes it — by name, by
namespace import, by re-export, or by a dynamic `import(...)`.

*Rejected:* counting occurrences of the name across `src/`. It matches the declaring file,
every sibling that imports by path, and every unrelated local with the same spelling, so it
answers a different question. The previous task measured this difference: a text scan over
this package was wrong by 40 names in both directions at once.

### D2 — What becomes unreachable behind a deleted name goes with it; what keeps a caller stays

Deleting `AutoTranslateMarker` makes its stylesheet and its icon unreachable, and both are
its own files, so both go. `InfoPopover`, which it also used, keeps five other callers and
stays exactly where it is.

*Rejected:* deleting only the named export and leaving the file. A module whose only export
is gone is not smaller than one that was deleted; it is the same unreachable code with a
file still in the listing.

### D3 — A type that a schema still produces is not the same as its schema

`GetCollectionStatusInputSchema` and `GetDocumentStatusInputSchema` are live: the handlers
parse with them and the client's stub world imports both. Only the types derived from them
with `z.infer`, the hand-written output type beside one of them, and the item type that output
type is built from are unreached. The schemas stay; the derived aliases and the item type go,
and the `TaskStatus` import the item type was the last user of goes with them.

The collection handler builds its response as an untyped object literal, so the output type
enforced nothing. Wiring it into the handler instead of deleting it was considered and rejected:
it means rewriting a handler this task was not asked to touch, and the route's own test already
pins the shape exactly, including its one surprise — that two entries may share a document and a
locale — which that test states in an assertion message.

*Constraint:* this is why the file is edited rather than deleted, unlike the component.

### D4 — The two status features stay

Nothing in the admin client calls `GET {basePath}/document/:collection_slug/:collection_id`
or `GET {basePath}/collection/:collection_slug`; the client reads state, not run status. They
are nonetheless live routes that seven integration test files in the sandbox app drive through
the registered endpoint — in process, with a stubbed request rather than over an HTTP layer —
and a host may call them. Only their unreached type aliases are in scope here.

Whether those two routes should still be registered is a separate question with a separate
proof, and it is recorded in the closing note rather than acted on.

## Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC1 | None of the eight names is declared in `src/` any more | `grep -rn` for each declaration in `src/` | no match for any of the eight |
| AC2 | No file in the package reaches a deleted name | the reachability scan over the compiler's module graph | the eight are absent from its output and no new unreached name appears in a file this task edited |
| AC3 | `bun run check-types` exits 0 | run it | exit 0, no diagnostics |
| AC4 | No test fails and no test file is lost | `bun run test` | 0 failed; file count 271 or explained per file |
| AC5 | `bun run lint` — 0 errors, no more than 26 warnings | run it | at most 26 warnings, 0 errors |
| AC6 | The published surface is unchanged: the same names with the same declaration kinds at all seven entry points | exported names read from the built `.d.ts` of every entry point, compared against the snapshot taken before any edit | the comparison is empty |
| AC7 | The real declaration build succeeds | `turbo run build` for the package, which runs `tsc --emitDeclarationOnly` | exit 0 |
| AC8 | `AutoTranslateMarker`'s stylesheet and icon are gone, and `InfoPopover` is not | files absent; `InfoPopover` present with its five callers | both true |

## Pre-flight — each check run against the untouched tree

| # | Polarity | Result before the change |
|---|---|---|
| AC1 | must FAIL now | FAILS — all eight declarations present |
| AC2 | must FAIL now | FAILS — the scan reports the seven as reached by nothing, and `CollectionStatusItem` as reached only from the output type that goes with it |
| AC3 | must PASS now | PASSES — exit 0, no diagnostics |
| AC4 | must PASS now | PASSES — 271 files, 3228 passed, 16 skipped, 0 failed |
| AC5 | must PASS now | PASSES — 26 warnings, 0 errors |
| AC6 | must PASS now | PASSES — snapshot taken from a forced rebuild: 61 names across 7 entry points |
| AC7 | must PASS now | PASSES — declaration build clean |
| AC8 | must FAIL now | FAILS — both files present |

## Risk notes

- **The silent failure is a deletion that still compiles.** A name reached only through the
  published declarations would leave the package compiling while the surface shrinks. AC6 is
  the criterion that catches it, which is why the snapshot is taken from a forced rebuild
  before the first edit rather than reasoned about afterwards.
- **A component is not proved dead by the type-checker alone.** Payload resolves admin
  components by string path, invisible to the compiler. `AutoTranslateMarker` is not among
  the paths any `.export` file names, and the existing component-path check covers that
  surface; both are confirmed before it goes.
- **Deleting is not the reverse of adding.** Each name here cost a decision once. The
  reachability proof says only that nothing reads it today, and the cheap direction for an
  internal name is to remove it and restore it from history if a consumer appears.

## Closing note — left for the owner

The admin client no longer calls the two run-status routes. They remain registered, and the
state reads that replaced them borrow their access-control action names, so the names are
load-bearing even where the routes are not. One of them is already recorded as having drifted
from the rule the state reads follow: it answers an empty list for a document the caller may
not see, where the state reads answer as if absent. Retiring them is its own task, with its
own proof about hosts calling them directly.
