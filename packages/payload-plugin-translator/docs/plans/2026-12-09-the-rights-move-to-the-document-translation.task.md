Build step: ./2026-12-09-the-narrow-module-context.design.md #3

# The rights move to the document translation (build step 3 of the narrow module and component context)

## Requirements / Task restatement

The design `./2026-12-09-the-narrow-module-context.design.md` decided that a module's rights are a
required factory parameter, exposed as named data and referred to by `{ module, right }`
everywhere (D3), and sequenced five build steps. This contract is **build step 3 only**: "The
rights move". Its design-level requirement is R9 (the shape of a module's rights is decided, with a
rejected alternative); the step's `covers` line is "R9". Steps 1 and 2 are built and committed
(`./2026-12-09-modules-run-on-the-narrow-context.task.md`, commit 2834540ec;
`./2026-12-09-components-run-on-the-narrow-context.task.md`, commit 6cffd95bc). This contract adopts
the design, its seam-trace report (`./2026-12-09-the-narrow-module-context.seam-trace.md`) and the
code of both steps as settled input.

What the step builds:

- `documentTranslation({ access })`, with `access: DocumentTranslationAccess` required, holding
  `translateInBulk`, `publish` and `manageJobs`; the three gates are copied once, at the call, into
  the module's frozen `rights`;
- the shim step 1 left, `rightsFromAccess` (the built-in `documentTranslation()` reading its rights
  from the plugin's four-key `access`), removed, so a built-in and a hand-written module give their
  rights to the right table the same way;
- `TranslatorAccess` narrowed to `{ translate }`; `TranslatorCapability`, `EVERY_CAPABILITY` and
  `capabilities.ts` deleted with their last reader;
- `refuseAnUnusableConfig` checking `translate` and refusing a JavaScript host that still calls
  `documentTranslation()` without its rights, each message naming the new place;
- the scenarios, pins, fixtures and JSDoc that D3 lists as changed in this step, with the built-in
  references spelled `{ module: "translator:document-translation", right: "translateInBulk" }` and
  the like;
- the drafted `DEPRECATIONS.md` and README lines for the parent's step 5 (this file carries the
  text; neither document is edited).

What step 1 and step 2 handed on to this step, and where it lands here:

- step 1 note (a), a module `name` read at several points of `setUpModules`, so a getter could
  present two names: AC9;
- step 1 note (b), the shim reading `access` once where `holdsCapability` read it per request:
  gone with the shim (AC5, AC6);
- step 1 note (c), no test for `enqueue-list` answering 403 when only `translate` is granted: AC4;
- step 2's amendment of the `TranslatorGate` JSDoc for the panel request: written in step 2; step 3
  amends only what its own narrowing changes, which is nothing in that block (AC13);
- step 2's README text for the repeated auth strategy, and the design's three other README lines:
  drafted below, not written.

Not in this step: any new name in `src/index.ts` or an entry point, including
`DocumentTranslationAccess` (D9: steps 1 to 3 change nothing published; D8 and G2 publish the name
in step 5); the `/module` subpath (step 4); the README and `DEPRECATIONS.md` edits themselves
(the parent's step 5); behaviour defects (the bulk routes' `translate` question stays open).

## What already exists — platform · installed · project · verdict

- Platform and installed libraries: nothing new is needed. `Object.freeze` and own-key copying are
  the language; Payload is untouched by this step.
- Project: `RightTable.ts` (a frozen own-key map with one resolver, refusing a gate that is not a
  function and an unknown or foreign reference), `rights.ts` (`TRANSLATE`, `TRANSLATE_IN_BULK`,
  `PUBLISH`, `MANAGE_JOBS` as references), `registerBuiltIn` and `rightsFromAccess`
  (`builtInRegistry.ts`, `setUpModule.ts:53`, `documentTranslation.ts:22`), `refuseAnUnusableConfig`
  (`plugin.ts:149`) and the boot harness `bootWith.ts` (`boot`, `find`, `requestBy`, and an
  `everyone` fixture with four keys) are reused. Four tests already pin the D3 guards at step 1's
  level (`rightTable.boot.test.ts`: a right named `translate` resolves to the module's gate,
  `constructor`, `__proto__` and `toString` find nothing, a mutated `rights` object has no effect,
  a gate that is not a function refuses); step 3 keeps them green under the narrowed `access` and
  adds the built-in side. `accessTakesFourGates.pins.ts` is the file the new pins replace.
  `everyRegisteredRouteIsGuarded.test.ts`, `registeredPairs.baseline.test.ts`,
  `builtInRoutes.pin.test.ts` and `theAdminIsToldWhatRegistered.test.ts` pin that no route moved.
  Readers of the four-key object: `plugin.ts` (the JSDoc, the example, the refusal),
  `PluginConfigBuilder` and `ConfigTimeContext` (the type of `access`, read only for `translate`),
  `setUpModules` (the shim), the client stub world (`createStubRoutes.ts`,
  `inProcessFetch.fixture.ts`), about 25 test files, the G1 scenarios, and `apps/dev` and `apps/cms`
  (`access.policy.ts`, `lib/plugins/index.ts`, `devToggles.ts`, `bootTestPayload.ts`, one
  integration test).
