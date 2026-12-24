## Architecture Design — the narrow module and component context

### The ask (ground truth)

Design the context that a hand-written `TranslationModule` and `TranslationComponent` receive, in
place of the internal `ConfigTimeContext`: read-only settings, a route registered only behind a
named right, an admin slot, optional hooks whose data only gains fields. The built-in modules and
components are stated on it, and every internal dependency left over is named. The shape of a
module's own rights (parent D8) is decided here.

Parent: `./2026-12-09-the-public-surface-is-sized-by-its-readers.design.md` (D7, D8, build step 2).
Contract and acceptance list AC1-AC6: `./2026-12-09-the-narrow-module-context-is-designed.task.md`.
Writes no source.

Second pass. The seam trace `./2026-12-09-the-narrow-module-context.seam-trace.md` reopened D1,
D2, D3, D4, D5 and D7. Each of them was decided again from three new candidates; the table
"Findings answered" below maps every finding to the decision that answers it. D6, D8 and D9 were
not reopened; D8 changes only as a consequence (its name lists).

Third pass. The round-2 seam trace reopened D2 and D4. The owner decided all three of its open
decisions (dated under "Decisions by the owner" below), so no candidate comparison was run again:
this pass designs their consequences into D2 and D4, and turns round-2 findings 4-10 into guards
and build-step notes on D2, D4 and D7. D1 and D8 change only as consequences (D1: the module name
becomes a path segment; D8: one more `/module` name).

Decisions by the owner (2026-12-09, after the round-2 trace):

- Every route of a module lives under the module's own name as a path prefix, the same way D1
  reserves module names. Built-in routes live under the plugin's reserved names, so a new built-in
  route in a minor release cannot collide with a host module's route (round-2 finding 2).
- Coverage of a plugin route by a host endpoint is detected by running Payload's own path matcher
  for each registered plugin route against every host endpoint, and it warns while defect 8 is
  undecided (round-2 finding 1).
- The `props` a component hands to its target are typed as serialisable data only, with no
  functions, so a function in `props` fails to compile (round-2 finding 3).

Fourth pass. The round-3 seam trace reopened D2 and D6. The owner decided both of its open
decisions (dated below), so again no candidate comparison was run: this pass designs their
consequences into D2 and D6, changes D1's name rules to match, revises the third pass's
assumptions that the answers replace (built-ins under `{basePath}/translator/<x>/`, `ENDPOINTS`
carrying a module, the moved README URLs), and turns round-3 findings 3-9 into guards and
build-step notes on D2, D4 and the version story.

Decisions by the owner (2026-12-09, after the round-3 trace):

- Startup refuses when the first path segment of any plugin route, read after `basePath` or
  directly when `basePath` is empty, is a collection slug or starts with `globals`. The message
  names what to change: `basePath`, or the module's name. An empty `basePath` stays allowed
  (round-3 finding 1).
- Built-in routes live directly under `basePath`, with no module name in the URL
  (`/api/translator/run/…`), so the README addresses stay as they are and `translator` no longer
  appears twice. Host module routes live under `{basePath}/<module-name>/…`. The first segments
  of built-in routes form a reserved set of module names, reserved with headroom before 1.0, so a
  new built-in route in a minor cannot meet a host module; a host module named in the reserved set
  refuses at startup (round-3 finding 2).

Fifth pass. The round-4 seam trace reopened D2 and D6 on one finding: Payload discards a throw
from `onInit` (it clears its cached promise and retries `init` with `onInit` disabled), so the
`onInit` refusal of the fourth pass lasts one request. The owner decided it (dated below), so no
candidate comparison was run: this pass designs that answer into D2 and D6, and turns round-4
findings 2-8 into guards and build-step notes on D2, D4 and the version story, each written to
become an acceptance criterion of the build contract. The owner also decided that no further seam
trace runs on this design: the next step is the build contract.

Decisions by the owner (2026-12-09, after the round-4 trace):

- A clash the plugin finds only at startup (a collection added by a plugin listed after it, or one
  of Payload's own `payload-*` collections) does not refuse. The plugin records the routes cut
  off at `onInit`, hides their controls in the admin panel, and logs an error naming what to
  rename. The refusal at config time stays as it is (round-4 finding 1).
- No fifth seam trace; the build contract follows this pass.

Requirements (ids taken from the parent where they correspond; R9 and R10 are this design's own):

- R1 (in) Every name this design adds to an entry point is needed by a hand-written module or
  component scenario, or by the host-config scenario (AC3, AC6).
- R2 (in) A hand-written module and component compile from the published names alone, in object
  and class form; the built-ins are stated on the public context and each leftover is named (AC2,
  AC4).
- R4 (in) The names added are written in G2's lists (AC6).
- R9 (in) The shape of a module's rights is decided, with a rejected alternative (AC5).
- R10 (in) Exactly one place registers a module's route, and it is behind a named right (AC1).
- R3 (out) The root layout: parent build step 3.
- R5 (out) The `DEPRECATIONS.md` entry: parent build step 5; this design supplies its lines.
- R6 (out) The README.
- R7 (out) `./client/*` keys.
- R8 (out) Behaviour behind names, except where this design's contract decides it (defect 7, below).

NFR dispositions:

- Failure at config time: decided. Misuse refuses at startup with `TranslatorConfigError`.
- Security: decided. No module route is reachable without a signed-in user and a named right. No
  admin component a module or host adds renders for a user who does not hold its named right: the
  plugin withholds it. A component never receives a gate, the access object or a check.
- Contract versioning: decided. The contexts are implemented by the plugin and called by modules,
  so a method added to them breaks nobody; `TranslationModule` and `TranslationComponent` gain only
  optional members; hook data only gains fields; the route path grammar, the module name grammar
  and the serialisable `props` type only widen, within the limits D1 and D2 name; a new built-in
  route is additive, because its first segment comes from the reserved set, which no host module
  can take.
- Migration: decided. Prerelease; no stored data changes; the moved rights get lines in the parent's
  one `DEPRECATIONS.md` entry.
- Performance: config time, plus one decided budget at admin render: one run of the auth
  strategies by the wrapper per admin request, beside the one Payload's own `initReq` already
  makes (`executeAuthStrategies`, no permission pass), and one gate call per gate function per
  request, whatever the number of slots and rows. Startup adds one path match per pair of plugin
  route and host endpoint (tens of pairs) and one lookup per route in the collection slugs.

**Vectors:** structure + contract + evolution (leading: contract).

- contract: the context is the seam between the plugin and every module a host writes; after 1.0
  it cannot narrow.
- evolution: the built-ins move onto it and the plugin's `access` loses three rights, in prerelease
  steps that each revert alone.

Sanctioned decisions (not reopened): parent D7 (open through a narrow context, built-ins rewritten
on it), parent D8 (no right has a default or is optional; `translateInBulk`, `publish`,
`manageJobs` belong to `documentTranslation`; a later right is a major), parent D1 (scenarios in
natural form, object and class), D2 (placing rule), D6 (one home per name); the owner's three
decisions after the round-2 trace, listed above (module path prefix, coverage by Payload's
matcher, serialisable `props`), with the first narrowed by the round-3 answer to host modules; and
the owner's two decisions after the round-3 trace (the collection and `globals` segment refusal;
built-in routes directly under `basePath` with a reserved set of first segments); and the owner's
decision after the round-4 trace (a clash found only at `onInit` cuts the route off, hides its
controls and logs an error; the config-time refusal is unchanged).

Settled from the installed code (Payload 3.90.1, path-to-regexp 6.3.0), for the two questions the
trace could not answer from its model:

- `/audit` and `/audit/` are the same route to Payload, and so are `/audit` and `/AUDIT`:
  `handleEndpoints.js:161-178` takes the first endpoint whose `match(path, { decode })` matches,
  and `match` defaults to non-strict and case-insensitive (checked by running it). Matching is to
  the end, so routes of different segment counts never overlap.
- The user a server component receives (`ServerProps.user`) does carry `_strategy` and
  `collection` (`applyUserReadAccess.js:4-9` copies them back), so the channel would match. It is
  the user after field read access, though: fields the user may not read are absent, and Payload's
  own type comment says access checks should use the full principal. The panel therefore does not
  use it (D4).

### Decision points

- D1 [load-bearing] A module is data (name, rights, hooks) plus calls on a context during a synchronous setup; the plugin owns the `translator` namespace and the reserved route segments (axis: contract-shape · irreversible)
- D2 [load-bearing] `addRoute` is the one place a module registers a route; the route names its right by reference; built-in routes live directly under `basePath`, a host module's under its own name; no route's first segment is a collection slug or `globals…`; host coverage is found with Payload's matcher (axis: trust-boundary · irreversible)
- D3 [load-bearing] A module's rights: a required factory parameter, exposed as named data, referred to by `{ module, right }` everywhere (axis: contract-shape · irreversible)
- D4 [load-bearing] A component gets a guarded slot and a guarded `ui` column, each behind a named right the plugin enforces, hands its target serialisable `props` only, and names the modules it needs (axis: contract-shape · irreversible)
- D5 [load-bearing] The built-ins' internals live in a plugin-private registry keyed by instance (axis: contract-shape · reversible)
- D6 [load-bearing] Read-only settings are `{ basePath }` only; an empty `basePath` stays allowed, and its first segment may not be one Payload's router dispatches elsewhere (axis: versioning-compat · irreversible)
- D7 [load-bearing] Hook data is published narrowed, under the internal names; `afterSave` says what it promises; no outcome hook in 1.0 (axis: versioning-compat · irreversible)
- D8 [minor] Three root names and a `/module` entry point with six (axis: contract-shape · reversible)
- D9 [minor] Three prerelease steps before the parent's layout step, publishing after it (axis: rollout-sequence · reversible)

### How it lands on the system

Reuse:

- `PluginConfigBuilder` (`server/modules/plugin-config/PluginConfigBuilder.ts`) stays the only
  writer of the Payload config (`applyTo`, :140-149); every contribution is buffered and applied
  after all modules and components ran. The new contexts are per-member objects in front of it.
- `holdsCapability` (`server/shared/access/holdsCapability.ts:14`) answers a gate; `withErrorHandler`
  wraps handlers; `PLUGIN_FIELD_MARK` marks plugin columns; `payloadForModules` guards the payload
  handed to hooks; `refuseDuplicateNames` (`plugin.ts:185`); `channelOf` (`channelOf.ts:15`).
- Payload's public `executeAuthStrategies` (`payload` index :62), `createLocalReq` (`payload` index :637),
  `admin.dependencies` (`config/types.d.ts:784-786`, read by the import-map generator) and
  `RenderServerComponent` from `@payloadcms/ui`, which merges `serverProps` into a server
  component, list cells included (`renderCell.js:131-136`).

Touch:

- `server/modules/plugin-config/types.ts` and `PluginConfigBuilder.ts`: split into the published
  contexts and internal parts; `addEndpoints` deleted; `addConfigModifier` and `addAdminProvider`
  internal; `componentKey` (:41-42) keyed on the guarded target plus a fingerprint;
  `registerEndpoints` (:195-204) runs before the admin providers are attached (:144-147).
- `server/modules/plugin-config/routeKey.ts` and `abilities.ts`: the exact key is replaced by the
  path grammar, the module path prefix and the overlap rule; abilities read the routes that
  registered.
- `src/types/wire/endpoints.ts`: unchanged. Built-in paths stay relative to `basePath`
  (`/enqueue`, `/run/:collection_slug/:collection_id`), so the admin and the README keep their
  addresses and no client code learns a prefix. Only the server applies a prefix, and only to a
  hand-written module's routes (`modulePathPrefix.ts` in plugin-config).
- No new dependency. The host-coverage check loads `path-to-regexp` through Payload's own
  resolution (`createRequire` anchored at the resolved `payload` package), so its `match` is the
  one Payload's router runs, whatever Payload version the host installed (round-3 finding 4).
- `server/features/createTranslationRoutes.ts`, `translate-field/route.ts`, `staleness/route.ts`:
  return `ModuleRoute`s; `withAccessCheck` and the `ASKED_BY` table (`shared/access/capabilities.ts`)
  go.
- `enqueue-translation/handler.ts:118`, `cancel/handler.ts:71`, `shared/access/authorisedHandles.ts:40`:
  ask through `rightCheck`.
- `client/widgets/translate-document/ui/TranslateDocument.{export,server}.tsx`,
  `bulk-translation-dashboard/ui/BulkTranslationDashboard.{export,server}.tsx`: become guarded
  targets; they drop `access` and `askFromThePanel` (deleted).
- `plugin.ts:142-160, 185-198, 287-337`: the right table, reserved names, module setups before
  component attaches, `needs`.
- `composition/modules/documentTranslation.ts:14`, `fieldTranslation.ts:13`,
  `server/modules/provenance/Provenance.module.ts:13`: renamed into the `translator:` space, from
  one names file; `plugin.test.ts:114,120` follow.
- `src/types/TranslatorAccess.types.ts`: `TranslatorAccess` becomes `{ translate }`; the
  `TranslatorGate` JSDoc states what `req` is in the panel.
- `src/__tests__/public-surface/*`, `package.json` `exports`, `tsconfig.check.json` paths.
- `client/app/cache/CacheProvider.export.ts` (`plugin.ts:333-343`): today it freezes `abilities`
  into `clientProps` at config time. It becomes a server provider that reads the routes cut off
  at `onInit` when the admin renders and hands the client `CacheProvider` the abilities of the
  routes that registered minus those (round-4 finding 1; Payload's `NestProviders` renders a
  provider through `RenderServerComponent` with `payload` in `serverProps`,
  `@payloadcms/next/dist/layouts/Root/index.js:127-135`).

Add: `src/module/index.ts`; `plugin-config/TranslationModule.interface.ts`,
`TranslationComponent.interface.ts`, `ModuleContext.interface.ts`, `ComponentContext.interface.ts`,
`ModuleRoute.types.ts`; `translation-run/ModuleHooks.types.ts`; the builder's parts
`RightTable.ts`, `guardedRoute.ts`, `routeOverlap.ts`, `hostCoverage.ts`, `routerDispatchClash.ts`,
`modulePathPrefix.ts`, `builtInRegistry.ts`, `builtInNames.ts` (built-in module names and the
reserved route segments), `moduleContextFor.ts`, `componentContextFor.ts`, `RouteCutOff.ts` (the
per-config record of routes cut off at `onInit`), so it stays under the file-size ceilings;
`CacheProvider.server.tsx` beside `CacheProvider.tsx`; the
guarded wrapper `GuardedTarget.server.tsx` and the per-request panel request it reads (location
under `client/shared/ui/`, public key per Open questions).

Not modules, unchanged: auto-translate, stored-once, row-links and the run-record modifiers
(`plugin.ts:326-332`).

### The design

**Abstractions.** The published contract, as text an implementer reads:

```ts
// "." (root)
interface TranslationModule {
  readonly name: string;
  readonly rights?: Readonly<Record<string, TranslatorGate>>;
  setup?(ctx: ModuleContext): void;
  beforeTranslation?(state: BeforeTranslation): Promise<{ readonly moduleState?: Readonly<Record<string, unknown>> }>;
  afterSave?(state: AfterSave): Promise<void>;
}
interface TranslationComponent {
  readonly needs?: readonly string[];
  attach(ctx: ComponentContext): void;
}
type TranslatorAccess = { readonly translate: TranslatorGate };
type DocumentTranslationAccess = {
  readonly translateInBulk: TranslatorGate;
  readonly publish: TranslatorGate;
  readonly manageJobs: TranslatorGate;
};
// unchanged signature; JSDoc amended (D4)
type TranslatorGate = (args: { req: PayloadRequest; channel: TranslatorChannel }) => boolean | Promise<boolean>;
// documentTranslation(options: { readonly access: DocumentTranslationAccess }): TranslationModule

// "/module"
interface ModuleContext {
  readonly settings: { readonly basePath: string };
  readonly collections: readonly string[];
  addRoute(route: ModuleRoute): void;
  rightCheck(right: { readonly module: string; readonly right: string }): (req: PayloadRequest) => Promise<boolean>;
}
type ModuleRoute = {
  readonly method: "get" | "post" | "put" | "patch" | "delete";
  readonly path: `/${string}`;
  readonly right: { readonly module: string; readonly right: string };
  handler(req: PayloadRequest): Promise<Response>;
};
interface ComponentContext {
  readonly settings: { readonly basePath: string };
  addSlot(slot: {
    readonly slot: "beforeDocumentControls" | "beforeListTable";
    readonly component: { readonly path: string; readonly exportName?: string };
    readonly right: { readonly module: string; readonly right: string };
    readonly props?: (collection: { readonly slug: string }) => { readonly [key: string]: SerializableValue };
  }): void;
  addColumn(column: {
    readonly name: string;
    readonly label?: string;
    readonly cell: { readonly path: string; readonly exportName?: string };
    readonly right: { readonly module: string; readonly right: string };
  }): void;
}
type SerializableValue =
  | string | number | boolean | null | undefined
  | readonly SerializableValue[]
  | { readonly [key: string]: SerializableValue };
type BeforeTranslation = {
  readonly payload: Payload;
  readonly target: { readonly collection: string; readonly documentId: string; readonly sourceLocale: string; readonly targetLocale: string };
  readonly sourceData: Readonly<Record<string, unknown>>;
  readonly moduleState: Readonly<Record<string, unknown>>;
};
type AfterSave = {
  readonly payload: Payload;
  readonly target: BeforeTranslation["target"];
  readonly moduleState: Readonly<Record<string, unknown>>;
};
```

The plugin's own right is written `{ module: "translator", right: "translate" }`. The built-in
modules are named `translator:document-translation`, `translator:field-translation` and
`translator:provenance`.

A route's `path` is relative to its module's prefix. A hand-written module named `audit` that adds
`{ method: "get", path: "/export" }` is served at `{basePath}/audit/export`. A built-in's routes
have no prefix: they are served directly under `{basePath}`, as today (`/api/translator/enqueue`,
`/api/translator/run/:collection_slug/:collection_id`), whichever built-in owns them. A
hand-written module name is one lowercase path segment, `[a-z0-9][a-z0-9_-]*`, and may not be
`translator` or any name in the reserved set of built-in first segments (D1), so no host module's
first segment can be one a built-in route uses or may use.

- `ModuleContext` holds the invariant "a module contributes nothing the plugin did not check":
  routes only through `addRoute`, rights only through `rightCheck`, both through one resolver.
  Callers: three built-in modules and the scenario (ST1).
- `ComponentContext` holds "a component renders only for a holder of its right, and sees no gate":
  the plugin places its own guarded wrapper in the slot or cell and renders the host's target
  through it. Callers: three built-in components and the scenario.
- The right reference `{ module, right }` is written inline, not named: one form for routes,
  `rightCheck`, slots and columns, resolved by one `RightTable`.
- `RightCheck` and `mayUse` are gone: no component receives a check, and a handler holds a real
  request.

**Dependency direction.** `composition/{modules,components}` → `server/modules/plugin-config`
(contexts, builder, right table, built-in registry) → `server/modules/translation-run` (internal
`ChainMember`) and `server/shared/{http,access}`. The narrowing adapter `toChainMember` lives in
plugin-config, so `translation-run` never learns the registry. The guarded wrapper is a boundary
file importing only `server/shared/access` (ST2, as client widgets already may). No cycle.

**Placement.** Files as listed under "How it lands". `src/module/index.ts` re-exports the six
`/module` names; `src/index.ts` the three root names.

**Data flow and ownership.**

- The right table is built once at config time from `TranslatorAccess.translate` (under the
  reserved module `translator`) plus each listed module's `rights`, copied into a frozen map of own
  keys keyed by module name, and is immutable afterwards. Later mutation of a `rights` object has
  no effect.
- The module-name namespace is owned in two parts: the plugin owns `translator`, every
  `translator:*` name and every name in the reserved set; the host owns every other name (D1).
  The route space under `basePath` is owned by first segment: every segment in the reserved set is
  the plugin's (the built-ins use some and keep the rest for later), every other first segment is
  the host module of that name's (D2).
  Payload's router reads the first segment under `/api` before the plugin's routes, as a
  collection slug or a `globals` prefix; a plugin route whose first segment it would read that way
  refuses at config time; one the plugin can see only at `onInit` (a collection added later) is
  cut off: recorded, its controls hidden, an error logged (D2, D6).
- A route's right lives only on its registration; `ASKED_BY` is deleted, so there is no second
  table (ST4).
- The admin's abilities are derived from the routes that actually registered, after host
  endpoints were taken into account, minus the routes cut off at `onInit`. The cut-off record is
  written once, by the plugin's `onInit`, before the first admin render, and only read afterwards;
  it is per plugin call, so two Payload configs in one process do not share it.
- A module's run contribution is kept only under its own `name`.
- The panel principal (the `executeAuthStrategies` result) is resolved once per admin request;
  each gate call builds its own request from it with `createLocalReq` (own data loader, own
  `context`, no transaction), and a gate's answer is memoised as a promise per gate function for
  that request. No request object is shared between two gate calls.

**Contract.** Shape: synchronous `setup` and `attach`; the plugin wraps every route and every
admin component a module or host adds; checks are keyed by a right reference. Version story: the
contexts gain methods, the module and component interfaces gain optional members, hook data gains
fields, the path grammar, the module name grammar and `SerializableValue` widen, and the plugin
adds built-in routes whose first segment is in the reserved set; anything else is a major. The
widenings allowed are named (round-3 finding 9): a module name never gains uppercase or `/`,
because the router matches case-insensitively and names are compared for equality; a path gains
uppercase or modifiers only together with an overlap rule that uses `match`. Adding a name to the
reserved set after 1.0 is a major, since it can refuse a host's existing module. Moving a route
between built-ins changes no URL, but it can change the host's config (round-4 finding 8): moving
a route into a built-in the host lists separately (`fieldTranslation()` beside
`documentTranslation()`), or folding one built-in into another, is a major unless the factory the
host already lists keeps registering that route under the right it already names; a split hosts
must not see is minted inside an existing factory, as `translator:provenance` is. Failure at the
seam: see Vector gates.

**Evolution.** Three prerelease steps that each revert alone, then the publishing step after the
parent's layout step. One shim (step 1 reads `documentTranslation`'s rights from the old four-key
`access`) with its removal in step 3. Step 2 opens with a go/no-go spike and a named fallback.
Point of no return: the 1.0 release.

