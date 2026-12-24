# The unrouted action leaves before 1.0

## Requirements / Task restatement

`TranslatorAction` still carries `cancel-by-collection`, an action no route has asked since the
cancel routes became one. It was kept so a host guard written against 1.0 keeps working. No stable
release carries the type: 0.19.0, the latest, has no `TranslatorAction` at all, and the union exists
only in `1.0.0-next` prereleases. Removing the member now costs no stable host anything; after 1.0 it
would cost a major.

- R1 `TranslatorAction` admits no action that no route asks.
- R2 The tests that pinned the member as "published but unrouted" pin instead that every published
  action is asked by a route.
- R3 The ledger entry says the member is gone, and why now.
- R4 Nothing else moves.

## What already exists — platform · installed · project · verdict

No search: nothing new is built. The union lives in `src/types/TranslatorAction.ts` and is exported
from `src/index.ts`; besides the union itself, only two tests and one test-world comment name the
member.

## Decisions

- **D1 Remove the member in this major.** Lost: keeping it until 2.0, as decided on 2026-11-17 (R6 of
  `2026-11-17-cancel-and-run-addressed-by-document.task.md`). That decision rested on the type having
  shipped in 1.0, which it has not; keeping an action nobody dispatches would publish it for the
  whole of 1.x.
- **D2 The access test's map from action to route admits no `null`, so an action without a route
  fails the type check.** Lost: a runtime case asserting that no entry is null — with every entry
  routed it could only fail if someone wrote a `null` by hand, while the map's type already requires
  a route for each member of the union.
- **D3 Committed as `feat(translator): …` with a `BREAKING CHANGE:` footer**, per the ledger's own
  rule: a guard that names the member stops compiling.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1 | No source or test in the package names the member | `grep -rn "cancel-by-collection" src` from the package | 0 lines |
| AC2 | R2 | Every published action is asked by a route | `bun run check-types` from the package, with an extra member added to the union and then removed | fails naming the missing key in `everyRouteNamesItsAction.test.ts`; clean once removed |
| AC3 | R3 | The ledger entry's promise of a later removal is struck, with a dated note saying the member went now | `grep -c "went in this major after all" docs/DEPRECATIONS.md` | 1 |
| AC4 | R4 | Nothing else moves | `bun run check-types` · `bunx oxlint .` · `bunx vitest run` · `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` | clean · 0 warnings · all pass · build green |

## Pre-flight

- AC1: 7 lines (the union and two comment lines above it, three lines in two tests, the test-world
  comment) — **change**.
- AC2: the map admits `null` today, so a routeless member type-checks — **change**. The runtime
  form of this check was first seen failing against the union with the member.
- AC3: 0 — **change**.
- AC4: types clean · 0 warnings · 3301 passed · build green — **invariant**.

## Risk notes

- Low risk: a type member and its tests. A host whose guard switches over `TranslatorAction` and
  names `"cancel-by-collection"` stops compiling; only `1.0.0-next` prereleases ever carried it.
- Nothing dispatches the action, so no request is answered differently.

## Decisions by the owner

- 2026-11-30 — remove the member before 1.0 rather than carry it through 1.x; this replaces R6 of
  the 2026-11-17 plan, whose premise was that the type had already shipped in 1.0.
