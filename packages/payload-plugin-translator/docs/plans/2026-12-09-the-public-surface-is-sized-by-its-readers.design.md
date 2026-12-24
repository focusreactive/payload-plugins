## Architecture Design — the public surface is sized by its readers

### The ask (ground truth)

Before 1.0 leaves prerelease, every name the package publishes is checked against a consumer that
needs it. A name no consumer needs is removed. A consumer that cannot write its code from the
published names gets the missing ones. The names are split into entry points by who reads them,
and from then on a change to the published set is visible in review and checked by the build.

Why now: the package is at `1.0.0-next.23`. Removing or moving a name is a breaking change. Today it
costs a line in `docs/DEPRECATIONS.md`; after 1.0 it costs a major.

**Vectors:** contract + evolution (leading: contract).

- contract: the published names are the package's contract with every consumer; nothing checks the
  root entry point today. `a-barrel-publishes-only-what-is-taken.test.ts` treats both entry points as
  "wanted in full", because their consumers are outside the package.
- evolution: one flat root entry point grows with every feature; each new name is a permanent
  commitment added by one line that nobody has to approve.

### Requirements

- R1 (in) Every published name is needed by at least one consumer as defined below.
- R2 (in) Every consumer as defined below compiles from the published names alone, in object and
  class form.
- R3 (in) A reader configuring the plugin finds everything they need in one entry point, without the
  vocabulary for implementing a provider or a runner.
- R4 (in) Adding, removing or moving a published name fails a check until the change is written down
  next to that check.
- R5 (in) A consumer of a prerelease finds every moved and removed name, with its new import, in
  `docs/DEPRECATIONS.md`.
- R6 (out) The README text. It is out of date and is being rewritten separately; this work neither
  edits it nor relies on it. The scenarios (G1) are the source the rewrite can take its examples from.
- R7 (out) The admin component paths under `./client/*`. They are addressed by Payload's import map,
  not imported by people, and `the-client-surface-is-named.test.ts` already checks them.
- R8 (out) The behaviour behind any name. Only where a name is published changes.

### What the consumer is

The package rule says a name is published only when a consumer "cannot do their job without naming
it". Read literally, that rule removes almost every type: `Parameters<typeof withFieldTranslation>[1]`
always replaces `FieldTranslationConfig`. So the consumer is fixed instead of argued case by case:

**A consumer is one scenario per role the code defines, written in its natural form.** The roles are
read from the code, not from the README, which is out of date (it omits `fieldTextLimit` and
`capabilities`, both live options):

- the host: every field of `TranslatorPluginConfig` and every parameter of a published function,
  set once inline and once as a value declared in its own module (options per environment, one
  option object shared by many fields);
- the implementer: every published interface (`TranslationProvider`, `TaskRunnerProvider`)
  implemented as an object literal **and** as a class, since a class gets no contextual typing for
  its method parameters;
- the error handler: every published error class, narrowed from `unknown` with `instanceof`.

The list follows mechanically from the published config types, functions, interfaces and classes, so
a new option or interface brings its scenario with it. Indexed-access workarounds (`Parameters<…>`,
`ReturnType<…>`) do not count as natural form.

### Evidence

A first pass of fifteen scenarios was written as modules that import only by the package name and
type-checked against the current source. It was drawn from the README's sections, so it does not yet
cover every role above; the full list is build step 1. The findings below do not depend on that
pass's coverage: each removal rests on the published signatures, and the missing types on the
`TaskRunner` interface.

| Result | Names |
| --- | --- |
| Needed by some scenario | 48 of 53 |
| Needed by no scenario | `SystemPromptContext`, `ModelRequest`, `JsonSchemaObject`, `Requester`, `TranslationProvenanceRecord` (the first two are needed after all; see the correction below) |
| Mismatched | `FieldTranslationConfig` is `{ exclude?: boolean }`; `withFieldTranslation` takes `{ exclude: true }` for a field that is not text, textarea or rich text (`field-config.ts:53-58`), so a value declared with this type does not fit that call |
| Weakly needed | `NoContentError`, `UnparseableReplyError`, `KeySetMismatchError` (the `code` of `TranslationProviderError` carries the same information; only `TransportError` and `ProviderConfigurationError` add `cause`), `TranslatorChannel` (its values are visible through `TranslatorGate`) |
| Missing | A class implementing `TaskRunner` cannot type `enqueue`, `stop`, `run` or a `report` call: `AuthorisedWork`, `AuthorisedHandle`, `EnqueueAssignment`, `RunResult`, `RunRef` and `TaskEvent` are not published. The type-check fails with `Parameter 'tasks' implicitly has an 'any' type`. The JSDoc in `src/index.ts` that says naming `TaskRunnerContext` and `TaskRunner` is enough is wrong. |
| Undocumented | `TranslationProviderConfig.capabilities` and `OPENAI_CALL_BUDGET`. `askOpenAI` tells the host in its own error message to declare `capabilities.callBudget` (`askOpenAI.ts:96`), and the README never mentions either. Both are inputs for the README rewrite, not changes to the current file. |