**Hook contract text** (the JSDoc on `TranslationModule`):

- `name` is unique across `modules`; a duplicate refuses at startup. It is one lowercase path
  segment (`[a-z0-9][a-z0-9_-]*`), and the module's routes are served under it. `translator`,
  every name starting with `translator:` and the reserved route segments (listed in the README)
  are the plugin's; prefix a package's modules with the package name (`acme-audit`). With an
  empty `basePath`, a name equal to a collection slug or starting with `globals` refuses at
  startup.
- `beforeTranslation` runs on every attempt. `afterSave` runs once this attempt has saved the
  target locale, before publishing and before later modules, and only when something was sent.
- The attempt can still fail after `afterSave`; a later attempt calls `beforeTranslation` again,
  and `afterSave` again only if it sends something. Record "saved in this attempt", idempotently
  per target and locale.
- When retries run out, no call follows. The final outcome reaches the host's
  `lifecycle.onCompleted` and `lifecycle.onFailed`; a package that needs it exports callbacks for
  the host to wire.
- One instance serves every concurrent run: keep per-run state in `moduleState`, never on the
  instance or in a closure.
- `afterSave`'s `moduleState` is exactly the object your own `beforeTranslation` returned in this
  attempt (`{}` when it returned none), never another module's. Hooks are called on your instance,
  so a class's `this` is the instance.
- Under drafts the saved locale is a draft until publishing, which comes after `afterSave`: read it
  with `draft: true`. Under a runner that supplies a transaction, reads through `payload` do not see
  this attempt's save, and your writes are not part of the attempt and are not rolled back with it.
- `payload` refuses writes to the run's own collection; `payload.db` is not covered.
- Under the default runner a throw is logged under your name and the run continues without your
  contribution; under a runner that supplies a transaction, a throw fails the attempt and rolls
  back its save (`runChain.ts:22-31`, `swallowOrThrow.ts:19-26`).
- No timeout: a hanging hook holds its run. Best effort: if the process stops between the save and
  your call, nothing calls you for that save.
- Hooks are optional, hooks added later are optional, hook data only gains fields.

**Per-built-in table (AC4).**

| Built-in | Leftover (named) or "public context only" |
|---|---|
| `documentTranslation` (`translator:document-translation`) | leftover: `taskRunnerFactory` (and its run/stop capabilities), `runRecordStoreFactory`, `schemaMap`, `walk` (`LanguageTable`), `ProvenanceAccess` (the store and staleness factories; the coupling to the provenance module remains), `settings.failedWindowMs`, `settings.maxDocumentsPerRequest`, all through the built-in registry (D5). Public: `addRoute` ×8 (served directly under `{basePath}`, unchanged), `rights`, `rightCheck` ×3, `collections` |
| `fieldTranslation` (`translator:field-translation`) | leftover: `schemaMap`, `translationProvider`, `walk`, `settings.fieldTextLimit`, through the registry. Public: `addRoute` (right `{ module: "translator", right: "translate" }`) |
| provenance (`translator:provenance`, internal) | leftover: `addConfigModifier` ×3 (slug guard, collection, delete hook); `scope` and `leaves` in its internal hook data; the `Criterion` handed to `wireTranslateRunner` outside the module (`plugin.ts:298`); recorder and staleness factories by plugin closure. Public: `addRoute` ×2 (right `translate` of `translator`), `collections` |
| `translateDocumentControl` | public context only: `addSlot` `beforeDocumentControls`, right `{ module: "translator", right: "translate" }`, `needs: ["translator:document-translation"]`, props `{ collectionSlug }` |
| `bulkTranslationDashboard` | public context only: `addSlot` `beforeListTable`, right `{ module: "translator:document-translation", right: "translateInBulk" }`, `needs` |
| `translationStatusColumn` | public context only: `addColumn` with right `{ module: "translator", right: "translate" }`, `needs: ["translator:document-translation"]` (its cell reads `GET /list-state/:collection_slug`, a `documentTranslation` route, and renders nothing when `abilities.listState` is false) |

No row names `ConfigTimeContext`: the leftovers reach the built-ins through D5's registry, which is
not that type.

**Scenario sketch (AC2), published names only:**

```ts
import type { TranslationModule, TranslationComponent, TranslatorGate } from "@focus-reactive/payload-plugin-translator";
import type { AfterSave, BeforeTranslation, ComponentContext, ModuleContext, ModuleRoute, SerializableValue } from "@focus-reactive/payload-plugin-translator/module";

declare const isAdmin: TranslatorGate;
// served at {basePath}/audit/export
const exportRoute: ModuleRoute = { method: "get", path: "/export", right: { module: "audit", right: "exportAudit" }, handler: async () => Response.json({}) };
const exportProps = (basePath: string): { readonly [key: string]: SerializableValue } => ({ basePath, format: "csv" });

class AuditTrail implements TranslationModule {
  readonly name = "audit";
  readonly rights = { exportAudit: isAdmin };
  setup(ctx: ModuleContext): void { ctx.addRoute(exportRoute); }
  async beforeTranslation(state: BeforeTranslation) { return { moduleState: { seen: Object.keys(state.sourceData).length } }; }
  async afterSave(state: AfterSave): Promise<void> { void state.moduleState; }
}
const auditTrail: TranslationModule = { name: "audit", rights: { exportAudit: isAdmin }, setup: (ctx) => ctx.addRoute(exportRoute) };

class ExportButton implements TranslationComponent {
  readonly needs = ["audit"];
  attach(ctx: ComponentContext): void {
    ctx.addSlot({ slot: "beforeListTable", component: { path: "/components/ExportButton" },
      right: { module: "audit", right: "exportAudit" }, props: () => exportProps(ctx.settings.basePath) });
  }
}
const auditColumn: TranslationComponent = { needs: ["audit"], attach: (ctx) => ctx.addColumn({ name: "audit",
  cell: { path: "/components/AuditCell" }, right: { module: "audit", right: "exportAudit" } }) };
// ExportButton may be a server or a client component; it renders only for holders of exportAudit.
// @ts-expect-error a function is not serialisable data
const broken: TranslationComponent = { attach: (ctx) => ctx.addSlot({ slot: "beforeListTable", component: { path: "/components/ExportButton" }, right: { module: "audit", right: "exportAudit" }, props: () => ({ onExport: () => {} }) }) };
```

### Requirement coverage

