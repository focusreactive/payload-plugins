## Task — the admin controls match the user's rights

Source: 2026-12-10-the-controls-match-the-users-rights.source.local.md

Requirements: 2026-12-10-the-controls-match-the-users-rights.task.md

Design: 2026-12-10-the-controls-match-the-users-rights.design.md (revision 2, build steps 1-7) · seam walk: 2026-12-10-the-controls-match-the-users-rights.seam-trace.md (round 2)

This one contract covers the design's build steps 1 to 7. The design, as revised after the seam walk, is adopted as written: D1-D6, its placement table, its guard lists and its build sequence settle placement, abstractions and ownership and are not re-argued here. Two amendments by the owner (2026-12-10) are folded in below: the refusal is cleared, not merely hidden, when the run key changes (D4), and a sign-in resets the document reads (D2). Every scenario the walk traced is an acceptance criterion (see "Where each walked scenario is checked"), and the test doubles must be able to express each one (see "Test doubles").

Prior art: none on this defect. The access layer it touches is settled by
`./2026-12-09-the-rights-move-to-the-document-translation.task.md` (commit 009502b73), the
guarded-wrapper steps 2834540ec and 6cffd95bc, and `./2026-12-09-the-narrow-module-context.design.md`.
The translator on `major/translator` keeps its own access layer on purpose; this task adds to it and
does not replace it.

### Problem Statement

The admin draws its controls from one fact per route: "this route is registered" (`deriveAbilities`).
It never learns what the signed-in user may do below the level of a whole panel. So a user without
`translate` is offered the per-field translate buttons and gets a refusal when pressing one; a user
who may not act on someone else's queued run is offered "Run now" and gets a bare "Forbidden" with the
button still in place; and two refusals the server already reports as a successful answer (`refused`
on cancel, on enqueue) are dropped by the document panel, so the press looks like it did nothing. The
need: a control the user cannot use is not drawn, and a refusal the user can still hit is said in
words, never swallowed.

### Observed behaviour (verified in `apps/dev` as admin / editor / staff; item 4 read from code only)

1. Field control: drawn from `abilities.translateField` only (`TranslateFieldControl.tsx:71`). It is
   the one admin control with no per-user gate (the document panel and the bulk panel sit behind a
   `GuardedTarget` slot gate on `translate` / `translateInBulk`). `POST /field` asks `translate`.
2. "Run now" and "Retry" (both `POST /run`) are drawn from `abilities.runNow`
   (`LiveControls.tsx`, `FailedControls.tsx`). On another user's run the route needs `manageJobs`
   (`authorisedHandles.ts`); the answer is 403 and the panel prints the bare status text.
3. Cancel on another user's run: `DELETE /cancel` answers 200 with `refused`; `useRunCommands.cancel`
   awaits the call and drops the answer. The bulk panel (`CancelQueued.tsx`) reads and words it.
4. Not reproduced, and narrower than the report says: on a document the user may read but not update,
   enqueue answers 200 with `refused` and `queued: 0`. `useRunCommands.enqueue` already turns
   `queued === 0` into the message "The server queued nothing for this document." So the press is not
   silent, but the message does not say why. Silent only if a future partial answer had `queued > 0`
   with a non-empty `refused`, which a single-document request cannot produce.

### Codebase map

All paths under `packages/payload-plugin-translator/src/`.

- Route flags: `types/wire/deriveAbilities.ts` (pure function of registered routes),
  `types/wire/TranslateKitConfig.ts` (`Abilities`, six booleans), rendered into the client context by
  `client/app/cache/CacheProvider.server.tsx` (props: `registered`, `routeCutOff`) and built in
  `plugin.ts:309-322` through `builder.addAdminProvider`. `const rights = setUpModules(chain, builder)`
  (`plugin.ts:295`) is built before that call, so the right table is in reach.
- Rights: `server/modules/plugin-config/RightTable.ts` (`resolve(reference)` to a gate),
  `rights.ts` (`TRANSLATE`, `TRANSLATE_IN_BULK`, `PUBLISH`, `MANAGE_JOBS` as references),
  `moduleContextFor.ts:57` (`rightCheck`), `server/shared/access/holdsGate.ts`.
  `manageJobs`, `publish`, `translateInBulk` belong to the `documentTranslation` module's own `rights`
  (`composition/modules/documentTranslation.ts`); a host that replaces the module may not answer them.
- Gate in the panel (no route): `server/shared/access/panelGate.ts` (`holdsGateInPanel`, memoised per
  request scope by gate identity, builds a local request for the signed-in user), used by
  `client/shared/ui/GuardedTarget/GuardedTarget.server.tsx`. A host auth strategy runs once more per
  page per distinct gate (see the `TranslatorGate` JSDoc, `types/TranslatorAccess.types.ts`).
- Server rule for "may act on a run": `server/shared/access/authorisedHandles.ts` (own run, or
  `manageJobs`; a run with no requester takes `manageJobs`; plus the per-collection document refusal in
  `refusedPerCollection.ts`). Callers: `server/features/run-translation/handler.ts` (403 when refused),
  `server/features/cancel/handler.ts` (200 with `refused`), enqueue (`enqueue-translation/handler.ts`,
  200 with `refused` and `busy`).