Correction from the signature scan (G4): `SystemPromptContext` and `ModelRequest` are needed after
all. They are the parameter types of the published function types `SystemPromptBuilder` and
`AskModel`, and a host that writes `async function askMyService(request: ModelRequest)` instead of a
`const` annotated with `AskModel` gets no contextual typing. With either removed, G4 reports
`AskModel → ModelRequest` or `SystemPromptBuilder → SystemPromptContext`. They stay, in the root.

Why the other three are unneeded:

- `JsonSchemaObject` is passed on to the model without being read.
- `Requester` carries a brand, and its constructor is not published. A runner only passes it along
  inside `RequestScope`.
- `TranslationProvenanceRecord` appears in no published signature. A host that reads the provenance
  collection gets Payload's generated type, and it is not assignable to this one.

`apps/dev/src/lib/translator/devToggles.ts` names `TranslationProvider` and `TaskRunnerProvider` to
pick an implementation by environment. That is host code, not implementer code, and it decides D2.

### Decision points

- D1 [load-bearing] The consumer is defined as above, and the scenarios are kept as the check (axis: contract-shape · reversible)
- D2 [load-bearing] Three entry points split by reader: the root types the plugin's options, the subpaths carry what an implementer needs (axis: contract-shape · irreversible after 1.0)
- D3 [load-bearing] Three unneeded names and three duplicate error classes are removed (axis: contract-shape · irreversible after 1.0)
- D4 [load-bearing] The six missing runner types are published from `/runner` (axis: contract-shape · additive only after 1.0)
- D5 [minor] The published set of each entry point is listed in a test (axis: evolution · reversible)
- D6 [minor] Each name has one home; no name is published from two entry points (axis: contract-shape · reversible)
- D7 [load-bearing] Modules and components stay open to hosts, through a narrow context designed before 1.0 (axis: contract-shape · irreversible after 1.0)
- D8 [minor] Every right is required: the plugin's own rights always, a module's rights only when the module is listed; a right added later is required too and ships in a major (axis: contract-shape · irreversible after 1.0)
- D9 [minor] An empty `basePath` (`""` or `"/"`) is refused at startup (axis: contract-shape · irreversible after 1.0)
- D10 [minor] A failure's contract is its `code`; the error classes and `inlineMarksInstruction` leave the published set (axis: contract-shape · irreversible after 1.0)
- D11 [minor] The plugin records the queued work and binds the requester itself; a runner forwards, and `AuthorisedWork` exposes four readonly fields (axis: contract-shape · irreversible after 1.0)
- D12 [minor] `PayloadJobsRunnerOptions.jobsCollection` is removed (axis: contract-shape · irreversible after 1.0)

### The layout

`.` (root), 29 names:

- Values: `translatorPlugin`, `documentTranslation`, `fieldTranslation`, `translateDocumentControl`,
  `bulkTranslationDashboard`, `translationStatusColumn`, `withFieldTranslation`,
  `withAutoTranslate`, `createPayloadJobsRunner`, `createSyncRunner`, `createTranslationProvider`,
  `askOpenAI`, `OPENAI_CALL_BUDGET`.
- Types: `TranslatorPluginConfig`, `AutoTranslateConfig`,
  `PayloadJobsRunnerOptions`, `TranslatorAccess`, `TranslatorGate`, `TranslatorChannel`,
  `TranslationLifecycleCallbacks`, `TranslationTask`, `TranslationProvider`, `TaskRunnerProvider`,
  `ModelRequest`, `SystemPromptContext`,
  `TranslationProviderConfig`, `AskModel`, `SystemPromptBuilder`, `OpenAIClientShape`,
  `OpenAIParams`, `OpenAIStructuredOutput`.

`/provider`, 7 names (writing a `TranslationProvider` by hand; the error classes and
`inlineMarksInstruction` left with D10):

- Values: `encodeSegments`, `decodeSegments`, `canEncodeSegments`.
- Types: `TranslationInput`, `TranslationOutput`, `TranslationRequest`, `TranslationFailureCode`.

`/runner`, 10 names (writing a `TaskRunnerProvider`):

