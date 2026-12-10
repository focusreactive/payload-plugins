## Architecture Design — the admin controls match the user's rights

### The ask (ground truth)

A control the signed-in user cannot use is not drawn, and a refusal the user can still hit is said in words, never swallowed.

Constraints:
- **Display only.** The server routes stay the enforcement and their answers do not change; the client offers less, never more (R7).
- **One rule.** `RightTable` is the one place a right is resolved, and `authorisedHandles` is the one rule for acting on a run (R6). The translator keeps its own access layer.
- **Owner's decisions of 2026-12-10** stand: one `mayAct` boolean per run on the document read, computed by the route's rule; the user's own rights (`translate`, `manageJobs`) as per-user flags beside the route-derived abilities; the client has no roles and compares no users or ids.
- **Client layers:** `app > widgets > features > entities > shared`; a feature does not import a widget.
- **Files:** types in `*.types.ts`; one subject per file; a single-caller helper stays beside its caller.
- `abilities` and `deriveAbilities` keep their meaning ("the route is registered") and their pin tests.
- Nothing under `apps/dev` and no auto-translate policy file changes (R8–R10).

Requirements: 2026-12-10-the-controls-match-the-users-rights.task.md

Revision 2 answers the seam trace (`2026-12-10-the-controls-match-the-users-rights.seam-trace.md`): finding 2 reopened D2, findings 3 and 4 reopened D4, and both were decided again from new candidates. Finding 5 changes build step 2, finding 7 changes build step 5. Findings 1 and 6 are notes for the owner (open question 9). D1, D3, D5 (one addition) and D6 stand.

**Vectors:** structure + security + ui-state (leading: security; leading for the revision of D2 and D4: ui-state, since both reopened decisions are about how long a value lives and what the screen shows after a refusal)
- `security`: who may see which control, where the decision is made, and that the display never becomes a second authority.
- `ui-state`: the run bar's states when a button is removed, a refusal shown, or the rights go stale in a long session.
- `contract` not loaded: both sides of every changed payload ship in this package in one release; the wire changes are additive.
- Stack pack: headless-cms (advisory here; no draft or preview path is touched).

### Decision points
- D1 [load-bearing] What `mayAct` means and where it is computed (axis: authz-placement · reversible)
- D2 [load-bearing] Where the per-user flags are evaluated, how they reach the client and what asks for them again (axis: sync-lifetime · reversible)
- D3 [load-bearing] Shape of the per-user flags, and whether `manageJobs` is sent (axis: data-exposure · reversible)
- D4 [load-bearing] Refusal wording, and how long a refusal stays on the bar (axis: mutation-feedback · reversible)
- D5 [minor] How `mayAct` reaches the run-bar controls, and the bar's screen states (axis: screen-states · reversible)
- D6 [minor] A host that replaced `documentTranslation` (axis: authz-placement · reversible)

### How it lands on the system

All paths under `packages/payload-plugin-translator/src/`.

**Reuse:**
- `server/shared/access/authorisedHandles.ts` with `assignmentsFromRows` and `newestRun` (`server/modules/runs/runAssignments.ts`), called the way `server/features/run-translation/handler.ts:47-59` already calls them.
- `checks.mayManageJobs` in `server/features/createTranslationRoutes.ts:32`, today given only to the run and cancel routes.
- `holdsGateInPanel` (`server/shared/access/panelGate.ts`) and `livePanel`, as `client/shared/ui/GuardedTarget/GuardedTarget.server.tsx` uses them.
- `RightTable.resolve` with `TRANSLATE` and `MANAGE_JOBS` (`rights.ts`); the table is in scope at `plugin.ts:295`, beside the `addAdminProvider` call.
- The run bar's error channel: `useActionError` inside `useRunCommands` (held in `TranslationsPanel.tsx:141`, above `RunBar`), shown by `BarLine` with `role="alert"`; `useFocusKeptInBar`.
- The mutation hooks `useRunDocumentTranslation`, `useCancelTranslations`, `useQueueDocumentTranslation` already refetch the document read in `onSettled`, failure included; `refresh()` returns the `invalidateQueries` promise, so `mutateAsync` settles only after the refetch, and an error is set after the refetched read is in the cache.
- `useAuth` from `@payloadcms/ui` (already imported in `CacheProvider.tsx`): the user is `null` after logout, a failed token refresh or inactivity; a token refresh gives a new object with the same id; the login form calls `setUser(data)` and then `router.push`, a soft navigation that does not re-render the root layout. Nothing in Payload or the plugin calls `router.refresh()` on an auth change.
- `queuedAt` on every wire run (`types/wire/DocumentRunState.ts`), failed runs included.

**Touch:**
- Server: `server/features/run-translation/handler.ts`, `server/features/get-document-state/{handler,model}.ts`, `server/features/createTranslationRoutes.ts`, `server/modules/runs/runStateOf.ts` (`documentRunStateOf`), `plugin.ts`, `client/app/cache/CacheProvider.server.tsx`.
- Wire: `types/wire/DocumentRunState.ts`, `types/wire/TranslateKitConfig.ts`.
- Client: `client/app/cache/{CacheProvider.tsx,useRefreshOnSignIn.ts}` (the hook is new), `client/shared/config/*`, `client/entities/translation/model/{barState.ts,BarState.types.ts}`, `client/features/run-bar/ui/{RunBar,BarLine,LiveControls,FailedControls,IdleControls,useRunCommands}`, `client/widgets/translate-document/ui/TranslationsPanel.tsx` (derives `plan` and `bar` before `useRunCommands`; both are pure and never read the commands), `client/widgets/translate-field-control/{ui/TranslateFieldControl.tsx,model/*}`.
- Test doubles: `client/entities/translation/__tests__/stub-world/**`, `client/entities/translation/model/__tests__/*`, `client/widgets/translate-document/ui/__tests__/*`, `server/features/get-document-state/__tests__/*`.

