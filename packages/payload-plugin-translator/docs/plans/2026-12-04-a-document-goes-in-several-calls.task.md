## Task — a document goes in several calls

Build step: 2026-12-01-a-document-divided-into-calls.design.md #3
Requirements: docs/plans/2026-12-01-a-document-divided-into-calls.design.md

Decisions D2, D3, D4, D9 and D10 are settled there and are not reopened here. This is the step
after which a document larger than one provider call is actually translated.

### Scope

In:

- `model/runCalls.ts` — launches the planned calls with a cap, stops launching after the first
  failure, awaits every started call, holds an empty reply aside.
- `model/mergeAnswers.ts` — reassembles the per-call answers into one answer keyed by the original
  index, tolerating keys a call was not sent.
- `model/rejoinParts.ts` — puts a cut value back together before anything judges it.
- `model/index.ts` — now justified: the stage, outside the folder, imports through it.
- `CallPolicy` gains its `split` arm; `TranslationPipeline` takes the policy and hands it to the
  translation stage; `readCallBudget` starts being called on the live path.
- `providerCallConcurrency` in `settings.ts`, default 4, validated like `fieldTextLimit`.
- The document route states `{ mode: "split", concurrency }`; the field route keeps `single`.

Out:

- The oversized value's verdict — build step 4. Until then an index the planner reports is simply
  not sent, and its leaf stays unanswered, which is the behaviour R4 already defines.
- The testing kit, the adapter's own budget number, the README — steps 5 and 6.

### Decisions

**A call's wire keys are positions within that call, not global indices.** Once a value can be cut,
two pieces in one call may share an index, so the index cannot be the key. Position is unique by
construction and keeps R8's "a chunk's answer keys are a subset of what it was sent" true without a
check. It also keeps the no-budget path identical: with one call holding every value in order,
position equals index, so the wire bytes are what they are today. The alternative — minting
synthetic global indices for parts — was rejected because it invents a second index space that the
merger would have to translate back, and nothing else in the pipeline would understand it.

**`runCalls` takes a `translate` closure, not the provider and the request.** The unit's job is the
pool and the failure join; giving it the provider would drag `TranslationRequest` and the provider
interface into a file about scheduling, and make every test build a provider. The stage, which
already holds both, closes over them. The alternative — passing provider and request through — was
rejected on the same rule that keeps `weigh` from knowing the wire.

**The held empty reply goes out through the same wrapper every other provider failure goes through.**
D9 asks for the error "rethrown unchanged", which means unchanged where the run-level verdict is
made — not unwrapped. `asUserFacingFailure` turns a provider `code` into a reason a person can act
on, and `key-set-mismatch` already maps to "translation-incomplete"; skipping it would be a silent
behaviour change for the single-call case, which is exactly what this step must not cause. The
original error stays on `cause`, where it is today.

**`runCalls` throws the first real failure after the drain; it returns the empty reply.** D4 wants a
whole-call failure to fail the run, and D9 wants an empty reply to be judged once for the run. Those
are different outcomes, so they leave the function differently: a throw for the first, a returned
value for the second. Returning both as a union was rejected — it would make every caller branch on
a shape where the language already has the right mechanism for one of the two.

**The empty reply is recognised by its `code`, never by its class.** `asUserFacingFailure` in the
same stage already reads `thrown.code` and names no error class, which is what keeps `src/core` free
of `src/translation-providers`. Importing `KeySetMismatchError` would add exactly the edge the core
dependency scan exists to forbid.

**A `single` policy ignores a declared budget.** Policy decides whether the budget is consulted at
all; under `single` the stage plans against the unlimited budget, so a field route cannot be split
by a provider's declaration. The alternative — consulting the budget and asserting the plan came
back as one call — was rejected as a check that can only fail at runtime, where the type system and
one branch already make it impossible.

**Placement:** the three new units join the other pure model files; the wiring lives in the stage
and in `plugin.ts`, where every other setting is relayed.

**New surface:** `runCalls`, `mergeAnswers`, `rejoinParts`, and the `model/` barrel. Callers:
the translation stage for all three now, and build step 4 for `mergeAnswers`' oversized handling.
The shape check fired on `CallPolicy` gaining a second arm and on the pipeline options gaining a
member; both shapes were settled in D2 and D4 and are not reopened.

**Written contract:** yes. `runCalls` owes callers a failure join its signature cannot state — that
no call is left unawaited, that nothing launches after the first failure, and that an empty reply is
not a failure. `rejoinParts` owes that parts rejoin to one value or to none. That puts both on the
contract-first path: tests written from these promises, red against stubs, before the implementation.

