Build step: ./2026-12-09-the-narrow-module-context.design.md #1

# Modules run on the narrow context (build step 1 of the narrow module and component context)

## Requirements / Task restatement

The design `./2026-12-09-the-narrow-module-context.design.md` decided the context that a hand-written
`TranslationModule` receives, and sequenced five build steps. This contract is **build step 1 only**:
"Modules on the narrow context". Its design-level requirements are R10 (exactly one place registers
a module's route, and it is behind a named right) and R2 (the built-ins stand on the context, each
leftover named); the step's `covers` line is "R10, R2".

What the step builds, in the design's own words, condensed:

- a go/no-go for loading Payload's own `path-to-regexp` in a production build, before anything else
  in the step ships;
- a per-module `ModuleContext` (own keys `settings`, `collections`, `addRoute`, `rightCheck`) with
  `addRoute` as the only door for a route, wrapped by the plugin (401, named right, error handler);
- a right table (frozen, own keys) with one resolver for `{ module, right }`, refusing an unknown or
  foreign reference at setup, used by routes, `rightCheck` and the three in-handler checks;
- the reserved `translator` and `translator:*` names and the reserved first route segments, in one
  names file; the hand-written name grammar; the plugin-private built-in registry with frozen
  built-ins and a refusing `setup`;
- the route path grammar and the overlap refusal, replacing `routeKey` and `DuplicateEndpointError`;
  the module path prefix (`/{name}` for a hand-written module, none for a built-in);
- the router-dispatch check (refuse at config time, cut off and log at `onInit`), the per-plugin
  `RouteCutOff` record, and the cache provider turned into a server component that reads it;
- the host-coverage check with Payload's own matcher; abilities read from the routes that registered;
  `registerEndpoints` before the admin providers; the status column reading `abilities.listState`;