- Verdict: the step extends existing seams (the right table, the built-in registry, the refusal
  function); the design supplies the one new type and the factory parameter.

## Decisions

Placement and abstractions are decided by the design and adopted. Decisions this contract adds:

- **Scope is the design's step 3 as written, with its guards and the inherited items.** Chosen: D3's
  "Guarded by" list for the part that needs `documentTranslation({ access })`, the step's own signal,
  and the three handed-on notes. Lost: splitting the type narrowing from the factory change. It
  loses because the design says the step reverts as one unit, and a narrowed type with the old
  factory (or the reverse) leaves a tree whose rights have two homes.
- **The three gates are copied at the factory call, frozen, and checked there.** Chosen:
  `documentTranslation(options)` reads `options.access`, refuses unless the call holds all three keys
  as functions, and puts a frozen record of exactly those three own keys on the module as `rights`.
  Lost: copying at setup only (the table's copy), and checking only at setup or in
  `refuseAnUnusableConfig`. It loses because the call is the line the old host left wrong, so a
  refusal there names the line, and a copy at the call also closes the gap between the call and the
  plugin's setup in which a host could change its object. The right table still copies again at
  setup for hand-written modules; the built-in's `rights` reaches it by the same path as theirs.
- **Only the three named keys are read from the object passed to `documentTranslation`; extra keys
  are ignored, not refused.** Chosen: the factory reads `translateInBulk`, `publish` and
  `manageJobs` by name. Lost: refusing extra keys. It loses because the natural migration is to pass
  the old four-key object to the factory, and refusing it would stop a host that moved correctly;
  an object literal with an extra key already fails to compile.
- **Plugin-level keys beyond `translate` are ignored, not refused.** Chosen: `refuseAnUnusableConfig`
  checks `access.translate` and nothing else about `access`. Lost: refusing a stale
  `translateInBulk`, `publish` or `manageJobs` at the plugin level. It loses for the same reason, a
  host passing one object to both places is correct; the module's gate is the only one asked, which
  AC10 tests so that a stale key cannot be mistaken for a grant.
- **`TranslatorCapability`, `EVERY_CAPABILITY` and `capabilities.ts` are deleted.** Chosen: delete,
  with the proof that nothing else reads them (a grep, AC5). Lost: keeping a one-member union. It
  loses because the references in `rights.ts` already name each right and a union of one name has no
  second reader. The client stub world, the only other reader, names its own routes' rights in its
  own test support.
- **`DocumentTranslationAccess` lives in `src/types/DocumentTranslationAccess.types.ts` and is not
  published in this step.** Chosen: beside `TranslatorAccess.types.ts`, imported by the factory by
  path. Lost: adding it to `src/index.ts` now. It loses because D8 and G2 publish it in step 5, the
  published-set guard is pinned to the list as written there, and D9 keeps steps 1 to 3 from
  changing the published names. The G1 scenarios therefore write the module's access inline in this
  step, and step 5 swaps in the name.
- **The `TranslatorGate` JSDoc is not touched.** Chosen: leave the block as step 2 wrote it. Lost:
  re-amending it for the panel request, as the design's step text reads. It loses because its
  signature is unchanged and step 2 already states the panel request there.
- **Tests that fail only because their fixture has four keys are ported, not loosened.** Chosen: move
  the fixture and keep every assertion; where an assertion goes with the code it tested, the removed
  case is named with the test that holds it now (AC19). Lost: rewriting assertions to match the new
  shape. It loses because the grants those tests pin are the product.
- **Test doubles are named, and each scenario below has one that can express it.** Chosen: four.
  (a) The plain-config boot of `bootWith.ts`, extended with a `documentAccess` option for the
  module's gates (the default stays "everyone") and one named cast, `fromJavaScript`, that lets a test
  hand the factory or the plugin an input the types forbid; no `as never`. (b) Type pins, checked by
  `check-types`. (c) A real Payload in `apps/dev` (sqlite), through `bootTestPayload` with the same
  `documentAccess` option, for the route answers through `handleEndpoints`. (d) The running dev app,
  signed in, for what only a render shows. Lost: unit-level fakes for the real route answers. It
  loses because the 403 on `enqueue-list` and the hidden dashboard are statements about the wrapper
  and the router together.
- **No `[blocking]` question is open.** The undecided assumptions are carried below as non-blocking
  with the design's choice, or the choice made here, as the recommended answer.

### Scenario -> criterion -> double

Scenario ids are those of the design's review report (round 4 down to round 1). Scenarios about
routes, prefixes, the router, hooks or the panel are steps 1 and 2 and are listed as out.

| Scenario | Inside step 3 | Criterion | Double |
|---|---|---|---|
| U5 / T5 / F1 a right named `translate` on a hand-written module, steps 1 and 2 (the module's gate answers, the plugin's is not asked) | yes, re-run under the narrowed `access` and extended to the built-in | AC6, AC4 | (a) |
| U5 step 3 a host module named `translator` refuses | no, step 1; stays green | AC19 | (a) |
| U1 / T1 / F9 a typo, an unknown or a foreign reference refuses at setup | partly: step 1's cases stay green; the built-in side (an unanswered right) is new | AC2, AC6 | (a) |
| U6 / T7 / F6 a built-in copied, reflected or renamed | yes, for the module that now carries `rights` | AC8 | (a) |
| S1 host-config to plugin: `{ access: { translate }, modules, components }` | yes | AC1, AC3, AC12 | (a), (b) |
| G1 the access scenario and the host-config scenario | yes | AC12 | (b) |
| Round-4 finding 8, the pinned map of built-in factory, routes and rights | yes, spelled with module references | AC10 | (a) |
| T4 / V8 / U7 / U8 hooks and afterSave | no, step 1 | none here | none here |
| W1-W7, V1-V7, U2-U4 routes, coverage, panel, locale | no, steps 1 and 2 | none here | none here |
| Growth G-a: moving a route between built-ins costs two host edits | no, a plugin-minor concern; the version story names it | none here | none here |
| Growth G-b, G-c, G-d | no | none here | none here |
| The bulk control and dashboard over `translateInBulk` (the component side of D3) | yes | AC7, AC15 | (a), (d) |
| The old four-key host and the real routes | yes | AC11, AC14 | (a), (c) |

## Acceptance Criteria

Commands run from `packages/payload-plugin-translator` unless a path says otherwise. "The access
tests" means `bunx vitest run <files named>`; each named file is created or rewritten by this step.
A criterion about something that must change fails on the untouched tree (its file does not exist,
or the old name is still found); the invariants (AC10, AC17, AC18, AC19, AC20) pass or hold their
recorded baseline now. The criteria that need a real Payload or a running app (AC14, AC15) start
`not-verified` and are run before the step closes.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R9 | The types say the new shape, and a pin fails when it stops being true: `TranslatorAccess` has exactly the key `translate`; `DocumentTranslationAccess` has exactly `translateInBulk`, `publish`, `manageJobs`, each a `TranslatorGate`; a plain function and a sibling plugin's gate (the whole request, nothing of ours) each compile for each key; a record missing any of the three keys of `DocumentTranslationAccess` does not compile, one case per key; `documentTranslation()` with no argument and `documentTranslation({})` do not compile; a gate answering a where-clause does not compile; `right: "translate"` as a bare string in `addRoute` and in `addSlot` does not compile; `TranslatorCapability` no longer exists | `bun run check-types` over the pins file `src/server/shared/access/__tests__/accessIsOneGateAndThree.pins.ts` (it replaces `accessTakesFourGates.pins.ts`; every `@ts-expect-error` is an expected error, so a pin that stops failing fails the type check); `grep -rn "TranslatorCapability" src` | the eight recorded lines and no other; the pins file holds one `@ts-expect-error` per form named here; the grep finds nothing |
| AC2 | R9 | A JavaScript host is refused at the call, naming the new place: `documentTranslation()`, `documentTranslation(undefined)`, `documentTranslation({})`, `documentTranslation({ access: {} })`, each of the three keys missing in turn, and each key set to a string and to `null` throw `TranslatorConfigError`; the message names `documentTranslation({ access })` and every unanswered right by name; a host's old four-key object is accepted, and the module's `rights` then holds exactly the three keys (the extra `translate` is not copied) | `bunx vitest run src/composition/modules/__tests__/documentTranslation.access.test.ts` (inputs the types forbid go through the `fromJavaScript` helper of `bootWith.ts`) | exit 0; a case per input named here, each asserting the error class and the two kinds of name |
| AC3 | R9 | The plugin's refusal checks `translate` and names where the rest went: `access` missing, `access` an empty object, `access.translate` a string, and the pre-capability shape `{ check }` each throw `TranslatorConfigError` before any route is built; the message names `translate` and says the other three rights are answered at `documentTranslation({ access })`; `modules` and `components` still refuse when missing, with the existing message; `{ translate }` alone builds with `modules: []` | `bunx vitest run src/__tests__/plugin.access.test.ts` (rewritten: the "names every capability" and "half a record" cases give way to these) | exit 0; each case runs |
| AC4 | R9 | The three rights are asked of the gates the host gave the module, and of no other: with the plugin's `translate` answering `true` and the module's `translateInBulk` answering `false`, `POST` of the `enqueue-list` route answers 403 and its handler body does not run, and the plugin's `translate` is not called; with only `translate` granted, `enqueue-list` answers 403 while a state read answers 200 (step 1 note (c)); `publish` and `manageJobs` keep their in-handler asks through the module's gates (`mayPublish`, `mayManageJobs` call the gate the host gave `documentTranslation`, once per request that asks); a refusal by the module's `translateInBulk` does not refuse a `translate` route; each gate is called with `{ req, channel }` only | `bunx vitest run src/server/modules/plugin-config/__tests__/documentTranslation.rights.boot.test.ts src/server/features/cancel/__tests__/handler.access.test.ts src/server/features/enqueue-translation/__tests__/route.test.ts src/server/features/__tests__/everyBodyRouteChecksTheBody.test.ts src/server/shared/access/__tests__/authorisedHandles.test.ts` | exit 0; the new file has a case per sentence here |
| AC5 | R9 | The shim and the four-key reader are gone: no `rightsFromAccess`, `TranslatorCapability`, `EVERY_CAPABILITY` or `capabilities.ts` in `src`; `registerBuiltIn` takes the module's `rights` (or none); `setUpModules` reads `member.rights` the same way for a built-in and a hand-written module and asks the registry only for `setup` and hooks; `PluginConfigBuilder.access` and `ConfigTimeContext.access` have the type `TranslatorAccess` with the one key | `grep -rn "rightsFromAccess\|TranslatorCapability\|EVERY_CAPABILITY" src --include='*.ts' --include='*.tsx'`; `ls src/server/shared/access/capabilities.ts`; `bunx vitest run src/server/modules/plugin-config/__tests__/builtInRegistry.test.ts` | the grep finds nothing; the `ls` finds no file; exit 0 |
| AC6 | R9 | The D3 guards hold under the narrowed `access`, for a hand-written module and for the built-in: a right named `translate` resolves to the module's own gate and the plugin's is not called; `constructor`, `__proto__` and `toString` find nothing, for a hand-written module and for a reference to `translator:document-translation`; mutating the object the host passed to `documentTranslation`, or the module's `rights`, after the call has no effect on the gate asked (the module's `rights` is frozen); a gate that is not a function refuses at setup for a hand-written module; an unanswered right in a hand-written module's reference names the right | `bunx vitest run src/server/modules/plugin-config/__tests__/rightTable.boot.test.ts src/server/modules/plugin-config/__tests__/documentTranslation.rights.boot.test.ts` | exit 0; the four existing cases run with `access: { translate }` and the built-in cases are added |
| AC7 | R9 | The component side resolves the module's gates and keeps their identity: the bulk dashboard's slot holds, as `serverProps.gate`, the very function the host passed as `translateInBulk` (same reference, not a copy); the translate control and the status column hold the plugin's `translate` function; listing the dashboard without `documentTranslation` refuses as before (step 2's `needs` refusal); the three built-in components' pinned right references and `needs` are unchanged | `bunx vitest run src/server/modules/plugin-config/__tests__/builtInComponents.pin.test.ts src/server/modules/plugin-config/__tests__/componentContext.boot.test.ts src/server/modules/plugin-config/__tests__/componentNeeds.boot.test.ts src/composition/components/__tests__/translationStatusColumn.test.ts` | exit 0; the identity assertions use `toBe` |
| AC8 | R9 | The built-in carries its rights as frozen data and nothing else is reachable: `Reflect.ownKeys(documentTranslation({ access }))` is exactly `["name", "rights", "setup"]`, with no symbol, the object and its `rights` frozen, and `rights` holding exactly the three keys; `fieldTranslation()` keeps `["name", "setup"]`; `{ ...dt, afterSave }` and `{ ...dt, name: "x-audit" }` still refuse as copies; two calls with different gates are two independent modules; listing both refuses as a duplicate name | `bunx vitest run src/server/modules/plugin-config/__tests__/builtInRegistry.test.ts` | exit 0; the keys compared with `toEqual` on the exact arrays |
| AC9 | R9 | A module's `name` is read once as far as the result is concerned (step 1 note (a)): a hand-written module whose `name` getter answers `"audit"` first and another value afterwards either boots with its route prefix, its right table key, its hook state key and every component `needs` check under `"audit"`, or refuses with `TranslatorConfigError`; it never boots with a mixed result | `bunx vitest run src/server/modules/plugin-config/__tests__/moduleNames.boot.test.ts` (a case added with a counting getter) | exit 0; the case asserts the four places agree |
| AC10 | R9 | No route moved and none changed its right: the registered method and path pairs equal the recorded baseline, no pair overlaps, each built-in route's right reference equals the pinned map (the three in-handler asks included), every registered route is guarded, and the admin is told exactly what registered; a stale plugin-level `translateInBulk`, `publish` or `manageJobs` (a JavaScript host passing one object to both places) is not read: with it set to `() => false` and the module's gates `() => true`, `enqueue-list` answers 200 | `bunx vitest run src/server/modules/plugin-config/__tests__/registeredPairs.baseline.test.ts src/server/modules/plugin-config/__tests__/builtInRoutes.pin.test.ts src/server/modules/plugin-config/__tests__/theAdminIsToldWhatRegistered.test.ts src/server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts src/server/modules/plugin-config/__tests__/documentTranslation.rights.boot.test.ts`; `git diff -U0 -- <the first four files>` | exit 0; the diff of the four holds fixture changes only and no removed `expect` |
| AC11 | R9 | The client stub world keeps both grants: with the stub routes built from the narrowed `access` plus the module's gates, `enqueue-list` is refused when `translateInBulk` refuses and every other stub route is refused when `translate` refuses; the stub names each route's right itself, with no capability union | `bunx vitest run src/client/entities/translation/__tests__/HttpTranslationRepository.test.ts src/client/widgets/bulk-translation-dashboard/ui/__tests__/BulkTranslationDashboard.server.test.tsx` | exit 0; the refusing cases run |
| AC12 | R9 | The G1 scenarios compile in the new shape: the access scenario declares `access: TranslatorAccess = { translate }` and the module's gates inline (no `DocumentTranslationAccess` import), the host-config scenario passes them to `documentTranslation({ access })`; nothing is added to the root's names | `bun run check-types`; `git diff --stat HEAD -- src/index.ts package.json` | the eight recorded lines and no other; the diff is empty |
| AC13 | R9 | The JSDoc says the shape: `TranslatorAccess` names the single right `translate`, says which routes and controls ask it (every built-in route and control except `enqueue-list`) and that the other three are answered at `documentTranslation({ access })`; `DocumentTranslationAccess` says what each of its three rights is asked for, that all three are required and have no default, and that a right is asked when the request is made, not when queued work runs; `documentTranslation` says its `access` is required; the `access` field and the example of `translatorPlugin` in `plugin.ts` show the one-key record and the factory call; the `TranslatorGate` block is unchanged by this step | `bunx vitest run src/__tests__/accessJsdoc.test.ts` (reads `src/types/TranslatorAccess.types.ts`, `src/types/DocumentTranslationAccess.types.ts`, `src/composition/modules/documentTranslation.ts` and `src/plugin.ts` for each sentence); `git diff -U0 -- src/types/TranslatorAccess.types.ts` | exit 0, each sentence a named assertion; no hunk of the diff touches the `TranslatorGate` block |
| AC14 | R9 | A real Payload answers as the boot does: through `handleEndpoints`, a signed-in user whose module `translateInBulk` refuses gets 403 from `POST {basePath}/enqueue-list` and 200 from `GET {basePath}/list-state/<slug>`; a user whom every gate admits gets 200 from both; a gate in the module's rights that throws refuses; the rest of the translator integration files still pass with `documentTranslation({ access })` | in `apps/dev`: `bun run test:integration:sqlite -- src/integration/translator/the-document-translation-rights-are-its-own.int.test.ts`, then `bun run test:integration:sqlite -- src/integration/translator` after `bunx turbo run build --filter=@focus-reactive/payload-plugin-translator` | exit 0 for both; local only, run before the step closes; the sweep's baseline is recorded by the first run, before any edit |
| AC15 | R9 | The walk in `apps/dev` shows what a user sees: for a user the module's `translateInBulk` refuses (a temporary switch in the dev policy), the translate control and the status column render and the bulk dashboard does not, and `POST /api/translator/enqueue-list` answers 403; for a user every gate admits, all three render; the switch is removed after | the dev app signed in as each user (`curl` with each session cookie from `POST /api/users/login`), `grep -c` of the three markers in the HTML of `/admin/collections/pages` and of one edit view, `curl -s -o /dev/null -w '%{http_code}'` of the enqueue-list route; the switch and any probe removed and `git status` clean of them, recorded in the closing note | the dashboard marker absent and the other two present for the refused user, 403 observed; all present for the other; local only |
| AC16 | R9 | The apps follow the new shape: `apps/dev` and `apps/cms` split their one four-key `translatorAccess` into the plugin-level record and the module's record, call `documentTranslation({ access })` at every site (`apps/cms/src/lib/plugins/index.ts`, `apps/dev/src/lib/translator/devToggles.ts`, `bootTestPayload.ts`, `the-panel-asks-as-the-route-does.int.test.ts`), and compile; the dev boot helper takes a `documentAccess` option; the guard-plugin policies they already use (`access.policy.ts` gates) still build the gates | `grep -rn "documentTranslation()" ../../apps/*/src`; after the plugin's build, `bun run check-types` in `apps/dev` and in `apps/cms` | the grep finds nothing; both type-checks report 0 errors, as now |
| AC17 | R9 | Where the drafts live is settled and the documents stay the owner's: this file carries the drafted `DEPRECATIONS.md` entry and the four README texts (below); `README.md` and `docs/DEPRECATIONS.md` are not changed by the step; after the build the closing note says whether each draft still matches the behaviour as built, and corrects the text where it does not | `git diff --stat HEAD -- README.md docs/DEPRECATIONS.md`; a read of the closing note | the diff is empty; the note holds one line per draft |
| AC18 | — | Files stay readable and placed as designed: `DocumentTranslationAccess.types.ts` exists in `src/types/` and holds only types; no file the step touches crosses a ceiling or joins the frozen list; `PluginConfigBuilder.ts` stays at or under its recorded size; the layers hold | `bunx vitest run src/__tests__/a-file-stays-small-enough-to-read.test.ts src/__tests__/a-types-file-holds-only-types.test.ts src/client/__tests__/layersHold.test.ts src/client/__tests__/lintZones.test.ts` | exit 0; no new entry in the frozen list |
| AC19 | — | No test outside this step turns red and no assertion is silently lost: the failing set after the step equals the recorded five; each test file removed or rewritten because the code it tested went (`accessTakesFourGates.pins.ts`, the "names every capability" and "half a record" cases of `plugin.access.test.ts`, the `capabilities` cases of any file) is named in the review log with the test that holds its assertion now | `bun run test`; `git diff -U0 -- '*.test.ts' '*.test.tsx' '*.pins.ts'` for removed or skipped cases | the failing tests are exactly the recorded five; every removed assertion has a named successor |
| AC20 | — | Nothing is published, no new type error or lint error, and the security policy holds: `src/index.ts` and `package.json` are unchanged; `check-types` reports exactly the eight baseline lines; lint reports 0 errors; `check-security` passes; the count of `security-allow` comments in `src` stays 28 | `git diff --stat HEAD -- src/index.ts package.json`; `bun run check-types`; `bun run lint`; `bun run check-security` from the repository root; `grep -rn "security-allow" src \| wc -l` | the diff is empty; the same eight lines; "0 errors"; "check-security: passed"; 28 |

