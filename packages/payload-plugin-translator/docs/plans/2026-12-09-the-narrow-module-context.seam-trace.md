## Seam trace — the narrow module and component context (round 4)

Source: `./2026-12-09-the-narrow-module-context.design.md`, fourth pass, narrowed to what it changed (the round-3 part of "Findings answered", D1 and D2's fourth-pass text, D4's round-3 build notes, D6). Interfaces checked against the installed Payload 3.90.1 (`utilities/handleEndpoints.js`, `utilities/createLocalReq.js`, `utilities/addLocalesToRequest.js`, `utilities/sanitizeFallbackLocale.js`, `utilities/createPayloadRequest.js`, `collections/dataloader.js`, `auth/executeAuthStrategies.js`, `auth/endpoints/index.js`, `config/sanitize.js`, `index.js` (`init`, `getPayload`, `reload`), `package.json` `exports`), `@payloadcms/next/dist/withPayload/withPayload.js`, path-to-regexp 6.3.0 (`parse` and `match` run on every host path in W4), and the plugin's `wire/endpoints.ts`, `features/*/route.ts`, `normalizePath.ts`, `TranslatorAccess.types.ts`, `holdsCapability.ts`.
Saved: `./2026-12-09-the-narrow-module-context.seam-trace.md` (rounds 1-3 kept below)
Model: 12 parts · 12 seams (3 global) · 8 shared values
Confirmed by: NOBODY. Assumed, as the design assumes them: the reserved set is the D1 list; the dispatch check covers routes that register, not the whole set; built-in controls send no `?locale`.
Lenses: contract, security, concurrency, evolution, structure · stack packs: headless-cms
Runs: runtime + growth
Scenarios: 7 traced (W1-W7) · kinds skipped: cold (no new cold surface), failure (no new write path)
Growth axes: 3 traced (G-a, G-c, G-d) · G-b not re-traced (unchanged)
Breaker: 9 runtime + 3 growth breaks returned · 5 admitted (B1 into finding 1, B2 into finding 2, B3 into finding 3, B5 and B9 into finding 7, GB1 into finding 8) · 7 dropped (listed below)

### The model (round 4)

Changed against round 3 are marked **(r4)**.

#### 1. Parts

| Part | Responsibility | Runs | Deployed by |
|---|---|---|---|
| host-config | `translatorPlugin({ access: { translate }, settings: { basePath }, modules, components })`; its own Payload `endpoints` (any path-to-regexp 6 syntax: `:x*`, `:x+`, `(.*)`, `:x(.*)`, `:id(\\d+)`); its collections and globals; `localization` (default `fallback: true`; a locale may carry its own `fallbackLocale`); other plugins listed before or after this one, which may add collections | config time | host |
| plugin | builds a frozen right table; refuses a hand-written module name outside `[a-z0-9][a-z0-9_-]*`, **(r4)** or in the reserved set (10 first segments in use: `cancel collection document document-state enqueue enqueue-list field list-state run stale`; 29 spare: `abilities admin batch bulk collections config documents fields glossary health job jobs locale locales provenance publish queue retry review runs settings state status translate translation translations usage webhook webhooks`; and `translator`); **(r4)** serves a built-in route at `{basePath}{path}` (no prefix) and a hand-written module's at `{basePath}/{name}{path}`; refuses overlap between plugin routes; **(r4)** router-dispatch check: for each route that registers, the first segment of the full path (of `basePath`, or of the route when `basePath` is `""`) equal to a collection slug or starting with `globals` refuses (`TranslatorConfigError`, naming the module or `basePath`), at config time over the collections it receives and again in its `onInit` over `payload.collections`; **(r4)** host coverage: `match` loaded through Payload's resolution (`createRequire` anchored at the resolved `payload`; unresolvable → startup refuses); per plugin route and earlier host endpoint of the same method: host matcher accepts the probe URL **and** the host path has no parameter with a custom pattern → covers (not registered, absent from abilities, warning); probe accepted only through a custom-pattern parameter, or not accepted, or the plugin matcher accepts the host path → partial (kept, warning); host path under `{basePath}/` otherwise unclassified, or `match` throws → unclassified (kept, warning); then `registerEndpoints` (pushes after host endpoints), admin providers with abilities from the registered set; **(r4)** walks each computed `props` (JS hosts): accepts primitives, arrays, objects whose prototype is exactly `Object.prototype`; tracks the objects it has visited and refuses a cycle, naming component, slot, key | server, config + init + request time | plugin package |
| built-in registry | `WeakMap<TranslationModule, BuiltIn>`; frozen instances | server, config | plugin package |
| built-in module | `translator:document-translation` (8 routes: `POST /enqueue`, `POST /enqueue-list`, `POST /run/:collection_slug/:collection_id`, `DELETE /cancel`, `GET /document-state/:s/:i`, `GET /list-state/:s`, `GET /document/:s/:i`, `GET /collection/:s`), `translator:field-translation` (`POST /field`), `translator:provenance` (internal: `GET /stale/:s/:i`, `POST /stale/dismiss`); adds collections `translator-runs`, `translator-provenance` | server | plugin package |
| hand-written module | `{ name, rights?, setup?(ctx), beforeTranslation?, afterSave? }` | server | host / third party |
| built-in component | translate control, bulk dashboard, status column (reads `abilities.listState`) | config + admin render | plugin package |
| hand-written component | `{ needs?, attach(ctx) }`; target file | config + admin render | host |
| guarded wrapper | `serverProps { target, gate, props }`. Per admin request (React `cache()`): `executeAuthStrategies({ headers, payload, canSetHeaders: false })` → user; `createLocalReq({ user, headers, i18n })`; **(r4)** locale "set explicitly" to what a route without `?locale` gets (`defaultLocale` when `fallback` is true, `null` when false) → panel request R. **(r4)** Per gate call: `{ ...R, context: {} }`. **(r4)** Gate answer memoised as a promise per request and per gate function. Renders target only on yes | server (RSC) | plugin package |
| payload-router | `/api/*`: strips `/api`; if path starts with the string `/globals` → strip it, global dispatch; else if first segment is a key of `payload.collections` → that collection's endpoints only; else `config.endpoints`; first endpoint with equal method and `match(path, { decode })` | server, request | Payload |
| payload-admin | renders slots and cells; strips `admin.components` from client configs; its own `initReq` ran `executeAuthStrategies` + `getAccessResults` | server + browser | Payload |
| payload-init | `getPayload` → sanitise → db connect → auth strategies → `config.onInit` (skipped when `disableOnInit`, or when the same config is already cached); a throw in `onInit` is logged and rethrown; dev `reload` re-sanitises without running `onInit` | server | Payload |
| run-chain | unchanged from round 3 | worker / server | plugin package |

#### 2. Seams

| # | From → To | What crosses | Sync | Deploys | Global |
|---|---|---|---|---|---|
| S1 | host-config → plugin | `{ access: { translate }, settings: { basePath: string (normalised: trim, strip slashes, one leading `/`; "" allowed) }, modules, components }` | → | one | yes |
| S2 | plugin ↔ module (setup) | `ModuleContext { settings: { basePath }, collections, addRoute(ModuleRoute), rightCheck(ref) }`; `ModuleRoute.path` relative to the module's prefix; **(r4)** name not in the reserved set | → | two | yes |
| S3 | plugin ↔ component (attach) | `addSlot({ slot, component, right, props?(collection: { slug }) → { [key]: SerializableValue } })`, `SerializableValue = string | number | boolean | null | undefined | readonly SerializableValue[] | { readonly [key]: SerializableValue }`; `addColumn`; `needs` | → | two | yes |
| S4 | plugin → payload-admin (config) | slot entry `{ path: <wrapper>, serverProps: { target, gate, props } }`; dedup key slot + `path#export` + fingerprint of the right reference and the props, keeping `NaN`, `±Infinity`, `-0`, `undefined` apart from `null` and `0` | config | two | yes |
| S6 | wrapper → host gate (panel) | a copy of R with fresh `context: {}`: user, headers, i18n, locale (r4 rule), `fallbackLocale` (as `createLocalReq` computes it), `payloadAPI: "local"`, shared `payloadDataLoader`, `query`, `routeParams` | → | two | no |
| S7 | payload-router → route wrapper → handler | real `PayloadRequest`: `locale` and `fallbackLocale` from `sanitizeLocales({ locale: searchParams.get("locale"), fallbackLocale: <query> })` | → | two | no |
| S8 | host endpoints vs plugin routes | `match` loaded via Payload; probe URL; classes covers / partial / unclassified (r4 custom-pattern rule) | config | one | no |
| S11 | plugin → admin abilities | abilities from routes that registered; admin builds `{basePath}{ENDPOINTS[x].path}` (unchanged) | config | one | no |
| S12 **(r4)** | plugin → payload-init (`onInit`) | the registered route list (closure) checked against `payload.collections` | init | one | no |

(S5, S9, S10 unchanged from round 3.)

#### 3. State

| Value | Owner | Writers | Readers | Lives | Reader learns of change |
|---|---|---|---|---|---|
| **(r4)** first path segment under `basePath` | reserved set → plugin; any other → the host module of that name. With `basePath: ""` the same segment space is read first by Payload's router as collection slugs and `globals…` | plugin (reserved set, prefix rule), host (`modules`, collections) | payload-router | config | startup refusal (config time, onInit) |
| reserved set | plugin (`builtInNames.ts`, pinned in a test, listed in README) | plugin minors (before 1.0: prerelease line; after: major) | name check, test | code | release notes |
| `payload.collections` | Payload | host, every plugin (before and after this one), Payload (`payload-*`) | router, plugin (config time partial view; onInit full view) | memory | onInit, once per process |
| gate promise memo | wrapper | first call per gate function | every slot and cell whose right resolves to that function | request memory | — |

(Right table, route set, `config.endpoints`, panel request R, `moduleState`: unchanged from round 3.)

#### 4. Promises

| Seam | Provider guarantees | Consumer assumes | Each side knows about the other |
|---|---|---|---|
| S1/S2 | plugin: built-in routes at `{basePath}{path}`, "whichever built-in owns them"; host module at `{basePath}/{name}{path}`; "the first segment under `basePath` is owned either by the plugin or by exactly one host module"; "a built-in route added in a minor cannot meet a host module's route"; "moving a route between built-ins changes no URL"; "no route's first segment is a collection slug or `globals…`" (refused at config time and in `onInit`) | module: my route answers at `{basePath}/{name}{path}`; README host: `POST {basePath}/run/:collection_slug/:collection_id` keeps answering | module knows `basePath`, its name, the reserved set (to pick a name) |
| S3/S4 | plugin: the JS walk refuses what React would refuse, by name; "two specs share a fingerprint only when they are equal values" | component: whatever compiles renders; a JS host's mistake refuses at boot with the key | — |
| S6 | wrapper: the panel `req` carries "the locale a route called without `?locale` gets"; each gate call its own `context`; "two rights resolving to one function make one call, which is correct because the answer cannot differ"; `TranslatorGate = ({ req, channel }) => boolean | Promise<boolean>` | gate: same answer as at a route without `?locale`; my `req.context` is my own | — |
| S8 | plugin: "the matcher is the host's Payload's by construction"; a covering host endpoint "comes first and answers every request to that route"; a custom-pattern host parameter "may reject other values", so partial is "the safe side (the plugin route stays)"; guard list: `/translator/:rest*`, `/translator/(.*)`, `/:tenant/:rest*` are covering boot tests | admin: a control is offered only when the server can serve it | — |
| S12 | plugin: "a collection added by a plugin listed after this one is caught too (and Payload's own `payload-*` collections)" | host: a clash never reaches a request | plugin knows Payload's dispatch order (`routerDispatchClash.ts`) |

#### 5. Growth axes

| Axis | Next | After |
|---|---|---|
| G-a hand-written module | `audit` (`GET /export`) | `terms` (`GET /:term`, `POST /:term`) (`glossary` is reserved now) |
| G-c built-in route (plugin minor) | `translator:review-queue` with `POST /retry` (`retry` in the spare set) | internal `translator:glossary` with `GET /glossary/terms` |
| G-d built-in reorganisation (plugin minor) | `POST /run/:collection_slug/:collection_id` moves to a new `translator:jobs` | `translator:field-translation` folded into `translator:document-translation` |

### Round 3 findings, rechecked against the fourth pass

| Finding | Decision named | Round 4 result | Where |
|---|---|---|---|
| 1 a first segment the router reads as a collection or `/globals` | D2 + D6: refuse at config time and in `onInit` | **closed at config time**: `basePath` `/translator` beside collection `translator`, `/ext/translator` beside `ext`, `/globalsearch`, and under `""` module `terms` beside collection `terms`, built-in `/document/…` beside collection `document`, module `globalsearch` all refuse, naming the right thing. **Open for collections added after config time**: the `onInit` refusal lasts one request (finding 1) | W2 a-c, d1-d3; W3 a-e |
| 2 public URLs name the built-in | D2: built-ins directly under `basePath`, reserved set | **closed for URLs**: `/translator/run/posts/1` and `/translator/field` are unchanged whichever built-in owns them; reserved names `glossary`, `run`, `translator` refuse as host modules; 10 in use + 29 spare + `translator` counted against the code (`wire/endpoints.ts`, `features/*/route.ts`: 11 routes, 10 first segments). Moving into a host-listed built-in still changes host config (finding 8) | W1 steps 1-7; G-d |
| 3 "covers" judged on one probe | D2: a custom-pattern parameter is partial | **closed for H7** (`[a-z_]+` partial; `blog-posts` served by the plugin). The rule over-reaches to `(.*)` and misses `_:slug` (finding 3) | W4 steps 2-4 |
| 4 version guard ran in this repo | D2: load via Payload's resolution | **closed under Node**, anchored at the package entry; `payload/package.json` is not exported, and the bundled production path is unproven (finding 4) | W4 0a-0b |
| 5 JS walk and fingerprint | D4: plain-object test, cycle refusal, distinct encoding | **closed** for class instances, null prototype, cycles and `NaN`/`null`; shared references and symbol/bigint need wording (finding 5) | W5 steps 1-5 |
| 6 panel locale with `fallback: false` | D4: the locale a route without `?locale` gets | **closed** when assigned after `createLocalReq`; `fallbackLocale` differs for a default locale with its own fallback (finding 6); the shared data loader rewrites it mid-render (finding 2) | W6 a1-b2; W7 step 4 |
| 7 auth strategies run twice | D4 text: "one run by the wrapper, beside Payload's own"; `canSetHeaders: false` | **closed** (text and count test read in D4; not re-traced) | — |
| 8 memo key and shared `context` | D4: memo per gate function; fresh `context` | **closed** for the memo: `TranslatorGate` receives `{ req, channel }` only, so one function gives one answer. The fresh `context` does not reach the related hooks the loader runs on R (finding 2) | W7 steps 1-4 |
| 9 additive widenings | Version story + D1/D2 text | **closed** (Contract: no uppercase or `/` in names; paths widen only with a `match`-based overlap rule) | design "Contract" |

### Your worry

There was no worry text. The caller's list was walked as W1-W7 and G-a, G-c, G-d:

- **Held:** built-ins directly under `basePath` beside host prefixes (W1); the reserved set and its counts (W1 step 1); config-time dispatch refusals with `""` and the default (W2 a-c, W3 a-c); Payload's matcher for `:rest*`, H7 and H8 (W4); plain-object, cycle and `NaN` rules (W5); locale parity when assigned after `createLocalReq` (W6 a3); the memo keyed by the gate function (W7 steps 1-3).
- **Broke:** the `onInit` refusal (finding 1, reopens D2/D6); the shared data loader (finding 2); six build-time notes (findings 3-8).

### Findings

Ordered: user dead end · wrong answer to the wrong person · cost of a future change · build-time notes. Finding 1 reopens a decision; the rest are build-time notes, each carried by a sentence in D2, D4 or the version story and a test in build step 1 or 2.

#### 1. unstated — the `onInit` refusal lasts one request: Payload retries `init` with `onInit` disabled, so a collection added by a later plugin leaves every plugin route answering 404 with controls shown

Seam: S12 (plugin → payload-init), S7 · Scenario: W2, steps d1-d3; W3, steps d-e; breaker B1

At that step:
- Request 1: `onInit` throws `TranslatorConfigError`; `getPayload` sets `cached.promise = null` and rethrows (`index.js`, `getPayload` catch). The request answers 500.
- Request 2: the cache entry exists, so `alreadyCachedSameConfig` sets `options.disableOnInit = true` and `init` succeeds without `onInit`.
- From then on `payload.collections.translator` exists, the router sends `/api/translator/*` to that collection's endpoints: `GET /list-state/posts` and `POST /enqueue` answer 404, the README cron `POST /run/posts/1` answers 404, `DELETE /cancel` reaches the collection's `delete /:id` with id `cancel`. Abilities were computed at config time from the registered set: all true.
- The same for W3 d (module `audit` beside a later plugin's `audit` collection) and W3 e (module `payload-preferences`).

Guarantee (D2, D6): the check "runs once more from the plugin's `onInit` over the sanitised config, so a collection added by a plugin listed after this one is caught too", and the startup "refuses". Payload gives `onInit` one chance per process, and a throw there does not stop the process.

Consequence: one 500 and one log line at the first request, then round-3 finding 1's dead end: controls shown, every request 404 (or a call into the host collection's own handler), until the process restarts — where the same thing repeats.

Decision needed: what a clash the config-time check cannot see does, since nothing in Payload refuses durably after config time. Options: (a) `onInit` records the clash in a plugin-owned flag that the admin's abilities provider and the guarded wrapper read, so every built-in control and guarded target hides and each admin render logs the clash (no refusal); (b) keep the throw and also (a), accepting that only the first request fails; (c) narrow the promise to "collections the plugin can see at config time" and say in the README that a plugin adding collections goes before the translator. A guard alone cannot carry it: the throw is the decided mechanism and Payload discards it. Who answers: the owner through /sp-architect, reopens D2 (and D6, which states the refusal).

#### 2. race (build-time note) — the gate copies share the cached request's data loader, which writes `transactionID`, `locale` and the related hooks' `context` back onto the cached request

Seam: S6 · Scenario: W7, step 4; breaker B2

At that step:
- `createLocalReq` builds `payloadDataLoader` over R (`req.payloadDataLoader = req?.payloadDataLoader || getDataLoader(req)`); `{ ...R, context: {} }` copies the reference.
- A gate that writes `gate-log` (relationship `user`, depth 2) with its copy populates `user` through that loader. The batch function sets `req.transactionID = T1` on R (`collections/dataloader.js:59`) and calls `payload.find({ locale: "en", req: R })`, whose `createLocalReq` sets `R.locale = "en"`; the `users` hooks run with `R.context`.
- After T1 commits, R holds `transactionID: T1` and `locale: "en"`. A copy taken later in the render (`fallback: false`, a3 assigned `null`) sees `"en"`: `exportAudit` shows the button to `ed`, the click answers 403 (round-3 finding 6 by another path); its `initTransaction` finds T1 set and opens none, so its write is in no transaction of its own.
- A `users.afterRead` hook guarded by `req.context.logged` writes one row for two gates, whatever the order.

Consequence: wrong button for some users depending on render order; a gate write outside its own transaction; one audit row instead of two.

Decision needed: none. Build note: cache the principal (the `executeAuthStrategies` result), not the request; each gate call builds its own request with `createLocalReq` (own data loader, own `context`), then assigns the locale (finding 6). The concurrency test adds a gate whose write populates a relationship, and asserts the cached value is unchanged after it.

#### 3. guard-gap (build-time note) — "covers" is still misjudged in two shapes: the catch-all `/translator/(.*)` is classed partial (D2's own boot test says covers), and a host segment that puts a literal beside a default parameter (`_:slug`) is classed covering

Seam: S8 · Scenario: W4, steps 2-3; breaker B3

At that step:
- path-to-regexp 6.3.0 `parse` (run): `/translator/(.*)` is one parameter named `0` with pattern `.*`; `/translator/:rest(.*)` is `rest` with `.*`; `/translator/:rest*` is `rest` with the default pattern `[^\/#\?]+?` and modifier `*`.
- D2's rule: covers only when "the host path has no parameter with a custom pattern"; a probe accepted through a custom-pattern parameter is partial. So `(.*)` and `:rest(.*)` are partial, `:rest*` covers.
- Partial keeps every GET plugin route registered and abilities true. Host endpoints come first, so H2 answers `GET /api/translator/list-state/blog-posts` and every other GET under `/translator/`.
- B3: host `get /translator/list-state/_:slug` has no custom pattern. Its matcher accepts the probe `/translator/list-state/__probe__` (`slug = "_probe__"`, run) and rejects `/translator/list-state/posts` (run). It is classed covering: `list-state` is not registered, `abilities.listState` is false, and `posts` gets 404 from both sides.
- D2's Guarded-by lists "a covering host route skipped with abilities false and a warning, for `/translator/:rest*`, `/translator/(.*)` and `/:tenant/:rest*`". The decision and its test disagree; the test fails at build step 1.

Consequence: with the `(.*)` form, round-2 finding 1 returns: status column and panel controls shown, every request answered by the host's handler; the only signal is a "partial" warning at boot.

Decision needed: none. Build note: the custom-pattern exemption applies only to a pattern that can reject a segment; a pattern that accepts any segment (`.*`, `.+`, `[^/]+`, `[^\/#\?]+?`, or more simply any pattern whose regex accepts one fixed string holding `/`, `-`, `.`, a digit and `%`) counts as no custom pattern. That tests the host's pattern, not several plugin values, so the owner's "no multi-value probe" stands. Keep the `(.*)` boot test as covering and add `:rest(.*)`. A host segment holding literal text beside a parameter (`_:slug`, `:a-:b`) is never covering; boot test with `_:slug`.

#### 4. unstated (build-time note) — "loaded through Payload's resolution" is proven only under Node in development; `payload/package.json` is not resolvable, and in a production build Payload and the plugin are bundled, where "unresolvable → startup refuses" would refuse every request

