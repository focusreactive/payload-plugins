## Architecture Design — one bar starts and steers the document's run

### The ask (ground truth)

The document Translations panel gets one sticky bar under its header that starts and steers the
document's single run; locale rows get a "joins the run" checkbox and grey text saying what each
locale gets; every per-row and per-tree start or run button goes; and `/enqueue` accepts a scope per
target locale in one run. Constraints: one run per document stays (`admitWork`); `/enqueue` is a
public route documented for hosts; `server/features/enqueue-translation/handler.ts` sits at 78 of 80
statements; client layering is strict (no feature imports a feature); stored rule names (`stale`) and
run-row shapes must not change.

Requirements: 2026-12-07-one-bar-for-the-run.task.md

**Vectors:** structure + ui-state + contract (leading: ui-state) — ui-state: the ticked set and each
locale's field pick move out of the tree into the panel, and the bar shows one state at a time derived
from the run; contract: the `/enqueue` body that hosts call directly changes shape and needs a
compatibility story. Stack pack: headless-cms (Payload); its contract rules HC2, HC3, HC5, HC6 are
untouched by this work (no block rendering, webhook or editor markup), and HC1, HC4 are advice only.

NFR dispositions:

- Failure and consistency — decided: nothing is shown as done before the server answers (D5).
- Security — decided: the per-locale body passes the same guards for every locale it names (D2); bar
  controls show only under their abilities (D4, D6).
- Migration, rollout, contract versioning — decided: an additive optional member; shared-only bodies
  behave exactly as today (D1). No stored data changes.
- Performance — N/A: no new request; polling unchanged. One refetch is added when the tab regains
  focus.
- Accessibility — decided: the bar's text is `role=status`, `role=alert` when failed; checkboxes and
  bar buttons name their locales by label (R23).
- i18n — N/A as a layer: the plugin has no label set; strings stay inline English with
  `client/shared/lib/text/plural.ts` for plurals.

### Decision points

- D1 [load-bearing] The per-locale scope on the `/enqueue` wire, its relation to the shared members, and what `rebuild` means beside it (axis: contract-shape + versioning-compat · irreversible)
- D2 [load-bearing] Where the server checks the per-locale body and turns it into one scope per locale (axis: trust-boundary + placement · reversible)
- D3 [load-bearing] Where the ticked set and each locale's pick live on the client, and for how long (axis: state-kind + sync-lifetime · reversible)
- D4 [load-bearing] The bar's screen states and how the one state is derived from the read (axis: screen-states · reversible)
- D5 [load-bearing] What the bar shows between a press and the server's answer, and on refusal or failure (axis: mutation-feedback · reversible)
- D6 [load-bearing] Placement, dependency direction, new abstractions and deletions (axis: placement + dependencies + abstractions · reversible)
- D7 [minor] The source of each number in the row's grey text and the bar's summary (axis: dataflow-state · reversible)
- D8 [minor] What rows show and allow while a run is live (axis: screen-states · reversible)

### How it lands on the system

Paths relative to `packages/payload-plugin-translator/src/`.

- **Reuse.** The one panel read `entities/translation/queries/useDocumentTranslationState.ts` already
  carries the document-level field tree, each locale's verdicts, drift and run state, so every count
  and state is available with every tree closed. Pure selection helpers in `entities/translation/model/`
  (`initialSelection`, `toggleNode`, `withWholeParts`, `lockedAddresses`, `listAnswersFor`,
  `allAddresses`, `driftCountsOf`, `hasLiveRun`, `liveRunLocales`, `localeRowOf`). The mutations
  `useQueueDocumentTranslation`, `useRunDocumentTranslation`, `useCancelTranslations` already refresh
  every translation read before they settle. `rejectBusyEnqueue.ts` already turns `busy` into a typed
  refusal. The admin client already has a 15 s timeout (`client/shared/api/createRequest.ts`) and no
  automatic retry. `shared/ui/Checkbox`, `shared/ui/MoreMenu`, `shared/ui/ErrorLine`,
  `shared/lib/utils/react/useActionError`.
- **Server reuse.** `TaskInput` already carries per-task filters and lists; the run record stores one
  row per (run, locale) with its own filters and lists; the Jobs runner keeps per-locale lists inside
  one run; Retry re-reads each locale's own row. R20 is already true below the HTTP layer.