**Escalate:** no — the design covers this step.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | With no declared budget, a run makes exactly one call carrying every value in index order. | R1 | Unit test on the stage with a provider that records its inputs. | One call; its keys are `0..n-1` and its values match `ctx.textMap` exactly. |
| 2 | A declared budget smaller than the document produces several calls, and the document still comes back whole. | R1 | Stage test with a budget forcing three calls and a provider that upper-cases. | Three calls; every leaf is translated in the result. |
| 3 | Answers merge back to the original index whichever call carried them. | R8 | Unit test on `mergeAnswers` with a plan whose second call holds indices 2 and 3. | The merged answer has keys 0–3 with each call's text under its own index. |
| 4 | A key a call was not sent is dropped rather than written somewhere. | R8 | Unit test on `mergeAnswers` with an output carrying an extra key. | The extra key appears nowhere in the merged answer. |
| 5 | The first whole-call failure fails the run and nothing is written. | R3 | Stage test where call 2 of 3 rejects; plus a document-route test asserting the save is not reached. | The stage rejects, and `saveTranslation` was not called. |
| 6 | Nothing is launched after the first failure. | R3 | Unit test on `runCalls` with 6 calls, a cap of 2, and call 1 rejecting; the translate closure counts its invocations. | Fewer than 6 invocations, and the count stops rising after the rejection. |
| 7 | Every started call is awaited before the failure surfaces. | R3 | Unit test with two deferred calls, one rejecting and one resolving later; the resolving one records when it settled. | The rejection surfaces only after the slow call has settled. |
| 8 | Calls run concurrently up to the cap. | R6 | Unit test with 6 calls, a cap of 3, recording how many are in flight at once. | The peak in flight is 3, never 4. |
| 9 | One call answering nothing does not fail a run where another answered. | R4 | Stage test: two calls, the first rejects with a `key-set-mismatch` code, the second answers. | The stage resolves, the document is produced, and the first call's leaves keep their source text. |
| 10 | A run where nothing at all assembled fails with the provider's own error carried through. | R3 | Stage test where every call rejects with a `key-set-mismatch` code. | The stage rejects, the failure carries `code: "key-set-mismatch"`, and its `cause` is the very object the first such call threw. |
| 11 | A cut value is rejoined before it is judged, and comes back as one translated leaf. | R13 | Stage test with a budget forcing one long text value into three parts. | The leaf is answered once, and its text is the three answers in order. |
| 12 | A cut value with one part unanswered keeps its source text whole. | R13 | Unit test on `rejoinParts` with the middle part missing. | It answers nothing, so the leaf keeps its source — never a half-translated value. |
| 13 | The no-budget path is byte-for-byte today's. | R1 | The existing translation-path suite, unchanged, plus criterion 1. | Every pre-existing test passes with no assertion edited. |
| 14 | The concurrency cap is a validated host setting. | R6 | Unit test on `resolveSettings` for the default and for `0`, `-1`, `NaN`, `Infinity`. | Default 4; each bad value throws `TranslatorConfigError` naming the setting. |
| 15 | The field route still cannot be split. | R1 | The step-2 test asserting it passes `single`, plus a stage test that `single` ignores a declared budget. | Both pass; under `single` exactly one call is made however small the declared budget. |
| 16 | The package stays green and introduces no new analyzer finding. | R1 | `bun run test`, `bun run check-types`, and a two-run lint delta against this step's base commit rather than a stored number. | Tests and types pass; the delta reports no finding introduced by this change. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1 | must fail — the stage makes one call but no unit reports a plan | **fail**: no plan exists; the test cannot be constructed against today's stage. |
| 2–12 | must fail — nothing splits, merges or rejoins | **fail**: the units do not exist. |
| 13 | must pass — a "stays true" criterion | **pass**: the translation-path suite is green today. |
| 14 | must fail — the setting does not exist | **fail**: `resolveSettings({})` has no `providerCallConcurrency`. |
| 15 | half passes — step 2's test passes, the stage test cannot be built | **mixed**, recorded as such. |
| 16 | must pass | **pass**: 3413 passed / 16 skipped, types clean, lint 0 errors. The 304 figure recorded earlier predates the two committed steps, so the delta is measured against the base commit instead. |

### Risk notes

- **Risk classification: high.** This is the first step that changes the live translation path, and
  that path is shared by both routes. Tests are required rather than optional, the regression sweep
  is mandatory and evidenced, and three review angles run instead of one.
- **A silent behaviour change is the thing to fear**, not a crash. The no-budget path must be
  identical; criterion 13 plus the untouched translation-path suite is what proves it.
- **The failure join has no structural guard.** D4 says so plainly: "drain before throw" is held by
  a test and nothing else. Criterion 7 is that test, and it is named here so it is not quietly
  dropped later.
- **Concurrency is bounded per run, not per process.** The design records this as open; the default
  of 4 is not raised here.
