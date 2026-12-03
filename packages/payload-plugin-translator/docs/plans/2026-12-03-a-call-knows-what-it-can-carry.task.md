## Task — a call knows what it can carry

Build step: 2026-12-01-a-document-divided-into-calls.design.md #1
Requirements: docs/plans/2026-12-01-a-document-divided-into-calls.design.md

Its decisions D1, D3 and D10's cutting half are settled there and are not reopened here.

Covers R2, R5, R13. Nothing reaches the live path: every unit added here is pure and has no caller
outside its own tests until build step 3.

### Scope

In:

- `CallBudget` — the two-dimensional budget a provider may declare.
- `callBudget?` on `TranslationProvider`, optional, additive.
- `core/translation-pipeline/model/` — `readCallBudget`, `weigh`, `CallPlan`, `boundaries`,
  `planCalls`. **Not the folder barrel**: the design listed `index.ts` in this step, but the
  package's barrel scan refuses a barrel nothing outside its own directory takes, and that scan
  deliberately carries no allowlist. Siblings import each other by path, as the rule intends. The
  barrel arrives in build step 3 with the stage that takes names through it.

Out:

- Running the calls, merging answers, rejoining cut values — build step 3.
- The verdict on a value the finders could not cut — build step 4.
- Formatting-run boundaries. D10 reserves them for the entry ceiling and does not build them now,
  so a segments value carrying more than one text-bearing segment is reported rather than cut.
- The adapter's own number, the kit's assertion, the README — steps 5 and 6.

### Decisions

**The plan carries pieces, not index subsets.** Once a value can be cut, a call is no longer a
subset of the original indices: one value may appear in two calls. Each piece therefore names the
index it answers back to, its position among the value's parts, and how many parts there are. The
alternative — keeping the plan as index subsets and holding the cuts in a second structure beside
it — was rejected because the two would have to be read together everywhere, and nothing would stop
them disagreeing. A whole value is `part: 0, ofParts: 1`, so there is one shape, not two.

**`ofParts` is stored rather than derived.** Step 3's "every part came back, or the value keeps its
source text" needs the count at the moment it settles one value. Deriving it means scanning every
call in the plan for the same index. The constraint is D10's invariant, which is about a single
value, so the number belongs on the piece.

**Unlimited is infinity, not a null.** A provider that declares nothing means "no limit".
`readCallBudget` answers `Number.POSITIVE_INFINITY` on both ceilings rather than `undefined`, so
every comparison downstream is the same comparison and no caller branches on absence. The
alternative, an optional budget threaded through `planCalls`, puts the same `if` in three places.

**An unusable declaration throws at parse time.** A ceiling that is zero, negative or not a number
is a configuration mistake, and `readCallBudget` is the one parse boundary D1 names. It throws
`TranslatorConfigError`, the same class `resolveSettings` throws for the same kind of mistake.
Silently treating it as unlimited was rejected: it turns a typo into a 181-second timeout.

**Cutting applies to a value's single text payload.** A `text` value carries one string. A
`segments` value carrying exactly one text-bearing segment — an unformatted paragraph, which D10
names as the case where rich text stops being special — also carries one string. Both descend the
ladder. Anything else needs a formatting-run boundary, which is out of scope, so it is reported.

**Placement** follows D2: `CallBudget.ts` in `core/domain/translation-providers/` beside the
contract that declares it; everything else in `core/translation-pipeline/model/`, one subject per
file, reached through the folder barrel.

**New surface:** `CallBudget` (callers: the provider interface, `readCallBudget`, and the adapter
constant in step 6), `ParsedCallBudget`, `Weight`, `CallPlan`/`PlannedCall`/`PlannedValue` (callers:
`planCalls` now, `runCalls` and `mergeAnswers` in step 3). The shape check fired on adding a field
to a published type — `callBudget?` on `TranslationProvider` — and D1 compared the three shapes and
chose this one; it is not reopened.

**Written contract:** yes. `planCalls` owes callers three things its signature cannot state — the
calls partition the sendable pieces with nothing lost or duplicated, every call is within both
ceilings, and a value's parts rejoin to its source text exactly. That puts this step on the
contract-first path.

**Escalate:** no. The design this step builds from already decided the seam.

### Acceptance criteria