- **Touched.** `types/wire/ActionBodies.ts`; `server/features/enqueue-translation/{model,handler}.ts`;
  `client/entities/translation/model/documentEnqueue.ts`; `entities/translation/ui/LocaleStatus`;
  `features/translate-fields` (`PickFields`, `WholeDocument`, `useFieldPick`); `features/locale-actions`
  (`LocaleActions`, `useLocaleCommands`); `widgets/translate-document/ui/{TranslationsPanel,LocaleRowView}`;
  `widgets/bulk-translation-dashboard/ui/CancelQueued.tsx` (refactor only).
- **Fit.** Wire type in `types/wire`; validation and normalising in the enqueue feature's own files;
  pure bar, offer, draft and text rules in the translation entity's model; the bar as a new feature;
  the draft in the document widget, which is the only place above both the rows and the bar.

### The design

- **Abstractions**
  - `LocaleScopeBody` and the `locale_scopes` member (`types/wire/ActionBodies.ts`) — one locale's
    filters and list answers inside one document enqueue. Holds: keys are a subset of the requested
    `target_lng`; entries are strict; never sent with `rebuild: true` or with the top-level `filters` /
    `unlinked_list_answers`. Callers: the `/enqueue` route schema and the client request builder.
  - `runOfferOf(row, abilities)` (entity model, one exhaustive switch) — what a row offers the run:
    `none`, or `{ defaultTicked, scope }`. The checkbox, the default tick, the scope sent and the grey
    text all read it, so they cannot disagree. It replaces the only existing row-kind-to-scope mapping
    (`features/locale-actions/ui/RowControls.tsx`). Callers: the row view and the run plan.
  - `ReasonedButton` (`client/shared/ui/ReasonedButton/`) — a button that is `aria-disabled`, stays
    focusable, and has its reason read out through `aria-describedby`. Callers: `CancelQueued`
    (existing) and the run bar.
  - Pure functions, not new seams: `scopesByLocale`, `localesHoldingNothing`, `barStateOf`, `runPlan`,
    the run-draft operations, `rowScopeText`, `barText`.
- **Dependency direction**
  - Client: widget `translate-document` → features `run-bar`, `locale-actions`, `translate-fields` →
    entity `translation` → `shared`. The bar and the tree never import each other; the widget passes
    the draft to both as props. The client takes values only from `types/wire`.
  - Server: route → enqueue feature files (`model.ts`, `scopesByLocale.ts`, `localesHoldingNothing.ts`,
    `handler.ts`) → existing `runLocales`, `authorisedWork`, `admitWork`, runner. No cycles.
- **Placement**
  - Wire: `types/wire/ActionBodies.ts`.
  - Server (`server/features/enqueue-translation/`): `model.ts` gains the member, the refusal of a mix
    with the shared members, `locale_scopes` in `NARROWS_A_RUN`, and the list schema refusing
    `locale_scopes` through `declaredToBeRefused`; new `scopesByLocale.ts`; new `localesHoldingNothing.ts`
    moved out of `handler.ts`.
  - Entity (`client/entities/translation/model/`): new `runOffer.ts`, `runDraft.ts`, `runPlan.ts`,
    `barState.ts`, `barText.ts`, `rowScopeText.ts`, each with its `*.types.ts`; `documentEnqueue.ts`
    grows the per-locale builder through `scopeMembers`. `ui/LocaleStatus` gets the "Skipped" text.
    `queries/useDocumentTranslationState.ts` refetches on window focus.
  - Feature `features/run-bar/ui/`: `RunBar.tsx`, `useRunCommands.ts`, and per-state parts as the file
    ceilings need.
  - Feature `features/translate-fields`: `PickFields` and `WholeDocument` become controlled
    (`selection`, `answers`, `onToggle`, `onAnswer`, `readOnly`), show a plain count line and no button;
    `useFieldPick` stays, controlled.
  - Feature `features/locale-actions`: `LocaleActions` is the Rebuild confirmation, its error line and
    the row's arrow menu (accessible name "More actions for <label>"); `menuItems.ts` unchanged;
    `useLocaleCommands` keeps the rebuild translate and `keep`, and loses `runNow` and `cancel`.
  - Widget `widgets/translate-document/ui/`: `TranslationsPanel` renders header → `RunBar` → `.body`,
    the footer keeps only the drafts note; new `useRunDraft.ts`; `LocaleRowView` gets the checkbox
    ("Include <label> in the run"), grey scope text, muted state and a read-only tree.
  - Deleted: `shared/ui/SplitButton`, `features/translate-fields/ui/{FooterAction,StickyFooter,useTranslate}`
    and `StickyFooter`'s test, `features/translate-all-locales/`, `features/locale-actions/ui/{RowControls,RunControls}`
    and `RunControls.types.ts`, `widgets/translate-document/ui/useTreeMenu.tsx`, the busy paragraph and
    the `.busy` / `.foot` styles once unused.
