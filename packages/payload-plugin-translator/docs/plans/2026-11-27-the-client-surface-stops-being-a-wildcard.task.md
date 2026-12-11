# The client surface stops being a wildcard

`package.json` publishes the admin half of the plugin through one pattern, `"./client/*"`. A pattern
key matches across `/`, so every file under `dist/client/` is a resolvable entry point. Four of them
are meant to be.

Every `file:line` below was read on 2026-11-27 at `0ebed659`.

## Task restatement

Replace the `"./client/*"` pattern with the four subpaths that actually cross the package boundary,
and add the guard that keeps the map and the code that generates those paths from drifting apart.

The point is not tidiness. The version is `1.0.0-next.10`: while the major is unreleased, narrowing
the map costs nothing, and once 1.0 ships every one of the 127 built files under `dist/client/` is a
compatibility obligation. The ledger already carries the proof that this is not theoretical —
`docs/DEPRECATIONS.md:777` had to file the deletion of one internal file as a breaking change, for
no reason other than that the pattern made it reachable:

> **A deep import stops resolving.** `@focus-reactive/payload-plugin-translator/client/shared/types/AccessGuard`
> was undocumented but reachable through the `./client/*` export.

## What already exists — platform · installed · project · verdict

- **Platform.** Node's subpath patterns are the mechanism, and `*` matches path separators. Verified
  rather than recalled: a scratch package exporting `"./c/*" → "./dist/*.js"` resolves
  `p/c/a/b/deep`. So the current map publishes all 127 `.js` files under `dist/client/`, measured by
  `find dist/client -name '*.js' | wc -l`.
- **Installed.** Nothing added. The plugin is linked into both apps as a workspace symlink
  (`node_modules/@focus-reactive/payload-plugin-translator → packages/payload-plugin-translator`),
  so Node and Next apply the `exports` map locally exactly as a published install would. That is what
  makes the verification below meaningful rather than a simulation.
- **Project.** The guard this change needs has a worked precedent:
  `src/traversal/__tests__/depends-on-nothing.test.ts` is a scan that resolves paths over the files
  the engine ships, kept *because* the lint zone beside it cannot state the whole rule
  (`oxlint.config.ts:57-61` says so in as many words). The review log of the previous task records
  that package-wide guards belong in `src/__tests__/`, not under `core/`.
- **Verdict.** Nothing new is designed. One config key becomes four, and one scan is added in the
  shape the package already uses for a rule a linter cannot express.

## The surface, measured

`clientComponentPath()` (`src/client/shared/utils/componentPath.ts:7-9`) is the only producer of
these paths, and it has four call sites — the complete set, confirmed by `grep -rn
"clientComponentPath(" src` and by there being exactly four `*.export.*` files in the package:

| Call site | Emitted subpath |
|---|---|
| `src/client/app/cache/CacheProvider.export.ts:5` | `app/cache/CacheProvider` |
| `src/client/widgets/translate-document/ui/TranslateDocument.export.ts:19` | `widgets/translate-document/ui/TranslateDocument.server` |
| `src/client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.export.tsx:24` | `widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server` |
| `src/client/widgets/translate-field-control/ui/TranslateFieldControl.export.ts:14` | `widgets/translate-field-control/ui/TranslateFieldControl` |

Consumers never type these. Payload reads the `path` off each component class and writes it into the
host's generated import map — `apps/cms/src/app/(payload)/admin/importMap.js:33,36,55` and
`apps/dev/src/app/(payload)/admin/importMap.js:2,29,30,36`. That is the whole traffic across
`./client/*`: four strings, machine-written at one end and machine-read at the other.

No file in `src/` imports the package by its own bare name — the three matches for
`@focus-reactive/payload-plugin-translator` outside `componentPath.ts` are all inside JSDoc
examples (`field-config.ts:44`, `auto-translate-config.ts:33`,
`TaskRunner.interface.ts:10`). Nothing inside the package depends on the map staying wide.

## Decisions

**D1 — four explicit subpath keys, not a narrower pattern and not a facade module.**