| R | Design element |
|---|---|
| R1 | Three root and six `/module` types, each tied to a scenario in D8; the shapes passed to methods, including the right reference, are written inline and add no names; `SerializableValue` is the one recursive type that cannot be written inline |
| R2 | The scenario sketch compiles from published names in object and class form; the built-ins are stated on the contexts with leftovers named in the per-built-in table (D5) |
| R4 | The G2 entries in D8 |
| R9 | D3, with alternatives (A), (C) and the reference forms rejected with their reasons |
| R10 | `ModuleContext.addRoute` is the only door: `addEndpoints` is deleted and `addConfigModifier` is internal; every route names a right by `{ module, right }`, its own module's or `translator`'s; a host module's route lives under its module's name, a built-in's directly under `basePath` with a first segment from the reserved set; no two plugin routes overlap, and none has a first segment Payload's router dispatches elsewhere (D2) |

### Findings answered

| Finding | Decision | Prevented at |
|---|---|---|
| F1 a module right named `translate` is ambiguous | D3 (one reference form) + D1 (`translator` reserved) + D2 | T5 step 2; breaker R1 at startup |
| F2 panel and route answer differently | D4 (whole request kept; a real local request in the panel) | T6 step 2 |
| F3 the slot's right is advisory, a column has none | D4 (the plugin withholds; columns take a right) | T2 steps 4 and 6 |
| F4 `afterSave` runs before the attempt is settled | D7 (text, named reconciliation, no outcome hook) | breaker R4 (contract text) |
| F5 exact-string route dedup | D2 (grammar, overlap refusal, covering host route skipped and warned, abilities from registered routes) | T4 steps 3 and 5 |
| F6 the symbol is reachable and spreads | D5 (registry by identity, a copy refuses) | T7 steps 1 and 3; breaker R2 |
| F7 one flat name namespace | D1 (reserved `translator:` space) | G-c rows 4-5 |
| F8 concurrency not in the published hook text | D7 guard: the JSDoc sentence + a concurrency test | T8 step 3 (text) |
| F9 `rightCheck` with an unknown right | D2/D3 guard: one resolver refuses at setup | T1 step 3 |
| F10 same-key slots collapse | D4 guard: target key + fingerprint; differing kept; column clash refuses | T2 step 3 |

Round 2 (`./2026-12-09-the-narrow-module-context.seam-trace.md`, round 2; U and G ids are its
scenarios and growth axes):

| Finding | Decision | Prevented at |
|---|---|---|
| 1 a host wildcard endpoint covers every plugin route unseen | D2 (owner): coverage found with Payload's own `match` per plugin route and host endpoint; a host path in the plugin's space that neither test classifies is warned too | U4 step 3: `/translator/:rest*` matches the probe URL of every built-in route, so each is unregistered, absent from abilities and named in a warning |
| 2 one flat route space under `basePath` | D2 (owner): every host module's route under its own name; D1 consequence: a hand-written name is one path segment. Revised in the fourth pass: built-ins directly under `basePath`, kept apart by the reserved set | G-c rows 4-5: `translator:glossary`'s `GET /glossary/terms` (`glossary` is in the reserved set) cannot meet a host module, because no host module may be named `glossary`; G-a row 4: a host module's `POST /:term` is served at `{basePath}/<name>/:term`, whose first segment no built-in uses |
| 3 client target `props` typed `Record<string, unknown>` | D4 (owner): `props` returns `{ [key]: SerializableValue }`; a JavaScript host's non-serialisable value refuses at startup | U2 step 6: `props: () => ({ onExport: fn })` fails to compile (pin) |
| 4 `afterSave` under drafts and a transactional runner | D7 text: read with `draft: true`; transactional reads do not see the save; module writes are outside the attempt | U7 b1-b4 (contract text, JSDoc criterion) |
| 5 `payload.auth` runs a permission pass; fingerprint not canonical | D4 build note: `executeAuthStrategies`; budget line corrected; the fingerprint is the sorted-key JSON of the right reference and the props | U3 steps 1 and 4; breaker B9 |
| 6 shared cached request; answer memo multiplies calls | D4 build note: a shallow copy of the panel request per gate call; the memo stores the promise | U3 step 5; breaker B8 |
| 7 `req.locale` differs between panel and route | D4 build note: the panel request is built without a locale, as a route request without `?locale`; JSDoc names `payloadAPI` `"local"` against `"REST"`; parity test covers `locale` | breaker B7 |
| 8 what `AfterSave.moduleState` holds; `this` in class hooks | D7 text + build note: only the module's own returned object; hooks called on the original instance; the concurrency test's class reads `this` | U8 steps 3-4 |
| 9 a covered route's control still offered | D2 consequence corrected (names the controls abilities hide); the status column reads `abilities.listState`; the warning names every component whose `needs` lists the module | U4 step 2; breaker B4, B5 |
| 10 how the wrapper reaches the right table | D4 build note: the plugin resolves the reference at attach and puts the gate into the wrapper's `serverProps`; the step 2 spike checks it never reaches the client config | U2 step 3 |

Round 3 (same file, round 3; V and G ids are its scenarios and growth axes):

| Finding | Decision | Prevented at |
|---|---|---|
| 1 a first segment Payload's router reads as a collection slug or `/globals` | D2 + D6 (owner): startup refuses a plugin route whose first segment under `/api` (that of `basePath`, or of the route itself when `basePath` is `""`) is a collection slug or starts with `globals`; the message names `basePath` or the module name; `""` stays allowed | V3 step 1: `basePath: ""` with collection `glossary` and module `glossary` refuses naming the module; module `globals` refuses; breaker B1: `basePath: "/translator"` beside a collection `translator`, or `"/ext/translator"` beside `ext`, refuses naming `basePath` |
| 2 public URLs name the built-in that owns them | D2 (owner): built-in routes directly under `basePath`; host module routes under their name; the reserved set of first segments, with headroom; D1: a host module named in the set refuses | G-d rows 3-4: `/run/…` moving to `translator:jobs` or `/field` folding into `translator:document-translation` keeps `{basePath}/run/…` and `{basePath}/field`; the README addresses are unchanged |
| 3 "covers" judged on one probe value | D2 build note: a host path with a custom parameter pattern is classed partial, never covering | V2 step 5: H7's `:slug([a-z_]+)` is partial, `list-state` stays registered, `blog-posts` is answered by the plugin |
| 4 the version guard runs in this repository, not in the host | D2 build note: `path-to-regexp` is loaded through Payload's own resolution; no pin and no version test | V2 step 7: the matcher is the host's Payload's by construction |
| 5 the JavaScript walk and the fingerprint | D4 build note: the walk accepts primitives, arrays and objects whose prototype is exactly `Object.prototype`, and refuses a cycle; the fingerprint encodes `NaN`, `±Infinity`, `-0` and `undefined` distinctly; "total" corrected | V4 steps 2-4: `{ b: new Bar() }`, `Object.create(null)` and a cycle refuse at startup naming the key; `{ limit: NaN }` and `{ limit: null }` give two entries |
| 6 panel locale differs with `fallback: false` | D4 build note: the panel request takes the locale a route without `?locale` gets (`null` when `fallback` is false); the JSDoc limits the parity to routes called without `?locale` | V7 b1: the gate sees `null` in the panel as at the route, so the button is hidden, not shown-then-403 |
| 7 the auth strategies run twice per admin request | D4 build note: budget and count test say "one run by the wrapper, beside Payload's own"; the JSDoc and README say a host strategy must be safe to repeat; `canSetHeaders: false` | V5 step 3 (count test reads two, by design) |
| 8 the memo key and the shared `req.context` | D4 build note: the memo is keyed by the gate function; each copy gets a fresh `context: {}` | V6 step 5: the key is present in `serverProps`; breaker B3: two gate writes see two contexts |
| 9 which grammar widenings stay additive | Version story (Contract) and D1/D2 text: no uppercase or `/` in names; uppercase or modifiers in paths only with a `match`-based overlap rule | V1 steps 1-3 (text) |

Round 4 (same file, round 4; W and G ids are its scenarios and growth axes). Every row names, in
brackets, the build step whose acceptance criterion it becomes:

| Finding | Decision | Prevented at |
|---|---|---|
| 1 the `onInit` refusal lasts one request; then every plugin route under the clash answers 404 (or the host collection's handler) with controls shown | D2 + D6 (owner): `onInit` never throws for a dispatch clash; it records the routes cut off in the plugin's `RouteCutOff`, the server cache provider removes their abilities, and `payload.logger.error` names the collection, the cut-off routes and what to rename; config time still refuses | W2 d1-d3: collection `translator` added by a later plugin beside the default `basePath`: request 1 and every later one render no `RowControls`, `RunControls`, `TranslateAllLocales`, `PickFields`, `WholeDocument`, status column; one error at boot names `basePath` and the collection; no 500. W3 d-e: module `audit` beside a later `audit` collection, module `payload-preferences`: the error names the module (build step 1) |
| 2 the gate copies share the cached request's data loader | D4 build note: cache the principal, not a request; each gate call builds its own request with `createLocalReq` | W7 step 4: a gate whose write populates `user` at depth 2 leaves no `transactionID` and no `locale` on any other gate's request; two gates under a `req.context`-guarded `users.afterRead` write two rows (build step 2) |
| 3 "covers" misjudged for `(.*)` and for `_:slug` | D2 build note: the custom-pattern exemption only for a pattern that rejects the fixed segment `Aa0-._~%20`; a segment mixing a literal and a parameter is never covering | W4 steps 2-3: `/translator/(.*)`, `/translator/:rest(.*)` and `/translator/:rest*` cover; `/translator/list-state/_:slug` and `:slug([a-z_]+)` are partial with `list-state` kept (build step 1) |
| 4 Payload resolution proven only under Node in development | D2 build note: anchored at `import.meta.resolve("payload")`, never `payload/package.json`; a production-build go/no-go in build step 1 | W4 0a-0b: `next build && next start` in `apps/dev` under webpack and Turbopack, with `output: "standalone"`, boots and serves `GET {basePath}/list-state/posts` (build step 1) |
| 5 the walk's "visited" and "primitive" too wide | D4 build note: the walk tracks ancestors only; a primitive is exactly string, number, boolean, `null` or `undefined`; the walk runs before the fingerprint | W5 steps 3-4: a shared object boots, a cycle, a symbol and a bigint refuse naming the key (build step 2) |
| 6 "set explicitly" and `fallbackLocale` | D4 build note: `locale` and `fallbackLocale` assigned after `createLocalReq` from Payload's public `sanitizeLocales({ locale: null, fallbackLocale: null, localization })`, never passed in | W6 a2, b1-b2: the parity test reads `locale` and `fallbackLocale`, with `fallback` true and false and a default locale with its own `fallbackLocale` (build step 2) |
| 7 dispatch and coverage compare differently from the router | D2 build note: `routerDispatchClash.ts` looks up the slug on a plain object, as `payload.collections[seg]` does; `hostCoverage.ts` compares methods with `===` | W3: module `constructor` under `basePath: ""` and `basePath: "/constructor"` refuse at config time; W4: a JavaScript host's `{ method: "GET", path: "/translator/:rest*" }` leaves every plugin route registered (build step 1) |
| 8 moving a route into a host-listed built-in moves its right and factory; a fold opens an unlisted route | Version story (Contract) and D2 Consequences; a pinned map of built-in factory → route → right | G-d rows 1-4: moving `POST /run/…` to a new host-listed factory, or folding `field-translation`, changes the pinned map, and the test's message says "major unless the listed factory keeps the route under its right" (build step 1) |

The round-4 trace's open questions: 1 — assumed: a built-in split may be host-listed; such a split
is a major under the version story unless the listed factory keeps the route (finding 8). 2 —
carried unchanged (Open questions).

The round-3 trace's open questions: 1 — yes, `globals` is guarded, by the owner's answer (finding
1). 2 — assumed: built-in controls do not send `?locale` (Open questions).

The round-2 trace's open questions: 1 — the memo is keyed by the reference and stores the promise
(finding 6; the fourth pass keys it by the gate function, round-3 finding 8). 2 — the panel request carries the locale a route request without `?locale` gets
(finding 7). 3 — through `serverProps`, with the fallback named in D4 (finding 10).

The trace's open questions: A1 — the plugin owns `translator` and `translator:*`, the host the rest
(D1). A2 — the host's `props` reach the target; there is no `mayUse` (D4). A3 — yes, concurrent;
said in the published text (D7). A4 — yes, the plugin withholds (D4). A5 — does not arise,
references are explicit (D3). Q6 — a spread built-in refuses at startup and its hooks never run
(D5).

### Vector gates

- contract, the other side misbehaves (the other side is a hand-written module or component):
  - (a) slow: `setup` and `attach` are synchronous, and a promise returned from either refuses at
    startup. Hooks get no plugin timeout, because a timeout without cancellation would let a hook
    keep writing after its run settled; the bound is the runner's job lifetime (Payload Jobs
    reclaim at boot) or, under the sync runner, the platform's request timeout, and the contract
    says so. Route handlers and gates are bounded like any Payload endpoint, by the platform. A
    slow gate in the panel delays only the slot or cell it guards, once per request per right
    gate function (the promise is memoised); the wrapper runs the auth strategies once per admin
    request, beside Payload's own run.
  - (b) down or throwing: a throwing `setup` or `attach` becomes a `TranslatorConfigError` naming
    the module, with the cause, and nothing is applied (the builder writes only in `applyTo`). A
    throwing hook follows the hook contract text (logged and swallowed under the default runner;
    fails the attempt under a runner with a transaction). A throwing handler goes through
    `withErrorHandler` (an `APIError` keeps its status; anything else is a logged 500 with a
    sanitised message). A throwing gate refuses with 403 at a route and renders nothing in the
    panel (logged); a navigation signal is rethrown. A target missing from the import map renders
    nothing (Payload warns); `admin.dependencies` keeps every target in it. A spread built-in
    refuses at startup.
  - (c) a shape it did not promise: refused at startup with `TranslatorConfigError`: a right
    reference to another module or to an unknown right (route, `rightCheck`, slot, column); a gate
    in `rights` that is not a function; a path outside the grammar; two overlapping plugin routes;
    a module name in the `translator` space not minted by the plugin; a copied built-in; `needs`
    naming a module that is not listed; a column name clash, or the same column name with another
    spec; a hand-written module name that is not one lowercase path segment, or that is in the
    reserved set; a plugin route whose first segment under `/api` is a collection slug or starts
    with `globals`, or reads as a slug through an inherited property such as `constructor` (the
    message names `basePath`, or the module name when the segment is one). The same clash found
    only at `onInit` (a collection added by a later plugin) does not refuse: the route is cut off,
    its controls hidden, and an error logged naming what to rename;
    `props` returning a value that is not serialisable data, including a non-plain object, a
    cycle, a symbol and a bigint (reachable only from JavaScript); a shared, non-cyclic object
    passes. A host endpoint that
    covers a module route, judged by Payload's own `match`: the module route is not registered,
    abilities say so, a warning is logged naming the components that need the module (defect 8
    open). At run time: a handler returning no
    `Response` is a 500; a `beforeTranslation` returning a non-object contributes nothing.
  - (d) twice: the same module twice refuses (`refuseDuplicateNames`); an identical or overlapping
    route refuses; an identical slot spec gives one entry and a differing one gives two; the same
    column twice is skipped (`isPluginField`); `afterSave` may run on every attempt that sends
    something, and the idempotency clause covers it.
