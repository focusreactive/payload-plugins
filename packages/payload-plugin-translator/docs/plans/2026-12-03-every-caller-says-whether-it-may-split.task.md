## Task — every caller says whether it may split

Build step: 2026-12-01-a-document-divided-into-calls.design.md #2
Requirements: docs/plans/2026-12-01-a-document-divided-into-calls.design.md

Decision D2 is settled there and is not reopened here.

### Scope

The field route and the document route go through the same `translateContent`. Once a provider
declares a budget, nothing in the code would stop the field route from being split — and R9 says it
must never be. This step makes that a type error rather than a convention, before the splitting it
guards against exists.

In:

- `core/translation-pipeline/model/CallPolicy.ts` — whether this caller may divide its work.
- `callPolicy`, **required**, on `TranslateContentArgs`.
- The two production call sites and the seven test call sites stating their policy.
- A unit test pinning that the field route states `single`.

Out:

- Any behaviour change. Every caller states `single`, which is what every caller does today.
- The runner, the splitter wiring, concurrency — build step 3.
- The folder barrel, for the reason build step 1 recorded.

### Decisions

**`CallPolicy` carries one arm now, not two.** The design's step 3 has the document route switch to
`{ mode: "split", concurrency }`. Defining that arm here would be a type a caller could pass and get
nothing from, because the runner does not exist until step 3 — a silently ignored option is worse
than an absent one. A union is widened without touching a call site, so step 3 adds the arm and the
guard built here still holds. The alternative — define both arms and throw on `split` — was rejected
as a shim with no consumer, built only to be deleted one step later.

**Required on `TranslateContentArgs`, and nowhere else yet.** The argument type is the seam new call
sites come through, so that is where forgetting must not compile. The design also placed a defaulted
member on the pipeline's own options; that is deferred to build step 3, because until the runner
exists nothing would read it and a stored, unread field is a field that can drift from its meaning.
`translateContent` therefore requires the policy and does not yet destructure it: the type demands
the statement, and only one statement is possible, so the promise is kept trivially until step 3
gives `split` a meaning. The pipeline class, built 26 times in two test files, is left untouched.

**Placement** follows D2: `CallPolicy.ts` joins the other pure model files under
`core/translation-pipeline/model/`, imported by path while no barrel exists.

**New surface:** `CallPolicy` — callers are `translateContent` now and `planCalls`' caller in step 3.
The shape check fired on adding a parameter to an exported function; the two shapes compared were a
required member of the existing args object and a separate positional argument. The member won: the
args object is already how every other input reaches `translateContent`, and a positional flag beside
a twelve-member object reads as an afterthought.

**Written contract:** none. Nothing added here owes a caller more than its signature states.

**Escalate:** no.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | Omitting the policy at a `translateContent` call site does not compile. | R9 | A scratch file calling `translateContent` without `callPolicy`, run through `tsgo` with the package's check config. | The compiler reports the missing property; deleting the scratch file restores a clean run. |
| 2 | The field route states that it may not split. | R9 | Unit test on the field handler asserting the `translateContent` call carries `callPolicy: { mode: "single" }`. | The assertion passes, and fails if the handler stops passing it. |
| 3 | The document route states its policy too. | R9 | Unit test on `translateOrWrap`'s call arguments. | The call carries `callPolicy: { mode: "single" }`. |
| 4 | The pipeline class is left alone, so its 26 construction sites keep compiling. | R9 | `bun run check-types`, plus `git diff --stat` over the two test files that build it. | Exit 0, and neither file appears in the diff. |
| 5 | Nothing about translation behaviour changed. | R9 | `bun run test` over the package. | The same tests pass as before this step, with no assertion relaxed or removed. |
| 6 | The package stays green. | R9 | `bun run test`, `bun run check-types`, `bun run lint`. | Tests and types pass; lint reports no warning above the 304 recorded after the base merge. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1 | must fail — `callPolicy` does not exist, so omitting it compiles | **fail**: a call without it type-checks clean today. |
| 2 | must fail — the handler passes no policy | **fail**: no such property in the call. |
| 3 | must fail — same | **fail**: no such property in the call. |
| 4 | must pass — a "stays true" criterion | **pass**: `check-types` exits 0. |
| 5 | must pass | **pass**: 3408 passed / 16 skipped. |
| 6 | must pass | **pass**: types clean, lint 304 warnings / 0 errors. |

### Risk notes

- **A one-armed union reads oddly** until step 3 widens it. That is the honest state of the work:
  the guard is real now, the capability is not.
- **Seven test call sites must name a policy.** Each is a mechanical addition; the risk is editing a
  test's meaning while touching it, which criterion 5 is what catches.
- **Risk classification: low.** No behaviour changes, the type system carries the guarantee, and the
  default fails safe.