- **Data flow and ownership**
  - The server read is the only source of run state, tree, verdicts and drift.
  - The widget draft owns only what the server cannot know, and only the exceptions to the defaults:
    `overrides` (locale → ticked or unticked, recorded only where it departs from the default) and
    `picks` (locale → selection and list answers, only for edited trees).
  - Derived on render: effective ticks, effective pick (stored pick ∩ current tree), whether a pick was
    edited, unanswered lists, each locale's scope, every count, the bar state.
  - Each locale's scope for a started run lives in the run record rows; Retry repeats it with no
    client involvement.
- **ui-state**
  - State kinds: run state, tree and drift in the server cache; the draft in widget component state;
    nothing in the page address — the panel is a drawer whose own open state does not survive a
    reload, and the draft is a private, short-lived working choice.
  - Lifetime: the draft survives closing and reopening a tree while the panel is open. It resets when
    the read's live-run identity (the live run's `queuedAt`, or none) changes — from this tab, a
    Rebuild, or another tab — by adjusting state during render, with no effect and no remount, so open
    trees and the scroll position stay. It is lost when the panel closes or the page reloads (accepted
    loss).
  - Refresh: polling every 20 s while a run is live (unchanged), plus a refetch when the tab regains
    focus.
  - Screens: every bar state is listed in D4; row states during a live run in D8.
  - No optimistic update exists, so no rollback is owed.
- **contract**
  - Shape: one optional member on the document route only; shared-only bodies unchanged; the list
    route refuses the new member.
  - Version story: additive (minor-level). Starting with a mix of shared and per-locale members refused
    keeps the cheap direction open: allowing the mix later is additive, refusing it later would break.
    A host on a plugin older than the member silently gets whole runs; the README marks the member
    "Since v1.0.0".
  - Failure at the seam: 15 s admin client timeout, no automatic retry, the error shown and the read
    refetched; a second delivery answers `busy` and creates nothing.

### Requirement coverage

| R | Design element |
|---|---|
| R1 | `RunBar` between `<header>` and `.body`, a non-scrolling sibling, so it stays in view with no sticky code; one state from `barStateOf` |
| R2 | Idle-ready state: `barText` "Translate N locales" / "Translate <label>" beside "N locales · F fields" from `runPlan` |
| R3 | Queued state: "Queued: <labels>" + Run now (under `runNow`) + "Cancel · N" (under `cancel`) |
| R4 | Translating state: "Translating <label> — k of N locales" + "Cancel · N"; k = delivered + 1 |
| R5 | Failed state: `role=alert` "<label> failed — <message>" + one "Retry · N" calling `/run` once |
| R6 | The busy paragraph in `TranslationsPanel` is deleted; its text becomes the bar's queued and translating states |
| R7 | `features/translate-all-locales/` deleted; the footer keeps the drafts note |
| R8 | Checkbox in `LocaleRowView` from `runOfferOf`, labelled "Include <label> in the run" |
| R9 | `runOfferOf`: behind and not-translated ticked by default; written-by-hand, translated and up-to-date unticked |
| R10 | `runOfferOf` gives `none` for every run kind; an up-to-date row is offered unticked, whole (owner, 2026-12-07: translating an unchanged locale again, or some of its fields, stays possible) |
| R11 | While `hasLiveRun`: no checkboxes, rows outside the run muted, trees read-only (D8) |
| R12 | `rowScopeText`: "Update · k fields", "Whole document · n fields", "k of n fields" (D7) |
| R13 | `RowControls` and `SplitButton` deleted |
| R14 | `RunControls` deleted; run controls only on the bar |
| R15 | `LocaleActions` draws the arrow menu from the unchanged `menuItems.ts`, tree open or closed; Rebuild stays a one-locale run |
| R16 | `LocaleStatus`: "Skipped — the run stopped at <label>" for a not-started locale |
| R17 | `PickFields` controlled, no button, keeps "k of n fields"; edits go to the widget draft |
| R18 | `WholeDocument` loses "Translate all N"; count line only |
| R19 | `locale_scopes` + `scopesByLocale` + `workFor` reading each locale's scope + per-locale `localesHoldingNothing` |
| R20 | Run rows already store per-locale filters and lists and Retry re-reads them; pinned by the extended retry integration test |
| R21 | `admitWork` untouched; a second start answers `busy` |
| R22 | Proposed README text for the panel passage (line 97) and the `/enqueue` passage (around line 323), for the owner's review |
| R23 | Bar buttons' accessible names list locale labels ("Cancel the translation of Español and Français", "Run Español and Français now", "Retry the translation of …", "Translate …"); checkbox labels name the locale |

