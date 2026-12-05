# Opening the module seam to hosts — is it owed, and what is left of it

Issue: #202, step 9 of the major (#192).
Source: 2026-11-14-open-the-module-seam.source.local.md

Every `file:line` below was read on 2026-11-14 at `6a83f4d5`.

## Headline, stated before the requirements rather than inside them

**Nothing in this repository, and nothing on the tracker, asks for a host-written module.** Three
places configure the plugin and all three pass only the package's own factories:

| Caller | `modules:` |
|---|---|
| `apps/cms/src/lib/plugins/index.ts:403` | `[documentTranslation()]` |
| `apps/dev/src/payload.config.ts:104` | `[documentTranslation(), fieldTranslation()]` |
| `apps/dev/src/integration/translator/bootTestPayload.ts:215` | the same two, one of them conditionally |

Both factories are exported from the package already (`src/composition/modules/index.ts`,
re-exported at `src/index.ts:84`). A search of every issue mentioning a module returns #202 itself,
its epic, and six closed siblings about the plugin's own internals — no request from a consumer.

So the capability #202 would publish has, today, exactly zero users. That is the same shape as the
decision the owner took on #203 the day before: the engine's extraction was moved out of the major
because publishing a surface turns it into a promise before anyone needs it.

**And two of the five questions no longer need this task at all** — one is answered by code that
landed after the issue was written, the other by the admin research. Details under *What is already
answered*. Of the five, two remain genuinely open, and both are small.

## What is already answered

### The admin's behaviour when the staleness route is absent — owned by the admin work, not here

The issue asks "what the admin does when the staleness route is absent". The 1.0 admin research
answers it:

- `docs/plans/2026-11-13-admin-ui-1.0.research.md:37` — R8: with provenance off the panel keeps its
  shape, drops every mark and the drift wording, and locales read "Translated" / "Not translated".
- the same file at `:125` records the state in its table, naming `/stale` routes absent as the
  condition.

Two documents deciding one behaviour is how two answers happen. **This question belongs to the
admin stream and is removed from #202's scope.**

### The issue's premise for that question is also stale

The issue says those routes "register today even when provenance is off". They do not. The
staleness routes are registered inside the provenance module's own `setup`
(`src/server/modules/provenance/Provenance.module.ts:51-54`), and that module only enters the chain
when the flag is on (`src/plugin.ts:243-247`). Two checks pin it: `src/__tests__/plugin.test.ts:64`
("no staleness routes without provenance") and `:74` (they appear once it is switched on).

The premise was true when #202 was written on 21 October. #198, *Module extraction: provenance
becomes an ordinary tenant*, closed on 23 October and is what fixed it.

### What a module failure before the save means — decided, with its reason recorded

`src/server/modules/translation-run/runChain.ts:18-20` states the rule and why: a module is handed
`payload` and may query it, so a failure it raises is assumed to have taken the caller's
transaction; `swallowOrThrow` decides, and the chain does not second-guess it, because adopting a
module's failure as harmless would also demote one a module raised deliberately.

What is **not** settled is the second half of that question — whether a module may declare itself
skippable, so that its failure is known to be harmless. `ChainMember`
(`src/server/modules/translation-run/TranslationRun.interface.ts:45-50`) carries `name`,
`beforeTranslation?` and `afterSave?`, and nothing else.

### A component declaring the abilities it needs — the pattern exists, for runners

`RunnerCapabilities` (`src/server/modules/task-runner/RunnerCapabilities.ts:1-16`) already does
exactly what question 5 describes, one layer over: a capability left false means the route is not
registered and the admin draws no control, "so no button answers 404". It is declared by the
provider rather than read off a runner, because routes are built before any `payload` exists, and
`assertTaskRunnerContract` checks a declared capability is really implemented. It is exported
(`src/index.ts:66`).

So question 5 is not "invent a mechanism" but "extend an existing one from runners to admin
components", and it only pays once a host writes a component.

## Codebase map