- evolution, rollback: each build step below names its rollback and its signal; step 2 has a
  go/no-go point (the spike) before anything is changed; every step is a revert with no data to
  migrate, and the one point of no return is the 1.0 release.
- headless-cms (binding through EV5, HC1, HC2): a component can add only a `ui` column, so no
  hand-written component can add a stored field to every managed collection without a migration.
  Payload's render and import-map seam (`RenderServerComponent`, `importMap`,
  `admin.dependencies`, the cell prop names) is read in one place, the guarded wrapper (HC2, CT3).
  Payload's router dispatch rules (collection slug first, by a property lookup; a `/globals`
  string prefix) are read in one place, `routerDispatchClash.ts`, and its matcher and exact
  method comparison in `hostCoverage.ts`, with `path-to-regexp` loaded from Payload's own
  resolution. Payload's `init` lifecycle (an `onInit` throw is discarded and `init` retried
  without `onInit`) is why the `onInit` pass records and logs instead of throwing.

### Decisions (ADRs)

#### D1. A module is data plus calls on a context during a synchronous setup; the plugin owns the `translator` namespace and the reserved route segments

- **Context:** Hooks must stay methods: describing them as data would make the task runner, which
  is wired with the hook chain (`plugin.ts:292`), depend on a description read after it. The
  builder already buffers every contribution and writes only in `applyTo`
  (`PluginConfigBuilder.ts:140`). Finding F7: module names are one flat namespace shared by host
  modules, third-party packages, built-ins and the internal provenance module (`refuseDuplicateNames`,
  `plugin.ts:185-196`, called after provenance is prepended), so a plugin minor adding a built-in
  or internal module refuses startup in any host already using that name. The plugin's own right
  also needs a module-like name nothing else can take (D3). The built-in names
  (`documentTranslation.ts:14`, `fieldTranslation.ts:13`, `Provenance.module.ts:13`) are not read
  outside the package, and hand-written modules are not supported yet (`types.ts:64-67`), so a
  rename costs no host anything.
- **Options considered:**
  - Data plus calls in a synchronous `setup`, with a reserved namespace `translator` and `translator:<name>` for every built-in and internal module (thin-contract, event-decoupled).
  - The same with `translator.` as the separator (anti-corruption-layer).
  - The same plus two grandfathered unprefixed names, `document-translation` and `field-translation` (event-decoupled).
  - Declare a new built-in name a major (rejected by all three: it freezes growth, and nothing checks it).
  - A separate registry space for built-ins (thin-contract, rejected: a second table and a second lookup for `needs`).
  - A `describe(view)` method returning every contribution as data, and an imperative `setup` with rights held privately (first pass).
- **Decision:** data plus calls. What the plugin must validate before anything applies (identity,
  rights, `needs`) is data; contributions are calls buffered in the builder, which already gives
  the all-or-nothing property `describe` argues for (ST5). The plugin owns the name `translator`
  and every name starting with `translator:`; a listed module whose name is in that space must be
  an instance the plugin minted in its built-in registry (D5), anything else refuses at startup.
  Every other name belongs to the host; the JSDoc advises a third-party package to prefix its
  modules with its package name, and only names the host itself listed can clash. `:` and not
  `.`, because the package reads dotted paths (`server/shared/utils/getByPath.ts`) and a module
  name keys records. Grandfathered names are rejected under ST5: no published reader of the old
  names exists, and they put two rules on one namespace. ST4: one owner per part of the namespace;
  CT1: a new built-in is additive.
- **Answers:** F7 (G-c rows 4-5: a new built-in is named `translator:<x>` and no host name can be
  in that space, so the startup refusal at G-c row 4 cannot fire); breaker R1's mirror case (a host
  module named `translator` refuses, so the plugin's right cannot be overwritten); A1. Round-3
  finding 2 with D2 (a host module cannot take a first segment a built-in route uses or may use).
- **Consequences:** `TranslationModule` gains only optional members (CT1). `setup` is synchronous.
  `TranslationModule` is declared on its own, not as `extends ChainMember`. `needs` and right
  references spell `translator:document-translation`. A module refers to its own rights by its own
  name, so a module renamed by spread no longer resolves them (D5 refuses it first). Third pass,
  from the owner's route-prefix decision (D2): a hand-written module name is one lowercase path
  segment, `[a-z0-9][a-z0-9_-]*`, refused at startup otherwise, because it is also the first
  segment of the module's routes; a package prefixes with a hyphen (`acme-audit`), not `@scope/`.
  It cannot contain `:`, so no host name can take a `translator:` name. Widening the grammar later
  is additive only within the limits the version story names: never uppercase or `/` (round-3
  finding 9).
  Fourth pass, from the owner's round-3 answer (D2): built-in routes carry no module name, so the
  plugin also reserves, as module names, the first segments its routes use or may use. The set
  lives in `builtInNames.ts` and is listed in the README:
  - in use today: `cancel`, `collection`, `document`, `document-state`, `enqueue`, `enqueue-list`,
    `field`, `list-state`, `run`, `stale`;
  - headroom, reserved before 1.0: `abilities`, `admin`, `batch`, `bulk`, `collections`, `config`,
    `documents`, `fields`, `glossary`, `health`, `job`, `jobs`, `locale`, `locales`, `provenance`,
    `publish`, `queue`, `retry`, `review`, `runs`, `settings`, `state`, `status`, `translate`,
    `translation`, `translations`, `usage`, `webhook`, `webhooks`;
  - and `translator` itself, as before.
  A host module named in the set refuses at startup, naming the set. A new built-in route takes its
  first segment from the set, or nests under one in use (`/run/…`). Adding to the set before 1.0
  costs a prerelease line; after 1.0 it is a major.
- **Reversible:** no — after 1.0 the names in `needs` and right references are contract, and a
  change to the module shape is a major for every hand-written module; before 1.0 a rename costs
  two tests (`plugin.test.ts:114,120`).
- **Guarded by:** one names file (`builtInNames.ts`) with a test that every built-in and internal
  name carries the prefix, and that every built-in route's first segment is a literal in the
  reserved set; a pinned copy of the reserved set in a test, so a change to it is a visible diff;
  boot tests "a module named `translator:x` refuses", "a module named
  `translator` refuses", "a module named `run` or `jobs` refuses", "a module named `Audit`,
  `@acme/audit` or `a/b` refuses", "a setup
  returning a promise refuses" (build step 1); the class-form G1
  scenarios; G4 extended to walk inherited members, since a member reached through `extends` is
  invisible to it today (`an-implementer-can-name-every-type.test.ts:40-46`) (build step 5).

#### D2. `addRoute` is the one place a module registers a route; the route names its right by reference; built-in routes live directly under `basePath`, a host module's under its own name; no route's first segment is a collection slug or `globals…`; host coverage is found with Payload's matcher

- **Context:** Modules push raw `Endpoint[]` today (`types.ts:43`) and each route factory wraps its
  own access check (`translate-field/route.ts:33-40`); nine `security-allow raw-endpoint`
  exceptions exist. F1: a bare `right: "translate"` is ambiguous once a module names a right
  `translate`. F5: the duplicate check compares exact strings (`routeKey.ts:9`,
  `PluginConfigBuilder.ts:109-116`), while Payload serves the first endpoint whose path matches,
  case-insensitively and with or without a trailing slash (`handleEndpoints.js:161-178`); a host
  endpoint drops a plugin route only on an exact match (`:195-204`); abilities are read from the
  plugin's own list before endpoints are registered (`:144-147`, `abilities.ts:9-23`). Several
  built-in paths carry parameters (`/list-state/:collection_slug`, `/stale/:collection_slug/:collection_id`).
  F9: `rightCheck` with an unknown right is not refused. Round 2: finding 1, a host path outside
  the grammar (`/translator/:rest*`, `/translator/(.*)`, `/:tenant/:rest*`) is not compared at all,
  though Payload's `match` accepts every plugin URL with it; finding 2, plugin routes share one
  flat space, so a new built-in route in a minor refuses startup in a host whose module route
  overlaps it. Both were decided by the owner. Round 3: finding 1, Payload's router reads the
  first segment under `/api` as a collection slug (and then reads only that collection's
  endpoints, `handleEndpoints.js:128-143`) or, by a string-prefix test, as `/globals`
  (`:118`), before it reads `config.endpoints`; a plugin route whose first segment is read that
  way registers, is reported in abilities, and answers 404. `basePath: ""` is accepted
  (`settings.ts:112`). Finding 2, the third pass put every built-in under
  `/translator/<built-in>/`, so the four README routes (`/enqueue`, `/enqueue-list`,
  `/run/:collection_slug/:collection_id`, `/field`; README "HTTP routes") changed address and named
  the built-in owning them, and moving a route between built-ins became a major. Both were decided
  by the owner (top of this document). The built-in first segments in use are `cancel`,
  `collection`, `document`, `document-state`, `enqueue`, `enqueue-list`, `field`, `list-state`,
  `run`, `stale` (`src/types/wire/endpoints.ts`, `server/features/*/route.ts`). Round 4: finding
  1, a throw from `onInit` does not stop Payload: `getPayload` clears its cached promise and
  rethrows, the next request finds the cache entry and runs `init` with `disableOnInit`
  (`payload/dist/index.js:547-564`), so the fourth pass's `onInit` refusal fails one request and
  then leaves the clash live with every control shown; decided by the owner (top of this
  document). Findings 3, 4, 7 and 8 are build notes on coverage, resolution, the router's
  comparisons and the version story.
- **Options considered:**
  - `right: "translate" | TranslatorGate`: an anonymous gate; the plugin cannot name the right, which fails R10 (first pass).
  - A bare string, the word `translate` reserved in every module's `rights`; exact keys replaced by an overlap check; a host route that overlaps is skipped (thin-contract).
  - One reference form `{ module, right }`, valid only for the registering module or `translator`; a strict path grammar; any overlap with plugin routes or host endpoints refuses (anti-corruption-layer).
  - `{ right } | { plugin: "translate" }`; one matcher reproducing Payload; most-literal-first ordering; a host overlap warns until defect 8 (event-decoupled).
  - Forbid a parameter in the first segment (rejected: it forbids a legitimate `/:term` that overlaps nothing and misses `/a/:x` against `/a/b`).
  - Register built-ins before hand-written routes (rejected: the host controls endpoint order, and ordering hides an overlap instead of refusing it).
  - Round 2, decided by the owner, not compared again: routes under the module's own name (chosen,
    now for host modules only); a reserved literal first segment for built-ins only, or declaring
    a new built-in route a major (not chosen). Host coverage by Payload's own `match` (chosen);
    treating any unreadable host path under `basePath` as covering (not chosen as the rule; kept as
    the warning for paths neither test classifies).
  - Round 3, decided by the owner, not compared again: built-ins directly under `basePath` with a
    reserved set of first segments (chosen); built-ins under `/translator/<built-in>/` with "moving
    a public route between built-ins is a major" in the version story (not chosen). Refuse a plugin
    route whose first segment the router dispatches elsewhere, keeping `basePath: ""` allowed
    (chosen); refuse `basePath: ""` altogether (not chosen).
  - Round 4, decided by the owner, not compared again: at `onInit`, record the cut-off routes,
    hide their controls and log an error, with the config-time refusal unchanged (chosen); keep
    the `onInit` throw as well, accepting that only the first request fails (not chosen); narrow
    the promise to collections visible at config time and tell hosts in the README to list a
    collection-adding plugin first (not chosen).