- Types: `TaskRunner`, `TaskRunnerContext`, `RunnerCapabilities`, `RequestScope`, `AuthorisedWork`,
  `AuthorisedHandle`, `EnqueueAssignment`, `RunResult`, `RunRef`, `TaskEvent`.

`/testing` is unchanged. Of the weak names, `TranslatorChannel` stays: a host helper that reads
`channel` outside a `TranslatorGate` names it, and its values are part of the access contract. The
three error classes go with D3.

### Requirement coverage

| R | Design element |
|---|---|
| R1 | The scenarios define "needed" (D1); the three names no scenario or signature needs and the three error classes that duplicate `code` are removed (D3). |
| R2 | The class-form scenarios fail today on `TaskRunner`; the six missing types are published (D4), and G1 keeps every scenario compiling. |
| R3 | The root holds exactly what the plugin's options and the Configuration factories are typed with (D2). |
| R4 | G2 lists each entry point's names in a test (D5); G3 keeps the barrel scan aware of the new entry points. |
| R5 | One `DEPRECATIONS.md` entry, build step 4. |
| R6 | out: the README is rewritten separately; the scenarios are its source of examples. |
| R7 | out: `./client/*` keys are untouched. |
| R8 | out: every change is a re-export; no implementation file changes but `server/modules/task-runner/index.ts`. |

### Decisions (ADRs)

#### D1. The consumer is one scenario per role the code defines, and the scenarios are kept as the check

- **Context:**
  - The package rule ("cannot do their job without naming it") has no fixed reader, so two people
    applying it to `FieldTranslationConfig` reach opposite answers.
  - The README is out of date and is being rewritten, so it cannot define the reader.
- **Options considered:**
  - The literal rule: every name replaceable by an indexed-access type is removed.
  - Usage in this repository's apps: they use about 20 names, and they are not every consumer.
  - The README's sections: they miss live options and change with the rewrite.
  - One scenario per role read from the published config types, functions, interfaces and classes.
- **Decision:** one scenario per role read from the code, in natural form, written as modules and kept
  in the repository as G1.
- **Consequences:**
  - A new option, function, interface or error class brings a new scenario, and the scenario decides
    which names it needs.
  - The rewritten README can take its examples from the scenarios, which compile.
- **Reversible:** yes — the scenarios are test files.
- **Guarded by:** G1.

#### D2. Three entry points split by reader

- **Context:**
  - The root lists 53 names for four readers: the host configuring the plugin, the author of a
    provider, the author of a runner, and the user of the OpenAI adapter.
  - `/testing` already shows the package can carry a subpath entry point.
  - The host names `TranslationProvider` and `TaskRunnerProvider` itself (`devToggles.ts`).
- **Options considered:**
  - One root entry point, trimmed: it leaves 48 names in one list, and the next feature adds to it.
  - The two interfaces in their subpaths: a host would import from an implementer's entry point.
  - Errors in the root: `onFailed` gets `unknown`, so narrowing it is one import from either path.
  - Root for configuration, `/provider` and `/runner` for implementation.
- **Decision:** the last. The placing rule, checkable without judgement: a name is in the root when
  a field of `TranslatorPluginConfig`, or a function whose result is a value of such a field, is typed with it; a name
  is in a subpath when only an implementation of `TranslationProvider` or `TaskRunnerProvider`
  needs it.
- **Consequences:**
  - Writing a provider by hand means imports from the root (`TranslationProvider`) and from
    `/provider`.
  - Two `exports` keys are added; the build already emits every file under `dist`.
- **Reversible:** yes until 1.0 is released; after that a move is a major.
- **Guarded by:** G2.

#### D3. Three unneeded names and three duplicate error classes are removed

- **Context:**
  - The evidence above: `JsonSchemaObject`, `Requester` and `TranslationProvenanceRecord` appear in no
    signature an outsider writes. `ModelRequest` and `SystemPromptContext` were on this list until
    G4 showed a published function type needs each.
  - `NoContentError`, `UnparseableReplyError` and `KeySetMismatchError` add nothing to
    `TranslationProviderError` but a class for a `code` it already carries; only `TransportError` and
    `ProviderConfigurationError` add `cause`. The classes stay inside the package, where they are
    thrown; only their export goes.
- **Options considered:**
  - Keep them as harmless: each is a commitment, so renaming `JsonSchemaObject` would become breaking.
  - Deprecate first: unnecessary in prerelease, where `DEPRECATIONS.md` already records removals.
  - Remove them now.
- **Decision:** remove them now, with `FieldTranslationConfig` (see Open questions), in one
  `DEPRECATIONS.md` entry.