- the narrowing of hook data (`toChainMember`), the `TranslationModule` JSDoc of D7, refusal of a
  promise-returning `setup`; all eleven built-in routes moved to `ModuleRoute` with references;
  `withAccessCheck`, `ASKED_BY` and `addEndpoints` deleted; the builder split; one shim (the built-in
  `documentTranslation()` reads its rights from the plugin's four-key `access`), removed in step 3.

Nothing is published by this step: no name reaches `src/index.ts`, and the package gains no
`./module` export (steps 4 and 5). Not in this step: the guarded wrapper, slots, columns, `props`,
`needs` and the panel request (step 2); `documentTranslation({ access })`, `TranslatorAccess` narrowed
and the `DEPRECATIONS.md` lines (step 3); the README (parent step 5). The design and its review
report are adopted as settled input; this contract does not reopen them.

## What already exists — platform · installed · project · verdict

- Platform and installed libraries: `path-to-regexp` 6.3.0 is installed under Payload 3.90.1 and is
  the matcher Payload's router runs (`handleEndpoints.js`); it is not a dependency of this package
  and must not become one. `createLocalReq`, `executeAuthStrategies` and `sanitizeLocales` belong to
  step 2. Nothing else new is built from outside the repository.
- Project: `PluginConfigBuilder.ts` (205 lines) already buffers every contribution and writes only in
  `applyTo`; `routeKey.ts` and `DuplicateEndpointError.ts` compare exact strings; `abilities.ts` reads
  the plugin's own list before endpoints are registered; `withAccessCheck` and `ASKED_BY`
  (`shared/access/capabilities.ts`) hold the per-route right; `config.onInit` is chained by the runner
  provider and by stored-once, so a plugin `onInit` composes with existing ones. Tests that boot the
  plugin on a plain config object exist (`everyRegisteredRouteIsGuarded.test.ts`,
  `theAdminIsToldWhatRegistered.test.ts`, `translatorKitSource.boot.test.ts`); tests that boot a real
  Payload live in `apps/dev/src/integration/translator` (local only: `test:integration`).
- Verdict: the step extends existing seams (builder, abilities, the access wrapper); no precedent for
  a per-member context exists, and the design supplies it.

## Decisions

Placement and abstractions are decided by the design and adopted. Decisions this contract adds:

- **Scope is the design's step 1 as written, with its guards.** Chosen: every guard the design lists
  under "Guarded by" for D1, D2, D3 (steps 1 and 3 share four tests; the part that needs
  `documentTranslation({ access })` goes to step 3), D5, D6 and D7 as marked "build step 1", plus the
  step's own signal. Lost: splitting the step (go/no-go and names first, routes later). It loses
  because the design states the step reverts as one unit and the pinned map, the registered-pair
  baseline and the abilities rule only make sense once every route moved.
- **The go/no-go runs first and again at the end.** Chosen: `hostCoverage.ts` alone, wired into
  `apps/dev`, built and started three ways, before the rest of the step. Lost: running it only at
  the end. It loses because a failure changes the design (fallback in Open questions) and the rest of
  the step would be built on it.
- **Baseline captured before any edit.** The registered method and path pairs of the untouched tree
  are recorded in `## Pre-flight` and become the expected side of a pinned test; "identical before
  and after" is then a test, not a recollection.
- **Test doubles are named, and each walked scenario has one that can express it** (table below).
  Chosen: three kinds. (a) The existing plain-config boot, `translatorPlugin(options)(config)`,
  extended with host `endpoints` (including a method written `"GET"`), extra `collections` (a later
  plugin's, a collection named `constructor`), `settings.basePath` of `""`, and a second applied
  plugin. (b) An `onInit` double: the `onInit` the plugin left on the config, called with a fake
  `payload` that holds `collections` as a plain object and a `logger` with `error` and `warn`
  spies, so a collection that appears after config time (a later plugin, Payload's own
  `payload-preferences`) is expressible. (c) A real Payload in `apps/dev` for what a fake cannot say:
  Payload discarding an `onInit` throw and answering the second request, and the production build.
  Lost: using only (a) and (b). It loses because the one finding that reopened the design (round 4,
  finding 1) is about Payload's own behaviour after a throw, which no fake of ours can state.
- **The cache provider keeps one client component and gains a server component**, and the package
  `exports` follow the `.server` pattern the widgets already use: the new key is
  `./client/app/cache/CacheProvider.server`, and the key `the-client-surface-is-named.test.ts` finds
  unminted is removed. Lost: keeping the old key and putting the server code behind it. It loses
  because that test requires `exports` to carry exactly the addresses the code mints, and a client
  component and a server component cannot share one address. This is the only `package.json` change
  of the step, and it moves a `./client/*` key (R7 is out of scope; flagged in Open questions).
- **The warning that names components needing a module cannot be built in this step.** `needs` does not
  exist on `TranslationComponent` until step 2 (the design places it there). Chosen: in this step the
  coverage warning and the cut-off error name the host endpoint, the module and its routes, and a
  single seam `componentsNeeding(module)` returns an empty list; step 2 fills it and carries the
  criterion. Lost: adding `needs` here. It loses because that moves step 2's defect-7 refusal into step
  1 and makes step 1 stop reverting alone.
- **No `[blocking]` question is open.** The owner's undecided assumptions are carried below as
  non-blocking with the design's choice as the recommended answer, and the step is built on them.

### Scenario → criterion → double

Scenario ids are those of the design's review report (`./2026-12-09-the-narrow-module-context.seam-trace.md`,
rounds 1 to 4). A scenario that is about a guarded component, the panel request, `props` or `needs`
belongs to step 2 and is listed as out.

| Scenario | Inside step 1 | Criterion | Double |
|---|---|---|---|
| W1 built-ins beside host prefixes | yes | AC6, AC9, AC11, AC12 | (a) |
| W2 a-c, W3 a-c f g config-time dispatch | yes | AC13 | (a) |
| W2 d, W3 d e startup-only clash | yes | AC14, AC15 | (b), (c) |
| W4 0a-0b matcher resolution | yes | AC1, AC2 | real build (c) |
| W4 1-5 coverage (H1, H2, H2', H7, H8) | yes, minus component naming | AC16 | (a) |
| W5 JS `props` walk, W6 locale, W7 memo | no, step 2 | none here | none here |
| V1 grammar and prefixes | yes (superseded by W1) | AC4, AC9 | (a) |
| V2 H3 `/:tenant/:rest*`, H4 uppercase host path, H5, H6 | yes | AC16 | (a) |
| V3 `basePath: ""` with a module named like a collection | yes (superseded by W3) | AC13 | (a) |
| V4, V5, V6, V7 | no, step 2 | none here | none here |
| V8 afterSave under drafts and a transactional runner | yes | AC20 | run-chain double with a transaction |
| U1, T1 audit module, typo in `rightCheck`, guarded route | yes | AC7, AC8 | (a) |
| U2, U3, T2, T6 slot, column, gate in the panel | no, step 2 | none here | none here |
| U4, T4 host endpoint over a plugin route | yes | AC10, AC16 | (a) |
| U5, T5 right named `translate`, module named `translator` | yes | AC4, AC7 | (a) |
| U6, T7 built-in copied, reflected, renamed | yes | AC5 | (a) |
| U7 afterSave, two runners | yes | AC20 | run-chain double |
| U8, T8 one class instance, two overlapping runs | yes | AC19 | run-chain double with two held runs |
| T3 component listed without its module | no, step 2 | none here | none here |
| Growth G-a, G-c, G-d | yes | AC3, AC11, AC17 | (a) |
| Growth G-b | no, step 2 | none here | none here |

## Acceptance Criteria

Commands run from `packages/payload-plugin-translator` unless a path says otherwise. "The module
tests" means `bunx vitest run <files named>`; each named file is created by this step. A criterion
about a thing that must change must fail on the untouched tree, because its test file does not exist
yet; the three invariants (AC24, AC25, AC26) pass or hold their recorded baseline now.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R10 | `hostCoverage.ts` loads `path-to-regexp` through `createRequire(import.meta.resolve("payload"))`, never through `payload/package.json`, and `package.json` gains no `path-to-regexp` dependency | `bunx vitest run src/server/modules/plugin-config/__tests__/hostCoverage.resolution.test.ts`: loaded version equals the one resolved from Payload's entry; the source holds no `payload/package.json` specifier; `package.json` dependencies and peers carry no `path-to-regexp` | exit 0, all three cases run |
| AC2 | R10 | The production-build go/no-go holds, at the start of the step and again at its end: `apps/dev` built and started under webpack, under Turbopack, and once with `output: "standalone"` boots without a `TranslatorConfigError` and answers `GET {basePath}/list-state/posts` with 200 for a signed-in user | in `apps/dev`: `next build && next start`, per bundler, then once with `output: "standalone"`; a signed-in `curl` of `/api/translator/list-state/posts`; the three outcomes written in `## Pre-flight` at the start and in the closing note at the end | three runs, each boots and answers 200; a failure stops the step and takes the fallback in Open questions |
| AC3 | R10, R2 | One names file holds every built-in and internal module name and the reserved route segments; every name carries the `translator:` prefix; every built-in route's first segment is a literal in the reserved set; the set is pinned (10 in use, 29 spare, and `translator`: 40 names), so a change shows as a diff | `bunx vitest run src/server/modules/plugin-config/__tests__/builtInNames.test.ts` | exit 0; the pinned copy lists exactly the 40 names |
| AC4 | R10 | A hand-written module name that is not one lowercase path segment (`Audit`, `@acme/audit`, `a/b`), or is `translator`, starts with `translator:`, or is in the reserved set (`run`, `jobs`, `glossary`), refuses at startup with `TranslatorConfigError` naming the rule; `audit` and `terms` pass; a `setup` that returns a promise refuses | `bunx vitest run src/server/modules/plugin-config/__tests__/moduleNames.boot.test.ts` | exit 0; each refused name asserts the error class and the rule named in the message |
| AC5 | R2 | The built-in registry is closed: `Reflect.ownKeys(documentTranslation(options))` is exactly `["name", "rights", "setup"]` (no symbol) and the object is frozen; a spread that keeps the name refuses; a renamed spread refuses through the copied `setup` ("a built-in module was copied"); a module in the `translator` space the registry did not mint refuses; a hand-written module's `setup` receives a context whose own keys are exactly `settings`, `collections`, `addRoute`, `rightCheck`, with `settings` equal to `{ basePath }` holding the normalised value (`""` stays `""`) and `collections` the managed slugs | `bunx vitest run src/server/modules/plugin-config/__tests__/builtInRegistry.test.ts` | exit 0; the keys are compared with `toEqual` on the exact array |
| AC6 | R10 | The right table resolves one reference form: a module right named `translate` resolves to that module's gate (a staff user is refused at a route that asks `{ module: "glossary", right: "translate" }` while the plugin's own `translate` admits staff); `{ module: "audit", right: "constructor" }` and `__proto__` resolve to nothing; mutating a `rights` object after setup changes nothing; a gate in `rights` that is not a function refuses | `bunx vitest run src/server/modules/plugin-config/__tests__/rightTable.boot.test.ts` | exit 0 |
| AC7 | R10 | A reference to another module's right, or to an unknown right, refuses at setup, from `addRoute` and from `rightCheck` alike (`rightCheck({ module: "audit", right: "exprtAudit" })`); a route's `module` may only be its own name or `translator` | same file as AC6, cases named `refuses a foreign reference` and `refuses an unknown right` | exit 0; both cases run |
| AC8 | R10 | A route added through `addRoute` is answered 401 without a user, then the named right decides (a throwing gate answers 403), then `withErrorHandler` (an `APIError` keeps its status, anything else is a sanitised 500); a handler that returns no `Response` is a 500; a navigation signal thrown by a gate reaches the framework; `ed` (staff) gets 403 and `ana` (admin) gets 200 on `GET /translator/audit/export` | `bunx vitest run src/server/modules/plugin-config/__tests__/guardedRoute.test.ts` and `src/server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts` (extended with a hand-written module) | exit 0; the navigation case still reaches every registered route |
| AC9 | R10 | A host module's route is served at `{basePath}/{name}{path}`; a built-in's route directly under `{basePath}`; with the eleven built-ins plus `audit` (`GET /export`) and `terms` (`GET /:term`, `POST /:term`) every registered path starts with `{basePath}` plus its module's prefix (none for a built-in) and no pair overlaps; `src/types/wire/endpoints.ts` is unchanged | `bunx vitest run src/server/modules/plugin-config/__tests__/modulePathPrefix.test.ts` and `everyRegisteredRouteIsGuarded.test.ts`; `git diff --stat -- src/types/wire/endpoints.ts` | exit 0; the diff is empty |
| AC10 | R10 | Path grammar refusals, each `TranslatorConfigError`: trailing slash, uppercase, a modifier, `//`, `..`; overlap refusals: `GET /:x/:y` beside `GET /list-state/:collection_slug`, the same route twice, within one module and between two built-ins, whatever the order of `modules`; `DuplicateEndpointError` and `routeKey` are replaced | `bunx vitest run src/server/modules/plugin-config/__tests__/routePaths.boot.test.ts`; `grep -rn "DuplicateEndpointError\|routeKey" src --include=*.ts` | exit 0; the grep finds no match outside tests that assert the old names are gone |
| AC11 | R10 | The overlap rule agrees with the installed matcher: over the eleven built-in routes and sample URLs the rule's answer equals path-to-regexp's `match` (`sensitive: false`, `end: true`, `strict: false`); a new built-in route nested under a reserved segment (`/run/...`) or taking a spare one (`/retry`) cannot meet a host module route | `bunx vitest run src/server/modules/plugin-config/__tests__/routeOverlap.conformance.test.ts` | exit 0 |
| AC12 | R2 | The pinned map of every built-in factory to its routes (method, path) and each route's right reference matches the recorded baseline; its failure message says that moving a route into a separately listed built-in, or folding one, is a major unless the listed factory keeps the route under its right | `bunx vitest run src/server/modules/plugin-config/__tests__/builtInRoutes.pin.test.ts` | exit 0; the test's message string is asserted |
| AC13 | R10 | Config-time router-dispatch refusals name the right thing. Naming `basePath`: `"/translator"` beside collection `translator`, `"/ext/translator"` beside `ext`, `"/globalsearch"`, `"/constructor"`, `basePath: ""` with a collection named like a built-in first segment (`document`). Naming the module: `basePath: ""` with collection `terms` and module `terms`, module `globalsearch`, module `globals`, module `constructor`. Boots: collection `jobs` under `basePath: ""` (no registered route starts with `jobs`), module `access` with `GET /check`, a module `terms` with `GET /:term` beside the built-ins | `bunx vitest run src/server/modules/plugin-config/__tests__/routerDispatchClash.boot.test.ts` | exit 0; each refusal asserts the module or `basePath` in the message |
| AC14 | R10 | A clash visible only at `onInit` does not throw: for the default `basePath` beside a collection `translator` added by a later plugin, for module `audit` beside a later `audit` collection, and for module `payload-preferences`, `onInit` resolves, `RouteCutOff` lists exactly the clashing routes (method and full path), `payload.logger.error` is called once per clashing first segment with a message naming the collection and `basePath` (or the module) and the three ways out, and two plugin calls in one process keep separate records; when `onInit` never ran, the record stays empty | `bunx vitest run src/server/modules/plugin-config/__tests__/routeCutOff.onInit.test.ts` | exit 0; the logger spy counts one call per segment |
| AC15 | R10 | On a real Payload, a later plugin that adds collection `translator` beside the default `basePath` boots; two consecutive requests both succeed (no 500 on the first); abilities are false for exactly the cut-off routes and true for the rest; one error is logged naming `basePath` and the collection | in `apps/dev`: `bun run test:integration:sqlite -- src/integration/translator/a-clash-found-at-init.int.test.ts` | exit 0; local only, so it is run before the step closes |
| AC16 | R10 | The server cache provider reads `RouteCutOff` at render and hands the client `CacheProvider` the abilities of the registered routes minus the cut-off ones, from the first render; `Abilities` gains `listState`; the built-in controls that read abilities (`RowControls`, `RunControls`, `TranslateAllLocales`, `PickFields`, `WholeDocument`, `IntoSection`) and the status column render nothing when their ability is false; the `exports` key is `./client/app/cache/CacheProvider.server` | `bunx vitest run src/client/app/cache/__tests__/CacheProvider.server.test.tsx` and `src/__tests__/the-client-surface-is-named.test.ts`; the control tests in the table named in the file | exit 0; each named control has a case |
| AC17 | R10 | Host coverage by Payload's own `match`: `/translator/:rest*`, `/translator/(.*)`, `/translator/:rest(.*)`, `/:tenant/:rest*` and a host route equal to a plugin route each cover (the plugin route is not registered, absent from abilities, a warning names the host endpoint and the module route); `:slug([a-z_]+)`, `_:slug`, a literal that matches only through the plugin's own matcher, and `:id(\\d+)` are partial (the route stays, a warning names both); `/translator/*rest` throws in `match` and is unclassified (kept, warned); a host path with a custom pattern under `basePath` is warned as unclassified; a JavaScript host's `{ method: "GET", path: "/translator/:rest*" }` leaves every plugin route registered; a pattern covers only when it accepts the fixed segment `Aa0-._~%20` | `bunx vitest run src/server/modules/plugin-config/__tests__/hostCoverage.test.ts` | exit 0; one case per path form named here |
| AC18 | R10 | Registration order and abilities: host endpoints are compared before the admin providers are attached; abilities come from the routes that registered (and `listState` from `GET /list-state/:collection_slug`); the registered set of method and path pairs equals the baseline in `## Pre-flight` and no pair overlaps | `bunx vitest run src/server/modules/plugin-config/__tests__/theAdminIsToldWhatRegistered.test.ts src/server/modules/plugin-config/__tests__/abilities.test.ts src/server/modules/plugin-config/__tests__/registeredPairs.baseline.test.ts` | exit 0 |
| AC19 | R2 | Hook data is narrowed: a hand-written module receives exactly the published keys, with no `leaves`, `scope` or `previousAttempts`; `AfterSave.moduleState` is exactly the object that module's own `beforeTranslation` returned in this attempt (`{}` when none), never another module's; its contribution is kept only under its own name; hooks run on the original instance so a class's `this` is the instance; two overlapping runs on one class-form instance, whose hooks read `this`, each read their own `moduleState` and never provenance's key; the mapper's output satisfies the internal hook types (`ModuleHooks.types.ts`) | `bunx vitest run src/server/modules/translation-run/__tests__/narrowedHookData.test.ts src/server/modules/translation-run/__tests__/oneInstanceTwoRuns.test.ts`; `bun run check-types` for the type case | exit 0; the type case adds no error to the baseline set |
| AC20 | R2 | The hook behaviour the `TranslationModule` JSDoc promises holds, and the JSDoc says it: `afterSave` runs once the target locale is saved, before publishing and before later modules, and only when something was sent; it is not called on a later attempt that sends nothing; under the default runner a throw is logged under the module's name and the run continues without its contribution; under a runner that supplies a transaction a throw fails the attempt and rolls back its save while the module's own writes stay; the JSDoc source holds the sentences on retries running out, throw behaviour per runner, one instance per concurrent run, reading the saved locale with `draft: true`, reads and writes under a transactional runner, and the name grammar | `bunx vitest run src/server/modules/translation-run/__tests__/afterSaveContract.test.ts`; the JSDoc case reads `src/server/modules/plugin-config/TranslationModule.interface.ts` for each sentence | exit 0; each sentence is a named assertion |
| AC21 | R10 | The three in-handler checks ask through `rightCheck` and behave as before: `publish` (`enqueue-translation/handler.ts`), `manageJobs` (`shared/access/authorisedHandles.ts`), `translateInBulk` (`cancel/handler.ts`); the shim reads `documentTranslation()`'s rights from the four-key `access`, so a refusing gate refuses each route | `bunx vitest run src/server/features src/server/shared/access src/__tests__/plugin.access.test.ts` | exit 0, no test removed or loosened |
| AC22 | R10 | `withAccessCheck`, `ASKED_BY`, `addEndpoints` and `capabilityOf` are gone from `src`; exactly one `raw-endpoint` allowance remains, in `guardedRoute.ts` | `grep -rn "withAccessCheck\|ASKED_BY\|addEndpoints\|capabilityOf" src --include=*.ts --include=*.tsx`; `bun run check-security` from the repository root | grep finds nothing; the security check exits 0 with one allowance, not nine |
| AC23 | — | The builder is split so each file stays under the size ceilings: `PluginConfigBuilder.ts` leaves the frozen list or shrinks, and the files named in the design exist (`RightTable.ts`, `guardedRoute.ts`, `routeOverlap.ts`, `hostCoverage.ts`, `routerDispatchClash.ts`, `modulePathPrefix.ts`, `builtInRegistry.ts`, `builtInNames.ts`, `moduleContextFor.ts`, `componentContextFor.ts`, `RouteCutOff.ts`) | `bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts src/__tests__/a-types-file-holds-only-types.test.ts`; `ls` of the files | exit 0; no new entry in the frozen list |
| AC24 | — | Nothing is published: `src/index.ts` is unchanged and no `./module` export exists; the only `package.json` change is the cache provider key of AC16 | `git diff --stat -- src/index.ts package.json` | `src/index.ts` absent from the diff; `package.json` shows only the one `exports` key swap |
| AC25 | — | No test outside this step turns red: the failing set after the step equals the baseline (the five public-surface guards recorded in `## Pre-flight`) and no test is removed, skipped or loosened | `bun run test` in the package, then `git diff -U0 -- '*.test.ts' '*.test.tsx'` for removed or skipped cases | the failing tests are exactly the recorded five; the diff removes no assertion |
| AC26 | — | No new type error or lint error: the `check-types` errors are exactly the eight baseline lines (all in `src/__tests__/public-surface`) and lint reports 0 errors | `bun run check-types`; `bun run lint` | the same eight lines; "0 errors" |

## Pre-flight

Run on the untouched tree (branch `refactor/translator-public-surface`, HEAD `97af63069`).

- Baseline of the registered pairs (plain-config boot, provenance on, both built-in modules, runner with run and stop): `delete /translator/cancel`, `get /translator/collection/:collection_slug`, `get /translator/document-state/:collection_slug/:collection_id`, `get /translator/document/:collection_slug/:collection_id`, `get /translator/list-state/:collection_slug`, `get /translator/stale/:collection_slug/:collection_id`, `post /translator/enqueue`, `post /translator/enqueue-list`, `post /translator/field`, `post /translator/run/:collection_slug/:collection_id`, `post /translator/stale/dismiss`. Eleven pairs, none overlapping. These are the expected side of `registeredPairs.baseline.test.ts` and of the pinned map (AC12, AC18).
- AC1, AC3 to AC21, AC23: the named test file does not exist; `vitest run <file>` finds no test. Classification: change, fails now.
- AC2: `hostCoverage.ts` does not exist, so the three builds cannot run against it. Classification: change; starts `not-verified` and is run as the step's first action, then at its end.
- AC15: the integration file does not exist and the run is local only. Classification: change; starts `not-verified` until run locally.
- AC22: `grep -rn "withAccessCheck\|ASKED_BY\|addEndpoints\|capabilityOf" src` finds matches now (`capabilities.ts`, `PluginConfigBuilder.ts`, the route factories); the security check passes now with its present allowances. Classification: change for the grep, invariant for the security check.
- AC24: `git diff --stat -- src/index.ts package.json` is empty now. Classification: invariant.
- AC25: `bun run test` ends `5 failed | 4008 passed | 16 skipped (4029)`. The five failures are in `src/__tests__/public-surface/the-published-set-is-written-down.test.ts` (`index.ts`, `provider/index.ts`, `runner/index.ts` lists) and `an-implementer-can-name-every-type.test.ts` (two cases). They are guards written ahead of the parent's layout step: `src/provider` and `src/runner` do not exist yet. Classification: invariant on the recorded set; the red state predates this step and is not this step's to fix (reported in Open questions).
- AC26: `bun run check-types` ends with exactly eight errors, all in `src/__tests__/public-surface` (`Cannot find module '.../provider'` and `'.../runner'`, and four `'value' is of type 'unknown'` in `provider-by-hand.scenario.ts`), the same cause as the five test failures. `bun run lint` ends `Found 190 warnings and 0 errors`. `bun run check-security` (repository root) ends `passed`. Classification: invariant on the recorded baseline.

## Risk notes

High risk. The step rewrites the only seam through which a route is guarded: every one of the eleven
built-in routes moves to a new registration path, so a mistake in the wrapper is an unguarded
endpoint, not a visible break. It touches shared code (builder, abilities, the access wrapper), data
the admin reads (abilities, the cache provider), and the boot of every host. Consequences for the
phases that follow: the regression sweep after the build names what was searched and how many call
sites were read; three review angles run on the diff, one of them on security (the plugin-security
policy: guard API, the single raw-endpoint allowance, outbound and rendering unchanged); and the
step does not close before AC2 and AC15, which need a real build and a real Payload, have been run.

Things that could go wrong, beyond the criteria:

- Payload discards an `onInit` throw and retries `init` without `onInit`; `onInit` must therefore
  never throw for a clash and must compose with the `onInit` the runner and stored-once already
  chain (AC14, AC15).
- A production bundle may not resolve the matcher; the fallback decides what a failure costs (Open
  questions). The go/no-go is first for that reason.
- Moving routes can change their address; AC9, AC12 and AC18 hold the addresses.
- The server cache provider changes how the admin receives abilities on every page; AC16 holds the
  first render.

## Open questions

All carry the design's choice as the recommended answer. None blocks the build.

- [non-blocking] Module names are one lowercase path segment, `[a-z0-9][a-z0-9_-]*`, because the name is
  also the first segment of the module's routes. Recommended: yes, as designed; widening later may
  never add uppercase or `/`.
- [non-blocking] A reserved list of 29 spare first-segment names (`abilities admin batch bulk
  collections config documents fields glossary health job jobs locale locales provenance publish
  queue retry review runs settings state status translate translation translations usage webhook
  webhooks`), beside the 10 in use and `translator`. Recommended: keep the list as it stands and let
  the owner edit it before 1.0; after 1.0 growing it is a major.
- [non-blocking] The collection-clash check looks only at routes that actually register. Cost: with an
  empty `basePath`, a minor release that starts using a reserved name a host has as a collection slug
  stops that host's start after the upgrade. Recommended: as designed (the owner's answer), with the
  reserved set listed in the README.