Seam: S8 · Scenario: W4, steps 0a-0b

At that step:
- `require.resolve("payload/package.json")` throws `ERR_PACKAGE_PATH_NOT_EXPORTED` (run): payload 3.90.1's `exports` has no `./package.json`. `createRequire(import.meta.resolve("payload"))("path-to-regexp")` loads 6.3.0 (run).
- `withPayload.js:110-141` lists `payload` in `serverExternalPackages` only when `NODE_ENV` is `development`. In `next build` the plugin's config code and Payload are bundled, so `import.meta.resolve` and a `createRequire` with a computed specifier run inside webpack's or Turbopack's output, and `path-to-regexp` must also be in the traced output for a standalone or serverless deploy.
- D2: "if it cannot be resolved, startup refuses".

Consequence: if either does not resolve in the bundle, `next dev` boots and production refuses at startup, every admin and API request failing. Whether it resolves is not knowable from the model (below).

Decision needed: none now. Build note: anchor at the package entry (`import.meta.resolve("payload")`), never at `payload/package.json`; build step 1's signal includes `next build && next start` in `apps/dev` with webpack and Turbopack and `output: "standalone"`. If that fails, the fallback (a static import of the same version, or skipping the coverage check with a warning instead of refusing) is the owner's choice on D2 then.

#### 5. unstated (build-time note) — the JavaScript walk's "visited" and "primitive" are both wider than meant: a shared reference refuses as a cycle, and a symbol or a bigint passes

Seam: S3, S4 · Scenario: W5, steps 3-4

At that step:
- `const shared = { list: ["en", "de"] }; props: () => ({ primary: shared, fallback: shared })` compiles, and React's Flight serialiser delivers a repeated object. A walk that keeps one set of every object visited meets `shared` twice and refuses it as a cycle.
- `{ k: Symbol("x") }` and `{ n: 10n }` hold primitives. A walk that "accepts only primitives" passes them. React refuses a non-registered symbol for a client component after the wrapper returned. An encoding on `JSON.stringify` throws "Do not know how to serialize a BigInt", naming no component.

Consequence: a valid host config refuses at boot; or a JavaScript host's symbol reaches the error page round-2 finding 3 was about.

Decision needed: none. Build notes: the walk tracks only the objects on the current path (ancestors), so a shared object passes and a cycle refuses; a primitive is exactly string, number, boolean, `null` or `undefined`, the five `SerializableValue` admits. Boot tests: the shared value boots, the symbol and the bigint refuse naming the key.

#### 6. unstated (build-time note) — "set explicitly" must mean assigned after `createLocalReq`; passed in, `null` becomes the default locale; and the panel's `fallbackLocale` differs from a route's when the default locale has its own fallback

Seam: S6 against S7 · Scenario: W6, steps a2, b1-b2

At that step:
- `createLocalReq.js:70-71`: `localeCandidate = locale || req?.locale || req?.query?.locale`, then `defaultLocale` when that is falsy. Passing `locale: null` (or `req: { locale: null }`) gives `"en"`, which is round-3 finding 6 again: button shown, click 403.
- With `fallback: true` and `{ code: "en", fallbackLocale: "de" }`: a route computes `sanitizeFallbackLocale` with `locale: null` before choosing the locale, so `fallbackLocale` is `"en"` (the default); `createLocalReq` computes it with `"en"`, so `"de"`. A gate or hook reading `req.fallbackLocale` answers differently.

Consequence: the parity D4 promises fails silently for the first case if the build takes "set explicitly" as an argument, and for a gate reading `fallbackLocale` in the second.

Decision needed: none. Build note: after `createLocalReq` returns, assign both `locale` and `fallbackLocale` from Payload's public `sanitizeLocales({ locale: null, fallbackLocale: null, localization })`, the call a route makes, so parity holds by construction; the parity test reads `fallbackLocale` too and runs a locale with its own `fallbackLocale`.

#### 7. mismatch (build-time note) — the dispatch and coverage checks compare differently from the router: `payload.collections[seg]` is a property lookup, and the router compares methods exactly

Seam: S1/S2, S8 · Scenario: W3 (module `constructor`); W4 (JS host `{ method: "GET" }`); breaker B5, B9

At that step:
- Module `constructor` under `basePath: ""` passes "equal to a collection slug". The router evaluates `payload.collections["constructor"]`, a plain object's inherited `Object` (truthy, run), then `collection.config.endpoints` throws: every request to the module answers 500.
- The router skips an endpoint when `endpoint.method !== req.method.toLowerCase()`. A JavaScript host's `"GET"` never answers anything; if coverage lowercases methods, it is classed covering and the plugin GET routes are removed while nobody answers them (depends on how the build compares).

Consequence: a module that boots and always answers 500; or, depending on the comparison, every plugin GET 404 with controls hidden.

Decision needed: none. Build note: `routerDispatchClash.ts` and `hostCoverage.ts` reproduce the router's comparisons literally: a first segment clashes when `payload.collections[seg]` (or the config's slug map, looked up the same way) is truthy, which also catches `constructor`; methods compare with strict equality to the lowercase method. Boot tests for both.

#### 8. growth (build-time note) — moving a public route into another host-listed built-in keeps its URL but moves its right and its factory; a fold opens a route the host never listed

Axis: G-d · rows 1-4; breaker GB1

Counts:
- Hosts list `documentTranslation({ access })` and `fieldTranslation()`; only `translator:provenance` is added by the plugin itself.
- Moving `POST /run/…` to a host-listed `translator:jobs`: the host appends `jobs()` (else the README cron answers 404), and the route's right, which D2 requires to be its own module's or `translator`'s, moves from `documentTranslation({ access })` to `jobs({ access })`: 2 host edits per move, for each host.
- Folding `field-translation` into `document-translation`: a host that listed only `documentTranslation()` now registers `POST /field`; `abilities.field` turns true and a field control appears that the host never opted into. Hosts listing `fieldTranslation()` delete it; `needs` naming it break (round-3 GB3).
- The 2nd and 3rd reorganisation cost the same (not entangled), but each changes the host's config: invasive for host-listed built-ins.

Consequence: the version story's "moving a route between built-ins changes no URL" is true and reads as "free"; a split into a new host-listed factory or a fold is a host-visible change.

Decision needed: none. Build note for the version story (Contract, D2 Consequences): moving a route into a built-in the host lists separately, or folding one, is a major unless the factory the host already lists keeps registering the route under its own right; a built-in split that hosts must not see is minted internally, as provenance is.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why — smell or step |
|---|---|---|---|---|---|---|
| G-a hand-written module | `audit`, then `terms` | 2 → 2; plugin 0 | none | 1 (`modules`) | registered | G-a rows 1-4 (`glossary` now refused as reserved) |
| G-c built-in route | `translator:review-queue` `POST /retry`, then `translator:glossary` `GET /glossary/terms` | 3 → 3 inside the plugin; hosts 0 (with `""`, a host collection of that slug refuses after upgrade, designed) | Abilities on both sides of S11 | 4 across S11 | registered | Central switch, carried |
| G-d built-in reorganisation | `/run` to `translator:jobs`, then fold `field-translation` | plugin 2 → 2; each host 2 → 2 when the target built-in is host-listed | host `modules` and rights, not URLs | — | invasive for host-listed built-ins (round 3: invasive for URLs) | finding 8 |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Central switch | built-in endpoint names in `ENDPOINTS` (server) and `Abilities` (admin) | 1 list on both sides of S11 | both sides of a seam | G-c's 4 points (carried, accepted by the design) |

### Seams that held

