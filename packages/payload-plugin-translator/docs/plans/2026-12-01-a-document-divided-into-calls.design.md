## Architecture Design — chunked document translation

### The ask (ground truth)

Translate a document whose collected text exceeds what one provider call can take: divide the
value map into several calls sized against limits the provider declares, run them with bounded
concurrency, merge the answers, and write the document once — or, if any call fails, not at all.

Nothing divides a request today. `Translation.stage.ts:71-75` sends the whole text map in one
`provider.translate(...)`, and `translateOrWrap.ts:26` does the same for a document run's whole
selection. A document larger than the model can take therefore fails outright, after the host
client's timeout and its SDK's retries.

This gap was recorded as **P7** in `2026-06-15-translator-audit-findings.md` — *"one request per
document, no batching across a huge field/doc … fix direction: size-aware batching of the index
map."* This design answers it.

Requirements:
- R1 (in) A document run whose collected values exceed the provider's declared budget is split
  across several provider calls and still yields one translated document.
- R2 (in) The provider declares its budget. Omitted means "no limit" — today's behaviour exactly —
  and must not break existing hand-written `{ translate }` providers.
- R3 (in) Any whole-call failure fails the whole run; nothing is written.
- R4 (in) Per-value failures keep today's behaviour: the value keeps its source text, the rest is
  written.
- R5 (in) A call boundary should not separate the units of one leaf, except when that leaf alone
  exceeds the budget. A translation-quality rule, not a correctness one.
- R6 (in) Calls run concurrently with a configurable cap.
- R7 (in) The `src/testing` kit gains an assertion so a declared budget cannot be a silent lie.
- R8 (in) Answers merge by original global index; a chunk's answer keys must be a subset of the
  keys that chunk was sent.
- R9 (out) The per-field synchronous route stays un-chunked and keeps refusing oversized input
  through `fieldTextLimit`.
- R10 (out) Any tokenizer dependency.
- R11 (out) The host SDK's retry count — the package never constructs the client.
- R12 (out) A cross-chunk glossary. Term drift between calls is accepted, mitigated structurally
  by R5.
- R13 (in) A value that alone exceeds the budget is cut — at sentence boundaries, then at word
  boundaries — and rejoined before the answer is judged. Formatting-run boundaries are reserved for
  the entry ceiling and are not built now.

**Vectors:** structure + contract + concurrency (leading: contract) — `contract` because the change
lands on `TranslationProvider`, a published surface hosts implement themselves, where a wrong shape
is a breaking change to a required option; `concurrency` because bounded parallel calls joined under
all-or-nothing make "what happens to three in-flight calls when the fourth fails" a real decision.
`runtime` was considered and dropped: cost per call follows from the host's declared number rather
than from anything this design decides.

**The measured basis.** Against `gpt-5.4-mini` with a 60 s client timeout: 22 560 characters
returned in 26.4 s; 6 000 and 8 000 words both returned at 55.0 s against that cut-off; 56 400
characters failed after 181.3 s, which is three attempts at a 60 s timeout.

### Decision points

- D1 [load-bearing] The shape of the budget declaration on `TranslationProvider`, and how it
  reaches the splitter (axis: contract-shape + abstractions · irreversible)
- D2 [load-bearing] Where the splitter, runner and merger live, and how the field route is kept
  from splitting (axis: placement + dependencies · reversible)
- D3 [load-bearing] The packing rule and the unit size is measured in (axis: abstractions +
  dataflow-state · reversible)
- D4 [load-bearing] The failure join — in-flight calls, the first failure, and the merge (axis:
  failure-retry + atomicity · reversible)
- D5 [minor] Where the concurrency cap is configured and its default (axis: contention-cost ·
  reversible)
- D6 [minor] Whether a failed call is retried inside the run (axis: failure-backpressure ·
  reversible)
- D7 [minor] What the testing kit gains (axis: trust-boundary · reversible)
- D8 [load-bearing] What happens to one indivisible value over budget (axis: contract-shape +
  failure-backpressure · reversible)
- D9 [load-bearing] Where "the provider answered nothing" is judged once a run is many calls (axis:
  failure-retry + atomicity · reversible)
- D10 [load-bearing] What happens to a value that alone does not fit — the cut, and where it stops
  (axis: abstractions + dataflow-state · reversible)

### How it lands on the system

**Reused as they stand.** `Translation.stage.ts` keeps its shell — the empty-map short-circuit and
the `settleTarget` loop are untouched, so per-value judgement does not move. `ctx.sentAddresses`
(`WalkCollector.stage.ts:41-47`) is already the grouping key the pipeline uses everywhere, and
`TranslationPipeline.ts:13-30` already groups answers by it. `translateDocument.ts:88` already calls
`saveTranslation` exactly once, inside `if (translated.sent)`, and a throw already skips it — so
all-or-nothing costs no change there, provided every call is awaited before the stage returns.
`settings.ts` already holds the resolve-and-validate pattern for a numeric option.

**Three corrections to the naive picture**, established by reading:

1. A value in the map is **one text unit** — a paragraph — not a field. A rich-text field becomes
   many values. Cutting between any two indices is safe: `fromSections` keys only on the index.