- Client controls: `client/features/run-bar/ui/{LiveControls,FailedControls,IdleControls,RunBar,useRunCommands}.ts*`
  (document panel commands; `cancel` ignores the answer; `runNow` and `retry` surface the thrown
  error), `client/widgets/translate-field-control/{ui/TranslateFieldControl.tsx,model/fieldControl.ts}`
  (`fieldControlView({ allowed: abilities.translateField, ... })`), `client/widgets/bulk-translation-dashboard/ui/CancelQueued.tsx`
  (the reading to reuse), `client/entities/translation/api/HttpTranslationRepository.ts`
  (`cancel` returns `{ refused }`; `enqueue*` goes through `rejectBusyEnqueue`).
- What the document read carries: `client/entities/translation/model/barState.ts`, `runOffer.ts`,
  `runPlan.ts` take `abilities.translate` and `abilities.staleness`; no client type carries who queued
  a run (`startedBy` is not on the wire).
- Tests to keep green or extend: `server/modules/plugin-config/__tests__/theAdminIsToldWhatRegistered.test.ts`
  (pins `deriveAbilities` against a real boot), `types/wire/__tests__/deriveAbilities.test.ts`,
  `client/shared/config/__tests__/TranslateKitConfigContext.test.tsx`,
  `client/widgets/translate-document/ui/__tests__/*` (panel fixtures),
  `client/shared/ui/GuardedTarget/__tests__/GuardedTarget.server.test.tsx`,
  `server/shared/access/__tests__`.

### Requirements