- **Decision:**
  - Right: `ModuleRoute.right` is `{ module, right }`; `module` must be the registering module's
    name or `translator`, otherwise the route refuses at startup. The narrowest; widening to other
    modules' rights is additive.
  - Path grammar: `/seg(/seg)*`, a segment being a lowercase literal `[a-z0-9_-]+` or `:name`. No
    trailing slash, no uppercase, no modifiers, no `//` or `..`. Case and trailing-slash variants
    cannot be written, so they cannot pass an exact compare. Widening later is additive only as the
    version story names: uppercase or modifiers together with an overlap rule that uses `match`
    (round-3 finding 9).
  - Where a route is served (owner, round 3, replacing the third pass's built-in prefix): the
    plugin serves a route at `{basePath}{prefix}{path}`. The prefix of a hand-written module is
    `/{name}` (D1 makes the name one segment); a built-in has no prefix, so its routes stay where
    they are today and where the README lists them. One server-side function,
    `server/modules/plugin-config/modulePathPrefix.ts`, maps a module to its prefix; `ENDPOINTS`
    and the admin are unchanged, because the admin talks only to built-in routes. A built-in
    route's first segment is a literal from the reserved set (D1), which no host module can be
    named; a hand-written module's first segment is its name. So the first segment under
    `basePath` is owned either by the plugin or by exactly one host module, a built-in route added
    in a minor cannot meet a host module's route, and host modules cannot meet each other because
    names are unique. Which built-in owns a route is invisible in its URL, so moving a route
    between built-ins, or folding one into another, changes no address (round-3 finding 2).
  - Router dispatch (owner, round 3, with D6): for every plugin route that would register, the
    plugin takes the first segment of `{basePath}{prefix}{path}` (the first segment of `basePath`,
    or, when `basePath` is `""`, of the route itself) and refuses at startup with
    `TranslatorConfigError` when it equals a collection slug or starts with `globals` (Payload's
    test is a string prefix, so `globalsearch` counts). The message names what to change: the
    module's name when the segment is a host module's name, `basePath` otherwise (the segment
    comes from `basePath`, or is a built-in's first segment under an empty `basePath`). The check
    reads the collection slugs from the config the plugin receives. It compares the way the
    router does (round-4 finding 7): the slugs go into a plain object and a segment clashes when
    that object's property of that name is truthy, as `payload.collections[seg]` is in
    `handleEndpoints.js`, so `constructor` (inherited from `Object.prototype`, after which the
    router throws on `collection.config.endpoints`) clashes too. `routerDispatchClash.ts` is the
    one place that encodes the router's dispatch order. It checks the routes that register, not
    the whole reserved set (Open questions).
  - The clash found only at startup (owner, round 4, replacing the fourth pass's `onInit`
    refusal). The same check runs once more from the plugin's `onInit`, over
    `payload.collections`, so a collection added by a plugin listed after this one, and Payload's
    own `payload-*` collections, are seen. It never throws there, because Payload discards an
    `onInit` throw and retries `init` without `onInit`. Instead it:
    - records each clashing route (method and full path) in `RouteCutOff`, a record the plugin
      creates once per plugin call and hands both to its `onInit` and to the admin's cache
      provider through `serverProps`, so two Payload configs in one process keep their own;
      `onInit` writes it once, before `getPayload` resolves and so before the first admin render;
      nothing writes it afterwards;
    - leaves the route registered (the router never reaches it; the collection answers), and
      removes it from abilities: the cache provider becomes a server component that computes
      abilities from the registered routes minus `RouteCutOff` when the admin renders, so the
      built-in controls that read abilities (the list in Consequences) are hidden for that route
      from the first request on;
    - logs one `payload.logger.error` per clashing first segment, naming the collection slug, each
      route cut off, and what to rename: the module (when the segment is a host module's name),
      or `basePath`, or the collection. The message has the same wording as the config-time
      refusal, so the host reads one rule.
    A host module whose routes are all cut off keeps its hooks; a hand-written component whose
    `needs` lists it is named in the error and still renders, as with a covering host endpoint
    until defect 8 (Open questions). If `onInit` itself never ran (Payload disabled it after an
    earlier failure in the same process), `RouteCutOff` stays empty and the controls show: the
    host's startup already failed for another reason.
  - Overlap: two routes overlap when the method is the same, the full path has the same segment
    count, and each pair of segments is equal or one of them is a parameter. Any overlap between
    plugin routes refuses at startup, replacing `DuplicateEndpointError`, so the order of `modules`
    no longer matters. Between a host module and a built-in it cannot fire (different first
    segments); it fires within one module, or between two built-ins, the plugin's own conflict.
  - Host endpoints (owner, round 2), until defect 8 is decided. For each registered plugin route
    and each host endpoint already in `config.endpoints` whose method is strictly equal to the
    plugin route's lowercase method (the router's own comparison, `endpoint.method !==
    req.method.toLowerCase()`; a JavaScript host's `"GET"` never answers, so it never covers,
    round-4 finding 7), the plugin runs path-to-regexp's `match` with the options Payload's
    router uses (`handleEndpoints.js`: `decode: decodeURIComponent`, defaults non-strict,
    case-insensitive, to the end). The module is loaded through Payload's own resolution,
    anchored at the package entry: `createRequire(import.meta.resolve("payload"))("path-to-regexp")`,
    never at `payload/package.json`, which Payload's `exports` does not list (round-4 finding 4).
    So the matcher is the host's Payload's by construction; if it cannot be resolved, startup
    refuses (round-3 finding 4). Whether it resolves inside a production bundle is settled by
    build step 1's go/no-go, before anything else in that step ships. Classes:
    - covers: the host endpoint's matcher accepts the plugin route's probe URL (`basePath`, prefix
      and path, each parameter replaced by a fixed probe segment no literal route uses), and every
      segment of the host path is either one literal or one parameter whose pattern accepts any
      segment. A pattern accepts any segment when `new RegExp("^(?:" + pattern + ")$", "i")`
      accepts the fixed segment `Aa0-._~%20`: the default pattern, `.*`, `.+`, `[^/]+` and
      `[^\/#\?]+?` do, `[a-z_]+` does not (round-4 finding 3). So `/translator/(.*)`,
      `/translator/:rest(.*)` and `/translator/:rest*` all cover. The host endpoint comes first and
      answers every request to that route, so the plugin route is not registered, it is absent
      from abilities, and a warning names the host endpoint, the module route and every component
      whose `needs` lists that module.
    - partial: the probe is not accepted; or it is accepted through a parameter whose pattern
      rejects the fixed segment (`:slug([a-z_]+)`), which may reject other values (round-3
      finding 3); or it is accepted through a segment holding a literal beside a parameter
      (`_:slug`, `:a-:b`), which rejects values without that literal (round-4 finding 3); or the
      plugin route's matcher accepts the host path read as a URL (its own parameters replaced by
      the probe). The plugin route is kept, and a warning names both.
    - unclassified: a host path whose literal start lies under `{basePath}/` and that neither test
      classifies, or on which `match` throws, is warned as "a host endpoint inside the plugin's
      path space"; the plugin route is kept.
    Defect 8's decision turns the covering case into a refusal in `hostCoverage.ts` alone.
  - Abilities read the routes that registered, minus `RouteCutOff` at render;
    `registerEndpoints` moves ahead of the admin providers in `applyTo`.
  - Wrapping: 401 without a user, then the named right through `holdsCapability` (a throw
    refuses), then `withErrorHandler(handler)`. `rightCheck(ref)` goes through the same resolver
    and refuses an unknown or foreign reference at setup (F9).
  - Satisfies ST4 (one resolver; the route's right lives only on its registration; one file per
    Payload router rule) and CT2 (validated once, at startup).
- **Answers:** F1 (T5 step 2: the reference says which gate; there is no reading to choose). F5
  (T4 step 3: `GET /:x/:y` beside `GET /list-state/:collection_slug` refuses in `addRoute`, so step
  4's first-match routing cannot happen; `/audit/` and `/Audit` fail the grammar; at step 5
  abilities come from the registered set). F9 (T1 step 3: `rightCheck({ module: "audit", right:
  "exprtAudit" })` refuses at setup). A5 does not arise. Round-2 finding 1 (U4 step 3: host B's
  `/translator/:rest*` accepts the probe URL of every built-in route, so none registers, abilities
  are all false, and the warning names each). Round-2 finding 2 (G-a row 4: a host module's route
  starts with its name, which no built-in route uses). Round-3 finding 1 (V3 step 1: `basePath:
  ""`, collection `glossary`, module `glossary` refuses naming the module; module `globals`
  refuses; B1: collection `translator` beside the default `basePath` refuses naming `basePath`).
  Round-3 finding 2 (G-d rows 3-4: `/run/…` and `/field` keep their address whichever built-in owns
  them). Round-3 findings 3 and 4 (V2 steps 5 and 7). Round-4 finding 1 (W2 d1-d3: a later
  plugin's collection `translator` leaves the built-in routes cut off, abilities false for them
  from the first request, one error at boot, no 500; W3 d-e the same, naming the module).
  Round-4 findings 3, 4, 7 and 8 as build notes (see "Findings answered").
- **Consequences:** route factories return `ModuleRoute` and lose `withAccessCheck`; `ASKED_BY`
  and `TranslatorAction`-keyed checks go. No built-in URL changes, so there is no `DEPRECATIONS.md`
  line for paths. A host that names a module after a reserved segment, or keeps `basePath: ""`
  beside a collection named like a route's first segment, refuses at startup with the name to
  change. With `basePath: ""`, a plugin minor that starts using a reserved segment as a new
  built-in first segment refuses startup in a host that has a collection of that slug; the README
  lists the reserved set for hosts with an empty `basePath`. A host route that covers a module
  route makes it absent from abilities. That hides the built-in controls that read abilities
  (`RowControls`, `RunControls`, `TranslateAllLocales`, `PickFields`, `WholeDocument`,
  `IntoSection`, and the status column, which now reads `abilities.listState`); a hand-written
  component has no ability, so the warning names it and its target still renders until defect 8
  turns coverage into a refusal (round-2 finding 9). A host path path-to-regexp cannot parse makes
  `match` throw; the check catches it and warns it as unclassified. A clash found only at
  `onInit` boots: the cut-off routes are answered by the clashing collection's own endpoints (a
  `DELETE {basePath}/cancel` reaches that collection's `delete /:id` with id `cancel`, under that
  collection's access), so the plugin can hide its controls and say what to rename, but it cannot
  stop a script or a cron that calls those addresses; the error is logged on every boot until the
  host renames. Moving a route into a built-in the host lists separately, or folding a built-in,
  is a major under the version story unless the listed factory keeps the route under its right
  (round-4 finding 8).
- **Reversible:** no — after 1.0 the route shape, the grammar, the host module prefix, the built-in
  addresses and the reserved set are contract (widening the grammars stays additive within the
  version story; growing the reserved set is a major); the host-coverage and router-dispatch
  checks, and the `onInit` cut-off with its record, are internal and reversible.
- **Guarded by:** `bun run check-security` (`raw-endpoint`) with exactly one allowance, in
  `guardedRoute.ts`; `everyRegisteredRouteIsGuarded.test.ts` extended with a hand-written module
  and asserting every registered path starts with `{basePath}` plus its module's prefix (none for
  a built-in); a test that every built-in route's first segment is a literal in the reserved set
  and no hand-written route's is; a dev-only conformance test of the overlap rule against the
  installed path-to-regexp `match` (`sensitive: false`, `end: true`, `strict: false`) over the 11
  built-ins and sample URLs; a test that `hostCoverage.ts` loads `path-to-regexp` from `payload`'s
  resolution anchored at `import.meta.resolve("payload")` (no direct dependency in
  `package.json`, and no `payload/package.json` specifier in the source); the production-build
  go/no-go of build step 1 (`next build && next start` in `apps/dev`, under webpack and under
  Turbopack, and once with `output: "standalone"`: each boots without a `TranslatorConfigError`
  and `GET {basePath}/list-state/posts` answers 200 for a signed-in user); boot tests for each
  grammar refusal, `/:x/:y` beside list-state, the same route twice, a reference to another
  module, `rightCheck` with an unknown right (F9), a covering host route skipped with abilities
  false and a warning, for `/translator/:rest*`, `/translator/(.*)`, `/translator/:rest(.*)` and
  `/:tenant/:rest*` as well as a literal path; a partial host overlap warned; H7's
  `:slug([a-z_]+)` and `/translator/list-state/_:slug` each classed partial with `list-state`
  kept; a JavaScript host's `{ method: "GET", path: "/translator/:rest*" }` leaving every plugin
  route registered; a host path with a custom pattern under `basePath` warned as unclassified;
  a pinned map of every built-in factory to its routes (method, path) and each route's right
  reference, whose failure message says that moving a route into a separately listed built-in,
  or folding one, is a major unless the listed factory keeps the route under its right (round-4
  finding 8); router dispatch refusals for
  `basePath: ""` with a collection named like a host module (message names the module) and like a
  built-in first segment (message names `basePath`), a module `globals` and `globalsearch` under
  `basePath: ""`, `basePath: "/translator"` beside a collection `translator` and `"/ext/translator"`
  beside `ext` (message names `basePath`), a module `constructor` under `basePath: ""` (message
  names the module) and `basePath: "/constructor"` (message names `basePath`); the startup-only
  clash, run against a booted Payload whose later plugin adds a collection `translator` beside
  the default `basePath`, and one adding `audit` beside a host module `audit`: `onInit` does not
  throw, two consecutive requests both succeed (no 500 on the first), `RouteCutOff` lists exactly
  the clashing routes, the server cache provider hands the client abilities false for them and
  true for the rest, and `payload.logger.error` is called once per clashing segment with a
  message naming the collection and `basePath` (or the module `audit`); two plugin calls in one
  process keep separate `RouteCutOff` records; a host module `glossary` refused as reserved, and a host module `terms` with
  `GET /:term` booting beside the built-ins (build step 1).

#### D3. A module's rights are a required factory parameter, exposed as named data, and referred to by `{ module, right }` everywhere

- **Context:** Parent D8, decided by the owner: no right has a default or is optional;
  `translateInBulk`, `publish` and `manageJobs` belong to `documentTranslation`; a later right is
  a major. Today `bulkTranslationDashboard` asks `translateInBulk`
  (`BulkTranslationDashboard.server.tsx:16`), and handlers ask `publish`
  (`enqueue-translation/handler.ts:118`), `manageJobs` (`authorisedHandles.ts:40`) and
  `translateInBulk` again (`cancel/handler.ts:71`). F1 asks what key space a `rights` record shares
  with the plugin's `translate`, and how a reference to a right is written; components already used
  `{ module, right }`, routes a bare string.
- **Options considered:**
  - (A) A required factory parameter only; the module closes over its gates and passes them as route rights.
  - (B) A required factory parameter, exposed on the module as `rights`, a named record the plugin resolves.
  - (C) The module declares right names only, and the host answers them in an open `access: Record<string, TranslatorGate>` on the plugin.
  - References as a bare string with `translate` reserved, plus `"translate" | { module, right }`
    on components (thin-contract).
  - One form `{ module, right }`, with the pseudo-module `translator` (anti-corruption-layer).
  - `{ right } | { plugin }` on routes and `{ module, right } | { plugin }` on components
    (event-decoupled).
  - A qualified string such as `"audit:exportAudit"` (event-decoupled, rejected: it reads like D1's
    prefix and gives no type help).
- **Decision:** (B), with one reference form. `documentTranslation({ access: DocumentTranslationAccess })`
  is required, so "required only when the module is listed" is enforced by the compiler; the
  module exposes `rights: options.access`, copied once at setup into a frozen map of own keys, so
  `constructor` and `__proto__` resolve to nothing and later mutation has no effect. Routes,
  `rightCheck`, slots and columns all write `{ module, right }`; the plugin's right is
  `{ module: "translator", right: "translate" }`, safe because D1 reserves `translator`. A module
  may name a right `translate`. `TranslatorAccess` becomes `{ translate }`.
  - Reserving the word `translate` puts a rule into every module's key space and keeps two
    spellings of one concept; three shapes give it three. Both fail ST5; one resolver serves every
    reader (ST4).
  - (C) is rejected: the plugin's access type becomes open, so a missing right is a runtime check
    that fails closed only by discipline; every module right becomes a change to
    `TranslatorPluginConfig`, against D8's "a module's rights"; two modules cannot each own a
    right of the same name.
  - (A) is rejected: the plugin never learns a right's name, so a component cannot be guarded
    without the gate, and a refusal cannot name the right.
  - ST1: the resolver has callers in eleven routes, three in-handler checks and three components.
