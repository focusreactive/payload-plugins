Build step: ./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md #4

# The public surface passes the checks (build step 4 of the public-surface design)

## Requirements / Task restatement

Build step 4 of `./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md`: "G3; `apps/dev`
imports; `check-types`, `lint`, `test` and the package build pass." Its `covers` line is R3, R4. Steps
1 to 3 are committed (`97af63069`; `2834540ec`, `6cffd95bc`, `009502b73`; `33c47df88`). Step 5 (the
`DEPRECATIONS.md` entry) is out of scope.

**Most of the step was already done by step 3**, which could not turn its guards green without it:

- G3: `a-barrel-publishes-only-what-is-taken.test.ts` lists `provider`, `runner`, `module` and `testing`
  next to the root in its `ENTRY_POINTS`.
- `apps/dev` imports: `fakeAsk.ts` and `bootTestPayload.ts` take `/provider` names, the contract test
  takes `/testing`, and a fourth call site (`gave-up-mid-run.int.test.ts`) was fixed in step 3.
- `check-types`, `lint`, `test` and the build pass on the tree at `33c47df88` (see Pre-flight).

So this step is a confirming pass plus one guard that the design's "checked by the build" still lacks:
nothing ties the `exports` map of `package.json` to the entry points the guards read. G2 and G3 read
`src/<entry>/index.ts`; a subpath added to `exports` with no guard entry, or a guarded entry with no
`exports` key, is published or tested without the other half noticing. R4 says a change to the
published set is checked; a new subpath is such a change.

What the step builds:

- **One new guard (G5):** `src/__tests__/public-surface/the-exports-map-matches-the-entry-points.test.ts`.
  Every key of `package.json` `exports` other than `./client/*` (R7, owned by
  `the-client-surface-is-named.test.ts`) corresponds to exactly one entry in `ENTRY_POINTS` of
  `entry-points.ts` (`.` to `index.ts`, `./<name>` to `<name>/index.ts`), and the other way round; each
  key's `import` and `types` point at `./dist/<entry dir>/index.js` and `.d.ts`; the `tsconfig.check.json`
  `paths` carry the same set of subpaths, so G1's scenarios resolve what the host resolves.
- **A confirming run** of the checks the step names, recorded with its result, and a demonstration that
  G2 and G3 fail when a name is added, moved, or left unused in a sub-barrel (R4).

