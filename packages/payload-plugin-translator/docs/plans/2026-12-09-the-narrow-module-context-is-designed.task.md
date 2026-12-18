Build step: ./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md #2

# The narrow module and component context is designed (D7)

## Requirements / Task restatement

What is left of build step 2 is one item: "the narrow module and component context of D7 designed
as its own task". D7 decided that `TranslationModule` and `TranslationComponent` are published with
a context of their own (read-only settings, a route registered only behind a named access right, an
admin slot), that hooks are optional, that the built-in modules and components are rewritten on it,
and that build step 3 (the layout) waits for it. It did not decide the shape of that context, and
D8 leaves the shape of a module's rights to it ("proposed shape, to be settled in D7's design").

This contract covers the design task only. It writes no source. Build step 3 is not contracted here:
it cannot start before this design exists, because the design decides which context types the root
publishes.

## What already exists

- Platform and installed libraries: no search, because nothing new is built; the task is a design.
- Project: `TranslationModule` and `TranslationComponent` are declared in
  `src/server/modules/plugin-config/types.ts:70,79` and are not published. A module receives the
  internal `ConfigTimeContext` (`PluginConfigBuilder.ts`, `createTranslationRoutes.ts`). The design
  doc lists the contract it must narrow: `LanguageTable`, the schema map, store factories, `access`,
  raw `Endpoint[]`.
- Verdict: the work is a context design with the built-in modules as its proof; no precedent for a
  narrow context exists in the package.

## Decisions

- Which build step is next: the remainder of step 2, not step 3. Chosen because D7 says the layout
  waits for it and D2-D4 can change with it. Lost: starting step 3 now with the context left as a
  later additive change. It loses because D7 marks the context irreversible after 1.0 and the
  layout's root list depends on which context types it publishes.
- The design is not written in this contract. The context shape is a design decision with at least
  two buildable answers (what the admin slot and the route registration look like, how a module's
  rights are declared, which settings are readable). It is the owner's to choose, so it goes to
  `/sp-architect`, with a seam trace first (see Open questions).

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2 | A design file for the context exists and names the published context types, each method of the context, and the one place a module registers a route behind a right | `python3 ~/.claude/sp-gates/sp-plan-check.py design <new design file>` | last line is a pass |
| AC2 | R2 | The design writes one hand-authored module and one hand-authored component against the published names alone, in object form and in class form where the interface allows it | the scenario modules compile under `check-types` through `src/__tests__/public-surface/` (guard G1) | `bun run check-types` in the package exits 0 |
| AC3 | R1 | The design lists, for the root and subpath entry points, every name it adds, and each is needed by one of the AC2 scenarios | `an-implementer-can-name-every-type.test.ts` (G4) run after `TranslationModule` and `TranslationComponent` are published | exit 0 and no type reported unpublished |
| AC4 | R2 | The design states the built-in `documentTranslation`, `fieldTranslation` and the three components in terms of the public context alone, and names any internal dependency left over | a grep of the design's per-module table against the files under `src/server/modules/*` for `ConfigTimeContext` | every module row is either "public context only" or names the leftover |
| AC5 | R1 | D8's proposed shape for a module's rights is settled: either a required factory parameter or another shape, with the reason | the design's Decisions section | a decision with a rejected alternative is present |
| AC6 | R4 | The design says which names it adds to the lists that G2 keeps | the design's guard section names the G2 list entries | the entries match the added names |

## Pre-flight

- AC1: the design file does not exist yet; the gate cannot run. Classification: change, fails now (missing file).
- AC2: not run; no scenario for a hand-written module exists in `src/__tests__/public-surface/`.
  Classification: change. Slow suite not run now, so the criterion starts as not-verified.
- AC3: not run; `TranslationModule` is not published, so G4 does not see it. Classification: change.
  Not-verified until the design exists.
- AC4: not run; the table does not exist. Classification: change.
- AC5, AC6: read of the design above: D8 says "to be settled in D7's design" and no guard entry names
  context types. Classification: change, fails now.

## Risk notes

High risk. The context is the one decision in the design that D7 itself marks irreversible after
1.0, and twelve commits changed these contracts in three months. Reviewers: three angles at the
design stage, and a seam trace before the design is accepted, because the context sits between the
plugin and every module (a contract seam with a concurrency-free but many-reader shape).

## Open questions

- [non-blocking] Do the group 1-5 "behaviour defects" documents wait for step 3 or go first?
  Recommended: they are outside R8 and independent; do not hold either for the other.

## Decisions by the owner

- 2026-12-09 - the context is designed by `/sp-architect` on D7, with this contract's criteria
  (AC1-AC6) as its acceptance list and the vectors contract and evolution. `/sp-seam-trace` runs on
  the resulting design before build step 3 starts. The design is not written in this contract.
- 2026-12-09 - D8's rights shape is not fixed now. It is left to that design, which must decide it
  with a rejected alternative (AC5).
- 2026-12-09 — approved by the owner: build as written. The design is written by `/sp-architect` on D7 with AC1-AC6, then `/sp-seam-trace`.