- **Answers:** F1 (T5 steps 2-3); A5.
- **Consequences:** the commonest reference is verbose, and a module writes its own name in its
  references. A JavaScript host still calling `documentTranslation()` refuses at startup with a
  message naming the new place. Changed in the same step: `access-and-lifecycle.scenario.ts:24-29`,
  `host-config.scenario.ts:60`, `accessTakesFourGates.pins.ts`, the `refusing` fixture of
  `everyRegisteredRouteIsGuarded.test.ts:22-27`, `capabilities.ts`, `refuseAnUnusableConfig`
  (`plugin.ts:142-160`), the JSDoc at `plugin.ts:52-61, 245`. `DEPRECATIONS.md` line:
  `access.translateInBulk`, `access.publish`, `access.manageJobs` move to
  `documentTranslation({ access })`.
- **Reversible:** no — after 1.0 it is a major for every host; before, one more `DEPRECATIONS.md`
  line.
- **Guarded by:** the compiler; a pins file replacing `accessTakesFourGates.pins.ts`
  (`TranslatorAccess` has exactly `translate`; `// @ts-expect-error` on `documentTranslation()` and
  on a bare-string `right: "translate"`); boot tests "a module right named `translate` resolves to
  the module's gate", "`{ module: "audit", right: "constructor" }` is not found", "mutating
  `rights` after setup has no effect", "a gate in rights that is not a function refuses" (build
  steps 1 and 3).

#### D4. A component gets a guarded slot and a guarded `ui` column, each behind a named right the plugin enforces, and names the modules it needs

- **Context:** Components receive the whole `access` today (`TranslateDocument.export.ts:16`,
  `BulkTranslationDashboard.export.tsx:12`). A component listed without its module renders nothing
  (defect 7). `addCollectionField(() => Field)` would let any component add a stored field. F2:
  the panel hands a gate `{ user, headers, payload }` cast to `PayloadRequest`
  (`askFromThePanel.ts:22-26`), while the `TranslatorGate` JSDoc says `req` is the whole request; that
  promise exists for interop with policy gates such as the guard plugin's `PredicateArgs { req:
  PayloadRequest }` (`payload-plugin-guard/src/predicates.ts:10-23`), used by
  `apps/dev/src/access.policy.ts:48-50` and the G1 scenario `access-and-lifecycle.scenario.ts`.
  F3: the slot's right was advisory and a column had none; a client component gets no
  `serverProps`. F10: `componentKey` leaves out `serverProps`. Settled from the code:
  `RenderServerComponent` merges `Component.serverProps` into a server component, cells included,
  and cells receive no `user`; `admin.dependencies` puts a path into the import map;
  `ServerProps.user` lacks fields hidden by read access; `createLocalReq` and `payload.auth` are
  public. Round 2: finding 3, a client target's `props` cross React's server-to-client
  serialisation, but were typed `Record<string, unknown>`, so a function in them errors the admin
  view for every holder of the right, after the wrapper returned; decided by the owner (top of this
  document). Findings 5, 6, 7 and 10 are build notes on the wrapper and the panel request.
- **Options considered:**
  - `mayUse(route)` keyed by a registered route, plus `addCollectionField(() => Field)` (first pass).
  - A slot with a mandatory right and an injected `mayUse` the component calls, and a `ui`-only
    column without a right (first pass).
  - Narrow `TranslatorGate`'s `req` to `{ user, headers, payload }` and resolve the user with
    `payload.auth` (thin-contract, event-decoupled; event-decoupled's TypeScript also dropped
    `channel`).
  - Keep the whole request and build a real local request in the panel (anti-corruption-layer).
  - Enforcement: a plugin-owned server wrapper with a spike and a fallback (all three); columns
    without a right (thin-contract) or with one (anti-corruption-layer, event-decoupled).
  - F10: refuse a second slot with a differing spec (anti-corruption-layer, event-decoupled), or
    keep it as its own entry (thin-contract).
  - Round 2, decided by the owner, not compared again: `props` typed as serialisable data
    (chosen); host `props` delivered to server targets only (not chosen).
- **Decision:**
  - Gate (F2): `TranslatorGate` keeps `req: PayloadRequest` and `channel`. Narrowing it breaks the
    guard-plugin interop, the dev access policy and the G1 scenario (CT1), against the reason the
    JSDoc gives.
  - Panel request: the principal is resolved once per admin request with React `cache()`: Payload's public
    `executeAuthStrategies({ headers, payload, canSetHeaders: false })` for the full principal, as
    at a route, with no permission pass (`payload.auth` would run `getAccessResults` over every
    collection a second time, round-2 finding 5). Payload's own `initReq` has already run the
    strategies for this request and is not exported, so this is a second run: the budget is "one
    run by the wrapper, beside Payload's own", and the `TranslatorGate` JSDoc and the README say a
    host auth strategy runs once more per admin page holding a guarded target and must be safe to
    repeat (round-3 finding 7). React `cache()` holds that principal, not a request (round-4
    finding 2: a cached request's data loader writes `transactionID`, `locale` and the related
    hooks' `context` back onto it). Each gate call builds its own request: `createLocalReq` with
    that user, the headers and i18n, and no `locale` argument and no `locale` on the `req` passed
    in (passed in, `null` becomes `defaultLocale`); then, after `createLocalReq` returns, it assigns
    `req.locale` and `req.fallbackLocale` from Payload's public `sanitizeLocales({ locale: null,
    fallbackLocale: null, localization })`, the call a route without `?locale` makes, so `locale`
    is `defaultLocale` when `localization.fallback` is true and `null` when it is false, and
    `fallbackLocale` is the route's, also for a default locale with its own `fallbackLocale`
    (round-2 finding 7, round-3 finding 6, round-4 finding 6). `channel` comes from
    `user._strategy`, as at the route. So each gate call has its own data loader, its own
    `context: {}` and no `transactionID`: a gate that opens a transaction on `req` does not join a
    sibling's, a relationship one gate populates writes nothing onto another's request, and hooks
    guarded by `req.context` see only their own call (round-2 finding 6, round-3 finding 8,
    round-4 finding 2). The gate's answer is memoised as a promise per
    request and gate function (the `gate` the wrapper holds in `serverProps`), so a slot and 20
    cells rendering at once still make one call, and two rights resolving to one function make one
    call too, which is correct because the answer cannot differ (round-3 finding 8).
    The JSDoc says: at a route `req` is Payload's request; in the panel it is a local request for
    the signed-in user (full principal, headers, payload, i18n, the locale a route called without
    `?locale` gets, `payloadAPI: "local"` where a route has `"REST"`) with empty route params, query
    and body; the parity holds for routes called without `?locale`, so a control whose gate reads
    `req.locale` should not send one.
  - Enforcement (F3): `addSlot` and `addColumn` both take a mandatory right reference. The plugin
    writes its own guarded wrapper server component into the slot or the column's `Cell`, with
    `serverProps { target, gate, props }`, and registers the target under `admin.dependencies`.
    `gate` is the right reference resolved by the `RightTable` at attach (round-2 finding 10), so
    the wrapper reads no table and two Payload configs in one process cannot mix; `serverProps` go
    to server components only and never into the client config (the spike checks this; fallback:
    the frozen right table under a plugin key in the server-only `config.custom`, read from
    `payload.config` by the wrapper).
  - `props` (owner, round-2 finding 3): `props` returns `{ readonly [key: string]: SerializableValue }`,
    where `SerializableValue` is strings, numbers, booleans, `null`, `undefined`, arrays and plain
    objects of them, recursively. A function, a class instance with methods, a `Date`, a `Map` or a
    symbol does not compile, for server and client targets alike (the plugin cannot tell them
    apart at attach, holding only a path). A JavaScript host is caught at startup: the plugin walks
    the computed `props` and refuses with `TranslatorConfigError` naming the component, the slot
    and the key. The walk accepts only primitives, arrays, and objects whose prototype is exactly
    `Object.prototype`, so a data-only class instance and `Object.create(null)` refuse, as React
    would refuse them for a client target. A primitive is exactly a string, a number, a boolean,
    `null` or `undefined` (`typeof` checked), so a symbol and a bigint refuse naming the key. The
    walk tracks only the objects on the current path (its ancestors), so it refuses a cycle by
    name instead of overflowing, while an object reached twice by two keys (`{ primary: shared,
    fallback: shared }`) passes, as React's serialiser delivers it (round-3 finding 5, round-4
    finding 5). The walk runs before the fingerprint, so the fingerprint never meets a value the
    walk refuses. Widening the type later (to `Date`, say) is additive. A value typed by an
    `interface` has no index signature and is not assignable; the JSDoc tells the author to use a
    `type` alias.
    The wrapper renders the target through `RenderServerComponent` and `payload.importMap` only
    when the check passes; with no user, a refusal or a throw (logged) it renders nothing, and a
    navigation signal is rethrown. A server target receives Payload's props with the host's
    `props` on top; a client target receives the host's `props` and, in a cell, `cellData` and
    `rowData` (the spike settles this list).
  - Columns take a right because a server cell reading through the Local API (`overrideAccess:
    true` by default) otherwise shows data on every row, and the memoised check makes the cost per
    row a lookup.
  - `mayUse`, the reserved `mayUse` key, `RightCheck` and `askFromThePanel` go; the translate
    control, the bulk dashboard and the status cell become plain targets.
  - F10: the dedup key is the slot plus the target `path#exportName` (a missing export name read as
    `"default"`), plus a fingerprint of the right reference and the props computed for that
    collection: an encoding of both with object keys sorted at every level that keeps `NaN`,
    `Infinity`, `-Infinity`, `-0` and `undefined` apart from `null` and `0` (plain JSON does not),
    so two specs share a fingerprint only when they are equal values (round-2 finding 5, round-3
    finding 5). Identical: one entry. Differing: two entries, both rendered, each with its own
    check — that keeps a legitimate second control (G-b row 4), and nothing collapses silently. A
    column with the same name and a different spec refuses: one collection cannot hold two fields
    of one name.
  - `needs` stays: checked after every module and component ran (defect 7). The collection reaches
    `props` as `{ slug }` only. A check keyed by route is rejected because it diverges on cancel
    select-all; `() => Field` is rejected under HC1 and EV5. ST2: the wrapper imports only
    `server/shared/access`.