- **Consequences:** a prerelease user who imported one of them replaces it with the published type it
  is reachable through (`ModelRequest["responseSchema"]` for `JsonSchemaObject`), with Payload's generated
  type for `TranslationProvenanceRecord`, or with `error instanceof TranslationProviderError &&
  error.code === "no-content"` for a removed error class.
- **Reversible:** yes until 1.0; adding a name back later is never breaking.
- **Guarded by:** G2.

#### D4. The six missing runner types are published from `/runner`

- **Context:**
  - `TaskRunner`'s methods take `AuthorisedWork[]` and `AuthorisedHandle[]` and return
    `EnqueueAssignment[]` and `RunResult`; `TaskRunnerContext.report` takes `RunRef` and `TaskEvent`.
  - The brands on `AuthorisedWork` and `AuthorisedHandle` guarantee that a runner only receives work
    the access check admitted.
- **Options considered:**
  - Leave the class form to `Parameters<TaskRunner["enqueue"]>[0]`: it breaks the promise of class support.
  - Change `TaskRunner` to take unbranded types: that drops the guarantee.
  - Publish the six types.
- **Decision:** publish the six types. A runner receives the branded values and never creates them,
  and the functions that brand them stay unpublished, so the guarantee holds.
- **Consequences:** the six shapes become contract; changing one after 1.0 is breaking.
- **Reversible:** yes until 1.0; after it the six shapes change only by a major.
- **Guarded by:** G1's class-form runner scenario.

#### D7. Modules and components stay open, through a narrow context designed before 1.0

- **Context:**
  - The plugin treats every module and component alike (`plugin.ts:324-325`), and provenance is
    itself a module in the chain (`plugin.ts:288`), so the JSDoc "writing your own is not supported
    yet" (`server/modules/plugin-config/types.ts`) is false.
  - Today a hand-written module receives the whole internal `ConfigTimeContext`: `LanguageTable`,
    the schema map, store factories, `access`, and raw Payload `Endpoint[]` that skip the access
    check. None of these types is published.
  - These contracts changed in 12 commits between 2026-09 and 2026-12; the latest
    (2026-12-05) changed `access` in that context.
- **Options considered:**
  - Close by a fixed list of names (`modules: ["document", "field"]`); opening later is additive.
  - Close by a brand only the factories set; rejected as a half-measure that still looks like an extension point.
  - Open as it is; every later change to the internal context becomes a major.
  - Open through a narrow context designed now.
- **Decision:** open through a narrow context, decided by the owner. `TranslationModule` and
  `TranslationComponent` are published with a context of their own: read-only settings, a route
  registered only behind a named access right, an admin slot. Hooks are optional, and the data they
  receive are published types that only gain fields. The built-in modules and components are
  rewritten on that context, which proves it suffices.
- **Consequences:**
  - The context is implemented by the plugin and only called by modules, so a method added to it
    breaks nobody; a hook added to `TranslationModule` must be optional.
  - The design is a task of its own before 1.0; the layout (build step 3) waits for it, since it
    decides which context types the root publishes.
  - The false JSDoc goes with that task.
- **Reversible:** no after 1.0; until then the context can still be narrowed.
- **Guarded by:** G4, once `TranslationModule` and `TranslationComponent` are published; and the
  built-in modules compiling against the public context alone.

#### Minor decisions

- D8 — Decided by the owner. No right has a default and none is optional. `translate` is asked on
  every route, so it stays a plugin right; `translateInBulk`, `publish` and `manageJobs` are asked
  only by `documentTranslation`'s routes, so they become that module's rights. Proposed shape, to be
  settled in D7's design: a module's rights are a required parameter of its factory
  (`documentTranslation({ access: { translateInBulk, publish, manageJobs } })`), so "required only
  when listed" is enforced by the compiler and needs no startup check. A right added to the plugin
  or to a module later is a breaking change, released as a major. Auto-translate asks `translate`
  on the save (behaviour defects document, item 1).
- D10 — Decided by the owner (group 5). A built-in provider's error reaches `onFailed` rewrapped in
  an unpublished class, so `instanceof` on the published classes is unreliable and only `code`
  holds. `TranslationProviderError`, `TransportError` and `ProviderConfigurationError` leave the
  published set with the three already removed; a hand-written provider throws any `Error`, or one
  carrying a `code` from `TranslationFailureCode`, whose JSDoc states each code's effect.
  `inlineMarksInstruction` leaves too: it names sections of the unpublished wire format (group 3).
