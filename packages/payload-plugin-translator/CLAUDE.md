# payload-plugin-translator — Agent Guide

Package-specific conventions for `@focus-reactive/payload-plugin-translator`.
Complements the root [CLAUDE.md](../../CLAUDE.md) — it does not replace it.

## What goes into `src/index.ts`

**Only what a consumer outside the package cannot do their job without naming.** Before
adding a re-export, write the consumer in a scratch file and type-check it: contextual
typing from an already-exported interface covers object literals, callbacks and return
positions, so a type the contract merely *mentions* usually needs no export at all. A test
or fixture in this repository is not a consumer — it has internal import paths.

## What goes into any other `index.ts`

The same test, one level down: **a barrel re-exports only what is used outside its own
module.** Everything else stays inside, and siblings import each other by path.

- *Outside* means a file that is not under the barrel's own directory. A sibling importing a
  sibling does not go through the barrel, and a test under the module's own `__tests__/` is
  inside it.
- A name may be listed for a consumer that does not exist yet **only** when that consumer is
  a designed, documented next step that names it. "Someone might" is not one — it waits.
- Adding a name later is not a breaking change; removing one is. The cheap direction is to
  start narrow.

The check is mechanical, so run it rather than reasoning about it: find every file that
imports *from the barrel's path*, collect the names those imports take, and subtract. What is
left is surplus. Counting references to a name across `src/` does **not** answer this — it
matches the defining file, the barrel itself, and every sibling that imports by path.

Why it matters beyond tidiness: a barrel that re-exports everything turns every internal name
into a commitment, so a rename inside the module becomes a cross-module change, and a reader
can no longer tell the module's face from its insides.

`src/index.ts` is this same rule at its strictest, because there the outside is every
consumer of the published package; it has its own section above.

## Documenting feature versions

Annotate every new piece of **public API** (anything re-exported from
`src/index.ts`) with the version it ships in:

- `@since x.y.z` in its JSDoc, and
- a `Since vX.Y.Z` note in `README.md` next to the feature.

