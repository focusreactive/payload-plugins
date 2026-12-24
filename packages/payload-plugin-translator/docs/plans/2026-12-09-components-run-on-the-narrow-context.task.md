Build step: ./2026-12-09-the-narrow-module-context.design.md #2

# Components run on the narrow context (build step 2 of the narrow module and component context)

## Requirements / Task restatement

The design `./2026-12-09-the-narrow-module-context.design.md` decided the context that a hand-written
`TranslationComponent` receives, and sequenced five build steps. This contract is **build step 2 only**:
"Components on the narrow context". Its design-level requirement is R2 (the built-ins stand on the
public context, each leftover named); the step's `covers` line is "R2". Build step 1 ("Modules on
the narrow context", `./2026-12-09-modules-run-on-the-narrow-context.task.md`) is built and
committed; this contract adopts the design, step 1's code, and the three things step 1 handed on:
`componentContextFor.ts` (step 1's AC23 listed it, the file was left for this step), the removal of the
widgets' `access` props and `askFromThePanel`, and `needs` on `TranslationComponent`. Step 1's AC25
also handed on a note about tests removed together with the code they tested; this step follows the
same rule and records the same kind of note (AC24).

What the step builds, in the design's own words, condensed:

- a go/no-go spike first, in `apps/dev`: the plugin's guarded wrapper renders a server target, a client
  target and a list cell, all resolved through `admin.dependencies`; if it fails, D4's fallback is
  taken and recorded in D4;
- a per-member `ComponentContext` (own keys `settings`, `addSlot`, `addColumn`), built by
  `componentContextFor.ts`; `addSlot` and `addColumn` both take a mandatory right reference, resolved
  by step 1's `RightTable` at attach and refused when unknown or when the module is not listed;
- the guarded wrapper (`GuardedTarget.server.tsx`) written by the plugin into the slot, or into the
  column's `Cell`, with `serverProps { target, gate, props }`; the target registered under
  `admin.dependencies`; the wrapper renders the target only when the right is held;
- the panel principal (`executeAuthStrategies` with `canSetHeaders: false`, held per admin request by
  React `cache()` as the principal only), a request of its own per gate call (`createLocalReq` with no
  locale passed in, then `locale` and `fallbackLocale` assigned from `sanitizeLocales({ locale: null,
  fallbackLocale: null, localization })`), and the gate's answer memoised as a promise per gate
  function;
- serialisable `props` (`SerializableValue`) with the startup walk for JavaScript hosts (plain-object
  prototype test, exact primitive set without symbol and bigint, ancestor-only cycle refusal, run
  before the fingerprint); `componentKey` on the target plus a fingerprint that keeps `NaN`,
  `+-Infinity`, `-0` and `undefined` distinct (F10); a column name clash refuses;
- `needs` on `TranslationComponent`, checked after every module and component ran (defect 7); the
  warnings and the cut-off error that name the components that need a module (step 1 left that to
  this step: no seam exists in the tree);
- removal of `mayUse`-style checks and of `askFromThePanel`; the translate control, the bulk dashboard
  and the status cell become plain targets; the control receives the collection slug instead of the
  `CollectionConfig`; the widgets lose their `access` props; the `TranslatorGate` JSDoc states what
  `req` is in the panel.

Nothing is published by this step: no name reaches `src/index.ts`, and the package gains no `./module`
export (steps 4 and 5). Not in this step: `documentTranslation({ access })`, `TranslatorAccess` narrowed
and the `DEPRECATIONS.md` lines (step 3); the README (parent step 5; the text this step needs is
proposed in Open questions, because the README is the owner's to cut). The design and its review
report are adopted as settled input; this contract does not reopen them. The owner decided that no
further review round runs on the design.

Since step 1 the branch took a merge of the major line: it added a view-documents route (now a
`ModuleRoute` under the `translate` right), `maxDocumentsPerRequest` in the admin config and a
bulk-selection provider read by the status cell and the dashboard. They are part of the current code
and are adopted as they stand.

## What already exists — platform · installed · project · verdict

- Platform and installed libraries (Payload 3.90.1, read from `node_modules/payload/dist`):
  `executeAuthStrategies`, `createLocalReq`, `sanitizeLocales`, `handleEndpoints` and
  `createClientConfig` are public exports (`index.d.ts` lines 62, 637, 632, 655, 538);
  `RenderServerComponent` (`@payloadcms/ui`) merges `Component.serverProps` into a server component
  only (`isRSC`) and `clientProps` into any; `admin.dependencies` is read by the import-map generator.
  React 19.2.1 `cache` memoises nothing outside a real server render: measured here, a cached function
  called twice ran twice under plain Node, under `--conditions react-server`, and under
  `renderToReadableStream` (three calls for three call sites). A test cannot rely on `cache` for
  "once per admin request"; the request scope has to be a seam a test replaces (see Decisions).
  Nothing is added to `dependencies`.
- Project: `PluginConfigBuilder.ts` (frozen at 116 statements) owns `addCollectionComponent`,
  `addCollectionField`, `componentKey` and the two attach loops, which move behind the new context;
  step 1's `moduleContextFor.ts`, `RightTable`, `guardedRoute.ts`, `holdsGate.ts` (asks one gate, rethrows
  a navigation signal, refuses on a throw), `RouterDispatch` (already keeps each route's owner) and
  `hostCoverage.ts` (the warnings to extend) are reused. `askFromThePanel.ts` and `holdsCapability.ts` have no
  reader except each other and the two widgets, so they are removable with the same proof as adding
  (a grep). `translationStatusColumn.test.ts` and `PluginConfigBuilder.test.ts` boot the builder and
  show the shape of a component test; `everyRegisteredRouteIsGuarded.test.ts` shows the shape of a guard
  census. Tests that boot a real Payload live in `apps/dev/src/integration/translator` (local only:
  `test:integration:sqlite`); `handleEndpoints` is already driven from there by other plugins' tests.
  `callEndpoint` there is a request stub with no locale resolution, so it cannot be the route side of a
  parity check.
- Verdict: the step extends existing seams (builder buffer, right table, guarded-route precedent). The
  wrapper has no precedent; the design supplies it.

## Decisions

Placement and abstractions are decided by the design and adopted. Decisions this contract adds:

- **Scope is the design's step 2 as written, with its guards.** Chosen: every guard D4 lists under
  "Guarded by" for build step 2, the step's own signal, and the three inherited items. Lost: splitting
  the step (the wrapper first, the built-ins later). It loses because the design states the step
  reverts as one unit, and a wrapper nobody uses cannot be tested against the built-ins' rights.
- **The spike runs first and is part of the contract.** Chosen: a probe in `apps/dev` (a server target, a
  client target, a list cell, each rendering a marker) before anything else ships. Lost: running it
  at the end. It loses because a failure changes the design (D4's fallback) and everything built on the
  wrapper would be built on it.
- **Test doubles are named, and each walked scenario has one that can express it.** Chosen: four kinds.
  (a) The plain-config boot, `translatorPlugin(options)(config)`, extended with hand-written
  components and modules, JavaScript-shaped `props` and an extra collection. (g) The wrapper and the
  panel code called as functions with their collaborators injected: the principal resolver, the
  request builder, a Payload `importMap`, and a request scope. The scope is a function that returns the
  per-request holder; its default is React `cache()`, and a test passes a fresh holder per simulated
  admin request. A render is then expressible, and "the same request" is whatever shares a holder.
  (c) A real Payload in `apps/dev` (sqlite) for what a fake cannot state: Payload's own `createLocalReq`
  and `sanitizeLocales` results, the data loader writing back onto a request, hooks guarded by
  `req.context`, a hidden field, a counting auth strategy; the route side of every parity check
  runs through `handleEndpoints`. (d) The running dev app, signed in, for what only a render shows:
  the three target kinds, the client config, the real `cache()` count. Lost: (a) and (g) alone. It loses
  because the findings that shaped D4 (locale, `fallbackLocale`, data loader, principal without a
  permission pass) are statements about Payload's own behaviour, which no fake of ours can make, and
  because memoisation under `cache()` cannot be observed outside a real render.
- **The built-in targets keep their `.server` files; their `.export` classes go.** Chosen: the factories
  call `addSlot` and `addColumn` with `{ path: clientComponentPath("...") }`; `TranslateDocumentExport`,
  `BulkDocumentTranslationDashboard` and `TranslationStatusCellExport` are deleted, because their only
  job was to carry `access` (or nothing, for the cell). The wrapper has its own export class
  (`GuardedTarget.export.ts`) because it needs `serverProps`. Lost: keeping the classes as plain path
  holders. It loses because a class that exports a constant path is an abstraction with no second
  reader (the factories already mint the literal; `the-client-surface-is-named.test.ts` reads literals
  anywhere in `src`). The three built-in `exports` keys stay.
- **The wrapper lives under `client/shared/ui/GuardedTarget/`** (`GuardedTarget.server.tsx`,
  `GuardedTarget.export.ts`), a boundary file that imports only `server/shared/access` (ST2), and the
  panel code under `server/shared/access/` (`panelPrincipal.ts`, `panelRequest.ts`, `panelGate.ts`).
  Its public key is the `.server` pattern the widgets use: `./client/shared/ui/GuardedTarget/GuardedTarget.server`.
  This is the only `package.json` change; it adds a `./client/*` key and R7 is out of scope, so the
  name is flagged in Open questions.
- **A component's right may name `translator` or any listed module; it need not appear in `needs`.** A
  right that resolves in the table already implies its module is listed, so the table, not a second
  list, answers "unlisted". `needs` is for what the component calls without a right of its own (the
  status cell calls a route of `translator:document-translation` under the plugin's `translate`).
  Lost: requiring the right's module to be in `needs`. It loses because the plugin's own right,
  `{ translator, translate }`, names no module in the chain.
- **A component has no name, so it is named by what it attached.** An error or a warning that names "the
  component" lists its slots and columns as `slot` plus target path (`beforeListTable
  /components/ExportButton`), and says "a component that attached nothing" for one that added none.
  Lost: adding a `name` to `TranslationComponent`. It loses because the design's published contract has
  none and adding a member is a contract change.
- **The `TranslatorGate` JSDoc about the panel is written in this step**, not step 3: the behaviour
  lands here, and shipping it under a description that says `req` is the whole request is the false
  text the design exists to remove. Step 3 amends only what its own narrowing changes.
- **The coverage warnings and the cut-off error name the components that need the owning module in this
  step.** Step 1 left a seam (`componentsNeeding`) to be filled here; the tree has none, so this step
  builds the lookup where the text is produced: from the owner each route already has in
  `RouterDispatch` to the components whose `needs` list that owner. A hand-written component whose
  `needs` module lost a route is named and still renders until defect 8 is decided (design, Open
  questions).
- **The README line is proposed, not written.** Chosen: the line (a host auth strategy runs once more
  per admin page holding a guarded target and must be safe to repeat; and the reserved-segment and
  repeated-strategy lines the design lists for step 3) goes to Open questions as text for the owner to
  place. Lost: editing `README.md` here. It loses because a README edited as a side effect of a build
  step grows into the story of the change.
- **No `[blocking]` question is open.** The undecided assumptions are carried below as non-blocking with
  the design's choice as the recommended answer.

### Scenario -> criterion -> double

Scenario ids are those of the design's review report (`./2026-12-09-the-narrow-module-context.seam-trace.md`,
rounds 1 to 4). Scenarios about a module's routes, names, prefixes, hooks or the router are step 1's
and are listed as out.

| Scenario | Inside step 2 | Criterion | Double |
|---|---|---|---|
| W5 JS `props` walk (class instance, null prototype, cycle, shared reference, symbol, bigint, `NaN` against `null`) | yes | AC8, AC7 | (a) |
| W6 locale parity, `fallback` false, and a default locale with its own `fallbackLocale` | yes | AC15 | (c) |
| W7 memo keyed by gate function, a fresh `context` per call, relationship population through the shared loader | yes | AC14, AC16, AC17 | (g), (c) |
| W4 coverage, only the component naming | yes | AC18 | (a) |
| W1, W2, W3, W4 matcher and coverage, V1-V3, V8, U1, U4 routes, U5-U8, T1, T4, T5, T7, T8 | no, step 1 | none here | none here |
| U2 guarded slot and column for a refused user, a client target with function `props`, two slots that differ only in `props` | yes | AC4, AC5, AC6, AC7, AC11 | (a), (g) |
| U3 the same gate in the panel and at a route (`searchParams`, a field hidden by read access) | yes | AC15 | (c) |
| V4 serialisable `props`, compile time and JS host | yes | AC7, AC8 | (a), type pins |
| V5 panel principal without a permission pass; V6 two rights, one slot and 20 cells, gates that write | yes | AC12, AC14, AC16 | (g), (c) |
| V7 locale parity (`fallback` unset and false) | yes | AC15 | (c) |
| T2 export button, slot with a right; T6 gate written against the whole request, asked from a panel | yes (superseded by U2, U3) | AC4, AC11, AC15 | (a), (g), (c) |
| T3 component listed without its module (defect 7) | yes | AC9 | (a) |
| Round 2 finding 9: a control offered over a route a host endpoint covers | yes, as naming and an unchanged render | AC18 | (a) |
| Round 2 finding 10: how the wrapper gets a gate from a reference | yes | AC4 | (a) |
| Growth G-b: a hand-written component and its target, a second slot with another right or props, `needs` by name | yes | AC4, AC6, AC9, AC20 | (a), (d) |
| Growth G-a, G-c, G-d | no, step 1 | none here | none here |

## Acceptance Criteria

Commands run from `packages/payload-plugin-translator` unless a path says otherwise. "The component
tests" means `bunx vitest run <files named>`; each named file is created by this step. A criterion
about a thing that must change fails on the untouched tree, because its test file does not exist yet;
the invariants (AC23, AC24, AC25, AC26, AC27) pass or hold their recorded baseline now. The six
criteria that need a real Payload or a running app (AC1, AC2, AC15, AC16, AC17, AC20) start
`not-verified` and are run before the step closes.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R2 | The spike holds, and is run first: the guarded wrapper, written into a slot and into a list column of `apps/dev`, renders a server target, a client target and a list cell, each resolved through `admin.dependencies` and the generated import map, for a signed-in holder of the right; the list of props a client target receives is recorded (proposed: the host's serialisable `props`, plus `cellData` and `rowData` in a cell) | in `apps/dev`: probe targets under `apps/dev/src/components/translatorProbe/` that render `data-probe="<kind>"`, `bun run generate:importmap`, `bunx turbo run dev --filter=dev`, a signed-in `curl` (session cookie from `POST /api/users/login`) of `/admin/collections/pages` and of one document's edit view, `grep -c 'data-probe='`; the outcome and the props list written in `## Pre-flight` at the start and in the closing note at the end | the three markers appear for the holder; a failure stops the step and takes D4's fallback, recorded in D4 |
| AC2 | R2 | No value of a wrapper's `serverProps` reaches the browser: the client config of the real config, built the way the admin builds it, holds neither the gate nor the target of any slot or column, and the generated import map holds the wrapper and each built-in target path | in `apps/dev`: `bun run test:integration:sqlite -- src/integration/translator/a-guarded-target-keeps-its-gate-server-side.int.test.ts` (calls `createClientConfig` on `payload.config`, serialises with `JSON.stringify`, asserts the absence of a marker held only in `serverProps`, and reads `src/app/(payload)/admin/importMap.js` for the wrapper path) | exit 0; local only, so it is run before the step closes |
| AC3 | R2 | The component context is narrow and closed: `Reflect.ownKeys(ctx)` is exactly `["settings", "addSlot", "addColumn"]` (no symbol), the object and `settings` are frozen, `settings` equals `{ basePath }` holding the normalised value (`""` stays `""`); a built-in component and a hand-written one receive the same keys; `ComponentContext` no longer extends `ConfigTimeContext`; `addSlot` and `addColumn` are the only contributions (`addCollectionComponent` and `addCollectionField` are gone from the context and from the builder) | `bunx vitest run src/server/modules/plugin-config/__tests__/componentContext.boot.test.ts`; `grep -rn "extends ConfigTimeContext" src` | exit 0, the keys compared with `toEqual` on the exact array; the grep finds only `BuiltInInternals` |
| AC4 | R2 | A slot lands only on managed collections, in the right place, behind the plugin's own wrapper: `beforeDocumentControls` in `admin.components.edit.beforeDocumentControls`, `beforeListTable` in `admin.components.beforeListTable`; the entry's `path` is the wrapper's, `serverProps.target` is the host's `{ path, exportName? }`, `serverProps.gate` is the function the right table holds for the reference (the same function, not a copy), `serverProps.props` is what `props({ slug })` computed for that collection, and the entry carries no reference; the target is in `admin.dependencies`; an unmanaged collection is untouched; a right that is unknown or names an unlisted module refuses at the `addSlot` call with `TranslatorConfigError` naming the component's target and the reference | `bunx vitest run src/server/modules/plugin-config/__tests__/componentContext.boot.test.ts` (cases `puts the wrapper in the slot`, `resolves the gate at attach`, `refuses an unknown right`, `refuses an unlisted module`, `fills admin.dependencies`) | exit 0; each case runs |
| AC5 | R2 | A column is a stored-nothing `ui` field behind the wrapper: `addColumn` writes exactly `{ name, label, type: "ui", admin: { components: { Cell: <wrapper entry> }, disableListColumn: false } }`, marked as the plugin's, on managed collections only, with the target in `admin.dependencies`; a name the collection already has refuses with `CollectionFieldClashError`; the same column twice (equal name, cell and right) is one field; the same name with a different cell or right refuses; a column without a right does not compile | `bunx vitest run src/server/modules/plugin-config/__tests__/componentContext.boot.test.ts src/composition/components/__tests__/translationStatusColumn.test.ts`; `bun run check-types` for the pin in `src/server/shared/access/__tests__/accessIsNotOptional.pins.ts` | exit 0; check-types adds no line to the recorded eight |
| AC6 | R2 | The dedup key is the slot, the target `path#exportName` (a missing export name read as `"default"`) and a fingerprint of the right reference and the computed props: an identical spec is one entry; a differing right or differing props are two entries, each with its own gate; `{ a, b }` and `{ b, a }` are one; `{ limit: NaN }` and `{ limit: null }` are two, and so are `Infinity`, `-Infinity`, `-0` against `0`, and `[undefined]` against `[null]`; one path with two export names is two; a missing export name and `"default"` are one | `bunx vitest run src/server/modules/plugin-config/__tests__/slotDedup.boot.test.ts` | exit 0; one case per form named here |
| AC7 | R2 | `props` is typed as serialisable data and the type says so: a function, a `Date`, a `Map`, a symbol and an instance of a class with methods each fail to compile in `props`, for a slot written in object form and in class form; a `type` alias value, `NaN` and `undefined` compile; a value typed by an `interface` does not (the JSDoc tells the author to use a `type` alias); `addSlot` without `right` does not compile; the published sketch of the design compiles from the context's own types | `bun run check-types` over `src/server/modules/plugin-config/__tests__/componentProps.pins.ts` (every `@ts-expect-error` is an expected error, so a pin that stops failing fails the type check) | the eight recorded lines and no other; the pin file holds one `@ts-expect-error` per form named here |
| AC8 | R2 | A JavaScript host is caught at startup by a walk over each computed `props`, before the fingerprint, with `TranslatorConfigError` naming the target, the slot and the key: a function, a data-only class instance, `Object.create(null)`, a `Date`, a `Map`, a cyclic value (`o.self = o`), `Symbol("x")` and `10n` each refuse; an array holding a class instance refuses naming the index; one object reached by two keys (`{ primary: shared, fallback: shared }`) boots; a bigint reaches the walk's error and never `JSON.stringify`'s "Do not know how to serialize" | `bunx vitest run src/server/modules/plugin-config/__tests__/componentProps.walk.test.ts` | exit 0; one case per value named here, each asserting the three names in the message |
| AC9 | R2 | `needs` is checked after every module and component ran (defect 7): a component whose `needs` lists a name that is not a listed module refuses at boot with `TranslatorConfigError` naming the component (by what it attached) and the module, whatever the order of `components`; listing the module satisfies it; `translator:provenance` is satisfiable only when provenance is on; a component with no `needs` boots with no module listed; `components: []` boots; `translationStatusColumn()` or `translateDocumentControl()` with only `fieldTranslation()` listed refuses, and with `documentTranslation()` boots; `needs` is `readonly string[]` on the published `TranslationComponent` | `bunx vitest run src/server/modules/plugin-config/__tests__/componentNeeds.boot.test.ts src/__tests__/plugin.test.ts` | exit 0; the defect-7 case names both |
| AC10 | R2 | The built-ins stand on the public context only, pinned: each of the three factories calls the context exactly once with this slot or column, target path, right reference, `needs` and props: `translateDocumentControl` -> `addSlot` `beforeDocumentControls`, target `.../translate-document/ui/TranslateDocument.server`, right `{ translator, translate }`, `needs: ["translator:document-translation"]`, props `{ collectionSlug: slug }`; `bulkTranslationDashboard` -> `addSlot` `beforeListTable`, target `.../bulk-translation-dashboard/ui/BulkTranslationDashboard.server`, right `{ translator:document-translation, translateInBulk }`, the same `needs`, no props; `translationStatusColumn` -> `addColumn` `translatorStatus`, label "Translations", cell `.../translation-status-column/ui/TranslationStatusCell`, right `{ translator, translate }`, the same `needs`; each target file exists and exports a component (`componentPaths.test.ts` over the remaining `.export` classes) | `bunx vitest run src/server/modules/plugin-config/__tests__/builtInComponents.pin.test.ts src/client/widgets/__tests__/componentPaths.test.ts src/__tests__/the-client-surface-is-named.test.ts` | exit 0; the pinned values are copied from this row |
| AC11 | R2 | The wrapper renders only for a holder, for all three target kinds: for a server target, a client target and a list cell, no user -> nothing, a gate answering `false` -> nothing, a gate answering a truthy value that is not `true` -> nothing, a gate that throws -> nothing and one logged error, a failing principal lookup -> nothing and one logged error, a navigation signal thrown by a gate is rethrown, and a target that never asks is still not rendered for a refused user; for a holder a server target receives Payload's props with the host's `props` on top and a client target receives the host's `props` and, in a cell, `cellData` and `rowData`, and never `gate` or `target` | `bunx vitest run src/client/shared/ui/GuardedTarget/__tests__/GuardedTarget.server.test.tsx` | exit 0; a case per target kind per refusal |
| AC12 | R2 | The panel principal is resolved once per admin request and without a permission pass: `executeAuthStrategies` is called with `{ headers, payload, canSetHeaders: false }` exactly once for one request scope however many gates ask (a slot and 20 cells); `payload.auth` is never called; the cached value is the principal (user and strategy), not a request; two scopes make two calls; no user answers `null` | `bunx vitest run src/server/shared/access/__tests__/panelPrincipal.test.ts` | exit 0 |
| AC13 | R2 | Each gate call builds its own request, with locale decided as a route decides it: `createLocalReq` is called without a `locale` argument and without a `locale` on the `req` passed in; `locale` and `fallbackLocale` are assigned after it returns, from `sanitizeLocales({ locale: null, fallbackLocale: null, localization })`; the request has `payloadAPI: "local"`, empty route params, an empty `searchParams`, no `transactionID`, its own `context` object and its own data loader; `channel` comes from `user._strategy` as at a route; two calls never return the same object | `bunx vitest run src/server/shared/access/__tests__/panelRequest.test.ts` | exit 0; the order (assignment after construction) is asserted with a recording `createLocalReq` |
| AC14 | R2 | The gate's answer is memoised as a promise per request scope and gate function: a slot and 20 cells under one right call the gate once, the gate resolving late; two rights that resolve to one function call it once; two distinct functions call each once; callers that arrive before it resolves share the promise; a refused answer is memoised too; a gate is called with `{ req, channel }` only; two scopes do not share | `bunx vitest run src/server/shared/access/__tests__/panelGate.test.ts` | exit 0 |
| AC15 | R2 | The panel answers as a route does for a route called without `?locale`: a gate reading `user` (including a field hidden by read access, `internalFlag`), `headers`, `i18n`, `locale`, `fallbackLocale` and `searchParams` answers the same in the panel (the wrapper's request) as at the route (`handleEndpoints` over a `Request` with no query), for an admin and for a staff user, with `localization.fallback` true, with it false, and once with a default locale that has its own `fallbackLocale` (`{ code: "en", fallbackLocale: "de" }`); with `fallback: false` the gate sees `locale === null`, not the default locale; `searchParams` exists and is empty; the one documented difference, `payloadAPI` (`"local"` against `"REST"`), is asserted so a change shows | in `apps/dev`: `bun run test:integration:sqlite -- src/integration/translator/the-panel-asks-as-the-route-does.int.test.ts` | exit 0; local only, run before the step closes |
| AC16 | R2 | A gate call cannot disturb another through the request: in one simulated admin render gate A writes a document whose relationship `user` is populated at depth 2, then gate B runs, and B's request has no `transactionID`, the parity `locale` and a `context` that A's related `users` hooks did not touch, while the cached principal is unchanged; two gates under a `users.afterRead` hook guarded by `req.context` write two rows, in either order; two gates writing with `req` concurrently each get their own transaction and their own `context` and both succeed | in `apps/dev`: `bun run test:integration:sqlite -- src/integration/translator/a-gate-has-its-own-request.int.test.ts` (fixture collection `gate-log` added to `testCollections.ts`) | exit 0; local only, run before the step closes |
| AC17 | R2 | One admin render costs the strategies one wrapper run, and no host access function runs for it: with a counting auth strategy and counting collection access functions, a render holding a slot, 20 cells and a second slot under the same gate function makes one run of the strategies beside none of Payload's own (none runs in the harness) and zero calls of the host's collection access functions, and one gate call; the same count is then read in a real render in `apps/dev` (AC20), where Payload's own run is the baseline and the wrapper adds exactly one | in `apps/dev`: `bun run test:integration:sqlite -- src/integration/translator/the-panel-runs-the-strategies-once.int.test.ts` | exit 0; local only, run before the step closes |
| AC18 | R2 | A component that needs a module is named where that module's route is affected: each host-coverage warning (`covers`, `partial`, `unclassified`) and the cut-off error log name the components whose `needs` list the route's owning module, as "slot + target path"; a route whose owner no component needs names none; a hand-written component whose `needs` module lost a route to a covering host endpoint, or to a collection added after config, is named and its slot stays attached | `bunx vitest run src/server/modules/plugin-config/__tests__/componentsNamed.warnings.test.ts src/server/modules/plugin-config/__tests__/routeCutOff.onInit.test.ts src/server/modules/plugin-config/__tests__/hostCoverage.test.ts` | exit 0; the existing step-1 cases stay green |
| AC19 | R2 | The old doors and the access props are gone: no `askFromThePanel`, `holdsCapability`, `mayUse`, `RightCheck`, `addCollectionComponent`, `addCollectionField`, `TranslateDocumentExport`, `BulkDocumentTranslationDashboard` or `TranslationStatusCellExport` in `src`; the two `.server.tsx` widgets take no `access` prop and import nothing from `server/shared/access/askFromThePanel`; the translate control takes the slug, not a `CollectionConfig` | `grep -rn "askFromThePanel\|holdsCapability\|mayUse\|RightCheck\|addCollectionComponent\|addCollectionField\|TranslateDocumentExport\|BulkDocumentTranslationDashboard\|TranslationStatusCellExport" src --include='*.ts' --include='*.tsx'`; `grep -n "access" src/client/widgets/translate-document/ui/TranslateDocument.server.tsx src/client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server.tsx` | both greps find nothing |
| AC20 | R2 | The walk in `apps/dev` shows the same thing a user sees: for a host whose gates all answer true, the control renders on a managed document's edit view, the dashboard and the status column on the list view, and each probe target (server, client, cell) for a holder; for a host whose gates refuse, none of them, including a probe target that never asks; the browser receives no marker held only in `serverProps`; one real list render shows the wrapper adding exactly one run of the strategies beside Payload's own, counted from a temporary counting strategy's log lines | in `apps/dev`: the dev app signed in as a holder and as a refused user (`curl` with each session cookie), `grep -c` of the markers in the HTML of `/admin/collections/pages` and of an edit view, and the counting strategy's log for one list request; probe files and the counting strategy removed after, recorded in the closing note | the markers present for the holder and absent for the refused user; one wrapper run counted; local only |
| AC21 | R2 | Generated artefacts follow the targets: the import maps of the apps that list the plugin hold the wrapper and every built-in target, and nothing stale | `bun run generate:importmap` in `apps/dev` and `apps/cms`, then `git diff --stat -- 'apps/*/src/app/(payload)/admin/importMap.js'` and a `grep` of each file for `GuardedTarget.server` | each importMap names the wrapper; the diff holds only the new and removed targets |
| AC22 | R2 | The `TranslatorGate` JSDoc and the component JSDoc say what the behaviour is: `TranslatorGate`: at a route `req` is Payload's request; in the panel it is a local request for the signed-in user (full principal, headers, payload, i18n, the locale a route called without `?locale` gets, `payloadAPI: "local"` where a route has `"REST"`) with empty route params, query and body; the parity holds for routes called without `?locale`, so a control whose gate reads `req.locale` should not send one; a host auth strategy runs once more per admin page holding a guarded target and must be safe to repeat; `TranslationComponent`: what `needs` checks and when; `SerializableValue` and `props`: use a `type` alias, pass data and let the target call a route; `addSlot` and `addColumn`: the right is mandatory and enforced by the plugin | `bunx vitest run src/server/modules/plugin-config/__tests__/componentJsdoc.test.ts` (reads `src/types/TranslatorAccess.types.ts` and the component interface files for each sentence) | exit 0; each sentence is a named assertion |
| AC23 | — | Files stay readable and placed as designed: `componentContextFor.ts`, `ComponentContext.interface.ts`, `TranslationComponent.interface.ts`, `SerializableValue.types.ts` (plugin-config), `GuardedTarget.server.tsx` and `GuardedTarget.export.ts` (`client/shared/ui/GuardedTarget/`) and the panel files exist; the size ceilings hold with `PluginConfigBuilder.ts` at or under its frozen 116 statements and no new entry in the frozen list; the layers hold (the wrapper imports only `server/shared/access`) | `bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts src/__tests__/a-types-file-holds-only-types.test.ts src/client/__tests__/layersHold.test.ts`; `ls` of the files | exit 0; no new entry in the frozen list |
| AC24 | — | No test outside this step turns red and no assertion is silently lost: the failing set after the step equals the baseline (the five public-surface guards recorded in `## Pre-flight`); every test file removed or rewritten because the code it tested went (`widgetsAskTheGuard.test.tsx`, `holdsCapability.test.ts`, the control cases of `accessIsNotOptional.pins.ts`) is named in the review log with the test that now holds its assertion | `bun run test` in the package; `git diff -U0 -- '*.test.ts' '*.test.tsx' '*.pins.ts'` for removed or skipped cases | the failing tests are exactly the recorded five; every removed assertion has a named successor |
| AC25 | — | Nothing is published: `src/index.ts` is unchanged, no `./module` export exists, and the only `package.json` change is the added key `./client/shared/ui/GuardedTarget/GuardedTarget.server` (the three built-in keys stay) | `git diff --stat -- src/index.ts package.json`; `bunx vitest run src/__tests__/the-client-surface-is-named.test.ts` | `src/index.ts` absent from the diff; `package.json` shows one added `exports` key and nothing removed |
| AC26 | — | No new type error or lint error: `check-types` reports exactly the eight baseline lines (all in `src/__tests__/public-surface`) and lint reports 0 errors | `bun run check-types`; `bun run lint` | the same eight lines; "0 errors" |
| AC27 | — | The security policy holds: `check-security` passes, the count of `security-allow` comments in `src` stays 28 (the wrapper adds none: it uses no Local API call of its own and answers through `holdsGate`), and a new allowance, if the policy demands one, is recorded with its reason | `bun run check-security` from the repository root; `grep -rn "security-allow" src \| wc -l` | exit 0; the count is 28 |

## Pre-flight

Run on the tree at `a36da48d7` (branch `refactor/translator-public-surface`, clean).

- AC2, AC3 to AC18, AC22: `bunx vitest run <the named files>` -> "No test files found" (exit 1); `AC2`, `AC15`, `AC16`, `AC17` name integration files that do not exist yet. Classification: change, fails now. AC3's grep finds `ComponentContext extends ConfigTimeContext` (`types.ts:53`) now. AC7's pin file does not exist, so no `@ts-expect-error` exists to fail.
- AC1, AC20: the probe targets and the counting strategy do not exist, so the checks cannot run against the untouched tree. Classification: change; both start `not-verified`; AC1 is run as the step's first action and again at its end, AC20 before the step closes.
- AC15, AC16, AC17 (and AC2): the integration files do not exist and the run is local only. Classification: change; `not-verified` until run locally.
- AC19: the grep finds 52 matching lines now (widgets, `askFromThePanel.ts`, `holdsCapability.ts`, the builder, the factories, pins). Classification: change.
- AC21: the import maps do not name `GuardedTarget.server` (the file does not exist). Classification: change.
- AC23: the named files do not exist; the ceilings test passes now. Classification: change for the files, invariant for the ceilings.
- AC24: `bun run test` ends `5 failed | 5151 passed | 17 skipped (5173)` (2 files failed, 416 passed). The five failures are in `src/__tests__/public-surface/` (`the-published-set-is-written-down.test.ts` and `an-implementer-can-name-every-type.test.ts`): guards written ahead of the parent's layout step, which creates `src/provider` and `src/runner`. Classification: invariant on the recorded set; the red state predates this step.
- AC25: `git diff --stat HEAD -- src/index.ts package.json` is empty now. Classification: invariant.
- AC26: `bun run check-types` ends with exactly eight `error TS` lines, all in `src/__tests__/public-surface`; `bun run lint` ends `Found 204 warnings and 0 errors`. Classification: invariant on the recorded baseline.
- AC27: `bun run check-security` (repository root) ends `check-security: passed`; `grep -rn "security-allow" src | wc -l` is 28. Classification: invariant.
- Facts the criteria rest on, observed on this tree: `executeAuthStrategies`, `createLocalReq`, `sanitizeLocales`, `handleEndpoints` and `createClientConfig` are exported by Payload 3.90.1; React 19.2.1 `cache` ran its function twice under plain Node and under `--conditions react-server`, and three times for three call sites under `renderToReadableStream`, so memoisation is not observable outside a real server render.

## Risk notes

High risk. The step replaces the only seam through which an admin control is withheld from a user who
may not use it: a mistake in the wrapper is a control, or a server cell reading through the Local API,
shown to a refused user, and it shows no visible break. It touches shared code (the builder, the
access folder), data the admin reads on every page (a second run of the host's auth strategies), the
public path of a new client component, and the import maps of every app that lists the plugin.
Consequences for the phases that follow: the regression sweep after the build names what was searched
and how many call sites were read; three review angles run on the diff, one of them on security (the
plugin-security policy: guard API, rendering, the Local API calls); and the step does not close before
AC1, AC2, AC15, AC16, AC17 and AC20, which need a real Payload or a running app, have been run.

Things that could go wrong, beyond the criteria:

- `React.cache` memoises nothing in a test, so a request scope that passes in a test and is missed in the
  real render would double every gate call and strategy run. The seam keeps a default of `cache()`, the
  tests inject a holder, and AC20 counts a real render.
- A client target's `props` cross the server-to-client serialisation boundary after the wrapper has
  returned; a value the type or the walk lets through that React refuses errors the page for every
  holder of the right (AC7, AC8, AC20).
- The wrapper runs the host's auth strategies once more per admin page; a strategy with side effects
  (rotating single-use tokens) sees one more call. The JSDoc says so (AC22); the README line is proposed.
- A new `needs` refusal makes a host that lists a component without its module stop at boot after the
  upgrade; the message names both (AC9). In this repository `apps/dev`, `apps/cms` and the integration
  harness list the module beside the control, so none changes.
- Hiding by `abilities` still depends on the routes that registered; a hand-written target over a
  covered or cut-off route stays visible (defect 8, open).

## Open questions

All carry the design's choice as the recommended answer. None blocks the build.

- [non-blocking] The wrapper needs a public component path, a new `./client/*` key
  (`./client/shared/ui/GuardedTarget/GuardedTarget.server`). Client keys are R7, out of scope; the key's
  name is the owner's. Recommended: follow the `.server` pattern of the widgets, and let the owner
  rename it with the rest of the client keys.
- [non-blocking] Which props a client target inside the wrapper receives. Recommended: the host's
  serialisable `props`, plus `cellData` and `rowData` in a cell; settled by the spike (AC1), which also
  checks that `serverProps` never reach the client config (AC2).
- [non-blocking] A hand-written component whose `needs` module has a route cut off at `onInit`, or
  covered by a host endpoint, is named in the error or warning and still renders, until defect 8 is
  decided. Recommended: as designed; hiding it would need the wrapper to read the cut-off record and
  the component's `needs`.
- [non-blocking] The panel request carries the locale a route without `?locale` gets, and the built-in
  controls do not send `?locale`. Recommended: as designed; rights are per document, so no built-in
  gate reads the locale.
- [non-blocking] Defect 7 is closed by `needs` (AC9); the defects document entry is to be marked.
  Recommended: mark it when this step merges.
- [non-blocking] Where a component's right module must appear: the plugin's own right names no module in
  the chain, so a right is not required to be in `needs`. Recommended: as decided above.
- [non-blocking] A component is identified in messages by its slots and columns, because the published
  `TranslationComponent` has no name. Recommended: as decided; a `name` member is an additive change
  after 1.0 if the messages prove too vague.
- [non-blocking] Text for the README, proposed and not written: "A guarded control or column runs your
  gate once per admin request, as a local request for the signed-in user: it holds the user, the
  headers, the payload instance and the language, an empty query and no body. Keep the gate free of
  anything that reads the route's parameters. Your auth strategies run once more on every admin page that
  holds a guarded control, so a strategy must be safe to repeat." Recommended: the owner places it
  with the parent's step 5 lines (reserved segments, startup refusal of a first segment Payload's router
  dispatches elsewhere, hidden controls when a later plugin takes a collection slug).
- [non-blocking] Step 3 repeats "the `TranslatorGate` JSDoc amended for the panel request" in the design.
  Recommended: this step writes it (AC22); step 3 amends only what its own narrowing changes.
- [non-blocking] Step 1's note (a), a module `name` read at several points of `setUpModules`, and note (b),
  the `rightsFromAccess` shim reading `access` once, stay recorded for step 3 where the shim goes; this
  step touches neither.
- [non-blocking] Five tests and eight type errors in `src/__tests__/public-surface` are red on the
  untouched tree, from guards that name entry points (`provider`, `runner`) the parent's layout step
  creates. Recommended: leave them; AC24 and AC26 hold their set.

## Decisions by the owner

2026-12-09 — approved by the owner: build as written.

## Closing note

Build step 2 is built. D4 stands: the spike held, so the guarded wrapper is the design.

- **AC1 (spike), met.** In `apps/dev`, with probe targets, a signed-in holder got all three markers through
  `admin.dependencies` and the generated import map: `data-probe="server"` and `"client"` on the list view and
  `data-probe="cell"` once per row. The props a client target receives are the host's serialisable `props`
  only (the probe's `marker`); a list cell receives `rowData` and, when set, `cellData`. A server target
  additionally receives Payload's own server props; the gate and the props list never reach the client config.
- **AC2, AC15, AC16, AC17, met** by integration tests in `apps/dev/src/integration/translator/`
  (`a-guarded-target-keeps-its-gate-server-side`, `the-panel-asks-as-the-route-does`,
  `a-gate-has-its-own-request`, `the-panel-runs-the-strategies-once`), run locally on sqlite after a rebuild.
  Each was checked against one mutation of the shipped code (locale assignment removed, request shared across
  gates, memo disabled, props leaked into admin config) and went red.
- **AC20 (walk), met.** Gates answering true: the control on a document edit view, the dashboard and status
  column on the list view, and all three probe targets for a holder. Gates refusing (temporary switch): none of
  them, including the probes, and the list render ran the counting strategy once for the wrapper (plus the one
  run Payload's own page needs). Probe targets, the counting strategy, the refuse switch and the dev server
  are removed; `payload-types.ts` and `payload.config.ts` are back to HEAD.
- **AC21, met.** Import maps regenerated in `apps/dev` and `apps/cms`; each holds `GuardedTarget.server`.
- **AC24.** Failing set equals the baseline (the five public-surface guards). Removed tests and their successors
  are listed in the review log.
- **AC26, AC27.** check-types: the eight baseline lines. lint: 0 errors. check-security passes; 28 `security-allow`.
- **Two changes after review.** A column's identity is its name, cell and right (label no longer part of it,
  first label wins); the fingerprint now tells a sparse array from an empty one.

Left open (none blocking): an `async attach` places its slots after boot checks ran and is not detected; every
gate's request shares one principal object, so a gate mutating `req.user` is seen by the next; `isNavigationSignal`
could be replaced by Next's `unstable_rethrow` if it gives the same answer for the signals a gate throws.