Chosen: four literal keys, each keeping the existing `{ import, types }` condition pair.

- *The zero option — keep `"./client/*"`* loses on the release calendar, not on taste. After 1.0 the
  narrowing is a 2.0, and the cost of the wildcard is paid every time a file under `src/client/`
  is renamed: the ledger entry quoted above is what that bill looks like.
- *A narrower pattern* (`"./client/widgets/*"` plus one literal) loses because `widgets/` is where
  most of the tree lives, so it closes almost nothing — and a pattern cannot be checked against the
  four call sites, which is half of what this change is for.
- *One facade module* — `"./client/components"` re-exporting all four, addressed as
  `…/client/components#TranslateDocument` — would reduce the surface to a single path, and loses on a
  constraint in the files themselves. `CacheProvider.tsx:1` and `TranslateFieldControl.tsx:1` open
  with `"use client"`; `TranslateDocument.server.tsx:1` and `BulkTranslationDashboard.server.tsx:1`
  import `next/headers`. One module cannot be both a client module and a server module, so the
  facade cannot exist.

**D2 — the guard is a test that reads the map, not a lint rule.**

The failure this change creates is a new one: a fifth `clientComponentPath(...)` call whose subpath
nobody adds to `package.json`. It surfaces as a module-not-found in a host's admin panel at render
time. `bun run check-types` cannot see it (the path is a string literal), and neither can `oxlint` —
`no-restricted-imports` reasons about imports that exist, and the defect here is an export that does
not.

So: a vitest scan at `src/__tests__/the-client-surface-is-named.test.ts` that reads the four literals
out of the source and the `./client/...` keys out of `package.json`, and asserts the two sets are
equal — in both directions, so a stale key fails as loudly as a missing one. For each pair it also
asserts the target named in the map corresponds to a source file that exists, which catches a typo
inside the literal.

Rejected: an `oxlint` zone (cannot read `package.json`; wrong defect shape). Rejected: trusting the
build (`tsc` emits declarations for every file either way and never consults `exports`).

Review raised, and a mutation confirmed, that reading only quoted literals reopens the hole it was
written to close: a call written as ``clientComponentPath(`widgets/${wing}/Cell`)`` is not matched,
the scan still reports four addresses, and the guard goes green on a fifth, unpublished component.
So the scan also counts the calls it did not read and fails naming the file, rather than skipping
them. An address the guard cannot read is refused, not ignored.

**D3 — the change is filed in the ledger as a breaking change.**

A new `## 2026-11-27` section in `docs/DEPRECATIONS.md` with one entry, following the house rules in
its header: `BREAKING CHANGE:` in the commit footer, never a `!` in the header.

**D4 — the four paths are *not* added to README's "Exports reference".**

They are not API a host writes; they are addresses the plugin hands to Payload. Listing them in the
table that a host reads to learn what to import would advertise the admin internals as importable —
the opposite of what this change does. `README.md` has no `/client/` reference today and gains none.
Upgraders are served by the ledger entry, which is the audience that needs it.

**D5 — `files` is left alone.**

`files: ["dist", …]` decides what goes in the tarball; `exports` decides what resolves. Shipping a
file that cannot be imported is not a contract, and trimming the tarball is a package-size question
with its own trade-offs. Out of scope, named here so it is a decision rather than an oversight.

## Scope

In: `package.json` `exports`; the guard test; the ledger entry.