| Seam | Scenarios | Result |
|---|---|---|
| S1/S2 prefixes, reserved set, overlap | W1 | 11 built-in + 3 host routes; no overlap; README addresses unchanged |
| S1 config-time dispatch | W2 a-c, W3 a-c, f, g | each clash refuses naming `basePath` or the module; `access/check` reaches the module beside Payload's `GET /access` |
| S8 Payload's matcher | W4 0a, 1, 4, 5 | `:rest*` covers, H7 partial, H8 unclassified (same 6.3.0 as the router) |
| S3/S4 walk and fingerprint | W5 1, 2, 5 | class instance, null prototype, cycle refuse by key; `NaN` vs `null` two entries |
| S6 memo and parity | W6 a3, W7 1-3 | one call per gate function; parity with the locale assigned after; each copy its own transaction and `context` for the gate's own hooks |
| S11 | W1 step 6 | admin addresses unchanged |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| B4 module `access` with `GET /:scope?` shadows Payload's `GET /access` under `basePath: ""` | design D2 path grammar: "no modifiers", so `/:scope?` refuses at `addRoute`; without it the route is at least `/access/<seg>` and never matches `/access` (W3 g) |
| B6 a host path the router cannot parse makes every plugin GET answer 500 | W4 step 5: the router's `match` throws on that host endpoint for every request reaching `config.endpoints`, with or without the plugin; the host's own API is broken, not a plugin seam |
| B7 two slots differing only by right collapse | design D4 F10: the fingerprint is "of the right reference and the props" (the model's S4 row omitted the right; corrected in table 2) |
| B8 two modules named `audit`, the second's right wins | design D1 / round-1 drop GB1: duplicate names refuse at boot (`refuseDuplicateNames`) |
| GB2 a Payload upgrade edits three places that mirror Payload | each lives in one file (`routerDispatchClash.ts`, `hostCoverage.ts` with Payload's own matcher, the locale assignment through Payload's public `sanitizeLocales` per finding 6); the count does not rise per Payload change. Payload's root endpoints are pushed after the plugin's (`config/sanitize.js:90-95`) and the path grammar keeps module routes off `/access` |
| GB3 two third-party modules with one name; components hard-code `{basePath}/{name}` | design D1 JSDoc: "prefix a package's modules with the package name (`acme-audit`)", duplicates refuse; `ComponentContext.settings.basePath` crosses S3 (round-3 drop B5), so a `basePath` change edits no component |
| W3 f: a host collection named after a spare reserved segment refuses after the plugin starts using it | design D2 Consequences and Open questions (owner to confirm "routes that register" vs the whole set) |

### Open questions

1. Is a built-in split into a new factory ever meant to be host-listed, or always minted inside an existing factory like provenance? Depends on: finding 8 · assumed: host-listed possible (W1 lists built-ins by factory).
2. Carried from the design: whether the dispatch check covers the whole reserved set under `basePath: ""` · assumed: routes that register.

### Not knowable from the model

- Whether `import.meta.resolve("payload")` plus `createRequire` resolve `path-to-regexp` inside a `next build` bundle (webpack and Turbopack) and in `output: "standalone"` / serverless traced output. How to settle it: `next build && next start` in `apps/dev`, both bundlers, standalone output (finding 4).
- Carried: whether React refuses a null-prototype object and passes a repeated object reference in the Payload/Next version used; whether React `cache()` memoises inside Payload's list re-render server function. How to settle: the step 2 spike.

### Next

`/sp-architect` on this slug: reopens D2 (and D6) for finding 1 only — what a clash with a collection added after config time does, since Payload discards an `onInit` throw on the next request. Findings 2-8 are build-time notes for build steps 1-2, D4's panel-request text and the version story.

### Traces (round 4)

#### Scenarios

| # | Name | Kind | Start | Trigger |
|---|---|---|---|---|
| W1 | Built-ins under `basePath` beside host module prefixes | path | basePath `/translator`; collections `posts`, `blog-posts`, `users`, `media`; modules `[documentTranslation({ access }), fieldTranslation(), audit { rights: { exportAudit: isAdmin }, GET /export }, terms { rights: { edit: isAdmin }, GET /:term, POST /:term }]`; three more configs each listing one of `glossary`, `run`, `translator` | boot; `ana` GET `/api/translator/terms/hello`; admin POST to enqueue; a host cron POST `/api/translator/run/posts/1` |
| W2 | Router dispatch refusal, non-empty `basePath` | edge | (a) default basePath, host collection `translator`; (b) `"/ext/translator"` beside collection `ext`; (c) `"/globalsearch"`; (d) default basePath, a plugin listed after the translator adds collection `translator` | boot; first request |
| W3 | Router dispatch refusal, `basePath: ""` | edge | `basePath: ""`; (a) collection `terms` + module `terms`; (b) host collection `document`; (c) module `globalsearch`; (d) a later plugin adds collection `audit` beside module `audit`; (e) module named `payload-preferences`; (f) collection `jobs` (spare, no route uses it); (g) module `access` with `GET /check` | boot; GET `/api/terms/hello` |
| W4 | Coverage with Payload's resolved matcher | edge | host endpoints, one config each: H1 `get /translator/:rest*`; H2 `get /translator/(.*)`; H2' `get /translator/:rest(.*)`; H7 `get /translator/list-state/:slug([a-z_]+)`; H8 `get /translator/*rest`; probe `__probe__`; dev (`next dev`) and production (`next build && next start`) | boot; `ana` opens `/admin/collections/blog-posts` |
| W5 | JS-host `props` walk and the equality rule | edge | JS host, one slot each: `{ b: new Bar() }`; `{ o: Object.create(null) }`; `o.self = o`; `const shared = { list: ["en", "de"] }` then `{ primary: shared, fallback: shared }`; `{ k: Symbol("x") }`; `{ n: 10n }`; slot A `{ limit: NaN }` + slot B `{ limit: null }` (same target and right) | boot; `ana` opens posts list |
| W6 | Locale parity panel vs route | actor | localization `{ locales: [en, de], defaultLocale: en }`: (a) `fallback: false`; (b) `fallback: true` with `{ code: "en", fallbackLocale: "de" }`; gate `exportAudit = ({ req }) => req.user.locales.includes(req.locale)`, gate `strict = ({ req }) => req.fallbackLocale === false`; `ed.locales = ["en"]` | `ed` opens posts list; POST `/api/translator/audit/export` without `?locale` |
| W7 | Answer memo keyed by gate function, fresh `context` | interleave | slot X `{ audit, exportAudit }` and 20 cells (same right) and slot Y `{ terms, edit }`, both rights resolve to the same `isAdmin`; second render where `exportAudit` and `edit` are two distinct functions that each `create gate-log` with `req`; `gate-log.afterChange` writes an audit row unless `req.context.logged`, then sets it | one admin render each |

Kinds skipped: cold (no new cold surface); failure (no new write path in this pass; run-chain unchanged).

**W1**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | name grammar + reserved set | `audit`, `terms` pass; `glossary`, `run`, `translator` refuse naming the set; `Audit`, `@acme/audit`, `a/b` refuse the grammar | — | S2 (GUARD) | — |
| 2 | plugin | prefixes | dt → `/translator/enqueue`, `/translator/enqueue-list`, `/translator/run/:collection_slug/:collection_id`, `/translator/cancel`, `/translator/document-state/:s/:i`, `/translator/list-state/:s`, `/translator/document/:s/:i`, `/translator/collection/:s`; provenance → `/translator/stale/:s/:i`, `/translator/stale/dismiss`; ft → `/translator/field`; audit → `/translator/audit/export`; terms → `/translator/terms/:term` (GET, POST) | 11 built-in + 3 host routes | S2 prefix | — |
| 3 | plugin | overlap | GET `/translator/terms/:term` vs GET `/translator/list-state/:s` and `/translator/collection/:s`: 3 segments each, segment 2 `terms` vs `list-state` / `collection` are unequal literals → no overlap; POST `/translator/terms/:term` vs POST `/translator/run/:s/:i`: 3 vs 4 segments | all register | S2 overlap | — |
| 4 | plugin | router dispatch (config) | first segment `translator`; collections `posts`, `blog-posts`, `users`, `media`, plus own `translator-runs`, `translator-provenance` → no equal, no `globals` prefix | passes | S1 | — |
| 5 | router | GET `/api/translator/terms/hello` | `translator` is not a collection key → `config.endpoints` → terms route → isAdmin(ana) → 200 | — | S7 | — |
| 6 | admin | enqueue | `{basePath}{ENDPOINTS.enqueue.path}` = `/translator/enqueue` (README address, unchanged) → 200 | — | S11 | — |
| 7 | host cron | POST `/api/translator/run/posts/1` | README address unchanged → dt's run route → 200 | — | S1 "moving a route between built-ins changes no URL" | — |

Held. Round-3 finding 2 closed (URLs carry no built-in name).

**W2**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| a | plugin (config) | dispatch check | first segment `translator` = collection `translator` → `TranslatorConfigError` naming `basePath` | boot refused | S1 (GUARD) | — |
| b | plugin (config) | dispatch check | `/ext/translator` → first segment `ext` = collection `ext` → refuse naming `basePath` | refused | S1 (GUARD) | — |
| c | plugin (config) | dispatch check | `/globalsearch` starts with `globals` → refuse naming `basePath` (`handleEndpoints.js:118`: `/globalsearch/enqueue` → strip `/globals` → `search/enqueue` → never reaches `config.endpoints` as written) | refused | S1 (GUARD) | — |
| d1 | plugin (config) | dispatch check | the later plugin has not run yet: no `translator` collection seen → passes | routes registered, abilities true | S12 | — |
| d2 | payload-init | `onInit` | `payload.collections.translator` exists → `TranslatorConfigError` naming `basePath`; `index.js:446-458` logs and rethrows; `getPayload` sets `cached.promise = null` and rethrows | request 1 answers 500 | S12 (GUARD) | — |
| d3 | payload-init | request 2 | `cached` exists → `alreadyCachedSameConfig` → `disableOnInit = true` → `init` succeeds without `onInit` (`index.js:545-575`) | server runs; abilities true; every plugin route dispatched to collection `translator` → 404; `DELETE /cancel` reaches the collection's `delete /:id` with id `cancel` | **GUARD MISSED** (breaker B1): S12 "caught too" holds for one request | round-3 finding 1's dead end, after one 500 |

Broke at d3 (finding 1).

**W3**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | basePath | `normalizePath("")` → `""` | built-ins at `/enqueue`, `/run/:s/:i`, …; terms at `/terms/:term` | S1 | — |
| a | plugin (config) | dispatch | `/terms/:term` first segment `terms` = collection → refuse naming module `terms` | refused | S1/S2 (GUARD) | — |
| b | plugin (config) | dispatch | built-in `/document/:s/:i` first segment `document` = host collection → refuse naming `basePath` | refused; host sets a `basePath` or renames | S1 (GUARD) | — |
| c | plugin (config) | dispatch | `/globalsearch/…` → refuse naming module | refused | S2 (GUARD) | — |
| d | plugin (config, then onInit) | dispatch | config time: no `audit` collection → pass; onInit: `payload.collections.audit` → refuse naming module `audit` | refused on the first init only; as W2 d3 afterwards | S12 (GUARD MISSED) | — |
| e | plugin (config, then onInit) | dispatch | `payload-preferences` is added by Payload's sanitise → config pass; onInit refuses naming the module | as d | S12 (GUARD MISSED) | — |
| f | plugin (config) | dispatch | collection `jobs`: no registered route starts with `jobs` → boots. A later minor adding built-in `GET /jobs/:id` refuses this host after upgrade, naming `basePath` | boots now | D2 Consequences, Open question (whole set vs registered) | designed |
| g | router | GET `/api/access/check` | `access` is no collection → `config.endpoints`; Payload's root `GET /access` does not match `/access/check` (to the end) → module route | 200 | S7 | — |

Held.

**W4**

`match` and `parse` run against path-to-regexp 6.3.0 (installed): H1 token `rest`, default pattern `[^\/#\?]+?`, modifier `*`; H2 token `0`, pattern `.*`; H2' token `rest`, pattern `.*`; H7 pattern `[a-z_]+`. H2 accepts `/translator/enqueue` and `/translator/list-state/blog-posts`.

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 0a | plugin (dev, Node) | load matcher | `createRequire(import.meta.resolve("payload"))("path-to-regexp")` → `node_modules/path-to-regexp` 6.3.0 (run); `require.resolve("payload/package.json")` → `ERR_PACKAGE_PATH_NOT_EXPORTED` (run; payload's `exports` has no `./package.json`) | matcher loaded if anchored at the entry, refused if anchored at `package.json` | S8 "by construction" | startup refuses |
| 0b | plugin (production) | load matcher | `withPayload` externalises `payload` only when `NODE_ENV` is `development` (`withPayload.js:110-141`); in `next build` the plugin and Payload are bundled, so `import.meta.resolve` / `createRequire` run inside the bundle; whether they resolve, and whether the traced output contains `path-to-regexp` as a file, is **not known** | ? | **UNSTATED**: D2 says "if it cannot be resolved, startup refuses" | dev boots, production refuses every request |
| 1 | plugin (H1) | coverage | probe URLs of every GET plugin route accepted; no custom pattern → covers | GET routes unregistered; abilities false; warning | S8 (GUARD) | — |
| 2 | plugin (H2, H2') | coverage | probe accepted only through parameter with pattern `.*` → D2 rule: **partial** | all GET plugin routes registered; abilities true; warning "partial" | S8 decision text | — |
| 3 | admin + router (H2) | `ana` opens `blog-posts` | status cells call `GET /api/translator/list-state/blog-posts`; host endpoints precede the plugin's → H2's handler answers every GET under `/translator/` | status column and document panel shown; every GET answered by the host | **GUARD MISSED**: D2 Guarded-by lists `/translator/(.*)` as a covering boot test; the decision classes it partial | controls offered that the server's plugin route never serves |
| 4 | plugin (H7) | coverage | `[a-z_]+` custom pattern → partial | list-state registered; `posts` answered by host, `blog-posts` (rejected by `[a-z_]+`) by the plugin | S8 (GUARD, round-3 finding 3) | — |
| 5 | plugin (H8) | coverage | `match` throws "Unexpected MODIFIER" with Payload's own 6.3.0 → unclassified | kept; warning; the router throws on H8 too | S8 | — |

**W5**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | walk `{ b: new Bar() }`, `Object.create(null)` | prototype ≠ `Object.prototype` → refuse naming `b` / `o` | refused | S3 (GUARD) | — |
| 2 | plugin | walk `o.self = o` | `o` met again → refuse naming `self` | refused | S3 (GUARD) | — |
| 3 | plugin | walk `{ primary: shared, fallback: shared }` | `shared` met a second time, not on its own path. A walk that "tracks the objects it has visited" in one set refuses it as a cycle; React's Flight serialiser sends a repeated object as a reference and delivers it | boot refused for a valid value, or delivered, depending on whether "visited" means the ancestors or every object | **UNSTATED** (S3 "refuses what React would refuse") | the host's config refuses at startup for a value both the type and React accept |
| 4 | plugin | walk `{ k: Symbol("x") }`, `{ n: 10n }` | both are primitives (`typeof` is not `object`); a walk that "accepts only primitives" passes them; React refuses a non-registered symbol for a client component after the wrapper returned; a fingerprint built on `JSON.stringify` throws "Do not know how to serialize a BigInt", naming no component | error page for holders, or a boot error without a name | **UNSTATED**: "primitives" is wider than `SerializableValue`'s five | round-2 finding 3's error page, for JS hosts |
| 5 | plugin | fingerprint A `{ limit: NaN }` vs B `{ limit: null }` | distinct encodings → two entries | both render | S4 (GUARD, round-3 finding 5) | — |

**W6**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| a1 | route | POST without `?locale`, `fallback: false` | `sanitizeLocales({ locale: null })` → `locale: null`, `fallbackLocale: false` | `exportAudit` → `includes(null)` false → 403 | S7 | — |
| a2 | wrapper | build R passing `locale: null` to `createLocalReq` | `createLocalReq.js:70-71`: `localeCandidate = null || req?.locale || req?.query?.locale` → falsy → `req.locale = defaultLocale` = `"en"` | gate true → button shown, click 403 | **UNSTATED**: D4 "set explicitly" does not say the value must be assigned after `createLocalReq` returns; passed as the argument it is replaced | round-3 finding 6 comes back |
| a3 | wrapper | assign `R.locale = null` after | gate false → hidden; matches a1 | parity | S6 (GUARD) | — |
| b1 | route | POST without `?locale`, `fallback: true`, en has `fallbackLocale: "de"` | `sanitizeLocales`: `sanitizeFallbackLocale` runs with `locale: null` → no locale-specific entry → `fallbackLocale: "en"`; then `locale: "en"` | `strict` false; `req.fallbackLocale` `"en"` | S7 | — |
| b2 | wrapper | `createLocalReq` with locale `"en"` | `sanitizeFallbackLocale` with `locale: "en"` → `"de"` | panel `fallbackLocale` `"de"` vs route `"en"` | **MISMATCH** with S6 "same answer as at a route without `?locale`" | a gate or a hook reading `fallbackLocale` answers differently in the panel |

**W7**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | wrapper | slot X: memo miss for `isAdmin` | promise P; gate called with `{ ...R, context: {} }` | — | S6 | — |
| 2 | wrapper | 20 cells and slot Y | memo hit on `isAdmin` → await P | 1 gate call | S6 (GUARD); `TranslatorGate` args are `{ req, channel }` only, so no right enters the answer | — |
| 3 | gates (distinct functions) | each `create gate-log` with its copy | R1 and R2 each `context: {}`; each `afterChange` sees `logged` unset → 2 audit rows; each `initTransaction` on its own copy | 2 rows, 2 transactions | S6 (GUARD, round-3 finding 8) | — |
| 4 | gates | relationship population inside the transaction (`gate-log.user`, depth 2) | copies share `payloadDataLoader` built by `createLocalReq` over R; the batch function writes `req.transactionID = T1` on R (`collections/dataloader.js:59`) and calls `payload.find({ locale: "en", req: R })`, whose `createLocalReq` sets `R.locale = "en"`; related hooks run with `R.context` | R now holds `transactionID: T1` (committed, session gone) and `locale: "en"`; a copy taken later inherits both | **RACE** (breaker B2): S6 "my `req.context` is my own", W6 a3 parity | a later gate answers with `"en"` (shown, then 403) and its write runs outside any transaction |

Broke at step 4 (finding 2).

### Growth traces (round 4)

**G-a hand-written module: `audit`, then `terms`**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | new module | write it; a name outside the grammar or in the reserved set refuses | the reserved set (40 names, README) | no | flat |
| 2 | host-config | append to `modules` | the list | no | flat |
| 3 | its routes | relative to `/{name}`; overlap only within itself | own routes | no | flat |
| 4 | with `basePath: ""` | its name must not be a collection slug | the host's own collections | no | flat |

Class: registered (1 central point).

**G-c built-in route: `translator:review-queue` `POST /retry`, then internal `translator:glossary` `GET /glossary/terms`**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | names file + factory | new `translator:<x>`; first segment from the spare set | reserved set | no | flat |
| 2 | ENDPOINTS / Abilities / derive / admin consumer | add named ability | built-in endpoint names on both sides of S11 | yes, both sides | flat, 4 points |
| 3 | hosts with a non-empty `basePath` | nothing: `/retry` and `/glossary/terms` cannot meet `/{hostname}/…` (no host module may be named `retry` or `glossary`) | — | no | flat |
| 4 | hosts with `basePath: ""` and a collection `retry` / `glossary` | startup refuses after the upgrade, naming `basePath` | — | host-visible | flat (designed; README lists the set) |

Class: registered; Central switch carried.

**G-d built-in reorganisation: `/run/…` to `translator:jobs`, then fold `translator:field-translation` into `translator:document-translation`**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | names file, registry, the built-ins | move the route | — | internal | flat |
| 2 | public URL | `/translator/run/:s/:i` and `/translator/field` unchanged (no prefix for built-ins) | — | no | flat |
| 3 | right reference on the moved route | must be its own module's or `translator`'s (D2) | D3 rights belong to dt | internal | flat |
| 4 | hosts | a component whose `needs` names the folded `translator:field-translation` (D1: names are contract) | `needs` | host-visible on a fold, as round-3 GB3 | flat |

Class: registered for URLs (round 3: invasive). The `needs` cost of a fold is D1's accepted contract, unchanged.

---

## Round 3 — the third design pass (resolution: see the round 4 table above)

Source: `./2026-12-09-the-narrow-module-context.design.md`, third pass, narrowed to what it changed (the round-2 part of "Findings answered"). Interfaces checked against the installed Payload 3.90.1 (`utilities/handleEndpoints.js`, `utilities/createLocalReq.js`, `utilities/createPayloadRequest.js`, `utilities/addLocalesToRequest.js` (`sanitizeLocales`), `auth/executeAuthStrategies.js`, `auth/strategies/jwt.js`, `config/sanitize.js`, `collections/config/client.js`, `fields/config/client.js`, `@payloadcms/next/utilities/initReq.js`), the plugin's `settings.ts`, `normalizePath.ts`, `PluginConfigBuilder.ts`, `types/wire/endpoints.ts` and `README.md` ("HTTP routes"). path-to-regexp 6.3.0 `match` was run on every host path in V2; the `SerializableValue` cases in V4 were compiled with tsc.
Saved: `./2026-12-09-the-narrow-module-context.seam-trace.md` (rounds 1 and 2 kept below)
Model: 11 parts · 11 seams (3 global) · 8 shared values
Confirmed by: NOBODY. No new assumption was needed; the design's three round-2 open questions are answered in it. Assumed in this run, as the design assumes them: built-ins under `{basePath}/translator/<x>/`; the panel request carries the default locale.
Lenses: contract, security, concurrency, evolution, structure · stack packs: headless-cms
Runs: runtime + growth
Scenarios: 8 traced (V1-V8) · kinds skipped: cold (no new cold surface)
Growth axes: 3 traced (G-a, G-c, and G-d proposed) · G-b not re-traced (unchanged by the third pass)
Breaker: 8 runtime + 5 growth breaks returned · 6 admitted (B1 and GB5 into finding 1; B4 into finding 6; B2 into finding 7; B3 into finding 8; B7 into finding 5) · 7 dropped (listed below)

### The model (round 3)

Changed against round 2 are marked **(r3)**.

#### 1. Parts

| Part | Responsibility | Runs | Deployed by |
|---|---|---|---|
| host-config | `translatorPlugin({ access: { translate }, settings: { basePath }, modules, components })`; its own Payload `endpoints` (any path-to-regexp 6 syntax: `:x*`, `:x+`, `(.*)`, `:id(\\d+)`); its collections and globals; `localization` (Payload default `fallback: true`); optionally a custom task runner that supplies a transaction | config time | host |
| plugin | builds a frozen right table; **(r3)** refuses a hand-written module name that is not one lowercase segment `[a-z0-9][a-z0-9_-]*`, and `translator`; runs `setup` / `attach` on per-member contexts; **(r3)** serves a route at `{basePath}{prefix}{path}`, prefix `/{name}` for a hand-written module, `/translator/<x>` for built-in `translator:<x>` (`modulePathPrefix`, in `wire/`, imported by server and admin); refuses overlap between plugin routes (same method, same segment count, each pair equal or one a param); **(r3)** host coverage: for each plugin route and each earlier host endpoint of the same method, runs path-to-regexp `match(hostPath, { decode })` (pinned 6.3.0 = Payload 3.90.1's) on the plugin route's probe URL (params replaced by a fixed probe segment) → *covers*: plugin route not registered, absent from abilities, warning naming the host endpoint, the route and every component whose `needs` lists the module; else the plugin route's matcher on the host path read as a URL → *partial*: kept + warning; else a host path whose literal start is under `{basePath}/` → *unclassified*: kept + warning; `match` throwing → unclassified; then `registerEndpoints` (pushes after host endpoints), then admin providers with abilities from the registered set; **(r3)** walks each computed `props` at startup and refuses a value that is not serialisable data (JS hosts) | server, config + request time | plugin package |
| built-in registry | `WeakMap<TranslationModule, BuiltIn>`; frozen instances, own keys `name`, `rights`?, `setup` (throws "copied") | server, config | plugin package |
| built-in module | `translator:document-translation` (8 routes, incl. the README-public `/enqueue`, `/enqueue-list`, `/run/:collection_slug/:collection_id`), `translator:field-translation` (README-public `/field`), `translator:provenance` (internal, 2 routes) | server | plugin package |
| hand-written module | `{ name, rights?, setup?(ctx), beforeTranslation?, afterSave? }`, object or class | server | host / third party |
| built-in component | translate control, bulk dashboard, **(r3)** status column whose cell target renders nothing when `abilities.listState` is false | config + admin render | plugin package |
| hand-written component | `{ needs?, attach(ctx) }`; target file (server or client) | config + admin render | host |
| guarded wrapper | **(r3)** `serverProps { target, gate, props }`, `gate` = the resolved function from the right table at attach. Per admin request, React `cache()`: `executeAuthStrategies({ headers, payload })` → user (no `getAccessResults`); `createLocalReq({ user, headers, i18n })` with **no locale** → panel request R. Per gate call: a shallow copy of R. Gate answer memoised **as a promise** per request and right reference (key: `module` + separator + `right`). Renders target via `RenderServerComponent` + `importMap` only on yes; nothing on no user / no / throw (logged); navigation rethrown | server (RSC) | plugin package |
| payload-router | `/api/*`: strips `/api`; if path starts `/globals` → global dispatch; else if the first segment is a collection slug → that collection's endpoints only (no fallback); else `config.endpoints`; first endpoint with equal lowercase method and `match(path, { decode })` (non-strict, case-insensitive, to the end) | server, request | Payload |
| payload-admin | renders slots and cells; strips `admin.components` from client collection and field configs (`serverOnlyCollectionAdminProperties`, `serverOnlyFieldAdminProperties`); its own `initReq` already ran `executeAuthStrategies` + `getAccessResults` once per admin request | server + browser | Payload |
| run-chain | per attempt: beforeTranslation each → provider → save target locale (under drafts: a draft) → afterSave each → publishIfAsked. Throw: swallowed without `transactionID`, rethrown with one. Retries 4; then host `lifecycle` once per locale | worker / server | plugin package |

#### 2. Seams

| # | From → To | What crosses | Sync | Deploys | Global |
|---|---|---|---|---|---|
| S1 | host-config → plugin | `{ access: { translate }, settings: { basePath: string (normalised; "" allowed) }, modules, components }` | → | one | yes |
| S2 | plugin ↔ module (setup) | `ModuleContext { settings: { basePath }, collections, addRoute(ModuleRoute), rightCheck(ref) }`; **(r3)** `ModuleRoute.path` relative to the module's prefix; `name` grammar one lowercase segment | → | two | yes |
| S3 | plugin ↔ component (attach) | **(r3)** `addSlot({ slot, component: { path, exportName? }, right, props?(collection: { slug }) → { [key]: SerializableValue } })`, `SerializableValue = string \| number \| boolean \| null \| undefined \| readonly SerializableValue[] \| { readonly [key]: SerializableValue }`; `addColumn({ name, label?, cell, right })`; `needs` | → | two | yes |
| S4 | plugin → payload-admin (config) | slot entry `{ path: <wrapper>, serverProps: { target, gate, props } }`; dedup key slot + `path#export` + fingerprint = JSON with keys sorted at every level of (right reference, props); column `ui` field with Cell = wrapper; targets in `admin.dependencies` | config | two | yes |
| S5 | payload-admin ⇥ wrapper | slot: ServerProps + serverProps; cell: `{ payload, i18n, cellData, rowData, collectionSlug }` + serverProps | ⇥ | two | no |
| S6 | wrapper → host gate (panel) | **(r3)** a shallow copy of R per call: full user from `executeAuthStrategies` (jwt: `findByID` users, `overrideAccess: true`, `depth: auth.depth`), headers, i18n, `locale` = `localization.defaultLocale` (createLocalReq sets it whenever none is given), `searchParams` empty, `routeParams` {}, `payloadAPI: "local"` | → | two | no |
| S7 | payload-router → route wrapper → handler | real `PayloadRequest` (`locale` from `?locale` through `sanitizeLocales`: absent → `defaultLocale` only when `localization.fallback` is true, else `null`; `payloadAPI: "REST"`) → `Response` | → | two | no |
| S8 | host endpoints vs plugin routes | **(r3)** Payload's `match` per pair, probe URL, three classes (covers / partial / unclassified) as in table 1 | config | one | no |
| S9 | run-chain → hand-written module (hooks) | `BeforeTranslation { payload (own collection writes refused; no req), target, sourceData, moduleState }` → `{ moduleState? }`; `AfterSave { payload, target, moduleState = exactly what this module returned this attempt }`; hooks called on the original instance | ⇢ | two | no |
| S10 | plugin → built-in (registry) | internals by identity | → | one | no |
| S11 | plugin → admin abilities | abilities from routes that registered; `ENDPOINTS` entries carry their module; admin builds `{basePath}{modulePathPrefix(module)}{path}`; **(r3)** status column reads `abilities.listState` | config | one | no |

#### 3. State

| Value | Owner | Writers | Readers | Lives | Reader learns of change |
|---|---|---|---|---|---|
| right table | plugin | once at config | route wrapper, rightCheck, attach (resolves `gate` into serverProps) | memory, frozen | immutable |
| module-name namespace | plugin: `translator`, `translator:*`; host: the rest, one lowercase segment each | registry, host `modules` | prefix, moduleState key, right-table key, `needs` | memory | startup refusal |
| **(r3)** first path segment under `basePath` | `translator` → plugin; `<name>` → module `<name>`. With `basePath: ""` the same segment space is also read by Payload's router as collection slugs and `globals` | plugin (prefix rule) | payload-router | config | none |
| plugin route set | plugin | `addRoute`; overlap refuses | hostCoverage, registerEndpoints, abilities | memory → config | immutable |
| `config.endpoints` | Payload | host and earlier plugins, then this plugin (push), then Payload's auth root endpoints | router (first match) | config | immutable |
| panel request R | wrapper | `cache()` builder once per admin request | copied per gate call | request memory | — |
| gate promise memo | wrapper | first call per right reference | every slot and cell of that right | request memory | — |
| `moduleState[name]` | run-chain | module `name` | same module's afterSave (own object only) | attempt memory | fresh each attempt |

#### 4. Promises

| Seam | Provider guarantees | Consumer assumes | Each side knows about the other |
|---|---|---|---|
| S1/S2 | plugin: a route at `{basePath}/{name}{path}`; "the first segment under `basePath` is owned by exactly one module, and `translator` by the plugin alone, so a built-in route added in a minor cannot meet a host module's route"; "hand-written modules cannot meet each other, names are unique"; version story: the path grammar, the module-name grammar and `SerializableValue` widen additively; the plugin adds built-in routes under its own prefix | module: my route answers at `{basePath}/{name}{path}`; an additive upgrade keeps it | module knows `basePath`, its own name; a hand-written component spells `${basePath}/${name}/…` itself |
| S3/S4 | plugin: `props` that compile are serialisable for server and client targets; a JS host's non-serialisable value refuses at startup naming component, slot, key; identical spec → one entry, differing → two; "the props are serialisable data, so [the fingerprint] is total" | component: whatever compiles renders; two slots I wrote differently both render | — |
| S6 | wrapper: "one run of the auth strategies per admin request, no permission pass; the access functions Payload's admin already ran are not run again"; one gate call per right per request; each gate its own copy; JSDoc: "in the panel … the default locale, `payloadAPI: "local"` where a route has `"REST"`" | gate: same answer as at a route without params; my writes with `req` are my own | — |
| S7 | Payload: first match in the dispatched list | module: my route answers my path | — |
| S8 | plugin: a host endpoint whose matcher accepts the probe URL "comes first and answers every request to that route"; matcher = Payload's (version test in this repo) | admin: a control is offered only when the server can serve it | — |
| S9 | hook text (r3): saved locale is a draft until publishing, read with `draft: true`; under a transactional runner reads through `payload` do not see the save, writes are not part of the attempt and not rolled back; `moduleState` is exactly the module's own returned object; hooks called on the instance | module: what the text says | — |
| S11 | abilities true only when the route registered; status column reads `listState` | admin hides absent built-in controls | admin knows built-in endpoint names and the prefix rule |

#### 5. Growth axes

| Axis | Next | After |
|---|---|---|
| G-a hand-written module | `audit` (`GET /export`) | `glossary` (`GET /:term`, `POST /:term`) |
| G-b hand-written component | `ExportButton` slot + `AuditCell` column | a second slot with other props; a client target |
| G-c built-in route (plugin minor) | `translator:review-queue` with `POST /retry` | internal `translator:glossary` with `GET /terms` |
| G-d (proposed, r3) built-in reorganisation (plugin minor) | `POST /run/:collection_slug/:collection_id` moves from `translator:document-translation` to a new `translator:jobs` | `translator:field-translation` folded into `translator:document-translation` |

### Round 2 findings, rechecked against the third pass

| Finding | Decision named | Round 3 result | Where |
|---|---|---|---|
| 1 a host wildcard covers every plugin route unseen | D2: Payload's `match` per pair | **closed**. `/translator/:rest*`, `/translator/(.*)`, `/:tenant/:rest*`, `/Translator/:rest*` and `:rest+` accept every probe URL (run against 6.3.0): no route registers, abilities are all false, each is warned. Two build notes remain: a constrained host parameter (finding 3) and where the version guard runs (finding 4) | V2 steps 1, 5-7 |
| 2 one flat route space | D2: routes under the module's name; D1: name is one segment | **closed**. `POST /translator/glossary/:term` and `POST /translator/translator/document-translation/enqueue` differ in segment count and first segment; a new built-in under `/translator/translator/<x>/` cannot meet a host module. The prefix opens two new questions: a first segment Payload reads as a collection slug (finding 1) and public URLs tied to built-in boundaries (finding 2) | V1 steps 1-4; G-a row 3; G-c row 3 |
| 3 client target `props` unrestricted | D4: `SerializableValue` + startup walk | **closed at compile time**: function, `Date`, `Map`, symbol, class instances (even data-only) and interface-typed values fail to compile (checked with tsc). The JavaScript-host walk must test "plain object", not "no function" (finding 5) | V4 steps 1-3 |
| 4 `afterSave` under drafts and a transactional runner | D7 text | **closed**. `findByID({ draft: true })` returns the saved draft; the transactional case is stated | V8 a1-b2 |
| 5 `payload.auth` runs a permission pass; fingerprint not canonical | D4: `executeAuthStrategies`; sorted-key JSON | **closed for access functions**: jwt reads the user with `overrideAccess: true` and nothing calls `getAccessResults`. The budget sentence still miscounts (finding 7); sorted-key JSON is not total over `SerializableValue` (finding 5) | V5 steps 2-3; V4 step 4 |
| 6 shared cached request; answer memo | D4: copy per gate call; promise memo | **closed** for transactions: two gates writing concurrently each get their own `transactionID`, one call per right. Two notes remain: where the memo key comes from, and the shared `context` object (finding 8) | V6 steps 1-5; B3 |
| 7 `req.locale` differs | D4: no locale on the panel request | **closed when `localization.fallback` is true** (Payload's default). Open with `fallback: false`, and for a route called with `?locale` (finding 6) | V7 a1-b2; B4 |
| 8 `moduleState` and `this` | D7 text + test | **closed** | V8 b3 |
| 9 a covered route's control still offered | D2 consequence; status column reads `listState` | **closed for built-ins**: the status cells render nothing. The `ui` column and its header stay, empty (cosmetic). Hand-written targets still render, as the design accepts until defect 8 | V2 step 6 |
| 10 how the wrapper reaches the right table | D4: resolved `gate` in `serverProps` | **closed**. Payload strips `admin.components` from the client collection and field configs (`collections/config/client.js`, `fields/config/client.js`), so `gate` never reaches the browser; the spike's check is confirmed from the code | V6 step 6 |

### Your worry

There was no worry text. The caller's list was walked as V1-V8 and G-a, G-c, G-d:

- **Held:** routes under the module's name (V1); one-segment names (V1 step 1); coverage by Payload's matcher for `/translator/:rest*` and the other wildcards (V2 steps 1-2, 4); `SerializableValue` at compile time (V4 step 1); the sign-in check without a permission pass (V5 step 2); one request copy per check and one check per right (V6 steps 1-4); the status column's cells (V2 step 6); the `afterSave` text (V8).
- **Broke:** a first segment Payload reads as a collection or global (finding 1); public URLs bound to built-in boundaries (finding 2); seven build-time notes (findings 3-9).

### Findings

Ordered: user dead end · cost of a future change · build-time notes.

#### 1. unstated — a route's first segment can be one Payload's router reads as a collection slug or `/globals`; the route registers, abilities say it is there, and every request answers 404

Seam: plugin → payload-router (S1, S2, S7, S8) · Scenario: V3, steps 1-4; breaker B1, GB5

At that step:
- `basePath: ""` is accepted: `normalizePath("")` returns `""` (`settings.ts:112`). Module `glossary` is served at `/glossary/:term`. The host has a collection `glossary`.
- `handleEndpoints.js:128-143`: when the first segment is a collection slug, only that collection's endpoints are read, with no fallback to `config.endpoints`. `GET /api/glossary/hello` reaches the collection's `GET /:id` and answers 404.
- A path starting with the string `/globals` goes to global dispatch (`:118`, a string-prefix test), so modules `globals` and `globalsearch` are unreachable too.
- B1: the same happens with the default `basePath: "/translator"` when the host has a collection with slug `translator`, and with `basePath: "/ext/translator"` beside a collection `ext`. Then all 14 routes are dead, every built-in control is shown, and every click answers 404.
- The coverage check reads `config.endpoints` only, so nothing is warned.

Guarantee (D2): "the first segment under `basePath` is therefore owned by exactly one module". It holds inside `config.endpoints`, but Payload dispatches on collection and global slugs before it reads that list.

Consequence: controls shown, every request 404, no startup line. With `basePath: ""` this grows with the host: adding a collection named like a module (an `audit` collection beside the `audit` module is likely) breaks that module silently.

Decision needed: which startup refusal covers this. Options: refuse a `basePath` whose first segment is a collection or global slug or starts with `globals`, and refuse `basePath: ""` (one check, at boot); or keep `""` allowed and refuse a module name equal to a collection or global slug or starting with `globals`. The `translator`-slug case predates this design; the empty-`basePath` case is new, because module names are now path segments. Who answers: /sp-architect, reopens D2 (and D6, which owns `basePath`).

#### 2. growth — the four public HTTP routes now name the built-in that owns them, so moving a route between built-ins changes a published URL

Axis: G-d (proposed), rows 3-4; breaker GB3

Counts:
- The README lists `/enqueue`, `/enqueue-list`, `/run/:collection_slug/:collection_id` and `/field` as public, and tells serverless hosts to call `POST {basePath}/run/...` from their own cron.
- After the third pass they are `/translator/translator/document-translation/{enqueue,enqueue-list,run/…}` and `/translator/translator/field-translation/field`.
- Moving `/run` into a new `translator:jobs`, or folding `field-translation` into `document-translation`, changes one public URL per moved route. A host cron then gets 404. Before this design the public paths did not name a built-in.
- GB3: a fold also changes `needs` and right references naming the folded module. D1 already makes those names contract, so the module boundary was partly public already. The prefix adds the URLs.

Consequence: every later split or merge of built-ins is a major for each public route it moves. The version story ("the plugin adds built-in routes under its own prefix") covers additions only.

Decision needed: the owner's open assumption "built-ins are served under `{basePath}/translator/<x>/`" now has this cost attached. Options: confirm it and add to the version story that moving a public route between built-ins is a major; or serve every built-in under one reserved prefix `/translator/` (the overlap refusal between built-ins already keeps them apart), which keeps the URLs independent of module boundaries. Who answers: the owner through /sp-architect, reopens D2 (its assumed prefix).

#### 3. guard-gap (build-time note) — "covers" is judged on one probe value, and a host parameter with a pattern can accept the probe without accepting every value

Seam: S8 · Scenario: V2, steps 5-6

At that step: host H7 `get /translator/translator/document-translation/list-state/:slug([a-z_]+)`. The probe `__probe__` matches `[a-z_]+`, so the route is classed "covers". The plugin route is not registered, and `abilities.listState` is false. `blog-posts` contains `-`, so the host does not answer it and nobody does: 404.

Consequence: the warning says the host covers a route it only partly answers. Built-in controls vanish for every collection. A hand-written target fetching `blog-posts` gets 404.

Decision needed: none. Build note: a host path with a custom parameter pattern is classed partial, never covering (or the probe is run with several values, including one with `-`, digits and `.`). Add a boot test with H7.

#### 4. guard-gap (build-time note) — the "same path-to-regexp as Payload" guard runs in this repository, not in the host

Seam: S8 · Scenario: V2, step 7; breaker GB5

At that step:
- The test compares the plugin's pin with `payload/package.json` in this repo.
- The peer range is `payload: ^3.76.0` (`package.json:93`).
- A host on a Payload that moves path-to-regexp gets the plugin's 6.3.0 matcher. In 6.3.0, `/translator/*rest` (version 8 syntax) throws "Unexpected MODIFIER", so the check classes it "unclassified" and keeps every route. A version 8 router would let that host endpoint answer every control.

Consequence: none while Payload 3.x stays on 6.3.0. A Payload upgrade that moves path-to-regexp would bring round-2 finding 1 back, with an "unclassified" warning instead of a "covers" one.

Decision needed: none. Build note: load `path-to-regexp` through Payload's own resolution (`createRequire` from `payload`'s location), so the matcher is Payload's by construction and no pin exists. Or compare the two versions at boot and warn.

#### 5. unstated (build-time note) — the JavaScript-host walk must test "plain object", and sorted-key JSON is not a total fingerprint of `SerializableValue`

Seam: S3, S4 · Scenario: V4, steps 2-4; breaker B7

At that step:
- `{ b: new Bar() }` (a class without methods) and `{ o: Object.create(null) }` contain no function. A walk that looks for functions, symbols, `Date` and `Map` passes them. React refuses both for a client component, after the wrapper has returned. That is round-2 finding 3's error page, for JavaScript hosts.
- A self-referencing value typed `any` compiles. The walk then overflows the stack, or `JSON.stringify` throws, and the message names no component.
- `{ limit: NaN }` and `{ limit: null }` give the same JSON, and so do `Infinity`, `-0`, and `[undefined]` against `[null]`. Two different slots collapse into one, though D4 says "this is total".

Decision needed: none. Build notes:
- The walk accepts only primitives, arrays, and objects whose prototype is exactly `Object.prototype`.
- It tracks objects it has already visited and refuses a cycle, naming the component, the slot and the key.
- The fingerprint encodes non-finite numbers, `-0` and `undefined` distinctly, or refuses them.
- Correct D4's "total" sentence.

#### 6. mismatch (build-time note) — the panel locale equals a route's only when `localization.fallback` is true and the route has no `?locale`

Seam: S6 against S7 · Scenario: V7, steps b1-b2; breaker B4

At that step:
- `createLocalReq` sets `defaultLocale` whenever no locale is given (`createLocalReq.js:70-71`).
- At a route, `sanitizeLocales` turns a missing locale into `defaultLocale` only when `fallback` is true. With `fallback: false`, `req.locale` is `null`.
- Gate `req.user.locales.includes(req.locale)` with `ed.locales = ["en"]`: the button is shown, and every click answers 403.
- B4: a control that calls its route with `?locale=de` gets `de` at the route and `en` in the panel, so it is hidden from `ed` with `["de"]` and shown-then-403 for `["en"]`.

Decision needed: none for the shape. Build notes:
- The panel request takes the locale exactly as a route without `?locale` would: `null` when `fallback` is false.
- The JSDoc says the parity holds for routes called without `?locale`, so a module's control should not send one when its gate reads `req.locale`.
- The parity test covers `fallback: false`.

#### 7. mismatch (build-time note) — "one run of the auth strategies per admin request" is two runs; a strategy with side effects runs twice

Seam: S6 · Scenario: V5, step 3; breaker B2

At that step:
- Payload's `initReq` already ran `executeAuthStrategies` for the request. The wrapper's builder runs it again, so the users collection's `afterRead` hooks and the `auth.depth` population run twice.
- `initReq` is not exported from `@payloadcms/next`, so the wrapper cannot reuse its result.
- B2: a custom strategy that rotates single-use refresh tokens sees the same token twice, may revoke the session, and the slot renders nothing.

Decision needed: none. Build notes:
- Correct the budget sentence and the count test to "one run by the wrapper, beside Payload's own".
- The `TranslatorGate`/README text says a host auth strategy runs once more per admin page that holds a guarded target, so it must be safe to repeat.
- The wrapper calls it with `canSetHeaders: false`.

#### 8. unstated (build-time note) — the memo key needs the right reference, which `serverProps` no longer carries; and a shallow copy still shares `req.context`

Seam: S4, S6 · Scenario: V6, step 5; breaker B3

At that step:
- D4 puts `{ target, gate, props }` into `serverProps` and keys the memo by "`module` and `right` joined", but the reference is not in the props.
- B3: copies R1 and R2 share `context`, so a `gate-log` `afterChange` hook guarded by `context.logged` writes one audit row for two gate writes.

Decision needed: none. Build notes:
- Key the memo by the `gate` function itself. Two rights sharing `isAdmin` then make one call, which is correct. Alternatively, add the reference to `serverProps`.
- Give each copy a fresh `context: {}`.

#### 9. unstated (build-time note) — the version story's "the module-name grammar and the path grammar widen additively" holds only for widenings that keep the reasons the overlap rule is exact

Seam: S2 (table 4) · Scenario: V1, steps 1-3

At that step:
- "Hand-written modules cannot meet each other, because names are unique", and the overlap rule compares segments for equality. Both rely on names and literals being lowercase and on names having no `/`.
- If the grammar is widened to uppercase, `Audit` and `audit` become distinct names but one Payload route, because `match` is case-insensitive. Nothing refuses it.
- If it is widened to `/`, module `a` with `/b/x` and module `a/b` with `/x` become one URL.

Decision needed: none now. Build note: the D1 and D2 version-story sentences name the widenings that are allowed: no uppercase and no `/` in names; uppercase or modifiers in paths only together with an overlap rule that uses `match`.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why — smell or step |
|---|---|---|---|---|---|---|
| G-a hand-written module | `audit`, then `glossary` | 2 → 2; plugin 0 | none | 1 (`modules`) | registered (round-2 growth on routes gone) | G-a row 3 |
| G-c built-in route | `translator:review-queue`, then `translator:glossary` | 3 → 3 inside the plugin; hosts 0 | Abilities on both sides of S11 | 4 across S11 | registered (round 2: entangled) | Central switch, carried |
| G-d built-in reorganisation (proposed) | `/run` to `translator:jobs`, then fold `field-translation` | 2 → 2 inside the plugin + each host calling a moved public route | the public HTTP URL, host-visible | — | invasive for public routes | finding 2 |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Central switch | built-in endpoint names in `ENDPOINTS` (server) and `Abilities` (admin) | 1 list on both sides of S11 | both sides of a seam | G-c's 4 points (carried from rounds 1-2; the status column now reads it, so nothing sits outside it) |

### Seams that held

| Seam | Scenarios | Result |
|---|---|---|
| S2 name grammar and prefix | V1 | `Audit`, `acme/audit` refuse; `glossary`'s `/:term` boots beside the built-ins |
| S8 wildcards | V2 steps 1-2, 4, 7 | every wildcard form covers every route; partial and unclassified warn |
| S3 compile time | V4 step 1 | every non-plain value fails to compile |
| S6 principal, copies, memo | V5 step 2, V6 steps 1-4 | no permission pass; two concurrent writing gates both succeed; one call per right |
| S4 client config | V6 step 6 | `admin.components` stripped; `gate` stays on the server |
| S9 text | V8 | drafts, transactional reads and writes, `moduleState`, `this` |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| B5 a component builds its URL from the host's un-normalised `basePath` | design, `ComponentContext.settings.basePath` (the normalised value crosses S3; the model's S3 row omitted it). A component that ignores it and hard-codes its own string is outside the contract |
| B6 a module `access` with route `GET /` shadows Payload's `/access` under `basePath: ""` | design D2 path grammar `/seg(/seg)*`: a module path has at least one segment, so a module route is at least `/access/<seg>` and never equals `/access` |
| B7 second case: two slots whose props compute equal for one collection collapse | design D4: "Identical: one entry"; the two specs are identical for that collection, and render the same |
| B8 audit rows say "translated" while the transactional attempt failed for good | design hook text: writes "are not part of the attempt and are not rolled back"; record "saved in this attempt"; the final outcome reaches `lifecycle` (D7, no outcome hook in 1.0, decided) |
| GB1 two vendor packages both named `audit` | hook text: "prefix a package's modules with the package name (`acme-audit`)"; a duplicate refuses at boot (round-1 drop B3) |
| GB2 each component spells the prefix | `basePath` crosses S3 (`settings.basePath`), so a `basePath` change edits no component; spelling the own module's name is the same knowledge as `needs` and the right reference, flat per addition |
| GB4 a column name against managed-collection fields | design Vector gates (c): a column name clash refuses (round-2 drop) |

### Open questions

1. Is the "path starts `/globals`" rule meant to be guarded at all? Depends on: finding 1 · assumed: yes, as part of the same startup refusal.
2. Do built-in controls send `?locale` to their routes? Depends on: finding 6 · assumed: no (the design says no built-in gate reads the locale today).

### Not knowable from the model

- Whether React refuses a null-prototype object in the Payload/Next version used. How to settle it: the step 2 spike, with a client target given `Object.create(null)`.
- Carried from round 2: whether React `cache()` memoises inside Payload's list re-render server function. How to settle it: the step 2 spike, counting the wrapper's `executeAuthStrategies` calls on a page change.

### Traces (round 3)

#### Scenarios

| # | Name | Kind | Start | Trigger |
|---|---|---|---|---|
| V1 | Module prefixes on boot and on request | path | basePath `/translator`; modules `[documentTranslation({ access }), fieldTranslation(), audit { name: "audit", rights: { exportAudit: isAdmin }, routes GET /export }, glossary { name: "glossary", rights: { translate: isAdmin, edit: isAdmin }, routes GET /:term, POST /:term }]`; host lists a module named `Audit` in a second config, and `acme/audit` in a third | boot; `ana` GET `/api/translator/glossary/hello`; admin POST to enqueue |
| V2 | Host endpoints over plugin routes, classified by Payload's `match` | edge | same plugins; host endpoints, one config each: H1 `get /translator/:rest*`; H2 `get /translator/(.*)`; H3 `get /:tenant/:rest*`; H4 `get /Translator/:rest*`; H5 `get /translator/translator/document-translation/list-state/posts` (literal); H6 `get /translator/glossary/:id(\\d+)`; H7 `get /translator/translator/document-translation/list-state/:slug([a-z_]+)`; H8 `get /translator/*rest` (path-to-regexp 8 syntax). Probe segment `__probe__`. Managed collections `posts`, `blog-posts` | boot; `ana` opens `/admin/collections/blog-posts` |
| V3 | `basePath: ""` and a module named like a collection | edge | `settings.basePath: ""` (normalises to `""`); host collection `glossary`; module `glossary` with `GET /:term`; a second host with a module named `globals` | boot; GET `/api/glossary/hello` |
| V4 | Serialisable `props`, compile time and JS host | edge | TS host: `props: () => ({ onExport: () => {} })`, `({ d: new Date() })`, `({ i })` with `i: interface I`, `({ b: new Bar() })` (data-only class). JS host: `props: () => ({ b: new Bar() })`, `({ o: Object.create(null) })`, slot A `{ limit: NaN }` and slot B `{ limit: null }`, same target and right | compile; boot; `ana` opens posts list |
| V5 | Panel principal without a permission pass | actor | users collection with `auth.depth: 1`, an `afterRead` hook `logRead`; jwt cookie for `ana`; one admin list page with slot X | `ana` opens `/admin/collections/posts` |
| V6 | Two rights, one slot and 20 cells, gates that write | interleave | slot X (right `{audit, exportAudit}`) + column cells ×20 (same right) + slot Y (`{glossary, edit}`); both gates call `req.payload.create({ collection: "gate-log", req })` and resolve after 50 ms | one admin render |
| V7 | Locale parity | actor | localization `{ locales: [en, de], defaultLocale: en }`; (a) `fallback` unset (→ true); (b) `fallback: false`; gate `exportAudit = ({ req }) => req.user.locales.includes(req.locale)`, `ed.locales = ["en"]` | `ed` opens posts list (admin content locale `de`); POST `/api/translator/audit/export` without `?locale` |
| V8 | afterSave text under drafts and a transactional runner | failure | `posts` with drafts; posts/1 `de` published "Über uns"; run translates to "Über unser Team"; module `audit.afterSave` reads `findByID({ id: 1, locale: "de", draft: true })`; (b) custom runner with transaction T1, `glossary.afterSave` throws every attempt | run |

Kinds skipped: cold (no new cold surface: targets reach the import map through `admin.dependencies`, unchanged).

**V1**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | name grammar | `audit`, `glossary` pass; `Audit` and `acme/audit` refuse (TranslatorConfigError) | — | S2 name grammar (GUARD) | — |
| 2 | plugin | prefixes | audit → `/translator/audit/export`; glossary → `/translator/glossary/:term` (GET, POST); dt → `/translator/translator/document-translation/enqueue` … ; ft → `/translator/translator/field-translation/field` | 11 built-in + 3 module routes | S2 prefix | — |
| 3 | plugin | overlap | glossary `POST /translator/glossary/:term` vs dt `POST /translator/translator/document-translation/enqueue`: 3 segments vs 4 → no overlap. Round-2 G-a row 4 refusal gone | all register | S2 overlap | — |
| 4 | router | GET `/api/translator/glossary/hello` | first segment `translator` is no collection slug → `config.endpoints`; first match glossary `GET /translator/glossary/:term` → wrapper → isAdmin(ana) → 200 | — | S7 | — |
| 5 | admin | enqueue | `{basePath}{modulePathPrefix("translator:document-translation")}/enqueue` = `/translator/translator/document-translation/enqueue` | 200 | S11 | — |

Held. Finding 2 (round 2) closed.

**V2**

`match` run against path-to-regexp 6.3.0 (installed): H1, H2, H3, H4 and `/translator/:rest+` accept every probe URL (`…/enqueue`, `…/list-state/__probe__`, `…/stale/__probe__/__probe__`, `/translator/audit/export`, `/translator/glossary/__probe__`). H8 throws "Unexpected MODIFIER at 12".

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin (H1–H4) | coverage | every plugin route: covers | none registered; abilities all false; warning per route naming the components that need each module | S8 GUARD | — |
| 2 | plugin (H5) | coverage | probe `…/list-state/__probe__` not accepted by the literal; plugin matcher accepts H5 read as URL → partial | list-state kept; warning; abilities true | S8 | — |
| 3 | admin (H5) | `/admin/collections/posts` | status cells fetch `…/list-state/posts` → host's endpoint answers (first) | posts column shows host data; `blog-posts` shows plugin data | S8 partial (interim, defect 8) | — |
| 4 | plugin (H6) | coverage | probe `/translator/glossary/__probe__` not accepted by `:id(\\d+)`; plugin `:term` matcher accepts `/translator/glossary/:id(\\d+)` → partial | glossary GET kept; warning; numeric terms answered by host | S8 | — |
| 5 | plugin (H7) | coverage | probe `__probe__` matches `[a-z_]+` → **covers** | list-state not registered; `abilities.listState` false; warning "covers" | S8 guarantee "answers every request to that route" | — |
| 6 | admin (H7) | `ana` opens `blog-posts` | status column: wrapper gate yes → target reads `listState` false → renders nothing in every row, for `posts` and `blog-posts`; the column header stays (the `ui` field is added regardless). A hand-written target fetching `…/list-state/blog-posts` gets Payload's 404 (`[a-z_]+` rejects `-`, no plugin route) | **GUARD MISSED** in meaning: the host answers `posts`, nobody answers `blog-posts` | S8: probe stands for "every value" | warning says "covers" |
| 7 | plugin (H8) | coverage | `match` throws → caught → unclassified (literal start `/translator/` under basePath) | all plugin routes kept; warning | S8 | under Payload 3.90.1 the router's own `match` throws on H8 at request time too; harmless while both sides use 6.3.0 |

**V3**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | basePath | `normalizePath("")` → `""`; no refusal | glossary route at `/glossary/:term` | S1 | — |
| 2 | plugin | coverage | `config.endpoints` holds no `/glossary/...` endpoint; collections are not endpoints | registered; no warning | S8 | — |
| 3 | router | GET `/api/glossary/hello` | first segment `glossary` is a collection slug → that collection's endpoints only; `GET /:id` → findByID `hello` → 404 (or 400 on a numeric id type); root `config.endpoints` never read | module route unreachable; no log line | **UNSTATED**: table 3 "first segment owned by exactly one module" does not hold when `basePath` is `""` | admin/component sees 404 |
| 4 | router (module `globals`) | GET `/api/globals/x` | `/globals` stripped → global dispatch for slug `x` → 404 | unreachable | same | — |

**V4**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | compiler | TS host props | function, `Date`, interface-typed `i`, data-only class `Bar`, `Map`, `Symbol`, array of class instances: all errors; type alias object, `NaN`, `undefined`: compile (checked with tsc 5) | — | S3 GUARD | — |
| 2 | plugin (JS) | startup walk | `{ b: new Bar() }`: no function inside. `{ o: Object.create(null) }`: no function inside | if the walk tests "function / symbol / Date / Map" only: both pass | S3 "refuses a value that is not serialisable data" (the design names function, class instance with methods, Date, Map, symbol) | — |
| 3 | wrapper | client target | React Flight refuses class instances and null-prototype objects passed to a client component ("Only plain objects … Classes or null prototypes are not supported"), after the wrapper returned | error page for holders | **UNSTATED**: what the walk tests for "plain" | finding 3's dead end, for JS hosts |
| 4 | plugin | dedup A `{ limit: NaN }` vs B `{ limit: null }` | sorted-key JSON: both `{"limit":null}` | one entry; B's slot silently dropped though its target would receive `null` and A's `NaN` | S4 "fingerprint is total" | also `Infinity`, `-0`, `[undefined]` vs `[null]` |

Held for compile-time; JS-host walk and fingerprint are build notes.

**V5**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | payload-admin | `initReq` | `executeAuthStrategies` (jwt → `findByID users/ana`, `overrideAccess: true`, depth 1, `logRead` runs) + `getAccessResults` (every access function once) | Payload's req | — | — |
| 2 | wrapper | `cache()` builder | `executeAuthStrategies({ headers, payload })` again: jwt verify, `findByID users/ana` (`overrideAccess: true` → no collection access functions; `logRead` runs a 2nd time; depth-1 relations populated a 2nd time); no `getAccessResults` | R | S6 (GUARD for finding 5) | auth throws → nothing rendered, logged |
| 3 | count | per admin request | host access functions: 1 (Payload's) — finding 5 closed; auth strategies: 2 (Payload's + wrapper's); users `afterRead` hooks: 2 | — | S6 "one run of the auth strategies per admin request" | count test reads "once" against "two" |

Finding 5 closed for access functions; the budget sentence is still off by Payload's own run.

**V6**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | wrapper (slot X) | memo miss for `audit` + sep + `exportAudit` | stores promise P_X; gate called with copy R1 | — | S6 | — |
| 2 | wrapper (cells ×20) | memo hit | await P_X; 0 extra calls | — | S6 promise memo (GUARD finding 6) | — |
| 3 | wrapper (slot Y) | memo miss `glossary`+sep+`edit` | P_Y with copy R2 | — | S6 | — |
| 4 | gates | `create gate-log` with R1 / R2 | `initTransaction(R1)` sets `R1.transactionID`; R2 independent; both commit | 2 gate calls, 2 rows | copy per call (GUARD finding 6) | — |
| 5 | wrapper | where `exportAudit` key comes from | serverProps are `{ target, gate, props }`; the reference `{ audit, exportAudit }` is not in them | key must be derived from something present | **UNSTATED**: D4 keys the memo by `module` and `right`, but hands the wrapper only `gate` | if keyed by `gate` identity: two rights sharing `isAdmin` make one call (correct, cheaper); if the reference is added to serverProps: as designed |
| 6 | payload-admin | client config | `admin.components` stripped from collection and field client configs (`collections/config/client.js`, `fields/config/client.js`) | `gate` never reaches the browser | finding 10 (GUARD) | — |

Held; step 5 is a build note.

**V7**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| a1 | wrapper | R | `createLocalReq` without locale → `req.locale = "en"` | gate: `["en"].includes("en")` → true | S6 | — |
| a2 | route | POST without `?locale` | `sanitizeLocales({ locale: null })` with `fallback: true` → `"en"` | true → 200 | S7 | parity holds (finding 7 closed) |
| b1 | wrapper | R | `createLocalReq` sets `defaultLocale` regardless of `fallback` → `"en"` | true, button shown | S6 | — |
| b2 | route | POST without `?locale`, `fallback: false` | `sanitizeLocales` leaves `null` → `req.locale = null` | `includes(null)` → false → 403 | **MISMATCH**: S6 JSDoc "the default locale" = what a route gets only when `fallback` is true | `ed` sees a button that always answers 403 |

**V8**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| a1 | run-chain (default runner) | save `de` as draft "Über unser Team" | — | main doc `de` still "Über uns"; latest version draft | — | — |
| a2 | audit.afterSave | `findByID({ draft: true })` | "Über unser Team" | audit row correct | S9 text (GUARD finding 4) | — |
| a3 | publishIfAsked | publishes | — | consistent | — | — |
| b1 | transactional runner | save inside T1; `audit.afterSave` read (no req) | committed "Über uns" — the text says so | audit records what the text told it it could know | S9 text | — |
| b2 | glossary throws ×4 → T1 rolled back each time; `onFailed` | audit row (outside T1) stays; text: "not rolled back with it" | consistent with the text | S9 | — |
| b3 | AuditTrail class, two runs | `moduleState` own object; `this` = instance | 12 / 3 | S9 (GUARD finding 8) | — |

Held: finding 4 and 8 closed by text and the D7 tests.

### Growth traces (round 3)

**G-a hand-written module: audit, then glossary**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | new module | write it, name one lowercase segment | — | no | flat |
| 2 | host-config | append to `modules` | the list | no | flat |
| 3 | its routes | relative to `/{name}`; overlap only within itself | own routes | no | flat (round-2 row 4 gone) |
| 4 | its component (if any) | spells `${basePath}/${name}/…` | the prefix rule | no | flat |

Class: registered (1 central point).

**G-c built-in route: `translator:review-queue` `POST /retry`, then internal `translator:glossary` `GET /terms`**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | names file + factory | new `translator:<x>` | — | no | flat |
| 2 | ENDPOINTS (with module) / Abilities / derive / admin consumer | add named ability | built-in endpoint names on both sides of S11 | yes, both sides | flat, 4 points |
| 3 | hosts | nothing: `/translator/translator/review-queue/retry` and `/translator/translator/glossary/terms` cannot meet `/translator/<hostname>/…` | — | no | flat (round-2 rows 4-5 gone) |
| 4 | hosts with a wildcard under `/translator/` | one more "covers" warning; the new control hidden | — | no | flat |

Class: registered; Central switch carried (4 points across S11).

**G-d (proposed) built-in reorganisation: `/run/...` moves to a new `translator:jobs`, then `translator:field-translation` folds into `translator:document-translation`**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | names file, registry, the two built-ins | move the route | — | internal | flat |
| 2 | ENDPOINTS entry | module field | — | internal | flat |
| 3 | public URL | `/translator/translator/document-translation/run/:s/:i` → `/translator/translator/jobs/run/:s/:i`; `/translator/translator/field-translation/field` → `/translator/translator/document-translation/field` | the README lists `/run/…` and `/field` as public HTTP routes | **yes**: a host's cron calling `/run/…` (README: "call `POST {basePath}/run/:collection_slug/:collection_id`") gets 404 | each internal split or merge of built-ins changes every public route it moves |
| 4 | README, DEPRECATIONS, hosts | a breaking line per moved public route | — | host-visible | grows with the public routes moved |

Class: invasive for public routes (a seam contract changes on both sides for an internal refactor); before this design the public paths did not name their built-in.

### Next

`/sp-architect` on this slug: reopens D2 for findings 1 and 2 (finding 1 also touches D6's `basePath`; finding 2 is the owner's open assumption about the built-in prefix). Findings 3-9 are build-time notes for build steps 1-2 and the D1/D2/D4 text.

---

## Round 2 — the second design pass (resolution: see the round 3 table above)

Source: `./2026-12-09-the-narrow-module-context.design.md`, second pass (interfaces checked against `runChain.ts`, `swallowOrThrow.ts`, `payloadForModules.ts`, `translateDocument.ts`, `types/wire/endpoints.ts`, and the installed Payload 3.90.1: `auth/operations/auth.js`, `auth/operations/local/auth.js`, `utilities/createLocalReq.js`, `utilities/initTransaction.js`, `utilities/handleEndpoints.js`, `@payloadcms/next/utilities/initReq.js`, `@payloadcms/ui/.../renderCell.js`; path-to-regexp `match` was run on the host wildcard paths)
Saved: `./2026-12-09-the-narrow-module-context.seam-trace.md` (round 1 kept below, with its resolution)
Model: 11 parts · 11 seams (3 global) · 10 shared values
Confirmed by: NOBODY. No new assumptions were needed: the design answered A1-A5 and Q6. Three cells still depend on the build, listed under Open questions.
Lenses: contract, security, concurrency, evolution, structure · stack packs: headless-cms
Runs: runtime + growth
Scenarios: 8 traced (U1-U8) · kinds skipped: cold. The only cold surface is a target missing from the import map, which the design covers with `admin.dependencies`.
Growth axes: 3 traced (G-a, G-b, G-c) · 0 cut
Breaker: 9 runtime + 4 growth breaks returned · 6 admitted (folded into findings 3, 4, 5, 7, 8, 9) · 7 dropped (listed below)

### The model (round 2)

#### 1. Parts

| Part | Responsibility | Runs | Deployed by |
|---|---|---|---|
| host-config | `translatorPlugin({ access: { translate }, modules, components })`, its own Payload `endpoints` (any path-to-regexp v6 syntax, incl. `:x*`, `(.*)`), optionally a custom task runner that supplies a transaction | config time | host |
| plugin | builds a frozen right table `{ translator: { translate }, <moduleName>: own keys of module.rights }`; refuses names in the `translator` / `translator:*` space unless the instance is in its built-in registry; runs each module's `setup` and each component's `attach` on a fresh per-member context; validates; buffers; writes the Payload config once in `applyTo` (`registerEndpoints` first, then admin providers). Route wrapper at request time: 401 without user → gate of `{ module, right }` via `holdsCapability` (throw → 403) → `withErrorHandler(handler)` | server, config + request time | plugin package |
| built-in registry | `WeakMap<TranslationModule, BuiltIn>` written only by `registerBuiltIn` (freezes the module object, which has own keys exactly `name`, `rights`?, `setup` — that `setup` always throws "copied"). Registered instances get the registry's setup with internals and an internal chain member | server, config time | plugin package |
| built-in module | `translator:document-translation` (rights translateInBulk/publish/manageJobs from required `documentTranslation({ access })`), `translator:field-translation`, `translator:provenance` (internal, prepended) | server | plugin package |
| hand-written module | `{ name, rights?, setup?(ctx), beforeTranslation?, afterSave? }`, object or class | server | host / third-party package |
| built-in component | translate control (slot beforeDocumentControls, right `{translator, translate}`, needs dt), bulk dashboard (slot beforeListTable, right `{translator:document-translation, translateInBulk}`), status column (`addColumn`, right `{translator, translate}`; cell fetches `GET {basePath}/list-state/:collection_slug`) | config + admin render | plugin package |
| hand-written component | `{ needs?, attach(ctx) }`; its target file (server or client component) | config + admin render | host |
| guarded wrapper | plugin's server component placed in each slot and in each column `Cell`, `serverProps { target, right, props }`; per admin request builds ONE panel request with React `cache()`: `payload.auth({ headers })` → user, then `createLocalReq({ user, headers, i18n, locale })`; channel from `user._strategy`; gate answer memoised per request and right reference; renders the target via `RenderServerComponent` + `payload.importMap` only on "yes"; no user / no / throw (logged) → renders nothing; navigation signal rethrown. Server target gets Payload props + host props; client target gets host props (+ `cellData`, `rowData` in a cell) | server (RSC), admin render | plugin package |
| payload-router | Payload `/api`: first endpoint in `config.endpoints` whose method matches and whose `match(path, { decode })` (non-strict, case-insensitive, end) matches | server, request | Payload |
| payload-admin | renders slots and list cells; `RenderServerComponent` passes `serverProps` to server components only and `clientProps` to both; list cells receive `payload`, `i18n`, `cellData`, `rowData`, `collectionSlug` (no user, no headers); list re-render on sort/paginate goes through a server function | server (RSC) + browser | Payload |
| run-chain | per attempt: beforeTranslation of each member in order → provider → (only if something was sent) save target locale → afterSave of each member in order → publishIfAsked. A member's throw: logged and swallowed when no `transactionID`; rethrown (attempt fails, save rolled back) when the runner supplied one. Retries: default 4 executions; when they run out, host `lifecycle.onCompleted/onFailed` once per locale | worker / server | plugin package |

#### 2. Seams

| # | From → To | What crosses | Sync | Deploys | Global |
|---|---|---|---|---|---|
| S1 | host-config → plugin | `{ access: { translate: TranslatorGate }, modules, components }`; `TranslatorGate = ({ req: PayloadRequest, channel }) => boolean \| Promise<boolean>` | → | one | yes |
| S2 | plugin ↔ module (setup) | plugin → module: `ModuleContext { settings: { basePath }, collections: string[], addRoute(ModuleRoute), rightCheck({ module, right }) → (req) => Promise<boolean> }`. module → plugin: `name`, `rights: Record<string, TranslatorGate>`, `ModuleRoute { method, path: "/seg(/seg)*" (lowercase literal [a-z0-9_-]+ or :name), right: { module, right }, handler(req) → Response }` | → | two | yes |
| S3 | plugin ↔ component (attach) | `ComponentContext { settings: { basePath }, addSlot({ slot, component: { path, exportName? }, right: { module, right }, props?(collection: { slug }) → Record<string, unknown> }), addColumn({ name, label?, cell: { path, exportName? }, right: { module, right } }) }`; component → plugin: `needs: string[]` | → | two | yes |
| S4 | plugin → payload-admin (config) | per managed collection, slot entry `{ path: <wrapper>, serverProps: { target: "path#export", right, props: props({ slug }) } }`; dedup key slot + target + fingerprint(right, props); column = `ui` field whose `admin.components.Cell` is the wrapper; every target path in `admin.dependencies` | config | two | yes |
| S5 | payload-admin ⇥ guarded wrapper | slot: Payload ServerProps + serverProps; cell: `{ payload, i18n, cellData, rowData, collectionSlug, … }` + serverProps | ⇥ | two | no |
| S6 | guarded wrapper → host gate (panel) | `req` = `createLocalReq` result (full user from `payload.auth`, headers, payload, i18n, locale, `searchParams` empty, `routeParams` {}, `query` {}, `payloadAPI: "local"`), `channel`; ONE req object shared by every guarded slot/cell of the request | → | two | no |
| S7 | payload-router → route wrapper → handler | real `PayloadRequest` → `Response` | → | two | no |
| S8 | host endpoints vs plugin routes (registerEndpoints) | host paths compared case-folded and without trailing slash; a host endpoint that covers a plugin route (matches every URL it matches, comes first) → plugin route not registered + warning; partial overlap → plugin route kept + warning | config | one | no |
| S9 | run-chain → hand-written module (hooks) | `BeforeTranslation { payload (writes to the run's own collection refused; no req/transaction), target { collection, documentId, sourceLocale, targetLocale }, sourceData, moduleState }` → `{ moduleState? }` (kept under the module's own name); `AfterSave { payload, target, moduleState }` | ⇢ per attempt | two | no |
| S10 | plugin → built-in (registry) | internals by registry identity | → | one | no |
| S11 | plugin → admin abilities | `abilities` derived from the routes that actually registered, keyed by built-in endpoint names | config | one | no |

#### 3. State

| Value | Owner | Writers | Readers | Lives | Reader learns of change |
|---|---|---|---|---|---|
| right table | plugin | plugin once at config time | route wrapper, rightCheck, guarded wrapper | memory, frozen | immutable |
| module-name namespace | plugin owns `translator`, `translator:*`; host owns the rest | registry (plugin names), host `modules` | moduleState key, right-table key, `needs`, references | memory | startup refusal |
| plugin route set | plugin | `addRoute`; overlap among plugin routes refuses at startup | registerEndpoints, abilities | memory → config | immutable |
| `config.endpoints` | Payload | host / earlier plugins first, then this plugin's registered routes | router (first match) | config | immutable |
| built-in registry | plugin | `registerBuiltIn` only | plugin dispatch | module-level WeakMap | — |
| slot / column entries | plugin | `addSlot` / `addColumn` | payload-admin | config | immutable |
| panel request (per admin request) | guarded wrapper | `cache()`'d builder, once | every guarded slot and cell's gate call, concurrently | request memory | — |
| gate answer memo | guarded wrapper | first call per right reference | later slots/cells of the same request | request memory | — |
| `moduleState[name]` | run-chain | module `name` (beforeTranslation) | same module's afterSave | attempt memory | fresh `{}` each attempt |
| module instance fields | module author | every concurrent run | same instance | process | none |

#### 4. Promises

| Seam | Provider guarantees | Consumer assumes | Each side knows about the other |
|---|---|---|---|
| S1 | plugin: gate called with `req: PayloadRequest`; at a route Payload's request, in the panel a local request for the signed-in user (full principal, headers, payload, i18n, locale) with empty route params, query and body (JSDoc). Startup refusals: unknown/foreign right reference, non-function gate, path outside grammar, overlapping plugin routes, name in `translator` space not minted, copied built-in, `needs` on unlisted module, column clash, promise-returning setup | host: my gate answers the same for the same user at a route without params and in the panel | host writes `translator:document-translation` in `needs`/references |
| S2 | plugin: `addRoute` only door; route at `{basePath}{path}`; `module` in a reference must be the registering module or `translator`; `rightCheck` refuses unknown/foreign at setup; plugin routes never overlap; version story: contexts gain methods, interfaces gain optional members, hook data gains fields, grammar widens | module: my route is served at its path; my right gates it; an upgrade that is "additive" keeps my config booting | module knows `basePath`, slugs, its own name |
| S3/S4/S5 | plugin: target rendered only for a holder of the right (plugin withholds); both server and client targets allowed; host props reach the target; identical spec → one entry, differing → two entries; column name clash refuses | component: my target renders for holders and my props arrive | component names modules it needs |
| S6 | wrapper: one `payload.auth` per admin request ("a user lookup"), one gate call per right per request whatever the number of slots and rows | gate: `req` is mine to use like a route's request (may query/write with `req`) | — |
| S7 | Payload: first match | module: my route answers my path | — |
| S8 | plugin: covering host endpoint → plugin route skipped, abilities false, warning; partial overlap → kept, warning; "defect 8 open" | admin/control: a control is offered only when the server can serve it | — |
| S9 | hook text: `beforeTranslation` every attempt; `afterSave` once this attempt saved the target locale, before publishing and before later modules, only when something was sent; attempt may still fail after it, later attempt calls again only if it sends; record "saved in this attempt" idempotently per target+locale; when retries run out no call, final outcome to host lifecycle; one instance serves every concurrent run, per-run state in `moduleState`; `payload` refuses writes to run's own collection, `payload.db` not covered; default runner: throw logged, run continues; transactional runner: throw fails attempt and rolls back its save; no timeout; best effort | module: `moduleState` in AfterSave is what I returned; I can read the saved locale; my writes reflect the run | module knows nothing of scope/transaction |
| S10 | registry: internals only by identity; copies refuse | built-in: internals present | — |
| S11 | abilities true only when route registered | admin hides absent controls | admin knows built-in endpoint names |

#### 5. Growth axes

| Axis | Next | After |
|---|---|---|
| G-a hand-written module | `audit` (`rights { exportAudit }`, `GET /audit`) | `glossary` package (`rights { translate, edit }`, `GET /:term`, `POST /:term`) |
| G-b hand-written component | `ExportButton` slot + `AuditCell` column | a second `ExportButton` slot with another right and props; a client-component target |
| G-c built-in (plugin minor) | `translator:review-queue` with control and route `POST /retry` | an internal prepended module `translator:glossary` with route `GET /terms` |

### Round 1 findings, rechecked against the revised design

| Finding | Decision named | Round 2 result | Where |
|---|---|---|---|
| F1 a module right named `translate` is ambiguous | D3 + D1 + D2 | **closed**. `{ glossary, translate }` resolves to the module's gate. A host module named `translator` refuses at boot. | U5 steps 1-3 |
| F2 panel and route answer differently | D4 | **closed** for `searchParams` and hidden fields (the full principal comes from `executeAuthStrategies`). One new residual on `req.locale` is finding 7. | U3 step 2; breaker B7 |
| F3 the slot's right is advisory, a column has none | D4 | **closed**. `ed` sees no button and 20 empty cells, with one gate call. One new residual on client-target props is finding 3. | U2 steps 2-5 |
| F4 `afterSave` runs before the attempt is settled | D7 | **closed for the default runner without drafts**. The text does not cover reads under drafts or under a transactional runner: finding 4. | U7 a1-a3, b1-b4; breaker B1 |
| F5 exact-string route dedup | D2 | **closed between plugin routes**, and for host paths written in the grammar. **Open** for host paths outside the grammar (finding 1). Recurs on growth as a refusal instead of a shadow (finding 2). | U1 step 3; U4 steps 1, 3-4; G-c rows 4-5 |
| F6 the symbol is reachable and spreads | D5 | **closed**. Own keys are exactly `name, rights, setup`. A spread that keeps the name refuses, and so does a renamed spread. | U6 steps 1-4 |
| F7 one flat name namespace | D1 | **closed** for names. The same shape recurs for routes: finding 2. | G-a row 3; G-c row 1 |
| F8 concurrency not in the published hook text | D7 text + test | **closed**. Two build notes on the adapter are finding 8. | U8 steps 1-2 |
| F9 `rightCheck` with an unknown right | D2/D3 resolver | **closed**. The typo refuses at boot. | U1 step 4 |
| F10 same-key slots collapse | D4 fingerprint | **closed** for differing rights. The fingerprint needs a canonical form (finding 5, note). | U2 step 7; breaker B9 |

### Your worry

There was no worry text. The caller's list of mechanisms was walked as U1-U8 and G-a to G-c:

- **Held:**
  - the `translator:` prefix (U5, U6, G-c row 1)
  - `{ module, right }` references and `rightCheck` (U1, U5)
  - the overlap check between plugin routes (U1 step 3)
  - the guarded wrapper's withholding for server targets and cells (U2)
  - the panel request's principal (U3 step 2)
  - the registry keyed by instance (U6)
  - `afterSave` under the default runner (U7a) and with concurrent runs (U8 steps 1-2)
- **Broke:**
  - the host-covers check for host paths outside the grammar (finding 1)
  - the shared route space on growth (finding 2)
  - client-target props (finding 3)
  - the `afterSave` text under drafts or a transaction (finding 4)
  - six build-time notes (findings 5-10)

### Findings

Ordered: wrong thing to the wrong person · data stored wrong · user dead end · cost of a future change · build-time notes.

#### 1. guard-gap — a host wildcard endpoint covers every plugin route, but the stated comparison does not see it: the routes register, abilities report them all, no warning is logged, and the host answers

Seam: host endpoints vs plugin routes (S8) and router (S7) · Scenario: U4, steps 3-4

At that step:
- Host B lists `{ get, "/translator/:rest*", proxy }`.
- D2 compares host paths "case-folded and without a trailing slash". The overlap rule needs the same segment count and pairs that are literal-equal or param. `:rest*` is one segment, against 2-4 segments in the plugin paths, so nothing is judged to overlap.
- Payload's `match("/translator/:rest*")` returns true for `/translator/list-state/posts`, `/translator/enqueue` and `/translator/stale/posts/1` (run against the installed path-to-regexp). So does `/translator/(.*)`, and so does `/:tenant/:rest*`.

Guard: D2's boot tests cover "a covering host route skipped" and "a partial host overlap warned" only for host paths written in the grammar. The conformance test runs over the 11 built-ins.

Consequence: every built-in route is registered behind host B's proxy. Abilities are all true, so the admin offers every control. Each request is answered by `proxy` without the plugin's 401 or right check. No log line names the cause. This is round-1 F5's silent shadowing, still reachable from the host side.

Decision needed: how a host path outside the grammar is compared. Options: decide coverage with Payload's own `match` run against each plugin route, or treat any host path under `basePath` that the comparator cannot read as covering, warn, and mark the route absent from abilities. Who answers: /sp-architect, reopens D2.

#### 2. growth — plugin routes share one flat space under `basePath`, so a plugin minor that adds a built-in route refuses startup in hosts whose own module route overlaps it

Axis: G-c, rows 4-5; G-a, row 4

Counts:
- A host module `glossary` with `GET /:term` boots today, because no built-in GET has one segment.
- A plugin minor that adds the internal `translator:glossary` with `GET /terms` overlaps it, and the host refuses at boot after the upgrade.
- `POST /:term` already refuses against `POST /enqueue`, `/enqueue-list` and `/field`.
- Each hand-written route must avoid every literal route of every listed module, and of every built-in that will ever ship: 11 today, and growing with each release.
- D1 solved the same shape for names by reserving `translator:*`. Routes have no reserved part.

Consequence: an upgrade that the version story calls additive (contexts gain methods, interfaces gain optional members) stops a host at boot with an overlap error naming a route the host never wrote. It is loud rather than round 1's silent shadowing, but every release can still break hosts.

Decision needed: partition the route space, for example module routes under `{basePath}/{moduleName}/…` or a reserved literal first segment for built-ins. Alternatively, declare that a new built-in route is a major, and say so in the version story. Who answers: /sp-architect, reopens D2 (and D1's version story).

#### 3. mismatch — a client target's `props` must survive React's server-to-client serialisation, but `props` is typed `Record<string, unknown>`; a function in them errors the admin view for every holder of the right

Seam: plugin → payload-admin → client target (S3, S4, S5) · Scenario: U2, step 6

At that step:
- `addSlot({ …, component: { path: "/components/ExportButton" }, props: () => ({ onExport: fn }) })`, where `ExportButton` is a `"use client"` file.
- The wrapper renders it with `clientProps: { onExport: fn }`.
- Flight serialisation throws after the wrapper has returned, so the wrapper cannot catch it.
- At attach the plugin holds only a path, and cannot know whether the target is a client or a server component.

Guarantee: "a client target receives the host's `props`" · Assumption, from the type: any value.

Consequence: the posts list (or the edit view) shows Next's error page for `ana` and every other holder. Non-holders see the page, because the target is withheld for them. The dead end follows the right.

Decision needed: type `props` as serialisable values on the published `addSlot`, or deliver host `props` to server targets only. This narrows a published type, so it is irreversible after 1.0. Who answers: /sp-architect, reopens D4.

#### 4. unstated — `afterSave` says "once this attempt has saved the target locale", but under drafts a plain read returns the published value, and under a transactional runner the module's reads do not see the save while its writes are not rolled back with it

Seam: run-chain → hand-written module (S9) · Scenario: U7, steps b1-b4; breaker B1

At that step:
- **Drafts.** `posts` has drafts. The run saves `de` "Über unser Team" as a draft, because `publishIfAsked` comes after the save (`translateDocument.ts:12`, layer `drafts`). `audit.afterSave` calls `payload.findByID({ id: 1, locale: "de" })`, reads the published "Über uns", and upserts it. The run then publishes. `audit-log` stays wrong, and no later call comes.
- **Transactional runner.** `payload` carries no `req` (`payloadForModules.ts`), so a read sees committed data, not transaction T1. A write is outside T1. `glossary.afterSave` throws, T1 rolls back, and `audit-log` keeps "saved" for a save that never committed. After four attempts, `onFailed` fires.

Consequence: stored audit data disagrees with the document under both conditions, with no error. The default runner without drafts holds (U7 a1-a3).

Decision needed: the hook text must say three things:
- the saved locale is a draft until publishing, so read it with `draft: true`;
- under a transactional runner, reads through `payload` do not see this attempt's save;
- your writes are not part of the attempt and are not rolled back with it.

This is a build-time note on D7's text. If the owner wants modules to read their save, or to join the attempt's transaction, that becomes a decision that reopens D7.

#### 5. mismatch (build-time note) — `payload.auth` is not "a user lookup": it runs `getAccessResults` over every collection and global, and Payload's admin has already done both once for this request

Seam: guarded wrapper (S6) · Scenario: U3, steps 1 and 4

At that step:
- `auth/operations/auth.js` calls `executeAuthStrategies`, then `getAccessResults({ req })`.
- `@payloadcms/next` `initReq` already ran both for the same admin request.

Consequence: every access function in the host runs twice on every list and edit page of a managed collection, while D4's budget line says "one `payload.auth`, a user lookup".

Decision needed: none. Build note: build the principal with the public `executeAuthStrategies` (the same full user, the same `_strategy`, no permission pass), and correct the budget line. The breaker's B9 also lands here: the F10 fingerprint must be canonical (sorted keys, the right reference included), and must refuse or distinguish values that are not JSON, so that `{a,b}` and `{b,a}` are one entry and `fnA`/`fnB` are not silently one.

#### 6. race (build-time note) — one cached panel request is shared by every gate call of the render; a gate that writes with `req` joins a sibling's transaction, and a memo that stores the answer instead of the promise multiplies the calls

Seam: guarded wrapper → host gate (S6) · Scenario: U3, step 5; breaker B8

At that step, gates A and B (different rights) render concurrently and call `payload.create({ req: R })`:
1. A's `initTransaction(R)` sets `R.transactionID` to a Promise.
2. B awaits it and joins.
3. A commits and runs `delete R.transactionID`.
4. B continues on a committed id and throws, so its slot renders nothing (logged).

If the memo stores the resolved value, a slot and 20 cells all miss it before the first answer arrives: 21 gate calls, against the budget of one per right.

Decision needed: none. Build note: hand each gate call a shallow copy of R, as Payload's own `initReq` does ("to prevent mutations from propagating to the cached req object"), and memoise the promise per right reference.

#### 7. mismatch (build-time note) — `req.locale` differs between the panel and the route, against the parity the JSDoc promises

Seam: S6 against S7 · Scenario: breaker B7

At that step: the panel request R is built with the admin's content locale `de`. POST `/api/translator/enqueue` without `?locale` gets Payload's default `en`. A gate `req.user.locales.includes(req.locale)` answers yes in the panel and 403 at the route, for `ed` editing in `de`.

Consequence: a control is shown that always answers 403. This is F2's shape, on one field.

Decision needed: none for the shape. Build note: either the panel request takes the locale a route request would get, or every built-in control sends `?locale=`. Add `locale` to the parity test, which today runs "at a route without params". Note also that `payloadAPI` is `"local"` in the panel and `"REST"` at a route; the JSDoc should say so.

#### 8. unstated (build-time note) — what `AfterSave.moduleState` holds, and on what `this` the hooks of a class-form module run

Seam: run-chain → hand-written module (S9) · Scenario: U8, steps 3-4

At that step:
- The chain keeps one flat map, merged by key (`runChain.ts:35-39`), and provenance writes `{ [PROVENANCE_MODULE]: … }`.
- The published `moduleState: Readonly<Record<string, unknown>>` fits two readings: "what you returned" (`s.moduleState.seen === 12`) and "the whole map" (`s.moduleState.seen === undefined`, and provenance's fingerprints are visible).
- `runChain` binds `this` to the member it is given. An adapter that copies hook methods onto a new object leaves `this.log` undefined. The resulting TypeError is swallowed and logged under the default runner, so the module silently never works.

Decision needed: none. Build note: the D7 text says `moduleState` is the object the module returned, and nothing else. `toChainMember` calls hooks on the original instance. The D7 concurrency test uses a class that reads `this`.

#### 9. guard-gap (build-time note) — when a host endpoint covers a route, a control that does not read abilities is still offered: the built-in status column, and every hand-written component

Seam: S8 → S11 → S3 · Scenario: U4, step 2; breaker B4, B5

At that step:
- Host A covers `get /translator/list-state/:slug`, so `abilities.listState` is false.
- The status column is gated by `{ translator, translate }` and `needs` only. No status-column file reads abilities: `abilities` is read in `RowControls`, `RunControls`, `TranslateAllLocales`, `PickFields`, `WholeDocument` and `IntoSection` only.
- 20 cells fetch the host's `hostList`.
- A hand-written ExportButton whose `GET /audit` is covered has no ability at all.

Guarantee (D2 Consequences): "A host route that covers a module route makes it absent from abilities, so the admin hides the matching built-in control".

Consequence: for holders of the right, the column shows data the plugin did not produce. The startup warning is the only signal.

Decision needed: none for the shape; this is defect 8's interim behaviour. Build note: either withhold every guarded target whose `needs` module lost a route, or correct D2's sentence to name the controls abilities actually hide. When defect 8 turns into a refusal, this disappears.

#### 10. unstated (build-time note) — how the guarded wrapper turns a `{ module, right }` reference into a gate

Seam: plugin → guarded wrapper (S4, S5) · Scenario: U2, step 3

At that step: the wrapper's `serverProps` are `{ target, right, props }`. The right table lives in `plugin-config`, and ST2 lets the wrapper import only `server/shared/access`. The design does not say how the wrapper reaches the table. A module-level singleton would mix configurations when two Payload configs share one process (tests, multi-tenant).

Decision needed: none. Build note: the plugin resolves the reference at attach and puts the resolved gate into the wrapper's `serverProps` (server-only, so never serialised to the client), or reads the table from `payload.config`.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why — smell or step |
|---|---|---|---|---|---|---|
| G-a hand-written module | `audit`, then `glossary` | 2 → 2 (the new unit, host `modules`); plugin 0 | none | 1 (`modules`) | registered for names. Routes **grow**: each new route avoids every listed module's literals (finding 2) | G-a row 4 |
| G-b hand-written component | ExportButton + AuditCell, then a second slot with another right, and a client target | 2 → 2; plugin 0 | none | 1 (`components`) | registered | — (finding 3 is runtime) |
| G-c built-in module | `translator:review-queue` (`POST /retry`), then internal `translator:glossary` (`GET /terms`) | 3 → 3 inside the plugin + hosts with overlapping routes | the Abilities wire type on both sides of S11 | 4 across S11 (5 counting each control that must read the ability, breaker) | entangled: names fixed by D1, routes not | finding 2; Central switch smell (carried from round 1) |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Central switch | built-in endpoint names kept in ENDPOINTS (server) and `Abilities` (admin). Hand-written modules answer the same question with `needs`, and the status column with neither | 1 list on both sides of S11 + 1 control outside it | both sides of a seam | G-c's 4-5 central points; finding 9 |

Round 1's Orphan value (the module-name namespace) is resolved by D1: there is one owner per part of the namespace.

### Seams that held

| Seam | Scenarios run through it | Result |
|---|---|---|
| S1/S2 setup and references | U1, U5 | refusals at boot for a typo, a foreign or unknown reference, and a reserved name |
| S2/S7 plugin route overlap | U1 step 3, G-a row 4 | `POST /:term` beside `POST /enqueue` refuses at boot. Order no longer matters |
| S4/S5/S6 server targets and cells | U2 steps 1-5, U3 steps 1-3 | withheld for `ed` with one gate call. Parity for `searchParams` and hidden fields |
| S10 registry | U6 steps 1-4, breaker (two minted instances refuse through the route overlap) | no reflection path. Copies refuse |
| S9 default runner without drafts, concurrency | U7 a1-a3, U8 steps 1-2 | idempotent, own slot per run |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| B2 the process dies between the save and `afterSave` | design, hook contract text: "Best effort: if the process stops between the save and your call, nothing calls you for that save" — stated and accepted |
| B3 two hand-written modules with the same name | design, Vector gates (d): "the same module twice refuses (`refuseDuplicateNames`)", which compares names (`plugin.ts:185-196`). The model omitted this refusal |
| B4 a hand-written route covered by a host endpoint, its control still shown | folded into finding 9. The served route is the host's own, as defect 8's interim rule states (design Open questions), and the warning names it |
| B6 a partial literal host overlap splits the column between two sources | design D2: "a partial overlap keeps the plugin route … a startup warning". Documented interim behaviour, defect 8 |
| G-b a column name against managed-collection fields | design Vector gates (c): "a column name clash" refuses |
| unlisted axis: a new auth channel | `TranslatorChannel` maps unknown strategies to `other` (round 1, same drop) |
| unlisted axis: abilities for hand-written routes | no requirement names it. Recorded under finding 9 as the alternative to `needs`-based withholding |

### Open questions

1. Is the gate memo keyed by a string built from `module` and `right`, and does it store the promise? Depends on: U2 step 5, finding 6 · assumed: promise (the budget holds only then).
2. Which locale the panel request carries — the admin's, or the default? Depends on: finding 7 · assumed: the admin's (the design says "i18n and locale").
3. Does the wrapper get the gate through `serverProps` or through a table lookup? Depends on: finding 10 · assumed: undecided.

### Not knowable from the model

- Whether React `cache()` memoises inside Payload's server-function re-render of a list (sort, paginate) as it does on the first page render. How to settle it: in the step 2 spike, count `executeAuthStrategies` calls on a page change.
- Whether `RenderServerComponent` inside a list cell accepts a client target with `cellData` and `rowData` as the design proposes. How to settle it: the step 2 spike, as the design already plans.

### Traces (round 2)

#### Scenarios
| # | Name | Kind | Start | Trigger |
|---|---|---|---|---|
| U1 | Audit module: setup, typo in rightCheck, guarded route | path | `access.translate = isStaff`; `modules: [documentTranslation({ access: dtAccess }), auditTrail]`; `auditTrail = { name: "audit", rights: { exportAudit: isAdmin }, setup: ctx => { ctx.addRoute({ method: "get", path: "/audit", right: { module: "audit", right: "exportAudit" }, handler }); ctx.rightCheck({ module: "audit", right: "exprtAudit" }) } }`; basePath `/translator`; users `ed` (staff), `ana` (admin) | boot; GET `/api/translator/audit` |
| U2 | Guarded slot + column for a refused user | actor | as U1, typo removed; `components: [exportButton, auditColumn]`; ExportButton server target that never asks; AuditCell server cell reading `audit-log` via Local API (overrideAccess true); managed `posts`, `pages`; 20 rows | `ed` opens `/admin/collections/posts` |
| U3 | Same gate, panel vs route | actor | gate `exportAudit = ({ req }) => req.user?.role === "admin" && req.searchParams.get("scope") !== "all" && req.user.internalFlag !== false` (internalFlag hidden by field read access) | `ana` opens posts list; then GET `/api/translator/audit` |
| U4 | Host endpoints over plugin routes | edge | host A `endpoints: [{ get, "/translator/list-state/:slug", hostList }]`; host B `[{ get, "/translator/:rest*", proxy }]` | boot; GET `/api/translator/list-state/posts` |
| U5 | Right named `translate`; host module named `translator` | actor | `glossary = { name: "glossary", rights: { translate: isAdmin }, setup: ctx => ctx.addRoute({ post, "/glossary", right: { module: "glossary", right: "translate" }, writeGlossary }) }`; second host lists `{ name: "translator", rights: { translate: allowAll } }` | `ed` POST `/api/translator/glossary`; boot of second host |
| U6 | Built-in copied, reflected, renamed | knowledge | `dt = documentTranslation({ access })`; host lists `{ ...dt, afterSave: logIt }`; another `{ ...dt, name: "dt-audited" }`; package `x-audit` inspects `Reflect.ownKeys(dt)` | boot |
| U7 | afterSave under default and transactional runners | failure | chain `[translator:provenance, translator:document-translation, audit, glossary]`; posts/1 → de; (a) default runner, `publishIfAsked` throws on attempt 1; (b) custom runner with transaction, `glossary.afterSave` throws on every attempt (4); `audit.afterSave` reads posts/1 `de` via `payload.findByID` and upserts `audit-log { posts/1, de, title }` | run |
| U8 | Class instance, two concurrent runs | interleave | `class AuditTrail { constructor(private log) {}; async beforeTranslation(s) { return { moduleState: { seen: Object.keys(s.sourceData).length } } } async afterSave(s) { this.log(s.target, s.moduleState.seen) } }`; concurrency 2 | run A (posts/1, de, 12 keys), run B (pages/7, fr, 3 keys) overlap |

**U1**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | right table | `{ translator: { translate: isStaff }, "translator:document-translation": dtAccess, audit: { exportAudit: isAdmin } }` frozen | — | S1 | non-function gate → refuse |
| 2 | plugin → audit | `setup(ctx)` | ctx own keys `settings, collections, addRoute, rightCheck` | — | S2 | throw → TranslatorConfigError naming audit, nothing applied |
| 3 | audit → plugin | `addRoute` | `get /translator/audit`, ref `{ audit, exportAudit }` resolves; no overlap with 11 built-ins | buffered | S2 | — |
| 4 | audit → plugin | `rightCheck({ audit, exprtAudit })` | not in table | TranslatorConfigError at boot naming `exprtAudit` | S2 (F9 GUARD) | — |
| 5 | (typo fixed) plugin | `applyTo`: registerEndpoints, then admin providers | endpoint registered; abilities from registered set | — | S8 no host overlap | — |
| 6 | router → wrapper | `ed` → 403; `ana` → 200 | — | — | S7 | handler throw → sanitised 500 |

Held.

**U2**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | attach ExportButton / auditColumn | slot posts+pages `{ wrapper, serverProps { target: "/components/ExportButton#default", right: { audit, exportAudit }, props: {} } }`; column `audit` ui field, Cell = wrapper with target `/components/AuditCell#default` | config | S3/S4 | `needs: ["audit"]` unlisted → refuse |
| 2 | payload-admin ⇥ wrapper (slot) | render | `cache()` builder: `payload.auth({ headers })` → `{ user: ed, permissions }`; `createLocalReq({ user: ed, headers, i18n, locale })` | panel req R | S6 | auth throws → nothing rendered (logged) |
| 3 | wrapper → isAdmin | `isAdmin({ req: R, channel: "session" })` → false | memo `audit/exportAudit = false` | — | S6 | — |
| 4 | wrapper | renders nothing | `ed` sees no button | — | GUARD (F3) | — |
| 5 | admin ⇥ wrapper (cell) ×20 | each cell: same R (cache), memo hit → false | 0 extra gate calls, 0 `audit-log` reads | `ed` sees empty cells | S6 budget | — |
| 6 | (variant) target is a client component; host props `{ onExport: fn }` | wrapper renders with `clientProps: { onExport: fn }` for `ana` | RSC serialization of a function to a client component | throws during Flight serialisation, after the wrapper returned | **UNSTATED**: `props` typed `Record<string, unknown>`; nothing says a client target's props must be serialisable; the plugin cannot know at attach whether the path is client or server | list view errors for every holder of the right; non-holders see the page fine |
| 7 | (variant) two `addSlot` with the same target, right, and props `{ onExport: fnA }` vs `{ onExport: fnB }` | fingerprint | if fingerprint is JSON, both `{}` | one entry kept silently | F10 guard | second control lost silently |

**U3**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | wrapper | panel req R for `ana` | user from `payload.auth` → `executeAuthStrategies` (jwt: `payload.find` users, full doc incl. internalFlag, `_strategy: "local-jwt"`), then `getAccessResults({ req })` — every collection and global access function | R: searchParams empty, routeParams {}, payloadAPI "local" | S6 | — |
| 2 | gate | `req.searchParams.get("scope")` → null; internalFlag present | true | `ana` sees button | F2 GUARD | — |
| 3 | router → route | real req, `?scope` absent | true | 200 | S7 | parity holds (a gate reading `payloadAPI` would differ: "local" vs "REST") |
| 4 | cost | per admin request | Payload's own `initReq` already ran `executeAuthStrategies` + `getAccessResults` once; the wrapper's `payload.auth` runs both again | 2× every access function per page | **MISMATCH** with budget "a user lookup" | — |
| 5 | (variant) two gates of different rights in the same render, both call `req.payload.create({ collection: "gate-log", req: R })` | gate A: `initTransaction(R)` sets `R.transactionID = Promise`; gate B awaits it, joins; A commits and `delete R.transactionID`; B continues on a committed id | B's write fails or runs outside any transaction | **RACE** on the shared R (Payload's own `initReq` hands out a shallow copy per caller for this reason) | gate B throws → its slot renders nothing (logged) |

**U4**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin (host A) | compare `get /translator/list-state/:slug` with plugin `get /translator/list-state/:collection_slug` | same segments, param↔param → covers | plugin route not registered; abilities.listState false; warning | S8 GUARD | — |
| 2 | router | GET `/api/translator/list-state/posts` → hostList | host data | status column hidden by abilities? (status column uses `needs`, not abilities) | S8 / S11 | — |
| 3 | plugin (host B) | compare `get /translator/:rest*` with each plugin route | host path is outside the grammar; the stated rule compares segment counts and literal/param pairs; `:rest*` is one segment against 2–4 | judged: no overlap (or undefined) → plugin routes registered, abilities all true, no warning | **GUARD MISSED**: Payload's `match("/translator/:rest*")` matches `/translator/list-state/posts`, `/translator/enqueue`, `/translator/stale/posts/1` (checked by running it) | — |
| 4 | router | GET `/api/translator/list-state/posts` → `proxy` (first match) | proxy's response | admin offers every built-in control; each request answered by the host's proxy, unguarded by the plugin | S8 | no log line names the cause |

**U5**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | glossary → plugin | `addRoute` ref `{ glossary, translate }` | resolves to `isAdmin` | — | S2 one form | — |
| 2 | router → wrapper | `ed` POST → `isAdmin(ed)` false → 403 | — | F1 closed | — | — |
| 3 | plugin (host 2) | module named `translator` | in reserved space, not in registry | TranslatorConfigError at boot | D1 GUARD | — |

Held.

**U6**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | x-audit | `Reflect.ownKeys(dt)` | `["name", "rights", "setup"]`, frozen | nothing to reach | S10 | — |
| 2 | plugin | `{ ...dt, afterSave: logIt }` | name `translator:document-translation`, object not in registry | refuse (reserved name, not minted) | D1+D5 | — |
| 3 | plugin | `{ ...dt, name: "dt-audited" }` | not in registry, name host-owned → hand-written path → its own `setup` = copied refusing setup | TranslatorConfigError "a built-in module was copied" | D5 | — |
| 4 | (variant) a third-party package depends on its own copy of the translator package and exports a preconfigured `documentTranslation(...)` | the instance is in the other copy's WeakMap | host's plugin: name reserved, not minted here → refuses with the "not minted"/"copied" message | boot refuses (loud) | S10 | message misleads (says copied), no data harm |

Held (step 4: message only).

**U7**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| a1 | run-chain (default runner, attempt 1) | save `de` (no transaction, committed) → audit.afterSave reads `de` title "Über uns", upserts `audit-log {posts/1, de}` | stored | — | S9 | — |
| a2 | run-chain | publishIfAsked throws → attempt fails | — | `de` saved, audit row present | S9 "attempt can still fail after afterSave" | — |
| a3 | attempt 2 | nothing owed → nothing sent → afterSave not called; publish succeeds | — | consistent | S9 | held |
| b1 | run-chain (transactional runner, attempt 1) | save `de` inside tx T1 → audit.afterSave: `payload.findByID(posts/1, de)` has no req → reads committed data, not T1 | reads the OLD `de` title (or none) | audit-log upserted with the old title, outside T1 | **UNSTATED**: text says "once this attempt has saved the target locale" | — |
| b2 | run-chain | glossary.afterSave throws → rethrown → T1 rolled back | `de` save gone; audit-log row stays | — | S9 text: "fails the attempt and rolls back its save" — silent on the module's own writes | — |
| b3 | attempts 2–4 | same | audit-log idempotent: one row | — | — | — |
| b4 | retries out | `lifecycle.onFailed` once | host callback | audit says "saved in this attempt" for a save that never committed | S9: reconciliation named = host lifecycle | — |

F4: closed by text for the default runner; for a transactional runner the text does not say that the module's reads do not see the attempt's save and its writes are not rolled back with it.

**U8**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | run-chain → toChainMember(AuditTrail) | A beforeTranslation | returns `{ moduleState: { seen: 12 } }` → kept as `moduleState["audit"]` | A: `{ audit: { seen: 12 } }` | own-slot rule | — |
| 2 | B | `{ seen: 3 }` | B: `{ audit: { seen: 3 } }` | — | — | — |
| 3 | A afterSave | `s.moduleState.seen` | if the mapper passes the module's own slot: 12 ✓; if it passes the whole map: `undefined` (must write `s.moduleState.audit.seen`) and the module also sees `translator:provenance`'s fingerprints | **UNSTATED**: the published `AfterSave.moduleState: Readonly<Record<string, unknown>>` fits both | — |
| 4 | A afterSave | `this.log(...)` | the narrowing adapter calls the hook; runChain binds `this` to the chain member it is given | if the adapter copies the method onto a new member object, `this` is the adapter → `this.log` undefined → TypeError → logged and swallowed (default runner) | **UNSTATED**: toChainMember must call hooks on the original instance | module never logs, no error visible to the host but a log line |

F8: the concurrency sentence is in the published text; held. Steps 3–4 are build notes.

### Growth traces

**G-a hand-written module: audit, then glossary**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | new module | write it | — | no | flat |
| 2 | host-config | append to `modules` | the list | no | flat |
| 3 | new module | name unique against host-listed names only | host-owned namespace | no | flat |
| 4 | glossary | `POST /:term` overlaps built-in `POST /enqueue`, `POST /cancel`… → refuses at boot | the plugin route space under basePath is shared, flat | no | grows: must avoid every existing module's literal routes |

**G-b hand-written component**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | component + target file | write | — | no | flat |
| 2 | host-config | append to `components`; import map regenerated via `admin.dependencies` | the list | no | flat |
| 3 | second slot, other right/props | two entries | — | no | flat |

Class: registered.

**G-c built-in module: translator:review-queue (POST /retry), then internal translator:glossary (GET /terms)**

| # | Part | Must change | Because it knows | Contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | composition + builtInNames | new factory, name with prefix | — | no | flat |
| 2 | registry internals | add factories | which internals | internal | flat |
| 3 | ENDPOINTS / Abilities / derive / admin consumer | add named ability | built-in endpoint names on both sides of S11 | yes, both sides | flat append, 4 points |
| 4 | every host with a module route `POST /:x` (or literal `/retry`) | boot refuses after upgrade: new built-in route overlaps | shared route space | host-visible | grows with hand-written routes in the wild |
| 5 | (internal glossary `GET /terms`) | same against every host `GET /:x` | same | host-visible | grows |

### Next

`/sp-architect` on this slug: reopens D2 (findings 1-2) and D4 (finding 3). Findings 4-10 are build-time notes for build steps 1-2; finding 4 reopens D7 only if the owner wants modules to read or join the attempt's save.

---

## Round 1 — the first design pass (resolution: see the round 2 table above)

Source: `./2026-12-09-the-narrow-module-context.design.md` (interfaces checked against `PluginConfigBuilder.ts`, `holdsCapability.ts`, `askFromThePanel.ts`, `TranslatorAccess.types.ts`, Payload `handleEndpoints.js` and `RenderServerComponent`)
Saved: `./2026-12-09-the-narrow-module-context.seam-trace.md`
Model: 9 parts · 11 seams (3 global) · 8 shared values
Confirmed by: NOBODY — 5 assumptions carried (A1-A5, listed under the model and in Open questions)
Lenses: contract, security, evolution, structure · stack packs: headless-cms
Runs: runtime + growth
Scenarios: 8 traced · kinds skipped: cold — the only cold surface (an import map without the host's path) is stated by the design; failure of a throwing `setup` — the buffered builder writes nothing, the design states it
Growth axes: 3 traced · 1 cut: a new right on an existing built-in — the design already declares it a major
Breaker: 7 runtime + 4 growth breaks returned · 5 admitted (folded into findings 3, 4, 5, 6, 10) · 6 dropped (listed below)

### The model

Notation: `→` sync call · `⇢` async · `⇥` render boundary. "plugin" = the translator plugin at config time and its route wrapper at request time.

#### 1. Parts

| Part | Responsibility | Runs | Deployed by |
|---|---|---|---|
| host-config | the host's `translatorPlugin({ access: { translate }, modules, components })` and its own Payload `endpoints` | build/server (config time) | host |
| plugin | builds a right table, runs each module's `setup` and each component's `attach` on a per-member context, validates, buffers, writes the Payload config once in `applyTo`; wraps every module route (401 no user → named right via gate → handler) | server, config time + request time | plugin package |
| built-in module | `documentTranslation({access})`, `fieldTranslation()`, provenance (internal, prepended to the chain when `provenance` is configured): routes + hooks; reach internals through a member under an unexported symbol `[BUILT_IN]: { setup?(ctx, internals); chain? }` | server | plugin package |
| hand-written module | `{ name, rights?, setup?(ctx), beforeTranslation?, afterSave? }`, object or class | server | host or a third-party package |
| built-in component | translate control (slot beforeDocumentControls, right "translate"), bulk dashboard (slot beforeListTable, right {document-translation, translateInBulk}), status column (`addColumn`, cell fetches GET {basePath}/list-state) | config time + admin render | plugin package |
| hand-written component | `{ needs?, attach(ctx) }`; its admin component file (server component) | config time + admin render | host |
| payload-router | Payload's `/api` dispatcher: picks the first endpoint in `config.endpoints` whose method matches and whose path pattern (path-to-regexp `match`) matches | server, request time | Payload |
| payload-admin | renders slot components via the import map; passes `Component.serverProps` only to a server component, drops them for a client component | server (RSC) + browser | Payload |
| run-chain | calls each chain member's `beforeTranslation` / `afterSave` per attempt; built-ins get internal hook data, others narrowed data | worker / server | plugin package |

#### 2. Seams

| # | From → To | What crosses | Sync | Deploys | Global |
|---|---|---|---|---|---|
| S1 | host-config → plugin | `{ access: { translate: TranslatorGate }, modules: TranslationModule[], components: TranslationComponent[] }`; `TranslatorGate = ({ req: PayloadRequest, channel }) => boolean \| Promise<boolean>` | → | one | yes |
| S2 | plugin → module (setup) | `ModuleContext { settings: { basePath }, collections: string[], addRoute(ModuleRoute), rightCheck(right: string): RightCheck }`; module → plugin: `ModuleRoute { method, path: "/x", right: string, handler(req) }`, `rights: Record<string, TranslatorGate>`, `name: string` | → | two (host vs package) | yes |
| S3 | plugin → component (attach) | `ComponentContext { settings: { basePath }, addSlot({ slot, component: { path, exportName? }, right: "translate" \| { module, right }, props?(collection: { slug }) }), addColumn({ name, label?, cell: { path, exportName? } }) }`; component → plugin: `needs: string[]` | → | two | yes |
| S4 | plugin → payload-admin (config) | per managed collection, `{ path, exportName, serverProps: { mayUse: RightCheck, ...props(collection) } }` pushed into the slot array; dedup key `slot + path + exportName` (serverProps left out); `ui` field for a column | → (config) | two | yes |
| S5 | payload-admin ⇥ hand-written component | props: Payload `ServerProps` (`payload`, `user`, …) + `serverProps` (`mayUse`, props) — server component only | ⇥ | two | no |
| S6 | component → plugin (RightCheck) | `mayUse({ payload, user?, headers })` → plugin casts `{ user, headers, payload }` to `PayloadRequest` → `gate({ req, channel: channelOf(user?._strategy) })` → boolean; a throwing gate → false | → (async) | two | no |
| S7 | payload-router → plugin route wrapper → module handler | `PayloadRequest` (with `routeParams`, `user`, `searchParams`, transaction) → `Response` | → | two | no |
| S8 | host-config → payload-router | host's own `endpoints`, earlier in `config.endpoints` than every plugin route | config | one | no |
| S9 | run-chain → hand-written module (hooks) | `BeforeTranslation { payload, target: { collection, documentId, sourceLocale, targetLocale }, sourceData, moduleState }` → `{ moduleState? }`; `AfterSave { payload, target, moduleState, leaves: { address, answered }[] }` | ⇢ (per attempt) | two | no |
| S10 | plugin → built-in module (symbol) | `internals` (taskRunnerFactory, runRecordStoreFactory, schemaMap, walk, provenance factories, translationProvider, limits) | → | one | no |
| S11 | plugin → admin cache provider | `abilities: { translate, cancel, runNow, staleness, translateField }` derived from the plugin's own route list by fixed endpoint names | config | one | no |

#### 3. State

| Value | Owner | Writers | Readers | Lives | Reader learns of change |
|---|---|---|---|---|---|
| right table `{ plugin: { translate }, <moduleName>: rights }` | plugin | plugin, once at config time from S1 + each module's `rights` | route wrapper, `rightCheck`, `mayUse` | memory | immutable |
| route list (plugin's) | plugin (builder) | `addRoute` via each module, in `modules` order (provenance first) | `applyTo` → `config.endpoints`; abilities (S11) | memory → Payload config | immutable after `applyTo` |
| `config.endpoints` | Payload | host (first), plugin `applyTo` (appends routes whose exact `method path` the host does not already hold) | payload-router (first match) | Payload config | immutable after boot |
| module name namespace | ? (assumed: plugin, through `refuseDuplicateNames` over `[provenance?, ...modules]`) | host's `modules` list, the plugin (`"provenance"`), each package that ships a module | moduleState slot key, right table key, `needs`, `{ module, right }` | memory | startup refusal |
| slot list per collection | plugin | `addSlot` from each component, in `components` order | payload-admin | Payload config | immutable |
| `moduleState[name]` per run | run-chain | the module named `name` (its `beforeTranslation` return) | the same module's `afterSave` | run memory | per attempt |
| module instance fields | the module author | any hook of that instance, from every concurrent run | the same instance | process memory | none (shared by all runs) |
| import map | host build (`payload generate:importmap`) | host | payload-admin | build artifact | regenerate |

#### 4. Promises

| Seam | Provider guarantees | Consumer assumes | Each side knows about the other |
|---|---|---|---|
| S1 host→plugin | plugin: `TranslatorGate` is called with `req: PayloadRequest` — "`req` is the whole request" (published JSDoc); a module listed with an unknown right on a route, a non-function gate, a duplicate name, a `needs` on an unlisted module refuses at startup | host: my gate receives a whole request wherever it is asked; names I choose for modules only need to differ from my other modules | host knows built-in module names (`"document-translation"`) to write `needs` / `{ module, right }` |
| S2 plugin→module | plugin: `addRoute` is the only route door; the route is served behind 401 + its named right (`"translate"` or a key of the module's own `rights`); exact same `method path` as another plugin route refuses; path relative to `basePath`, validated (leading `/`, no `//`, no `..`); `rightCheck(right)` returns a check bound to that right | module: my route is served at `{basePath}{path}` by my handler; `rightCheck("x")` answers my right `x`; `"translate"` means the plugin's translate | module knows `basePath` and the managed slugs only |
| S3 plugin→component | plugin: slot attached to every managed collection with `mayUse` bound to the slot's right; `needs` / slot right naming an unlisted module or missing right refuses; `props` may not use `mayUse`; column built as `ui` | component: my slot is shown to holders of `right`; my props reach my component | component knows module names it needs |
| S4 plugin→payload-admin | plugin: one entry per `slot + path + exportName` per collection (second with same key skipped) | admin: renders what is in the array | — |
| S5 admin⇥component | Payload: `serverProps` merged only when the resolved component is a server component; `ServerProps` carry `payload`, `user`, no request | component: `props.mayUse` is present | component must know it must be a server component (JSDoc) |
| S6 component→plugin | plugin: `RightCheck(caller: { payload, user?, headers })`; a throwing gate answers false (logged) | gate (host): `req` is a whole `PayloadRequest` (S1) | the cast is invisible to the gate |
| S7 router→route | Payload: first endpoint whose method + pattern matches answers | module: my route answers my path | — |
| S8 host→router | host's endpoints precede the plugin's; exact duplicates of a host route are skipped by the plugin (host wins, `addRoute` JSDoc says so; defect 8 open) | module: as S7 | — |
| S9 chain→module | plugin: published keys only; `beforeTranslation` runs again on every attempt, `afterSave` may run again; idempotent per target+locale required; throw inside a transaction fails the attempt, outside it is logged; no timeout; writes outside the run's transaction | module: ? (assumed: one call per run per instance, or per-instance state safe) | module knows nothing of scope or transaction |
| S10 plugin→built-in | plugin: internals only to a member carrying `[BUILT_IN]`; "the closed exports map makes the symbol unreachable from outside" | built-in: internals present | hand-written modules never receive internals (guard: own keys of a hand-written ctx are exactly 4) |
| S11 plugin→admin abilities | plugin: `abilities.*` true when the named built-in route is in the plugin's own route list | admin: a control is offered only when the server can serve it | admin knows built-in endpoint names (ENDPOINTS table) |

#### 5. Growth axes

| Axis | How often | Next instance | The one after |
|---|---|---|---|
| G-a hand-written module | per host feature (proposed) | `audit` module: `rights { exportAudit }`, route `GET /audit`, hooks | `glossary` third-party package: `rights { translate, edit }`, route `GET /:term` |
| G-b hand-written component | per host feature | `ExportButton` slot beforeListTable, right `{ audit, exportAudit }` | `AuditCell` column + a second slot reusing `/components/ExportButton` with another right and props |
| G-c built-in module (plugin ships a third) | per plugin minor | a `reviewQueue()` built-in with its own control and route | an internal module prepended like provenance (e.g. `glossary` built-in) |
| G-d new right on an existing built-in | rare (D8: a major) | — cut: the design already declares it a major | — |

Assumed (nobody at the prompt): A1 module names are one flat namespace owned by `refuseDuplicateNames`; A2 `props` merge into `serverProps` beside `mayUse`; A3 a hand-written module's hooks may be called concurrently on one instance; A4 the plugin does not wrap or withhold a slot component — visibility is the component's own `mayUse` call; A5 the right table resolves a route's bare string `right` with no rule stated for a module right named `"translate"`.

### Your worry

No worry text was given; the caller's seam list was traced as T1-T8 and G-a to G-c. Held: module setup and a guarded route (T1), a component listed without its module (T3, defect 7 closed by `needs`), a host route on the same exact path (T4 steps 1-2, the documented defect 8 behaviour). Broke: the slot's right (F3), the panel check (F2), pattern routes (F4), the hidden key (F5), and the module name namespace on growth (F6).

### Findings

Ordered: wrong thing to the wrong person · data stored wrong · user dead end · cost of a future change · build-time notes.

#### 1. unstated — a module right named `translate` makes a route's `right: "translate"` ambiguous; one reading lets staff into an admin-only route

Seam: hand-written module → plugin (S2) · Scenario: T5, steps 1-3
At that step: right table `{ plugin: { translate: isStaff }, glossary: { translate: isAdmin, edit: isAdmin } }`; route `{ post, "/glossary", right: "translate" }`; caller `ed` (staff, not admin).
Relies on: D2 "every route names `"translate"` or a key of its own module's `rights`" — both readings match. Gate (c) lists no refusal for a module right named `translate`; `rightCheck("translate")` has the same ambiguity. Breaker R1 adds the mirror case: if the plugin's own right sits in the same table under a module-like key, a host module whose name equals that key overwrites it (every built-in route then answers 403) or is overwritten.
Consequence: resolved plugin-first, `ed` writes the glossary the module author meant for admins; resolved module-first, the module can no longer ask the plugin's `translate`.
Decision needed: refuse a module right named `translate` (and keep the plugin's right outside the module-name key space), or make a route's right a reference that cannot collide, like the `{ module, right }` components already use — /sp-architect, reopens D2 (and D3 for the rights record's key space).

#### 2. mismatch — the same person and right answer "no" in the panel and "yes" at the route, because the published gate type promises a whole request

Seam: component → plugin → host gate (S6 against S1) · Scenario: T6, steps 1-3
At that step: the panel builds `req = { user: ana, headers, payload }`; a gate that reads `req.searchParams` (or `req.i18n`, `req.locale`, `req.routeParams`) throws TypeError → caught → `false`; at the route the real `PayloadRequest` → `true`.
Guarantee (published `TranslatorGate` JSDoc): "`req` is the whole request" · Assumption at S6: three fields are enough.
Consequence: `ana` (admin) sees no Export button but the route answers her 200; the log says only "Access gate threw". Today this asymmetry is internal (`askFromThePanel` JSDoc) and covers the plugin's own controls; D4 makes it contract for every module right a host writes a gate for.
Decision needed: which shape does a gate receive — narrow `TranslatorGate`'s `req` to what the panel can supply, or keep the whole request and publish that a panel call carries only `payload`, `user`, `headers` — /sp-architect, reopens D4.

#### 3. mismatch — a slot's mandatory `right` is advisory, and a column has none: the plugin hands a check, it does not withhold the component

Seam: plugin → payload-admin → hand-written component (S4, S5) · Scenario: T2, steps 4-6; breaker R7
At that step: `serverProps = { mayUse: check(audit.exportAudit), basePath }`. A server component that never calls `props.mayUse` renders for `ed`. A client component gets no `mayUse` (Payload drops `serverProps`), so calling it throws during render. An `addColumn` cell gets no check at all; a server-component cell reading audit rows through the Local API (default `overrideAccess: true`) shows them to `ed` on every row.
Guarantee: "injects `mayUse` bound to the slot's right" · Assumption (from `addSlot({ right })`, mandatory like `addRoute({ right })`, which *is* enforced): "my slot is shown only to holders of `right`".
Consequence: data the `exportAudit` route refuses `ed` with 403 reaches `ed` through the admin; a client component breaks the list view instead of hiding.
Decision needed: does the plugin enforce the slot's right (render the component only when the check passes, which would also let a client component be slotted), and does a column take a right too — or does the right stay advisory and the API say so — /sp-architect, reopens D4.

#### 4. mismatch — a hook named "after save" runs before the save commits

Seam: run-chain → hand-written module (S9) · Scenario: breaker R4
At that step: chain `[provenance, document-translation, audit, glossary]`; `audit.afterSave` writes `{ posts/1, de, "translated" }` outside the run's transaction; `glossary.afterSave` throws inside the transaction on each of 3 attempts; the `de` save rolls back each time.
Guarantee (hook contract text): writes outside the transaction stay; "the retry calls you again; that replay is the reconciliation" · Assumption (from the name `AfterSave`): the save happened.
Consequence: stored audit says `posts/1 de` translated (once with an idempotent upsert, three times without), while `posts/1` has no `de` content and the run is failed. When retries run out, no replay ever comes to reconcile.
Decision needed: what `afterSave` promises — after the save commits (and a later member cannot undo it), or "after the save, inside the attempt", with a name and text that say so and an outcome the module can learn — /sp-architect, reopens D7.

#### 5. guard-gap — the duplicate-route check compares exact strings; a parameterized route listed earlier silently answers a built-in route

Seam: plugin → payload-router (S2, S7) · Scenario: T4, steps 3-5; breaker G-c
At that step: `modules: [glossary, documentTranslation(...)]`; keys `get /translator/:term` and `get /translator/list-state` differ, so both are accepted; Payload's router takes the first `find` match, so GET `/api/translator/list-state` → glossary's wrapper (right `translate`) with `routeParams = { term: "list-state" }`. `/audit` and `/audit/` are also accepted as two routes and match the same URLs. A host endpoint with a pattern (`get /translator/:x`) shadows the same way, and abilities (S11) still report the shadowed built-in as served.
Guard: D2 "a second route on the same method and path refuses" and build step 1's signal "the set of method and path pairs is identical" — neither sees pattern overlap.
Consequence: the status column shows glossary JSON or nothing, for every user, decided only by the order of `modules`. On growth, every plugin release that adds a literal route can be shadowed in hosts that changed nothing.
Decision needed: refuse a route whose pattern overlaps another plugin route (or forbid a parameter in the first segment under `basePath`), and/or register built-in routes before hand-written ones — /sp-architect, reopens D2.

#### 6. guard-gap — the unexported symbol is reachable through any built-in module object, even by an ordinary spread

Seam: plugin → built-in module (S10) · Scenario: T7, steps 1-3; breaker R2
At that step: `Object.getOwnPropertySymbols(documentTranslation({ access }))` returns `[BUILT_IN]`; and a host who writes `{ ...documentTranslation({ access }), name: "dt-audited", afterSave: logIt }` copies `[BUILT_IN]` without meaning to. Either object is treated as built-in and receives `internals` (translationProvider, taskRunnerFactory, schemaMap …); whether the plugin then calls the top-level `afterSave` or only `[BUILT_IN].chain` is unstated, so `logIt` may silently never run.
Guard: D5 "the closed `exports` map makes the symbol unreachable" and the boot test "a hand-written module's setup receives exactly four keys" — the test uses a module without the symbol, so it stays green.
Consequence: a third-party package calls the provider outside any right and depends on internals D5 calls reversible; the host's next plugin upgrade breaks it, so the internals become contract in practice (CT3). The spread host gets no audit rows and no error.
Decision needed: keep the internals off the module object (a plugin-private registry keyed by the built-in instance), and say what a spread built-in is — /sp-architect, reopens D5.

#### 7. growth — module names are one flat namespace shared by host modules, third-party packages, built-ins and the internal `provenance`; the plugin adding a module breaks hosts

Axis: G-c rows 4-5; G-a row 3
Counts: each new module must differ from every listed name plus `"provenance"` (3 → 4 names checked at the 3rd addition, and any key the right table reserves, finding 1). A plugin minor that ships `reviewQueue`, or prepends another internal module, refuses startup in every host whose own or third-party module already has that name.
Consequence: an upgrade the version story calls additive ("the contexts gain methods, the module and component interfaces gain optional members") fails the host at boot with "two modules are named …", naming a module the host may never have listed.
Decision needed: reserve the plugin's names (a prefix, or a separate space for built-ins and internals), or declare that a new built-in or internal module name is a major — /sp-architect, reopens D1.

#### 8. unstated — the published hook text omits "one instance serves every concurrent run"; the class form invites per-run state on `this`

Seam: run-chain → hand-written module (S9) · Scenario: T8, steps 1-3
At that step: `this.seen = 12` (run A), `this.seen = 3` (run B), A's `afterSave` logs `posts/1 de → 3`.
Relies on: the sentence "one instance serves every concurrent translation" lives only on the internal `ModuleState`/`ChainMember` docs; D7's hook contract text lists replays and idempotency, not concurrency.
Consequence: stored audit rows carry another run's values; no error anywhere.
Decision needed: none — build-time note: the published hook text carries the concurrency sentence and points at `moduleState`.

#### 9. unstated — `rightCheck(right)` is not in the startup refusal list

Seam: hand-written module → plugin (S2) · Scenario: T1, step 3
At that step: `ctx.rightCheck("exprtAudit")` during `setup`; unrefused, the gate is `undefined`, the call throws, `holdsCapability` logs "Access gate threw" and answers `false` to everyone.
Consequence: the handler refuses every caller with 403 and the log names no right.
Decision needed: none — build-time note: `rightCheck` with an unknown or another module's right refuses at setup like `addRoute`, with a boot test in D2's guard list.

#### 10. mismatch — two slots with the same path, slot and export name collapse to the first, whatever their right or props

Seam: plugin → payload-admin (S4) · Scenario: T2, step 3; G-b row 4
At that step: key `beforeListTable /components/ExportButton#`; a second `addSlot` with right `"translate"` and props `{ kind: "preview" }` is skipped.
Guarantee: "the same slot component twice is deduplicated (componentKey)" — a key written when `serverProps` held nothing a caller chose · Assumption: each `addSlot` is one control.
Consequence: the second control never renders, silently; with the order reversed, the kept control asks the other right.
Decision needed: none for the shape — build-time note: refuse a second slot with the same key but a different right or props instead of skipping it (gate (d)).

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why — smell or step |
|---|---|---|---|---|---|---|
| G-a hand-written module | `audit`, then `glossary` | 2 → 2 (new unit, host `modules`); plugin 0 | none | 1 (`modules`) | entangled (namespace only) | names checked 3 → 4 incl. hidden `provenance` (F7); pattern routes ordered against every module (F5) |
| G-b hand-written component | `ExportButton`, then `AuditCell` + second slot | 2 → 2 (new unit, host `components` + import map); plugin 0 | none | 1 (`components`) | registered | dedup key collapses same-path slots (F10) |
| G-c built-in module | `reviewQueue()`, then an internal prepended module | 3 → 3 inside the plugin (factory, internals bag, ENDPOINTS/Abilities/deriveAbilities/cache read) + hosts outside it | Abilities wire type (S11), both sides | 4 across S11 | entangled | every release can break hosts by name (F7) or by route order (F5) |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Central switch | built-in endpoint names kept in ENDPOINTS (server) and `Abilities` (admin), while hand-written modules answer the same question ("is my route there?") with `needs` | 1 list on both sides of S11 | 2+ parts or both sides of a seam | G-c's 4 central edits; not a runtime finding — whether built-in controls move to `needs` is a question for a later design |
| Orphan value | module name namespace (table 3) — no owner but a startup check; read as moduleState key, right-table key, `needs`, `{ module, right }` | 4 readers, writers in 3 deploy units (host, third party, plugin) | a shared value with no owner | F1, F7 |

### Seams that held

| Seam | Scenarios run through it | Result |
|---|---|---|
| S2 setup / S7 route wrapper (exact paths) | T1 | 401 → named right → handler; gate throw → 403; handler throw → sanitised 500 |
| S3 `needs` | T3 | component without its module refuses at boot (defect 7 closed) |
| S8 host route, exact key | T4 steps 1-2 | host wins, as the design documents (defect 8 open) |
| S9 replays | T8, breaker R4 | replay and idempotency stated; concurrency (F8) and commit timing (F4) are the gaps |
| S1 throwing / async setup | (cut, stated) | buffered builder writes nothing |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| R3 host `post /translator/enqueue` shadows the built-in, unguarded, abilities still true | table 4 S8: "host wins, `addRoute` JSDoc says so; defect 8 open" — the route served is the host's own; the abilities half is folded into F5 |
| R5 host's own `beforeListTable` entry with the same path | table 4 S4: dedup is over the plugin's contributions; a host entry rendering without `mayUse` is the host's own config |
| R5 variant `exportName` missing vs `"default"` renders twice | cosmetic; folded into F10's note (key normalisation) |
| R6 panel user without `_strategy` → channel not `session` | not a model break: moved to Not knowable (depends on Payload's `ServerProps.user`) |
| G-b column name clash with managed fields | design gate (c): "a column name clash" refuses (`CollectionFieldClashError`) |
| Unlisted axis: a new access channel | table 4 S1: `TranslatorChannel` maps every unknown strategy to `other`, so no gate's `session` test widens; gates need no edit |

### Open questions

1. A1 — who owns the module name namespace, and is `"provenance"` reserved? — scenarios: G-a, G-c · assumed: one flat space checked by `refuseDuplicateNames`.
2. A2 — do slot `props` merge into `serverProps` beside `mayUse`? — T2 · assumed: yes (the reserved `mayUse` key implies it).
3. A3 — may one module instance's hooks run concurrently? — T8 · assumed: yes (internal `ModuleState` doc says so).
4. A4 — does the plugin withhold a slot component when the check fails? — T2 · assumed: no (the design injects `mayUse` only).
5. A5 — how a bare `right: "translate"` resolves when the module has a right of that name — T5 · assumed: unstated.
6. For a spread built-in, which hooks run: top-level or `[BUILT_IN].chain`? — T7 / breaker R2.

### Not knowable from the model

- Whether `ServerProps.user` carries `_strategy` for every auth strategy, so a panel check computes the same channel as the route — settle by reading Payload's `initReq` / a spike logging `props.user._strategy` in a slot.
- Whether Payload's router matches `/audit/` to `/audit` (non-strict path-to-regexp) — settle by a test against `handleEndpoints`.

### Scenarios

| # | Name | Kind | Start | Trigger |
|---|---|---|---|---|
| T1 | Audit module: setup and a guarded call | path | host: `access.translate = isStaff`; `modules: [documentTranslation({access: dtAccess}), auditTrail]`; `auditTrail = { name: "audit", rights: { exportAudit: isAdmin }, setup: ctx => ctx.addRoute({ method: "get", path: "/audit", right: "exportAudit", handler }) }`; basePath `/translator`; user `ed` (staff, not admin), session | boot; then `ed` and `ana` (admin) GET `/api/translator/audit` |
| T2 | Export button: slot + right check in a server component | path | as T1; `components: [exportButton]`, `addSlot({ slot: "beforeListTable", component: { path: "/components/ExportButton" }, right: { module: "audit", right: "exportAudit" }, props: () => ({ basePath }) })`; managed `posts`, `pages` | `ed` opens `/admin/collections/posts` |
| T3 | Component listed without its module (defect 7) | edge | `modules: [fieldTranslation()]`, `components: [translateDocumentControl()]` (needs `["document-translation"]`) | boot |
| T4 | Same path, host route and a parameterized module route | edge | host `endpoints: [{ method: "get", path: "/translator/audit", handler: hostAudit }]`; and a second host whose `modules: [glossary, documentTranslation(...)]`, `glossary` route `{ method: "get", path: "/:term", right: "translate" }` | GET `/api/translator/audit`; GET `/api/translator/list-state?collection=posts` |
| T5 | A module right named `translate` | actor | `glossary = { name: "glossary", rights: { translate: isAdmin, edit: isAdmin }, setup: ctx => ctx.addRoute({ method: "post", path: "/glossary", right: "translate", handler: writeGlossary }) }`; `access.translate = isStaff` | `ed` (staff) POST `/api/translator/glossary` |
| T6 | Gate written against the whole request, asked from a panel | mismatch / actor | host gate `exportAudit = ({ req }) => req.user?.role === "admin" && req.searchParams.get("scope") !== "all"` (or reads `req.i18n`, `req.locale`) | `ana` (admin) opens posts list (T2's slot) and then GET `/api/translator/audit` |
| T7 | Built-in internals reached from outside | knowledge | `const dt = documentTranslation({ access: dtAccess })` in a third-party package `x-audit` | `x-audit` builds its module from `Object.getOwnPropertySymbols(dt)` |
| T8 | Class-form module, two concurrent runs | interleave | `class AuditTrail { seen = 0; async beforeTranslation(s) { this.seen = Object.keys(s.sourceData).length; return {} } async afterSave(s) { await log(s.target, this.seen) } }`; runner concurrency 2 | run A (posts/1, de, 12 keys) and run B (pages/7, fr, 3 keys) overlap |

Cut: `failure` of a throwing `setup` (the design's gate (b) states it; buffered builder writes nothing — no seam left half-done); `cold` start with an import map missing the hand-written path (stated in the design: Payload warns, slot renders nothing).

### Traces

**T1 — audit path**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | builds right table | `{ plugin: { translate: isStaff }, "document-translation": dtAccess, audit: { exportAudit: isAdmin } }` | table immutable | S1: names unique, gates functions | non-function → TranslatorConfigError (stated) |
| 2 | plugin → audit | `setup(ctx)` with a fresh 4-key ctx | ctx `{ settings: { basePath: "/translator" }, collections: ["posts","pages"], addRoute, rightCheck }` | — | S2 | throw → TranslatorConfigError naming `audit`, nothing applied |
| 3 | audit → plugin | `addRoute({ get, "/audit", "exportAudit", handler })` | key `get /translator/audit` | route list += 1 | S2: right is own key → accepted | unknown right → refuse (stated). `rightCheck("exprtAudit")` (typo) inside setup: **not in the refusal list** — UNSTATED whether it refuses at setup or returns a check that always says false (gate undefined → TypeError → logged "Access gate threw" → 403 forever) |
| 4 | plugin | `applyTo`: appends route behind wrapper | `config.endpoints[...] = { get, "/translator/audit", wrapped }` | registered | S8: host has no such key | — |
| 5 | router → wrapper | `ed` GET `/api/translator/audit` | `req.user = ed` | — | S7 first match | — |
| 6 | wrapper | 401? no; gate `isAdmin({ req, channel: "session" })` → false | 403 | `ed` sees 403 | S2 | gate throws → 403 (logged) |
| 7 | wrapper | `ana` → true → `withErrorHandler(handler)` | `Response.json({...})` 200 | `ana` sees JSON | S7 | handler throws → 500 sanitised |

End: held.

**T2 — export button**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | after all setups, `attach(ctx)` | ComponentContext (settings, addSlot, addColumn) | — | S3 | — |
| 2 | exportButton → plugin | `addSlot` | `{ beforeListTable, { path: "/components/ExportButton" }, { audit, exportAudit }, props }` | slot buffered | S3: `audit` listed, has `exportAudit` → ok | unlisted → refuse (stated) |
| 3 | plugin | `applyTo`, per managed collection | posts: `beforeListTable += { path, serverProps: { mayUse: check(audit.exportAudit), basePath: "/translator" } }`, pages: same | config written | S4 dedup key `beforeListTable /components/ExportButton#` | a second `addSlot` with the same path+exportName+slot but another right/props is **skipped** (S4 key ignores serverProps) |
| 4 | payload-admin ⇥ ExportButton | resolves via import map, server component | props `{ payload, user: ed, mayUse, basePath }` | — | S5 | client component → `mayUse` dropped → `props.mayUse` undefined → calling it throws during render |
| 5 | ExportButton → plugin | `mayUse({ payload, user: ed, headers: await headers() })` | cast `{ user: ed, headers, payload } as PayloadRequest` → `isAdmin({ req, channel: "session" })` → false | — | S6 | — |
| 6 | ExportButton | renders null | `ed` sees no button | — | **A4: the component, not the plugin, enforces the slot's `right`** | a component that never calls `mayUse` renders for `ed` (and any server-side data it reads with the Local API, default `overrideAccess: true`) — UNSTATED: the slot's mandatory `right` is advisory; the route's `right` (T1 step 6) is enforced |

**T3 — defect 7** — boot: `needs: ["document-translation"]`, listed names `["field-translation"]` → TranslatorConfigError naming the component and the missing module. Held (GUARD: D4 boot test).

**T4 — host route and pattern overlap**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | `applyTo`: `get /translator/audit` already in host endpoints → skipped | plugin route list still contains it | `config.endpoints`: host route only | S8 (documented, defect 8 open) | — |
| 2 | router | GET `/api/translator/audit` → host's handler | no 401/right wrapper | host's response | S8 | module's handler unreachable; ExportButton fetches host data. Documented (open question in design). |
| 3 | plugin (2nd host) | `glossary` setup first: `addRoute(get "/:term")` → key `get /translator/:term`; then documentTranslation `get /translator/list-state` — keys differ → accepted | `config.endpoints = [..., get /translator/:term, ..., get /translator/list-state]` | — | S2: "same method and path refuses" — exact string only | — |
| 4 | router | GET `/api/translator/list-state` → `find` first match: `/:term` matches `{ term: "list-state" }` | glossary's wrapper: right `translate`, glossary handler | glossary answers; status column cell receives glossary's JSON | S7 first match | **GUARD MISSED**: the duplicate check does not see pattern overlap; the built-in status column breaks for every user, silently; order depends on the host's `modules` order |
| 5 | plugin | abilities derived from plugin route list | `abilities.translate: true` though a host `post /translator/:x` could shadow `post /translator/enqueue` | admin offers the control | S11 | admin offers a control a different handler answers |

**T5 — module right named `translate`**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | plugin | right table | `{ plugin: { translate: isStaff }, glossary: { translate: isAdmin, edit: isAdmin } }` | — | S1 | no refusal stated for a module right named `translate` |
| 2 | glossary → plugin | `addRoute({ post, "/glossary", right: "translate" })` | bare string `"translate"` | — | S2: `"translate"` or a key of own `rights` — both match | **UNSTATED (A5)**: which gate |
| 3a | wrapper (plugin-first) | `isStaff(ed)` → true → `writeGlossary` | `ed` writes the glossary | stored glossary entry by `ed` | — | the module author meant admin-only: wrong person writes |
| 3b | wrapper (module-first) | `isAdmin(ed)` → false → 403 | — | — | — | then a module can never ask the plugin's `translate` once it names a right `translate` |

**T6 — gate asked from a panel**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | ExportButton → plugin | `mayUse({ payload, user: ana, headers })` | `req = { user: ana, headers, payload }` (no `searchParams`, `i18n`, `locale`, `routeParams`, `transactionID`) | — | S6 | — |
| 2 | gate | `req.searchParams.get(...)` → TypeError | thrown | caught → false, logged "Access gate threw" | S1: "`req` is the whole request" | **MISMATCH**: `ana` sees no button |
| 3 | router → wrapper | `ana` GET `/api/translator/audit` with the real request | gate → true | `ana` gets 200 | S7 | panel says no, route says yes for the same person and right |

**T7 — internals from outside**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | x-audit | `const [sym] = Object.getOwnPropertySymbols(dt)` | the BUILT_IN symbol | — | S10: "the closed exports map makes the symbol unreachable" | — |
| 2 | x-audit | exports `{ name: "x-audit", [sym]: { setup(ctx, internals) { keep(internals.translationProvider) } } }` | — | — | — | — |
| 3 | plugin | treats x-audit as built-in, passes `internals` | translationProvider, taskRunnerFactory, schemaMap … reach x-audit | x-audit calls the provider directly, outside any right | S10 | **GUARD MISSED**: the D5 guard tests a module *without* the symbol; a later internal refactor (D5 "reversible") breaks x-audit at the host's next plugin upgrade |

**T8 — class instance across runs**

| # | Part | Does | Crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | run-chain → AuditTrail | A: `beforeTranslation` (12 keys) | `this.seen = 12` | instance seen 12 | S9 | — |
| 2 | run-chain → AuditTrail | B: `beforeTranslation` (3 keys) | `this.seen = 3` | instance seen 3 | S9 | — |
| 3 | run-chain → AuditTrail | A: `afterSave` | `log(posts/1 de, 3)` | audit row wrong for A | **UNSTATED (A3)**: published hook text says replay-safe, not "one instance serves every concurrent run; per-run state goes in `moduleState`" (that sentence lives only on the internal `ChainMember`) | stored audit count of run A is B's |

### Growth traces

**G-a hand-written module: `audit`, then `glossary`**

| # | Part | Must change | Because it knows | Seam contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | new module unit | write it | — | no | flat |
| 2 | host-config | append to `modules` (+ its rights via the module's own factory) | the list of modules | no | flat |
| 3 | new module | choose a `name` unique against every module the host lists **and** `"provenance"` and every future built-in name | the flat name namespace (A1) | no | grows (checks each existing name, including ones the host never listed) |
| 4 | new module (glossary) | if its routes use patterns, its place in `modules` must be ordered against every other module's literal paths | first-match routing (T4) | no | grows |
| 5 | new module (glossary) | must not name a right `translate` (T5) | the plugin's own right name | no | flat |

Plugin edited: 0 of 9 parts. Central points: `modules` (host). Existing instances checked: names 3 → 4; route order against 2 → 3 modules.

**G-b hand-written component: `ExportButton`, then `AuditCell` + a second ExportButton slot**

| # | Part | Must change | Because it knows | Seam contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | component unit + server component file | write | — | no | flat |
| 2 | host-config | append to `components`; regenerate import map | the list of components; Payload import map | no | flat |
| 3 | component | `needs` its module by name | the module's name | no | flat |
| 4 | component (2nd) | a second slot on the same `path`/`slot` with other right/props is skipped (dedup ignores serverProps) → must use another file or exportName | the dedup key of S4 | no | flat |

Plugin edited: 0. Class `registered`.

**G-c built-in module: `reviewQueue()` with its own control, then an internal prepended module**

| # | Part | Must change | Because it knows | Seam contract changes? | Grows? |
|---|---|---|---|---|---|
| 1 | composition factory | new module + component | — | no | flat |
| 2 | internals bag (S10) | add the factories it needs | which internals each built-in reads | internal only | flat (append) |
| 3 | ENDPOINTS table, `Abilities` wire type, `deriveAbilities`, admin cache consumer | add a named ability if its control should hide when the route is absent | built-in endpoint names on both sides of plugin→admin | yes, wire type on both sides | flat (append), 4 central points across S11 |
| 4 | every host whose own module already uses the new built-in's name | breaks at startup on upgrade (`refuseDuplicateNames`) | the shared namespace | yes (host-visible) | grows with the number of third-party/host modules in the wild |
| 5 | internal prepended module (2nd) | same as 4, without the host ever listing it | the shared namespace | yes | grows |

### Next

`/sp-architect` on this slug — reopens D1, D2, D4, D5, D7 (findings 1-7); findings 8-10 are build-time notes for build steps 1-2.