| Piece | Where | Note |
|---|---|---|
| The module type and the contexts | `src/server/modules/plugin-config/types.ts:29-66` | `ModuleContext` and `ComponentContext` are `@internal`; `TranslationModule`'s own doc says writing one "is not supported yet" |
| The chain contract | `src/server/modules/translation-run/TranslationRun.interface.ts:45-50` | `name`, `beforeTranslation?`, `afterSave?` |
| How a module failure is handled | `src/server/modules/translation-run/runChain.ts:18-31,50-70` | `callModule` → `swallowOrThrow`, logged with the module's name |
| Provenance as a module | `src/server/modules/provenance/Provenance.module.ts:38-70` | registers its own routes, collection and cleanup in `setup` |
| How provenance is switched on | `src/plugin.ts:98` (the flag), `:243-247` (the chain) | `configureProvenance` returns parts or nothing; its module is prepended to the host's list |
| The built-in modules a host already passes | `src/composition/modules/index.ts` | `documentTranslation`, `fieldTranslation` |
| The published entry | `src/index.ts` | 28 names; neither `TranslationModule` nor a `provenance()` factory is among them |
| The capability precedent | `src/server/modules/task-runner/RunnerCapabilities.ts` | declared by the provider, checked by `assertTaskRunnerContract` |
| The admin's side | `docs/plans/2026-11-13-admin-ui-1.0.research.md:37,125` | R8 and the state table |

**There is no `provenance()` factory to export.** The closest is `configureProvenance(provenance,
fingerprintOf)` (`src/server/modules/provenance/Provenance.wiring.ts:80`), which takes the
fingerprinter the plugin builds from the walk and the schema map — values a host does not hold. A
host-facing `provenance()` would be a new factory, not a re-export.

**Prior art:** none for this work. #198 (closed) extracted provenance into a module and is what
most of the seam's current shape comes from.

## External dependencies

None. Everything is inside this package.

## Size check

Under the scope below, one step. Under the issue's original scope it is two — the published surface
and the skippable-failure contract are independent, and the admin question has already left.

## Requirements

- R1 (in) Record whether the seam is opened now or deferred, with the demand evidence that decides
  it, so the question is not re-opened by reading the issue alone.
- R2 (in) The admin's behaviour when the staleness route is absent is out of this work and belongs
  to the 1.0 admin stream, which has already decided it.
- R3 (in) Correct the issue so it stops asserting that staleness routes register while provenance is
  off, and name the change that made that false.
- R4 (out) Exporting `TranslationModule`, the module contexts, or a `provenance()` factory from the
  package entry, while no consumer writes a module.
- R5 (out) Extending the capability declaration from runners to admin components.
- R6 (out) [inferred] Replacing the boolean `provenance` flag with a module-list entry — rests on:
  the flag's only caller passes a boolean or an object of settings today (`src/plugin.ts:98`), and
  moving it is a published-surface change whose sole benefit is uniformity with a module list no
  host writes.
- R7 (in) [inferred] Whether a module may declare itself skippable is recorded as its own question, separable from publishing the seam — rests on: it is the one half of the five that affects the plugin's own behaviour rather than its public face, since the provenance module is in the chain on every run with the flag on.

### Non-functional scan

- **Performance** — N/A. Nothing here runs per request.
- **Security / access control** — relevant if the seam opens: a host module receives `ModuleContext`
  with `access`, the schema map and the translation provider, and may add endpoints. Publishing it
  publishes that reach. Not relevant under the deferral.
- **Accessibility** — N/A.
- **i18n** — N/A.
- **Observability** — relevant: a module failure is logged with the module's name
  (`runChain.ts:29`). A host module makes that log line a host-facing contract.

## Acceptance Criteria (draft)

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | A reader of #202 can tell, without re-deriving it, that no caller passes a host module and that the capability has no user | the issue body names the three callers and what each passes; `grep -rn "modules:" apps/*/src` returns only the built-in factories |
| AC2 | R2 | #202 no longer carries the admin question, and points at the document that owns it | the issue body cites `2026-11-13-admin-ui-1.0.research.md` R8 |
| AC3 | R3 | #202 no longer claims the staleness routes register while provenance is off | the issue body says they do not, and names #198 |
| AC4 | R3 | **Negative** — the claim is false in the code, not only in prose | `bunx vitest run src/__tests__/plugin.test.ts -t "no staleness routes without provenance"` passes |
| AC5 | R7 | The skippable-failure question survives this research as its own item, not inside a deferred issue | it exists as a tracker item or a recorded line in a plan document, naming `ChainMember` and `runChain.ts:18-20` |