So a reader can tell at a glance whether their installed version has the feature —
without cross-referencing the changelog. (The pain this avoids: "the docs show it,
but my version doesn't have it — why can't I use it?")

Determine the version deterministically from the latest published tag + the highest
bump in the change — e.g. a `feat` on `0.4.0` → `0.5.0`. When it isn't obvious, run
`bun run multi-semantic-release --dry-run` (from the repo root) to read the exact
"next release version".

Scope:

- Applies to **additions**. Deprecation/removal targets stay `next major` per
  [docs/DEPRECATIONS.md](docs/DEPRECATIONS.md) — we don't guess removal versions.
- Don't backfill `@since` on pre-existing API; the practice starts from the change
  that introduces it.

## README stays an entry point

`README.md` sends readers to `docs/CONFIGURATION.md` for detail, so a change adds at most
one short entry there: a `## Notes` bullet is the symptom, one sentence with the option or
step that answers it, and a link. Requirements, caveats and the reasons behind them go to
`docs/CONFIGURATION.md`, next to the option they belong to. A task contract that asks for
more in the README is wrong, not the rule.

## Design docs

Non-trivial work is designed in a committed doc under [docs/plans/](docs/plans)
before implementation. Deprecations are tracked in
[docs/DEPRECATIONS.md](docs/DEPRECATIONS.md) (keyed by date + PR, removal = next major).

## Grouping files inside a module

Three things name a file, and each answers a different question. Read together they are meant to
tell you what a file holds before you open it.

| Layer | Answers | Example |
| ----- | ------- | ------- |
| the folder | what role the file plays | `stages/`, `errors/`, `wire/` |
| the filename | what it is about, and whether it is a thing or a doing | `SourceFingerprint.ts` · `narrowSelection.ts` |
| the role tag | what it plugs into outside itself | `.provider.ts`, `.stage.ts` — see the next section |

### The folder names the role

A module that outgrows a flat listing is split into **folders named by role**, the same vocabulary
the client half already uses (`client/entities/translation/{api,model,ui}`), not by domain concept.
A folder called `owed/` or `job-row/` has to be opened before it tells you anything; `model/` and
`store/` do not.

| Folder | Holds | Test |
| ------ | ----- | ---- |
| `domain/` | the rules that decide | does it decide something, reading shapes it does not define? |
| `model/` | the same, one module or client slice down — budgets, plans, what is still owed | as above |
| `store/` | the shape of what a framework or database stores, and the readers that turn it into ours | would it change if Payload changed its storage format? |
| `wire/` | the shape our values take to cross to someone else, and the reading back | would it change if the other side changed? |
| `stages/` | translation-pipeline steps | does it have `execute(ctx)`? |
| `errors/` | error classes, one per file — oxlint allows no more | — |
| `types/` | shapes only | is there a single function in here? |
| `api/` · `ui/` | client-side: talking to the server · React | — |
| `config.ts` | the module's options and the config resolved from them | — |

**`shared/`, `lib/`, `helpers/` and `common/` are not roles.** A folder under one of those names may
hold nothing but further role folders — `client/shared/ui/` is fine, because `ui` carries the role.
A flat pile of behaviour under such a name is the defect this section exists to prevent: the folder
stops answering, and each filename is left to carry the whole load alone.

**`utils/` is the one exception, and the test for it is mechanical.** A helper belongs there when
**nothing in its body or its signature names the module's vocabulary** — when it would read the same
in a module that does something else. `formatNumber` renders a number for a person to read;
`asBcp47` canonicalises a locale tag. Neither knows what this package translates, so both qualify. A
helper that mentions budgets, leaves, calls or refusals does not: it is a step of the function it
sits beside, and moving it only makes a reader jump files to follow one function.

One function per file, named exactly as the file, imported by path rather than through a barrel —
`core/kernel/utils/isObject.ts`, `server/shared/utils/getByPath.ts`,
`client/shared/utils/componentPath.ts`. A utility two layers use lives in the lower one, because
`core` never imports from `server`.

Apply the test before writing the helper, not after. The failure it prevents is the quiet one: the
same small utility written twice in two files, which is exactly how `formatNumber` came to exist.

**The dependency runs one way: `model/` → `store/`, `domain/` → `wire/`, never back.** That is what
makes the split worth having rather than two arbitrary piles, and it is checkable with one grep.

Each folder carries an `index.ts`; cross-folder imports go through it, imports inside a folder and
from a test to the unit it tests go direct. `server/modules/task-runner/payload-jobs-runner/` is the
worked example. A module small enough to read at a glance stays flat — `sync-runner/` has three files
and needs none of this.

### The filename names the subject, its case names the shape

- **`PascalCase.ts` holds a thing** — one class or one named type, exported under the file's own
  name: `PipelineContext.ts`, `SourceFingerprint.ts`.
- **`camelCase.ts` holds doing** — either one function named exactly as the file
  (`narrowSelection.ts`, `admitWork.ts`), or a few functions about one subject, named for that
  subject (`staleness.ts`, `sections.ts`).

A `camelCase.ts` whose functions are about two subjects is two files.

### Types live apart from code

A file that exports a function, class or constant exports no types. The exported types of a subject
go into `<Subject>.types.ts` next to the code that uses them: `ListPolicy.types.ts` beside
`listPolicy.ts`, `DataReconciler.types.ts` beside `DataReconciler.ts`.

- A type used only inside its own file stays there.
- A zod schema and a default value are values: they stay with the code, not in `.types.ts`.
- A contract someone implements is `.interface.ts`; a slice of a Payload type is `.shapes.ts`. Every
  other exported type is `.types.ts`, never `.type.ts` or a bare `types.ts`.
- A module with many such files may gather them in a `types/` folder, still named `*.types.ts`.

`src/__tests__/a-types-file-holds-only-types.test.ts` fails on any value in a `.types.ts` file. Files
written before this rule still mix the two; split one when a change touches it.

### Helpers

A helper is a small function that serves the logic around it. Where it lives depends on what it
knows:

- **It knows no subject and two or more files need it** (`isObject`, `asObject`): it lives in the
  `utils/` folder of the lowest layer that uses it, as the section above says, with its test.
- **It speaks its file's subject, or one file needs it** (`pairRows.ts`'s `idOf`, `ListPlan.ts`'s
  `placeInsertions`): it stays beside the logic, unexported.

A second copy of a subject-free helper is the moment to move it, not a third.

## A file stays small enough to read

Two ceilings, both hard: **80 statements and 8 functions per file**, counted from the parsed file
rather than from its lines. Checked by `src/__tests__/a-file-stays-small-enough-to-read.test.ts`.

Statements rather than lines because the formatter owns the line count: a sixth of this package's
non-comment lines are closing brackets alone, and a long call wrapped across five lines is not five
times the code. Re-wrapping cannot move a file under a ceiling, and cannot push one over it.