2. The pipeline keys on `walkAddress(target.foldPath)`, **not** `target.idPath`. The fold address is
   coarser; text inside blocks embedded in a rich text shares one. R5 binds to that address.
3. **Wire size is not text length, and the two ceilings are in different units.**
   `buildResponseSchema.ts:23-25` emits one JSON-schema property per wire key, and `toSections`
   mints one key per text value, one per *encodable* segments value, but **one key per segment**
   when a paragraph cannot be encoded. So the strict-schema property ceiling is a function of entry
   count alone, independent of characters.

**Affected.** `Translation.stage.ts`, `TranslationPipeline.ts`, `translateContent.ts`,
`TranslationProvider.interface.ts`, `AskModel.provider.ts`, `askOpenAI.ts`, `settings.ts`,
`translateOrWrap.ts`, `translate-field/handler.ts`, `testing/index.ts`. No new stored shape, so
Security and Migration stay N/A and HC1 does not fire.

### The design

**Abstractions.**

| Name | Responsibility | Invariant | Callers |
|---|---|---|---|
| `CallBudget` (`core/domain/translation-providers/CallBudget.ts`) | What one provider call will take, in the plugin's own units | Both ceilings hold at once; absent means unlimited | the interface, `readCallBudget`, `planCalls`, the kit, `OPENAI_CALL_BUDGET` |
| `CallPolicy` (`core/translation-pipeline/model/`) | Whether this caller may split, and with what cap | `single` can never chunk | `translate-field/handler.ts`, `translateOrWrap.ts` |
| `CallPlan` | The division of the index map | The calls partition the sendable indices in ascending order, none lost, none twice | `planCalls`, `runCalls`, the stage |
| `weigh` | The size of one value | Counts text only, never the wire | `planCalls`, the kit |
| `readCallBudget` · `planCalls` · `runCalls` · `mergeAnswers` | parse · divide · run · reassemble | one subject per file, per the package's grouping rule | the stage |
| `boundaries` (`core/translation-pipeline/model/`) | Where a unit may be cut: values, then sentences, then words | A finder returns cut points only, never new text; the parts rejoin to the source string | `planCalls` |
| `rejoinParts` | Puts a cut value back before its answer is judged | Every part came back, or the value keeps its source text whole | `mergeAnswers`, the stage |
| `assertCallBudgetIsHonest` (`src/testing/`) | A declared budget cannot be a silent lie | Worst case at both ceilings is answered | host and package provider tests |

`runCalls` and `mergeAnswers` are concrete functions with one caller each — deliberately **not**
ports. No interface is introduced; the file split is the house convention, not a seam.

**Dependency direction.** `server/features/{translate-document,translate-field}` → `translateContent`
→ `TranslationPipeline` → `Translation.stage` → `translation-pipeline/model/*` →
`core/domain/translation-providers/*`. On the adapter side `translation-providers/openai/` →
`core/domain/translation-providers/` — the direction that already exists. **No edge from `core` into
`translation-providers`.** Acyclic, every edge downward.

**Placement.**

| Responsibility | Layer | File |
|---|---|---|
| Declare what one call takes | core / domain | `CallBudget.ts`; optional property on `TranslationProvider.interface.ts` |
| Parse the declaration once | core / model | `model/readCallBudget.ts` |
| Measure one value | core / model | `model/weigh.ts` |
| Divide the index map | core / model | `model/{CallPlan.ts,planCalls.ts}` |
| Run calls with a cap | core / model | `model/runCalls.ts` |
| Put answers back together | core / model | `model/mergeAnswers.ts` |
| Decide split vs single | core / model | `model/CallPolicy.ts` |
| Orchestrate | core / stages | `Translation.stage.ts` (shell kept) |
| Vendor arithmetic | adapter | `translation-providers/openai/OpenAICallBudget.ts` |
| The cap as an option | composition | `settings.ts`, relayed through `TranslateDocumentDeps` |
| Honesty assertion | testing kit | `testing/CallBudget.invariants.ts` |

**Data flow & ownership.** `ctx.textMap` keeps its single owner, the walk collector. The plan is
derived, run-local and never stored. The budget is owned by the provider object the host builds, and
parsed once into a trusted value before any call. The exchange rate from a vendor limit to a declared
budget is owned by the adapter or the host — never by core. Each chunk is a **fresh** sparse object
keyed by original global index, because a provider can write through its argument (the hazard the
existing code already defends against at `Translation.stage.ts:28-31`). Answers land one slot per
call and merge in chunk order, not completion order.

**Contract (leading vector).** One additive optional property on an interface hosts implement;
synchronous request/response, unchanged; no new published type name. Omission means unlimited, which
is today's behaviour exactly (CT1, minor, `@since 1.0.0`). Timeout and retry remain the host SDK's;
the plugin adds neither, and splitting is itself the mitigation that keeps a call inside the host's
timeout (CT4). `readCallBudget` parses host-declared data once, at run start, before any call;
`mergeAnswers` keeps only keys that chunk was sent (CT2, both directions).

**Concurrency.** The atomicity unit is the whole document write: `saveTranslation` runs once after
every call has settled, or not at all. One writer. Inside a run, taking the next chunk and checking
the failure flag happen in **one synchronous tick**, so two workers cannot take the same chunk
(CC1, CC3). No plugin retry; a re-delivered job recomputes the same deterministic plan and writes
once (CC4). The loser of a race between two failing calls loses only its error message, never data
(CC2). The cap is **per run** — runs multiply it (CC5, carried to Open questions).

