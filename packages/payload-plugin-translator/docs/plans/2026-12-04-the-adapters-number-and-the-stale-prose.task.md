## Task — the adapter's number, and the prose that says a request is indivisible

Build step: 2026-12-01-a-document-divided-into-calls.design.md #6
Requirements: docs/plans/2026-12-01-a-document-divided-into-calls.design.md

### Scope

Five steps built the machinery for dividing a document across provider calls. Nothing yet tells an
OpenAI host what number to declare, and three places in the package still state, in prose an editor
or a developer reads, that a request cannot be divided — which was true when they were written and
is the thing this work undid.

In:

- `OPENAI_CALL_BUDGET` for the shipped adapter, with a different number per structured-output
  envelope, since only `json_schema` carries a property ceiling.
- **`callBudget` on `TranslationProviderConfig`.** Found while investigating: the factory the
  package recommends has no way to take a budget, so until now a host could not declare one at all
  unless they hand-wrote a provider. The adapter's number had nowhere to go.
- The schema-rejection advice, which currently tells a host to "translate a smaller subtree".
- `tooLongMessage` in the field route, which tells an editor to restructure their content even
  where translating the whole document would now divide the work and succeed.
- A correction note on the completed task contract that carries the same claim.

Out:

- `README.md`. The owner edits their own docs; the rows are proposed, not written.
- Measuring a real property ceiling. The number shipped is a safe default, which D1 already records
  as a consequence rather than a measurement.

### Decisions

**The budget is a constant per envelope, not a function of the model.** `askOpenAI` holds the model
in a closure and nothing above it can read which model answers — D1 records this as the reason the
plugin cannot discover a budget. So the adapter ships two numbers keyed by what the host *does*
choose, the structured-output envelope, and the host picks the one matching their call. A function
taking a model name was rejected: it would promise per-model accuracy the package cannot keep, and
would go stale silently as vendors change.

**`json_schema` gets a conservative entry ceiling; `json_object` gets none.** The property ceiling
exists only for the strict envelope, which is what `buildResponseSchema` emits one property per wire
key into. For `json_object` the only ceiling is length, so its entry number is set high enough to
never bind before characters do. Giving both the same number was rejected as describing a limit the
looser envelope does not have, which would cost a host extra calls for nothing.

**The character number is the measured one, for both envelopes.** 22 560 characters returned in
26.4 s against the model behind this design's measurements, and 56 400 failed. The shipped number
sits just below the measured success, the same basis `fieldTextLimit` uses — one measurement, two
consumers, rather than two numbers that can drift.

**The factory takes a budget and forwards it.** The alternative was to leave hosts to spread the
provider and add the property themselves. That was rejected because the factory exists so a host
does not hand-assemble a provider, and because the budget is exactly the kind of declaration the
factory's own validation argument applies to. `CallBudget` still is not exported: contextual typing
from the config covers an object literal, which is D1's stated reason.

**The refusal names where the limit lives, not what will happen to this field.** A first wording
promised that the document run "divides its work across several calls", which reads as a promise
that this field will translate there. It will not when the field holds one unbroken word longer
than the budget, or a paragraph of more formatting runs than the budget's entry ceiling: the
planner reports such a value and the document run writes everything else, leaving this field in its
source language. Promising the editor a trip that fails is the trap the original wording avoided.
The message now says only that the document run is not held to *this* limit, which is true in every
case, and the per-value verdict built two steps earlier is what reports the rest.

**The advice is conditional on a declared budget.** Telling an editor to split
their content into blocks is sound where nothing would divide the request anyway, and needless
where the document route now would. The handler already holds the provider, so it can tell the two
apart for free. A single unconditional message was rejected in both directions: pointing at the
document route where no budget is declared trades a clean one-field refusal for a whole-document
failure, which is the trap the original wording was written to avoid, and never pointing at it
sends editors to restructure content that would translate as it stands.