- D11 — Decided by the owner (group 4). Today a runner rebuilds the queued work, with optional
  `lists` and `filters`, and forwards the `scope` that alone records the run's owner. The plugin
  records both itself instead, so a runner cannot widen a run or orphan it. `AuthorisedWork`
  exposes `collectionSlug`, `collectionId`, `sourceLng`, `targetLng`, readonly; `ListPolicy` and
  `TranslationFilter` leave the contract; `EnqueueAssignment` narrows to `{ work, handle }`. Accepted
  with it: `RunnerCapabilities` fields become optional (absent means no), `assertTaskRunnerContract`
  takes the provider, and the handle granularity is stated.
- D12 — Decided by the owner (group 4). Payload hard-codes `payload-jobs`; any other value breaks
  stop, run and reclaim.
- Accepted without objection (groups 3 and 5): one spelling `sourceLng`/`targetLng`;
  `OPENAI_CALL_BUDGET.json_object` passes its own honesty suite, with a test over both entries;
  `TranslationTask.handle` becomes required; the false JSDoc listed under groups 3–5 is corrected.
- D9 — Decided by the owner. An empty base path mounts the routes at `/api/<route>`, where Payload
  serves collections, and a host route there wins silently. Refusing a value that used to be accepted
  is breaking after 1.0, so it is refused now.

- D5 — The test reads each entry point through the compiler and compares its sorted names, values
  and types separately, with a list written in the test.
- D6 — One home per name. A name published from two entry points has two import lines in the wild,
  and moving it later breaks one of them.

### Guards

- G1 — **The scenarios compile.** The scenario modules move into
  `src/__tests__/public-surface/`, import only by the package name, and are type-checked by
  `check-types`. `tsconfig.check.json` resolves the package name and its subpaths to the source entry
  points through `paths`, so no build is needed first. Each module stays under the file-size
  ceilings.
- G2 — **The published set is listed** (D5).
- G4 — **An implementer can name every type.**
  `src/__tests__/public-surface/an-implementer-can-name-every-type.test.ts` reads every published
  interface, object type and function type through the compiler, and fails on any type our package
  declares that appears in a parameter or return position of a method, of a function-typed property,
  or of the function type itself, and is not published. Written; today it reports exactly the seven
  `TaskRunner` and `TaskRunnerContext` holes of D4.
- G3 — `a-barrel-publishes-only-what-is-taken.test.ts` adds `src/provider/index.ts` and
  `src/runner/index.ts` to its entry points.

### How it lands on the system

**Add:**

- `src/provider/index.ts` and `src/runner/index.ts`, the way `src/testing/index.ts` already is.
- `exports["./provider"]` and `exports["./runner"]` in `package.json`.
  `the-client-surface-is-named.test.ts` reads only `./client` keys and is unaffected.
- The six runner types re-exported through `server/modules/task-runner/index.ts`.

**Touch:**

- `src/index.ts`: down to the root list; the wrong JSDoc about `TaskRunner` goes with the move.
- `apps/dev`: `fakeAsk.ts` (`encodeSegments`, `decodeSegments` → `/provider`) and
  `bootTestPayload.ts` (`TranslationRequest` → `/provider`). `devToggles.ts` imports only root names.
- `docs/DEPRECATIONS.md`: one entry listing every moved and removed name with its new import.

### Build sequence

1. G4, G1 and G2, all written against the target layout and all red for the layout's reasons only: G4 on the seven D4 holes, G1 on the missing `/provider` and `/runner` entry points (the host-config scenario, which sets all fifteen config fields, already compiles), G2 on exactly the moved and removed names. covers: R1, R2, R4
2. The manual review, one group per session, findings recorded in this document; D2–D4 revised where a finding requires it; the narrow module and component context of D7 designed as its own task. covers: R1, R2
3. Subpath entry points and `exports` keys; `src/index.ts` trimmed; eleven names removed (D3, D10); the plugin records the queued work and the requester (D11) and the six runner types are published narrowed; `jobsCollection` removed (D12); the accepted renames and JSDoc corrections; G1, G2 and G4 pass. covers: R1, R2, R3
4. G3; `apps/dev` imports; `check-types`, `lint`, `test` and the package build pass. covers: R3, R4
5. The `DEPRECATIONS.md` entry. covers: R5

### Manual review

The guards find names that are missing, unneeded or mismatched. They cannot judge what a name
commits the package to, or whether its tests hold what it promises. That is a reading, done once per
group below, each in its own session, with the same questions so the groups compare.

Questions for every published name:

1. What it promises: its type and its documentation.
2. Where it leads: the code path behind it, to the behaviour.
3. How it fails, and how the failure reaches the consumer.
4. What can change after 1.0 without breaking a consumer: an added field, an added union member, a
   narrowed parameter.
5. Which tests pin it, and whether through the published import or an internal path.
6. Which other names it interacts with.