### Requirement coverage

| R | Design element |
|---|---|
| R1 | `planCalls` + `runCalls` + `mergeAnswers` behind `CallPolicy{mode:"split"}`; one `saveTranslation` as today |
| R2 | `callBudget?` optional; `readCallBudget` returns unlimited when absent; existing `{ translate }` literals compile untouched |
| R3 | `runCalls` records the first throw, stops launching, awaits every started worker; the stage rethrows through the single existing `asUserFacingFailure`; `saveTranslation` is never reached |
| R4 | The settle loop is unchanged; a key absent from the merged answer is still `not-answered` and keeps its source. Extended by D8 to the oversized value |
| R5 | `planCalls` groups consecutive indices sharing `ctx.sentAddresses[i]` and packs whole groups; a group alone over either ceiling is cut at value boundaries, then down the D10 ladder |
| R6 | `runCalls(chunks, concurrency, …)`; `providerCallConcurrency` setting, default 4 |
| R7 | `assertCallBudgetIsHonest`, driving worst case at both declared ceilings |
| R8 | Chunks carry original global indices; `mergeAnswers` copies only keys that chunk was sent |
| R9 | Protected, not implemented: `CallPolicy{mode:"single"}` from the field handler; `fieldTextLimit` untouched |
| R10 | `weigh` counts characters and entries only |
| R11 | No client construction, no in-run retry |
| R12 | Nothing built; R5 grouping is the mitigation |
| R13 | `boundaries.ts` — value, sentence and word finders over `Intl.Segmenter`; `planCalls` descends the ladder; `rejoinParts` restores the value before `settleTarget` |

### Vector gates

- **structure** — no gate beyond ST1–ST6; re-checked over the grafted whole. The live risk is ST4:
  after this work two host-facing numbers describe "how much text one call takes". They govern
  different routes and S1 keeps them apart, so this is not two owners of one value — but they are
  deliberately in the **same unit** so they can be compared, which the README must state.
- **contract — other-side-misbehaves.** *Slow:* bounded by the host's own client timeout; splitting
  keeps a call under it; siblings are awaited, not abandoned. *Down:* the first throw stops further
  launches, every started call is awaited, the run throws, nothing is written, other jobs unaffected
  (CT6). *Unpromised shape:* unparseable and empty replies already throw inside
  `createTranslationProvider`; a key the chunk was not sent is dropped at merge, as today; a missing
  key is a per-value `not-answered`; a malformed `callBudget` is refused once at run start.
  *Twice:* each chunk is requested once per run; a re-delivered job recomputes the same plan and
  writes once.
- **concurrency — trace gate.** Steps 1–2 unchanged. **Step 3 is where the outcome is prevented:**
  `planCalls` divides the 56 400-character map into three calls of at most 24 000; `runCalls` starts
  all three at cap 4; each returns in about 28 s on the measured basis. Step 4 (the 60 s timeout)
  never fires, so steps 5 and 6 — the two SDK retries and the 181.3 s — never start. If one call
  *does* time out, the join awaits its siblings and throws; step 7 is preserved exactly, and the
  editor waits one call's timeout plus the drain rather than the sum of three retried calls.
- **headless-cms.** HC1 does not fire — no stored shape, no content-model change, no migration. HC2
  is kept: the budget is read in exactly one place. HC3–HC6 do not apply.

### Decisions (ADRs)

#### D1. The provider declares a two-dimensional call budget; the plugin parses it once

- **Context:** the vendor imposes **two independent ceilings**, both already visible in this
  codebase: a latency/length ceiling (measured, 22 560 characters in 26.4 s) and a strict-schema
  **property count** ceiling (`askOpenAI.ts:22-34`, with the observed rejection quoted at line 58),
  which is a function of entry count alone because `buildResponseSchema.ts:23-25` emits one property
  per wire key.
- **Options considered:**
  - `maxInputCharacters?: number`, a bare number, no new type (`thin-contract`)
  - `callBudget?: { maxCharacters, maxEntries? }`, exported from `src/index.ts`
    (`anti-corruption-layer`)
  - `{ maxCharacters, perValueOverhead? }` plus a required `RunnerCapabilities.chunkFanOut`
    (`event-decoupled`)
  - a branded/opaque budget type so an unparsed number cannot flow inward — raised at adjudication,
    not proposed by any candidate
- **Decision:** `readonly callBudget?: CallBudget` on `TranslationProvider`, with `CallBudget`
  defined in `core/domain/translation-providers/CallBudget.ts`, `@since 1.0.0`, and **not**
  re-exported from `src/index.ts`. `maxCharacters` counts characters of translatable text — the same
  unit `translatableTextLength.ts` already counts. `maxEntries` counts 1 per text value and
  `segments.length` per segments value: a vendor-free upper bound on wire properties. Clears **CT1**
  (additive optional, minor), **CT2** (`readCallBudget` parses once, before any call), **CT3** (no
  vendor unit crosses into core), **ST1** (five callers), **ST5** (both dimensions trace to a named,
  observed vendor rejection). A bare number was rejected on evidence, not taste: it cannot express
  the property ceiling, and its implicit bound of roughly a thousand values per 24 000-character call
  is about ten times a typical strict-schema ceiling, so such a call would still be rejected exactly
  as today. Not exported, because `src/index.ts` already exports `TranslationInput`/`TranslationOutput`
  without exporting `TranslatableValue` or `ValueFailureCode`, and contextual typing covers both an
  object literal and a class property; the package's rule is to start narrow. The branded type was
  rejected as ceremony — there is already exactly one parse boundary.