They live in a test rather than in the linter because the linter reports warnings and this package
carries hundreds of them; a ceiling nobody is stopped by is not a ceiling. Crossing either one
fails the suite for whoever wrote the line that crossed it.

A file that was already over a ceiling when they were introduced is listed in that test with the
size it had then. It may shrink or be split; it may not grow, and nothing may join the list. Once
it fits both ceilings the test fails until it is taken off the list, which is what keeps the list
shrinking.

What the ceilings are for: a file that keeps growing is the signal to ask whether one unit has
quietly taken on several jobs. Splitting it is the answer; raising the ceiling is not.

## File naming — role tags

Files carry a **role tag** as a dotted suffix: `<Domain>.<role>.ts` with a PascalCase
domain base (e.g. `ProvenanceRecorder.service.ts`). The tag names *what kind of thing* the file is,
so a directory listing reads as an architecture map. Extend this vocabulary rather than
inventing a parallel scheme.

| Role | Tag | Example |
| ---- | --- | ------- |
| Framework-agnostic port / abstract contract (in `core/`) | `.interface.ts` | `ProvenanceStore.interface.ts` |
| Domain / policy service | `.service.ts` | `ProvenanceRecorder.service.ts` |
| Payload adapter implementing a port | `.store.ts` (or a role word for the port kind) | `Provenance.store.ts` |
| Payload collection factory | `.collection.ts` | `Provenance.collection.ts` |
| Payload hook | `.hook.ts` | `ProvenanceCleanup.hook.ts` |
| Config-time wiring (`configure(ctx) → ConfigModifier`) | `.wiring.ts` | `Provenance.wiring.ts` |
| Narrow structural shapes (Payload-type slices — see below) | `.shapes.ts` | `Provenance.shapes.ts` |
| Exported types of a subject — see "Types live apart from code" | `.types.ts` | `ListPolicy.types.ts` |
| Translation-pipeline stage | `.stage.ts` | `DataReconciler.stage.ts` |
| Pluggable provider / factory | `.provider.ts` · `.factory.ts` | `AskModel.provider.ts` |
| Client RSC / admin boundary | `.export.tsx` · `.server.tsx` · `.client.ts` | `TranslateDocument.server.tsx` |

Not everything is tagged: `index.ts` barrels, and small **pure helpers** named by topic
(`slugGuard.ts`, `staleness.ts`) stay untagged. The tag answers *what this file plugs into
outside itself* — a framework, a named port, the admin boundary — so it lands on roughly one
file in eight. Everything else is named by the section above.

**Structural Payload-type slices (`.shapes.ts`).** Functions/classes must not depend on
Payload's god types (`Config`, `CollectionConfig`, …). Define a narrow structural interface with
only the fields you touch — the real Payload type is assignable to it (structural typing), so it
"plugs in" with no adapter and tests pass a tiny literal. Full Payload types stay near the surface:
`plugin.ts`, `PluginConfigBuilder.applyTo`, the `ConfigModifier` contract (`types/ConfigModifier.ts`),
and HTTP route boundaries (`PayloadRequest`) — not in leaf helpers. See
`server/modules/provenance/Provenance.shapes.ts`.

## Client layers

`src/client` is layered `app > widgets > features > entities > shared`. The rules, enforced by the
client zones in the repo's `oxlint.config.ts` and by `src/client/__tests__/layersHold.test.ts`:

- **Imports go strictly down.** No feature imports another feature, no widget another widget. An
  entity takes only types from another entity.
- **Outside the client,** a file may `import type` from `src/types/**` and import values only from
  `src/types/wire/**`. It never imports `src/core`, `src/server` or `src/composition`.
- **Boundary files** (`*.server.ts(x)`, `*.export.ts(x)`) are the exception: they run on the server
  and may also import `src/server/shared` and `src/core/domain`.
- **An entity's `model/`, `api/`, `queries/` and `mutations/`** take only types from `payload` and
  `@payloadcms/*`, so their tests need no Payload mock.
- **`ofetch` is imported only in `client/shared/api/`.**
- **Tests** under `__tests__/` are outside the zones.

**One file holds one component or one hook.** A piece only one component uses lives beside it in
the same folder and shares its `styles.module.scss`; a piece two slices need moves to
`client/shared/ui/`, as a folder of its own.

The admin config comes from `useTranslateKitConfig()` (`client/shared/config/`), which throws
outside `CacheProvider`: a component test renders under `TranslateKitConfigProvider`.

Every `*.export` class's component path is checked by `widgets/__tests__/componentPaths.test.ts`;
these paths are public, since a host's import map names them.