**Fit:** the "may start" rule is server shared access; the read composes it in a server feature; the flags are asked in the admin provider's server boundary file; the client entity carries `mayAct` into the bar state; the run-bar feature draws and words; the field-control widget reads the config.

**Not touched:** `server/features/get-document-status/` drives no run controls (nothing under `src/client` calls it). `client/shared/lib/utils/react/useActionError.ts` has four users and stays generic. `client/widgets/bulk-translation-dashboard/ui/CancelQueued.tsx` keeps its own clause (open question 6). `useLastSignedInUserId` in `CacheProvider.tsx` keeps ignoring `null`: the bulk selection's privacy sweep relies on it.

### The design

- **Abstractions:**
  - `authorisedToStart({ req, mayManageJobs, runs }) -> { authorised, refused }` in `server/shared/access/authorisedToStart.ts`. It moves a run with no requester (`startedBy === null`) to `refused`, then calls `authorisedHandles` unchanged. Invariant: "may start" = "may act" and "has someone to run it as", the rule `authorisedHandles.ts:27-28` already states in prose. It returns the branded `AuthorisedHandle` the runner needs. Callers: the run route (existing behaviour) and the document read (new). ST1 holds.
  - `UserRights = { translate: boolean; manageJobs: boolean }` in `types/wire/UserRights.types.ts`, on `TranslateKitConfig.rights` beside `abilities`. Invariant: each member is the signed-in user's answer from the gate the route asks, false when the gate is missing or nobody is signed in.
  - `mayAct: boolean` on the shared `RunOf` in `types/wire/DocumentRunState.ts`, so every run shape carries it.
  - `useRefreshOnSignIn()` in `client/app/cache/useRefreshOnSignIn.ts`, one caller (`CacheProvider.tsx`), a hook in its own file by the one-hook-per-file rule, not a shared abstraction. Invariant: calls `router.refresh()` once on every move of `useAuth().user` from absent to present; reads only whether a user is present, never an id.
  - The run-refused, cancel-refused and update-refused sentences have one caller each and stay as constants in `useRunCommands.ts`; the field-refused sentence stays in the field-control widget model. No shared refusal text (ST1).
  - A private `keyOf(bar)` and a render-adopted anchor `{ error, key }` inside `useRunCommands.ts`: the refusal is returned only while the bar still shows the run it was raised on.
