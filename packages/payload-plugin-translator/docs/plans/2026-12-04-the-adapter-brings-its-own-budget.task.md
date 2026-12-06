## Task — the adapter brings its own budget

Build step: 2026-12-01-a-document-divided-into-calls.design.md #9
Requirements: 2026-12-01-a-document-divided-into-calls.design.md

D1 is settled there — the provider declares what one call carries and the plugin does the dividing
— and is not reopened here. What changes is only how the shipped adapter's declaration reaches the
provider.

### Scope

The previous step shipped `OPENAI_CALL_BUDGET` and an optional `callBudget` on the factory's
config, so a host wires the number in by hand. Two places then have to agree and nothing checks
that they do: `askOpenAI` chooses the structured-output envelope, and `createTranslationProvider`
takes the budget. A host passing `structuredOutput: "json_object"` with
`OPENAI_CALL_BUDGET.json_schema` carries a 100-entry ceiling that envelope does not have and pays
for calls nothing required; the reverse pairing meets the schema rejection this design exists to
prevent. Neither mistake is visible at the call site, and neither is caught anywhere.

In:

- `askOpenAI` attaching the budget for the envelope it chose to the function it returns.
- `createTranslationProvider` reading that budget when the config declares none.
- `maxEntries` becoming optional on `CallBudget`, so a provider with no strict schema declares no
  entry ceiling rather than inventing a number large enough never to bind.
- `OPENAI_CALL_BUDGET.json_object` losing its invented 100 000.

Out:

- The `callBudget` member on the factory config. A host on a different model must still be able to
  override, and a hand-written provider has no other way to declare one.
- Any new number. Both ceilings keep the values the previous step measured.
- `fieldTextLimit` and `providerCallConcurrency`. Neither is a property of the model.
- `README.md`. The owner edits their own docs; rows are proposed, not written.

### Decisions

**The budget travels on the function `askOpenAI` returns, not as a second return value.**
`askOpenAI` is published, and every host's config reads `askModel: askOpenAI({ client, params })`.
Returning `{ ask, callBudget }` would be honest in the types and break that line for every existing
host. A third factory — `createOpenAIProvider` taking the client and doing all of it — was compared
too: it reads best at the call site, but it adds a published function beside two that already do
the job, and leaves the two-places-must-agree hazard intact for anyone who keeps using them. A
property on the returned function keeps the call site identical and makes the envelope and its
ceiling physically inseparable.

**A budget written in the config wins over the one the function carries.** A host on a model with a
larger context must be able to raise the ceiling without abandoning the adapter, and the value they
wrote is the one they meant. Preferring the carried budget was rejected: it would make the
published `callBudget` member unreachable for everyone using `askOpenAI`, which is most hosts.

**`maxEntries` becomes optional; absent means no entry ceiling.** The property ceiling belongs to
strict reply schemas. A provider that does not use one must today write a number large enough never
to bind — which is what this package does for `json_object`, with a comment apologising for it.
`readCallBudget` already turns an absent budget into infinity; it now does the same for one absent
ceiling. Keeping it required was rejected: at the call site an invented number is indistinguishable
from a measured one, and only one of them can be trusted.

**A budget declaring neither ceiling is refused.** With both members optional, `{}` type-checks and
would mean "no limits" — which omitting `callBudget` already says, more clearly. Accepting it
silently turns a misspelled member into a no-op that looks configured. `readCallBudget` throws
`TranslatorConfigError`, as it already does for a non-positive number.

**Placement:** the attachment sits in `askOpenAI`, beside the envelope it reads, so the two cannot
drift. The fallback sits in `createTranslationProvider`, where the config is already destructured.

**New surface:** no new name. `AskModel` gains an optional `callBudget` property — an added
optional member on a published type, so the shape check fired. The shapes compared were that
member against a second parameter on `createTranslationProvider`; the member won, because the whole
point of the change is that the two cannot be passed separately.

**Written contract:** none.

**Escalate:** no.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | A provider built from `askOpenAI` with nothing else declared has a call budget. | R2 | Unit test building `createTranslationProvider({ askModel: askOpenAI({ client, params }) })` and reading `provider.callBudget`. | It is `OPENAI_CALL_BUDGET.json_schema`. |
| 2 | The budget matches the envelope that same call chose. | R2 | The same test with `structuredOutput: "json_object"`. | It is `OPENAI_CALL_BUDGET.json_object`, and the two budgets differ. |
| 3 | A budget written in the config still wins. | R2 | Unit test passing a provider config with both a carried budget and an explicit, different one. | The provider carries the explicit one. |
| 4 | A hand-written `askModel` carrying nothing still yields a provider with no budget. | R2 | Unit test with a plain function and no `callBudget`. | `provider.callBudget` is `undefined`, and existing provider construction is unchanged. |
| 5 | A budget may declare only a character ceiling. | R2 | Unit test passing `{ maxCharacters: 1000 }` through `readCallBudget`. | It parses and `maxEntries` comes back `Infinity`. |
| 6 | A budget may declare only an entry ceiling. | R2 | Unit test passing `{ maxEntries: 50 }` through `readCallBudget`. | It parses and `maxCharacters` comes back `Infinity`. |
| 7 | A budget declaring neither ceiling is refused. | R2 | Unit test passing `{}` through `readCallBudget`. | It throws `TranslatorConfigError`, and the message says an empty budget declares nothing. |
| 8 | The shipped `json_object` budget no longer invents an entry ceiling. | R2 | Unit test reading `OPENAI_CALL_BUDGET.json_object`. | `maxEntries` is absent. |
| 9 | A document larger than one call divides although the host declared nothing. | R2 | Pipeline test through `translateContent` with a provider from `askOpenAI` over a stubbed client, and a document above the shipped character ceiling. | The stub records more than one call and every leaf is answered. |
| 10 | The package stays green and introduces no new analyzer finding. | R2 | `bun run test`, `bun run check-types`, and a two-run lint delta against this task's base commit. | Tests and types pass; the delta reports no finding introduced. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–2 | must fail — nothing is carried | **fail**: the only `callBudget` in `askOpenAI.ts` is the word inside the schema-rejection advice. |
| 3 | must fail — nothing is carried, so nothing can lose to an explicit value | **fail**. |
| 4 | must pass — a "stays true" criterion | **pass**: today a factory call without `callBudget` yields a provider without one. |
| 5–6 | must fail — `maxEntries` is required | **fail**: `CallBudget.maxEntries` is `readonly maxEntries: number`, so neither literal type-checks. |
| 7 | must fail — `{}` does not type-check today | **fail**. |
| 8 | must fail — the number is there | **fail**: `maxEntries: NO_SCHEMA_TO_OVERFLOW`, 100 000. |
| 9 | must fail — a provider from `askOpenAI` has no budget, so the plan is one call | **fail**. |
| 10 | must pass | **pass**: 3493 passed / 16 skipped, types clean. |

### Risk notes

- **Risk classification: low.** One optional member on a published type, one property set on a
  returned function, one fallback in a factory. Nothing changes for a host who declares a budget
  explicitly, and nothing changes for a hand-written provider.
- **A wrapped `askModel` loses the budget silently.** A host who wraps the adapter — logging,
  retries, a fallback model — passes their own function, which carries nothing, and gets today's
  single-call behaviour back with no warning. This is inherent to carrying the budget on the
  function; the remedy is that `callBudget` on the config stays, and the docblock says so where the
  wrapper's author will read it.
- **The ceilings are still defaults, not measurements of any host's model.** That does not change
  here; the testing kit shipped in the previous step remains how a host finds out.