Out, and deliberately so: the `index.ts` barrel cleanup (231 of 540 named exports across 104 barrels
are never imported through their own barrel — a separate, independent step), the `files` field (D5),
and the `{ import, types }` condition ordering, which is left exactly as it is so the diff says one
thing.

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | D1 | The pattern is gone and the four literal keys are there, with nothing else under `./client` | `node -e` reading `package.json` and printing the `./client*` keys | no `./client/*`; the key set equals the four subpaths in the table above |
| AC2 | D1 | Each key points at a built file that exists, for both conditions | after `turbo run build`, a script resolving each key's `import` and `types` target | all 8 files exist |
| AC3 | D1 — **negative** | An internal client path a consumer could reach before now refuses | from `apps/dev`: `node --input-type=module -e` calling `import.meta.resolve` on `…/client/entities/translation/index`, `…/client/shared/ui/Button/index`, `…/client/shared/utils/componentPath`, `…/client/app/config/index` | each throws `ERR_PACKAGE_PATH_NOT_EXPORTED` |
| AC4 | D1 — **invariant** | The four public paths still resolve from a consumer | same probe, on the four subpaths | all four resolve |
| AC5 | D2 | The guard exists and passes | `bunx vitest run src/__tests__/the-client-surface-is-named.test.ts` | exit 0 |
| AC6 | D2 — **mutation** | The guard discriminates | add a fifth `clientComponentPath("widgets/nope/Nope")` call with no map entry → run; revert; delete one key from the map → run; revert | the guard fails in each direction, naming the offending subpath |
| AC7 | D3 | The ledger carries the change | `grep -n -A8 "^## 2026-11-27" docs/DEPRECATIONS.md` | a section with one entry naming the removed pattern and the four surviving paths |
| AC8 | the real thing | A host's admin panel still renders the plugin's widgets against the **built** plugin | build the plugin, start `apps/dev` (`next dev --port 4040`), open a translatable collection's list view and one document's edit view | the bulk dashboard renders above the list and the translate control in the document controls; browser console shows no module-resolution error |
| AC9 | — | No new type errors | `bun run check-types` in the package | 0 errors (baseline: 0) |
| AC10 | — | The package suite stays green | `bunx vitest run` in the package | ≥ 219 files, ≥ 2612 passed, 9 skipped, 0 failing — plus the guard's cases |
| AC11 | — | No new lint findings | `bunx oxlint .` in the package | ≤ 32 warnings, 0 errors |
| AC12 | — | The published package still builds under the real `tsc` | repo root: `bunx turbo run build --filter='./packages/payload-plugin-translator'` | exit 0 |
| AC13 | — | A real Payload boot stays green | `apps/dev`: `bun run test:integration:sqlite` | 0 failing |

## Pre-flight — each check run against the untouched tree, 2026-11-27

| AC | Result | Kind |
|---|---|---|
| AC1 | **FAIL** — keys are `[".", "./client/*", "./testing"]` | change |
| AC2 | not run — the keys do not exist yet; the eight target files were confirmed present in `dist` by hand | change |
| AC3 | **FAIL** — all four internal paths resolve today | change |
| AC4 | **PASS** — all four public paths resolve today | invariant |
| AC5, AC6 | not run — the guard does not exist | change |
| AC7 | **FAIL** — the ledger's last section is `2026-11-09` | change |
| AC8 | expected PASS — the widgets render today; confirmed in Phase 5 as the invariant it is | invariant |
| AC9 | **PASS** — 0 errors | invariant |
| AC10 | **PASS** — 219 files, 2612 passed, 9 skipped | invariant |
| AC11 | **PASS** — 32 warnings, 0 errors | invariant |
| AC12 | **PASS** — exit 0, 414 files compiled | invariant |
| AC13 | not yet run — baseline taken in Phase 5 before comparison | invariant |

AC10's floor is stated as "≥" because the guard adds cases.

## Risk

**High**, and the reason is narrow: the defect this change can introduce is a bare specifier that
stops resolving, and nothing in the toolchain catches it. `check-types`, `oxlint` and the unit suite
all pass over a broken `exports` map without noticing, because the only consumers of these paths are
strings in a generated file. The blast radius is every host's admin panel.

Consequences carried into the later phases: the guard is required rather than optional (AC5) and
must be proven to discriminate (AC6); AC8 is settled by running the app, and a passing resolution
probe is **not** accepted as a substitute for it; Phase 4's regression sweep is mandatory and names
what was grepped; Phase 5b runs three review angles rather than one.

The one judgement call worth stating: if a host out there is deep-importing something under
`client/` that is not one of the four, this breaks them silently at build time. That is the intent,
it is what the major is for, and the ledger entry is how they find out.