| # | Criterion | Covers | How it is checked | Passes when |
|---|---|---|---|---|
| 1 | A provider that declares no budget is read as unlimited. | R2 | Unit test on `readCallBudget` with a bare `{ translate }` literal. | Both ceilings are `Number.POSITIVE_INFINITY`. |
| 2 | A declared budget is read as declared. | R2 | Unit test on `readCallBudget` with `callBudget: { maxCharacters: 100, maxEntries: 10 }`. | The parsed budget carries 100 and 10. |
| 3 | An unusable ceiling is refused at parse time. | R2 | Unit test table over `0`, `-1`, `NaN`, `Infinity` on each ceiling. | Each throws `TranslatorConfigError` whose message names the ceiling. |
| 4 | `weigh` counts the same characters the field route already counts. |  | Unit test comparing `weigh` over a value set against `translatableTextLength` over the equivalent content. | The two character counts are equal. |
| 5 | `weigh` counts entries as D1 defines them. |  | Unit test on a text value and on a three-segment value. | Text weighs 1 entry; the segments value weighs 3. |
| 6 | The plan partitions the work with nothing lost or duplicated. | R5 | Property test over generated value sets and budgets. | Every index appears in the plan, each piece exactly once, and the parts of any index are consecutive from 0. |
| 7 | Every planned call is within both ceilings. |  | The same property test. | No call's summed characters exceed `maxCharacters` and no call's summed entries exceed `maxEntries`, except a call holding a single piece that could not be cut further. |
| 8 | Whole leaf-groups are not split across calls when they fit. | R5 | Unit test with two addresses whose groups each fit but not together. | Each address's indices land in one call, and there are two calls. |
| 9 | R5, R13 — a value too large to send whole is cut at sentence boundaries. | R5, R13 | Unit test with a 300-character text value of several sentences against a 100-character ceiling. | The value yields several pieces, each at most 100 characters, every piece ending at a sentence boundary of the source. |
| 10 | The parts of a cut value rejoin to the source string exactly. | R13 | Property test over generated texts and ceilings. | `parts.join("")` equals the source for every case. |
| 11 | A sentence longer than the ceiling descends to word boundaries. | R13 | Unit test with one 300-character sentence against a 100-character ceiling. | The value yields several pieces, each at most 100 characters. |
| 12 | A single word longer than the ceiling is reported, not mangled. | R13 | Unit test with one 300-character unbroken token against a 100-character ceiling. | The index appears in `oversized` and in no call. |
| 13 | A segments value needing a formatting-run boundary is reported, not cut. | R13 | Unit test with a three-segment value over the ceiling. | The index appears in `oversized` and in no call. |
| 14 | The new property does not break a hand-written provider. | R2 | `bun run check-types` over the package and `apps/dev`. | Exit 0, with the existing `{ translate }` literals untouched. |
| 15 | `CallBudget` stays out of the published surface. |  | `grep -rn "CallBudget" src/index.ts` and the existing barrel test. | No match in `src/index.ts`; the barrel test passes. |
| 16 | Nothing added here is reachable from the live path yet. |  | `grep -rn "planCalls\|readCallBudget\|weigh(" src --include-dir excluding tests`, read every hit. | Every caller is a test or a sibling inside `model/`. |
| 17 | The package stays green. |  | `bun run test`, `bun run check-types`, `bun run lint`. | Tests and types pass; lint reports no new warning above the 304 recorded after the base merge. |

### Criteria pre-flight

Run against the untouched tree before any code.

| # | Expected now | Result |
|---|---|---|
| 1–13 | must fail — the units do not exist | **fail**: no `model/` folder, no `CallBudget.ts`, so no test can be constructed. |
| 14 | must pass — it is a "stays true" criterion | **pass**: `check-types` exits 0. |
| 15 | must pass — it is a "stays true" criterion | **pass**: `grep -rn "CallBudget" src/index.ts` returns nothing. |
| 16 | must pass — vacuously, nothing exists | **pass**: no hits. |
| 17 | must pass | **pass**: 277 files / 3352 tests, types clean, lint 304 warnings / 0 errors. |

### Risk notes

- **`Intl.Segmenter` is the platform, and its sentence rule is imperfect.** It cuts `"Dr. Smith"`
  after `"Dr."`. One bad boundary costs one awkward seam, because the ladder uses the last boundary
  that fits rather than every boundary. A test pins the current behaviour so a future ICU change is
  visible rather than silent.
- **Languages written without spaces are unverified.** Chinese, Japanese and Thai are an open
  question in the design. The ladder degrades to "report it" where no boundary is found, which is
  defined behaviour, not a crash.
- **Cutting spends the entry ceiling.** One value becomes several, so the packer re-checks both
  ceilings after every cut. Criterion 7 is what catches a regression here.
- **Risk classification: low.** Pure functions, no caller on the live path, no stored shape, and the
  one published change is an optional property whose absence is today's behaviour.