## Pre-flight

Run on the tree at `a329625ef` (branch `refactor/translator-public-surface`, clean).

- AC1: the pins file `accessIsOneGateAndThree.pins.ts` does not exist, so no `@ts-expect-error` of it exists to fail; `grep -rn "TranslatorCapability" src` finds 10 lines now. Classification: change, fails now.
- AC2: `bunx vitest run src/composition/modules/__tests__/documentTranslation.access.test.ts` -> "filter ... No test files found" (exit 1); `documentTranslation()` is called 40 times in `src` today and works. Classification: change, fails now.
- AC3: `src/__tests__/plugin.access.test.ts` exists and passes today on the four-name message; the new cases do not exist. Classification: change, fails now once the file is rewritten (the case "names every capability" asserts four names the new message will not carry).
- AC4, AC6, AC10: `documentTranslation.rights.boot.test.ts` does not exist (exit 1); `rightTable.boot.test.ts`, `registeredPairs.baseline.test.ts`, `builtInRoutes.pin.test.ts`, `theAdminIsToldWhatRegistered.test.ts` and `everyRegisteredRouteIsGuarded.test.ts` pass today. Classification: AC4 and the built-in half of AC6 are change; AC10's four files and AC6's four existing cases are invariant on the recorded set, and must stay green through the fixture move.
- AC5: `grep -rn "rightsFromAccess\|TranslatorCapability\|EVERY_CAPABILITY" src` finds 16 lines now (6 + 10); `src/server/shared/access/capabilities.ts` exists. Classification: change, fails now.
- AC7, AC8, AC11: the named files pass today with their four-key fixtures; the identity and own-keys cases are new. Classification: change for the new cases, invariant for the rest.
- AC9: the counting-getter case does not exist. Classification: change; whether it fails on the untouched tree depends on the order of reads and is settled when the case is written, before the code (a case that passes untouched is rewritten until it can fail).
- AC12: `git diff --stat HEAD -- src/index.ts package.json` is empty now; the scenarios compile with four keys today. Classification: invariant for the diff, change for the scenario text.
- AC13: `src/__tests__/accessJsdoc.test.ts` does not exist (exit 1). Classification: change.
- AC14, AC15: the integration file, the `documentAccess` option and the switch do not exist, and the dev integration run is local and slow. Classification: change; both start `not-verified`; the integration sweep's baseline is taken by its first run, before the first edit.
- AC16: `grep -rn "documentTranslation()" ../../apps/*/src` finds 6 lines now; `bun run check-types` in `apps/dev` and in `apps/cms` reports 0 errors. Classification: the grep is change; the type-checks are invariant (0 errors).
- AC17: `git diff --stat HEAD -- README.md docs/DEPRECATIONS.md` is empty. Classification: invariant.
- AC18: the ceilings tests pass today. Classification: invariant; `DocumentTranslationAccess.types.ts` does not exist yet (change for that part).
- AC19: `bun run test` ends `Test Files  2 failed | 427 passed | 1 skipped (430)` and `Tests  5 failed | 5269 passed | 17 skipped (5291)`. The five failures are in `src/__tests__/public-surface/` (`the-published-set-is-written-down.test.ts` and `an-implementer-can-name-every-type.test.ts`): guards written ahead of the parent's layout step. Classification: invariant on the recorded set; the red state predates this step.
- AC20: `git diff --stat HEAD -- src/index.ts package.json` is empty; `bun run check-types` ends with exactly eight `error TS` lines, all in `src/__tests__/public-surface`; `bun run lint` ends `Found 218 warnings and 0 errors`; `bun run check-security` (repository root) ends `check-security: passed`; `grep -rn "security-allow" src | wc -l` is 28. Classification: invariant on the recorded baseline.

