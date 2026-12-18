# The lint gate closes

- **Date:** 2026-11-28
- **Risk:** Low — every change is behaviour-preserving, and the suite that covers the five
  shipped files is unchanged.

## The problem

`bun run lint` reported 26 warnings and 0 errors, and **exited 1**. The package's lint gate
was therefore red, not merely noisy: anyone running it got a failure, and a failure that is
always there is one nobody reads. That is how the 26 accumulated — warning 27 looks exactly
like warnings 1 through 26.

Six of the 26 are not in tests, across five files, which matters because they are the ones that
ship:

| File | Findings |
|---|---|
| `server/shared/utils/normalizePath.ts` | 1 — a regular expression without the `u` flag |
| `server/shared/utils/setByPath.ts` | 1 — the same |
| `server/features/staleness/dismissStaleness.handler.ts` | 1 — a constructor parameter property |
| `server/features/staleness/getDocumentStaleness.handler.ts` | 1 — the same |
| `client/widgets/translate-document/ui/TranslateDocument.export.ts` | 2 — two of them |

The other 20 are in tests: seventeen helper functions declared inside a test body that capture
nothing from it (fifteen of them in one file), one more regular expression without `u`, one
unused binding, and one shadowed name.

By rule, measured against the untouched tree: `consistent-function-scoping` 17,
`parameter-properties` 4, `require-unicode-regexp` 3, `no-unused-vars` 1, `no-shadow` 1.

## What already exists

Nothing new is being built — the rules, the runner and the gate are all in place. The work is
to satisfy rules the project already set.

## Decisions

### D1 — The findings are fixed, not silenced

Every one of the 26 is addressed in the code. No rule is disabled, no line is excepted, and
the configuration is untouched.

*Rejected:* turning down the rules that produce most of the count. `consistent-function-scoping`
alone accounts for seventeen, and it is worth keeping for the reason it fired here — a helper
declared inside one test body is rebuilt per run and invisible to its siblings, which is why
`pipe.test.ts` had defined `double` three times and `add1` twice.

*Rejected:* a baseline file recording the 26 as accepted. That keeps the gate green while
leaving the warnings, which is the state this task exists to end.

### D2 — A parameter property becomes an explicit field, and the class's shape does not change

The four parameter properties are rewritten as a declared field plus an assignment. The
declared type, the `readonly` modifier and the visibility all stay as they were, so no caller
and no emitted declaration changes.

*Constraint:* `TranslateDocumentExport.collection` and `.access` are public and reach the
built declarations, so the published surface is compared before and after rather than reasoned
about.

### D3 — A test's helpers move to the top of their file rather than into a shared fixture

The seventeen hoisted helpers stay in the file that uses them, at module scope. Where a name was
defined more than once with the same body, the copies collapse into one.

*Rejected:* a shared test-helper module. There is one caller for each group and no second file
asking for them, and a helper module invented for one test file is a new surface with no
consumer.

One rename came with it: a helper called `toString` that took a number and returned it
unchanged is now `identity`. At module scope the old name would have claimed something the
function does not do.

## Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC1 | `bun run lint` reports 0 warnings and 0 errors | run it | the summary line reads 0 and 0 |
| AC2 | `bun run lint` exits 0 | run it, read `$?` | exit code 0 |
| AC3 | `bun run check-types` exits 0 | run it | exit 0, no diagnostics |
| AC4 | No test fails and no test file is lost | `bun run test` | 0 failed, 271 files, 3228 passed |
| AC5 | The published surface is unchanged: the same names with the same declaration kinds at all seven entry points | exported names read from the built `.d.ts` of every entry point, compared against the snapshot from before the change | the comparison is empty |
| AC6 | The real declaration build succeeds | `turbo run build` for the package | exit 0 |

## Pre-flight — each check run against the untouched tree

| # | Polarity | Result before the change |
|---|---|---|
| AC1 | must FAIL now | FAILS — 26 warnings, 0 errors |
| AC2 | must FAIL now | FAILS — exit code 1 |
| AC3 | must PASS now | PASSES — exit 0, no diagnostics |
| AC4 | must PASS now | PASSES — 271 files, 3228 passed, 16 skipped, 0 failed |
| AC5 | must PASS now | PASSES — 61 names across 7 entry points |
| AC6 | must PASS now | PASSES — declaration build clean |

## Risk notes

- **A parameter property is the one change with a visible shape.** Rewriting it by hand can
  drop a modifier and nothing would fail: the field still exists, merely wider than before.
  AC5 is what catches that, because the modifier reaches the emitted declaration.
- **`u` on a regular expression is not always inert.** It makes the pattern stricter about
  escapes and surrogate pairs. All three patterns here are ASCII character classes and
  anchors, where the flag changes no match, and the suites covering both shipped files pass
  unchanged.
- **Zero is only worth reaching if it is kept.** The gate already fails on a warning, so the
  next one to appear fails the script rather than joining a crowd. Nothing further is needed
  for that, and nothing was added.