- [non-blocking] The admin-side check uses the default locale and built-in controls do not send
  `?locale`. The panel request is built in step 2, so no criterion of this step depends on it;
  recorded here because the owner listed it. Recommended: as designed; rights are per document, so no
  built-in gate reads the locale.
- [non-blocking] A host-written component whose `needs` includes a module with a cut-off route is named
  in the error but stays visible. In this step `needs` does not exist yet, so the error names the
  host endpoint, the module and its routes, and the seam that lists components returns none (see
  Decisions). Recommended: as designed; hiding such a component would need the guarded wrapper to
  read the cut-off record and `needs`, which is step 2.
- [non-blocking] The cut-off error text offers three ways out: rename the module, change `basePath`, or
  rename the collection. Recommended: as designed, because the collection may belong to another
  plugin and not be the host's to rename. AC14 asserts all three are named.
- [non-blocking] If `path-to-regexp` cannot be found through Payload in a production build (AC2
  fails), the coverage check is skipped with one `payload.logger.warn` ("host endpoints were not
  compared with plugin routes") instead of refusing startup. Recommended: this fallback, recorded in
  the design's D2 when taken; the alternative (a static import pinned to Payload's version) brings
  back the finding that the pin is checked here and not in the host.
- [non-blocking] Splitting or merging a built-in module is a major change unless the already-listed
  module keeps the route under the same right. Recommended: as designed; AC12's failure message says
  so.
