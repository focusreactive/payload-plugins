## Task — what a provider declares has one home

Build step: 2026-12-01-a-document-divided-into-calls.design.md #8
Requirements: 2026-12-01-a-document-divided-into-calls.design.md

D1's split of responsibility is settled there — the provider declares what one call carries, the
plugin does the dividing — and is not reopened. What this step changes is the **shape** of that
declaration on the published port, which D1 also fixed and which the 1.0 line has not yet shipped.

### Scope

`TranslationProvider` today is one method and one loose data member:

```ts
export interface TranslationProvider {
  translate(input: TranslationInput, request: TranslationRequest): Promise<TranslationOutput>;
  readonly callBudget?: CallBudget;
}
```

The sibling port in this package answers the same question differently. `TaskRunnerProvider` keeps
everything it declares about itself under one named member, `capabilities: RunnerCapabilities`,
and that is the precedent this design cited when it chose to have the provider declare rather than
have the plugin discover. The budget did not follow it. While one declaration exists the two shapes
read the same; the second one decides whether the port stays "what I do, and what I declare" or
becomes a bag of loose flags, and by then the shape is a host's to migrate rather than ours.

In:

- `ProviderCapabilities`, a new type beside the port, carrying `callBudget`.
- `TranslationProvider.capabilities`, replacing the direct `callBudget` member.
- `TranslationProviderConfig.capabilities`, replacing the factory config's flat `callBudget`.
- The three readers: the translation stage, the field route's refusal wording, the testing kit.
- A dated note on D1 recording that its chosen shape was replaced and why.

Out:

- `settings.providerCallConcurrency`. It is how many calls the plugin keeps in flight, which is the
  deployment's business and not a property of the model; a provider author cannot know a host's
  rate limit. It stays a plugin option.
- Any change to what the budget means, to its two ceilings, or to when it is read.
- `README.md`. The owner edits their own docs.

### Decisions

**The group is optional and so are its members.** The precedent is stricter — `capabilities` is
required on `TaskRunnerProvider` and both its members are required booleans, because a runner must
answer yes or no about a route that will or will not be registered. Copying that here would stop
fifteen hand-written `{ translate }` literals in this package and one in the sandbox app from
compiling, which R2 forbids. The other shape compared was an optional group whose `callBudget` is
required: it removes the meaningless empty group, but it also makes a second, budget-less
declaration impossible to state — which is the whole case for grouping. The cost accepted is two
levels of optionality for one fact, and a `capabilities: {}` that type-checks and means what
omitting it means. That costs nothing at runtime: absence already becomes an unlimited budget in
one place.

**The member is named for the role the package already names.** `capabilities` is this repo's word
for what a pluggable part declares about itself and the plugin cannot discover — `RunnerCapabilities`
says exactly that in its own docblock. `limits` or `constraints` describe a budget better and would
be wrong the moment a boolean joins, and either would leave two sibling ports using two words for
one role, which is the drift this step exists to stop.

**The factory config mirrors the port.** The alternative was to leave `callBudget` flat on
`TranslationProviderConfig` and have the factory wrap it. That was rejected because the two types
sit next to each other in the published surface and a host reads one and writes the other; two
spellings of one fact across them is how the loose member got there in the first place. The cost is
one more level in the snippet a host copies, and the next step removes the need to write it at all.

**Placement: its own file, beside the port.** `ProviderCapabilities.types.ts` sits beside
`TranslationProvider.interface.ts`, as the runner's capabilities type sits beside the runner's port.
It carries the `.types.ts` suffix and `CallBudget.ts` is renamed to match. Both are files this work
created and both export nothing but types; spelling them differently from the type files this same
change adds elsewhere would leave one piece of work naming one kind of file two ways. The runner's
own capabilities file keeps its older unsuffixed name: it is not this work's file, and renaming it
belongs with whoever lands the naming rule it predates.

**New surface:** `ProviderCapabilities`. Callers: `TranslationProvider` and
`TranslationProviderConfig`. It is published through the domain folder's barrel, because the factory
outside that folder names it, and **not** re-exported from `src/index.ts`: an object literal takes
its type from the annotated target it is assigned to, and a class property is inferred and then
checked against the interface the class implements, so neither needs to name the type. That is the
reason `CallBudget` is not exported either. The shape check fired on a changed member of a published type and on an optional member;
the two shapes compared are recorded above.

**Written contract:** none beyond the type. That absence means "declares nothing" is already
encoded in one place and covered by its own tests.

**Escalate:** no. The governing design is adopted; this amends one of its decisions on the owner's
instruction and records the amendment next to that decision.