- **Consequences:** commits the published provider contract to these two units permanently. A host
  declaring only `maxCharacters` is unprotected against the property ceiling; the adapter constant
  in build step 6 is what keeps that from being the common case. `maxEntries` is deliberately
  conservative for rich text — every segment counts as an entry — which costs extra calls on heavily
  formatted documents. Rules out ever expressing the budget in tokens without a new property. No
  real host's actual property ceiling was verified; it is model-dependent, and the number in step 6
  is a safe default, not a measurement.
- **Reversible:** no — once a host sets the property, removing or renaming it is a breaking change
  needing a major bump, and the units are frozen with the name.
- **Guarded by:** `bun run check-types` over the existing hand-written `{ translate }` literals in
  `apps/cms`, `apps/dev` and the fixtures proves R2 mechanically — the property must stay optional or
  they stop compiling. `src/__tests__/a-barrel-publishes-only-what-is-taken.test.ts` keeps
  `CallBudget` out of the intermediate barrels until something outside takes it. Honesty of a
  declared budget is guarded by `assertCallBudgetIsHonest`, built in step 5.
- **Amended 2026-12-04, step 8 — the property moved under a group.** The declaration is now
  `readonly capabilities?: ProviderCapabilities`, with `callBudget` inside it. Everything above
  about the two units, the parse boundary and the optionality still holds; only the path a reader
  writes has changed. The flat member was chosen here because one declaration existed and nesting a
  single fact reads worse; it was replaced once it was clear that the second declaration would land
  beside `translate` as another loose flag, and that the sibling port this design cited as its
  precedent had already answered the same question with a named group. The "Reversible: no" above
  held: what freezes the shape is a host setting the property, and the 1.0 line had not shipped.

#### D2. Splitter, runner and merger live in `core/translation-pipeline/model/`; the policy is an explicit parameter

- **Context:** the field route and the document route go through the **same** `translateContent`
  (`translate-field/handler.ts`, `translateOrWrap.ts:26`), so a budget-declaring provider would
  silently chunk the field route and break R9/S1. Separately, the wire's framing cost lives in
  `translation-providers/shared/wire/sections.ts`, and `core` is forbidden from reaching it.
- **Options considered:**
  - one file `splitRun.ts` holding plan, pool and merge; the field route chunks nothing because it passes no argument (`thin-contract`)
  - a `model/` folder, a file per subject, and the field route stating `{mode:"single"}` (`anti-corruption-layer`)
  - a `ChunkExecutor` port with two implementations (`event-decoupled`)
- **Decision:** the `model/` folder. The package's own grouping rule names `model/` for "budgets,
  plans, what is still owed" and requires a file per subject, so three subjects in one file is a
  convention break, and the port fails **ST1** with one consuming caller. `CallPolicy` becomes a
  **required** member of `TranslateContentArgs`, so every caller must state whether it may split;
  `TranslationPipelineOptions` defaults it to `{mode:"single"}` so existing pipeline test sites
  compile unchanged. Clears **ST2** (all edges downward), **ST3** (no cycle), **ST6**, **ST1**.
- **Consequences:** seven new files in a new folder with a barrel. R9/S1 becomes a **type error**
  rather than a convention — a new call site cannot forget it. The cost is the `translateContent`
  test call sites that must name a policy. The default fails safe: forgetting it means no split
  (slow) rather than splitting the field route (wrong).
- **Reversible:** yes — all internal; deleting the folder and the parameter is one commit, provided
  D1's property stays.
- **Guarded by:** `src/core/__tests__/depends-on-zod-and-the-platform.test.ts` already fails any
  shipped file under `src/core` that imports outside core, zod, `node:` or the traversal barrel, so
  "core never learns the wire shape" is enforced today with no new guard. R9 is guarded by the type
  system (the required `callPolicy`) plus a new unit test asserting the field handler passes
  `single`, added in build step 2.

#### D3. Pack whole leaf-groups by next fit; measure text only, in the unit the package already ships

- **Context:** S7 asks that a call boundary not separate one leaf's units unless that leaf alone
  exceeds the budget. `ctx.sentAddresses` is the fold address, coarser than `idPath`, and several
  targets share one — so grouping by it is grouping by leaf. Index space is global and
  `fromSections` reads `Object.entries(input)`, so a sparse chunk reassembles correctly.
- **Options considered:**
  - `valueSize` = text + 24 per value + 12 per segment, constants private to core (`thin-contract`)
  - `weigh` = characters and entries, text only, exchange rate in the adapter
    (`anti-corruption-layer`)
  - text plus a host-declared `perValueOverhead` (`event-decoupled`)
