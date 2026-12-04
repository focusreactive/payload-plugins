## Task — a value too large says so

Build step: 2026-12-01-a-document-divided-into-calls.design.md #4
Requirements: docs/plans/2026-12-01-a-document-divided-into-calls.design.md

Decision D8 is settled there — the oversized value is settled per value and the document is still
written — and is not reopened here.

### Scope

The planner already reports a value no boundary could cut: `planCalls` answers `oversized` and
excludes those indices from every call. The stage ignores that list, so such a leaf settles through
the ordinary path as `not-answered` — the same code a provider gets for a value it simply did not
answer. An editor reading the log cannot tell "nobody answered this" from "this value is larger
than one call can carry", and only the second is something they can act on.

In:

- `"too-long"` on the internal `LeafFailureCode`.
- The translation stage settling each oversized index as a failed answer with that code and a
  message naming the measured size and the budget.
- `weigh` published from the model barrel, since the stage now needs it.

Out:

- Anything on the published `TranslationFailureCode`. `LeafFailureCode` is internal and
  `src/index.ts` exports nothing from the pipeline's types, which is what keeps it that way.
- Telling the editor beside the button. The design records that the signal here is a log line and
  a leaf that stays owed, and that closing that gap is separate, unframed work.

### Decisions

**The stage measures the value for the message; the planner does not carry the size.** `planCalls`
already weighed the value to decide it does not fit, so returning the weight would save one cheap
call. It would also put a reporting concern into the planner, whose answer is a plan. The stage has
both the value and the budget, so it can say what was measured and what the ceiling was — which is
the shape the field route's refusal already uses. Weighing one value again costs a string length.

**The message names both numbers, as the sibling route does.** A log line saying only "too long"
sends the reader back to the code to find the limit. The field route settled this question already
and its message names the measured size and the ceiling; this follows it rather than inventing a
second voice for the same situation.

**Pre-seeding, not a branch in the settle loop.** The oversized indices are written into the
settled map before the loop runs, and the loop leaves them alone. The alternative — testing each
index against the oversized list inside the loop — makes every value pay for a case that is close
to unreachable, and reads as though the loop had two jobs.

**Placement:** the union member joins `LeafFailureCode` in the pipeline's own types; the settling
lives in the stage, beside the loop it precedes.

**New surface:** none. `weigh` already exists and is only being published one level up, to the
barrel the stage already imports.

**Written contract:** none.

**Escalate:** no.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | A value no boundary can cut settles as `too-long`, not as `not-answered`. | R4 | Stage-level test through `translateContent` with a budget and one unbreakable value. | The leaf's failure code is `too-long`. |
| 2 | Its message names the measured size and the budget. | R4 | The same test, asserting on the failure message. | The message contains the value's character count and the budget's. |
| 3 | The rest of the document is translated and written. | R4 | The same test with two further values that fit. | `sent` is true, both other values are translated, and the oversized one keeps its source text. |
| 4 | The oversized value is never sent to the provider. | R4 | The same test, recording every provider input. | No recorded input carries the oversized value. |
| 5 | A document whose every value is oversized is written unchanged and claims nothing. | R4 | Stage test with one oversized value and nothing else. | `sent` is true, the data is unchanged, and the single leaf is unanswered with `too-long`. |
| 6 | `too-long` does not reach the published failure type. | R4 | `grep -n "LeafFailureCode\|LeafFailure\|LeafOutcome\|PipelineResult" src/index.ts`, plus the barrel test. | No match in `src/index.ts`; `TranslationFailureCode` is unchanged. |
| 7 | Nothing changes when no budget is declared. | R4 | The translation-path suite, unedited. | All of it passes; with an unlimited budget nothing is ever oversized. |
| 8 | The package stays green and introduces no new analyzer finding. | R4 | `bun run test`, `bun run check-types`, and a two-run lint delta against this step's base commit. | Tests and types pass; the delta reports no finding introduced. |

### Criteria pre-flight

| # | Expected now | Result |
|---|---|---|
| 1–2 | must fail — the code does not exist | **fail**: `LeafFailureCode` has no `too-long`, and the stage never reads `oversized`. |
| 3–4 | must pass already — the planner excludes the value | **pass**, but they cannot tell this step from the one before it; they guard against a regression rather than prove the change, and are recorded as such. |
| 5 | must fail — the leaf settles as `not-answered` today | **fail**. |
| 6 | must pass — a "stays true" criterion | **pass**: `src/index.ts` names nothing from the pipeline's types. |
| 7 | must pass | **pass**: the suite is green. |
| 8 | must pass | **pass**: 3470 passed / 16 skipped, types clean, no introduced finding. |

### Risk notes

- **Risk classification: low.** One union member nothing switches on exhaustively, and one
  pre-seeding loop in a stage that is covered by tests. The only consumer of the code is a log line
  that already prints whatever code it is given.
- **The case is close to unreachable in practice.** After the sentence and word rungs, what remains
  is a single word longer than the whole budget. The value of this step is that when it does
  happen, the log says which value and why instead of blaming the provider.