### Vector gates

- **structure** — no gate beyond ST1–ST6: every new seam has two callers with one existing
  (`LocaleScopeBody`, `runOfferOf`, `ReasonedButton`, `scopesByLocale` serves both routes); edges only
  go down; the file ceilings hold (`handler.ts` shrinks).
- **ui-state — bad network.** (a) Slow first load: header and bar render at once, the bar reads
  "Reading the translations…" (`role=status`, no buttons), no checkboxes exist yet. (b) Load fails:
  the body's existing alert with Try again speaks; the bar shows no controls and no live region of its
  own, so the failure is announced once. (c) A start fails after the screen looked fine: nothing was
  shown as done before the answer; the pressed button reads "Starting…" until the answer and the
  refetch; on failure an error line explains, the ticks and picks are kept, and the refetch shows any
  run the server did create. (d) A second tab changed the run: this panel learns it through the 20 s
  poll while a run is live, the refetch on tab focus, or the next press, which answers `busy` and
  shows the other run; the draft then resets (accepted loss).
- **contract — the other side misbehaves.** (a) Slow: 15 s timeout, pending button with `aria-busy`,
  no automatic retry, error line and refetch; the synchronous runner may exceed it (accepted, Q9).
  (b) Down: error line, draft kept, the rest of the panel unaffected (CT6). (c) Unpromised shape:
  inbound, zod refuses keys outside `target_lng`, unknown keys inside an entry, a mix with the shared
  members, `locale_scopes` beside `rebuild: true`, and `locale_scopes` on the list route; unknown
  top-level keys are still dropped as today. Outbound, a non-JSON answer is caught by `createRequest`,
  and `queued: 0` without `busy` is treated as a refusal. (d) Delivered twice: `admitWork` answers
  `busy` and creates nothing; the bar allows one command in flight. The existing gap between the live
  check and the enqueue is not widened.

### Decisions (ADRs)

#### D1. Per-locale scope on `/enqueue`

- **Context:** `workFor` copies one `filters` / `lists` value into every target
  (`server/features/enqueue-translation/handler.ts`), so one request cannot give two locales two
  scopes. The README documents `filters` on `/enqueue` for hosts, so the route is public. Rebuild stays
  its own one-locale run.
- **Options considered:**
  - `locale_scopes` with a locale without an entry falling back to the shared members (server-cache-first).
  - `scopes` with strict entries, keys required to be resolved targets, and the list route refusing the key (url-as-state; optimistic-local the same without the list refusal).
  - A clean replacement of the shared form — rejected by every candidate: it breaks hosts and gives the bar nothing.
  - Mutual exclusion of the per-locale member and the shared members (raised at adjudication).
- **Decision:** `locale_scopes?: Record<LocaleCode, { filters?: TranslationFilterBody[]; unlinked_list_answers?: Record<LeafAddress, "append" | "replace"> }>`
  on `EnqueueDocumentRequest` only. Rules: keys are a subset of the requested `target_lng`, refused at
  parse with the key named, and a key whose target `runLocales` later drops goes with it; entries are
  strict; `{}` or a missing entry means the whole document; it cannot be sent with the top-level
  `filters` / `unlinked_list_answers`; it joins `NARROWS_A_RUN`, so it is refused beside
  `rebuild: true`; `rebuild`, `unlinked_lists` and `publish_on_translation` stay request-level (so one
  request stays one run); the list schema refuses it through `declaredToBeRefused`; a shared-only body
  behaves exactly as today. The panel sends one entry per ticked locale: behind and unedited → rule
  `stale`; whole → `{}`; edited → a leaves filter plus answers. Justified by CT1 (additive, and
  starting narrow keeps the cheap direction), CT2 (one parse at the edge), CT3 (stored rule names and
  run-row shapes unchanged), ST1 (two callers: the route schema and the client builder).