Groups:

1. Plugin config: `TranslatorPluginConfig` and every field, the modules and components,
   `withFieldTranslation`, `withAutoTranslate`.
2. Access: `TranslatorAccess`, `TranslatorGate`, `TranslatorChannel`.
3. Provider: `createTranslationProvider`, `askOpenAI` and its types, `OPENAI_CALL_BUDGET`,
   everything in `/provider`.
4. Runners: the two built-in runners, `TaskRunnerProvider`, everything in `/runner`.
5. Lifecycle and errors: `TranslationLifecycleCallbacks`, `TranslationTask`, the error classes.

Combinations are reviewed where one name reads or constrains another in the code, not as a product
of every field. Known pairs to start from:

- `withAutoTranslate` with `autoRun: false`: work is queued and nothing runs it.
- `provenance` with `runs`: two collections, one migration.
- The `publish` right with a collection's drafts.
- `capabilities.callBudget`, `structuredOutput` and `fieldTextLimit`: three limits on size.

Known item for group 4: publishing `TaskEvent` (D4) fixes its five states, because a runner that
switches over them exhaustively stops compiling when a state is added.

The layout (build step 2) waits for the review, since a finding there can change D2–D4.

#### Group 1 — plugin config (reviewed 2026-12-09)

Findings that change the published contract, and so belong to this work:

- **Modules and components are open by accident.** A host object literal compiles and runs, and it
  receives the whole internal context. Decided in D7: open on purpose, through a narrow context.
- **`basePath: ""` and `"/"` are accepted** (`normalizePath` returns `""`), mounting the routes at
  `/api/enqueue`. Proposed: refuse an empty base path. Narrowing a value is breaking after 1.0.
- **The JSDoc examples of `translatorPlugin` (`plugin.ts:233-249`) and `withAutoTranslate`
  (`auto-translate-config.ts:35-40`) do not compile**: they omit the required `modules`,
  `components` and `access`. With the README out of date, these are what an editor shows.

Behaviour defects found on the way. They are outside R8 and need their own fixes:

1. `fieldTextLimit` ignores the provider's `callBudget`. The per-field route sends one call
   (`translate-field/handler.ts:122`, `mode: "single"`), and a single call reads no budget
   (`Translation.stage.ts:72-75`). Defaults disagree: 24 000 characters (`settings.ts:67`) against
   `OPENAI_CALL_BUDGET`'s 22 000, and `maxEntries` is never checked on this route.
2. A component listed without `documentTranslation()` renders and shows nothing
   (`TranslationStatusCell.tsx:45` returns `null` on a failed read); nothing refuses at startup.
3. A host route on the plugin's path wins silently (`PluginConfigBuilder.ts:201`), while the admin
   is still told the plugin's route exists (`plugin.ts:337`).
4. `withAutoTranslate` with `autoRun: false` queues work no part of the plugin runs; nothing warns.
   A warning needs a runner capability "drives its own queue" (group 4).
5. `embeds` resolve a slug only for rich text; collection `blocks` fields are projected against
   config blocks only (`plugin.ts:278` against `:281`), so one slug can mean two things.
6. Auto-translate publishes without asking the `publish` right; the panel never sends
   `publish_on_translation`, so the right gates API callers only.
7. `AutoTranslateConfig` accepts `targets: []` (a hook that never queues) and an unvalidated
   `debounceMs` (negative or `NaN` means immediate).
8. A second default for concurrency: `translateDocument.ts:49` reads `?? 1`, settings say 4.
9. `withFieldTranslation` accepts a text field that is not localized; the control renders and the
   route answers `not-localized`.
10. `maxDocumentsPerRequest` also caps a named cancel; a cancel with select-all is uncapped.

#### Group 2 — access (reviewed 2026-12-09)

Findings that change the published contract:

- **A right added after 1.0 breaks every host.** `TranslatorAccess` is a closed
  `Record<TranslatorCapability, TranslatorGate>` (`types/TranslatorAccess.types.ts:46`), and the
  plugin refuses to start when any right is unanswered (`plugin.ts:143`). D7 needs a module's route
  to stand behind a named right, and the route check is keyed by an internal action table, not by a
  right (`withAccessCheck.ts:8-11`, `capabilities.ts:23`). Proposed: the four 1.0 rights stay
  required; any right added later is optional and refuses when unanswered (fails closed, not
  breaking); the boot check requires only the 1.0 set; D7's context registers a route by
  `keyof TranslatorAccess`. Owner decision: irreversible after 1.0.