## Open Questions

1. **Is the seam opened now, or deferred like #203?** *[resolved]* — the evidence says no consumer
   exists and the issue's own premises have partly expired, but "the major ships a complete public
   story" is a legitimate reason to do it anyway. Matters because: the whole task either happens or
   does not, and publishing a type is the one decision that cannot be undone cheaply.
2. **If deferred, does #202 stay open at low priority, close, or split?** *[resolved]* — two of its
   five questions are answered, one has moved to the admin stream, and one (skippable failure) is
   independent of publishing anything. Matters because: left whole, the issue reads as four pieces
   of work when one and a half remain.
3. **Does a module declare itself skippable?** *[non-blocking]* — today every failure is treated as
   possibly transactional. A provenance failure arguably is not: it records what a run saw, and
   losing that record need not lose the translation. Matters because: without it, a provenance
   defect can fail a translation that would otherwise have succeeded.
4. **Does the boolean flag survive?** *[non-blocking]* — R6 says leave it; recorded because the
   issue asks and the answer should be visible rather than silent.
5. **Failure and error states, empty states, limits, permissions, concurrency** — surveyed, nothing
   found that this work introduces: it publishes types and edits an issue. The one real axis is
   permissions, under the non-functional scan above, and it only applies if the seam opens.

### Restate check

- *"The seam"* — the ability to write a `TranslationModule` outside this package and pass it to
  `translatorPlugin({ modules })`. The list parameter is public today; what is internal is the
  **type** of its elements and the contexts a module receives.
- *"Skippable"* — a module stating in advance that a failure of its own is not worth failing the
  run for. Not retry, not optional registration.
- *"Abilities"* — the existing `RunnerCapabilities` pattern: declared at config time because routes
  are built before `payload` exists, so a control that cannot work is never drawn.

## Risks & Constraints

- Publishing `TranslationModule` publishes `ModuleContext` with it, and that carries `access`, the
  schema map, the translation provider and the ability to add endpoints. The reach is wide for a
  first public contract.
- `provenance()` does not exist as a host-callable factory; `configureProvenance` needs a
  fingerprinter built from the walk and the schema map. Any export here is new API design, not a
  re-export.
- The admin question must not be answered twice. It is decided in the 1.0 admin research, and this
  work defers to it.
- #202 is labelled `major`. Leaving it open and unlabelled-for-release inside the epic makes the
  major look incomplete; closing or re-labelling it is part of whatever is decided.

## Consistency self-check

- No criterion contradicts an OUT requirement: AC1–AC4 are about recording and correcting, AC5 is
  about preserving a question. None of them exports anything.
- R6 and R7 are `[inferred]` and each says what it rests on.
- The coverage scan is in Open Questions 5 rather than omitted.

## Readiness

- Unresolved `[blocking]` questions: **0**.
- IN requirements with no acceptance criterion: **0**.

What is left is bookkeeping on the tracker plus one new item, and it needs no design.

## Decisions by the owner

- 2026-11-14 — decided by the owner: the module seam is not opened now. No caller passes a
  host-written module and no request for one exists, and publishing the module type would publish
  the context it carries — access, the schema map, the translation provider and the right to add
  endpoints. Same reasoning as #203 the day before.
- 2026-11-14 — decided by the owner: #202 is split rather than left whole. It loses the `major`
  label and drops to low priority; its body is corrected where it claims the staleness routes
  register while provenance is off, and the admin question is removed with a pointer to the
  document that owns it. Whether a module may declare itself skippable becomes its own item,
  because it is about the plugin's behaviour rather than its public face.

Next: sp-task