**Order:** this lands **before** the adapter step. That step teaches `askOpenAI` to carry its own
budget and the factory to read it; building it first would write the plumbing in the flat shape and
then move the same lines again.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | The port carries no `callBudget` member of its own. | R2 | `grep -n "callBudget" src/core/domain/translation-providers/TranslationProvider.interface.ts`. | No match. |
| 2 | The port carries one optional `capabilities` member. | R2 | The same file, read. | `readonly capabilities?: ProviderCapabilities` is the only data member beside `translate`. |
| 3 | A provider that declares nothing still compiles and still means "no limit". | R2 | `bun run check-types` over the fifteen hand-written `{ translate }` literals in this package and the one in the sandbox app, plus the translation-path suite unedited. | Types pass and every one of those suites passes. |
| 4 | A document larger than one call still divides when the budget is declared through the group. | R2 | Stage test through `translateContent` with a provider declaring `capabilities.callBudget` and a document over the ceiling. | More than one call is recorded and every leaf is answered. |
| 5 | The factory forwards a declared group. | R2 | Unit test building a provider with `createTranslationProvider({ askModel, capabilities })`. | `provider.capabilities` is the value that was passed. |
| 6 | A factory call that declares nothing yields a provider that declares nothing. | R2 | The same test without the member. | `provider.capabilities` is `undefined`. |
| 7 | The field route still tells a declared budget from none. | R2 | The two refusal tests in `translate-field/__tests__/handler.test.ts`, with the declaration moved into the group. | With a budget the message says the document run is not held to this limit; without one it still points at splitting or shortening. |
| 8 | The testing kit drives a budget declared through the group. | R2 | The package test that proves the kit discriminates, with its stubs declaring through `capabilities`. | The kit's checks still pass for an honest provider and still fail for each lying one. |
| 9 | Neither `CallBudget` nor `ProviderCapabilities` reaches the package entry point. | R2 | `grep -nE "CallBudget\|ProviderCapabilities" src/index.ts`, plus the barrel test. | No match, and the barrel test passes. |
| 10 | The design's own record says its shape was replaced. | R2 | Read D1 in the design document. | A dated note names the new shape, this step, and why the old one was chosen. |
| 11 | The package stays green and introduces no new analyzer finding. | R2 | `bun run test`, `bun run check-types`, and a two-run lint delta against this task's base commit. | Tests and types pass; the delta reports no finding introduced. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–2 | must fail — the port carries the flat member | **fail**: `TranslationProvider.interface.ts:116` is `readonly callBudget?: CallBudget`, and no `capabilities` member exists. |
| 3 | must pass — a "stays true" criterion | **pass**: types are clean and the suite is green at 3493 passed / 16 skipped. |
| 4–6, 8 | must fail — nothing declares through a group | **fail**: `capabilities` does not exist, so no such test can be written. |
| 7 | must fail as written — the existing test declares flat | **fail**: `handler.test.ts:118` spreads `callBudget` onto the provider directly. The behaviour it proves must survive the move. |
| 9 | must pass — a "stays true" criterion | **pass**: `src/index.ts` names neither today. |
| 10 | must fail — D1 records the flat property with no note | **fail**. |
| 11 | must pass | **pass**: 3493 passed / 16 skipped, types clean, no introduced finding. |

### Risk notes

- **Risk classification: high.** The change alters a published interface that hosts implement
  themselves, and every declaring site in the package and the sandbox app moves with it. What makes
  it affordable is that the 1.0 line is unreleased and the member stays optional; what proves it is
  `check-types` over sixteen hand-written provider literals, which stop compiling the moment the
  group is made required by accident.
- **The empty group is a state that means nothing.** `capabilities: {}` and an omitted
  `capabilities` are the same to every reader. No check forbids it, because forbidding it would make
  the first member required and block a future budget-less declaration.
- **The compile-time break reaches object literals only.** A provider written as a fresh literal
  stops compiling while it keeps the old member, which is how every declaring site here was found. A
  class, a spread of an existing provider, or a variable already typed as the port keeps compiling
  with a stray `callBudget` that nothing reads, and the plugin would then send the document in one
  call while the testing kit reported that no budget was declared. Nothing in this repository is
  built that way — no class implements the port — and the member has never shipped: the commit that
  added it is in no release tag. Had it shipped, this would need a migration note or a runtime
  refusal rather than a rename.
- **D1 called its shape irreversible.** It is being changed inside the window the design named — a
  host setting the property is what freezes it, and no release has given one the chance. The note on
  D1 is what keeps that reasoning legible later.