- **The contract does not say when a right is asked.** Rights are asked when the request is made,
  not when queued work runs: a user who loses `publish` still publishes what they queued
  (`translateDocument.ts:68`), and a `manageJobs` holder can start someone else's publishing run
  without holding `publish`. Proposed: one line in the `TranslatorAccess` JSDoc.
- **`channel === "session"` does not mean "from the panel".** Payload's one `local-jwt` strategy
  serves every auth collection, so a signed-in site customer is `session` too. Proposed: the
  `TranslatorChannel` JSDoc says so and tells the host to combine it with a collection or role check.
- **`mcp` never reaches the plugin's routes**: Payload excludes MCP keys from REST authentication.
  The value is a promise nothing exercises; keep it, or drop it before 1.0.
- **Panel checks hand gates a partial request typed as `PayloadRequest`** (`askFromThePanel.ts:22-26`):
  a gate reading `req.locale` or `req.context` throws and the button silently disappears. Proposed:
  say so in the `TranslatorGate` JSDoc, or build a full local request.

Behaviour defects, outside R8:

1. Auto-translate asks no right at all, not only `publish` (`AutoTranslateEnqueue.hook.ts:101`).
   The reason in `authorised.ts:31-35` does not hold: a gate cannot throw out
   (`holdsCapability.ts:22-25`), and the worker asks Payload's `update` rule, never a right. A user
   refused `translate`, or a save by API key under session-only gates, spends provider budget on
   every save. This widens group 1's item 6.
2. Cancel with `select_all` returns ids of documents the caller cannot read: live runs are found
   without a reader filter (`RunRecord.store.ts:158-160`) and refusals go back whole
   (`cancel/handler.ts:103`), against plugin-security rule 5. A test pins the current behaviour
   (`cancel/__tests__/handler.access.test.ts:145`).
3. A redirect or `notFound` thrown by a gate becomes a 500 on REST routes; the pass-through works
   only in the panel checks. A throwing gate is logged with `console.error`, not `payload.logger`.
4. Run ownership compares `requester.collection === user.collection` exactly
   (`authorisedHandles.ts:17`) while `identityOf` fills a missing collection (`identityOf.ts:44-45`),
   so a custom-strategy user cannot run or cancel their own run without `manageJobs`.
5. The guard package maps an unknown strategy to `session` (`payload-plugin-guard/src/principal.ts:27`),
   the translator to `other` (`channelOf.ts:16`): one request, two answers. Out of this package.

Tests: every route asks its right and is tested at unit level. No test covers the field control or
the status column asking a right (neither does), auto-translate asking one, or a real `api-key`,
`mcp` or `other` channel end to end: integration always fakes `local-jwt` with all-true gates.

#### Group 3 — provider (reviewed 2026-12-09)

Contract findings:

- `SystemPromptContext` spells `sourceLang`/`targetLang` (`buildSystemPrompt.ts:11-12`),
  `TranslationRequest` `sourceLng`/`targetLng` (`TranslationProvider.interface.ts:99-100`).
  Proposed: one spelling, `sourceLng`/`targetLng`.
- `OPENAI_CALL_BUDGET.json_object` declares 100 000 entries against 22 000 characters
  (`OpenAICallBudget.ts:33`), and fails `assertCallBudgetIsHonest`, which requires entries ≤
  characters (`testing/CallBudget.invariants.ts:58-62`) and which its own JSDoc tells hosts to run.
  No test runs the suite against either published budget. Proposed: `maxEntries` ≤ `maxCharacters`,
  and a test that runs the suite against both entries.
- `inlineMarksInstruction` names the `"marked"` and `"plain"` sections of the unpublished wire format
  (`inlineMarks.ts:13-16`), which a hand-written provider never sees. Proposed: keep it off the
  published set.
- `ModelRequest.userContent` is documented "send it as it is", but carries no languages, so the
  repo's own `apps/dev` `fakeAsk.ts` parses it and scrapes the target language from the prompt.
  Proposed: document it as opaque; adding `sourceLng`, `targetLng` and `document` later is additive.
- `OpenAIParams` is documented as "the request body minus what askOpenAI fills in" but types only
  `model` and four sampling fields (`OpenAI.shapes.ts:23-30`), so `reasoning_effort` or
  `max_completion_tokens` do not compile though the runtime spreads them. Proposed: reword the JSDoc
  now; add fields later, which is additive.
- `TranslationFailureCode` carries meanings nothing states: `key-set-mismatch` keeps that call's
  values in the source language and the run goes on (`runCalls.ts:29-31`); every other code fails
  the run. Proposed: one line per code in its JSDoc.
- False or stale JSDoc: the `TranslationProvider` rewrap rule (`TranslationProvider.interface.ts:105-106`),
  `ProviderConfigurationError` ("an optional SDK that is not installed"), and the `translatorPlugin`
  example, which declares no call budget.