## Risk notes

High risk, normal size. The step changes who answers three of the four rights that guard every
route and control: a mistake that points a route at the wrong gate (for example `translateInBulk`
answered by `translate`) shows no visible break and opens a route to a user the host refused. It
touches shared code (the access folder, the right table, the built-in registry, the plugin's
refusal), a published contract that cannot narrow after 1.0, about 25 test files whose fixtures move,
and both apps. It is normal size: it changes a published type and a contract the design calls
irreversible.

Consequences for the phases that follow: the regression sweep after the build names what was
searched and how many call sites were read (every reader of the four-key object, listed above);
three review angles run on the diff, one of them on security (the guard API and the policy file);
and the step does not close before AC14 and AC15 have been run.

Things that could go wrong, beyond the criteria:

- A prerelease host upgrading from a release that holds step 1 or 2 stops at startup at the
  `documentTranslation()` line, with a message naming the new place. A revert after a `next.N`
  release that carries this step costs prerelease users a second change. The DEPRECATIONS draft
  records the one move.
- A host that passes its old four-key object to both places is correct and silent. A host that moves
  only the plugin-level three keys and calls `documentTranslation()` is refused. A host that keeps
  the three keys at the plugin level and also passes them to the module has stale keys that are never
  read; AC10 pins that.
- The gate the dashboard slot holds must be the host's function itself: a copy that wrapped it would
  break the answer memo that step 2 keyed by the gate function (AC7).