Out of scope: `DEPRECATIONS.md` (step 5), the README (R6), `./client/*` (R7), behaviour (R8), and the
`/module` names (the narrow-context design's step 5).

## What already exists

Platform, installed libraries: nothing new is built; no search. Project: `entry-points.ts` is the single
list of entry points that G2 and G4 read, and `the-client-surface-is-named.test.ts` is the precedent for
a test that holds `exports` against the code; the new test reads `package.json` and `tsconfig.check.json`
the way those two do. Verdict: one test file, no new abstraction; `ENTRY_POINTS` is reused, not
duplicated.

## Decisions

- **Step 3 already did G3 and the `apps/dev` imports; this step does not redo them.** Chosen: record
  them as done and verify them by running (AC1 to AC3, AC7). Lost: re-editing files that are already
  correct, which would only produce a diff to review. Cites: `git show --stat 33c47df88`, the
  step 3 review log.
- **One guard added: exports map against entry points.** Chosen: a test over `package.json` `exports`
  and `tsconfig.check.json` `paths`. Lost: relying on G2 alone (it proves what each entry file
  publishes, not that a host can import it), and a build-time check in the `build` script (a test runs
  in `check-types`/`test` on every push; the build runs only at release). Cites: R4, the design's "checked
  by the build".
- **`ENTRY_POINTS` stays the one list.** The new test imports it from `entry-points.ts`; no second list
  is written. Cites: D6 (one home), the existing G2 and G4.
- **The `./client/*` keys are skipped by prefix.** Chosen: skip any key starting `./client/`. Lost:
  listing them, which duplicates `the-client-surface-is-named.test.ts`. Cites: R7.
- **No behaviour changes and no source edit outside the new test.** Cites: R8. A defect found by
  the confirming run is reported, not fixed here.

## Acceptance Criteria

All commands run from `packages/payload-plugin-translator` unless a path says otherwise.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R4 | G3: the barrel scan reads the three new entry points as entry points, and still fails on a sub-barrel name nothing takes | `npx vitest run src/__tests__/a-barrel-publishes-only-what-is-taken.test.ts`; then append `export type { Requester } from "./authorised.js";` to `src/server/modules/task-runner/index.ts`, rerun, and restore the file | exit 0 on the clean tree, with `ENTRY_POINTS` listing `index.ts`, `provider/index.ts`, `runner/index.ts`, `module/index.ts`, `testing/index.ts`; exactly one failing case on the mutated tree, naming `server/modules/task-runner/index.ts`; `git status --short` is empty after the restore |
| AC2 | R4 | G2 fails when a name is added to an entry point, or moved between two, until its list is edited | append `export type { TaskInput } from "./core/index.js";` to `src/index.ts`, run `npx vitest run src/__tests__/public-surface/the-published-set-is-written-down.test.ts`, restore; append `export type { TranslatorGate } from "./server/modules/access/index.js";` to `src/provider/index.ts`, rerun, restore | each run has exactly one failing case (`index.ts`, then `provider/index.ts`) showing the added name; the other four cases pass; the tree is clean after each restore |
| AC3 | R3 | A host configuring the plugin compiles from the root entry point alone, and the apps import the new subpaths | `bun run check-types`; `cd ../../apps/dev && bun run check-types`; `cd ../cms && bun run check-types`; `grep -rn "payload-plugin-translator/\(provider\|runner\|testing\)" ../../apps --include='*.ts' --include='*.tsx' --exclude-dir=node_modules` | all three exit 0; the grep lists `fakeAsk.ts` and `bootTestPayload.ts` (`/provider`) and the contract test (`/testing`); no app imports a name that left the published set |
| AC4 | R4 | G5 passes on the real tree: the `exports` map, the entry-point list and the `paths` agree | `npx vitest run src/__tests__/public-surface/the-exports-map-matches-the-entry-points.test.ts` (new, written red-first) | exit 0; one case per entry point (five) plus the `paths` case and the "no key without an entry point" case; each `exports` entry is `{ "import": "./dist/<dir>/index.js", "types": "./dist/<dir>/index.d.ts" }` and the root's is `./dist/index.js` |
| AC5 | R4 | G5 fails for each way the map and the list can drift | mutations, each restored after its run: (a) add `"./extra"` to `package.json` `exports` with its two paths; (b) delete the `./runner` key; (c) change `./provider`'s `types` to `./dist/provider/other.d.ts`; (d) delete the `/module` line of `tsconfig.check.json` `paths`; (e) add `"extra/index.ts"` to `ENTRY_POINTS` | each of the five runs fails at least one case of G5 whose message names the key or path at fault; the clean tree passes (AC4); `git status --short` is empty at the end. The test file is the only added file |
| AC6 | R4 | The built package resolves each subpath the way `exports` says | `bun run build`; `node -e 'const e=require("./package.json").exports; const fs=require("fs"); for (const k of Object.keys(e).filter(k=>!k.startsWith("./client"))) for (const f of [e[k].import,e[k].types]) if(!fs.existsSync(f)) {console.log("missing",k,f); process.exitCode=1}'` | the build exits 0, 699 files or more compiled and `tsc --emitDeclarationOnly` exits 0; the node line prints nothing and exits 0 |
| AC7 | — | `lint`, `test` and the structure guards pass | `npx ultracite check`; `npx vitest run`; `cd ../.. && bun run check-security` | ultracite: 0 errors and no more than the 217 warnings of the baseline, none in the new test file (`npx ultracite check <that file>` prints no warning); vitest: no failed file, the new file's cases pass; check-security: `passed` |
| AC8 | — | The step edits nothing but the new test | `git status --short` and `git diff --stat` after the step | the only change is the one new file named in AC4 (plus the contract and its local log); no `src` behaviour file, `package.json` or `tsconfig.check.json` differs from `HEAD` |

## Pre-flight

Run 2026-12-09 against the tree at `33c47df88` (clean).

- AC1 — the command, both runs · clean tree: all cases pass; mutated tree: 1 failing case (`task-runner/index.ts` publishes `Requester`); restored, `git status --short` empty · invariant (G3 already does what the design asks).
- AC2 — both mutations · each run 1 case failed (`index.ts publishes exactly its list`, showing `+ "TaskInput"`; then `provider/index.ts`, showing `+ "TranslatorGate"`), 4 passed; restored · invariant.
- AC3 — `bun run check-types` in the package, `apps/dev`, `apps/cms` · all exit 0 (`bunx turbo run check-types` over the three: 14 tasks successful) · invariant. The grep: `fakeAsk.ts`, `bootTestPayload.ts` on `/provider`, the contract test on `/testing` · invariant.
- AC4 — the test file does not exist · fails now by absence · change.
- AC5 — not runnable until the test exists · `not-verified` now; it is the mutation run of AC4 in Phase 3.
- AC6 — `bun run build` · exits 0, "Successfully compiled: 699 files", declaration emit exits 0; the `exports` keys `. ./provider ./runner ./module ./testing` all point at files that exist · invariant.
- AC7 — `npx ultracite check` · 217 warnings, 0 errors on 1237 files; `npx vitest run` · 436 files passed, 5367 tests passed, 1 file skipped; `bun run check-security` · passed in 19.3 s · invariant.
- AC8 — `git status --short` · empty · invariant.

## Risk notes

**Low risk; size small.** One new test file that reads `package.json`, `tsconfig.check.json` and an
existing list; no source behaviour, no schema, no new dependency, no contract owed to callers. Every
other criterion is a run of a check that already passes. The mutation runs (AC1, AC2, AC5) edit source
files and must restore them; each criterion's "Passes when" ends on a clean `git status`. The step
adds no published name, so the design's later `DEPRECATIONS.md` entry (step 5) is unaffected.

- A confirming pass is not new work: if every pre-flight line holds at build time, the step's whole
  deliverable is the new guard and the recorded run.
- `apps/dev` and `apps/cms` read the package through `dist`; run `bun run build` before their
  `check-types`.

## Open questions

- [non-blocking] The step as written in the design ("G3; `apps/dev` imports; ...") was fully done by
  step 3, so the added guard G5 is this contract's own proposal, not the design's. Recommended: keep it,
  since a subpath whose `exports` key and guard entry disagree is the one way the published set can
  change without a failing check. If the owner prefers the step to be only the confirming run, drop AC4,
  AC5 and AC8's "new test" clause; nothing else changes.
- [non-blocking] The step 3 review log lists `DEPRECATIONS.md` lines 119, 127 and 718 and several README
  lines as stale. They belong to step 5 and to the owner. Recommended: leave them.

## Decisions by the owner

The decisions the design records for D1 to D12 and groups 1 to 5 stand.

2026-12-09 — approved by the owner: build as written.
