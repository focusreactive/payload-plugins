# One spelling of every path

- **Date:** 2026-11-28
- **Risk:** Low — no path string changes value; the registered set is pinned by a boot test
  that lists all eleven paths and is unchanged by this work.
- **Related:** the owner's draft [the client stops naming the run](2026-11-16-the-client-stops-naming-the-run.md)
  re-addresses two of these routes. Nothing here moves a path, so that draft's decisions are
  untouched and its line references into the two status models still resolve.

## The problem

`types/wire/endpoints.ts` claimed to be the one spelling of each path — "the client, the stub
and the real routes all read it from here". For half the table that was false. Of its eight
entries, four were read by the route that serves them and four were written out a second time
as a literal in the route file:

| Entry | Second spelling |
|---|---|
| `cancel` | `server/features/cancel/route.ts` |
| `runNow` | `server/features/run-translation/route.ts` |
| `dismissStaleness` | `server/features/staleness/route.ts` |
| `translateField` | `server/features/translate-field/route.ts` |

The two copies agreed, and a test kept them agreeing: the registration check asserts each
entry's spelling is among the routes a real boot registers. So this was duplication under
guard rather than a live defect — but the guard reconciles two places after the fact, where
reading one place cannot drift at all. The method was duplicated the same way.

A second, smaller claim in the same docblock was also loose. The table is not the plugin's
whole HTTP surface: three registered routes are absent from it.

## What already exists

- project: `ENDPOINTS` is already the mechanism, already read by the client repository, the
  stub routes, the ability derivation, and by the route files serving four of its eight entries
  — three files, since one of them registers two routes. The design that introduced the state
  reads named it "the one spelling of each path" among what it reused.
- project: `server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts` already
  boots the plugin and pins all eleven registered paths by name, so a route added without a
  decision already fails a check.
- verdict: no new code and no new guard. Four files are pointed at the table that already
  exists, and a docblock is corrected to match what the table is.

## Decisions

### D1 — The four route files read the table; the table does not grow

Each of the four now takes both its path and its method from its entry.

*Rejected:* leaving them and relying on the registration test. It catches drift, which means
drift can happen and be reconciled by hand; reading one value means the two cannot differ.

### D2 — The three routes the admin does not call stay out of the table

`GET {basePath}/document/:collection_slug/:collection_id`,
`GET {basePath}/collection/:collection_slug` and
`GET {basePath}/stale/:collection_slug/:collection_id` keep their literals.

The table's keys are what the client's repository selects a route by — its `route()` helper is
generic over `EndpointName` and derives each route's path parameters from the entry. Adding
routes no client calls would widen that type with names the repository can never use, to make
a docblock true that is better corrected instead.

*Chosen instead:* the docblock now says what the table is, and names the boot test as the
place the complete registered set is pinned.

### D3 — The two run-status paths are not renamed here

`GET {basePath}/document/...` and `GET {basePath}/collection/...` are the run-status reads.
`GET {basePath}/document-state/...` and `GET {basePath}/list-state/...` are the state reads.
In English "status" and "state" are synonyms, and the first pair's paths name a noun with no
verb at all, so the route list does not tell a reader which read is which.

Renaming them is not done, for reasons that are about the surface rather than the names:

- They are a published HTTP surface on a package in its 1.0 pre-release. The admin stopped
  calling them when the state reads landed, but a host may call them directly, and nothing in
  the repository records an intent to retire them.
- The access actions they are guarded by — `document-status` and `collection-status` — are
  published, carry `@since 1.0.0`, and are deliberately reused by the state reads so that a
  host's existing guard keeps working. The names are load-bearing beyond the routes.
- A change to a published route belongs in the deprecation ledger with the rest of the major's
  tail, next to the route removal the owner's draft already schedules.

This is recorded as a question for the owner rather than carried out, and it is the one part
of this work left undone.

## Acceptance criteria

| # | Criterion | How it is checked | Passes when |
|---|---|---|---|
| AC1 | No route file writes out a path the table already holds | `grep -n "path:" src/server/features/*/route.ts` | the only literals left are the three routes of D2 |
| AC2 | The registered paths are exactly what they were | `bunx vitest run src/server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts` | green, its eleven-path list unchanged |
| AC3 | A change to an entry moves the route that serves it | change one entry's path, run the boot test, revert | red, naming the moved path; green after revert |
| AC4 | The admin is still told the same abilities | `bunx vitest run src/server/modules/plugin-config/__tests__/theAdminIsToldWhatRegistered.test.ts` | green |
| AC5 | `bun run check-types` exits 0, `bun run lint` is 0/0, no test fails | run all three | all clean, 0 failed |
| AC6 | The published surface is unchanged | exported names from the built `.d.ts` of every entry point, against the pre-change snapshot | the comparison is empty |

## Pre-flight — each check run against the untouched tree

| # | Polarity | Result before the change |
|---|---|---|
| AC1 | must FAIL now | FAILS — four route files carry a second spelling |
| AC2 | must PASS now | PASSES — eleven paths, green |
| AC3 | must FAIL now | FAILS — changing `cancel` moved the client only; the route's own literal stayed |
| AC4 | must PASS now | PASSES — green |
| AC5 | must PASS now | PASSES — types clean, lint 0/0, 3306 passed |
| AC6 | must PASS now | PASSES — 61 names across 7 entry points |

## Risk notes

- **A path's value must not change.** The whole point is that the same strings are now read
  from one place; if a copy had silently disagreed with its entry, pointing the route at the
  entry would move a live route. The boot test's eleven-path list is what proves none moved,
  and it was green before and after without being edited.
- **The method travelled with the path.** Each entry carries both, and the four routes now
  take both. A method typed as the literal from the table is narrower than the `string` the
  framework accepts, which the type-check confirms rather than the reader.

## Left for the owner

The two run-status routes are reached by no admin code: the client's repository has nine
methods and none of them is a status read. They remain registered, guarded, and exercised by
six integration tests in the sandbox app, so they are a surface a host may be using rather
than dead code. Two questions follow, and both are the owner's:

- whether they are the intended host-facing read API for 1.0, in which case their paths should
  say what they read, or a leftover of the work the state reads replaced, in which case they
  belong in the deprecation ledger;
- one of them answers an empty list for a document the caller may not see, where the state
  reads answer as if the document were absent. That difference was recorded when the state
  reads were designed and has not been closed.