- A hand-written module that names a right `translate` is unchanged and still safe: its references
  carry its own module name (AC6).
- Hiding by abilities, defect 8 and the repeated auth strategy are unchanged by this step.

## Open questions

All carry a recommended answer. None blocks the build.

- [non-blocking] `DocumentTranslationAccess` is defined but not published in this step, so the G1
  scenarios write the module's access inline and a prerelease host cannot name the type until step 5.
  Recommended: as decided (D8, D9); step 5 swaps the scenarios to the name.
- [non-blocking] Extra keys are ignored, at the plugin level and in the object passed to the
  factory, rather than refused. Recommended: as decided, so a host passing one object to both places
  is not stopped; the type refuses an object literal with extra keys already.
- [non-blocking] The refusal for `documentTranslation()` happens at the call, before
  `translatorPlugin` runs, because that is the line a host wrote wrong. The plugin's own refusal
  (`refuseAnUnusableConfig`) covers a missing or broken `translate` and names the move.
  Recommended: as decided.
- [non-blocking] The `TranslatorAccess` JSDoc gains the sentence that a right is asked when the
  request is made, not when queued work runs (the parent's review finding, proposed there as one
  line). Recommended: write it here, since the block is rewritten anyway; the owner may move it to
  the parent's step 5.
- [non-blocking] Parent D8 says `translate` is asked on every route, but `enqueue-list` asks
  `translateInBulk` alone (`rights.ts`, the route pin). This step keeps "a route asks exactly its
  named right"; whether the bulk routes should also require `translate` is a behaviour question for
  the defects document. Recommended: keep as built.