- **Dependency direction:** every edge points down; no cycles (ST2, ST3).
  - `server/features/{run-translation,get-document-state}` → `server/shared/access/authorisedToStart` → `authorisedHandles` → `refusedPerCollection`.
  - `createTranslationRoutes` → the read's config (`checks.mayManageJobs`).
  - `plugin.ts` → `CacheProviderExport` (gates carried by closure in the provider's server props, as `routeCutOff` already is) → `CacheProvider.server.tsx` (a boundary file, which may import `server/shared/access/panelGate`).
  - `app/cache/CacheProvider.tsx` → `app/cache/useRefreshOnSignIn.ts` → `next/navigation` (peer dependency; the package's first import of it) and `@payloadcms/ui`.
  - `widgets/translate-field-control` → `shared/config`; `widgets/translate-document` → `features/run-bar` (passes `bar`) → `entities/translation/model` (the `BarState` type).
  - `types/wire/*` are leaves.
- **Placement:**

| Responsibility | Where it lives |
|---|---|
| Rule for "may start" | `server/shared/access/authorisedToStart.ts`; the JSDoc of `authorisedHandles` points to it |
| Run route | `run-translation/handler.ts:51-61` calls `authorisedToStart`; the inline `!run.startedBy` check goes; answers unchanged |
| Read | `get-document-state/handler.ts#stateOf` computes `mayAct` on `assignmentsFromRows(newestRun(everyRun))` only when a run is shown, and passes it into `documentRunStateOf` as a required argument; `GetDocumentStateConfig` gains `mayManageJobs`, wired at `createTranslationRoutes.ts:84-87` |
| Per-user flags | `plugin.ts` passes `rightGates: { translate: rights.resolve(TRANSLATE), manageJobs: rights.resolve(MANAGE_JOBS) }`, typed from the keys of `UserRights`, into `CacheProviderExport`; `CacheProvider.server.tsx` asks each through `holdsGateInPanel(gate, { headers, payload, i18n }, livePanel)` (Payload passes `payload` and `i18n` to every provider); a missing gate is false; `CacheProvider.tsx` puts `rights` into the config context |
| Asking again after a sign-in | `CacheProvider.tsx` calls `useRefreshOnSignIn()`: `wasSignedOut = useRef(user == null)`; an effect on `signedIn` calls `router.refresh()` when `signedIn && wasSignedOut.current`, then sets `wasSignedOut.current = !signedIn` |
| Field control | `TranslateFieldControl.tsx:71`: `allowed: abilities.translateField && rights.translate`; the widget model words a 403 with the two-cause sentence; no refresh on a 403 |
| Run bar | `barState.ts` copies `mayAct`, and `queuedAt` into the `failed` variant; `LiveControls` and `FailedControls` add `&& state.mayAct` |
| Wording | `useRunCommands.ts`: `readable` maps `status === 403` on Run now, Retry and Cancel; cancel reads `{ refused }`; enqueue words a non-empty `refused` |
| Refusal lifetime | `useRunCommands(document, onStarted, bar)`; `TranslationsPanel` derives `plan` and `bar` first; the hook returns the error only while `keyOf(bar)` equals the key adopted on the first render that showed it |
| Refusal rendering | `BarLine` loses its `error` prop and shows only the state's text; `RunBar` draws the refusal once, as its own `role="alert"` line first in the bar, and alone when the bar would otherwise draw nothing (`unread`, `no-right`, idle without a plan, `nothing-joinable`) |

- **Data flow & ownership:**
  - `mayAct` is owned by the document read: computed per request, again on every poll while a run is live and on window focus. It lives in the query cache; `BarState` derives from it at render (UI1, UI4).
  - `rights` is owned by the admin provider's server render and lives as long as the layout: a full load, or the `router.refresh` that `useRefreshOnSignIn` fires on every sign-in. The client holds no derived or masked copy.
  - A refusal is owned by `useActionError` inside `useRunCommands`; whether it shows is derived at render from its adopted key and the current bar (UI4).
  - No value has two owners. `rights.manageJobs` is read by no control, so `mayAct` stays the one client source for the run controls (ST4).
- **Security:**
  - *Where the decision is made:* every route keeps its own check (SC1). The read and the run route share `authorisedToStart`; cancel keeps the bare `authorisedHandles` (SC2). The flags come from the same `RightTable` gates the routes ask (R6).
  - *Which fields leave the server, per caller:* the caller's own `rights.translate` and `rights.manageJobs`, and `mayAct` for the one shown run. No `startedBy`, requester id or handle leaves (SC4, R13). The refusal sentences name no requester and no cause the client does not already know.
  - *Asking again:* the client never decides a right; on a sign-in it only asks the server to render the flags again, reading whether a user is present and never an id (R13).
  - *Identity:* unchanged. The provider reuses `panelPrincipal`; the routes use Payload's session.
  - *Tenant isolation:* the plugin has no tenants; a document is reachable only through Payload's read access (`requireReadableDocument`), checked before any run is read.
  - No new secret, no new route, no change to any route's answer.
- **UI state:**
  - *State kind:* `mayAct` in the server cache; `rights` a server-rendered value in the config context (see Accepted deviations); a refusal is component state in `useActionError`, above `RunBar`, so it survives the button unmounting.
  - *Run bar states:*
    - loading: "Reading the translations…", no buttons, no refusal (no command can be pressed before the first read);
    - unread or no-right: bar hidden (existing); with a refusal held, the refusal line alone;
    - idle: unchanged; Start is not gated by `mayAct` (R4 words its refusal); idle without a plan or `nothing-joinable` with a refusal held: the refusal line alone;
    - queued or translating, `mayAct` true: Run now (queued only) and Cancel;
    - queued or translating, `mayAct` false: status line only;
    - failed, `mayAct` true: Retry and Start; `mayAct` false: Start only;
    - refusal shown: its own `role="alert"` line, first in the bar; the state's line (status or failure) and the remaining buttons stay; tied to the run it was raised on (`live:` or `failed:` plus `queuedAt`, `idle`, `unread`) and cleared by the next command or when that key changes;
    - button removed under focus: `useFocusKeptInBar` moves focus to the refusal line when there is one, else to the state's line;
    - stale rights: the button is pressable, the refusal is worded, the refetch removes it.
  - *Field control states:* hidden, ready, translating, failed; a 403 is worded in the tooltip of "Couldn't translate" (open question 8).
  - *Mutation feedback:* nothing is optimistic; every mutation refetches in `onSettled`, so a refused control is gone in the first render that shows the refusal.
  - *Lifetime:* `mayAct` follows polling and focus; `rights` follows the layout and every sign-in; a refusal follows the run it was raised on.

### Requirement coverage
| R | Design element |
|---|---|
| R1 | `TranslateFieldControl.tsx:71` draws from `abilities.translateField && rights.translate`; `rights.translate` from `holdsGateInPanel(RightTable.resolve(TRANSLATE))` in `CacheProvider.server.tsx`, asked again after every sign-in by `useRefreshOnSignIn` (D2); a change of rights without a sign-in is seen at the next full load, and until then each press gets the worded 403 |
| R2 | `mayAct` from `authorisedToStart` gates Run now (`LiveControls`) and Retry (`FailedControls`); an own run and a `manageJobs` holder keep them |
| R3 | `useRunCommands.cancel` turns a non-empty `refused` (or a 403) into the cancel-refused sentence, shown as the bar's refusal line and tied to the run; Cancel is hidden by `mayAct`, so this covers a change after the read; AC6's text is amended (D4, open question 4) |
| R4 | `useRunCommands` enqueue: `queued === 0` with a non-empty `refused` gives "You may not change this document, so nothing was queued."; an empty `refused` keeps "The server queued nothing for this document." |
| R5 | partial: a 403 on Run now or Retry gives the run-refused sentence, saying what was refused and that rights or the document's runs changed since the panel loaded; the `onSettled` refetch removes the button while `mayAct` is false; the actual cause is not named, since the route cannot send it under "display only"; AC8's text is amended (D4, open question 4) |
| R6 | flags from `RightTable.resolve` gates, the ones the routes ask; `mayAct` from `authorisedToStart`, shared with the run route |
| R7 | routes unchanged; flags evaluated on the server for the signed-in user; the client only ever offers less |
| R8 | out of scope |
| R9 | out of scope |
| R10 | out of scope |
| R11 | `mayAct` on `RunOf`, computed in `get-document-state` by `authorisedToStart` (per-collection refusal included); Run now, Retry and Cancel drawn only where true; a run with no requester is false (open question 1) |
| R12 | `TranslateKitConfig.rights: { translate, manageJobs }` beside `abilities`; `rightGates` typed from the keys of `UserRights`; the field control reads `rights.translate`; the flags are asked again on every sign-in (D2) |
| R13 | the client reads `rights.*` and `state.mayAct` only; the sign-in trigger reads whether a user is present, never an id; no requester on the wire; a source test forbids `startedBy` and requester fields under `src/client` and `src/types/wire`, and the hook test forbids `.id` and `ownerOf` in `useRefreshOnSignIn.ts` |

### Vector gates
- **structure:** no gate beyond ST1–ST6; checked in the ADRs and under Rejected / grafted.
- **security, wrong-caller gate** (the read's `mayAct`, the provider flags, the sign-in refresh, the worded refusals):
  - (a) no session: the read answers 401 before any run is read; `panelPrincipal` finds no user, so every flag is false; no refresh fires while `useAuth` is null; a 401 on a press keeps today's text and is not worded as a refused right;
  - (b) a user who does not own the run: `mayAct` is false unless they hold `manageJobs` and may update the document, so no control is drawn; on an out-of-date view the press gets the neutral run or cancel sentence, which names no requester (SC4);
  - (c) another reader guessing an id: Payload read access refuses before `mayAct` is computed; `mayAct` and the sentences reveal no requester;
  - (d) revoked a minute ago: a press gets the worded refusal, then the refetch hides the button (`manageJobs` revoked) or turns the bar `unread` (`translate` revoked) with the refusal line still drawn; the field control keeps its buttons until a full load or a sign-in, and each press gets the worded 403.
- **ui-state, bad-network gate** (run bar, field control, the sign-in refresh):
  - (a) slow first load: the bar shows its loading line with no buttons and no refusal; after a sign-in the field buttons appear when the refresh lands, drawn until then from the previous render;
  - (b) load fails: a failed read hides the bar, but a held refusal is still drawn alone; a failed refresh after a sign-in leaves the flags as rendered (all false after a login-page load) until a reload;
  - (c) a save fails after success was shown: nothing is optimistic; a cancel `refused`, which used to look like success, now raises the refusal line; a 403 is worded and the refetch draws the truth;
  - (d) a second tab changed the data: the read refetches on focus and polls while a run is live; a press against an outdated view gets the refusal sentence, tied to the run the refetch shows and cleared when that run ends or changes; a sign-in in another tab is not seen here until this tab's own sign-in or a reload, and the routes still refuse.

### Decisions (ADRs)

#### D1. What `mayAct` means and where it is computed
- **Superseded 2026-12-10 by the owner, after review:** the one boolean is replaced by `may: { run, cancel }`; `may.run` keeps this decision's rule (`authorisedToStart`), `may.cancel` takes the rule `/cancel` asks over the document's live runs, so a `manageJobs` holder sees Cancel on a run with no requester. The contract's owner decisions carry the reasons; the text below is the decision as first taken.
- **Context:** the run route refuses a run with no requester before asking the rule (`run-translation/handler.ts:53`); cancel asks the bare rule (`cancel/handler.ts:92-96`). The owner decided on one `mayAct` boolean, computed by the route's rule, gating Run now, Retry and Cancel. A run has no requester only when it was queued by a save with no user (`recordThenNotify.ts:64`).
- **Options considered:**
  - The bare rule (`authorisedHandles` alone). Draws Run now on a requester-less run for a `manageJobs` holder, which always answers 403; fails R2 and R5.
  - The strict conjunction, requester present and the rule (centralised-policy and least-privilege priorities).
  - Two booleans, `mayAct` for Cancel and `mayRun` for Run now and Retry (data-minimisation priority). Reopens the owner's one-boolean decision.
  - Let the run route accept a requester-less run. Changes server behaviour; ruled out by "display only".
- **Decision:** the strict conjunction, through `authorisedToStart`, called by both the run route and the read; cancel keeps the bare rule. One predicate answers the route and the read, so they cannot drift (SC1, SC2); two callers, one existing (ST1); the read is the only owner of `mayAct` (ST4); only a boolean leaves (SC4). It stays inside the owner's decision: one boolean, the run route's rule, controls drawn only where it is true.
- **Consequences:** in the document panel a `manageJobs` holder sees no Cancel on a requester-less run, though the cancel route would allow it. The bulk panel can still clear it, but only for users who also hold `translateInBulk` (open question 1). Each read with a shown run adds one Payload `update` access check and, for someone else's run, one `manageJobs` gate call; a read with no shown run adds nothing.
- **Reversible:** yes — an internal wire field in one package; a second document-level flag later is one wire member and one control condition. A per-locale run control is not: it needs `mayAct` per shown run and cancel addressed to a run, across both sides of the read (seam-trace finding 6).
- **Guarded by:** a parity test in `server/shared/access/__tests__` that feeds one case table (own run, another's run, another's run with `manageJobs`, no requester, per-collection refusal) through the read and the run route built by `createTranslationRoutes` (or a boot), not by the handlers alone, so the check each route is wired with is part of what is tested (seam-trace finding 5), and asserts `mayAct` is true exactly when the run route does not answer 403; added in steps 1–2. The unchanged `authorisedHandles` tests keep the cancel rule pinned.

#### D2. Where the per-user flags are evaluated, how they reach the client and what asks for them again
- **Context:** the field control sits outside any slot gate. The admin provider renders in Payload's root layout and receives `payload`, `i18n` and `user` in its server props; `routeCutOff` already travels to it as a function. `holdsGateInPanel` memoises a gate by identity within a render and the signed-in user per render; `RightTable.resolve` returns the same function object the slot gates get. The root layout is rendered again only on a full load or a `router.refresh()`. Payload's login form calls `setUser(data)` and then `router.push`, a soft navigation; nothing in Payload or the plugin refreshes on an auth change. `useAuth` goes to `null` on logout, a failed token refresh or inactivity; a token refresh gives a new object with the same id. The seam trace (finding 2) showed that a refresh on a change of user id, reusing `useLastSignedInUserId`, misses a logout and login as the same user, so a newly granted `translate` stays hidden until a reload; that hook must keep ignoring `null` for the bulk selection's privacy sweep. The field control returns `null` when not allowed (`TranslateFieldControl.tsx:118`), and a `/field` 403 has two causes: the route guard on `translate`, and Payload document read and update access (`translate-field/handler.ts:64-70`).
- **Options considered:**
  - Evaluation in the admin provider through `holdsGateInPanel`, asked again by a refresh on every sign-in that reads only whether a user is present (all three priorities agreed on this core; taken bare from url-as-state).
  - The same, plus a refresh when the field route answers 403, through a shared `useServerRefresh` wrapper (server-cache-first).
  - The same, plus all-false rights while signed out or while the refresh is pending, a reconcile context, and a refresh on a field 403 (optimistic-local).
  - A refresh on a change of user id, reusing `useLastSignedInUserId` (the first revision of this design). Misses finding 2 and compares ids.
  - Flags in the query cache behind a new read route, refetched on focus and sign-in (considered by server-cache-first). Contradicts the owner's "flags beside the abilities" and adds a route and a loading state.
  - Flags in the URL (considered by url-as-state). The client would assert its own rights (SC1, R7).
  - A field-level `GuardedTarget` wrapper. Fresh per page, but contradicts the owner's placement; kept as the last fallback.
- **Decision:** the admin provider evaluates the flags; `client/app/cache/useRefreshOnSignIn.ts`, called once by `CacheProvider.tsx`, asks for them again on every sign-in and does nothing else. It keeps `wasSignedOut = useRef(user == null)`; an effect on `signedIn = user != null` calls `router.refresh()` when `signedIn && wasSignedOut.current`, then sets `wasSignedOut.current = !signedIn`. Evaluated on the server for the signed-in user (SC1); the gates are the `RightTable` entries the routes ask (SC2, R6); `CacheProvider.server.tsx` is a boundary file allowed to import `server/shared` (ST2); `holdsGateInPanel` gains a second caller (ST1); a missing gate is false. The trigger reads presence only, so R13 holds to the letter and needs no owner confirmation; `rights` keeps one owner, the server render, with no client copy (ST4); nothing new is shared (ST1). A refresh on a field 403 is rejected: on a revoked `translate` it unmounts the control together with its refusal and drops focus to the page body (UI3, and the ask's "never swallowed"), and on the document-access cause it changes nothing while costing a full layout render with every gate on each press. The local mask is disqualified: it decides a right from something other than a server flag (R13, the owner's decision of 2026-12-10), gives `rights` a second input (ST4), and on a failed refresh shows the previous render anyway. The shared wrapper is disqualified (ST1: two new callers, and it only forwards to `useRouter().refresh`).
- **Consequences:** cost per layout render (a full load, or the refresh after a sign-in; a soft navigation costs nothing): `translate` adds no gate call where a `translate` slot gate renders in the same request, else one; `manageJobs` adds one gate call; a host auth-strategy run is added only on pages with no guarded target. The refresh fires once on a login from a loaded login page and once on a logout and login, as the same user or another, without a reload; never on a full load while signed in or on a token refresh. Until it lands the field control draws from the previous render (all false after a login-page load, the previous user's flags after a soft switch of user): display only, and the route refuses in words. If it fails, the flags stay as rendered until a reload. A change of rights without a sign-in stays unseen until a full load (UI1, narrowed); a revoked `translate` keeps the field buttons and each press gets the worded 403 (D4). The package imports `next/navigation` for the first time, so the provider tests mock `useRouter`. Unverified: that a refresh fired from the effect after `setUser` lands after the form's `router.push`; fallback, fire on the first render after the path leaves the login route while signed in (still presence only); last resort, the field-level wrapper, which reopens placement.
- **Reversible:** yes — one package, one client hook, no stored data, no route change.
- **Guarded by:** `client/app/cache/__tests__/useRefreshOnSignIn.test.tsx` with mocked `useAuth` and `next/navigation`: refreshes for signed in at mount 0, null to a user 1, a user to null to the same user 1 (finding 2), the same id in a new object 0, null to a user object with no `id` 1 (proves no id is read); a source assertion that the hook reads no `.id` and no `ownerOf`; `BulkSelectionUser.test.tsx` stays green, so `null` is still ignored there; the provider tests in `client/app/cache/__tests__/CacheProvider.server.test.tsx` (gates asked, missing gate false, no user false, one call per gate per render shared with a slot gate); all added in step 5. The user-aware boot test (AC9) and the logout-and-login walk in step 7.

#### D3. Shape of the per-user flags, and whether `manageJobs` is sent
- **Context:** `abilities.translate` means "the route is registered" and feeds `barState`, `runOffer` and `runPlan`; `deriveAbilities` is pinned by two tests. The owner's decision, R12 and AC9 name `translate` and `manageJobs`. After D1, no client control reads `manageJobs`.
- **Options considered:**
  - A separate `rights` beside `abilities`, `translate` only (all three priorities, on data-minimisation grounds).
  - A separate `rights` with both flags (the centralised-policy fallback).
  - Per-user flags merged into `abilities`. Silently changes what `abilities.translate` means.
- **Decision:** `rights: UserRights` with `translate` and `manageJobs`, beside `abilities`, typed in `types/wire/UserRights.types.ts`. The field control derives `abilities.translateField && rights.translate` at render (UI4). Sending `manageJobs` follows the owner's decision; it is the caller's own right, so SC4 is not breached; it costs one gate call per layout render. Dropping it is the owner's call (open question 2).
- **Consequences:** every `TranslateKitConfig` fixture gains `rights`, and the type check finds them all. `rights.manageJobs` has no reader; a later control that drew Run now from it would hide the button on a user's own run, the case the owner's `mayAct` decision exists to prevent.
- **Reversible:** yes — removing `manageJobs` deletes one member and one gate call.
- **Guarded by:** `rights` is a required member of `TranslateKitConfig`, so the type check fails any consumer or fixture without it (step 5); the `deriveAbilities` pin tests stay unchanged; the `LiveControls` test "own run, `rights.manageJobs` false, Run now drawn" (step 3) fails if a control switches to the flag.

#### D4. Refusal wording, and how long a refusal stays on the bar
- **Context:** `useRunCommands.cancel` drops `{ refused }`; enqueue says "queued nothing" with no reason; a run 403 shows the bare "Forbidden". The 403 body is always "Forbidden"; `ApiRequestError` gives 401 and 403 the same reason `"forbidden"` and keeps `status`. Changing a route's 403 body changes the route's answer, and no decision sanctions that. A 403 on `/run` has four causes (the route guard refusing `translate`, another user's run without `manageJobs`, a document the user may not update, a run with no requester); cancel answers 200 `{ refused }` with no cause and 403 only from its `translate` guard; `/field` has two 403 causes. The seam trace showed the first revision's sentences naming two of the four causes (finding 3), and the error, which replaced the state's line until the next command, hiding a later run's failure and outliving the run into the idle bar (finding 4). Mutations refetch the read in `onSettled` and `mutateAsync` settles after it, so the error is set after the refetched read is in the cache. On `unread`, `no-right`, idle without a plan and `nothing-joinable` the bar draws no line, so an error passed to `BarLine` is invisible there. The wire carries `queuedAt` for every run, failed included. `useActionError` has four users and stays generic.
- **Options considered:**
  - Sentences saying the panel's view changed; the key private in `useRunCommands`; the refusal as a separate line (server-cache-first).
  - Cause-free sentences; an optional `scope` on the shared `useActionError`; the refusal drawn alone on an `unread` bar (url-as-state).
  - Sentences listing every possible cause; a shared cause-neutral `cancelRefusalText` that also rewords the bulk panel; a key of kind plus `queuedAt` (optimistic-local).
  - Two-cause sentences, the error replacing the line until the next command (the first revision). Fails findings 3 and 4.
  - The server names the cause in the 403 body. Changes route answers; ruled out by "display only"; the only way to name the cause (open question 4).
- **Decision:**
  - *Wording*, constants beside their one caller, texts the owner's to cut: Run now and Retry on `status === 403`: "The server did not run this translation: your rights or this document's runs changed since the panel last loaded."; Cancel on a non-empty `refused` or `status === 403`: "The server did not cancel this run: your rights or this document's runs changed since the panel last loaded."; enqueue with `queued === 0` and a non-empty `refused`: "You may not change this document, so nothing was queued." (exact: for one document `refused` is non-empty exactly when update access is refused), an empty `refused` keeps "The server queued nothing for this document."; a field 403, in the field-control widget model: "You may not translate this field: you lack the right to translate, or you may not change this document." A 401, a network error and a timeout keep today's texts. No shared refusal text (ST1); `CancelQueued.tsx` is untouched.
  - *Why "changed since the panel last loaded" is true:* Run now, Retry and Cancel are drawn only where `mayAct` was true on the last read; that read is guarded by the same `translate` gate, `mayAct` uses the run route's rule (D1), and the start rule implies the cancel rule. So a refusal means a right, document access or the newest run changed between that read and the press (finding 1 counts as the last). It is not claimed for Start, which `mayAct` does not gate. It holds while the read and the run route get the same check (step 2's parity guard).
  - *Lifetime:* `useRunCommands(document, onStarted, bar)` takes the derived `BarState`; `TranslationsPanel` derives `plan` and `bar` first. The hook keeps a private anchor `{ error, key }`, adopted during render when `error !== anchor.error` (the pattern `useLastSignedInUserId` uses), and returns the error only while `keyOf(bar) === anchor.key`. Unexported `keyOf`: queued or translating → `live:<queuedAt>`; failed → `failed:<queuedAt>`; unread → `unread`; loading → `loading`; every idle kind → `idle`. The next command still clears it; `useActionError` is unchanged.
  - *Rendering:* `BarLine` loses its `error` prop and shows only the state's text. `RunBar` draws the refusal once, as its own `role="alert"` line first in the bar, so `useFocusKeptInBar` lands on it unchanged, and draws it alone when the bar would otherwise draw nothing.
  - Invariants: no shared text and no option on a shared hook (ST1); one owner of the refusal, its visibility derived (ST4, UI4); `features` → `entities` type and `widgets` → `features` only (ST2); every bar state listed (UI3, D5); no requester revealed (SC4); routes unchanged (SC1).
- **Consequences:** R5 is partial: the panel says what was refused and why at the level the client can know, not the actual cause; naming it needs a route change the owner must sanction. AC6 and AC8 must be amended (open question 4). A refusal raised on a live run goes when that run fails, ends or is replaced, and the failure line is always visible; a busy enqueue answer shows while the other run is live, then clears; a Retry refusal stays above the same failed run's line until the next command or a new run; a revoked `translate` turns the refetch into `unread` and the refusal line is still drawn; a refetch that fails after a refusal behaves the same. The field sentence stays the tooltip of the visible "Couldn't translate" (open question 8). One more line can appear in the bar. Assumption pinned by a test: the first render that sees the error already holds the refetched read (TanStack sets the observer's result when the query updates, before the mutation's promise settles); fallback if it lags one render, adopt on the first render whose `read.dataUpdatedAt` is newer than the press.
- **Reversible:** yes — client text and client state only.
- **Guarded by:** `useRunCommands` tests on the stub world with a real `QueryClient`: a 403 on Run now and on Retry gives the run sentence and the first render showing it has no button (`mayAct` false); 401, network and timeout keep their texts; cancel `refused` and cancel 403 give the cancel sentence; enqueue `refused` gives the update sentence and an empty `refused` the old text; finding 4 replayed (live to failed shows the failure line and no refusal; failed(q1) to failed(q2) no refusal; busy to idle no refusal; queued(q) to translating(q) keeps it); a 403 followed by an `unread` refetch still shows it. `RunBar` tests: the refusal line is first with `role="alert"`, drawn alone on `unread` and on idle without a plan, and focus lands on it when the pressed button unmounts. `BarLine` has no `error` prop, so a caller still passing one fails the type check. All in step 4; a field-model test for the 403 tooltip in step 6.

#### D5. How `mayAct` reaches the controls, and the bar's screen states
- **Context:** `LiveControls` and `FailedControls` take `BarState`, built in `barState.ts` from the wire run.
- **Options considered:**
  - A `mayAct` field on the queued, translating and failed `BarState` (all three priorities).
  - The controls read the wire run directly, bypassing the entity model.
- **Decision:** a `BarState` field copied in `runBarStateOf`; revision 2 also copies `queuedAt` into the `failed` variant, which the wire already carries, so a refusal can be tied to the failed run it was raised on (D4). Run now when `abilities.runNow && state.mayAct`; Cancel when `abilities.cancel && state.mayAct`; Retry when `abilities.runNow && state.mayAct`. Start is not gated (UI3, UI4).
- **Consequences:** the stub world, the entity model tests and the panel fixtures change. The bar's states, including the refusal line, are listed under UI state (revision 2 replaces "the alert replaces the status line").
- **Reversible:** yes.
- **Guarded by:** `LiveControls`, `FailedControls` and run-bar tests over both values of `mayAct` (AC3, AC4, AC14), and a focus test where the focused button unmounts after a refetch; step 3.

#### D6. A host that replaced `documentTranslation`
- **Context:** `MANAGE_JOBS` belongs to `documentTranslation`, so `RightTable.resolve(MANAGE_JOBS)` is undefined when a host replaced that module. `rightCheck` throws for an unknown right (`moduleContextFor.ts:36-43`), but it is called only inside `documentTranslation`, which always declares the right. `TRANSLATE` always resolves. The document read is mounted only by `documentTranslation`.
- **Options considered:**
  - Rely on `rightCheck` answering false. It throws; the reading is wrong.
  - Resolve-or-false in the provider only.
- **Decision:** the provider maps an undefined `MANAGE_JOBS` gate to `rights.manageJobs = false` and throws nothing. The read needs no fallback, since it exists only alongside `documentTranslation` (SC1, fails closed).
- **Consequences:** nothing breaks; a host's own read without `mayAct` hides the run controls.
- **Reversible:** yes.
- **Guarded by:** the AC11 boot test with a hand-written module replacing `documentTranslation`: the boot succeeds and `rights.manageJobs` is false; step 7.

### Build sequence
1. Shared rule: add `authorisedToStart` with tests; switch `run-translation/handler.ts` to it and drop the inline `startedBy` check, with the same answers — one "may start" rule, unblocks the read · covers: R6, R7, R11 · one task · incremental
2. Read and wire: `mayAct` on `RunOf`; `mayManageJobs` in `GetDocumentStateConfig`, wired in `createTranslationRoutes.ts`; `stateOf` computes `mayAct` only for a shown run and passes it into `documentRunStateOf`; stub world and server fixtures; tests AC13, the D1 parity test built through `createTranslationRoutes` (or a boot), and the source test forbidding requester fields on the client and the wire — the read carries the answer · covers: R11, R6, R13 · one task · incremental
3. Run bar: copy `mayAct` into `BarState`, and `queuedAt` into the `failed` variant; gate Run now and Cancel in `LiveControls` and Retry in `FailedControls`; focus test; tests AC3, AC4, AC14 — no control drawn that the server would refuse · covers: R2, R11 · one task · incremental
4. Refusal wording and lifetime: the run, cancel and update sentences as constants in `useRunCommands.ts`; `readable` maps `status === 403` on Run now, Retry and Cancel; cancel reads `refused`; enqueue words a non-empty `refused`; `useRunCommands` takes `bar`, with the private `keyOf` and the render-adopted anchor, and `TranslationsPanel` derives `plan` and `bar` before it; `BarLine` loses `error` (four callers updated) and `RunBar` draws the refusal line first, and alone where the bar draws nothing; the D4 `useRunCommands` and `RunBar` tests, AC6 and AC8 to the amended text, AC7 — every refusal said in words and tied to its run · covers: R3, R4, R5 · one task · incremental
5. Per-user flags and the sign-in refresh: `UserRights.types.ts` and `TranslateKitConfig.rights`; `plugin.ts` passes `rightGates` typed from the keys of `UserRights` (seam-trace finding 7); `CacheProvider.server.tsx` asks them through `holdsGateInPanel`; `CacheProvider.tsx` passes `rights` and calls the new `useRefreshOnSignIn`; config fixtures; the D2 provider and hook tests with the `next/navigation` mock; a walk in `apps/dev` (log in through the form as the editor, open a document without a reload), applying the path-leave fallback if the refresh loses against `router.push` — the user's own rights reach the client and follow every sign-in · covers: R12, R1, R6, R7, R13 · one task · incremental
6. Field control: `allowed: abilities.translateField && rights.translate`; the widget model words a 403 with the two-cause sentence, with no refresh; tests AC1, AC2, AC15 and the 403 tooltip test — the field control matches the right · covers: R1, R12, R13 · one task · incremental
7. Boot tests and checks: AC9 (user-aware boot) and AC11 (hand-written module); AC10 request-level negatives on `POST /field` and `POST /run`; walks as admin, editor and staff (AC1, AC2, AC5), a walk where `translate` is granted to a signed-in user who logs out and in without a reload and then sees the field control, and a walk where `translate` is revoked and Run now pressed (the refusal line stays on the hidden bar); AC12 diff check; tests, type check, lint and the real build; propose the README line to the owner — the whole holds on a real boot · covers: R6, R7, R1, R2, R5 · one task · incremental

### Open questions / unresolved
1. **Cancel on a run with no requester (D1).** assumed: one strict `mayAct` — a `manageJobs` holder sees no Cancel on such a run in the document panel; only the bulk panel clears it, and only for users who also hold `translateInBulk` — owner to confirm. The alternative is a second per-run flag for Cancel, which reopens "one `mayAct` boolean". Blocks nothing.
2. **`manageJobs` flag with no reader (D3).** assumed: sent, as the owner decided (R12, AC9) — owner to confirm, or drop it to save one member and one gate call per layout render. Blocks nothing.
3. **Resolved in revision 2: flags after a login without a full reload (D2).** The refresh fires on every sign-in and reads only whether a user is present, so no id is compared and R13 needs no confirmation. Left to check: that the refresh lands after the login form's `router.push` (the step-5 walk), with the path-leave fallback. Blocks the completion of step 5 only if both the walk and the fallback fail.
4. **R5's "why" is partial; AC6 and AC8 must be amended (D4).** No client sentence can name which of the four `/run` causes applied: the 403 body is "Forbidden", and changing it breaks "display only". assumed: (a) the sentences that say the panel's view changed, with AC6 amended to "the panel shows the cancel-refused sentence and the run stays" and AC8 to "the panel shows the run-refused sentence, which holds for each of the four causes, and after the refetch no Run now is drawn while `mayAct` is false" — owner to confirm and cut the texts; or (b) sanction a cause in the 403 body as a separate task. Blocks nothing; step 4's AC6 and AC8 tests use the amended text.
5. **Auto-translate publishes without asking a right (R8).** Stays with the owner, outside this task.
6. **The bulk panel's cancel clause (new, non-blocking).** "you may not cancel runs another user queued" (`CancelQueued.tsx:67`) is wrong for a run with no requester and for a document the user may not change. It predates this task and is outside R1–R13. The bulk panel's Cancel is not gated by `mayAct`, so the document panel's sentence cannot be reused there; rewording it is a separate task if the owner wants one.
7. **Start's 403 still prints "Forbidden" (new, non-blocking).** Causes: a revoked `translate`, `publish`, or a requester that cannot be named. Outside R1–R13, which ask only about Start's 200 `refused`.
8. **The field's refusal is visible only as a tooltip (new, non-blocking).** The worded 403 is the tooltip of "Couldn't translate" (`ControlBody.tsx:58-63`). assumed: keep today's layout — owner to confirm, or show the sentence as text.
9. **Owner notes from the seam trace.** Finding 1: Run now, Retry and Cancel act on the document's newest run at press time, not the run the bar shows; the D4 sentence counts that as "the document's runs changed", and sending the shown run is a separate task. Finding 6: a per-locale run control changes the read on both sides (D1's reversibility line). Neither needs a design change here.

### Accepted deviations (if any)
- **UI1 — `rights` is server data held in the config context, not the query cache.** Permitted by the owner's decision of 2026-12-10 that the user's rights reach the client as per-user flags beside the route-derived abilities. Narrowed in revision 2: the flags are asked again on every sign-in, so only a change of rights without a sign-in waits for a full load. Cost: harmless for security, since the routes still refuse in words; a revoked `translate` keeps the field buttons until then. Revisit if the step-5 walk and its fallback both fail.

### Rejected / grafted (for the record)
Revision 1:
- Two per-run flags (`mayAct` and `mayRun`, data-minimisation): disqualified on D1; reopens the owner's one-boolean decision, and its boolean-only predicate would make the run route re-derive the branded handle.
- The bare rule as `mayAct`: rejected; fails R2 and R5.
- `runVerdictsOf` (centralised-policy): `authorisedToStart` taken instead; same rule, keeps the `AuthorisedHandle` and mirrors `authorisedHandles` (ST1, ST5).
- Dropping `manageJobs` from the flags (all three): not adopted; no sanctioned decision permits it; carried as open question 2.
- Asking `translate` only when the field route is registered (least-privilege): not grafted; it optimises an unmeasured cost.
- Grafted: compute `mayAct` only for a shown run; `types/wire/UserRights.types.ts`; the memo-sharing test; the check-first step.

Revision 2 (D2 and D4 reopened by the seam trace):
- `useServerRefresh` in `client/shared` (server-cache-first): disqualified, ST1 (two new callers) and a function that only forwards to another. The refresh on a field 403: rejected; the control unmounts with its refusal and drops focus, and it cannot help with the document-access cause.
- The all-false rights mask and the reconcile context (optimistic-local): disqualified, R13 (the owner's decision), ST4 and ST1; a failed refresh shows the previous render anyway.
- `scope` as an option on the shared `useActionError` (url-as-state): disqualified, ST1; one caller's need added to a hook with four users.
- Cause-free sentences (url-as-state): rejected; no "why" at all.
- Cause-list sentences and a shared reworded `cancelRefusalText` (optimistic-local): rejected; long, and the bulk panel cannot use the document panel's sentence, so the shared text has no second caller (ST1). The first revision's `cancelRefusalText` is dropped for the same reason.
- The first revision's id-change trigger and two-cause sentences: replaced (findings 2 and 3).
- Spine: server-cache-first. Grafted from url-as-state: D2 with nothing beyond the sign-in trigger; the refusal drawn alone where the bar draws no line. From url-as-state and optimistic-local: the refusal line first. From optimistic-local: the replay of finding 4 as tests. From server-cache-first: the "user object with no id still fires" test and the path-leave fallback.
- Corrected against the code: the key uses `queuedAt` for failed runs (failed to failed of another run kept the alert); the refusal is drawn by `RunBar`, not `BarLine` (it was invisible on bars with no line); the field 403 has two causes; a Cancel 403 from the route guard is worded; the reorder in `TranslationsPanel` is safe (the plan and the bar do not read the commands).
- Re-check of the whole: `app/cache` → `next/navigation`, `@payloadcms/ui`; `widgets/translate-document` → `features/run-bar` → `entities/translation` → `types/wire`; all down, no cycles (ST2, ST3); one owner for `rights` and one for the refusal (ST4); no new shared abstraction (ST1); only `.server.tsx` boundary files import server code.

### Next

The design has six seams between parts (the shared rule and the run route; the shared rule and the read; the wire `mayAct`, the bar state and the controls; `plugin.ts`, the provider, the sign-in refresh and the field control; the run commands, the repository answers and the bar's refusal line; the field control and `POST /field`), so the changed seams (the sign-in refresh, and the refusal's key and rendering) are walked again before step 1.
