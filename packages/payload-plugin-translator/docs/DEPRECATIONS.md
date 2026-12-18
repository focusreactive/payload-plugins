# Deprecations Ledger

Living registry of deprecated functionality in `@focus-reactive/payload-plugin-translator`. This is
the single source of truth — code annotations link here by anchor instead of duplicating history.

## How this works

- **Keyed by date + PR, not version.** Versions are assigned by semantic-release at merge time, so
  the exact "deprecated in" version is unknown while the code is being written. We record the date
  and PR; the removal target is expressed as **next major**, never a guessed number.
- **Code annotation convention.** Every deprecated symbol carries a JSDoc `@deprecated` tag, a
  replacement, and a link to its entry here:

  ```ts
  /**
   * @deprecated Use `translatorPlugin` instead. Remove in next major.
   * See docs/DEPRECATIONS.md#translate-collection-plugin-class
   */
  ```

- **Removal policy.** Deprecations ship as `feat:` (minor). Removals land in the next major, grouped
  rather than drip-fed — each one in the step of the major that rewrites its area.
- **How a removal is committed.** An ordinary `feat(scope): …` header plus a `BREAKING CHANGE:`
  footer in the body. **Never a `!` in the header.** `.releaserc.json` sets no `preset`, so the
  `angular` one is used, and its header pattern has no place for `!` — such a header fails to parse
  and the commit may not be read as a release at all. The footer is what the preset's
  `noteKeywords` reads, and it is the only thing that produces a major. Same reasoning as
  [runner-create-takes-the-context](#runner-create-takes-the-context).

## Status legend

- `live` — annotated and in use as a fallback / alias; safe to remove in the next major.
- `planned` — agreed to deprecate, not yet annotated in code.
- `removed` — gone from the code. The entry stays, because it is what tells an upgrading host
  what used to be there and what replaced it; the `Removed:` line says when.
- `added` — new surface in this major, recorded so an upgrading host can find it.
- `changed` — surface that keeps its name but changes its shape or behaviour in this major.

---

## Entries

### jobs-input-collection-field

- **What:** the `collection` field (Payload `relationship`) in the translate task `inputSchema`.
- **Status:** removed
- **Deprecated:** 2026-06-05 / PR #18 (shipped in 0.3.0)
- **Removed:** 2026-11-17 / PR #254
- **Replacement:** flat text reference — `collection_slug` + `collection_id`. That reference itself
  gave way to a pointer when the plugin began keeping its own run record: a job row now carries
  only `handle` and `locales`.
- ~~**What removal takes with it:** the flag is also the only way to turn the behaviour off, so an
  install that adopted it to guard against a misbehaving provider has no code-level guard after the
  next major — pinning the previous major is the only remaining step-back. Say so before an install
  relies on the flag as a safety valve.~~
- ~~**What turning it back off does not undo:** it stops future translations from splitting wrappers;
  documents already translated under it stay split. The one-way door is the first translated
  document, not the flag.~~
- **Struck above, 2026-11-17:** both paragraphs describe a flag that turns a behaviour off and
  translations that split wrappers — the container-mode deprecation, not this relationship field,
  which no flag ever governed. They were never true of this entry. Kept struck rather than deleted
  so a reader who acted on them can see what happened.
- **What removal takes with it:** nothing a host configures. The field stopped being written when
  the job row became a pointer, and what went now is the last code that could still *read* it.
- **Why:** the relationship field validates the stored value's type against the target collection's
  ID type, so a string id for a number-id collection silently fails validation and the job hangs in
  `processing`. Flat text fields make the job input ID-agnostic. See
  [jobs ID-agnostic migration](./plans/2026-06-05-jobs-id-agnostic-migration.md).
- **Migration:** expand/contract. New jobs write text fields; the relationship field stays as a
  read-only fallback (`required: false`, `admin.readOnly: true`) so jobs queued before the change
  remain readable. Removed (along with the fallback read path) in the next major.
- **Where the fallback lived:** one folder,
  `src/server/modules/task-runner/payload-jobs-runner/legacy/`, reached from two call sites — the
  boot backfill and the workflow handler. A job carrying any pre-2.0 shape was **adopted** on first
  encounter: its rows were written into `translator-runs` from what the old row said, its input was
  replaced by the pointer a job carries now, and nothing downstream learned the old shape existed.
  That folder, both call sites and the `withoutAHandle()` query are gone.
- **What a host must do:** let the queue drain before upgrading to 2.0. A job queued on an earlier
  version and still unfinished will not run; the workflow handler logs it against its job id and
  skips it rather than completing it silently.
- **Code refs:** none — `PayloadJob.input` is now typed as the pointer
  (`payload-jobs-runner/store/types.ts`), and `pointerOf` is the one place a row is read.

### jobs-per-locale-task-shape

- **What:** jobs queued as a bare task (`taskSlug: 'translate_document'`, one `target_lng` in the
  input) rather than as the locale-walking workflow.
- **Status:** removed
- **Deprecated:** 2026-09-04 / PR #133
- **Removed:** 2026-11-17 / PR #254
- **Replacement:** one workflow job per document (`workflowSlug: 'translate_document_locales'`),
  whose input is the run's `handle` and the `locales` it walks.
- **Why:** a job per locale meant Payload ran a document's locales through `Promise.all`, and every
  write it makes is a whole-document version snapshot — so the second locale's snapshot dropped the
  first's work. See [locale workflow](./plans/2026-09-04-locale-workflow.task.md).
- **Migration:** expand/contract. Nothing has written the task shape since 2.0, and a row queued
  before the upgrade used to be adopted rather than read in parallel — see the entry above.
- **What went with it:** the adoption folder (shared with the entry above), and the `taskSlug` half
  of `ownJobs()`. Payload gives a row either a `workflowSlug` or a `taskSlug` and never both, and
  tasks run inside a workflow get no row of their own, so that half could only ever match a
  standalone task job — which this plugin last queued before 2.0.
- **What a host must do:** as above, let the queue drain before upgrading. A standalone task row
  left behind is no longer claimed by `stop`, `run` or the stale-job sweep; if Payload runs one, the
  per-locale path reports it as a run it cannot find rather than translating anything.
- **Code refs:** none.

### the-runner-only-accepts-work

- **What:** `TaskRunner.assignmentsOf` and `TaskRunner.findByCollection`, with `TaskFilter` and
  `toTaskFilter`; `TaskRunner.cancel` and `TaskRunner.run` as required members;
  `createSyncRunner`'s `maxSize` / `ttlMs` options and the `SyncRunnerOptions` type.
- **Status:** removed
- **Deprecated:** not annotated — agreed and removed in one step, because the replacement had to
  exist first.
- **Removed:** 2026-10-27
- **Replacement:** nothing on the runner. The plugin keeps its own record of every run
  (`translator-runs`) and answers from it: which runs a document has, which document a handle names,
  and what each locale is doing. `cancel` becomes the optional `stop`; `run` becomes optional; a
  provider declares which of the two it has through the required `capabilities: RunnerCapabilities`.
- **Why:** every fact the plugin needed about a run lived in the runner, so each new need became a
  new port member and a new demand on every runner author — `assignmentsOf` arrived that way. Status
  also could not survive Payload's own `deleteJobOnComplete: true`, because the job row was the
  record. See [the plugin keeps its own record](./plans/2026-10-26-the-plugin-keeps-its-own-record.design.md).
- **Migration:** implement `enqueue` and declare `capabilities`. A runner that can stop work renames
  `cancel` to `stop` and declares `stop: true`; one that can process a queued job on demand keeps
  `run` and declares `run: true`. Delete `assignmentsOf` and `findByCollection` — nothing calls
  them. `assertTaskRunnerContract` now takes the declared capabilities as its third argument and
  asserts that what a provider declares, its runner implements.
- **What removal takes with it:** a route whose capability is absent is **not registered**, so a
  host's own client calling `/translate/cancel` against an enqueue-only runner gets a 404 rather
  than a 501. The plugin's own admin draws no control for it.
- **Code refs:**
  - `src/server/modules/task-runner/TaskRunner.interface.ts`
  - `src/server/modules/task-runner/RunnerCapabilities.ts`
  - `src/server/features/createTranslationRoutes.ts` (registration by capability)
  - `src/testing/TaskRunner.invariants.ts`

- **Since 2026-12-09:** `RunnerCapabilities` is `{ stop?, run? }` and absent means no, and
  `assertTaskRunnerContract` takes the provider as its third argument, not the capabilities. See
  [the-runner-takes-authorised-work](#the-runner-takes-authorised-work).

### translate-positional-languages

- **What:** `TranslationProvider.translate(input, sourceLng, targetLng, options?)` — the two language
  codes as adjacent positional strings, with everything else in a trailing optional bag.
- **Status:** removed
- **Deprecated:** not annotated — agreed 2026-10-15 while implementing #109.
- **Removed:** 2026-10-29, with the port's signature (step 2 of
  `plans/2026-10-28-the-provider-port.design.md`). The entry was not updated at the time; the code
  had already gone.
- **Replacement:** `translate(input, request)`, one object carrying both language codes and the
  document. It is not optional, so the document is required outright — under the old signature it
  was required inside an optional parameter, which was as close to the truth as that shape allowed.
- **Why:** two adjacent parameters of the same type can be swapped silently, and no test catches it.
  The trailing bag then forced a second mistake: `collection` and `documentId` arrived as *options*
  beside `inlineMarks`, mixing what is being translated with how. #109 fixed the second half by
  grouping them as `document: DocumentRef`; the first half cannot be fixed without breaking the
  signature.
- **Migration:** mechanical, and narrower than it looks. The path the README recommends —
  `createTranslationProvider({ askModel })` — is unaffected: `AskModel` already takes a single
  `ModelRequest` object. Only a host that implements `TranslationProvider.translate` by hand has
  to change. `TranslationRequestOptions` is gone: its `document` half is on `TranslationRequest`;
  `inlineMarks` left with the experimental option.
- ~~**Note:** `docs/plans/2026-08-21-translation-mechanism-kernel-extraction.md` reshapes this port
  anyway. Doing it before that lands would be the same work twice, which is why it waits.~~
- **Struck above, 2026-11-30:** the port was reshaped and this signature removed with it; nothing
  waits.

### find-by-collection-document-ids-array

- **What:** passing a bare `Array<string | number>` of document ids as the second argument to
  `TaskRunner.findByCollection`.
- **Status:** removed
- **Deprecated:** 2026-09-04 / PR #126
- **Removed:** 2026-10-27 — with `findByCollection` itself; see
  [the-runner-only-accepts-work](#the-runner-only-accepts-work).
- **Replacement:** nothing on the runner. The plugin answers about a collection from its own record.
- ~~**Remove in:** next major~~
- **Why:** a positional argument cannot grow. The second filter this method needed —
  `excludeCompleted`, which bounds the read on the enqueue path (#108) — had nowhere to go without
  either a third positional parameter or an object. The object also lets the type say which fields
  reach the database and which are matched in memory, a distinction that is invisible at the call
  site and was previously carried only by a comment.
- ~~**Migration:** the parameter is a union, so both forms compile and behave identically;
  `toTaskFilter` normalizes them at the top of each implementation. Removing the array form is a
  one-line change to that helper plus the two runner signatures.~~
- **Struck above, 2026-11-30:** they describe the transition, which ended when the method itself
  went; the code refs below are as of the removal.
- **Code refs (at removal):**
  - `src/server/modules/task-runner/TaskRunner.interface.ts` (the union, `TaskFilter`, `toTaskFilter`)
  - `src/server/modules/task-runner/payload-jobs-runner/PayloadJobsTaskRunner.ts`
  - `src/server/modules/task-runner/sync-runner/SyncTaskRunner.ts`
  - `src/server/features/get-document-status/handler.ts` (a remaining array-form caller)

### cancel-by-collection-route

- **What:** the `cancel-by-collection` endpoint.
- ~~**What:** `POST {basePath}/cancel-by-collection` endpoint.~~
- **Status:** removed
- **Deprecated:** 2026-06-05 / PR #18
- **Removed:** 2026-11-17 / PR #254
- **Replacement:** `DELETE {basePath}/cancel`, taking
  `{ collection_slug, collection_id, select_all? }` — the field names the enqueue route already
  uses. `select_all` is how a caller says "everything queued here" without listing what it cannot
  see.
- ~~**Replacement:** unified `POST {basePath}/cancel` accepting `{ ids: string[] } | { collection: slug }`.~~
- ~~**Why:** two routes differing only in the where-clause shape. After unification the old route
  becomes a thin alias delegating to the same handler.~~
- **Struck above, 2026-11-17 — three things that entry got wrong:**
  - **the method.** Both routes were `DELETE`, never `POST`.
  - **the reason.** They did not differ only in the where-clause shape. `/cancel` stopped whatever
    the caller named, started or not, and answered with the runs it had refused;
    `/cancel-by-collection` skipped any run with a started locale and answered `204` whichever way
    it went. Unifying them meant deciding both of those, not merging a query.
  - **the replacement shape.** It is one body carrying both values plus `select_all`, not a choice
    between `{ ids }` and `{ collection }`.
- **What the unification settled:** a run whose locale has already started is no longer skipped —
  cancelling never stopped work in flight anyway, so skipping it only withheld the record; and
  refusals are now named on both paths, because losing them told the caller less for no gain.
- ~~**What stayed:** the `cancel-by-collection` member of the published `TranslatorAction` union. It
  ships `@since 1.0.0`, and a guard that has not answered for an action refuses it, so removing the
  member would break a host guard already written against 1.0. It goes in the next major after this
  one; nothing dispatches it in the meantime.~~
- **Struck above, 2026-11-30:** the member went in this major after all. No stable release carries
  `TranslatorAction` — only the `1.0.0-next` prereleases do — so keeping an action nobody dispatches
  would have published it for the whole of 2.x. A guard that names it stops compiling; drop the
  case.
- **Code refs:** `src/server/features/cancel/`

### translate-collection-plugin-class

- **What:** `TranslateCollectionPlugin` class, and the `TranslateCollectionPluginConfig` type
  alias beside it.
- **Status:** removed
- **Deprecated:** pre-ledger (annotated before this registry existed)
- **Removed:** 2026-10-19 / PR #184
- **Replacement:** `translatorPlugin()` function, and `TranslatorPluginConfig`.
- **What moved with it:** the class held the whole plugin body and `translatorPlugin` only
  constructed it. The body now lives in the function, which is where a host's configuration
  file expects it — Payload's own config API is functions and plain objects, and this class
  was the only `new` a host had to write.
- **Code refs:** `src/plugin.ts` (`translatorPlugin`)

### create-translate-plugin

- **What:** `createTranslatePlugin` alias.
- **Status:** removed
- **Deprecated:** pre-ledger
- **Removed:** 2026-10-19 / PR #184
- **Replacement:** `translatorPlugin()`.
- **Code refs:** `src/plugin.ts`

### translate-kit-field

- **What:** `translateKitField` alias.
- **Status:** removed
- **Deprecated:** pre-ledger
- **Removed:** 2026-10-19 / PR #184
- **Replacement:** `withFieldTranslation()`.
- **Code refs:** `src/field-config.ts`

### translate-kit-field-config-type

- **What:** `TranslateKitFieldConfig` type alias, both the public one and the internal copy in
  `core/domain/field-config/`, along with the `getTranslateKitFieldConfig` alias that read it.
- **Status:** removed
- **Deprecated:** pre-ledger
- **Removed:** 2026-10-19 / PR #184
- **Replacement:** `FieldTranslationConfig`, and `getFieldTranslationConfig` internally.
- **Code refs:** `src/field-config.ts`, `src/core/domain/field-config/`

### openai-translation-provider-class

- **What:** `OpenAITranslationProvider` class.
- **Status:** removed
- **Deprecated:** pre-ledger
- **Removed:** 2026-11-01, with the deprecation sweep (step 6 of
  `plans/2026-10-28-the-provider-port.design.md`).
- **Replacement:** the class delegated to `createOpenAIProvider`, which was removed in the same
  step — so the replacement is the one that entry gives: construct the client yourself and pass it
  to `askOpenAI`. See [openai-client-construction](#openai-client-construction).
- **Code refs (at removal):** `src/translation-providers/openai/OpenAITranslationLegacy.provider.ts`

### provider-dry-run

- **What:** the `dryRun` option on `TranslationProviderConfig` and `OpenAIProviderConfig`, and with
  it the exported `DryRunConfig` / `DryRunTransformer` types.
- **Status:** removed
- **Deprecated:** 2026-08-28 / PR #101
- **Removed:** 2026-10-30, with the provider port's segments (step 4 of
  `plans/2026-10-28-the-provider-port.design.md`): the option could not read segments, and teaching
  it to would have kept alive what this entry already scheduled for removal.
- **Replacement:** supply your own fake request function —
  `createTranslationProvider({ askModel })`, which reaches no network and needs no API key. The
  README carries the recipe; the package
  deliberately does **not** ship a ready-made fake, because that would be this option again under a
  new name.
- **Why:** the name promises a rehearsal the option cannot deliver. It lives on the provider, so it
  can only skip the network call. Everything downstream runs as in a real translation: the
  transformed strings are written to the target locale, published when `publishOnTranslation` is
  set, and recorded as provenance. The recorded fingerprint then matches the source, so
  `isRecordStale` reports the locale as up to date — the staleness indicator stays hidden and a
  later real translation is not prompted. The source locale is never touched.

  Two use cases hid under one name. "Run without an API key or network" is replaced today, by the
  injection points above. "See what would happen without changing anything" never existed here; a
  genuine dry run belongs at the operation level — run the pipeline, skip the write and the
  provenance record, return the would-be result — and is separate work. Removal does not wait for
  it, because the second use case never worked.

  Known wart, left as is for the same reason: the built-in transformer reverses by UTF-16 code unit
  (`split("")`), so text outside the basic plane comes back mangled.
- **Code refs (at removal):** `src/translation-providers/shared/runDryRun.ts`,
  `src/translation-providers/shared/CompletionProvider.provider.ts`,
  `src/translation-providers/openai/OpenAITranslation.provider.ts`

### openai-client-construction

- **What:** the layer that builds an OpenAI SDK client for you — `createOpenAIProvider`,
  `OpenAIProviderConfig`, the `loadOpenAIClient` module behind them, and the already-deprecated
  `OpenAITranslationProvider` class that delegates to `createOpenAIProvider`. The `openai` entry in
  `optionalDependencies` goes with them.
- **Status:** removed
- **Deprecated:** 2026-08-28 / PR #101
- **Removed:** 2026-11-01, with the deprecation sweep (step 6 of
  `plans/2026-10-28-the-provider-port.design.md`). `openai` moved to `devDependencies` rather than
  leaving the package.json: `__tests__/OpenAI.shapes.test.ts` imports the SDK **type** to assert
  that `OpenAIClientShape` still accepts a real client, and the build excludes `__tests__`, so
  nothing reaches `dist` and no consumer installs it.
- **Replacement:** construct the client yourself and hand it to `askOpenAI`, which stays:

  ```ts
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 60_000 });

  translationProvider: createTranslationProvider({
    askModel: askOpenAI({ client, params: { model: "gpt-4o" } }),
  }),
  ```
- **Why:** what makes this layer expensive is not knowing how to call OpenAI — it is carrying the
  SDK as an *optional* dependency of ours. `loadOpenAIClient` imports it through a module-level
  specifier constant because deployment file-tracers resolve `import()` statically and silently
  prune anything else; `importOpenAISdk.test.ts` exists to guard that exact source shape after the
  defect it caused reached production-shaped code; `isModuleNotFound` tells "not installed" from
  "installed but broken" across four runtimes' wordings. Every line of that exists so a package the
  consumer may not have can be absent safely. A consumer who imports the SDK they already chose
  needs none of it, and gains their own SDK version.

  **What is *not* deprecated, and why the first cut of this entry was wrong:** `askOpenAI`,
  `OpenAIClientShape` and the `OpenAI.shapes.ts` types stay. They carry vendor *knowledge* with no
  vendor *dependency* — `OpenAI.shapes.ts` bans the import in its first line, and `askOpenAI`
  never names the package, taking a structural client slice instead. Deprecating them would have
  handed every consumer the request body, the envelope choice and the schema-rejection advice to
  maintain themselves, which is the opposite of the point.
- **Code refs (at removal):** `src/translation-providers/openai/OpenAITranslation.provider.ts`,
  `src/translation-providers/openai/loadOpenAIClient.ts`,
  `src/translation-providers/openai/OpenAITranslationLegacy.provider.ts`

### the-completion-vocabulary

- **What:** the word "completion" across the provider surface — the `complete` key on
  `TranslationProviderConfig`, the types `CompletionFn` and `CompletionRequest`, the OpenAI adapter
  `openAIComplete`, and `OpenAISamplingParams` with the `model` / `sampling` argument pair it
  belonged to.
- **Status:** removed
- **Deprecated:** not annotated — agreed and removed in one step, while the major was still
  unreleased and the rename was free.
- **Removed:** 2026-11-01, with step 7 of
  [the provider port](./plans/2026-10-28-the-provider-port.design.md).
- **Replacement:** `askModel`, `AskModel`, `ModelRequest`, `askOpenAI`, and one `params` object
  carrying the whole OpenAI request body:

  ```ts
  translationProvider: createTranslationProvider({
    askModel: askOpenAI({ client, params: { model: "gpt-4o", temperature: 0 } }),
  }),
  ```
- **Why:** "completion" is a vendor word for a different API shape than the one this package calls,
  and it said nothing about what the function does — it asks a language model one question and
  returns the reply as text. Separately, `model` and `sampling` were two shapes for one request
  body, split by how the adapter happened to use them rather than by anything the caller could see;
  `sampling` was also a hand-curated list of four fields, so a fifth needed a code change here.
  `OpenAIParams` is now derived as the body minus the two fields the plugin fills in (`messages`,
  `response_format`), so the caller owns everything else.
- **Migration:** mechanical and compile-time — every removed name fails the type-check at its call
  site. `complete:` becomes `askModel:`; `openAIComplete({ client, model, sampling })` becomes
  `askOpenAI({ client, params: { model, ...sampling } })`. A host that implements the ask function
  by hand changes only the type's name; its shape is unchanged.
- **Code refs (at removal):** `src/translation-providers/shared/CompletionProvider.provider.ts`,
  `src/translation-providers/openai/openAIComplete.ts`

### experimental-inline-marks

- **What:** `translatorPlugin({ experimental: { inlineMarks } })`.
- **Status:** removed
- **Deprecated:** 2026-09-11 / PR #139 (issue #134)
- **Removed:** 2026-10-19 / PR #186
- **Superseded by the provider-port design** (D2, D11 of
  `plans/2026-10-28-the-provider-port.design.md`): `capabilities` is gone too. Every provider now
  receives rich text by container; the per-node path is only the fallback for a container that
  cannot be sent with marks, and a reply that cannot be used leaves the container in its source
  language with the reason logged. The bullets below describe the state at the flag's removal.
- **Replacement:** none for the host. What used to be two conditions is now one: a provider that
  declares `capabilities.inlineMarks` gets container-granular rich text, and one that does not keeps
  translating node by node. Nothing is configured.
- **Scope, revised when it was removed.** This entry said the `experimental` option itself was
  permanent, being where the next transitional switch would live. That was reversed by the owner on
  2026-10-19: `inlineMarks` was its only entry, so keeping it would have published an option that
  accepts nothing for the whole of 2.x — and adding an option back is additive and ships in a minor,
  while removing one is breaking and can only ship in a major. The object went with its entry.
- **Who this changes, and how to keep the old behaviour.** Every host whose provider declares
  `capabilities.inlineMarks` **and** that had the flag off or never set it. That is not a corner: the
  bundled OpenAI provider declares it (`OpenAITranslation.provider.ts:134`), so an install that never
  opted in moves from node-by-node to container-at-a-time rich text on upgrade — which may reorder
  the pieces of a paragraph and changes the shape that gets saved. There is no flag to pin the old
  behaviour any more; the only way back is a provider that does not declare the capability, which a
  host can arrange by wrapping theirs. Ships in a major, by itself.
- **Why:** a transitional switch, not a supported choice. Translating rich text node by node pins
  every word to its source position, which is a defect, not a preference — so there is nothing to
  keep choosing between. The flag exists only so an install can adopt the change on its own
  schedule and step back if its provider misbehaved. This major removed **the flag**, not the
  per-node code: that stays as the internal fallback for a mark-shaped source, a single-fragment
  container, and a corrupt reply — and it is what a provider silent about marks still gets.
- **After removal, a provider still decides:** `capabilities.inlineMarks` is core logic, not part of
  the flag, and survives it. A third-party `TranslationProvider` that never declares the capability
  therefore keeps translating node by node indefinitely — the mode this entry calls a defect — with
  no warning surface. Provider authors need telling, separately from this flag's own removal.
- **Code refs (at removal):**
  - `src/core/translation-pipeline/translateContent.ts` (the one condition that now decides)
  - `src/core/translation-pipeline/stages/text-expander/RichContainerExpander.ts`
  - `docs/plans/2026-09-08-richtext-container-granularity-design.md` (D8, D8a)

### enqueue-void-return

- **What:** `TaskRunner.enqueue` resolving with nothing.
- **Status:** removed
- **Deprecated:** 2026-10-07 / PR #177 (issues #107, #110)
- **Removed:** 2026-10-27 — `enqueue` now answers `EnqueueAssignment[]`, and the plugin writes a
  row of its own against each handle, so a runner that answered with nothing would leave work it
  accepted unrecorded.
- **Replacement:** resolve with one assignment per requested locale — the shape `TaskRunnerProvider`
  infers for `enqueue`; an implementation returns it as an object literal and needs no import.
- ~~**Remove in:** next major~~
- **Why:** the handle is what every later message about the work is keyed by — `onCompleted`,
  `onFailed`, `onCancelled`, the enqueue answer and the cancel route all name it. A runner that
  answers with nothing leaves its host unable to connect any of them to the request it made.
- ~~**Why the return type widened instead of changing:** `enqueue` is implemented outside this
  package. Narrowing it to `EnqueueAssignment[]` would break every third-party runner on upgrade,
  and a pair of overloads cannot express the transition — an implementation must satisfy every
  overload, so the old shape would stop compiling just the same.~~
- ~~**What a `void` runner loses today:** nothing throws and nothing is logged. The enqueue response
  reports no handles, and the lifecycle callbacks arrive without one. Both degrade silently and on
  purpose: the alternative is a warning on a path the host cannot fix from where it sees it.~~
- **Struck above, 2026-11-30:** they describe the transition. `enqueue` now answers
  `Promise<EnqueueAssignment[]>` only, so a runner resolving with nothing does not compile; the code
  refs below are as of the deprecation.
- **Code refs (at deprecation):**
  - `src/server/modules/task-runner/TaskRunner.interface.ts` (the widened return)
  - `src/server/modules/task-runner/__tests__/TaskRunner.conformance.types.ts` (a `void` runner
    still compiles; narrowing the contract fails the build)
  - `src/server/features/enqueue-translation/handler.ts` (the answer, when handles exist)

### on-failed-per-attempt

- **What:** `lifecycle.onFailed` firing once per execution attempt.
- **Status:** removed (behaviour change, not an annotated symbol)
- **Changed:** 2026-10-07 / PR #177 (issue #110)
- **Replacement:** `onFailed` fires once per target locale, and only when that locale will not be
  translated. A runner that retries decides when that is and says so itself, by reporting the
  `failed` event of `TaskRunnerContext.report`.
- **Why this is listed although nothing was renamed:** a host counting `onFailed` calls, or treating
  one as "this translation is dead", was reading a signal that did not mean that. Silently making it
  mean that is the fix, but an install that disabled retries *because* of the old behaviour should
  know it can turn them back on.
- **What else moved with it:** a locale the run never reached started being reported too, with the
  error that ended the run rather than one of its own. That stop-gap is itself superseded — see
  [`on-failed-only-for-what-was-tried`](#on-failed-only-for-what-was-tried).
- **Code refs:**
  - `src/server/features/translate-document/wireTranslateRunner.ts` (turns a reported event into a callback)
  - `src/server/modules/task-runner/payload-jobs-runner/model/owedIfGaveUp.ts` (when a run has stopped for good)
  - `src/server/modules/lifecycle/types.ts` (`TranslationLifecycleCallbacks`)

### on-failed-only-for-what-was-tried

- **What:** `lifecycle.onFailed` firing for a target locale the run never attempted, carrying the
  error that ended a *different* locale.
- **Status:** removed (behaviour change, not an annotated symbol)
- **Removed:** 2026-11-02, with step 9 of
  [the provider port](./plans/2026-10-28-the-provider-port.design.md).
- **Replacement:** `lifecycle.onAbandoned`, fired once per locale the run gave up before reaching.
  It takes the task and no error, because none of them is its own:

  ```ts
  lifecycle: {
    onFailed: (task, error) => report(task, error),  // tried, and it broke
    onAbandoned: (task) => reschedule(task),         // never tried; nothing to report
  },
  ```
- **Why:** a run walks a document's locales in order and stops at the one that throws. The locales
  after it never start, and reporting them as failures told a person two untrue things at once —
  that more translations failed than did, and that each failed for a reason that was in fact
  another locale's. The same untruth reached a host counting failures, alerting on them, or
  retrying from the callback.
- **This break is silent, and that is the reason it is listed.** Nothing stops compiling. A host
  that counted every unfinished locale through `onFailed` alone keeps building and quietly stops
  hearing about the abandoned ones. Add `onAbandoned` wherever `onFailed` was used to mean "this
  locale will not be translated".
- **What else changed with it:** the run record stores `outcome: "abandoned"` with no error, the
  status route answers `abandoned`, and the admin shows such a locale as `Not started — fr failed
  first`, with its Retry action, which is what a person looking at one wants. The list's
  per-locale marks count it with the failures.
- **Code refs:**
  - `src/server/modules/task-runner/payload-jobs-runner/PayloadJobsRunnerProvider.ts` (which ending each owed locale gets)
  - `src/server/modules/task-runner/types.ts` (`TaskEvent`, `TaskStatus`)
  - `src/server/features/translate-document/wireTranslateRunner.ts` (turns a reported event into a callback)
  - `src/server/modules/lifecycle/types.ts` (`TranslationLifecycleCallbacks`)

### runner-create-takes-the-context

- **What:** `TaskRunnerProvider.create(payload, handler)` — the second argument.
- **Status:** removed
- **Changed:** 2026-10-12 / PR #177
- **Replacement:** `create(payload, context)`, where `context` is the whole `TaskRunnerContext` —
  the same object `configure` has always been handed. The handler is `context.handler`.
- **Why:** a runner now tells the plugin what became of every assignment it accepted, through
  `context.report`, so it needs the channel and not just the handler. `report` is required rather
  than optional so that omitting it fails the build instead of leaving a host hearing nothing.
- **Who this breaks:** only a `TaskRunner` implemented outside this package — `TaskRunnerProvider`
  is exported from the barrel, so a runner written against 0.15.0 will not compile. A host that
  merely configures the plugin sees no change: the callbacks, their arguments, the runner factories
  and every HTTP response are as they were.
- **Why it ships in a minor rather than a major:** the owner's call, taken on 2026-10-12 — the
  package is pre-1.0 and a third-party runner is a surface nobody is known to have implemented yet.
  It is recorded here rather than in the changelog because the project's commit-analyzer preset
  (`angular`, the default, since `.releaserc.json` sets no `preset`) does not read the `!` marker in
  a commit header at all, and the `BREAKING CHANGE:` footer it does read would force 1.0.0.
- **Code refs:**
  - `src/server/modules/task-runner/TaskRunnerProvider.interface.ts` (`create`, and `report` on the
    context)
  - `src/server/modules/task-runner/__tests__/TaskRunner.conformance.types.ts` (a complete outside
    runner, compiled against the published barrel)
  - `src/server/features/translate-document/wireTranslateRunner.ts` (the one place that builds a
    context)

## 2026-10-22 — `skip_existing` refreshes on drift, whoever wrote the target

**Status:** removed — the strategy itself left the next day, see `the-strategy-leaves-the-run`

A run used to record `null` against every leaf it saw and did not send, and both readers took that
as *claim nothing*. The leaf then never read as out of date and `skip_existing` never selected it
again, however far its source drifted. The receipt now records where each leaf's source stood when
the run ended, whether the run translated that leaf or left it alone.

**What changes for a host.** `skip_existing` re-translates a non-empty target once its own source
text moves — including text a person typed or corrected. It never asked who wrote the target; it
simply had no way to tell a leaf it had skipped from one it had never seen.

**Why this is listed although nothing was renamed.** `README.md` promised "Protect hand-written
copy — the `skip_existing` strategy fills only empty target fields", and a host reading that was
relying on a guarantee the plugin no longer makes. Same precedent as `on-failed-per-attempt`.

**What to do instead.** `withFieldTranslation(field, { exclude: true })` keeps a field out of every
run. Per document, the field picker in the document panel chooses the fields of one run (#48).

**Stored receipts** written before this date are read leaf by leaf as before; a `null` in one is
taken as *revisit this leaf*, and the first run that translates that leaf records a hash in its
place. A leaf whose source is empty is never sent, so its `null` is carried forward and the locale
keeps flagging until the source has text again.

### levels-become-modules-and-components

- **What:** the `levels` plugin option and the four names it needed — `documentLevel()`,
  `collectionLevel()`, `fieldLevel()` and the `TranslationLevel` type.
- **Status:** removed
- **Changed:** 2026-10-22 / #198
- **Replacement:** two required lists, `modules` and `components`. Either may be `[]`.

  | Was | Becomes |
  | --- | --- |
  | `levels: [documentLevel()]` | `modules: [documentTranslation()]` · `components: [translateDocumentControl()]` |
  | `levels: [collectionLevel()]` | `modules: [documentTranslation()]` · `components: [bulkTranslationDashboard()]` |
  | `levels: [fieldLevel()]` | `modules: [fieldTranslation()]` |
  | omitted (the old default) | `modules: [documentTranslation()]` · `components: [translateDocumentControl(), bulkTranslationDashboard()]` |

- **Why:** a level was a server surface and an admin control welded together, and the two have
  nothing to do with each other — a control runs in the browser and is loaded by path, while the
  routes behind it are server wiring. Separating them is what lets provenance, which contributes
  routes and a collection but no control, be listed the same way everything else is. The document
  and collection levels registered the *same* route bundle, which is the only reason endpoints are
  deduplicated at all; once the controls moved out, the two were indistinguishable and collapsed
  into one module.
- **No default:** an omitted option used to mean two surfaces, silently. Both lists are now
  required, and omitting either fails at boot with the table above in the message. `[]` is a real
  answer: auto-translate runs from a save hook and needs no route.
- **Who this breaks:** every host. A plugin config that sets `levels`, or relies on its default,
  does not compile and does not boot.
- **Code refs:**
  - `src/plugin.ts` (`modules`, `components`, and the refusal)
  - `src/composition/modules/`, `src/composition/components/`
  - `src/server/modules/plugin-config/types.ts` (`TranslationModule`, `TranslationComponent`)

### runner-context-carries-the-attempt-count

- **What:** `TaskHandlerInput` gains a required `previousAttempts: number`.
- **Status:** removed (the old shape)
- **Changed:** 2026-10-22 / #198
- **Replacement:** a runner supplies the number of times this locale was tried before the attempt
  now running — zero on the first, and zero always for a runner that never retries.
- **Why:** a module joining a translation run may need to behave differently on a replay, and the
  count already exists on the job row. Reading it in the runner, where it lives, is cheaper and
  more honest than every module guessing.
- **Who this breaks:** only a `TaskRunnerProvider` implemented outside this package. The built-in
  runners both supply it; a host that merely configures the plugin sees no change.
- **Code refs:**
  - `src/server/modules/task-runner/TaskRunnerProvider.interface.ts`
  - `src/server/modules/task-runner/payload-jobs-runner/model/attemptsBefore.ts`

### the-strategy-leaves-the-run

- **What:** the translation strategy, everywhere it appeared — the `strategy` field of `POST /enqueue`,
  the stored run row, the host-facing lifecycle task, the status response, the `TaskHandlerInput` a
  third-party runner implements, `AutoTranslateConfig.strategy`, the exported `AutoTranslateStrategy`
  type, the `TranslationStrategy` port and both its implementations, and the "Update mode" select in
  both admin forms.
- **Status:** removed
- **Changed:** 2026-10-23 / #208
- **Replacement:** a run carries, per target locale, a list of **filters**. A filter is either the
  leaf addresses themselves or the name of a rule that produces them, and the run translates the
  intersection of every filter's answer.

  | Was | Becomes |
  | --- | --- |
  | `strategy: "overwrite"` (the default) | `filters: []` — a run with no filters translates every translatable leaf |
  | `strategy: "skip_existing"` | `filters: [{ kind: "rule", name: "stale" }]`, which keeps the leaves whose source has moved |
  | a selection of fields | `filters: [{ kind: "leaves", addresses: ["title", "layout.b1:text.content"] }]` |

- **Why:** the strategy answered "what do we translate" with a rule, because nobody had asked. Two of
  its clauses guessed at state the caller never stated — whether the target was empty, and whether the
  source had moved — and `skip_existing` meant something different again when `provenance` was off.
  A run now carries the answer rather than a rule for inferring it.
- **Who this breaks:** every host. A plugin config setting `AutoTranslateConfig.strategy`, a caller
  posting `strategy` to `/enqueue`, a lifecycle callback reading `task.strategy`, and a third-party
  `TaskRunnerProvider` typed against `TaskHandlerInput` all change.
- **Neither removal is silent.** `POST /enqueue` refuses a body still carrying `strategy` with a 400
  naming the replacement, and the plugin warns at boot for each collection whose auto-translate
  config still carries one. A removed option that had been protecting something must not become a
  no-op that quietly overwrites it.
- **Auto-translate loses the choice, for now.** It names no filters, so an automatic run covers the
  whole document. A host that set `"skip_existing"` was getting only the drifted fields and now gets
  all of them, at the provider's price and over reviewed text. External control over what an
  automatic run covers is the next piece of work on that module.
- **Code refs:**
  - `src/server/features/enqueue-translation/model.ts` (`filters` and the refusals)
  - `src/core/domain/selection/TranslationFilter.ts`
  - `src/server/modules/translation-run/Criterion.interface.ts`
  - `src/core/domain/selection/narrowSelection.ts`
  - `src/server/modules/provenance/Provenance.criterion.ts`

### the-strategy-leaves-the-stored-run

- **What:** reading `target_lngs` and `strategy` off a run row written before 2.0.
- **Status:** removed
- ~~**Status:** read-only shim, written nowhere, and since 2026-10-27 confined to
  `payload-jobs-runner/legacy/` — a row carrying this shape is adopted on first encounter and is a
  pointer from that moment on.~~
- **Changed:** 2026-10-23 / #208
- **Removed:** 2026-11-17 / PR #254 — the shim lived inside the adoption folder and went with it.
- **Replacement:** `targets: [{ lng, filters }]`.
- **What happens to such a row now:** nothing reads it. `pointerOf` finds no pointer, the workflow
  handler logs the row against its job id and skips it, and the job completes without translating
  anything. A host that upgrades to 2.0 with pre-2.0 rows still queued loses that queued work,
  which is why the upgrade note says to let the queue drain first.
- **How it was read between 2026-10-23 and 2026-11-17**, kept as the record of what shipped in that
  window: a legacy row was read as one target per listed locale, and a row that named
  `skip_existing` was read as carrying one `rule` filter named `stale`. That was the nearest
  meaning, not the same one — `skip_existing` promised two things and `stale` kept one — so a
  queued row behaved differently in three cases:

  | The queued row | What it did before 2026-10-23 | What it did in that window |
  | --- | --- | --- |
  | with `provenance` on and a per-leaf receipt | filled empty targets, refreshed what drifted | refreshed what drifted; an empty target whose source stood still was left empty |
  | with `provenance` on and no per-leaf receipt for that locale | left a filled target alone | translated every leaf, reviewed text included |
  | with `provenance` **off** | filled empty targets only | **failed**: nothing answered `stale`, so the run threw and spent its retries |

  The last one was deliberate. Translating the whole document instead would have overwritten text
  the row was queued to protect, and a run that fails loudly can be queued again.
- ~~**Removal condition, not a version:** drop the legacy branch of `store/runTargets.ts` once no row
  written before 1.0 can still be in flight. That is the queue's drain time — hours — not a release
  cycle, so it does not need to wait for the next major.~~
- **Struck above, 2026-11-17:** `store/runTargets.ts` had already stopped existing when that line
  was written — the reader it names moved into `payload-jobs-runner/legacy/legacyInput.ts` on
  2026-10-27. The condition itself was also overtaken: rather than wait for the queue to drain, 2.0
  drops the reader outright and tells hosts to drain before upgrading.

## 2026-10-24 — hiding the out-of-date mark writes the receipt

### the-dismissed-fingerprint-leaves-the-receipt

- **What:** the `dismissedFingerprint` column of the provenance sidecar, the field of the same name
  on `ProvenanceReceipt`, and `ProvenanceStore.dismiss`.
- **Status:** removed
- **Changed:** 2026-10-24
- **Replacement:** none — hiding the mark now writes `sourceFingerprint` through
  `ProvenanceStore.rebaseSourceFingerprint`, so a receipt names one source: the one this translation
  is considered current against.
- **Why:** a receipt held two fingerprints and three readers asked whether a locale was out of date.
  Only the admin panel consulted both, so hiding the mark quieted the lamp and nothing else: the
  staleness response still named the field as moved, and a run narrowing by `stale` still
  re-translated it over the text the editor had chosen to keep.
- **Every mark an editor hid before this ships comes back once.** Those rows carry a non-null
  `dismissedFingerprint` and nothing reads it any more, so each of those locales reads as out of date
  again and a run narrowing by `stale` selects its fields again. A host that wants to keep them
  copies `dismissedFingerprint` into `sourceFingerprint` wherever the first is not null, once, before
  upgrading; a host that does not care lets the editors press the button again.
- **An existing database keeps the column.** Nothing reads or writes it; the plugin no longer
  declares it. A consumer on Postgres or SQLite with migrations drops it in a migration of their own,
  at whatever moment suits them.
- **On schema push the drop is an interactive prompt.** It appears whenever the table holds **any**
  row, even though every value in the column may be null, and it blocks when standard input is not a
  terminal — a process manager or CI will appear to hang rather than fail. Declining is safe: the
  column is nullable and the plugin ignores it.
- **Who this breaks:** nobody outside the package in TypeScript terms — `ProvenanceStore`,
  `ProvenanceReceipt` and `ProvenanceKey` are internal, and `TranslationProvenanceRecord`, the only
  provenance type the package exports, never carried a fingerprint.
- **What a person will notice.** Hiding the mark used to quiet the panel alone. It now also keeps
  those fields out of the next run that narrows by `stale`. **A field no run ever translated is
  re-based too** — the button speaks for the whole document and locale — so such a field is treated
  as current until its source moves again.
- **Code refs:**
  - `src/core/domain/provenance/ProvenanceStore.interface.ts`
  - `src/core/domain/provenance/staleness.ts` (`isRecordStale`)
  - `src/server/modules/provenance/DocumentStaleness.service.ts` (`dismiss`)
  - `src/server/modules/provenance/Provenance.collection.ts`

- **Since 2026-12-09:** `TranslationProvenanceRecord` is no longer exported either. See
  [eleven-names-leave-the-published-set](#eleven-names-leave-the-published-set).

## 2026-10-25 — the receipt holds one shape

### the-document-wide-digest-stops-being-read

- **What:** the `document` member of `SourceFingerprint` — the single sha256 the plugin wrote into
  the sidecar's `sourceFingerprint` column until per-leaf fingerprints shipped on 2026-10-05. The
  union is gone with it; a receipt now holds a map of leaf address to hash, or nothing.
- **Status:** removed
- **Changed:** 2026-10-25
- **Replacement:** none. A stored value that is not a per-leaf map now reads as *no receipt* —
  exactly what an empty column has always read as.
- **Why:** nothing had written that shape for twenty days, and keeping its reader cost a second hash
  of the whole source document on every staleness read, since the whole-document hash existed only
  to compare against it.
- **What a host sees.** A target locale whose receipt was written before 0.15.0, and whose source
  has not moved since, flips from up to date to **out of date**. It clears when that locale is
  translated **in full**, or when an editor hides the mark. A narrowed run does not clear it: the row
  carries no earlier claims to keep, so every leaf the run did not send is recorded as unanswered and
  keeps reading as moved. A
  locale whose source *had* moved already read as out of date and is unaffected, as is every locale
  translated by 0.15.0 or later. The direction is a false alarm, never a false all-clear: nothing
  reads as current that is not.
- **Nothing to migrate.** The column keeps whatever it holds; the plugin overwrites it on the next
  write to that row. A host that wants the marks gone without re-translating can press the hide
  button on each affected locale.
- **This narrows the workaround in #the-dismissed-fingerprint-leaves-the-receipt.** That entry tells
  a host to copy `dismissedFingerprint` into `sourceFingerprint` wherever the first is not null, to
  keep marks their editors had hidden. Copy only values that are JSON maps: a mark hidden before
  0.15.0 stored a bare sha256 there, and copying one now writes a value that reads as no receipt, so
  that mark comes back anyway. Those locales need the hide button pressed again.

## 2026-10-25 — one permission decision point

**Status:** changed · **Removal target:** n/a.

**Superseded in part.** `TaskRunner.assignmentsOf`, required below, was removed on 2026-10-27 — see
[the-runner-only-accepts-work](#the-runner-only-accepts-work); the plugin places a handle from its
own run record. The routes and runner members are named as they stood on this date: `run` is now
`POST {basePath}/run/:collection_slug/:collection_id`, `cancel-by-collection` is gone into
`DELETE {basePath}/cancel`, and the runner's `cancel` is the optional `stop`. The action list below
is as of this date too: `enqueue-list` was added on 2026-11-25, and `cancel-by-collection` left the
union on 2026-11-30 — see [cancel-by-collection-route](#cancel-by-collection-route).

The plugin stopped deciding who has access. It now asks twice, and never answers itself: the host's
`AccessGuard` is asked whether this **kind** of request is allowed at all, and Payload's own
`access.update` rule on the collection is asked about **each document**. Nine routes, the queue, the
admin widgets and the translation chain are all behind one or both of those asks.

What follows is every place a host can notice it.

### The guard is asked about an action, and only `true` allows

`AccessGuard.check` receives `{ req, action }` where it used to receive `{ req }`. `action` is a
`TranslatorAction` — one of `enqueue`, `run`, `cancel`, `cancel-by-collection`, `document-status`,
`collection-status`, `document-staleness`, `dismiss-staleness`, `translate-field`. The name is the
action, not the route, so moving an endpoint does not change it.

- **A guard returning a truthy non-boolean now refuses where it allowed.** The old code tested
  `if (!hasAccess)`, so a guard answering with a user object, a non-empty string or `1` let the
  request through. Only `true` allows now.
- **A guard that throws now refuses.** The throw used to escape into the error envelope, which
  answered `500` — a failure a host could mistake for a bug in the plugin. It is now a `403`, and
  the error is logged. One exception, so that a guard may still redirect from an admin widget: an
  error carrying a `digest` property — what `redirect()` and `notFound()` throw — is re-thrown
  untouched.
- **The guard is asked more than once for one thing a person does.** Each admin widget asks at
  render to decide whether to offer the action; the endpoint asks again when the button is pressed.
  A guard that counts, bills or rate-limits on being asked was always wrong and is now visibly so.
- **A deep import stops resolving.** `@focus-reactive/payload-plugin-translator/client/shared/types/AccessGuard`
  was undocumented but reachable through the `./client/*` export. It is gone; `AccessGuard`,
  `AccessGuardRequest` and `TranslatorAction` come from the package root.
- **Implementing `AccessGuard` does not break.** A `check` that destructures only `req` still
  satisfies the interface, and so does one whose parameter type names only `req`.

### Enqueue drops the documents the caller may not change

`POST {basePath}/enqueue` asks the collection's `access.update` rule about every id in
`collection_id`, as the caller, and queues only the ones it allows. Ids it refuses are reported back
under `refused`, which is present **only when it is non-empty** — an answer with no `refused` key
means nothing was dropped. A request whose ids are **all** refused still answers `200` with
`success: true`; what says so is `queued: 0` and every id listed under `refused`. The refusal is in
the body, not the status.

`select_all` is unchanged: it already listed only what the caller may read, and that filter stays
the one that decides.

`collection_id` now rejects an empty array and an empty-string id, which used to be accepted and
then either queued nothing or queued a job naming no document.

### A job is resolved to its document before anyone may touch it

`POST {basePath}/run/:id`, `DELETE {basePath}/cancel` and
`DELETE {basePath}/cancel-by-collection/:collection_slug` used to act on a handle without ever
asking what document was behind it.

- **`DELETE /cancel` can now answer `200`.** It still answers `204` when every handle was cancelled.
  When some were refused it answers `200` with `{ refused: [...] }` naming them. A client that treats
  any 2xx as success needs no change; one that asserts `204` does.
- **`POST /run/:id` answers `403` for a job whose row recorded no requester.** Letting the queue
  drain such a job is unchanged — it was always going to run. Asking for it to run **now** is a
  second person's request, and the row names nobody to check it against.
- **A handle the runner cannot place** is a `404` on run, and is left alone by cancel rather than
  cancelled unasked.
- **Cancel reports a handle it could not place as neither cancelled nor refused.** It is dropped,
  and a request whose handles were *all* unplaceable answers `204` — "nothing left to cancel" —
  rather than naming them. Pre-existing behaviour, now reachable by one more route: a runner whose
  `assignmentsOf` answers `[]` for everything satisfies the contract and makes every cancel a silent
  success. Known, and left as it is: saying so would need a third category beside cancelled and
  refused, which is an endpoint-contract change rather than part of this one. Omitting is for a
  handle the runner does not have; a lookup it cannot perform **at all** is a failure and should be
  thrown, not answered as `[]`.
- **A custom `TaskRunner` must implement `assignmentsOf`.** It is a required member, so an existing
  runner stops compiling until it is added. That is the point: a runner that cannot say which
  document a handle names cannot be asked about it, and an optional member would have moved the
  failure from the compiler to a `403` in production, where nothing names the cause.
  `cancel-by-collection` does not need it — it already knows the collection it was called for.
  The method takes `readonly JobHandle[]` and answers a `JobAssignment` per handle it can place,
  omitting the rest; neither type is published, and neither needs naming to implement the method.

### The queue takes only work the rules were asked about

`TaskRunner.enqueue`, `cancel` and `run` no longer accept plain tasks and handles. Their parameters
carry a type-level brand that only the plugin's own handlers can produce, so work that reached the
queue without an ask does not compile.

- **A host that implements `TaskRunner` is unaffected** — a method declared with the wider parameter
  type still satisfies the narrowed one.
- **A host that calls a runner directly**, rather than going through the endpoints, no longer
  compiles. The brands are deliberately not exported: an exported minter would be a way to put
  unasked work on the queue, which is the thing being prevented. Go through the endpoints.

### An actor we cannot name stops being read as no actor

A request whose user carries no `collection` — which only a custom auth strategy or a hand-made
local-API user produces, since Payload's own JWT strategy always stamps it — used to be read as *no
user*, and a write with no user runs with Payload's access checks off.

- The endpoints answer `403` for such a request.
- Auto-translate skips the document and logs a warning, rather than queueing an unchecked run. It
  skips rather than throws because the hook runs inside the editor's save transaction, where a throw
  would roll the editor's save back.
- **A request with no user at all is unchanged** at the routes and still trusted. That is a
  deliberate, pinned decision: in-process callers — a seed script, a local-API call, a webhook
  handler — have always been trusted, and making them fail closed would strand them. Auto-translate
  is the exception: a save with no user queues nothing, because no right can be asked of nobody.

### A chain module can no longer write the document being translated

A member of the translation chain used to receive the whole `payload` and could write the very
document the run was translating, past every ask above. It now receives a guarded view: `create`,
`update`, `delete`, `duplicate` and `restoreVersion` **on the run's own collection** throw. Every
other collection, and every read including of the document under translation, is untouched.

- **This is a runtime refusal, not a compile-time one.** The view's type is still `Payload`. The
  run's collection is a value, not a literal, so there is no type that admits every collection but
  that one.
- **It does not cover `payload.db`**, nor a method reached through the prototype rather than off the
  object. A module determined to write anyway can still do so; the guard stops the accident, not the
  intent.
- **A host whose chain module writes the translated collection starts failing.** The error
  propagates rather than being swallowed, so the run fails loudly instead of half-writing.

## 2026-11-09 — the translation walk replaces the field collector

The pipeline translated through a collector that treated a rich-text field as one leaf, so text
inside a block embedded in that field was never reached. It now translates through the traversal
walk, which crosses into the rich text and back out into each embedded block.

### the-field-collector-and-the-text-expanders-are-gone

`FieldChunkCollector`, `FieldChunkCollectorStage`, `TextChunkExpander`, `TextChunkExpanderStage`,
`PlainTextExpander`, `RichTextExpander`, `RichContainerExpander` and `writeAnswers`, with the
`FieldChunk` and `TextChunk` types, are removed. None was exported from `src/index.ts`, so no
consumer could name one.

- **The pipeline context loses `fieldChunks` and `textChunks`** and carries `collected` and
  `sentAddresses` instead — what the walk found, and the address each target sent folds onto.
- **`translateContent` requires `languages` and `hostLanguageId`.** `src/core` may not reach into
  `src/languages`, so the walk is handed in rather than imported. The server layer builds it.

### a-field-is-hashed-with-what-is-embedded-in-it

The hash a run records for a field is now its own text plus the text of everything the walk found
below a crossing at that address.

- **A field with nothing embedded in it hashes exactly as before**, because the first term is the
  unchanged projector.
- **A rich text holding an embedded block hashes differently once**, and reads out of date one
  time. That is the point: its embedded text was never translated and the receipt never said so.
- **A rich text whose only text sits inside an embedded block gains an entry** it never had, its
  own prose being empty.

### the-admin-panel-and-the-run-measure-one-text

Since 2026-11-12 `ProvenanceService` is two services, `ProvenanceRecorder` (built by `recorderIo`)
and `DocumentStaleness` (built by `documentStalenessIo`); what follows holds for both.

`ProvenanceService` is constructed with one bound measurement of a source document, and both the
hash a run records and the hash the panel recomputes go through it. Without that, a document holding
an embedded block would have read out of date for ever: the panel hashed the prose, the receipt
hashed prose plus block, and no run could settle it.

- **`ProvenanceService` no longer takes the collection schema map.** It takes
  `fingerprintOf(collection, doc)` instead, so it asks for a document's fingerprint rather than
  holding the schema and the walk to compute one with.
- **`provenanceIo(payload)` now takes that function as a second argument**, and
  **`configureProvenance(option, fingerprintOf)` takes it in place of the schema map.** Both are
  internal wiring; no consumer constructs them.
- **A module's config-time context carries `walk`**, which the field-translation route hands to the
  pipeline.

### a-single-field-run-reaches-embedded-blocks-too

`POST {basePath}/field` is given the same resolved embed table as a document run, so translating one
rich-text field reaches the blocks inside it.

## 2026-11-13 — the 2.0 admin

The admin screens were rebuilt on one client that reads a document's and a list page's translation
state from two new routes. The document popover, the bulk form and the target-selection setting
went with the old screens.

### manual-translations-are-saved-as-drafts

- **Status:** removed (behaviour change)
- **What:** the "publish on translation" checkbox in the document and bulk forms.
- **Now:** a translation started from the admin always writes drafts. The editor publishes with
  Payload's own Publish button.
- **The route still accepts it.** `POST {basePath}/enqueue` keeps `publish_on_translation`; only
  the admin stopped sending it. A host that scripts the route is unaffected.
- **Auto-translate is unaffected.** It publishes what it translated when the source is published
  and the saver passes the `publish` right, as before.

### target-selection-removed

- **Status:** removed
- **What:** the `targetSelection` plugin option (`'single' | 'multi'`), the exported
  `TargetSelectionMode` type, and the third constructor argument of `TranslateDocumentExport` and
  the second and third (`targetSelection`, `canStop`) of `BulkDocumentTranslationDashboard`.
- **Why:** the new panels have no single/multi target control. Every target locale is a row with
  its own state, and a run can cover any number of them.
- **Migration:** delete `targetSelection` from the plugin options and stop importing
  `TargetSelectionMode`. A config that still passes `targetSelection` fails to type-check;
  JavaScript configs that pass it are unaffected, since the value is ignored.
- **Whether the bulk panel offers Cancel** is now read from the routes that registered, as every
  other control is, not passed in as `canStop`.

### admin-config-travels-in-client-props

- **Status:** removed (the old shape)
- **What:** the admin provider (`client/app/cache/CacheProvider`) receives the admin config —
  `basePath`, `abilities` and per-collection facts — as its `clientProps`. Before,
  `CacheProviderExport` put `basePath` in `serverProps`, which Payload hands only to server
  components, so the client provider never saw it and assumed `/translate`.
- **`CacheProviderExport` takes the whole admin config** instead of a `basePath` string.
- **Who notices:** a host that renders `CacheProvider` itself rather than through the plugin's
  registration must now pass those props. The plugin's own registration does it for you.
- **The hooks throw outside their providers.** `useTranslateKitConfig()` throws
  `TranslateKitConfigMissingError` and `useTranslationRepository()` throws
  `TranslationRepositoryMissingError` when no provider is above them, where the config hook used to
  fall back to `/translate`. A host component that called the config hook outside the admin
  provider fails loudly instead of talking to the wrong path.
- **A custom `basePath` now reaches the browser.** It never did before, so an install with a
  non-default `basePath` had admin requests going to `/translate`.

### duplicate-plugin-routes-refused-at-boot

- **Status:** removed (behaviour change)
- **What:** two of the plugin's own modules registering the same method and path used to be
  deduplicated in silence, the first one winning. Boot now fails with `DuplicateEndpointError`
  naming the route.
- **Who notices:** a host that lists two modules serving one route — for example the same module
  twice. List it once.
- **A host route still wins.** A route in the host's own `config.endpoints` with the same method and
  path is kept and the plugin's is skipped, as before.

### document-popover-becomes-a-side-panel

- **Status:** removed (UI)
- **What:** the per-document "Translate" button opened a popover with a form and a status list. It
  now opens a side panel with one row per target locale, its state and its actions. The public
  component path (`widgets/translate-document/ui/TranslateDocument.server`) is unchanged, so the
  host's import map needs no edit.
- **The bulk dashboard** became a panel on the list's selection, at the same component path.

### admin-read-routes

- **Status:** added
- **What:** `GET {basePath}/document-state/:collection_slug/:collection_id` and
  `GET {basePath}/list-state/:collection_slug?ids=…` answer what the panels show.
- **Access:** they are guarded by the existing actions — `document-status` for the document read,
  `collection-status` for the list read. No new `TranslatorAction` member; a guard that already
  answers those two needs no change.

### translation-status-column

- **Status:** added
- **What:** `translationStatusColumn()`, a new component for `components`, adds a "Translations"
  column to every managed collection's list, showing per locale whether it is translated, queued,
  translating or failed. It is a `ui` field named `translatorStatus`, so it stores nothing; a
  collection that already has a field by that name is refused at boot.
- **Additive.** Nothing changes unless a host lists it.

### enqueue-splits-into-two-routes

- **Status:** changed
- **What:** `POST {basePath}/enqueue` now takes exactly one document. A request naming several
  documents goes to the new `POST {basePath}/enqueue-list`, guarded by the new action
  `enqueue-list`.
- **Why:** a run can be narrowed to named leaves, and a leaf's address carries the id of the
  element it sits in — so an address names one document and no other. The single route accepted a
  list of documents and a list of addresses side by side and copied one list to every document:
  the first document matched, and every other translated nothing while the run reported success.
  The two sizes of request are now two routes, and the combination cannot be expressed.
- **Breaking, three ways.**
  1. A caller sending several documents to `/enqueue` is refused. Send them to `/enqueue-list`.
  2. `select_all` left `/enqueue` with the list of documents and is refused there, **at any
     value** — `false` included, which the old route accepted. A request asking for a whole
     collection goes to `/enqueue-list`. The refusal is explicit rather than silent: dropped
     instead, the request would have answered success for a run over the one document its
     `collection_id` happened to carry.
  3. **An access guard that answers by an explicit list of action names refuses `/enqueue-list`
     until it adds `enqueue-list` to that list.** The refusal is a `403` on the request, which in
     the admin looks like bulk translation silently doing nothing. Guards that answer a predicate
     rather than a list are unaffected.
- **Unchanged:** the single-document route keeps its path and its `enqueue` action, so a host that
  only ever translates one document at a time has nothing to do.
- **The list route takes rules only.** `{ kind: "rule", name }` is a question the server answers
  for each document, so it travels across a list; `{ kind: "leaves", addresses }` is an answer
  already computed for one document, and the list route refuses it.

### auto-translate-source-locale-removed

- **Status:** removed
- **Removed:** 2026-11-27 / PR #271
- **What:** `sourceLocale` in `withAutoTranslate`, and the choice of source on the translation
  routes. Every translation is made from the project's original locale,
  `localization.defaultLocale`.
- **Why:** a translation is measured against the text it was made from. When two locales may each
  be the source of the other, each reads the other as behind forever, and nothing says which one is
  right.
- **Breaking, three ways.**
  1. A collection whose `sourceLocale` names another locale than `localization.defaultLocale`
     refuses to start (`TranslatorConfigError`). One that names the default locale starts with a
     warning that the option is no longer needed.
  2. `source_lng` is removed from `POST {basePath}/enqueue` and `/enqueue-list`: a request that
     sends it, at any value, is refused with `400`. On `POST {basePath}/field` it is optional and,
     when sent, must be the default locale, or the request is refused with `400`.
  3. The bulk panel no longer offers a source, and the field control no longer offers "choose
     another source locale".
- **Migration:** remove `sourceLocale` from `withAutoTranslate`, and stop sending `source_lng` to
  the enqueue routes. A project that translated from another locale makes that locale
  `localization.defaultLocale`.
- **Changing the default locale later:** the former original is not protected. Left in an
  auto-translate collection's `targets`, its text is replaced by machine translation on the next
  save of the new original. Remove it from `targets` first; the plugin warns at start when the
  default locale itself is listed there, and refuses to start when it is the only target left.
  Translations made from a former original keep their records, and the panel names the locale they
  were made from.

## 2026-11-27 — the admin components are reached by name, not by pattern

`exports` published the admin half of the plugin through the pattern `"./client/*"`. A pattern key
matches across `/`, so every built file under `dist/client/` was a resolvable entry point. Five of
them are addresses the plugin actually hands out.

### the-client-pattern-becomes-named-paths

`"./client/*"` is replaced by the subpaths `clientComponentPath` mints and writes into a host's
generated import map:

```
@focus-reactive/payload-plugin-translator/client/app/cache/CacheProvider
@focus-reactive/payload-plugin-translator/client/widgets/translate-document/ui/TranslateDocument.server
@focus-reactive/payload-plugin-translator/client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server
@focus-reactive/payload-plugin-translator/client/widgets/translate-field-control/ui/TranslateFieldControl
@focus-reactive/payload-plugin-translator/client/widgets/translation-status-column/ui/TranslationStatusCell
```

- **Nothing a host configures changes.** Payload writes these strings into `importMap.js` itself,
  from the `path` on each component the plugin registers. A host that has never typed one of
  them — which is every host following the README — upgrades with no edit.
- **Any other deep import under `client/` stops resolving**, with `ERR_PACKAGE_PATH_NOT_EXPORTED`
  rather than a missing file. Nothing under there was ever documented; it was reachable because the
  pattern reached everything. This is the same class of break as
  [a deep import stops resolving](#the-guard-is-asked-about-an-action-and-only-true-allows), filed
  once for the whole tree instead of once per file deleted.
- **Every other file under `client/` becomes internal** — 94 of the 99 the build currently emits.
  Renaming, moving or deleting one is no longer a breaking change and no longer earns an entry
  here.
- **`files` is unchanged.** The tarball still carries all of `dist`; what changed is what resolves.

`src/__tests__/the-client-surface-is-named.test.ts` holds the map and the `clientComponentPath` call
sites to each other, in both directions. Neither `check-types` nor `oxlint` can: the address is
a string literal, and the defect the narrowing makes possible is an export that is missing rather
than an import that is wrong.

- **Since 2026-12-09:** `./client/app/cache/CacheProvider` is `./client/app/cache/CacheProvider.server`,
  and one path is added. See [two-admin-component-paths-change](#two-admin-component-paths-change).

## 2026-12-09 — the public surface is sized by its readers

The root entry point named everything a host, a provider author and a runner author might touch, so
every internal rename was a breaking change and a host could not tell its own half from the other two.
It now names what a host that only calls `translatorPlugin` needs. A provider author imports the rest
from `/provider`, a runner author from `/runner`, and a test of a runner from `/testing`. These
entries are against the last release, `1.0.0-next.25`. The pull request number is not known yet and
is added here when the pull request is opened.

In the tables, `root` is `@focus-reactive/payload-plugin-translator`. Anything not listed here
resolves as before.

### the-entry-points-are-named-by-who-reads-them

- **What:** the root entry point loses seven names to `/provider` and four to `/runner`; `/runner`
  also publishes six names for the first time. `/module` exists and publishes nothing yet, because
  the context a module or a component receives is not designed.
- **Status:** removed (from root); added (the entry points)
- **Removed:** 2026-12-09
- **Replacement:** import from the entry point in the last column. `/testing` is unchanged, and
  `assertTaskRunnerContract` changed its signature
  ([below](#the-runner-takes-authorised-work)).
- **Who this breaks:** a host or a provider that imports one of the eleven moved names from root fails
  to type-check, with `has no exported member`. At run time the names that were types only vanish
  silently; `encodeSegments`, `decodeSegments` and `canEncodeSegments` are values and fail to import.
- **Migration:** change the import path. Nothing else about these names changed.

| Name | Was | Now |
| --- | --- | --- |
| `encodeSegments` | `root` | `@focus-reactive/payload-plugin-translator/provider` |
| `decodeSegments` | `root` | `@focus-reactive/payload-plugin-translator/provider` |
| `canEncodeSegments` | `root` | `@focus-reactive/payload-plugin-translator/provider` |
| `TranslationInput` | `root` | `@focus-reactive/payload-plugin-translator/provider` |
| `TranslationOutput` | `root` | `@focus-reactive/payload-plugin-translator/provider` |
| `TranslationRequest` | `root` | `@focus-reactive/payload-plugin-translator/provider` |
| `TranslationFailureCode` | `root` | `@focus-reactive/payload-plugin-translator/provider` |
| `TaskRunner` | `root` | `@focus-reactive/payload-plugin-translator/runner` |
| `TaskRunnerContext` | `root` | `@focus-reactive/payload-plugin-translator/runner` |
| `RunnerCapabilities` | `root` | `@focus-reactive/payload-plugin-translator/runner` |
| `RequestScope` | `root` | `@focus-reactive/payload-plugin-translator/runner` |
| `AuthorisedWork` | not published | `@focus-reactive/payload-plugin-translator/runner` |
| `AuthorisedHandle` | not published | `@focus-reactive/payload-plugin-translator/runner` |
| `EnqueueAssignment` | not published | `@focus-reactive/payload-plugin-translator/runner` |
| `RunResult` | not published | `@focus-reactive/payload-plugin-translator/runner` |
| `RunRef` | not published | `@focus-reactive/payload-plugin-translator/runner` |
| `TaskEvent` | not published | `@focus-reactive/payload-plugin-translator/runner` |

- **Code refs:**
  - `src/index.ts`, `src/provider/index.ts`, `src/runner/index.ts`, `src/module/index.ts`
  - `package.json` (`exports`)
  - `src/__tests__/public-surface/` (the published set, held to the entry points)

### eleven-names-leave-the-published-set

- **What:** eleven names that were exported from root are published nowhere.
- **Status:** removed
- **Removed:** 2026-12-09
- **Replacement:** in the table. For each of them the replacement compiles against this release.
- **Why:** a name nobody outside the package needs to write is a commitment with no reader. Each one
  is either the shape of an argument that a call site already types, a class a host never needed to
  match on, or a detail of a wire format a hand-written provider never sees.
- **Who this breaks:** a host that named one of these in a type position, or matched an error with
  `instanceof`.
- **Migration:** see each row. The error classes are the one case with a rule rather than a type:
  the error that reaches `onFailed` carries a `code` when a provider failed, so match on `code`, never
  on a class. A provider you write throws any `Error`, or one that carries a `code` from
  `TranslationFailureCode`.

| Name | Use instead |
| --- | --- |
| `FieldTranslationConfig` | write `{ exclude: true }` in the call to `withFieldTranslation`; the type was that argument's shape |
| `JsonSchemaObject` | `ModelRequest["responseSchema"]` |
| `Requester` | nothing; a runner no longer receives one ([below](#the-runner-takes-authorised-work)) |
| `TranslationProvenanceRecord` | the type Payload generates for the provenance collection, in the host's `payload-types.ts` |
| `TranslationProviderError` | read `code` on the error, as above |
| `NoContentError` | `code` equal to `"no-content"` |
| `UnparseableReplyError` | `code` equal to `"unparseable-reply"` |
| `KeySetMismatchError` | `code` equal to `"key-set-mismatch"` |
| `TransportError` | `code` equal to `"transport"` |
| `ProviderConfigurationError` | `code` equal to `"config"` |
| `inlineMarksInstruction` | nothing; it names sections of a wire format that a hand-written provider never sees |

- **Code refs:**
  - `src/index.ts`
  - `src/translation-providers/shared/errors/` (the classes remain inside the package)

### the-runner-takes-authorised-work

- **What:** the shapes a runner author writes against.
- **Status:** changed
- **Changed:** 2026-12-09
- **Replacement:** in the list.
- **Why:** a runner used to receive the four values it needed and the request's own options, and could
  widen a run or leave it without an owner. It now receives work the permission rules were asked
  about, and the plugin keeps what the request asked for and who asked, where only the plugin reads it.
- **Who this breaks:** an author of a `TaskRunnerProvider`, and a host that passes `jobsCollection`.
- **Migration:**
  - `EnqueueAssignment` is `{ work, handle }`. It carried `collectionSlug`, `collectionId`,
    `sourceLng`, `targetLng` and `handle`; read the first four from `work`, and forward `work` to
    `report` unchanged.
  - `AuthorisedWork` exposes four readonly fields: `collectionSlug`, `collectionId`, `sourceLng`,
    `targetLng`. A runner cannot construct one.
  - `RequestScope` is `{ transactionID? }`. `requester` is gone, and `Requester` with it
    ([above](#eleven-names-leave-the-published-set)).
  - `RunnerCapabilities` fields `stop` and `run` are optional; absent means no. A provider that
    declared `{ stop: false, run: false }` may declare `{}`.
  - `PayloadJobsRunnerOptions.jobsCollection` is removed: Payload hard-codes the jobs collection
    to `payload-jobs`, so the runner always uses that one. Delete the option.
  - `assertTaskRunnerContract(name, make, provider)` takes the provider, where it took
    `RunnerCapabilities`. Pass the provider; the suite reads its `capabilities` and checks the
    runner implements what the provider declares.
- **Code refs:**
  - `src/server/modules/task-runner/types.ts` (`EnqueueAssignment`, `RunRef`, `RunResult`, `TaskEvent`)
  - `src/server/shared/access/authorised.ts` (`AuthorisedWork`, `AuthorisedHandle`)
  - `src/server/modules/task-runner/RunnerCapabilities.ts`
  - `src/server/shared/payload/RequestScope.shapes.ts`
  - `src/testing/TaskRunner.invariants.ts`

### the-provider-and-lifecycle-shapes-change

- **What:** three shapes that keep their name.
- **Status:** changed
- **Changed:** 2026-12-09
- **Replacement:** in the list.
- **Who this breaks:** a provider with a custom `systemPrompt`; a host that read `task.handle` as
  possibly missing; a host that relied on the call budget of the `json_object` structured output.
- **Migration:**
  - `SystemPromptContext.sourceLang` and `targetLang` are `sourceLng` and `targetLng`, as every other
    place in the package spells a language.
  - `TranslationTask.handle` is required, not optional, and every lifecycle callback carries it.
    Delete a check that it exists.
  - `OPENAI_CALL_BUDGET.json_object.maxEntries` is 22 000, where it was 100 000. It now equals
    `maxCharacters`, since a call cannot hold more entries than characters. A host that read the
    constant sees the new number; `assertCallBudgetIsHonest` checks a budget against the model you
    ship.
- **Code refs:**
  - `src/translation-providers/shared/buildSystemPrompt.ts`
  - `src/server/modules/lifecycle/types.ts`
  - `src/translation-providers/openai/OpenAICallBudget.ts`

### the-plugin-answers-translate-and-the-module-answers-the-rest

- **What:** `translatorPlugin({ access })` answers one right, `translate`. The other three,
  `translateInBulk`, `publish` and `manageJobs`, are answered at `documentTranslation({ access })`,
  and the module refuses to be listed without them.
- **Status:** changed
- **Changed:** 2026-12-09
- **Replacement:** move three keys from one call to the other, as below.
- **Why:** three of the four rights are asked only by the document-translation module. Answered at
  the plugin, a host that never listed the module still had to name them, and a module added later
  silently inherited whatever they said.
- **Who this breaks:** every host. `documentTranslation()` with no argument now throws at the call and
  names the unanswered rights. `TranslatorAccess` is `{ translate }`, so an object literal with four
  keys no longer type-checks at `translatorPlugin`. A variable holding all four keys, passed to both
  places, still works: extra keys are ignored at run time.
- **Migration:**

```ts
// before
translatorPlugin({
  access: { translate, translateInBulk, publish, manageJobs },
  modules: [documentTranslation()],
});

// after
translatorPlugin({
  access: { translate },
  modules: [documentTranslation({ access: { translateInBulk, publish, manageJobs } })],
});
```

- **What a person will notice:** nothing, when each gate is moved unchanged. A right is asked when the
  request is made, not when queued work runs.
- **Code refs:**
  - `src/types/TranslatorAccess.types.ts`, `src/types/DocumentTranslationAccess.types.ts`
  - `src/composition/modules/documentTranslation.ts` (the refusal)
  - `src/plugin.ts` (`refuseAnUnusableConfig`)

### two-admin-component-paths-change

- **What:** `exports` gains `./client/shared/ui/GuardedTarget/GuardedTarget.server`, and
  `./client/app/cache/CacheProvider` becomes `./client/app/cache/CacheProvider.server`.
- **Status:** changed
- **Changed:** 2026-12-09
- **Replacement:** regenerate the host's import map. The entry
  [the-client-pattern-becomes-named-paths](#the-client-pattern-becomes-named-paths) lists the old path.
- **Why:** every control the plugin draws in the admin is now guarded through one wrapper
  (`GuardedTarget.server`), and the provider that carries the admin's configuration is registered
  as a server component (`CacheProvider.server`).
- **Who this breaks:** a host whose generated `importMap.js` is committed and not regenerated. Payload
  writes both strings itself from the `path` on each registered component, so a host that regenerates
  needs no edit.
- **Migration:** run `payload generate:importmap`, and commit the result.

### a-route-payload-would-answer-elsewhere-is-refused

- **What:** a plugin route whose first path segment Payload's router reads as a collection, or as a
  path starting with `globals`, is never reached, because Payload reads those before it reads
  endpoints. The plugin now says so: it refuses to start when the clash is with a collection in the
  config, and logs an error and records the route as cut off when the collection only exists at
  start-up, as another plugin's.
- **Status:** added
- **Changed:** 2026-12-09
- **Replacement:** none; the message names what to change: the `basePath`, the name of the module, or
  the collection.
- **Who this breaks:** a host whose `basePath` (default `/translator`) begins with the slug of one of
  its collections or with `globals`, and a host with `basePath` `""` and a module or collection named
  like a route's first segment. Before, Payload answered that route itself and nothing said why.
- **Code refs:**
  - `src/server/modules/plugin-config/routerDispatchClash.ts`
  - `src/server/modules/plugin-config/RouterDispatch.ts`

## 2026-12-10 — a document is addressed by its kind

Four public types stop describing a document as a collection slug and an id, and carry an address
that is either a collection document or a global. Narrowing on `kind` is the whole migration for
each.

### translation-task-carries-the-address

- **What:** `TranslationTask`, the argument of every lifecycle callback, is the address of the
  document spread together with the locale pair and the handle. `collection` and `id` exist only on
  the variant whose `kind` is `"collection"`.
- **Status:** changed
- **Changed:** 2026-12-10
- **Replacement:** narrow on `task.kind` before reading `task.collection` and `task.id`.
- **Who this breaks:** a host that reads `task.collection` or `task.id` in `onQueued`, `onCompleted`,
  `onFailed`, `onAbandoned` or `onCancelled`. The compiler names every site.
- **Migration:**

```ts
// before
onCompleted: (task) => log(`${task.collection}/${task.id}`);

// after
onCompleted: (task) => {
  if (task.kind === "collection") log(`${task.collection}/${task.id}`);
};
```

- **What a person will notice:** nothing, for a project that lists collections only.
- **Code refs:** `src/server/modules/lifecycle/types.ts`

### the-runner-work-carries-the-address

- **What:** `AuthorisedWork`, `RunAssignment` and `EnqueueAssignment.work` carry `document`, the
  address of the document, in place of `collectionSlug` and `collectionId`. A custom runner reads
  `work.document`; it never forwards the document by hand, because it hands the work back whole.
- **Status:** changed
- **Changed:** 2026-12-10
- **Replacement:** `work.document`, narrowed on `kind`.
- **Who this breaks:** a custom runner, or a test of one, that reads `work.collectionSlug` or
  `work.collectionId` to name a handle or a log line. A runner that only forwards the work is
  unaffected.
- **Migration:** replace `work.collectionId` with `work.document.id` after narrowing on
  `work.document.kind === "collection"`.
- **Code refs:**
  - `src/server/shared/access/authorised.ts`
  - `src/server/modules/task-runner/types.ts`

### the-prompt-context-carries-the-address

- **What:** `SystemPromptContext.document` is the address union. A builder that reads
  `document.collection` without narrowing no longer compiles.
- **Status:** changed
- **Changed:** 2026-12-10
- **Replacement:** narrow on `document.kind`; the collection variant keeps `collection` and `id`.
- **Who this breaks:** a `systemPrompt` builder that reads the document's collection or id, for
  example to read the CMS for the prompt it answers.
- **Migration:**

```ts
// before
systemPrompt: ({ document, defaultPrompt }) => `${defaultPrompt} ${document.collection}`;

// after
systemPrompt: ({ document, defaultPrompt }) =>
  document.kind === "collection" ? `${defaultPrompt} ${document.collection}` : defaultPrompt;
```

- **Code refs:** `src/translation-providers/shared/buildSystemPrompt.ts`

### the-provider-request-carries-the-address

- **What:** `TranslationRequest.document`, the second argument of `TranslationProvider.translate`,
  is the address union, as `SystemPromptContext.document` is.
- **Status:** changed
- **Changed:** 2026-12-10
- **Replacement:** narrow on `request.document.kind` before reading `collection` and `id`.
- **Who this breaks:** a host-written `TranslationProvider` that reads the document's collection or
  id from the request.
- **Migration:** as [the-prompt-context-carries-the-address](#the-prompt-context-carries-the-address).
- **Code refs:** `src/core/domain/translation-providers/TranslationProvider.interface.ts`

### reserved-first-segment-global

- **What:** the first path segment `global` is reserved for the routes of a translated global
  (`/global/:global_slug/...`), so a module cannot be named `global`.
- **Status:** added
- **Changed:** 2026-12-10
- **Replacement:** a module that was named `global` takes another name; the name of a module is the
  first segment of each of its routes.
- **Who this breaks:** a host-written module named `global`. The plugin stops at start-up and names
  the module, rather than serving two routes under one path.
- **Code refs:** `src/server/modules/plugin-config/builtInNames.ts`