- [non-blocking] `TranslatorCapability` is deleted; it was not published. Recommended: as decided.
- [non-blocking] The integration sweep has no recorded baseline (it is local and slow); the first run
  of the build records it. Recommended: as decided.
- [non-blocking] AC15 (the walk in `apps/dev`) is not verified. The dev server on port 4040 is the
  owner's and runs the main checkout, not this branch, so a walk against it would not see this
  change, and a second copy of the app was not started. The same questions are covered below the
  app by `the-document-translation-rights-are-its-own.int.test.ts` (a real Payload: 403 on
  `enqueue-list` and 200 on a state read for a user the module refuses) and by the boot tests; what
  stays unseen is the rendered admin (dashboard absent, control and column present). Recommended:
  the owner runs the walk once on this branch, or frees the port.
- [non-blocking] `README.md` still shows `documentTranslation()` with no argument and the four-key
  `access` (at the Access control and quick-start examples), and now refuses at startup. The README
  is the owner's and the parent's step 5 places the drafts below; the step must ship before or with
  the release that carries this one.
- [non-blocking] Text for `docs/DEPRECATIONS.md`, drafted and not written (the format follows the
  ledger's `### slug` entries; the parent's step 5 places it, with the date and pull request):

  ```
  ### the-bulk-publish-and-jobs-rights-move-to-documentTranslation

  - **Status:** changed
  - **What:** `translatorPlugin({ access })` answers one right, `translate`. The other three rights,
    `translateInBulk`, `publish` and `manageJobs`, belong to the module that asks them and are
    answered where it is listed: `documentTranslation({ access: { translateInBulk, publish,
    manageJobs } })`. All three are required and none has a default. The built-in REST paths do not
    move.
  - **Who notices:** every host. A host that still calls `documentTranslation()` without `access`
    stops at startup with a message naming `documentTranslation({ access })`; a typed host sees a
    compile error on the call and, for an object literal, on the extra keys of `access`.
  - **Upgrade:** keep `translate` where it is; move the other three to the factory. Passing one
    object that holds all four keys to both places also works, and only the module's three are read
    by the factory.
  ```

