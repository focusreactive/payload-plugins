# The core names what it depends on

- **Date:** 2026-11-28
- **Risk:** Low — one comment, one marker and three notes change; the scan that comes with
  them is new and passes against the untouched tree once the rule it states is the real one.

## The problem

`core` carried a dependency-free rule. It was relaxed deliberately — two guards in the core
parse foreign data, a stored fingerprint column and the host's `custom` bag, and hand-rolled
type guards for those read worse than a schema — so zod went in. That decision is recorded in
[per-field fingerprints](2026-10-02-per-field-fingerprints.task.md), "Deferred — validation in
core".

What did not happen is the other half. Three things were left saying something that is no
longer true, and one thing was never written at all:

- `core/domain/auto-translate/getAutoTranslateConfig.ts` carried a marker reading as unfinished
  work, to be revisited if a core package is ever extracted. The decision it points at is
  settled, so the marker invited a reader to reopen it.
- `src/index.ts` described the core as dependency-free in a comment. It has three zod imports.
- The relaxed rule — what the core *may* depend on — was written nowhere and checked by
  nothing. It had become a list of one that nobody could see.

A rule that went from "nothing" to a list of one, with nothing recording the one, is how a
second entry arrives without anyone deciding. That is the hole, and it is in the rule rather
than in the code.

## What already exists

- platform: the TypeScript parser turns a file into import declarations without a type-checker
  or a program, which is what this scan needs and all it needs.
- project: `traversal/__tests__/depends-on-nothing.test.ts` is the same shape of guard one
  module over, and the lint zone already bans the frameworks. Neither states what the core may
  depend on — the lint zone lists what is forbidden, which cannot express "and nothing else".
- verdict: reuse the guard's shape, state the rule positively, and read specifiers from the
  parsed file rather than matching text.

## Decisions

### D1 — The rule is stated as a closed list, not as a growing ban

The scan allows `zod`, `node:`, the core's own files, and the traversal engine's barrel. It
fails everything else, so a new dependency fails it by default.

*Rejected:* extending the existing lint ban with more forbidden names. A ban list answers
"is this one allowed" and never "what may the core have"; every package not yet thought of is
permitted, which is the state this task found.

### D1a — The list covers relative paths, not only packages

A first version checked bare specifiers alone. That does not state the rule its own title
claims: a core that may not import `payload` but may import `../../server` is not host-neutral
either, and the lint zone's bans do not cover every neighbour — `src/types` is reachable under
them. The scan resolves each relative specifier and requires the target to be inside `src/core`
or to be the traversal barrel.

Measured before choosing the exception: eleven shipped core files import a path that leaves the
core, and every one of them resolves to `traversal/index.js`. That is the engine's own face,
which a separate rule already requires everything to enter through, so it is named rather than
discovered.

### D2 — The rule lives at the scan that enforces it

The reason, the decision it came from and the list itself are in the scan's own docblock, and
the three zod sites point at it in one line each instead of restating it three times.

*Constraint:* the package's own convention, applied when two earlier rules were moved to their
enforcement points rather than duplicated in the agent guide.

### D2a — Every form that names a module is read, not only the two common ones

Import and export declarations, `import x = require(...)`, the inline `import("…").T` type, a
dynamic import written with either quoting style, a bare `require(...)` call and triple-slash
type references are all collected. The inline type import is the one that matters most here:
it is how a file reaches a package's types without an import statement, and a core that avoids
importing the framework is exactly where it would appear.

### D3 — Specifiers are read from the parsed file, not matched in its text

A regular expression over the source was written first and it failed immediately, on a comment
in `kernel/field-traversal/walkFields.ts` that contains the word `from` followed by a quoted
phrase. The scan parses each file and reads its import, export and dynamic-import nodes.

*Rejected:* a stricter regular expression. The defect is not the pattern; prose and code are
not distinguishable by one, and the next comment of that shape would fail the scan again.

*Rejected:* the full compiler with a type-checker, as the barrel scan uses. That resolves
specifiers to files, which this question does not ask — it asks only what the specifier says.
Parsing alone runs in a tenth of the time.

### D4 — A test does not ship, wherever it sits

Files ending `.test.ts` are excluded as well as `__tests__` directories, because one test in
this tree sits outside such a directory and imports vitest. The scan would otherwise report the
test runner as a core dependency.

## Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC1 | The scan passes over the core as it stands | `bunx vitest run src/core/__tests__/depends-on-zod-and-the-platform.test.ts` | exit 0, every file case runs |
| AC2 | The scan fails when the core reaches for a package outside the list | add an import of an installed package to a core file, run the scan, revert | red, naming the file and the specifier |
| AC2a | The scan fails when a relative import leaves the core for anything but the engine barrel | add an import of `../../../types/AccessGuard.js` to a core file, run the scan, revert | red, naming the file and the specifier |
| AC3 | The scan fails if the core stops using zod or stops reaching the engine, so neither arm can pass vacuously | the two "still reaches" cases | both present and green |
| AC4 | No marker reading as unfinished work is left at the zod sites | `grep -rn "core-deps" src/` | no match |
| AC5 | Nothing in the shipped source calls the core dependency-free | `grep -rn "dependency-free" src/` | no match outside the scan's own reasoning and the three one-line pointers |
| AC6 | `bun run check-types` exits 0, `bun run lint` is 0/0, no test fails | run all three | all clean, 0 failed |
| AC7 | The published surface is unchanged | exported names from the built `.d.ts` of every entry point, against the pre-change snapshot | the comparison is empty |

## Pre-flight — each check run against the untouched tree

| # | Polarity | Result before the change |
|---|---|---|
| AC1 | must FAIL now | FAILS — the scan does not exist |
| AC2 | must FAIL now | FAILS — as above |
| AC2a | must FAIL now | FAILS — as above |
| AC3 | must FAIL now | FAILS — as above |
| AC4 | must FAIL now | FAILS — one marker present, in `getAutoTranslateConfig.ts` |
| AC5 | must FAIL now | FAILS — `src/index.ts` describes the core as dependency-free |
| AC6 | must PASS now | PASSES — types clean, lint 0/0 after the preceding task, 3228 passed |
| AC7 | must PASS now | PASSES — 61 names across 7 entry points |

## Risk notes

- **The scan is only as good as its list.** Allowing `node:` wholesale means a core file could
  reach for `node:fs` and the scan would not object, though a host-neutral core has no business
  touching a filesystem. That is a narrower rule than this task is deciding, and widening the
  scan to express it would be inventing a constraint nobody has asked for; the one file that
  reaches into `node:` today uses `node:crypto` for hashing.
- **The same text-matching defect is latent one module over.** `depends-on-nothing.test.ts`
  matches specifiers with a regular expression. It would fail spuriously on a comment of the
  shape that broke the first version of this scan, and it also misses forms its two patterns
  do not describe — a side-effect `import "pkg"` has no `from` and is not seen at all. So it
  errs in both directions, not only the safe one. It is a passing guard outside this task, so
  it is reported rather than changed, and this scan does not share its approach.
