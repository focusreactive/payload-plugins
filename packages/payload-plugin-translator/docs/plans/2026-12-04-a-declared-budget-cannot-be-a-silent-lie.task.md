## Task — a declared budget cannot be a silent lie

Build step: 2026-12-01-a-document-divided-into-calls.design.md #5
Requirements: docs/plans/2026-12-01-a-document-divided-into-calls.design.md

D1's guard clause is settled there — honesty of a declared budget is guarded by
`assertCallBudgetIsHonest` — and is not reopened here.

### Scope

A provider now declares what one call will carry, and the plugin believes it. Nothing checks the
claim. A host who declares a budget their provider cannot actually survive gets exactly the failure
the whole design exists to prevent, except later and with the plugin apparently at fault: the
planner will faithfully pack calls to a ceiling that does not hold.

In:

- `src/testing/CallBudget.invariants.ts` exporting `assertCallBudgetIsHonest`, registering checks
  that drive a declared budget at its worst case against the real provider.
- The `src/testing` barrel publishing it, with `@since 1.0.0`.

Out:

- Any production code. Nothing in `src/core` or `src/server` changes.
- Timing. How long a call may take is the host's client's business, not the budget's.

### Decisions

**Four checks, one per corner of the declared rectangle.** The budget has two ceilings, so the
worst cases are: `maxEntries` values of one character each; one value holding `maxCharacters`
characters; a segments value whose segment count reaches `maxEntries`; and both ceilings at once.
The first three isolate a ceiling so a failure says which one was overstated; the fourth is the
case the planner actually packs toward. Driving only the fourth was rejected: it proves the pair
and leaves the author guessing which number to lower.

**A passing check is "the call completed and gave back everything it was asked".** Four assertions:
the call resolves, every key it answers was sent, **every key it was sent came back**, and at least
one value came back translated rather than failed. The third is what catches truncation — a reply
that completes and quietly omits the values past some count — and it was added after a review found
the kit claimed to catch that and did not. The first catches the ceiling that throws — the vendor's property limit. The
third catches the quieter lie, where a reply at the ceiling comes back empty or truncated; the
measurements behind this design found exactly that shape at the edge, twice. Asserting only that
the call resolves was rejected for missing it.

**A provider that declares nothing registers one named, passing check.** The three candidates were
to pass silently, to refuse, and to skip. Silence is what this kit exists to end. Refusing punishes
a correct configuration — declaring nothing is a supported answer that means "no limit". Skipping
hides the situation in a run's summary. A named check that passes says, in the test output, that
there is no budget to drive, which is information the reader can act on.

**Positional parameters, matching the sibling kit.** `assertTaskRunnerContract(name, make,
capabilities)` is the only other thing in this folder, and a host will meet both. The shape check
fired on a new exported function; the alternative compared was a single options object, which reads
better alone and worse beside its neighbour.

**Placement:** `src/testing/`, because a suite that proves a published contract has to ship with the
package — the same reason the design gives for the runner kit, whose own barrel comment says a suite
living in `__tests__` ships with nothing.

**New surface:** `assertCallBudgetIsHonest`. Callers: a host's own test suite, and the package's
test that proves the kit discriminates. The kit's own type `BudgetProbe` carries the locale pair.

**Written contract:** none beyond the assertion itself, which is the contract.

**Escalate:** no.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | A provider that survives its declared budget passes every check. | R7 | A package test running the kit against a stub provider that answers whatever it is sent. | All four checks pass. |
| 2 | A provider that throws at the entry ceiling fails. | R7 | The same test with a stub that throws once the input holds more keys than it claims. | The entry-ceiling check fails. |
| 3 | A provider that throws at the character ceiling fails. | R7 | A stub that throws once the text it is sent is longer than it claims. | The character-ceiling check fails. |
| 4 | A reply that answers nothing at the ceiling fails. | R7 | A stub that resolves with `{}` at the worst case. | The check fails rather than passing on a completed call. |
| 5 | A reply carrying a key nobody sent fails. | R7 | A stub that answers an extra key. | The check fails. |
| 6 | A provider declaring no budget is reported, not skipped and not failed. | R7 | Run the kit against a provider with no `callBudget` and read the reported check names. | Exactly one check runs, it passes, and its name says no budget is declared. |
| 9 | A reply that completes but drops values it was sent fails. | R7 | A stub answering only the first key of whatever it is given. | The checks that send more than one value fail; the single-value check passes. |
| 10 | The worst case reaches a character ceiling that does not divide evenly by the entry ceiling. | R7 | A stub declaring 10 characters over 4 entries that refuses any multi-value call not carrying exactly 10. | Its "both ceilings" check passes. |
| 11 | A budget whose ceilings cannot both be reached is reported. | R7 | Read the check names the kit registers. | A named check asserts `maxEntries` is at most `maxCharacters`. |
| 7 | The kit is reachable from the published testing entry point. | R7 | `grep` the barrel, and a type-level import of `assertCallBudgetIsHonest` from `src/testing/index.ts`. | The name is exported and the import type-checks. |
| 8 | The package stays green and introduces no new analyzer finding. | R7 | `bun run test`, `bun run check-types`, and a two-run lint delta against this step's base commit. | Tests and types pass; the delta reports no finding introduced. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–6, 9–11 | must fail — the kit does not exist | **fail**: `src/testing` holds only the runner kit, so no test can be constructed. |
| 7 | must fail — the name is not exported | **fail**: the barrel names only `assertTaskRunnerContract`. |
| 8 | must pass | **pass**: 3476 passed / 16 skipped, types clean, no introduced finding. |

### Risk notes

- **Risk classification: low**, with one caveat: the kit is **published API** from the moment it
  ships, so its parameter shape cannot change without a major bump. That is why the shape was
  compared against the sibling kit rather than chosen.
- **The kit is meant for a real provider and costs real calls.** Against a stub that answers
  nothing it fails, which is correct — a stub cannot prove a budget honest — but a host who wires it
  into a unit suite by mistake will see a confusing failure. The docblock says so plainly.
- **It cannot prove a budget is not too small.** Nothing here tells a host they could declare more;
  understating is safe and costs only extra calls.