- [non-blocking] Text for the README, drafted and not written (the parent's step 5 places it):
  1. In Access control: "The plugin's `access` answers one right, `translate`. The other three,
     `translateInBulk`, `publish` and `manageJobs`, are answered by the module that asks them:
     `documentTranslation({ access: { translateInBulk, publish, manageJobs } })`. All three are
     required, and a right added in a later release is a major. A right is asked when the request is
     made, not when queued work runs."
  2. The reserved route segments: "A built-in route's first path segment comes from a list the
     plugin reserves (`enqueue`, `enqueue-list`, `cancel`, `run`, `list-state`, `document-state`,
     `stale`, `field`, `collection`, `document`, `view-documents`, and 29 names held back for later
     routes). A module you write cannot take one of these as its name; a module's routes live under
     its own name."
  3. The startup refusal and its late form: "Payload's router reads a first path segment that names
     a collection, or starts with `globals`, before it reads endpoints. A plugin route whose first
     segment is one of those is refused at startup, naming `basePath` or the module to change. A
     collection another plugin adds after this one cannot be seen at startup: the plugin then logs
     one error naming what to rename, cuts the route off, and the admin hides the controls that call
     it. The collection may belong to that other plugin, so the fix may be the module's name or
     `basePath`."
  4. The repeated auth strategy (step 2's text, unchanged): "A guarded control or column runs your
     gate once per admin request, as a local request for the signed-in user: it holds the user, the
     headers, the payload instance and the language, an empty query and no body. Keep the gate free
     of anything that reads the route's parameters. Your auth strategies run once more on every
     admin page that holds a guarded control, so a strategy must be safe to repeat."

## Closing note

Drafts against the behaviour as built:

- DEPRECATIONS entry: matches. One nuance for the **Upgrade** line: passing one object holding all
  four keys to both places works when it is a variable; an object literal with extra keys does not
  compile.
- README text 1 (access): matches.
- README texts 2 and 3 (reserved segments, startup refusal): unchanged by this step; not
  re-checked here.
- README text 4 (repeated auth strategy): unchanged by this step.

Changed by review: a hand-written module's `name` is read once. The plugin takes a snapshot of the
module (`name`, `rights` and its methods bound to the host's own object) before anything reads it,
so a getter answering two names cannot boot half under each, and a module that keeps state on
`this` or in a private field still runs against its own instance.

## Decisions by the owner

2026-12-09 — decided by the owner: no further seam trace runs on this design; the build contracts
are written from it and its review report as they stand.

2026-12-09 — approved by the owner: build as written.