**The completed contract gets a correction note, not an edit.** Rewriting the rationale of a task
that shipped would make the record say the author knew in advance something they learned later. The
note names what changed, when, and which step changed it. A reader following the history sees both
the decision and its expiry; a reader of an edited file would see only an answer that was never
given.

**Placement:** the constant sits beside the adapter whose ceiling it describes, under
`translation-providers/openai/`, and is published through that module's barrel and the package root
— a host must name it to pass it.

**New surface:** `OPENAI_CALL_BUDGET`, with `@since 1.0.0`. Callers: a host's plugin config, and the
package's own test. `callBudget` on `TranslationProviderConfig` is an added optional member on a
published type; the shape check fired, and the two shapes compared were an optional member on the
existing config against a second factory argument. The member won, because every other thing the
factory needs already arrives that way.

**Written contract:** none.

**Escalate:** no.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | The adapter ships a budget for each structured-output envelope. | R10 | Unit test reading `OPENAI_CALL_BUDGET`. | Both envelopes are present and their entry ceilings differ. |
| 2 | The strict envelope's entry ceiling is the smaller one. | R10 | The same test. | `json_schema`'s `maxEntries` is below `json_object`'s. |
| 3 | A host can declare a budget through the factory. | R10 | Unit test building a provider with `createTranslationProvider` and a budget, then reading `provider.callBudget`. | It is the budget that was passed. |
| 4 | A factory call that declares nothing still yields a provider with no budget. | R10 | The same test, without the member. | `callBudget` is `undefined`, and existing provider construction is unchanged. |
| 5 | The budget the adapter ships is one the splitter accepts. | R10 | Unit test passing `OPENAI_CALL_BUDGET.json_schema` through `readCallBudget`. | It parses without throwing and both ceilings come back as declared. |
| 6 | No code still advises translating a smaller subtree. | R11 | `grep -rn "smaller subtree" src/`. | No match. |
| 7 | The schema-rejection advice names dividing the request. | R11 | Unit test on the advice text for `schema-rejected`. | It mentions declaring a call budget. |
| 8 | The completed contract's expired constraint is marked as expired. | R12 | Read the correction note in `2026-12-01-a-field-too-long-says-so.task.md`. | The note names what changed, when, and which step changed it, and the original text is left as written. |
| 9 | The field route's refusal says where the limit lives, and promises nothing about this field. | R11 | Two unit tests on the field handler: one with a provider declaring a budget, one without. | With a budget the message says the document run is not held to this limit; without one it still points at splitting or shortening, because nothing would divide it there either. |
| 10 | The published surface names the new constant. | R10 | Type-level import of `OPENAI_CALL_BUDGET` from `src/index.ts`. | It resolves and type-checks. |
| 11 | The package stays green and introduces no new analyzer finding. | R10 | `bun run test`, `bun run check-types`, and a two-run lint delta against this step's base commit. | Tests and types pass; the delta reports no finding introduced. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–3, 5, 7, 10 | must fail — none of it exists | **fail**: no constant, no factory member, no reworded advice. |
| 4 | must pass — a "stays true" criterion | **pass**: today every provider from the factory has no budget. |
| 6 | must fail — the phrase is in the advice today | **fail**: one match in `askOpenAI.ts` and two in its test. |
| 8 | must fail — the contract carries the constraint unqualified | **fail**: `docs/plans/2026-12-01-a-field-too-long-says-so.task.md` states it with no note. |
| 9 | must fail — the message never mentions the document route | **fail**: two tests pin that it does not, and neither distinguishes a declared budget. |
| 11 | must pass | **pass**: 3484 passed / 16 skipped, types clean, no introduced finding. |

### Risk notes

- **Risk classification: low.** A constant, one optional member on a factory config, and prose. No
  control flow changes; nothing is wired into a path by default, because declaring the budget stays
  the host's choice.
- **The shipped numbers are a default, not a measurement of any host's model.** The entry ceiling in
  particular is chosen to be safe rather than tight, and the testing kit from the previous step is
  how a host finds out whether it holds for them. Both facts belong in the README rows, which are
  proposed rather than written.