- **Answers:** F2 (T6 step 2: `req.searchParams` exists and is empty, so no throw; a gate reading
  a field hidden by read access sees it, because the principal comes from the auth strategies). F3 (T2
  step 6: a target that never asks is not rendered for `ed`; step 4: a client target can be slotted
  and needs no check). F10 (T2 step 3). A2, A4. Round-2 finding 3 (U2 step 6: `props: () => ({
  onExport: fn })` does not compile); findings 5, 6, 7 and 10 as build notes (see "Findings
  answered"). Round-3 findings 5, 6, 7 and 8, and round-4 findings 2, 5 and 6, as build notes
  (same table).
- **Consequences:** one run of the auth strategies by the wrapper per admin request, beside
  Payload's own, with no permission pass; the access functions Payload's admin already ran are not
  run again; a host strategy with side effects (rotating single-use tokens) sees one more call. The wrapper needs a public
  component path, an R7 dependency (Open questions). A gate that depends on route params or the
  body answers in the panel as if they were absent. Choosing which props a client target receives
  couples to Payload's cell prop names, in one place (HC2, CT3). A user without
  `translate` sees an empty status column cell. Fallback if the spike fails: server-component-only
  slots with a check injected under a plugin key and built on the same real request; client
  targets refused at attach; a column's right declared and enforced only by the cell; the JSDoc
  says so, and F3 is recorded as partly answered.
  A host passing a callback to a client target must instead pass data and let the target call a
  route.
- **Reversible:** no for the mandatory right on `addSlot` and `addColumn` and for the serialisable
  `props` type (contract after 1.0; widening stays additive); yes for the wrapper mechanism
  (internal).
- **Guarded by:** build step 2: a go/no-go spike in `apps/dev` first (the wrapper renders a server
  target, a client target and a list cell from an import map generated through
  `admin.dependencies`); tests that a refused user and no user render nothing for a server target,
  a client target and a cell, including a target that never asks; a parity test that a gate
  reading `user` (including a field hidden by read access), `headers`, `i18n`, `locale`,
  `fallbackLocale` and `searchParams` answers the same in the panel as at a route without params,
  run with `localization.fallback` true and false, and once with a default locale that has its own
  `fallbackLocale` (`{ code: "en", fallbackLocale: "de" }`); a test that the panel never passes a
  `locale` into `createLocalReq` (with `fallback: false` the gate sees `null`, not
  `defaultLocale`); a data-loader test: in one admin render, gate A writes a document whose
  relationship `user` is populated at depth 2, then gate B runs, and B's request has no
  `transactionID`, the parity `locale`, and a `context` that A's related `users` hooks did not
  touch, while the cached principal is unchanged; two gates under a `users.afterRead` hook
  guarded by `req.context` write two rows, in either order; a count test that one admin render with a slot and 20
  cells under one right makes one wrapper run of the auth strategies (beside Payload's own), zero
  extra runs of the host's collection access functions, and one gate call, with the gate resolving
  late; two rights resolving to one gate function make one call; a test that two gates writing
  with `req` concurrently each get their own request and their own `context` and both succeed;
  identical spec one entry, differing specs two, `{ a, b }` and `{ b, a }` one entry,
  `{ limit: NaN }` and `{ limit: null }` two entries; a type pin with `// @ts-expect-error` on a
  function, a `Date` and a class instance in `props`; boot tests that a JavaScript host's function,
  data-only class instance, `Object.create(null)` value, cyclic value, `Symbol("x")` and `10n` in
  `props` each refuse naming the key, and one object reached by two keys boots; a test that no
  `serverProps` value appears in the client config; a column name clash refuses; `addColumn` yields `type: "ui"` only;
  `applyTo` puts each target in `admin.dependencies`; a boot test "a component whose `needs` or
  right names an unlisted module refuses"; a type pin that `addColumn` without `right` does not
  compile; the `apps/dev` walk. Build step 5: the G1 component scenarios.

#### D5. The built-ins' internals live in a plugin-private registry keyed by instance

- **Context:** The built-ins need factories that are not published. Today the builder, which
  implements everything, is handed to every module (`plugin.ts:324`), so a cast reaches the
  internals. F6: the first pass put them under an unexported symbol on the module object, which
  `Object.getOwnPropertySymbols` reaches and a spread copies; what a spread built-in is was
  unstated. Provenance needs its full `ChainMember` with `scope` and `leaves`
  (`Provenance.module.ts:64-82`).
- **Options considered:**
  - An internal context type extending the public one, the builder passed to everyone (first pass).
  - A `setupInternal(ctx, internals)` method the plugin detects by name (first pass).
  - A member under an unexported `Symbol` (first pass; rejected by all three candidates now:
    reflection reaches it, spread copies it).
  - A `WeakMap` of internals keyed by context, with a `setup` on the object that throws when it
    finds none (thin-contract).
  - `WeakMap<TranslationModule, { setup?(ctx, internals); chain? }>`, minted and frozen by
    `registerBuiltIn` (anti-corruption-layer); the same with an object carrying only `name` and
    `rights` (event-decoupled).
- **Decision:** a registry `server/modules/plugin-config/builtInRegistry.ts`,
  `WeakMap<TranslationModule, BuiltIn>`, written only by `registerBuiltIn`, which freezes the
  module and returns it. The object carries `name`, `rights` where it has them, and a `setup` that
  always throws `TranslatorConfigError` ("a built-in module was copied; list the factory's result
  itself"). The plugin dispatches by identity: a registered instance gets the registry's setup with
  internals and its internal chain; anything else gets its own members on the narrow context. The
  refusing `setup` (grafted from thin-contract) catches a renamed copy, which D1's reserved-name
  check cannot see. Routes still go through `ctx.addRoute`, so R10 holds for the built-ins too.
  CT3: internals are unreachable from outside; ST5: the identity check answers that constraint.
- **Answers:** F6 (T7 step 1: no symbol exists; step 3: `x-audit` is not in the registry, so it is
  a hand-written module on the narrow context; breaker R2: a spread keeping the name refuses under
  D1, a renamed spread refuses through the copied `setup`). Q6: a spread built-in refuses at
  startup; its top-level hooks never run.
- **Consequences:** `toChainMember` has two paths, chosen by registry identity: built-ins get the
  internal hook data, other modules the narrowed data. A host composes by listing modules side by
  side, never by spreading.
- **Reversible:** yes — the registry is internal; publishing a dependency later removes its
  leftover.
- **Guarded by:** tests that `Reflect.ownKeys(documentTranslation(o))` is exactly
  `["name", "rights", "setup"]` with no symbol and the object is frozen; a spread keeping the name
  refuses; a renamed spread refuses; a hand-written module's `setup` receives an object whose own
  keys are exactly `settings`, `collections`, `addRoute`, `rightCheck` (build step 1).

#### D6. Read-only settings are `{ basePath }` only; an empty `basePath` stays allowed, and its first segment may not be one Payload's router dispatches elsewhere

- **Context:** `documentTranslation` reads `basePath`, `failedWindowMs`, `maxDocumentsPerRequest`
  (`createTranslationRoutes.ts:40`); `fieldTranslation` `basePath`, `fieldTextLimit`; provenance
  `basePath`. No built-in component reads settings; the admin gets `basePath` from the cache
  provider (`plugin.ts:336`). With paths relative to `basePath`, the one public reader is a
  hand-written component passing `basePath` to its client code. Round 3, finding 1: `basePath` is
  normalised and may be `""` (`settings.ts:112`); its first segment, or with `""` each route's own
  first segment, is what Payload's router reads as a collection slug or a `/globals` prefix before
  it reads `config.endpoints`. Decided by the owner (top of this document).
- **Options considered:**
  - `{ basePath }`.
  - `{ basePath, fieldTextLimit, maxDocumentsPerRequest }`.
  - `Readonly<Pick<TranslatorSettings, …>>` of three fields.
  - Round 3, decided by the owner, not compared again: keep `""` allowed and refuse a route whose
    first segment the router dispatches elsewhere (chosen); refuse `basePath: ""` (not chosen).
  - Round 4, decided by the owner, not compared again: a clash visible only at `onInit` cuts the
    route off, hides its controls and logs an error (chosen); throwing from `onInit` (not chosen:
    Payload discards it after one request).
- **Decision:** `{ basePath }`, written inline, on both contexts (parent D7 sanctions read-only
  settings). Each further field is a commitment with no outside reader (CT1). `collections`
  (managed slugs) is added to `ModuleContext`; it has two readers today
  (`documentTranslation.ts:21`, `Provenance.module.ts:49`). `basePath: ""` stays a valid setting.
  The value a context exposes is the normalised one, so a component builds the same URL the server
  serves. A `basePath` whose first segment is a collection slug or starts with `globals` refuses at
  startup, naming `basePath`; with `""`, the same test runs on each route's own first segment and
  names the module or `basePath` (D2 holds the rule and its one file, `routerDispatchClash.ts`).
  That refusal is the config-time one. A collection the plugin first sees at `onInit` (added by a
  later plugin, or Payload's own `payload-*`) does not refuse: the routes under the clashing
  segment are cut off, their controls hidden and an error logged naming `basePath`, the module or
  the collection to rename (D2, owner, round 4).
- **Answers:** round-3 finding 1, with D2 (B1: `basePath: "/translator"` beside a collection
  `translator`, and `"/ext/translator"` beside `ext`, refuse naming `basePath`). Round-4 finding 1,
  with D2 (W2 d1-d3: the default `basePath` beside a later plugin's collection `translator`
  boots, hides every built-in control and logs one error naming `basePath`).
- **Consequences:** a hand-written module cannot read the host's limits; adding a field later is
  additive. A host with `basePath: ""` gives up every collection slug that a plugin route uses as
  its first segment, and must not name a collection after a reserved segment if it wants plugin
  minors that start using that segment to boot (D2).
- **Reversible:** no — narrowing after 1.0 is a major. The refusal is a startup check and can be
  relaxed later without breaking anyone.
- **Guarded by:** an exact-keys type pin on `ModuleContext["settings"]` and
  `ComponentContext["settings"]` (build step 5); the router dispatch boot tests and the
  startup-only clash test listed under D2 (build step 1).

#### D7. Hook data is published narrowed, under the internal names; `afterSave` says what it promises; no outcome hook in 1.0

- **Context:** The internal `BeforeTranslation` and `AfterSave` carry `scope` (transaction,
  requester) and `LeafOutcome` (the `IdPath` brand, `LeafFailure`) (`TranslationRun.interface.ts:20-37`,
  `Pipeline.ts:30-32`); provenance reads `leaves` and needs `scope`. F4: the order of an attempt is
  `runModulesBefore` (`translateDocument.ts:36`), provider (`:42`), `saveTranslation` (`:54`),
  `runModulesAfter` (`:55`), `publishIfAsked` (`:68`); `afterSave` runs only when something was
  sent (`:52`). In the default jobs path there is no `transactionID`, so a module throw is logged
  and swallowed (`swallowOrThrow.ts:19-26`) and the save has already committed; only a custom
  runner with a transaction rolls the save back. Four executions by default
  (`PayloadJobsRunnerProvider.ts:46-47`); when they run out the host's `lifecycle` callbacks get
  the final outcome once per locale (`recordThenNotify`, `wireTranslateRunner.ts:75`). F8: "one
  instance serves every concurrent translation" is written only internally
  (`TranslationRun.interface.ts:6-11`).
- **Options considered:**
  - Published supertypes, the internal object passed as it is (first pass).
  - A renamed vocabulary (`RunStart`, `RunEnd`) mapped at the edge (first pass).
  - Published types plus a mapper, with a `RunScope` carrying the requester (first pass).
  - Rename to `afterWrite`/`AfterWrite`, point to the host's `lifecycle`, no outcome hook
    (thin-contract).
  - Keep `afterSave`, correct its text, add `afterRun(AfterRun)` with the final outcome
    (anti-corruption-layer).
  - Replace `afterSave` with `onOutcome(TranslationOutcome)` and drop `leaves` (event-decoupled).
  - Keep the names, correct the text, drop `leaves`, no outcome hook (grafted).
- **Decision:** the grafted option. Passing the internal object would make `scope` and `failures`
  readable at run time and so contract in practice (CT3). `afterWrite` promises no more than
  `afterSave` and puts a second vocabulary for one hook at the published edge (ST5, as
  `RunStart`/`RunEnd`). `afterRun` and `onOutcome` have no existing caller and no requirement naming
  one (ST1); an optional hook is additive later (CT1), and its trigger is the first module scenario
  that must act on the final outcome. Published `leaves` has no reader outside provenance, which
  keeps the internal type — a commitment without a reader, as `RunScope` was. `previousAttempts`,
  `scope`, `leaves`, `RunTarget`, `ModuleState` and `RunContribution` stay unpublished; the return
  type is inline. The CT5 reconciliation is named: the replay while attempts remain, then the
  host's `lifecycle` callbacks. The hook contract text above is the JSDoc, including the
  concurrency sentence (F8) and the throw behaviour per runner.
- **Answers:** F4 (breaker R4: the text no longer implies a commit, and names the reconciliation
  when retries run out). F8 (T8 step 3: the author is told; mechanism cannot prevent it, so the
  guard is the text and a test that pins it). A3: yes, concurrent. Round-2 finding 4 (U7 b1-b4: the
  text says the saved locale is a draft until publishing, that transactional reads do not see the
  save, and that the module's writes are outside the attempt; letting a module join the attempt's
  transaction is not offered, and would reopen D7). Round-2 finding 8 (U8 steps 3-4: `moduleState`
  is the module's own returned object, and hooks run on the original instance).
- **Consequences:** a small mapping per hook call. A module cannot learn the final outcome on its
  own; composing several packages' needs into `lifecycle` is the host's manual job (Open
  questions). Removing a published field is a major.
- **Reversible:** no — after 1.0 the hook data only gains fields; an outcome hook stays additive.
- **Guarded by:** a runtime test that a hand-written module receives exactly the published keys (no
  `leaves`, `scope` or `previousAttempts`) and that its contribution is kept only under its own
  name; a type test that the mapper's output satisfies the published types; a concurrency test
  with two overlapping runs on one class-form instance whose hooks read `this`, each `afterSave`
  reading its own `moduleState` and never provenance's key (build step 1); a criterion that the built `TranslationModule` declaration carries
  the sentences on retries running out, throw behaviour per runner, one instance per concurrent
  run, reading the saved locale with `draft: true`, and reads and writes under a transactional
  runner (build step 5).

#### Minor decisions

- D8 — Names and entry points (AC3, AC6). `TranslationModule`, `TranslationComponent` and
  `DocumentTranslationAccess` go to the root, by D2's rule (a `TranslatorPluginConfig` field, or a
  factory whose result is its value, is typed with them). The contexts and hook data are needed
  only by someone implementing a module or component, a third implementer role beside
  `TranslationProvider` and `TaskRunnerProvider`, so by the same rule they get the `/module`
  subpath. One home each (D6). `CollectionAdminSlot`, the right reference and the slot, column and
  caller shapes are written inline and not published. `RightCheck` is no longer published: no
  component receives a check (D4).
  - G2, `PUBLISHED["index.ts"].types` gains: `DocumentTranslationAccess`, `TranslationComponent`,
    `TranslationModule`. `TranslatorAccess` stays, narrowed. No values.
  - G2, new key `"module/index.ts"`: `values: []`, `types: ["AfterSave", "BeforeTranslation",
    "ComponentContext", "ModuleContext", "ModuleRoute", "SerializableValue"]`.
  - `ENTRY_POINTS` gains `"module/index.ts"`; `tsconfig.check.json` paths gain `/module`;
    `package.json` gains `exports["./module"]`; G3 adds `src/module/index.ts`.
  - The scenario each name serves: the class-form module (`TranslationModule`, `ModuleContext`,
    `BeforeTranslation`, `AfterSave` — class methods get no parameter types from the interface); a
    route declared as a value in its own file (`ModuleRoute`); slot props built by a function in
    their own file (`SerializableValue`, which is recursive, so it cannot be written inline, and G4
    would report it unpublished); the class-form component
    (`TranslationComponent`, `ComponentContext`); the host-config scenario declaring the module's
    access in its own file (`DocumentTranslationAccess`).
  - Reversible until 1.0. Guarded by G2, G3 and G4.
- D9 — Rollout. Build steps 1-3 run before the parent's layout step and change nothing published;
  step 4 is the parent's layout step with `/module` added; step 5 publishes. Reversible: each
  step is a revert. Guarded by the signals named in each step.

### Build sequence

1. Modules on the narrow context. First the go/no-go for the matcher's resolution (round-4
   finding 4): `hostCoverage.ts` alone, loading `path-to-regexp` through
   `createRequire(import.meta.resolve("payload"))`, wired into `apps/dev`, then
   `next build && next start` under webpack, under Turbopack, and once with
   `output: "standalone"`; each must boot without a `TranslatorConfigError` and answer
   `GET {basePath}/list-state/posts` with 200 for a signed-in user. If any fails, stop the step and
   take the fallback named in Open questions, recording it in D2. Then: per-member `ModuleContext`; `addRoute` with the plugin's
   wrapping; `RightTable`, a frozen own-keys map with one resolver for `{ module, right }` used by
   routes and `rightCheck`, refusing an unknown or foreign reference at setup (F9); the reserved
   `translator` and `translator:*` names, the built-ins renamed in one names file, which also
   holds the reserved route segments (D1); the hand-written module name grammar (one lowercase
   segment, not in the reserved set);
   `builtInRegistry` with frozen built-ins and the refusing `setup`; the path grammar and the
   overlap refusal, replacing `routeKey` and `DuplicateEndpointError` under `TranslatorConfigError`;
   `modulePathPrefix.ts` in plugin-config (`/{name}` for a hand-written module, none for a
   built-in; built-in URLs and `ENDPOINTS` unchanged); `routerDispatchClash.ts`, refusing at config
   time with the router's own property lookup (`constructor` clashes), and run again from
   `onInit` over `payload.collections`, where it never throws: it fills `RouteCutOff` and logs one
   `payload.logger.error` per clashing segment naming the collection and what to rename;
   `CacheProvider.export.ts` turned into a server provider (`CacheProvider.server.tsx`) that
   reads `RouteCutOff` from its `serverProps` at render and hands the client `CacheProvider`
   abilities of the registered routes minus the cut-off ones; `hostCoverage.ts` with `match`
   loaded through Payload's resolution, methods compared with `===`, and the probe URL: a
   covering host endpoint skips the module route, a host parameter whose pattern rejects the fixed
   segment `Aa0-._~%20` is never covering, nor is a segment mixing a literal and a parameter, a
   partial overlap keeps it, an unclassified host path under `basePath` is warned, each warning
   naming the components whose `needs` list the module; the pinned map of built-in factory →
   routes → rights (round-4 finding 8); the status column reads `abilities.listState`;
   `registerEndpoints` before the admin providers, abilities from the registered set;
   `toChainMember` narrowing (published `AfterSave` without `leaves`; `moduleState` the module's
   own returned object only) and the own-slot rule, calling hooks on the original instance; the
   `TranslationModule` JSDoc per D7, including the draft and transactional-runner sentences; refusal of a promise-returning setup. All eleven routes move
   to `ModuleRoute` with references; `withAccessCheck`, `ASKED_BY` and `addEndpoints` are deleted;
   the builder is split. Shim: `documentTranslation()` reads its rights from the plugin's four-key
   `access` through the registry; removed in step 3. Tests: the conformance test against
   path-to-regexp `match`; the boot tests of D1, D2, D3 and D5; the D7 keys and concurrency tests
   (the class reads `this`). Signal: the set of registered method and path pairs is identical
   before and after, and no pair overlaps (roll back on any difference); the `apps/dev` admin
   still reaches every built-in route through `ENDPOINTS`; `everyRegisteredRouteIsGuarded` and
   `theAdminIsToldWhatRegistered` pass; one `raw-endpoint` allowance; the D2 startup-only clash
   test (two consecutive requests succeed, abilities false for the cut-off routes only, one error
   per clashing segment); the production-build go/no-go above, run again at the end of the step. Rollback: revert; no point of
   no return. covers: R10, R2 · incremental
2. Components on the narrow context. First the go/no-go spike in `apps/dev`: the guarded wrapper
   renders a server target, a client target and a list cell resolved through
   `admin.dependencies`; if it fails, take D4's fallback and record it in D4. Then: `addSlot` and
   `addColumn` with a mandatory right reference; the guarded wrapper; the panel request
   (`executeAuthStrategies` with `canSetHeaders: false` held by React `cache()` as the principal
   only; per gate call a request of its own from `createLocalReq`, with no locale passed in, then
   `locale` and `fallbackLocale` assigned from `sanitizeLocales({ locale: null, fallbackLocale:
   null, localization })`; the gate answer memoised as a promise per gate function);
   `serverProps` carrying the resolved gate; serialisable `props` with the startup walk for
   JavaScript hosts (plain-object prototype test, exact primitive set without symbol and bigint,
   ancestor-only cycle refusal, run before the fingerprint); `componentKey` on the target plus the fingerprint that keeps
   `NaN`, `±Infinity`, `-0` and `undefined` distinct (F10); the `TranslatorGate` JSDoc and a README
   line that a host auth strategy runs once more per admin page; a column name clash refuses; `needs`
   and the defect 7 refusal. `mayUse`, its reserved key and `askFromThePanel` are removed; the
   translate control, the bulk dashboard and the status cell become guarded targets, and the
   control gets the slug instead of the `CollectionConfig`. Signal: the D4 tests and a walk in
   `apps/dev` (control, dashboard and column render for an all-true host, and vanish for a refusing
   one and for a hand-written target that never asks). Rollback: revert. covers: R2 · incremental
3. The rights move: `documentTranslation({ access })` required, the shim removed,
   `TranslatorAccess` becomes `{ translate }`, `DocumentTranslationAccess`; `refuseAnUnusableConfig`
   checks `translate` and module rights; the scenarios, pins, fixture and JSDoc listed in D3, with
   built-in references written `{ module: "translator:document-translation", right:
   "translateInBulk" }` and the like; the `TranslatorGate` JSDoc amended for the panel request (its
   signature is unchanged, so no `DEPRECATIONS.md` line); the `DEPRECATIONS.md` lines drafted for
   the parent's step 5: the three rights' move (the built-in REST paths do not move, so they need
   no line); the README lines for the parent's step 5: the reserved route segments, the startup
   refusal of a first segment Payload's router dispatches elsewhere, the error and hidden controls
   when a collection added later by another plugin takes such a segment, and the repeated auth
   strategy. Signal: `check-types` over the scenarios, the new pins (including
   `@ts-expect-error` on a bare-string right), the boot refusal of a JavaScript
   `documentTranslation()`, and the G1 access scenario and `apps/dev` access policy still compile.
   Rollback: revert; after a `next.N` release a revert costs prerelease users a second line.
   covers: R9 · incremental
4. The parent's layout step (its build step 3) also creates `src/module/index.ts`, the
   `./module` export and its `tsconfig.check.json` path, empty until step 5. Rollback: as the
   parent's step. covers: R1 · incremental
5. Publish: three root and six `/module` names; the G2 entries of D8; G1 scenarios (module and
   component, object and class, a server target and a client target, a column with a right,
   `props` declared as a value typed with `SerializableValue` and the `@ts-expect-error` function,
   `needs` with `translator:` names, the updated host config); G4 walks inherited members; the D6
   pin; `TranslationModule` declared on its own; the false JSDoc at `types.ts:64-67` removed;
   `@since` tags; the D7 JSDoc criterion checked against the built declaration. Signal: G1, G2, G4
   green; the real `tsc` declaration build and `turbo build` pass (the type-checker can pass where
   `tsc` fails). Rollback: revert. Point of no return: the 1.0 release. covers: R1, R2, R4 ·
   incremental

### Open questions / unresolved

- [blocks finishing step 2, not starting it] The guarded wrapper needs a public component path,
  a new `./client/*` key. Client keys are R7, out of scope; the key's name is the owner's.
- [non-blocking] Defect 8, a host route on a module's path. Until it is decided: a covering host
  endpoint (judged by Payload's `match`) wins, the module route is unregistered and absent from
  abilities, and a warning is logged naming the components that need the module; a partial overlap
  and an unclassified host path under `basePath` warn. A hand-written component's target still
  renders over a covered route until then. Once decided, refusal is a one-place change in
  `registerEndpoints` and flips a pinned test (`theAdminIsToldWhatRegistered.test.ts:169-178`); it
  ships with the behaviour-defects change, before 1.0.
- [non-blocking] Which props a client target inside the wrapper receives (proposed: the host's
  serialisable `props`, plus `cellData` and `rowData` in a cell). Settled by the step 2 spike,
  which also checks that `serverProps` (carrying the resolved gate) never reach the client config.
- [non-blocking] assumed: the reserved set's headroom is the list in D1 (29 names beside the 10 in
  use and `translator`) — owner to confirm or edit before 1.0; after 1.0 growing it is a major.
- [non-blocking] assumed: the router dispatch refusal checks the routes that register, as the
  owner's answer says, not the whole reserved set — owner to confirm. Consequence: with
  `basePath: ""`, a plugin minor whose new built-in route starts with a reserved segment equal to a
  host collection slug refuses that host's startup after the upgrade. Checking the whole set
  instead would refuse such a host now, before any route uses the segment.
- [non-blocking] assumed: a hand-written component whose `needs` lists a module with a route cut
  off at `onInit` is named in the error and still renders, as over a route a host endpoint covers,
  until defect 8 — owner to confirm. The owner's "hides their controls" is carried by abilities,
  which only built-in controls read; hiding a hand-written target too would need the guarded
  wrapper to read `RouteCutOff` and the component's `needs`, which it does not hold today.
- [non-blocking] assumed: the cut-off error names three ways out (the module or `basePath`, or the
  collection) rather than only the plugin side — owner to confirm the wording; the collection
  belongs to another plugin, so renaming it may not be the host's to do.
- [blocks build step 1 past its go/no-go, only if that fails] assumed fallback if
  `path-to-regexp` does not resolve through Payload inside a production bundle: skip the coverage
  check with one `payload.logger.warn` ("host endpoints were not compared with plugin routes")
  instead of refusing startup, so production does not refuse every request — owner to confirm.
  The other fallback, a static import of `path-to-regexp` pinned to the version Payload ships,
  brings back the round-3 finding that the pin is checked here and not in the host.
- [non-blocking] assumed: a built-in split may be host-listed (round-4 open question 1); under the
  version story such a split, or a fold, is a major unless the listed factory keeps the route
  under its right — owner to confirm.
- [non-blocking] assumed: the panel request carries the locale a route without `?locale` gets,
  and built-in controls do not send `?locale` (round-3 open question 2) — owner to confirm. The
  alternative, every built-in control sending `?locale=`, keeps the admin's locale in both places;
  rights are per document, so no built-in gate reads the locale today.
- [non-blocking] A module-level outcome hook, deferred under ST1 (D7). Trigger: the first module
  scenario that must act on the final outcome; until then a package exports `lifecycle` callbacks
  for the host to wire.
- [non-blocking] Defect 7 is closed by D4's `needs`; the defects document entry is to be marked.
- [non-blocking] Parent D8 says `translate` is asked on every route, but `enqueue-list` asks
  `translateInBulk` alone (`capabilities.ts:25`). This design keeps "a route asks exactly its
  named right". Whether bulk routes also require `translate` is a behaviour question for the
  defects document.
- [non-blocking] The subpath's name, `/module`, also carries the component vocabulary. Singular
  like `/provider`, `/runner`, `/testing`. Reversible until 1.0.

### Accepted deviations

None.

### Rejected / grafted (for the record)

First pass:

- The design that typed a route's right as `"translate" | TranslatorGate` is disqualified as a
  whole: an unnamed gate fails R10. Grafted from it: `{ basePath }` settings, the refusal of a
  promise-returning setup, path validation, hook data narrower than the internal one.
- A check keyed by route: rejected, it diverges from cancel select-all.
- `addCollectionField(() => Field)` and columns as `(() => Field)[]`: disqualified, HC1 and EV5.
- `describe(view)` contributions: rejected, the buffered builder already gives the same
  validation, and it adds a second style.
- Internals through method-parameter bivariance, an internal context subtype, or a method found by
  name: replaced by the unexported symbol, itself replaced in the second pass by the registry.
- `RunScope`: rejected, a commitment without a reader.
- A 30-second hook timeout without cancellation: rejected, writes would continue into a settled
  transaction.
- `RunStart` and `RunEnd`: rejected, a second vocabulary.
- Twelve names in the root: rejected under D2's placing rule.

Second pass (after the seam trace):

- Narrowing `TranslatorGate`'s `req` (thin-contract, event-decoupled): rejected under CT1; it
  breaks the guard-plugin interop the type exists for (`predicates.ts:10-23`,
  `apps/dev/src/access.policy.ts:48-50`) and the G1 scenario. Event-decoupled also dropped
  `channel`, an oversight; kept.
- `afterRun` (anti-corruption-layer) and `onOutcome` (event-decoupled): disqualified on D7 under
  ST1. Event-decoupled's dropping of published `leaves` is grafted.
- Renaming to `afterWrite` (thin-contract): rejected under ST5. Its "no outcome hook" and its
  pointer to `lifecycle` are grafted.
- Grandfathered unprefixed names (event-decoupled): rejected under ST5; no published reader exists.
- The `translator.` separator (anti-corruption-layer): replaced by `translator:`, because of the
  dotted-path reading in `getByPath`.
- A bare-string right with `translate` reserved (thin-contract), and `{ right } | { plugin }`
  (event-decoupled): rejected, two or three spellings of one concept (ST5); one resolver (ST4).
- Refusing a host overlap now (anti-corruption-layer): held for defect 8; event-decoupled's
  warning is grafted as the interim behaviour.
- Refusing a differing duplicate slot (anti-corruption-layer, event-decoupled): replaced by
  thin-contract's two entries, which keeps a legitimate second control.
- Columns without a right (thin-contract): rejected; a server cell leaks on every row, and
  memoisation makes the per-row cost a lookup.
- Thin-contract's copy-refusing `setup`: grafted onto anti-corruption-layer's registry, so a
  renamed spread refuses too.
- A `WeakMap` keyed by the headers object (event-decoupled): replaced by React `cache()`, because
  the headers object is not guaranteed stable within a request.
- Most-literal-first ordering (event-decoupled): rejected; ordering hides an overlap, refusal
  removes it.

Third pass (owner's decisions after the round-2 trace; no candidates were run):

- A reserved literal first segment for built-ins alone, and "a new built-in route is a major": not
  chosen by the owner; every module, built-in or not, gets its own prefix.
- Treating any host path the comparator cannot read as covering: not chosen as the rule; kept only
  as the "unclassified" warning, which keeps the plugin route.
- The segment-count comparison of host paths (second pass): replaced by Payload's own `match`,
  which sees `:rest*`, `(.*)` and custom patterns the way the router does.
- Host `props` delivered to server targets only: not chosen; `props` are serialisable for every
  target.
- `payload.auth` for the panel principal: replaced by `executeAuthStrategies`, the same principal
  without a second permission pass.
- The wrapper reading a module-level right table: rejected; it mixes two Payload configs in one
  process.

Fourth pass (owner's decisions after the round-3 trace; no candidates were run):

- Built-ins under `{basePath}/translator/<built-in>/`, with "moving a public route between
  built-ins is a major": not chosen by the owner; built-in routes stay directly under `basePath`,
  kept apart from host modules by the reserved set. With it go `ENDPOINTS` entries carrying a
  module, `modulePathPrefix.ts` in `wire/`, and the `DEPRECATIONS.md` line for moved REST paths.
- Refusing `basePath: ""`: not chosen; the refusal is per route first segment instead.
- A direct `path-to-regexp` dependency pinned to Payload's version, with a version test: replaced
  by loading it through Payload's resolution, since the test ran in this repository and not in the
  host.
- Probing coverage with several values: not chosen; a host parameter with a custom pattern is
  classed partial, which is the safe side (the plugin route stays).
- A memo key from the right reference: replaced by the gate function, which the wrapper already
  holds; adding the reference to `serverProps` only to key the memo would give it a second job.

Fifth pass (owner's decision after the round-4 trace; no candidates were run):

- Throwing from `onInit` on a clash with a collection added later: replaced by the cut-off record,
  hidden controls and an error, because Payload discards an `onInit` throw after one request.
- Keeping the throw beside the cut-off: not chosen by the owner; it fails the first request and
  adds nothing the error does not say.
- Narrowing the promise to collections visible at config time, with a README ordering rule: not
  chosen by the owner.
- A shallow copy of a cached panel request per gate call: replaced by a cached principal and a
  request built per gate call, since the copy shared the data loader that writes back onto the
  cached request.
- A "visited" set over the whole `props` walk: replaced by ancestors only, so a shared object
  passes.

### Next

The build contract for build step 1, written from this design. The owner decided that no further
seam trace runs on it: every round-4 build note is carried as a guard (D2, D4, D6 "Guarded by")
or a build-step signal, worded to become an acceptance criterion of that contract. The design has
more than three seams and a contract seam, which would otherwise call for another trace; the
owner's decision settles it.