- **Consequences:** hosts get one unambiguous per-locale form; a host on an older plugin silently gets
  whole runs; a misspelt top-level member is still dropped silently, as today; a per-locale rebuild is
  ruled out.
- **Reversible:** no — removing or renaming `locale_scopes`, or allowing the mix and later refusing it,
  needs a major release and a `docs/DEPRECATIONS.md` entry, because hosts we do not deploy may already
  depend on it.
- **Guarded by:** `types/wire/__tests__/actionBodiesConformToTheRoutes.test.ts` (wire type against the
  zod schema), plus `server/features/enqueue-translation/__tests__/model.test.ts` cases for each refusal
  rule and an unchanged list body — added in build step 1.

#### D2. Server-side checks and one scope per locale

- **Context:** `handler.ts` is at 78 of 80 statements. `localesHoldingNothing` refuses the whole request
  whenever any leaves filter exists and any target holds nothing. The list route shares `enqueue()`.
  AC13 asks that only a locale's own leaves filter can cause a refusal.
- **Options considered:**
  - zod plus a pure normaliser called once in `enqueue()` (server-cache-first).
  - A normaliser after `runLocales` returning a value or a refusal (url-as-state).
  - Both routes normalising before `enqueue()` (optimistic-local).
  - Every candidate moves `localesHoldingNothing` to its own file.