#### Group 4 — runners (reviewed 2026-12-09)

Contract findings:

- **A third-party runner can silently widen a run.** It rebuilds the queued work by hand, and
  `lists` and `filters` are optional (`types.ts:94`), so a runner that drops them compiles and the run
  translates the whole document. `AuthorisedWork = TaskInput & …` (`authorised.ts:10`) also drags the
  internal `ListPolicy` and the zod-inferred `TranslationFilter` into the contract, although the
  handler reads the work back from the run record. Proposed: the plugin records the queued work
  itself, so the runner forwards nothing it has to rebuild; `AuthorisedWork` exposes only readonly
  `collectionSlug`, `collectionId`, `sourceLng`, `targetLng`.
- **Run ownership is recorded only from the `scope` a runner forwards** (`recordThenNotify.ts:67`),
  while the JSDoc says scope only joins a transaction. A runner that drops it records a run nobody
  owns: its requester cannot cancel it without `manageJobs`, and nobody can run it now. Proposed: the
  plugin binds the requester itself.
- **`PayloadJobsRunnerOptions.jobsCollection` cannot work**: Payload hard-codes `payload-jobs`
  (`payload/dist/queues/config/collection.js:4`), while stop, run and reclaim read the option
  (`PayloadJobsTaskRunner.ts:163,196,214`). Proposed: remove it.
- **`RunnerCapabilities` is two required booleans**: the capability group 1 needs ("drives its own
  queue") would break every runner. Proposed: optional fields, absent meaning no.
- `assertTaskRunnerContract` takes capabilities apart from the provider, so a test can claim what the
  provider does not declare. Proposed: take the provider.
- Handle granularity is stated one way ("one handle covers a document's whole locale list") and
  implemented both ways (the sync runner mints one per locale). `EnqueueAssignment` repeats four
  fields the plugin knows. Proposed: state the granularity, narrow it to `{ work, handle }`.
- `TaskEvent` and `RunResult` are produced by runners and consumed only by the plugin, so a new state
  or code is safe for runners; the "known item" about exhaustive switches above is overstated.
  Proposed: document "forward, never switch".

#### Group 5 — lifecycle and errors (reviewed 2026-12-09)

Contract findings:

- **A built-in provider's error never reaches `onFailed` as a published class.** An error with a
  failure code is rewrapped in the unpublished `TranslationFailed`, which extends `TranslatorError`,
  not `TranslationProviderError` (`Translation.stage.ts:33`, `TranslationFailed.ts:25`); the original
  sits on `cause`. A host provider's plain `Error` is wrapped the other way, into `TransportError`, and
  one `ProviderConfigurationError` passes through because its message carries a marker. Only `code` is
  reliable. Proposed: the contract is `code`, and the error classes leave the published set; a
  hand-written provider throws any `Error`, or one carrying a `code` from `TranslationFailureCode`.
- `onFailed`'s `error` also carries plugin and Payload failures, none published. Proposed: keep
  `unknown`; document "a provider failure carries `code`; anything else is a plugin or Payload failure".
- `onCompleted` fires for a partial or empty result. Proposed: document it; an optional outcome field
  on `TranslationTask` later is additive.
- "onQueued, then one of four endings" is not guaranteed (a queue failure on Payload Jobs reports
  `queued` and no ending; a pruned row fires nothing). Callbacks fire before the caller's transaction
  commits, in the request or in a job worker depending on the runner, and a slow callback blocks the
  run. The `onCancelled` JSDoc says the record is deleted; it is settled. Proposed: document all of it.
- `TranslationTask.handle` is optional, though every callback receives one. Proposed: required.

#### Group 1 tests

Tests: every config field has a test that asserts behaviour, except `providerCallConcurrency`
(validation only) and "a component without its module" (none). No test covers `targets: []`, an
invalid `debounceMs`, `autoRun: false` with auto-translate, `basePath: ""`, or `fieldTextLimit`
against `callBudget`.

### Open questions

None. `FieldTranslationConfig` is removed from the published set: no published parameter is typed
with it, and the one it is presented for, `withFieldTranslation`'s, rejects it for any field that is
not text (Evidence, "Mismatched"). A host writes `{ exclude: true }` in the call. Reversible until
1.0, since adding a name is never breaking.

Resolved by the owner on 2026-12-09:

- `NoContentError`, `UnparseableReplyError` and `KeySetMismatchError` are removed (D3).
- `TranslatorChannel` stays in the root.
- The entry points are `/provider` and `/runner`, singular like `/testing`.