- **Decision:** `weigh(value) → { characters, entries }`, counting only the text that crosses, never
  the wire. Group consecutive indices sharing `sentAddresses[i]` in first-appearance order; next fit;
  a group joins the open call only if **both** ceilings still fit; a group alone over either ceiling
  is cut at value boundaries, and a single value that alone does not fit descends the ladder in
  **D10**; original global indices preserved; a fresh sparse copy per chunk.
  Private wire allowances inside core were rejected as a second, silent source of truth for the
  wire's framing cost, whose authority lives in `sections.ts` — and one that can never be unified,
  since `depends-on-zod-and-the-platform.test.ts` mechanically forbids core from importing it.
  `perValueOverhead` was rejected as CT3 inverted: it asks the host to count *our* framing. Clears
  **ST4** (one owner for the exchange rate — the adapter) and **ST5** (the unit is forced by
  `settings.ts` and `translatableTextLength.ts`, which already define "characters of translatable
  text" with the same measurement basis).
- **Consequences:** `fieldTextLimit` and `callBudget.maxCharacters` become comparable, which is the
  point. Next fit leaves calls partly filled; counting every segment as an entry over-splits rich
  text. The plan is deterministic in (targets, budget), which is what makes a re-delivered job
  idempotent. Because core never measures the wire, an adapter whose framing cost is mis-estimated
  under-declares, and the kit is the only thing that catches it.
- **Reversible:** yes — packing is pure and internal; next fit to best fit changes no contract.
- **Guarded by:** a unit test that `weigh().characters` equals `translatableTextLength` for
  equivalent content, keeping the two limits in one unit; a planner property test that the chunks
  partition the index set with nothing lost or duplicated; `assertCallBudgetIsHonest` driving both
  ceilings (step 5).

#### D4. First failure stops launching, every started call is awaited, answers merge by slot and tolerate foreign keys

- **Context:** S2 and R3 — any whole-call failure fails the whole run and nothing is written.
  `Translation.stage.ts:71-75` currently wraps exactly one call in one `asUserFacingFailure`, and
  `reasonReachesAPerson.test.ts` pins that the reason reaches a person.
- **Options considered:**
  - per-chunk wrap, first-in-time wins, drain, merge filtered to the chunk's sent keys (`thin-contract`)
  - run-local cursor, one stage-level wrap, merge rejecting an unsent key as a whole-call failure in a split run (`anti-corruption-layer`)
  - in-process discard plus a durable variant with stored failure rows (`event-decoupled`)
- **Decision:** the run-local cursor and the single stage-level wrap, with **merge tolerance grafted
  from `thin-contract`**. `runCalls` starts `min(cap, chunks)` workers; each takes the next chunk and
  checks the failure flag in one synchronous tick (CC1, CC3); the first throw is recorded raw and
  stops further launches; **all** workers are awaited so no call is orphaned and no rejection goes
  unhandled; results go into `slot[chunkIndex]` and merge in chunk order. `mergeAnswers` copies only
  keys that chunk was sent and drops the rest — which is what the code effectively does today, since
  `Translation.stage.ts:79` indexes the answer rather than iterating it. The split/single asymmetry
  was rejected: the same misbehaving provider must not pass or fail depending on document size.
  Clears **CC2**, **CC4**, **CT6**, **CT2**.
- **Consequences:** failure is reported after a drain, so the editor waits up to one in-flight call's
  timeout longer than the first failure. Nothing is ever half-written. One rejection this join does
  **not** treat as the run's first failure is a reply that parsed cleanly and assembled nothing; D9
  holds that case and the reason it is carved out.
- **Reversible:** yes — internal.
- **Guarded by:** a stage test with deferred-resolution fakes asserting that every started call has
  settled before the stage's promise rejects, and that `saveTranslation` is not reached. Stated
  plainly: there is **no structural constraint** for "drain before throw" — only this test — so it is
  named here so it is not quietly dropped.

#### D8. What the ladder cannot cut is settled as a per-value failure, and the document is still written

- **Context:** R4 says per-value failures keep today's behaviour — the value keeps its source text
  and the rest is written. `TranslationFailureCode` is **published** (the README promises every
  provider failure carries one), while `LeafFailureCode` and `REASONS` are internal. The owner has a
  dated decision on the sibling question (`2026-12-01-a-field-too-long-says-so.task.md`) that a size
  refusal is a verdict carrying the measured size, cheaper than three minutes of waiting followed by
  a generic error.
- **Options considered:**
  - send it alone, over budget, and let the provider decide (`thin-contract`, and `event-decoupled` with a server warning)
  - refuse before any call and fail the whole run with a plugin-vocabulary error (`anti-corruption-layer`)
  - settle the one value as a per-value failure and translate the rest — proposed by no candidate, raised at adjudication, and what R4 asks for in its own words
- **Decision:** take the **detection** from `anti-corruption-layer` — `planCalls` reports any value
  whose own characters or entries exceed the budget, at plan time, for free — and do **not** kill the
  run. Since **D10**, detection fires only on what the ladder could not cut: a single word longer
  than the whole budget. The stage pre-seeds that index as a failed settled answer with a `"too-long"` code carrying
  the size, excludes it from the calls, translates everything else and writes the document.
  `"too-long"` is added to the internal `LeafFailureCode`, reusing the vocabulary the field route
  ships today; **nothing is added to the published `TranslationFailureCode`**. "Send it anyway" was
  rejected: the declared budget is the host's own statement, and sending past it buys an occasional
  success at the price of a whole-document failure after up to 181 s — the exact trade the owner
  already decided against in the sibling task. The whole-run refusal was rejected because it
  regresses R4 and refuses documents that would otherwise translate; its stated mechanism is also not
  buildable as written, since `TranslationFailed`'s message is a fixed string by design.
- **Consequences:** the document is written with one paragraph still in its source language, logged
  with its code and address, and left unclaimed in the provenance receipt so the next run still owes
  it — which is CC2's "something revisits it", named. That revisit will keep failing until an editor
  shortens the value: a permanent per-leaf stall, not a transient one, and the honest cost. The
  editor's signal is weaker than the field route's notice — a log line and a leaf that stays owed,
  not a message beside a button — and closing that gap is separate, unframed work. If **every** value
  is oversized the run writes an unchanged document and records no claims. With D10 in place this is
  close to unreachable, which is itself the argument for settling it per value rather than failing a
  whole run over it.
- **Reversible:** yes — one branch in the stage; switching to a hard refusal is a one-line policy
  change on the same detection, which is why detection and verdict are built as separate functions.
- **Guarded by:** the type system keeps `"too-long"` off the published union, since it lives on
  `LeafFailureCode`, which `src/index.ts` does not export. A planner unit test for each ceiling, and
  a stage test asserting the oversized index is never sent and the document is still written.

#### D9. "The provider answered nothing" is judged once for the run, not once per call

- **Context:** `parseAndValidateReply.ts:76` states the existing policy in its own words — "a partial
  reply is returned; only one answering none of the sent keys throws" — and `AskModel.provider.ts:52`
  adds the same verdict for a reply whose pieces assemble into no whole value. Both throw
  `KeySetMismatchError`, whose `code` is `"key-set-mismatch"`. Both ask whether *this request*
  produced anything, and until this design the request was the run. Once a run is five calls the same
  guard fails a run in which four calls answered. This is not S2 in action: S2 governs a call that
  failed, and a reply that parsed cleanly and carried nothing did not fail — the guard converts a
  content verdict into a call failure, which is sound only while there is one call.
- **Options considered:**
  - accept the narrowing, let one empty chunk fail the run, and carry it as a release note (the position D4 held before this decision)
  - relax `refuseIfNothingKept` and `assertSomethingAssembled` inside the published factory so neither ever throws, and judge only at the stage
  - carve the empty reply out at the join: the chunk contributes nothing, and the held error is rethrown after the merge if the whole run assembled nothing
- **Decision:** the **carve-out at the join**. `runCalls` recognises the case by the `code` field the
  stage already duck-types on — `asUserFacingFailure` reads `thrown.code` and names no error class,
  so this adds no edge from `src/core` to `src/translation-providers` — and a rejection carrying
  `"key-set-mismatch"` is held aside as that chunk's empty answer rather than becoming the run's first
  failure. Every other rejection behaves exactly as D4 describes. After `mergeAnswers`, if the merged
  map is empty while values were sent, the **held error object is rethrown unchanged**. Relaxing the
  factory was rejected: `createTranslationProvider` is published and `AskModel.provider.ts:35` keeps
  validation on the plugin's side precisely so a provider cannot skip it, so a host calling the
  factory directly would silently lose a guard it has today. Accepting the narrowing was rejected
  because the behaviour it gives up is the behaviour R4 exists to protect. Clears **CT6**, **CC2**.
- **Consequences:** with no budget declared the plan is one call, the held error is the only error,
  and it is rethrown with its own message, `missingInputKeys` and `unrequestedReplyKeys` intact — the
  no-budget path keeps today's error object rather than a reconstruction, and no release note is owed.
  In a split run the rethrown error is the **first** empty chunk's, so its key lists describe that
  chunk and not the run; a run where several chunks came back empty names only one of them. A run
  where one chunk of five is empty now writes the document with that chunk's leaves still in the
  source language and still owed, which is what a partly answered single call does today. A provider
  degraded to answering nothing at all still fails the whole run and writes nothing.
- **Reversible:** yes — one condition in `runCalls` and one after the merge; deleting both restores
  the per-call verdict.
- **Guarded by:** a stage test that one empty chunk among several still writes the document while all
  chunks empty throws, and a test pinning that in `{mode:"single"}` the thrown object is the same
  instance the provider threw — which is what keeps the no-budget path identical rather than merely
  similar.

#### D10. A value that alone does not fit descends one ladder — values, sentences, words — and is rejoined before the answer is judged

- **Context:** D3 cuts a group at value boundaries, which leaves exactly the case R5 names: one value
  alone over a ceiling. A value is `{kind:"text"}` or `{kind:"segments"}`, and `checkSegments.ts`
  demands every sent segment come back exactly once matched by id, so anything finer than a value
  must be rejoined before `settleTarget` sees it. The splitter sits in core, above the wire, so each
  part re-runs `canEncodeSegments` on its own — a marked paragraph divides without inheriting another
  part's encoding. At the bottom a segment's `text` is a plain string and an unformatted paragraph is
  exactly one segment, so rich text stops being a special case below the value level.
- **Options considered:**
  - settle it as a per-value failure and translate the rest — the position D8 held before this decision
  - send it alone, over the declared budget, and let the provider decide — already rejected under D8
  - cut it: one recursive rule over a ladder of boundary finders, rejoined before the answer is judged
- **Decision:** cut it. One rule — try to fit the unit, and on failure descend to the next boundary
  finder — over four finders: value boundaries (D3), sentence boundaries, word boundaries, and
  formatting-run boundaries. Sentences and words come from `Intl.Segmenter` with the run's
  `sourceLng`; `Intl` is a global, so the core's dependency scan never sees an import and the ladder
  adds no dependency. **The ladder is ordered by seam quality, not by unit size:** a formatting run
  ends mid-phrase far more often than a sentence does, so run boundaries are reserved for the
  **entry** ceiling, where nothing finer helps, and are **not built now**. Two invariants keep this
  from branching: a value counts as translated only when **every** part came back, otherwise it keeps
  its source text whole and is never half-translated; and a seam is rejoined by plain concatenation,
  since `Intl.Segmenter` leaves the separating whitespace on the preceding part — the one correction
  is to restore a single space when the model trimmed it and the source had one.
- **Consequences:** cutting spends the entry ceiling — one value becomes three — so the packer
  re-checks **both** ceilings after every cut, not only the one that forced it. A seam inside one
  text is worse than a seam between fields: R12 accepts terminology drift between fields, while
  inside a text the model loses the antecedent of a pronoun and the gender it must agree with. That
  cost is taken deliberately, because the alternative is not translating the value at all. Every
  finder owes an inverse, so the real weight is roughly two functions per rung plus the two
  invariants. What survives all three built rungs is a single word longer than the whole budget,
  which is not prose; D8 settles it.
- **Reversible:** yes — the finders are pure and the ladder is one function; removing a rung changes
  no contract.
- **Guarded by:** a property test that the parts of any value rejoin to exactly the source string; a
  test that one part never returned leaves the whole value in its source language; and a test pinning
  `Intl.Segmenter`'s own behaviour on an abbreviation, since it cuts `"Dr. Smith"` after `"Dr."` and
  a future ICU may not.

### Build sequence

1. **The budget, parsed, and the plan** — `CallBudget.ts`, the optional property on
   `TranslationProvider.interface.ts`, and
   `model/{readCallBudget,weigh,CallPlan,planCalls,boundaries,index}.ts`. `boundaries.ts` holds the
   value, sentence and word finders — `Intl.Segmenter` with the run's `sourceLng` — and `planCalls`
   descends them in order. Pure; nothing calls it on the live path yet. Establishes D1, D3 and D10's
   cutting half · unblocks 2–7 · covers: R2, R5, R13 · incremental
2. **The policy seam** — `model/CallPolicy.ts`; required `callPolicy` on `TranslateContentArgs`;
   defaulted on `TranslationPipelineOptions`. Both existing callers pass `{mode:"single"}`, so
   behaviour is unchanged. Establishes D2's R9 guard · covers: R9 · incremental
3. **Split, run, merge** — `model/{runCalls,mergeAnswers,rejoinParts}.ts`; `rejoinParts` puts a cut
   value back together before `settleTarget` sees it, and leaves the whole value in its source
   language unless every part came back; the stage calls them;
   `providerCallConcurrency` in `settings.ts` beside `fieldTextLimit`, default 4, same validation
   shape; relayed as an optional member of `TranslateDocumentDeps`; `translateOrWrap.ts` switches to
   `{mode:"split", concurrency}`; `runCalls` holds a `"key-set-mismatch"` rejection aside and the
   stage rethrows it after the merge only if nothing assembled. Establishes D4, D9 and D10's
   rejoining half · covers: R1, R3, R4, R6, R8, R13 · incremental, and **dark by default** — with no host declaring a budget the plan is one call and
   the path is byte-for-byte today's
4. **What the ladder could not cut** — `"too-long"` on `LeafFailureCode`; `planCalls` reports the
   value the finders left whole; the stage pre-seeds the settled answer and writes the document.
   Establishes D8 · covers: R4 · incremental
5. **The testing kit** — `testing/CallBudget.invariants.ts` exporting `assertCallBudgetIsHonest`,
   following `TaskRunner.invariants.ts`. Drives worst case at `maxEntries` one-character values, at
   one value of `maxCharacters`, at a segments-heavy value on the entry ceiling, and at both at once.
   This is the guard named in D1 · covers: R7 · incremental
6. **The adapter's number and the stale prose** — `OpenAICallBudget.ts` exporting
   `OPENAI_CALL_BUDGET`, with distinct values for `json_schema` and `json_object` since the property
   ceiling exists only for the former; README options table and `@since 1.0.0`; reword
   `classifySchemaRejection`'s "translate a smaller subtree"; revisit `tooLongMessage` in the field
   handler and the D5 rationale in the sibling task doc, both of which assert that nothing divides a
   request · covers: R10, R11, R12 · incremental
7. **Measure the claim** — done, 2026-12-04. A 64 215-character document was run through the
   pipeline with the shipped budget and wall clock recorded at each cap. The numbers and what they
   settle are under Open questions · covers: R1 · incremental
8. **What a provider declares has one home** — the port's self-declarations move under a single
   optional `capabilities` member, following the runner provider's own `capabilities` precedent, so
   that a second declaration joins a named group instead of landing loose beside `translate`. Amends
   this design's own D1, whose flat property it replaces · covers: R2 · incremental
9. **The adapter brings its own budget** — `askOpenAI` attaches the budget for the envelope it
   chose to the function it returns, and `createTranslationProvider` reads it when the config
   declares none, so a host writes no number and the envelope cannot be paired with the wrong
   ceiling. `maxEntries` becomes optional, since the property ceiling belongs to strict reply
   schemas alone · covers: R2 · incremental

### Open questions / unresolved

- **`Intl.Segmenter` on languages written without spaces.** The sentence and word finders of D10 are
  unverified for Chinese, Japanese and Thai, where sentences end in other marks and words have no
  separator at all. The word rung is the exposed one. Nothing blocks: the ladder stops at whatever
  rung finds no boundary and D8 settles the remainder. Measure it before claiming those languages
  are covered.
- **Two published limits in one unit — settled: they measure different things, and neither derives
  from the other.** `settings.fieldTextLimit` and `provider.callBudget.maxCharacters` are both
  characters of translatable text, but they answer different questions for different owners.
  `maxCharacters` is what the model will take, declared by whoever wrote the provider.
  `fieldTextLimit` is how long this deployment will hold one HTTP request open, known only to
  whoever deployed it — the field route is the only one that translates inside the request, since a
  document run goes to the task runner. So `fieldTextLimit` stays a host option and its docblock now
  gives that reason instead of the model. What follows is **outside this design** (R9 keeps the
  field route untouched) and is named here as the next task rather than folded into a build step:
  once a budget is declared, that route should refuse on the **smaller** of the two, because a host
  on a slower model currently meets a 181 s timeout where a message would do. The README row for
  `fieldTextLimit` is still owed and is now a deployment note, not a model note — step 6.
- **CC5 — concurrency is bounded per run, not per process.** The cap multiplies by the number of
  concurrent runs, and both the bulk dashboard and the known double-enqueue hazard (P6 in the 2026-06
  audit) make that product unbounded. All three candidates listed it; none sized it. A number is
  needed before the default cap is raised above 4.
- **The performance basis is serial — settled by measurement, 2026-12-04.** A 64 215-character
  document over 24 fields plans into 3 calls against the shipped `json_schema` budget. Measured
  twice end to end through the pipeline on `gpt-5.4-mini`: **69.5 s at a cap of 1** (71.0 s, 67.9 s)
  and **23.3 s at a cap of 4** (22.5 s, 24.0 s), with all 24 leaves answered every time and no
  rate-limit error. Three concurrent calls therefore cost what one costs — 23.3 s of wall clock
  against 23.2 s per call when run one at a time — so concurrency on a single API key does not
  degrade per-call latency at this cap.

### Accepted deviations

None. No invariant is knowingly left unmet, and no sanctioned decision is reopened.

### Rejected / grafted (for the record)

- `RunnerCapabilities.chunkFanOut`, required — disqualified: ST1 (no consumer, by its own author's
  deferral) and CT1 (a required member on a type exported from `src/index.ts`).
- `ChunkExecutor` port plus a `translator-chunk-results` collection — disqualified: ST1 (one
  consuming caller), ST5 (cites its own priority, then states the priority does not pay at the
  measured volume), HC1 (a stored shape every host must migrate, pulling in two vectors that were not
  loaded), CT5 (reconciliation named but not guaranteed to run).
- `perValueOverhead` — disqualified: CT3 inverted; it pushes our wire framing onto the host.
- `maxInputCharacters` as a bare number — rejected on evidence: cannot express the property ceiling
  that `buildResponseSchema.ts:23-25` creates and `askOpenAI.ts:58` already reports from production.
- Private wire allowances in core — rejected: a second source of truth for framing cost that
  `depends-on-zod-and-the-platform.test.ts` guarantees can never be unified with the wire module.
- A single `splitRun.ts` — rejected: three subjects in one file, against the package's grouping rule.
- Exporting `CallBudget` from `src/index.ts` — **grafted from `thin-contract`:** not exported.
  ADR-0002 and the existing precedent of `TranslationInput` without `TranslatableValue` decide it.
- Rejecting unsent keys as a whole-call failure — **grafted from `thin-contract`:** the merge drops
  them, as the code already effectively does; the strictness moves into the kit, where R7 asks for it.
- Refusing the whole run on an oversized value — rejected: regresses R4, and its stated mechanism is
  not buildable. Its *detection* is grafted wholesale.
- Sending an oversized value anyway — rejected: contradicts the owner's dated sibling decision. Its
  *advice reword* is grafted into step 6.
- Per-chunk wrapping of failures — rejected in favour of one stage-level `asUserFacingFailure`, which
  keeps `reasonReachesAPerson.test.ts` meaningful against one call site.

### Next

Walk this design's seams with concrete scenarios before any code — it has three or more of them,
and both `contract` and `concurrency` are in play — then build step 1.