- **Decision:** shape rules in zod (`model.ts`), as D1. A new pure
  `scopesByLocale({ targets, shared, answers, localeScopes })` returns
  `ReadonlyMap<LocaleCode, { filters, lists }>` and is called once in `enqueue()` after `runLocales`;
  the list route passes no locale scopes, so its tasks are identical to today. `localesHoldingNothing.ts`
  looks only at targets whose own filters contain a leaves filter, with one `localesHoldingContent`
  call, keeps the skips for collections that cannot hold text and for draft collections, and refuses
  the request naming the locales. `rebuildStandsAlone` stays per request. Guards are unchanged and
  still cover every locale: publish right per request, collection availability, `runLocales`,
  `authorisedWork` per (document × locale) task, then `admitWork`. Justified by CT2 (one boundary),
  ST2 and ST3 (the feature's own files, edges down), ST6 (normalising and checking are separate jobs).
- **Consequences:** one bad leaves pick refuses the whole run, and the editor sees which locale; the
  refusal message tells the caller to send that locale no `filters`; the runner, `TaskInput` and the
  run record are untouched.
- **Reversible:** yes — internal files and one test suite.
- **Guarded by:** `src/__tests__/a-file-stays-small-enough-to-read.test.ts` (handler at or under 80);
  new handler tests for AC12, AC13 and "list route tasks unchanged";
  `server/modules/task-runner/payload-jobs-runner/__tests__/PayloadJobsTaskRunner.test.ts` (per-locale
  lists in one run); the extended integration tests `multi-target` and `retry-after-a-final-failure`
  — added in build step 1.

#### D3. Where the ticked set and picks live, and for how long

- **Context:** the pick is component state inside the tree and is lost when the tree closes
  (`features/translate-fields/ui/useFieldPick.ts`). The bar sums every ticked row. The definition's
  recommended answers: the pick is kept while the panel is open and reset after a run starts; editing
  a pick ticks the row; unticking keeps the pick.
- **Options considered:**
  - A widget reducer holding only exceptions, reset by remounting the body keyed on the live run (server-cache-first).
  - Departures from the defaults kept in the page address (url-as-state) — disqualified on ST5: it cites shareable state for a private, short-lived draft inside a drawer whose own open state is not in the address; its address-length limit refuses large pick edits, so R17 would hold only for small documents; and it rests on unchecked behaviour of Payload's admin router keeping foreign query parameters.
  - A widget draft cleared for the request's locales on a confirmed start (optimistic-local).
- **Decision:** `useRunDraft` in the widget holds `{ runKey, overrides, picks }`; pure operations live
  in `entities/translation/model/runDraft.ts` (tick, untick, edit a pick — which ticks — and answer a
  list — which ticks). When the read's live-run identity differs from `runKey`, the hook resets during
  render: one rule covers our own start, a Rebuild and another tab's run, with no remount. The
  effective state is derived: overrides apply only to rows that can still be ticked; a pick is
  intersected with the current tree; "edited" means the selection differs from
  `withWholeParts(initialSelection)` or a list was answered; unanswered lists block only an edited
  pick, since an unedited behind row sends `stale` and skips lists without links, as today's Update
  button does. Justified by UI1 (no server data copied), UI2 (a private draft, not a shareable view),
  UI4 (everything else derived), UI6 (kept on a failed start; the loss on close, reload or a run start
  is stated), ST4 (one writer).
- **Consequences:** `useFieldPick` becomes controlled; a run started in another tab or by Rebuild drops
  the draft; a poll that changes the tree can narrow a pick under the editor.
- **Reversible:** yes — client only.
- **Guarded by:** the `RunDraft` type, which can hold only `overrides` and `picks` keyed by locale;
  `runDraft` unit tests; widget tests "a pick survives closing the tree" and "the draft resets when a
  run appears"; the client layer zones in `oxlint.config.ts` and `src/client/__tests__/layersHold.test.ts`
  — added in build steps 2 and 4.

#### D4. The bar's screen states

- **Context:** the owner set four run states. The read gives each locale's `run` with the run's
  `locales`; a delivered locale drops `run` to null. Retry and Run now act on the document's newest run
  (`server/features/run-translation/handler.ts`, rows sorted by newest `queuedAt` in
  `server/modules/runs/RunRecord.store.ts`), and a failed run is settled, so it does not block a new
  start.
- **Options considered:**
  - Failed before translating before queued, plus loading, a read-failed alert and an empty-pick state (server-cache-first).
  - The same order with busy, refused and stale notices as fields of the state (url-as-state).
  - The same order plus an optimistic "starting" state (optimistic-local).
  - A live run before a failed run (raised at adjudication).
- **Decision:** `barStateOf({ read, abilities, plan, pending })` returns one discriminated union, chosen
  in this order: loading (status text, no buttons); read failed (no controls — the body's alert
  speaks); a live run — translating, then queued, labels in `run.locales` order, k = (N − locales still
  live) + 1, "Cancel · N" = the run's undelivered locales, the rows' "no news since" rule kept; failed
  (`role=alert`, "Retry · N" = the failed locale plus the not-started ones); idle — no translate right
  (no Translate button), nothing tickable (no locale can join), nothing ticked, lists
  unanswered (naming the locale), an empty pick (naming the locale), ready. Overlays: the pressed
  command's busy text and the command error line. Disabled controls use `ReasonedButton`. A live run
  goes before a failed one because Retry acts on the newest run and would otherwise act on the live
  run. Justified by UI3 (every state listed with what the user sees and can do) and UI4 (all derived).
- **Consequences:** more states than the owner's four; a passing poll failure hides the bar's controls
  until Try again, as today's rows do.
- **Reversible:** yes.
- **Guarded by:** an exhaustive `switch` over the union in `RunBar` (an unhandled state fails to
  compile through an assignment to `never`); table tests for each state in `barState.test.ts`,
  including the live-plus-failed order — added in build step 2.

#### D5. What the bar shows between the press and the answer

- **Context:** the mutations already stay pending until the document read has refetched (their
  `onSettled` returns the refresh promise); `busy` is already a typed refusal; the admin client has a
  15 s timeout and no retry.
- **Options considered:**
  - Wait for the server, pending until the refetch lands (server-cache-first; url-as-state the same).
  - Patch the cached read at once and roll back on failure (optimistic-local) — rejected on score: it shows states the server may never reach (an optimistic Cancel against a locale a worker holds, an optimistic "Translating" after Run now), writes a client-clock `queuedAt` into server data, needs `onMutate` on `useCancelTranslations`, which the bulk panel shares, and races background polls.
- **Decision:** `useRunCommands` (start, run now, cancel, retry) with `useActionError` and one command
  in flight. While pending, the pressed button reads "Starting…" / "Running…" / "Cancelling…" /
  "Retrying…" with `aria-busy`; the other bar buttons, row checkboxes and row menus are disabled.
  Answers: success — the bar shows the refetched run and the draft resets through D3; `busy` —
  "Another translation of this document started first", the refetch shows it; 400, 403, 404 — the
  server's message, draft kept; network failure or timeout — "No answer from the server — showing what
  it now reports", draft kept, the refetch shows any run created; `queued: 0` without `busy` — treated
  as a refusal. No automatic retry. Justified by UI5 (no optimistic state, nothing to roll back), UI6
  (the draft survives every failure), CT4 (15 s, no retry, the error shown), ST4 (the cache holds only
  what the server said).
- **Consequences:** the editor waits one round trip plus a refetch; a timeout on a request that did
  create a run shows the error beside the run until the bar state changes.
- **Reversible:** yes.
- **Guarded by:** a new case in `entities/translation/__tests__/mutationsRefreshOnSettle.test.tsx` — the
  mutation stays pending until the document read has refetched (build step 2); widget tests for
  `busy`, refusal and network failure keeping the draft (build step 5).

#### D6. Placement, dependencies and deletions

- **Context:** client layering is strict (no feature imports a feature); files have ceilings of 80
  statements and 8 functions; the row-kind-to-scope mapping exists only in `RowControls`; the second
  enqueue copy lives in `useTranslate`; a behind row has an Update button only with
  `abilities.staleness`.
- **Options considered:**
  - A new `run-bar` feature, a separate widget body file, the widget's tree-menu hook kept (server-cache-first).
  - A new `run-bar` feature and an address hook in the widget (url-as-state).
  - A new `run-bar` feature, `ReasonedButton` extracted to shared UI, the menu inside `LocaleActions` (optimistic-local).
  - One exhaustive function from a row to its run offer (raised at adjudication).
- **Decision:** placement as in "The design". `runOfferOf` is the single switch that the default tick,
  the checkbox, the scope and the grey text read; a behind row gets a checkbox only with
  `abilities.staleness`, matching today's Update button. `ReasonedButton` moves to `client/shared/ui`
  with two callers, `CancelQueued` and `RunBar`, as the rule for a piece two slices need says. The menu
  moves into `LocaleActions` beside `menuItems.ts`, and `useTreeMenu` is deleted. Justified by ST1
  (every new seam has two callers, one existing), ST2 and ST3 (edges only go down, no cycles), ST6
  (small files, one subject each).
- **Consequences:** `CancelQueued` in the bulk panel is refactored with no change in behaviour; about
  twelve files are added and about twelve files or folders deleted.
- **Reversible:** yes.
- **Guarded by:** the client zones in `oxlint.config.ts` and `src/client/__tests__/layersHold.test.ts`
  (existing); the file-size test (existing); `BulkTranslationDashboard.test.tsx` passing unchanged
  (build step 3); the AC7 search for `TranslateAllLocales` printing nothing (build step 5).

Minor decisions:

- **D7.** Behind and unedited: "Update · k fields" with k = changed + empty + added from the drift
  counts. Whole (not-translated, written-by-hand, translated without records): "Whole document · n
  fields" with n = `allAddresses(tree).length`, with no extra confirmation for a hand-written row.
  Edited: "k of n fields". The bar's summary is the sum over ticked rows. Known gap: an unedited behind
  row with missing rows or lists without links can show a tree count that differs from its
  "Update · k".
- **D8.** While a run is live: no checkbox on any row; rows outside the run muted; chevrons kept and
  trees open read-only; row menus disabled.

### Build sequence

1. Server: the `locale_scopes` wire member, its zod rules and the list-route refusal; `scopesByLocale.ts`; `localesHoldingNothing.ts` moved and made per-locale; handler tests for AC12–AC14 and the unchanged list route; integration tests `multi-target` (two scopes, one run) and `retry-after-a-final-failure` extended; `one-run-per-document` unchanged — establishes D1 and D2 and their guards while the client still sends the shared form · covers: R19, R20, R21 · incremental
2. Entity: `runOffer`, `runDraft`, `runPlan`, `barState`, `barText`, `rowScopeText` and the per-locale request builder in `documentEnqueue.ts`, tests written red first; "Skipped — the run stopped at <label>" in `LocaleStatus`; the pending-until-refetch test; refetch on tab focus for the document read — establishes the pure rules every later step renders · covers: R9, R10, R12, R16 · incremental
3. `shared/ui/ReasonedButton` extracted from `CancelQueued` with the bulk tests unchanged; `features/run-bar` (`RunBar`, `useRunCommands`) tested on its own — the bar exists but is not mounted · covers: R2, R3, R4, R5, R23 · incremental
4. The pick moves up: `useRunDraft` in the widget; `PickFields`, `WholeDocument` and `useFieldPick` controlled, their buttons still working from the lifted pick — the panel behaves as before with the new ownership · covers: R17 · incremental
5. Switch the panel to the bar: mount `RunBar`; row checkbox, grey text, muted rows, read-only trees; remove the busy paragraph, `TranslateAllLocales`, `RowControls`, `RunControls`, the tree buttons, `SplitButton`, `FooterAction`, `StickyFooter`, `useTranslate`, `useTreeMenu`; the menu into `LocaleActions`; rewrite `TranslateDocument.test.tsx` and the stub-world scenarios for AC1–AC11 and AC18 — client only and no stored data, so going back means reverting this one step · covers: R1, R6, R7, R8, R10, R11, R12, R13, R14, R15, R17, R18, R23 · big-bang
6. Rebuild the package and walk the main flows in the dev app (without starting translations against the real provider key); run test, check-types, lint and the package build; propose the README text for the passages at line 97 and around line 323, with "Since v1.0.0" on `locale_scopes` · covers: R22 · incremental

### Open questions / unresolved

- **A failed run beside a new start.** Retry calls `/run`, which acts on the document's newest run; a
  failed run is settled and does not block a new start. assumed: in the failed state the bar shows the
  failed line and "Retry · N"; the failed run's rows have no checkbox, other rows keep theirs, and
  when one is ticked the bar also offers "Translate N locales" after Retry; once a newer run exists,
  Retry on the old failed run answers "No run found", as today's rows already do — owner to confirm,
  or to choose that a failed run blocks new starts (which risks a document stuck behind a locale that
  keeps failing, since Cancel does not clear settled runs). Blocks only the failed-and-ticked case in
  build steps 2 and 5. A later change could make `/run` act on the failed run itself.
- **Behind rows without the staleness ability.** assumed: no checkbox, as there is no Update button
  today — owner to confirm. Affects build step 2.
- **Refactoring the bulk panel's Cancel button.** The bulk panel is out of scope (R25). assumed:
  moving `CancelQueued` onto `ReasonedButton` with no change in behaviour is allowed — owner to
  confirm; otherwise build step 3 keeps a local copy and records the duplication.
- **The definition's recommended answers.** assumed: Q2 (Rebuild is a one-locale run outside the
  ticked set), Q3, Q4, Q5, Q6 (N counts undelivered locales), Q7 (no confirmation; "Whole document ·
  n fields" on a hand-written row), Q8, Q9, Q10, all as recommended — owner to confirm.
- **Refresh failures with data on screen.** Every candidate wanted to keep the last answer visible when
  a background refresh fails. This design keeps today's rule (an error hides the rows and the bar's
  controls); changing it is a separate change to the panel body. Blocks nothing.