- R1 (in) The per-field translate control is not drawn for a user who does not hold `translate`; a user who holds it sees it as today.
- R2 (in) The document panel does not offer "Run now" or "Retry" for a run the signed-in user may not act on (another user's run without `manageJobs`); a user's own run, and any run for a user holding `manageJobs`, keep the button.
- R3 (in) A cancel in the document panel that the server refuses (another user's run) is said to the user in words, as the bulk panel already does, not dropped.
- R4 (in) An enqueue in the document panel that the server refuses (the user may not update the document) is said to the user with the reason, not as the generic "queued nothing".
- R5 (in) When "Run now" or "Retry" is still pressed and answered 403, the panel says what is not allowed and why in words, not the bare status text, and offers no button that cannot succeed.
- R6 (in) [inferred] The right the client is told about is answered by the same gate the route enforces, so the admin and the server cannot disagree through two copies of the rule — rests on: the project rule that the plugin keeps its own access layer and `RightTable` is the one place a right is resolved (`009502b73`, `6cffd95bc`).
- R11 (in) The document read carries, for the shown run, `may: { run, cancel }`, each answered on the server by the rule its own route asks: `may.run` by `authorisedToStart` (own run, or `manageJobs`; a run with no requester refused; plus the per-collection document refusal), as the run route asks it; `may.cancel` by `authorisedHandles` over the document's live runs, the ones `/cancel` stops (own run, or `manageJobs`, a run with no requester included; plus the per-collection document refusal). Run now and Retry are drawn only where `may.run` is true, Cancel only where `may.cancel` is true. (Amended 2026-12-10, see Decisions by the owner: it replaces one `mayAct` boolean.)
- R12 (in) The signed-in user's own rights (`translate`, `manageJobs`) reach the client as per-user flags alongside the route-derived abilities; the field control reads `translate` from them.
- R13 (in) The client holds no roles and decides only from flags the server sends; it never compares users or ids itself.
- R7 (in) Whatever carries the user's rights to the client is evaluated for the signed-in user on the server, and a refusal the server still gives is the final word (the client offers less; it never offers more than the server allows).
- R8 (out) Whether auto-translate should ask `publish` or `translate` before publishing a translation: not decided here; it stays the owner's question below.
- R9 (out) The lexical duplicate install that breaks rich text in `apps/dev`.
- R10 (out) Any change to, or commit of, the owner's uncommitted `apps/dev` edits (`MATRIX_TRANSLATE_EDITOR_ONLY`, `MATRIX_NO_AUTORUN`, regenerated `payload-types.ts`).

### External dependencies

none. Payload's `access` is not read here; rights are the plugin's own gates. (Payload gives a server
component `payload` and the user's headers; `GuardedTarget` already relies on that, so asking a gate
in a provider needs the same inputs. Confirm at design that the admin provider is rendered with
`payload` and `i18n` props: not confirmed.)

### Non-functional scan

- performance — relevant: each distinct gate asked in the layout adds one host auth-strategy run per
  admin page (documented cost of `holdsGateInPanel`); asking `translate` there reuses the memo the
  slot gates already fill, `manageJobs` is a new gate per page.
- security / access control — relevant: this is a display change only. The server gates stay the
  enforcement; the client must not become a second authority (R7). A right answered per page load can go
  stale in a long session: harmless because the route still refuses.
- accessibility — relevant: a new refusal message needs `role="alert"` / `status` as the bulk panel's
  does; a removed button must not strand focus (`useFocusKeptInBar` exists for the run bar).
- i18n — N/A: the panel strings are English literals today.
- observability — N/A: no logging is asked.

### Size check

Normal, high risk. It changes a published wire type (`DocumentRunState`, `TranslateKitConfig`), adds a shared rule that two routes depend on, adds the package's first `next/navigation` import, and reorders the run bar's state. Each of those is on the list that rules out "small".

### Task restatement

A control the signed-in user cannot use is not drawn, and a refusal the user can still hit is said in words and shown while it is true. The server routes stay the enforcement and none of their answers changes. The server tells the client two things: for the shown run, what the user may do with it (`may: { run, cancel }`, each from the rule its route asks), and per user, which of `translate` and `manageJobs` they hold (`rights`, asked from the same gates the routes ask). The client decides from those flags only.

### What already exists

- Platform: nothing provides it. Payload gives the provider `payload`, `i18n` and `user` as server props; `useAuth` reports the signed-in user on the client; Next's `router.refresh()` renders the root layout again. Read at the installed versions while designing; the builder re-confirms the `router.refresh()` timing in the step-5 walk.
- Installed libraries: TanStack Query (already the read cache; `resetQueries`/`removeQueries` for the sign-in reset); `holdsGateInPanel` and `livePanel` (gate asked in a server render, memoised per request); `RightTable.resolve`; `useActionError` and `useFocusKeptInBar` in the run bar.
- Project: `authorisedHandles` (reused unchanged), `assignmentsFromRows` and `newestRun`, `checks.mayManageJobs`, `CancelQueued.tsx` (the cancel reading, left as it is), `StubWorld` and its HTTP stub (extended, see Test doubles).
- Verdict: one new server file (`authorisedToStart`), one new client hook (`useRefreshOnSignIn`), one new wire type file (`UserRights.types.ts`); no new dependency, no new route, no new shared abstraction.

### Decisions

Placement, abstractions and ownership are the design's D1-D6 and are not repeated. The decisions this contract adds or amends, each with the alternative that lost:

- **A refusal is cleared when the run key changes, not only hidden.** Chosen: the anchor is dropped on the first render whose key differs from the anchor's key, so returning to a previous key (same `queuedAt` after a retry by another user, idle again, unread again) does not bring the refusal back. Lost: the design's wording, an anchor kept until the next command, which returns the error whenever the key matches again (the seam walk's finding on the retried run). Constraint: the design's own invariant, "cleared by the next command or when that key changes", and the ban on an alert announced again with nobody pressing anything. The mechanism is the builder's, behind the criteria AC19; `useActionError` stays generic with its four users.
- **A sign-in resets the document reads.** Chosen: the sign-in trigger (still presence only, no id) also resets the document reads in the client query cache, which is keyed without a user, so a user who signs in never sees the previous user's `may`. Lost: accepting a stale display bounded by the next focus or press (the cached read is up to ten minutes old and a failed run does not poll). Constraint: `may` is the one per-user value the design puts in a cache keyed without a user, and the sign-in refresh exists to make the display follow a sign-in. Scope: the document reads only; the bulk selection keeps its own privacy sweep (`useLastSignedInUserId` is not touched). Reset rather than invalidate, because an invalidated entry is still rendered while it refetches. The trigger may sit at the sign-in or at the sign-out before it, whichever meets AC24; it reads presence only (R13).
- **R5 is met in part, as the design says.** The panel says in words that the server did not run, cancel or start, and that rights or the document's runs changed; it cannot name which of the four causes of a 403 applied, because the route's body stays "Forbidden" under "display only". AC6 and AC8 are written to the amended texts (open question 4).
- **The refusal adopts an error only when the cache read has caught up.** Built as: `useRunCommands(document, onStarted, bar, read)` takes the read's two timestamps and a refusal is kept only once the query cache for the document is idle and its timestamps equal the ones the panel was rendered with. Reason: the panel receives `read` as a prop from its parent, so the render that first sees the mutation's error can still hold the old read; the design's assumption that it already holds the refetched one was false, and a frame with the refusal and a stale Run now button was reachable. AC31 is checked by a panel-level test that records every commit.
- **The sign-in reset happens at the sign-out.** Built as: `useRefreshOnSignIn(queryClient)` calls `router.refresh()` on a move from no user to a user and resets the document reads (`translationKeys.documents`) when no user is present; it reads presence only. Reset at the sign-out meets AC24 for a panel mounted at any time after the sign-in. The bulk selection is not touched.
- **The test world is extended in a reduced form.** `StubWorld` gained an acting user (`Actor`, `actAs`), a requester and `queuedAt` per seeded run, a switch that holds runs without advancing them (`settle`), and the refusals the routes give (cancel `refused`, enqueue `refused`, run now 403); it does not model network failures or a revoke of a right between calls, which the tests that need them inject at the repository.
- **A field 403 is worded in the model.** `fieldControl` words a 403 with the field sentence; 401, network and timeout keep their errors; nothing refreshes on it.
- **`may.cancel` reads the live runs from the store, as `/cancel` does.** Chosen: the read asks `findLiveForDocuments(collection, [id])`, the call `/cancel` makes for the document panel's press, and passes them to `authorisedHandles`, the rule `/cancel` asks; no new shared function. Lost: filtering the read's own `findByDocument` rows by `settledAt`, a second copy of the store's "live" condition that could drift from it; a new `authorisedToCancel` wrapper, which would only rename `authorisedHandles` over `assignmentsFromRows`. Constraint: R6 and the owner's "over the same live runs `/cancel` stops"; AC16 pins that the read and the route agree.
- **No live run gives `may.cancel` false.** Chosen: with nothing live there is nothing to cancel, so the read answers false and makes no check for it. Lost: true, which `/cancel` would also answer (204, nothing refused) but which says the user may do something there is nothing to do; no control reads it in that state today. Constraint: R7 (offer less, never more) and AC13's cost rules.
- **The wire type is split, not omitted.** Chosen: `DocumentRunState.ts` names the run without `may` (`DocumentRun`) and `DocumentRunState` is that plus `may`; `documentRunStateOf` returns `DocumentRun | null` and the read spreads `may` onto it. Lost: `Omit<DocumentRunState, "may">` at the call site, which does not distribute over the union and loses the `status` narrowing; keeping a rights argument on `documentRunStateOf`, which makes the read call it twice. Constraint: the owner's "called once, `may` added after". The `may` object has no type name: the client reads it as `DocumentRunState["may"]`.
- **The owner's scaffolding stays out of the contract.** The uncommitted `apps/dev` edits are checked only by the unchanged-baseline criterion AC12.

### Where each walked scenario is checked

Every scenario the seam walk traced is a criterion; the last column is what the double must be able to do (see Test doubles for the numbered items).

| Scenario (walk) | What it traces | Criterion | Double |
|---|---|---|---|
| R1 logout and login as the same user, no reload | one refresh per sign-in; same id, new object, no `id`: see AC22 | AC22, AC30 | T4, T5 |
| R2 press on a run with no requester; `translate` revoked | each 403 cause gets a sentence true for that cause; revoked `translate` ends in `unread` with the refusal drawn alone | AC20, AC26 | T1, T2, T3 |
| R3 refusal, then the run fails; busy, then idle | the refusal does not outlive its run and does not hide the run's own failure | AC18 | T2, T3 |
| R4 the refused run is retried by its owner, same `queuedAt` | the refusal does not come back: `live:Q -> failed:Q -> live:Q`, `failed:Q -> live:Q -> failed:Q`, `idle -> live -> idle`, `unread -> idle -> unread` | AC19 | T1, T2, T3 |
| R5 soft sign-out and sign-in as another user | the previous user's cached `may` is never drawn for the new user | AC24 | T1, T4 |
| Not knowable 1: the refresh against the login form's `router.push` | the flags follow a sign-in without a reload | AC30 (walk) | T5 |
| Not knowable 2: the panel across a soft navigation from one document to another | an idle refusal does not show on the next document | AC27 | T2 |
| Not knowable 3: the render that first sees the error already holds the refetched read | pinned by a test with a real `QueryClient` | AC31 | T2 |
| Walk finding "the parity test does not see the wiring" | the read and the run route answer the same, through `createTranslationRoutes` | AC16 | T6 |
| Walk finding "the flag list is kept in two places" | `rightGates` typed from the keys of `UserRights` | AC23 | T6 |
| Walk notes for the owner (Run now, Retry and Cancel act on the newest run at press time; a per-locale run control is invasive) | not changed here; recorded in Risk notes | none | none |

### Acceptance Criteria

All test paths are under `packages/payload-plugin-translator/src/`; commands run from `packages/payload-plugin-translator`. A criterion marked "walk" needs the running dev app and is not-verified if the app cannot be started.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R12 | Given `rights.translate` false and a localized field in a saved document, no per-field translate button is drawn | `client/widgets/translate-field-control/ui/__tests__/` component test under the config provider with `rights` | exit 0; red before the change |
| AC2 | R1 | Given `rights.translate` true the field control is drawn and translates as today | the same test file plus the existing `fieldControl` model tests; walk as admin | exit 0; walk shows the buttons |
| AC3 | R2, R11 | Given a queued or translating run, Run now (queued only) follows `may.run` and Cancel follows `may.cancel`, each on its own: `run` false with `cancel` true draws Cancel alone, `run` true with `cancel` false draws Run now alone; own run with `rights.manageJobs` false still draws both | `client/features/run-bar/ui/__tests__/LiveControls.test.tsx` over the four pairs | exit 0; red before |
| AC4 | R2, R11 | Retry on a failed run follows `may.run` whatever `may.cancel` says, and Start is still drawn when `may.run` is false | `FailedControls.test.tsx` | exit 0; red before |
| AC5 | R2 | A user holding `manageJobs` sees Run now on another user's queued run and pressing it answers 204 | walk as admin on a run queued by the editor | button drawn, 204 |
| AC6 | R3 | Given a cancel answered 200 with a non-empty `refused`, the bar shows the cancel-refused sentence ("The server did not cancel this run: your rights or this document's runs changed since the panel last loaded.") and the run stays; a cancel 403 reads the same | `useRunCommands` test on the stub world with a real `QueryClient` | exit 0; red before |
| AC7 | R4 | Given an enqueue answered 200 with `queued: 0` and a non-empty `refused`, the bar shows "You may not change this document, so nothing was queued."; an empty `refused` keeps "The server queued nothing for this document." | same test file | exit 0; red before |
| AC8 | R5 | Given Run now or Retry answered 403, the bar shows the run-refused sentence ("The server did not run this translation: your rights or this document's runs changed since the panel last loaded."); in the first render that shows it, no Run now or Retry is drawn (the refetch gave `may` false); 401, network and timeout keep their texts | same test file, four 403 causes through the stub | exit 0; red before |
| AC9 | R6, R7 | The rights the admin is told about come from `RightTable.resolve` of `TRANSLATE` and `MANAGE_JOBS`; a boot where a gate answers false for the user yields false in `rights` | `server/modules/plugin-config/__tests__/` boot test with a user-aware gate (extends `theAdminIsToldWhatRegistered.test.ts`) | exit 0; red before |
| AC10 | R7 | A client that ignores the flags and calls `POST /field` or `POST /run` without the right still gets 403 | one request-level test per route; the existing guarded-route tests stay green | exit 0 |
| AC11 | R6 | A host whose `documentTranslation` replacement does not answer `manageJobs` boots, `rights.manageJobs` is false, "Run now" stays hidden for others' runs | boot test with a hand-written module | exit 0; red before |
| AC12 | R8, R9, R10 | No file under `apps/dev` changes beyond the three uncommitted edits already there, and no auto-translate policy file is in the diff | `git diff -- apps/dev \| shasum` equals the baseline in Pre-flight; `git diff --stat -- packages/payload-plugin-translator/src/server/modules/auto-translate` empty | both match |
| AC13 | R11 | Given a document read, the shown run carries `may.run` and `may.cancel` as the case table says (own run; another's run with and without `manageJobs`; a run with no requester with and without `manageJobs`, where `may.cancel` follows `manageJobs` and `may.run` is false; the per-collection refusal); `may.cancel` is false when the document has no live run, and then no check is made for it; a read with no shown run makes no update-access check, no `manageJobs` call and no live-run query; an own-run read makes no `manageJobs` call | `server/features/get-document-state/__tests__/handler.may.test.ts`, case table | exit 0; red before |
| AC14 | R11, R2 | The run bar draws Run now and Retry only where `may.run` is true and Cancel only where `may.cancel` is true, in every bar state that has them | `RunBar` test over the bar states with both keys | exit 0; red before |
| AC15 | R12, R13 | Given `rights.translate` false the field control is not drawn; the client holds no role or user-id comparison | AC1's test; the source test of AC29, and a grep at review that the new client code reads only `rights.*` and `may` | exit 0 |
| AC16 | R6, R11 | `may.run` is true exactly when the run route does not answer 403, and `may.cancel` exactly when the cancel route, pressed as the document panel presses it, answers with no `refused` and no 403, over one case table (own run, another's run, another's run with `manageJobs`, no requester with and without `manageJobs`, per-collection refusal), the read and both routes reached through `createTranslationRoutes` | `server/shared/access/__tests__/theReadAndTheRoutesAgree.test.ts` (renamed from `theReadAndTheRunRouteAgree.test.ts`) | exit 0; red before for the cancel half |
| AC17 | R6, R7 | `authorisedToStart` moves a run with no requester to `refused` and otherwise returns `authorisedHandles`' answer; the run route answers exactly as before | `server/shared/access/__tests__/authorisedToStart.test.ts`; existing `run-translation` and `authorisedHandles` tests unchanged and green | exit 0; red before for the new file |
| AC18 | R3, R5 | A refusal does not outlive its run: live then failed shows the failure line and no refusal; failed(q1) then failed(q2) shows none; busy then idle shows none; queued(q) then translating(q) keeps it; a 403 followed by an `unread` refetch still draws it | `useRunCommands` test with a real `QueryClient` and the stub world | exit 0; red before |
| AC19 | R3 | A refusal is cleared, not hidden, when the key changes, so returning to a previous key shows nothing unprompted: `live:Q -> failed:Q -> live:Q` (a retry by another user keeps `queuedAt`), `failed:Q -> live:Q -> failed:Q`, `idle -> live -> idle`, `unread -> idle -> unread` (a later failed read included); and each of the four still shows the refusal while the key stays | same test file | exit 0; red before |
| AC20 | R5 | Each 403 cause of `/run` (the guard, another user's run, a document the user may not update, a run with no requester) and a cancel `refused` get a sentence that is true for that cause and names no requester | same test file, one case per cause through the stub | exit 0; red before |
| AC21 | R3, R4, R5 | The refusal is its own `role="alert"` line, first in the bar, drawn alone on `unread`, `no-right`, idle without a plan and `nothing-joinable`; `BarLine` has no `error` prop; focus lands on the refusal when the pressed button unmounts | `RunBar` test; `bun run check-types` for the removed prop | exit 0 |
| AC22 | R12, R13 | `useRefreshOnSignIn` refreshes: signed in at mount 0 times; null to a user 1; a user to null to the same user 1; the same id in a new object 0; null to a user object with no `id` 1; it reads no `.id` and no `ownerOf`; a null user never fires; `BulkSelectionUser.test.tsx` stays green | `client/app/cache/__tests__/useRefreshOnSignIn.test.tsx` with `useAuth` and `next/navigation` mocked | exit 0; red before |
| AC23 | R6, R12 | The provider asks each gate once per render through `holdsGateInPanel`, a gate shared with a slot gate in the same request is asked once, a missing gate and no user give false; `rightGates` is typed from the keys of `UserRights` | `client/app/cache/__tests__/CacheProvider.server.test.tsx`; a type-level pin in `bun run check-types` | exit 0 |
| AC24 | R7, R13 | After a soft sign-out and sign-in as another user, the document read cache holds nothing of the previous user, so no control is drawn from the previous user's `may`, in the first render of a panel that mounts at any time after the sign-in; the bulk selection keeps its own behaviour | `client/app/cache/__tests__/` test with a real `QueryClient` seeded with user 7's failed run `mayAct: true`, a world that answers per acting user, user 7 to null to user 12, then a panel mounted both after the sign-in has settled and in the render that makes the user present; the panel shows no Retry for user 12 | exit 0; red before |
| AC25 | R2, R5 | Given `manageJobs` revoked after the read, Run now answers 403, the bar shows the run-refused sentence, and the refetch removes the button | `useRunCommands` / panel test; walk if a role without `manageJobs` is available | exit 0 |
| AC26 | R5 | Given `translate` revoked after the read, Run now is refused, the refetch answers 403 so the bar is `unread`, and the refusal is still drawn, alone | `RunBar` plus `useRunCommands` test | exit 0; red before |
| AC27 | R3, R4 | A refusal raised on one document does not show on another after a soft navigation with the panel kept mounted (if the panel survives the navigation, the key includes the document) | panel test re-rendering with a second document; confirmed by walk | exit 0 |
| AC28 | R5 | A field 403 is worded in the tooltip of "Couldn't translate" ("You may not translate this field: you lack the right to translate, or you may not change this document."); no refresh fires on it; 401, network and timeout keep their texts | widget model test | exit 0; red before |
| AC29 | R13 | `src/client` and `src/types/wire` contain no `startedBy` or requester field | source test under `src/client/__tests__/` | exit 0 now and after |
| AC30 | R1, R12 | Walk: sign in through the form as the editor and open a document without a reload, then log out and in again; the field control follows the editor's right each time, and no navigation is lost to the refresh | walk in `apps/dev` as admin, editor and staff, plus a grant of `translate` to a signed-in user who logs out and in | field control shown or hidden to match; if the refresh loses to `router.push`, the path-leave fallback of D2 is applied and re-walked |
| AC31 | R5 | The first render that sees a refusal already holds the refetched read (no frame with a refusal and the old controls) | `useRunCommands` test with a real `QueryClient` rendering every commit | exit 0 |
| AC32 | R1, R2, R5 | Walk: as admin, editor and staff, the controls drawn match the rights (Run now on another's run only for `manageJobs`; field buttons only with `translate`), and a revoked `translate` with Run now pressed leaves the refusal line on the hidden bar | walk in `apps/dev` | observed |
| AC33 | — | Tests, type checks (`tsgo` and `tsc`), lint and the real build pass | `bunx vitest run`; `bun run check-types`; `bunx tsc --noEmit -p tsconfig.json`; `bun run lint`; `bun run build` | all exit 0 |
| AC34 | — | The README line for the behaviour a host can see is proposed to the owner as text, not applied | `git diff --stat -- README.md` empty; text in the report | empty diff |
| AC35 | R11 | The read calls `documentRunStateOf` once; `documentRunStateOf` takes no rights and returns the run without `may`, and the read adds `may` to the run it returned | `grep -c 'documentRunStateOf(' src/server/features/get-document-state/handler.ts` is 1; `documentRunStateOf.test.ts` passes no rights; `bun run check-types` | 1; exit 0; red before (2 now) |
| AC36 | R11, R13 | The stub world answers `may.run` and `may.cancel`, and its own cancel and run now refuse, by the same case table as AC16; its cancel lets a `manageJobs` holder clear a run with no requester | `client/entities/translation/__tests__/stub-world/StubWorld.test.ts` over `RUN_CASES` | exit 0; red before |
| AC37 | R11 | No `mayAct` field or argument is left in the package source; the local variable of that name inside `authorisedHandles`, older than this task and not on the wire, stays | `grep -rn mayAct src \| grep -v authorisedHandles.ts` | empty; red before |

### Test doubles

The existing doubles cannot express most of these scenarios: `StubWorld` has no user and no requester, the stub routes never refuse (`cancel` answers 204, `enqueue` never returns `refused`, `runNow` never answers 403), a read advances every live run one step so a state cannot be held across a refusal, and a document seeds at most one run. The doubles are extended before the tests that use them, and each extension has its own test, red first.

- **T1 Users and rights.** `StubWorld` (and `StubDeps`) holds a signed-in user with `{ translate, manageJobs, mayUpdate }`, switchable at any time (`actAs`), and a second actor that can operate on the same world (the run's owner retrying while the first user is looking). Each run carries a requester (`self`, `other`, `none`). A read computes `may.run` and `may.cancel` per run for the acting user by the rule's case table, and the stub's rule is pinned to the same case table AC16 runs against the real routes, so the double cannot drift from the server.
- **T2 More than one run, with a held state.** A document seeds a list of runs, each with a requester and an explicit `queuedAt`; the newest by `queuedAt` is the one the read reports. Auto-advance on read can be turned off, and a test drives a run to a chosen state (`settle(handle, status)`). Retry and Run now on a failed run keep its `queuedAt` (as the real run route does), so `live:Q -> failed:Q -> live:Q` is expressible. The clock is injected (`now` already is). A test can also read the document twice without the world moving.
- **T3 Refusals and failures as the real routes give them.** `cancel` answers 200 with `{ refused }` for a run the acting user may not act on, and 403 from the guard; `enqueue` answers 200 with `queued: 0` and `refused`, and `busy`; `runNow` answers 403 for each of the four causes and 401; the field route answers 403 for its two causes; the document read answers 403 after `translate` is revoked (`revoke(user, right)` changes the world between a read and a press); the next call can fail with a network error or a timeout. The answers' shapes are the wire types', not hand-written copies.
- **T4 Auth and the query cache.** A controllable `useAuth` mock that can be driven through null, a user, a new object for the same user and a user object with no `id`, shared with the world's acting user so one `actAs` moves both; the `QueryClient` stays mounted across the switch, as in a soft sign-out and sign-in.
- **T5 Router.** A `next/navigation` mock whose `useRouter` records `refresh()` calls; the provider tests mock it, since the package imports it for the first time.
- **T6 Server fixtures.** One case table (own run, another's run, another's run with `manageJobs`, no requester with and without `manageJobs`, per-collection refusal, each with a `may.run` and a `may.cancel` answer) used by the read test, the run-route test and the stub's own test; the boot harness (`bootWith`) takes a user-aware gate for AC9 and a hand-written module for AC11; the `GetDocumentState` fixtures carry `mayAct` and the run-record store double carries requesters.
- **Double honesty tests.** `StubWorld.test.ts` gains one test per extension (two runs held, a state held across two reads, a requester-less run, each refusal answer, a revoke between a read and a press); these are written red against the current world before the extensions.

### Pre-flight

Run on the untouched tree (branch `fix/translator-controls-match-rights`, base `6a6d0c968`), from `packages/payload-plugin-translator`.

- AC1-AC4, AC6-AC9, AC11, AC13, AC14, AC16-AC28, AC31 (change): the test files and symbols they name do not exist (`authorisedToStart`, `useRefreshOnSignIn`, `UserRights`, `mayAct` appear in no source file; the run bar has no test for `useRunCommands`), so each is red now by absence. The builder proves each red on an assertion, not an import error, before the code (the red step before the code).
- AC2, AC10, AC15 (invariant part), AC29, AC33 (invariant): `bunx vitest run` over `src/types/wire`, `theAdminIsToldWhatRegistered`, `server/shared/access`, `run-translation`, `cancel`, `get-document-state`, `client/app`, `GuardedTarget`, `translate-document`, `translate-field-control`, `entities/translation`, `run-bar` — 81 files passed, 1 skipped, 782 tests passed, 8 skipped; `src/client/__tests__` and `src/__tests__` — 47 files, 724 tests passed. Invariant, passes now.
- AC29: `grep -rn startedBy src/client src/types/wire` finds nothing. Invariant, passes now.
- AC33: `bun run check-types` clean; `bunx tsc --noEmit -p tsconfig.json` clean (the `tsc` declaration build can differ from `tsgo`); `bun run lint` exit 0 with warnings only. `bun run build` not run on the untouched tree: it empties `dist`, which the dev app reads; it is run at the end. Recorded as unrun, not assumed.
- AC12 (invariant): `git diff -- apps/dev | shasum` gives `ca76dea03d22` (three files: `access.policy.ts`, `devToggles.ts`, `payload-types.ts`). Baseline for the check; the auto-translate directory has no diff.
- AC5, AC30, AC32 (walks): not run at design time. Walked at build time against the built package in `apps/dev`: see the review log.
- AC34: `git diff --stat -- README.md` empty now. Invariant.
- Amendment of 2026-12-10 (`may`), run on `d607cc03d` with the owner's three `apps/dev` edits: AC3, AC4, AC13, AC14, AC16 (cancel half), AC35, AC36, AC37 change and are red now: `grep -rn mayAct src` finds 69 lines; `grep -c 'documentRunStateOf(' src/server/features/get-document-state/handler.ts` gives 2; no `may.cancel` exists to assert on. The run half of AC16 passes now and must stay passing. AC12's baseline for this step is `60534928c4b2`: the owner's three `apps/dev` files have moved since the first pre-flight, and this step does not touch them.

### Risk notes

- Risk: high. It adds a field to the document read that every client run shape and fixture carries, it puts a per-user value in a shared wire type, it adds a shared rule used by two routes, and it affects what a user is offered by an access layer. Consequences in the phases: the build asks for a red step on every change criterion, a mandatory regression sweep over `DocumentRunState`, `BarState`, `TranslateKitConfig` and every consumer, and three review angles.
- Size: normal (see Size check).
- The display is never an authority: every route keeps its check and its answer. A wrong flag costs a missing button or a refused press, never an access grant.
- The sign-in reset must beat the first render of the new user's panel; an effect that runs after the render can lose a race with the panel mounting. AC24 tests both orders, and the builder may reset at the sign-out instead if that is what meets it.
- The refresh fired after `setUser` may land before or after the login form's `router.push`. Unverified; the walk (AC30) decides, with the path-leave fallback of D2 and, as the last resort, the field-level gate wrapper (which reopens placement and goes back to the owner).
- `useRefreshOnSignIn` is the package's first import of `next/navigation`; a peer dependency, but the provider tests mock it.
- Each read with a shown run asks two rules, so it makes up to two update-access checks and two `manageJobs` calls, plus one live-run query when the run is still live (none when no run is shown). Not measured; the routes ask the same, and merging the two calls would put a second copy of `authorisedToStart`'s requester rule in the read.
- Run now, Retry and Cancel act on the document's newest run at press time, not the run the bar shows; the refusal sentence counts that as "this document's runs changed". Sending the shown run is a separate task.
- Host cost: each added gate is one more host auth-strategy run per layout render (`manageJobs` is a new gate per page; `translate` reuses the slot gates' memo where one renders). The README names it.
- README: behaviour a host can see changes (controls disappear, new messages); the text is proposed to the owner and not applied (AC34).
- Tests are type-checked separately (`tsconfig.check.json`); `src/index.ts` gains no export.

### Open questions

1. **Auto-translate publishes without asking a right** *[non-blocking]* — out of this task (R8); recommended: a separate task decided by the owner, since it changes server behaviour and this task changes none.
2. **Cancel on a run with no requester (D1)** *[decided]* — ~~assumed: one strict `mayAct`, so a `manageJobs` holder sees no Cancel on such a run in the document panel. Recommended: keep; the alternative is a second per-run flag, which reopens the owner's one-boolean decision.~~ Decided by the owner on 2026-12-10, after review: the run carries `may: { run, cancel }`; Cancel follows the cancel route's rule, so a `manageJobs` holder sees Cancel on a run with no requester and can clear it from the document panel, while Run now and Retry stay hidden on it.
3. **`manageJobs` flag with no reader (D3)** *[non-blocking]* — assumed: sent, as the owner decided (R12, AC9). Recommended: keep; dropping it saves one member and one gate call per layout render.
4. **R5's "why" is partial; AC6 and AC8 are written to the amended texts (D4)** *[non-blocking]* — no client sentence can name which of the four causes of a 403 applied, since the route's body stays "Forbidden". Recommended: the sentences as written, texts the owner may cut; a cause in the 403 body is a separate task.
5. **The refresh lands after the login form's `router.push`** *[non-blocking]* — recommended: settle by the AC30 walk, with the path-leave fallback if it loses.
6. **The bulk panel's cancel clause** *[non-blocking]* — "you may not cancel runs another user queued" (`CancelQueued.tsx`) is wrong for a run with no requester and for a document the user may not change; predates this task. Recommended: a separate task if the owner wants it.
7. **Start's 403 still prints "Forbidden"** *[non-blocking]* — outside R1-R13. Recommended: leave.
8. **The field's refusal is a tooltip only** *[non-blocking]* — recommended: keep today's layout.
9. **Read-only role for the walk** *[non-blocking]* — `apps/dev` has no role that reads but cannot update; AC7 is checked by test. The owner's local setup is not edited.
10. **The sign-in hook also resets reads on sign-out** *[non-blocking]* — `useRefreshOnSignIn` does two things under a name that says one; splitting it (a sign-in refresh and a sign-out reset) or renaming `useRefusal` and its `readHeld` would read better. Recommended: leave until the owner reads the code.
11. **AC32's revoked-translate clause was not walked** *[non-blocking]* — a stale panel could not be kept open across a restart of the dev app; the refusal on a hidden bar is covered by the `RunBar` and panel tests only. Recommended: accept, or walk it with a role whose `translate` can be revoked while the panel is open.

### Decisions by the owner

- 2026-12-10 — decided by the owner: the document read carries one `mayAct` boolean per run, computed on the server by the same rule as the route; the Run now, Retry and Cancel controls are drawn only where it is true. Reason: the client does not know who queued a run, and a flat right flag would hide the button from a user's own run. Superseded by the decision of the same day below.
- 2026-12-10 — decided by the owner: the user's own rights (`translate`, `manageJobs`) reach the client as per-user flags alongside the route-derived abilities, and the field control uses them. Reason: the field control sits outside any slot gate.
- 2026-12-10 — confirmed by the owner: the client has no roles and decides only from flags the server sends.
- 2026-12-10 — decided by the owner: the second round of the seam walk is carried into the contract as risks and criteria, with no further design round. The refusal is cleared, not merely hidden, when the run key changes, with a test that returns to a previous key (same `queuedAt` after a retry by another user, idle again, unread again): AC19. A sign-in resets the document reads (the client query cache, whose key ignores the user), with a criterion that a new user never sees the previous user's `mayAct` after a soft sign-out and sign-in: AC24. Reason: both findings concern mechanisms the design already states an invariant for; the build follows the invariant.
- 2026-12-10 — decided by the owner: the uncommitted `apps/dev` edits are the owner's verification scaffolding; this task neither names, edits nor commits them (R10, AC12).
- 2026-12-10 — approved by the owner: build as written.
- 2026-12-10 — decided by the owner, after review: `mayAct` is replaced by `may: { run: boolean; cancel: boolean }`. `may.run` is answered by `authorisedToStart` as before; `may.cancel` by the rule `/cancel` asks, over the same live runs `/cancel` stops, not only the newest; the parity test covers `/cancel` too; Run now and Retry read `may.run`, Cancel reads `may.cancel`. Not a union of allowed actions, which would encode that running implies cancelling. The read calls `documentRunStateOf` once and adds `may` after. Reason: one boolean hid Cancel on a run with no requester although `/cancel` allows it, so a `manageJobs` holder without `translateInBulk` could clear such a run nowhere; each control reads its own key, and a new action is a new key.
- 2026-12-10 — approved by the owner: the `may` amendment as written, with the live runs read by the store call `/cancel` makes, `may.cancel` false with no check when nothing is live, and the wire type split into `DocumentRun` and `DocumentRunState`.