- [non-blocking] Step order: the design places the warning that names "components whose `needs` list
  the module" in step 1, and `needs` itself in step 2. Recommended: build the seam in step 1 (empty)
  and carry the criterion in step 2's contract.
- [non-blocking] The cache provider's new `./client/*` key (`./client/app/cache/CacheProvider.server`)
  is not named by the design; client keys are R7, out of scope. Recommended: follow the `.server`
  pattern of the widgets, as decided above, and let the owner rename it with the rest of the client
  keys.
- [non-blocking] The matcher loader resolves Payload from `createRequire(`${process.cwd()}/`)`, not from
  `import.meta.resolve`, which fails under Turbopack and vitest; when the working directory is a
  monorepo root and not the app it falls back to resolving from the plugin's own location. If neither
  finds Payload the coverage comparison is skipped, and one `payload.logger.warn` ("host endpoints were
  not compared with the plugin's routes") is written at `onInit`, because no logger exists at config
  time; the coverage warnings themselves stay on `console.warn`. Recommended: as built.
- [non-blocking] `deriveAbilities` moved from `server/modules/plugin-config/abilities.ts` to
  `types/wire/deriveAbilities.ts`, because the server cache provider (a client-layer boundary file)
  derives the abilities at render and may import only `types/wire`. Recommended: as built.
- [non-blocking] `TranslationModule` no longer extends the internal `ChainMember`: it carries the
  published hook shapes, in `plugin-config/TranslationModule.interface.ts`, and `toChainMember.ts`
  maps them; the internal hooks of a built-in live in the registry record, not on the minted object.
  `ModuleHooks.types.ts` of the design is therefore `TranslationModule.interface.ts` (the published
  hook data types sit beside the contract they belong to). Recommended: as built.
- [non-blocking] `componentContextFor.ts` (AC23) is not created in this step: the component context is
  the subject of step 2 and an empty file now would be an abstraction without a caller. AC23 is met
  for every other named file and for the frozen list; recorded as not met for this one file.
- [non-blocking] Five tests and eight type errors in `src/__tests__/public-surface` are red on the
  untouched tree, from guards that name entry points (`provider`, `runner`) the parent's layout step
  creates. Recommended: leave them; they are not this step's, and AC25 and AC26 hold their set.

## Decisions by the owner

None yet. Approval of this contract, as a dated line, is added here before the build starts.

2026-12-09 — approved by the owner: build as written.