### Accepted deviations (if any)

None.

### Rejected / grafted (for the record)

- url-as-state · D3, the plan in the page address — disqualified: ST5; it also makes R17 conditional
  on document size and rests on unchecked router behaviour (CT3 risk).
- optimistic-local · D5, optimistic patches of the read — rejected on score: states the server may
  never reach, a client-clock `queuedAt` in server data, a mutation shared with the bulk panel, polls
  racing the patches.
- server-cache-first · D3, a remount on run change — same lifetime kept, reset during render instead,
  so open trees and the scroll position survive.
- server-cache-first · D4, a bar alert on a failed read — rejected: the failure would be announced
  twice beside the body's alert.
- Every candidate · the bar order with failed before live — corrected, since Retry acts on the newest
  run.
- url-as-state, optimistic-local · D1, keys must be resolved targets — rejected: inconsistent with
  `runLocales`, which warns about and drops an unknown target.
- server-cache-first · D1, a missing entry falling back to the shared members — replaced by mutual
  exclusion, to start narrow on an irreversible route.
- server-cache-first · adding a client timeout and changing `onSettled` — not needed: both already
  hold; pinned by a test instead.
- Grafted from url-as-state: R23 accessible names; strict entries; `{}` = whole with an explicit entry
  per ticked locale; the list route refusing `locale_scopes`.
- Grafted from optimistic-local: the explicit deletion of the busy paragraph (with server-cache-first);
  the `ReasonedButton` extraction; the menu inside `LocaleActions`; `useFieldPick` kept but controlled.
- Coverage: server-cache-first and optimistic-local omitted R23, url-as-state omitted the second half
  of R6; each gap is closed by another candidate's element.
- Missed shape: one exhaustive row-to-offer function, forced by row kinds × the translate and staleness
  abilities deciding checkbox, default, scope and text together (R8–R10, R12, AC18).

### Next

Trace the design across its seams (client draft → request builder → route schema → per-locale
normaliser → run rows → Retry) before building, since the contract vector is loaded; then build step 1.
