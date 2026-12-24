## Seam trace (round 3): the document panel and the field control on the design system's shared parts

Source: `docs/plans/2026-12-08-the-panel-on-shared-parts.design.md` (third pass: the rebuild confirmation as a dialog inside `SideDrawer`). Bodies read in the installed code: `shared/ui/SideDrawer/SideDrawer.tsx` and its stylesheet, `MoreMenu.tsx`, `InfoPopover.tsx`, `ReasonedButton.tsx` and its stylesheet, `features/locale-actions/ui/*`, `widgets/translate-document/ui/{TranslateDocument,TranslationsPanel,LocaleRowView}.tsx`, `useDocumentTranslationState.ts`, `polling.ts`, `useQueueDocumentTranslation.ts`, `useActionError.ts`, `useRefetchOnSave.ts`, `BulkTranslationDashboard.tsx`, the panel test fixture; `@radix-ui/react-dismissable-layer` 1.1.11, `react-use-escape-keydown` 1.1.1, `react-focus-scope` 1.1.7, `react-popover` 1.1.15, `@tanstack/query-core` 5.101.0 (`notifyManager`), React 19.2.1, jsdom 26.1.0 (the package's own copy).
Saved: `docs/plans/2026-12-08-the-panel-on-shared-parts.seam-trace.md` (this round replaces round 2; round 2's findings and their status are in the first table)
Model: 11 parts · 9 seams (3 global) · 6 shared values
Confirmed by: NOBODY — 0 new assumptions; the owner questions already open in the design are not reopened
Lenses: ui-state, structure · stack packs: none
Runs: runtime + growth, focused on the three seams the third pass changed
Scenarios: 8 traced · kinds skipped: actor (no identity or data crosses a changed seam); cold (no cache warm-up or build step on these seams)
Growth axes: 4 traced · 0 cut
Breaker: 5 runtime breaks, 1 cross-seam break, 4 growth breaks returned · admitted: R1 and R3 (folded into finding 1), G1 (finding 5), G2 (finding 4), G4 (finding 6), G3 (folded into finding 1) · dropped: R2, R4, R5, X1 (listed below)

### Earlier findings: status

| Round · # | Finding | Status in round 3 |
|---|---|---|
| 2 · 1 | Escape on a field control's Help inside a host document drawer leaves the drawer open with no trap | **lapsed** — no popover stops propagation (D9 rule 4), so that Escape behaves as today (T4e) |
| 2 · 2 | The rebuild slug names only the locale | **lapsed** — Payload's modal store is gone; "dialog open" is row state (`askingRebuild`) |
| 2 · 3 | Three planned jsdom tests could not show what they meant to | **partly lapsed**: the `getClientRects` stub and the `openedOn` ties belonged to focus-trap and the store, both gone. Still valid and carried into D4's step-5 tests: assert that focus **left** More before asserting it came back. New test notes are in finding 1 |
| 2 · 4 | Initial focus as a module-level constant | **lapsed** — no trap; the dialog focuses Keep itself |
| 2 · 5 | Guard rules named instances, not the rule | **closed** — D9 is worded over the whole client tree; finding 4 adds one rule it does not yet state |
| 2 · 6 | A host layer opened from the panel cannot be placed | survives as the design's open question (the panel on `body` at z 100 sits above Payload's container at 30); owner's call, not reopened |
| 2 · 7 | A host modal on a timer is buried under the panel | unchanged from today, still accepted |
| 1 · 3 | A field translation lands in the switched-to locale | owner's call, not reopened |

### The model

**Facts read in the installed code that the model depends on**
- `SideDrawer` has **one** effect with deps `[open, onClose]`. Its body calls `panel.current?.focus()` **and** adds the Escape listener. `TranslateDocument` passes `onClose={() => setOpen(false)}`, a new function on every render, and it is the component that holds the document read (`useDocumentTranslationState`) and `useDocumentSaveTime()`. So every re-render of `TranslateDocument` re-runs the effect and moves focus to the panel. The design records the re-subscription but not the focus.
- The document read polls every 20 s while any locale has a live run, refetches on every window focus (`refetchOnWindowFocus: "always"`), on every Payload save, and after every row or bar command (`onSettled: refresh`). A refetch with changed data re-renders `TranslateDocument`; one with equal data keeps the same reference and does not.
- The bulk drawer owner does the same: `close = () => setStage("closed")` is new per render, and it re-renders on every list read (`useListTranslationState`).
- TanStack Query 5's `notifyManager` delivers a mutation's `isPending` to React in `setTimeout(0)`. In the commit where `onConfirm` sets `askingRebuild: false`, `commands.pending` is still `false`.
- Radix dismissable layer 1.1.11: Escape on `document` capture; highest layer only; `onEscapeKeyDown`, then `preventDefault()` and dismiss if not prevented; never `stopPropagation`. A non-modal popover dismisses when focus moves outside its content, unless the target is its trigger. FocusScope 1.1.7 dispatches close autofocus in `setTimeout(0)` after unmount.
- `ReasonedButton`'s reason span is visually hidden today (`.hidden`: 1px, clipped); D2 makes it `hidden`. Nothing visible carries the reason.
- `.panel` has no overflow; rows scroll inside `.body` (`overflow: auto`). No positioned element in the panel subtree has a `z-index`; the popovers (`z-index` 9999 / 10000) portal to `body`.
- The panel test fixture renders `TranslateDocument` whole with a real `QueryClient` and an in-memory repository, and offers `rerender()`.

**Parts, seams, state, promises and growth axes**

**1. Parts** (all run in the browser)

| Part | Responsibility |
|---|---|
| Drawer owner (`TranslateDocument`) | owns "panel open"; holds the document read (server cache: polls every 20 s while any locale has a live run, refetches on every window focus, on every document save, and after every row command settles); renders the drawer shell with `onClose={() => setOpen(false)}`, a new function on every render |
| Drawer shell (`SideDrawer`) | portal on `body`, `.root` fixed z 100; one effect with deps `[open, onClose]` that (a) calls `panel.focus()` and (b) adds a `document` bubble `keydown` listener closing on Escape — design adds: (b) returns early when `event.defaultPrevented`; an empty overlay slot as `.panel`'s last child, held in state by a callback ref and provided by context |
| Locale row (`LocaleRowView` → `LocaleActions` + `useLocaleActions`) | `askingRebuild` (row state); `blocked = documentRunLive \|\| runCommandPending`; `commands = { pending, error, rebuild(), keep() }` where `rebuild()` never rejects and the mutation's `onSettled` refreshes the document read; renders More while `items.length > 0 \|\| commands.pending \|\| askingRebuild \|\| kind ∈ {queued, translating}`, not operable when `blocked \|\| pending \|\| items.length === 0`; mounts the dialog while `askingRebuild`; `confirmReason` = a short reason while `blocked`, else `null` |
| Row menu (`MoreMenu`) | Radix non-modal popover, content portalled to `body` (z 10000); not operable = `aria-disabled` + prevented trigger click; item click: `trigger.focus()`, mark "item chosen", `setOpen(false)`, `item.onSelect()`; `onCloseAutoFocus` prevented after an item |
| Help (`InfoPopover`) | Radix non-modal popover, content on `body` (z 9999) |
| Radix dismissable layer 1.1.11 | Escape: `document` capture listener; only the highest layer acts; calls `onEscapeKeyDown`, then, if `!defaultPrevented`, `preventDefault()` + dismiss; no `stopPropagation`. Focus moving outside the content (and not to the trigger) dismisses a non-modal popover. FocusScope 1.1.7 schedules close autofocus in `setTimeout(0)` after unmount |
| Confirmation dialog (`ConfirmDialog`) | portal into the drawer's slot; root `absolute; inset: 0` against `.panel`; dimmed ground + centred box + transparent catcher over the backdrop (mousedown prevented, click does nothing); `window` capture `keydown` while mounted: Escape → `preventDefault`, `stopPropagation`, `onCancel`; Tab/Shift+Tab wrap between Keep and Rebuild, and move focus to Keep if it is outside the box; records `document.activeElement` on mount, focuses Keep; on unmount focuses the recorded element if connected and inside the panel, else the panel |
| `ReasonedButton` (the dialog's confirm) | not operable iff `reason !== null \|\| busy`; the reason goes into a visually hidden span (`hidden` after D2) referenced by `aria-describedby` |
| Server cache (TanStack Query 5.101) | a mutation's `isPending` reaches React through `notifyManager`, whose default scheduler is `setTimeout(0)`; a refetch with changed data re-renders every component that read `data` |
| Host layers (Payload) | outside this change, used only for Escape: a host document drawer's focus trap (`document` capture, registered before the panel opens) and the modal store (`document` bubble, ignores `defaultPrevented`); `useHotkey` (`document`) |
| Test fixture | jsdom 26.1.0; `panel.fixture.tsx`: real `QueryClient`, `InMemoryTranslationRepository`, `TranslateDocument` rendered whole, `rerender()`, `ResizeObserver` stubbed; refetch on focus is driven by `visibilitychange` (`documentReadOnFocus.test.tsx`) |

**2. Seams** (G = global)

| # | From ↔ To | What crosses | Sync |
|---|---|---|---|
| S1 (G) | Dialog ↔ drawer shell | Escape: `window` capture `stopPropagation` + `preventDefault` vs `document` bubble with the `defaultPrevented` check; the slot element through context | sync |
| S2 | Popovers ↔ drawer shell | Escape: Radix `preventDefault` (capture) vs the shell's check (bubble) | sync |
| S3 (G) | Dialog ↔ host layers | Escape stopped at `window` capture before the host trap (`document` capture) and the store (`document` bubble) | sync |
| S4 | Row menu → row → dialog | `activeElement = More trigger` at `onSelect`; `askingRebuild: true`; the opener recorded on mount | sync, one commit |
| S5 | Dialog → row (More) | on unmount, focus → recorded More if connected, else panel; More's render rule and `aria-disabled` | sync; `pending` one macrotask later |
| S6 (G) | Drawer owner → drawer shell | `open`, `onClose` (new identity per render), children | every render of the owner |
| S7 | Server cache → drawer owner and rows | `read.data` `{ locales: [{ locale: "nl", run, content, rows }] }` → re-render | async (poll 20 s while live, window focus, save, after a command) |
| S8 | Dialog → `ReasonedButton` | `confirmReason: string \| null` → `aria-disabled`, `aria-describedby` → hidden span | sync |
| S9 | Test fixture ↔ all | `fireEvent.keyDown(el, { key: "Escape" })`, `rerender()`, `visibilitychange`, real timers | — |

**3. State**

| Value | Owner | Writers | Readers |
|---|---|---|---|
| `askingRebuild` (per row) | row | menu item (true); Keep, Rebuild, dialog Escape (false); row unmount | dialog mount; More render rule |
| `document.activeElement` | browser | `MoreMenu` (trigger); dialog (Keep on mount, opener on unmount); **drawer shell effect (`panel.focus()` on every run of the `[open, onClose]` effect)**; Radix (suppressed after an item); host trap | dialog (on mount); Radix focus-outside; keyboard |
| Escape handled (`defaultPrevented`) | the event | dialog, Radix, host trap (`escapeDeactivates`), any page handler | drawer shell, Radix |
| overlay slot element | drawer shell | callback ref (attach on open, `null` on close) | dialog via `useDrawerOverlay` |
| `commands.pending` | row mutation | `mutateAsync` (seen by React one `setTimeout(0)` later), settle | More render rule, `blocked` of this row only |
| document read | server cache | poll (20 s while live), window focus (always), save, settle of any row/bar command | drawer owner, run bar, every row |

**4. Promises** (provider column read from the provider's own description; consumer column from the consumer's)

| Seam | Provider guarantees | Consumer assumes | Each side knows about the other |
|---|---|---|---|
| S1 | dialog: "a `window` capture listener that stops the event"; shell: "ignores an Escape whose default was prevented"; "renders an empty overlay slot … returns nothing until the slot is attached" | shell: "closes on an Escape nobody handled"; dialog: "its Escape never reaches `SideDrawer` … however often `SideDrawer` re-subscribes" | the dialog knows the shell listens later than `window` capture; the shell knows nothing of the dialog |
| S2 | Radix: `preventDefault` then dismiss; no `stopPropagation` | shell: a prevented Escape was handled by someone above it | shell knows the popovers mark Escape |
| S3 | `window` capture runs before every `document` listener | host trap and store never see the dialog's Escape | dialog knows nothing of the host |
| S4 | `MoreMenu`: "an item click focuses the trigger … then runs the item"; return focus suppressed | dialog: "records `document.activeElement` on mount" = the More trigger | `MoreMenu` knows an item may open something that takes focus |
| S5 | dialog: "focuses it if it is connected and inside the panel, otherwise the panel" | row: "More rendered while `items.length > 0 \|\| commands.pending \|\| askingRebuild \|\| queued/translating`", so "focus has somewhere to stay after a rebuild"; AC23 "after Rebuild, focus is on More, also once the row shows queued" | the row knows the dialog returns focus to the element it recorded |
| S6 | shell: "focuses its panel on open" (D4 facts: the effect "re-subscribes on every render because its callers pass inline `onClose` arrows") | owner: passes a fresh `onClose` every render; the design treats re-subscription as harmless for Escape | the owner does not know the shell's effect focuses |
| S7 | cache: re-render on changed data; poll while live; refetch on focus "always" | rows: "if a run goes live while the dialog is open, Rebuild is not operable with its reason and Keep still works" | — |
| S8 | `ReasonedButton`: "the description comes only from `reason`"; span visually hidden | dialog screen state: "Rebuild not operable with its reason, Keep works" | — |
| S9 | jsdom: `window` capture, `stopPropagation`, `focus()` on buttons and `tabIndex=-1` divs; no layout (no hit testing) | the step-5 tests can observe Escape order, focus on Keep, focus back on More, and clicks on ground and catcher | — |

**5. Growth axes**

| Axis | Next | After it |
|---|---|---|
| A row action with a confirmation | "Clear this translation" | "Cancel this locale's queued run" |
| A second drawer adopting the dialog (R29, named next step) | the bulk panel's rebuild/cancel confirmation in `BulkTranslationDashboard`'s drawer | the same in `CancelViewStep`'s drawer |
| A new popover kind (proposed) | a select for the original locale | a tooltip on a tag |
| A second dialog kind inside a drawer (proposed) | a non-destructive "choose" dialog | a dialog opened from inside the bulk panel's list |

### Your worry: the three seams the third pass changed

- **(a) Escape: the dialog's `window` capture listener ↔ `SideDrawer`'s `document` listener ↔ Radix popovers.** Held under T2, T4 and T6: one Escape closes the top layer only, at the top level, in the bulk drawer, and with the panel opened from a host document drawer (the host trap and the store never see the dialog's Escape, T4d). It holds even when focus was stolen to the panel (T4f). The one dependency left is W1 (no page-level handler marks Escape handled).
- **(b) Focus: `MoreMenu` focuses its trigger before the item ↔ the dialog records and restores it.** Held for opening and for Keep (T1 steps 2–4, T2). **Broken after Rebuild**: the refetch that turns the row queued re-renders the drawer owner, and `SideDrawer`'s effect moves focus from More to the panel (finding 1). The `commands.pending` clause in More's render rule never carries focus across the closing commit (finding 3).
- **(c) The overlay slot ↔ the row portalling the dialog.** Held: a muted row does not fade the dialog (T3 step 4); two rows cannot ask at once (T6c); a row or a drawer that goes away takes the dialog with it, and focus ends on the panel or `body` as today (T6a, T6b). When a run goes live while the dialog is open, focus is pulled to the panel (finding 1), and the reason Rebuild is blocked is not visible (finding 2).
- **Test doubles.** Every scenario but hit testing (W2) and page-level handlers (W1) can be expressed in jsdom 26.1.0 with the panel fixture (T8). Two planned tests do not assert what their scenario needs (finding 1, test notes).

### Findings

#### 1. mismatch: every re-render of the drawer owner moves focus to the panel — after Rebuild, while the dialog is open, and out of an open menu or Help

Seam: S6, drawer owner → drawer shell · Scenario: T1 step 9; T3 steps 2–3 and 8; breaker R1
At that step (T1): the editor pressed "Rebuild Nederlands"; the dialog put focus back on More(nl); the server answered; `onSettled` refetched and `read.data.nl.run` became `{ status: "queued" }`. `TranslateDocument` re-renders and passes a new `onClose`; `SideDrawer`'s `[open, onClose]` effect re-runs and calls `panel.current.focus()`.
Guarantee (shell, D4 facts): "focuses its panel on open … re-subscribes on every render because its callers pass inline `onClose` arrows" — the focus call sits in the same effect. Assumption (row, AC23): "after Rebuild, focus is on More, also once the row shows queued".
Consequence:
- After every Rebuild that succeeds, focus ends on the panel `div[role=dialog]`, not on More. AC23 fails; the design's step-5 test "Rebuild, then waiting for queued, leaves focus on More" goes **red** against an implementation that follows the design, because the fixture renders `TranslateDocument` with a real cache.
- With the dialog open: a window-focus refetch, a Payload save (`useDocumentSaveTime`) or a 20 s poll while another locale is live moves focus from Keep to the panel behind the alert dialog. Enter then does nothing; a screen reader leaves the alert dialog. Tab recovers (the dialog's trap moves focus back to Keep); Escape still works.
- Without the dialog (breaker R1): while a run is live, a poll with changed progress closes an open More menu or Tags Help in the middle of reading it, because Radix dismisses a non-modal popover when focus leaves it.
- The bulk drawers have the same owner pattern (`close` new per render, re-render on every list read), so the bulk panel inherits all of this when it adopts the dialog (R29). Fixing it per owner (a stable `onClose` in each) is one edit per drawer and grows with each drawer (breaker G3); fixing it in the shell is one edit.
Test notes (breaker R3): a test that dispatches `visibilitychange` with unchanged repository data does not re-render the owner (structural sharing), so it exercises nothing; the "panel re-renders after the dialog opens" test must use `rerender()` or change the repository first, and must assert focus is still on Keep, not only the Escape order. A test for "a run goes live while the dialog is open" (T3) is expressible (`repository.enqueueDocument` for `de`, then `visibilitychange`) and is not planned.
Decision needed: which part owns "focus the panel when it opens" so that it runs once per opening, not once per owner render — D4 already edits `SideDrawer`; this adds one line to its contract and one assertion to two step-5 tests. — `/sp-architect`, reopens D4.

#### 2. unstated: a blocked Rebuild in the dialog shows no reason to a sighted editor

Seam: S8, dialog → `ReasonedButton` · Scenario: T3 step 5
At that step: the dialog is open on `nl`; a refetch shows `de` queued; `blocked: true`; `confirmReason: "Wait until the current run finishes."`. `ReasonedButton` puts the reason in a visually hidden span referenced by `aria-describedby` (D2 makes it `hidden`); `ConfirmDialog` draws no Help (it uses `ReasonedButton`, not `TranslateButton`).
Relies on: the design's screen state "rebuild dialog open while a run went live (Rebuild not operable with its reason, Keep works)" — no part promises a visible reason inside the dialog. R23's visible Help covers only the translate button.
Consequence: a mouse user sees "Rebuild Nederlands" greyed; a click does nothing; no text in the box says why. Only a screen reader announces the reason.
Decision needed: whether the dialog shows `confirmReason` as visible text in its box (and in which words — the design already carries "Wait until the current run finishes." as an assumption for the owner). — `/sp-architect`, reopens D4 (one line).

#### 3. unstated: More's `commands.pending` clause is never true in the commit where the dialog closes

Seam: S5, dialog → row (More) · Scenario: T7 step 2
At that step: the dialog was opened on `nl` when it was `translated`; while it stayed open, a run elsewhere took `nl` to `failed` (not live, so `confirmReason: null`; items `[]`, because `failed` is not in `REBUILDS`). The editor presses Rebuild. The commit holds `askingRebuild: false`, `pending: false` (TanStack delivers `isPending` in `setTimeout(0)`), items 0, kind `failed` → More unmounts; the dialog's cleanup finds its opener detached and focuses the panel; a tick later `pending: true` mounts a new More node.
Relies on: D4 "renders More while `items.length > 0 || commands.pending || askingRebuild || …`", read as "focus has somewhere to stay after a rebuild". In the ordinary path (T1) More survives only because `items.length > 0`.
Consequence: on a row with no menu items at the moment of Rebuild, focus ends on the panel instead of More. Rare — it needs the row to change kind while the dialog is open — but the clause the rule names for this case does nothing.
Decision needed: none in the design. Build-time note on D4: More must stay rendered through the closing commit by something true in that commit (for example the dialog's answer recorded in the row until the mutation reports pending), and a test on a `failed` row covers it.

#### 4. growth: a popover inside a drawer dialog closes the dialog on Escape and loses focus on Tab (proposed axis)

Axis: a second dialog kind inside a drawer · breaker G2
Counts: first addition, a "choose" dialog with a Radix select for the original locale:
- Escape with the select open: the dialog's `window` capture listener runs before Radix's `document` capture, stops the event and calls `onCancel` — the whole dialog closes instead of the dropdown.
- Tab inside the select's content: the content is portalled to `body`, "outside the box", so the trap moves focus to Keep.
- Parts edited: the dialog (yield Escape to a higher Radix layer; count portalled content as inside), guard rule 4 (rewritten), the new part — 3, and the second addition (a bulk dialog holding a Help) repeats each. Class: invasive.
Consequence: any dialog that holds a popover is a keyboard dead end with D9 green.
Decision needed: none for this change (no dialog holds a popover). Build-time note on D4 and D9: state in `ConfirmDialog`'s contract that its box holds no popover, and add a D9 rule that nothing under a `ConfirmDialog` renders `InfoPopover`, `MoreMenu` or a Radix `*.Portal`.

#### 5. growth: "Cancel this locale's queued run" cannot be reached through More while that locale's own run is live

Axis: a row action with a confirmation · rows 1–5 of its trace, breaker G1
Counts: "Clear this translation" edits 4 parts (row state, row render, menu items, words), all appends. "Cancel queued" lives on a row whose own run is live, so `blocked = documentRunLive || …` is `true` and More as a whole is not operable: the item can never be chosen. It edits, beyond the four: `blocked` split per action, `confirmReason` per dialog, `MoreMenu` operable per item — 7 parts, 3 of them existing logic. Class: invasive.
Consequence: the second confirmation on this axis costs about twice the first.
Decision needed: none now; a note for whichever task adds a row action that must work while a run is live: "not operable" for the row's menu becomes per item.

#### 6. smell: the list of "live" run statuses is kept in two parts

Table 1 (row: More's render rule `kind ∈ {queued, translating}`) and the server cache's live set (`isLiveRun`, behind `documentRunLive` and polling) · breaker G4
Count: the same list of statuses in 2 parts — threshold 2 (central switch). D4 adds the second copy.
Explains: a new run status (for example `cancelling`) edits both; missing the render rule repeats T7 (More unmounts while focused), missing the live set stops polling.
Decision needed: none in the design. Build-time note on D4: More's "keep rendered" clause derives from the entity's live predicate rather than listing row kinds.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why |
|---|---|---|---|---|---|---|
| Row action with a confirmation | "Clear this translation", then "Cancel queued" | 4 → 7 | 0 | menu items, More's render rule | invasive | finding 5: `blocked` is per row, not per action |
| Second drawer adopts the dialog | bulk drawer, then `CancelViewStep` | 2 → 2 (+1 per drawer if finding 1 is fixed per owner) | 0 | guard rule 7 | registered (entangled if finding 1 is fixed per owner) | finding 1 |
| New popover kind | a select, then a tooltip | 1 → 1 | 0 | none | plug-in | Radix marks Escape; no `stopPropagation` (D9 rule 4) |
| Second dialog kind in a drawer (proposed) | a "choose" dialog, then a bulk dialog with a Help | 3 → 3 | 0 | guard rules 4–6 | invasive | finding 4 |

### Model smells

| Smell | Where | Count | Threshold | Explains |
|---|---|---|---|---|
| Central switch | live run statuses: More's render rule and the entity's live set | 2 parts | 2 | finding 6 |
| Two jobs | `SideDrawer`'s one effect: "focus on open" and "listen for Escape", re-run together on every owner render | 2 jobs sharing deps, no shared state | two groups of scenarios with no shared step | finding 1 |

### Seams that held

| Seam | Scenarios | Result |
|---|---|---|
| S1 dialog ↔ shell (Escape, slot) | T2, T4f, T6 | held: `window` capture runs before every `document` listener whatever the target or the re-subscription order; the slot is the panel's last child, so the ground covers the panel and the catcher the backdrop |
| S2 popovers ↔ shell (Escape) | T4a–c | held: Radix prevents, the shell ignores, one Escape closes one layer |
| S3 dialog ↔ host layers (Escape) | T4d, T4e | held: the host trap and the store never see the dialog's Escape; without the dialog, Escape inside a host drawer behaves as today |
| S4 `MoreMenu` → dialog | T1 steps 2–4 | held: the trigger is focused before the item runs, not dismissed by Radix (target is the trigger), close autofocus prevented, opener recorded as More |
| S5 dialog → More | T2, T5 | held for Keep, Escape and a failed request; broken after a successful Rebuild by S6 (finding 1) and for a row with no items (finding 3) |
| S7 cache → rows | T3 step 4 | held: a live run makes Rebuild not operable and leaves Keep working; the dialog is not faded |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| R2: a run started elsewhere is not seen while the dialog is open, so Rebuild stays operable | T5 and table 3 "document read": the server decides and its refusal shows as the row's error line; the read is as stale with today's inline confirm, so no changed seam causes it |
| R4: a second dialog in the slot when `.panel` itself scrolls | the facts above: `.panel` has no overflow; rows scroll inside `.body`, so the root's `inset: 0` covers the whole panel (T6c holds) |
| R5: Tab inside a host document drawer reaches the host trap | the design's open question "the panel inside a host document drawer" (the host trap pulls focus out of the panel) already covers it; owner's call, not reopened |
| X1: the rebuild succeeds but the refetch after it fails, leaving the row "translated" | table 3 "document read": window focus, save and any later command refetch; behaviour unchanged from today, on no seam this pass changed |

### Open questions

No new ones. The design's own open questions stand and were not reopened: the field locale-switch defect; the panel inside a host document drawer (which also covers breaker R5); a host layer opened from the panel; the words for a blocked Rebuild (finding 2 depends on them).

### Not knowable from the model

- Whether a Payload page-level handler marks Escape handled outside a modal — W1 (unchanged).
- How often `useDocumentInfo()` changes its value while the panel is open; each change re-renders `TranslateDocument` and, until finding 1 is decided, moves focus — read `@payloadcms/ui` `DocumentInfoProvider` or watch in the W2 walk.
- Whether the catcher really covers the backdrop, centring and dimming during the 200 ms slide-in, and focus return in Safari and Firefox — W2 (jsdom has no hit testing).
- How a screen reader reads the alert dialog and a focus jump out of it — W2.

### Traces

<details><summary>T1: rebuild from the keyboard at the top level, Rebuild until the row shows queued (path)</summary>

Start: Doc 1 (`pages`), panel open, read `{ nl: { content: untracked → kind "translated", run: null } }`, no live run (no polling). `nl` row: `askingRebuild: false`, `pending: false`, items `["Rebuild from English…"]`. Focus on More(nl).

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Editor | Enter on More(nl) | Radix opens; content on `body`; FocusScope focuses the item | menu open, focus on the item | — | — |
| 2 | MoreMenu | Enter on the item | `trigger.focus()` → Radix focus-outside: target is the trigger → not dismissed; mark chosen; `setOpen(false)`; `askRebuild()` | one commit: menu content unmounts, `askingRebuild: true`, dialog mounts; `activeElement` = More | S4 | — |
| 3 | Dialog | mount effects | records opener = More; focuses Keep; adds `window` capture listener | focus on Keep | S4 | — |
| 4 | FocusScope | `setTimeout(0)` | close-autofocus event → `onCloseAutoFocus` prevented (item chosen) | focus stays on Keep | S4 | without the prevention: non-modal handler skips the trigger anyway (`hasInteractedOutside` was set at step 2) |
| 5 | Editor | Tab, Enter on "Rebuild Nederlands" | `onConfirm`: `settleRebuild()`; `rebuild()` → `mutateAsync({ targets: ["nl"], scope: anew })` | commit: `askingRebuild: false`; `pending` still `false` (notify in `setTimeout(0)`); items still 1 → More rendered, same node | S5 (`items.length > 0`, not `pending`) | — |
| 6 | Dialog | unmount cleanup | opener More connected, inside the panel → `More.focus()` | focus on More | S5 | — |
| 7 | Cache | `setTimeout(0)` | `pending: true` → More `aria-disabled` | focus kept (not native `disabled`) | S5 | — |
| 8 | Cache | server answers; `onSettled` → refresh → refetch | `read.data.nl.run = { status: "queued" }` (changed) | `TranslateDocument` re-renders → new `onClose` | S7 | — |
| 9 | Drawer shell | effect `[open, onClose]` re-runs | cleanup removes the listener; body: **`panel.current.focus()`**, re-adds the listener | **focus on the panel `div[role=dialog]`** | S6 **UNSTATED** | finding 1 |
| 10 | Row | render | kind `queued`, items `[]` → More rendered by the `queued` clause, not operable | More present, not focused | S5 | — |

End: the row shows queued; focus is on the drawer panel, not on More. AC23 ("after Rebuild, focus is on More") does not hold. The step-5 test "Rebuild, then waiting for queued, leaves focus on More" runs on `panel.fixture.tsx`, which renders `TranslateDocument` whole with a real `QueryClient`, so it goes red at step 9.
</details>

<details><summary>T2: Keep, then Escape twice (path)</summary>

Start: T1 after step 4 (dialog open, focus on Keep).

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Editor | Enter on Keep | `settleRebuild()` | dialog unmounts; More rendered (items 1) | S5 | — |
| 2 | Dialog | cleanup | focus → More | focus on More; no request; `TranslateDocument` not re-rendered | S5 | — |
| 3 | Editor | More → item again; Escape | `window` capture: `preventDefault`, `stopPropagation`, `onCancel` | Radix capture and the shell's bubble listener never run; dialog closes; focus on More | S1 | — |
| 4 | Editor | Escape | no `window` listener; Radix: no open layer; shell bubble: `defaultPrevented: false` → `onClose` | drawer closes | S1 | — |
</details>

<details><summary>T3: a run goes live from another tab while the dialog is open (interleave)</summary>

Start: dialog open on `nl` (focus on Keep, `confirmReason: null`). Another tab enqueues `de`. The editor switches tabs and back.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Cache | `visibilitychange` → refetch (`refetchOnWindowFocus: "always"`) | `read.data.de.run = { status: "queued" }` | `documentRunLive: true`; polling every 20 s starts | S7 | — |
| 2 | Drawer owner | re-render | new `onClose` | — | S6 | — |
| 3 | Drawer shell | effect re-runs | **`panel.focus()`** | focus leaves Keep for the panel, behind the alert dialog | S6 **UNSTATED** | finding 1 |
| 4 | Row `nl` | render | `blocked: true` → `confirmReason: "Wait until the current run finishes."`; `.row` of `nl` gets `opacity: 0.55` | the dialog is in the slot, not faded | S1 (slot), S8 | — |
| 5 | Editor (sighted, mouse) | looks at the box | "Rebuild Nederlands" `aria-disabled`; the reason is only in a visually hidden span | no visible reason | S8 **UNSTATED** | finding 2 |
| 6 | Editor (keyboard) | Enter | target is the panel → nothing | — | — | — |
| 7 | Editor | Tab | `window` capture: focus outside the box → Keep | recovers | S1 | — |
| 8 | Cache | every 20 s while `de` is live, if the data changed | steps 2–3 again | focus pulled to the panel again | S6 | finding 1 |
</details>

<details><summary>T4: Escape across layers — popover open, bulk drawer, host document drawer (interleave)</summary>

| # | Start | Escape does | End | Relies on |
|---|---|---|---|---|
| a | Panel open, Tags Help open (focus inside it), no dialog | Radix capture: highest layer, not prevented → `preventDefault`, dismiss; shell bubble: `defaultPrevented` → return | Help closed, drawer open; second Escape closes the drawer | S2 |
| b | Panel open, More menu open | as (a) | menu closed, drawer open | S2 |
| c | Bulk drawer open, its Help open | as (a) | Help closed only (accepted under Q8) | S2 |
| d | Panel opened from inside a host document drawer (`doc-drawer_posts_1`, trap capture on `document`, store bubble on `document`); dialog open | `window` capture runs first: `stopPropagation` → the host trap, Radix and the store see nothing | dialog closed; host drawer, its trap and the store unchanged | S3 |
| e | Same host drawer; dialog closed; a Help in the field control inside the host drawer | no popover stops propagation (D9 rule 4): host trap capture → `preventDefault`, deactivates; Radix sees prevented → no dismiss; store bubble → closes the host drawer | as today — round 2 finding 1 lapsed | S2 |
| f | Panel open, dialog open, focus stolen to the panel (T3 step 3) | `window` capture still first, whatever the target | dialog closed | S1 |
</details>

<details><summary>T5: the rebuild request fails (failure)</summary>

Start: T1 after step 4. The server answers 500.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Row | `onConfirm` | as T1 steps 5–7 | focus on More, `aria-disabled` | S5 | — |
| 2 | Row | `run()` catches | `error: Error("…")`; `pending: false` | error line; More operable | — | — |
| 3 | Cache | `onSettled` → refresh → refetch | data unchanged → structural sharing keeps the same `data` reference → no owner re-render | focus stays on More | S7 | if any locale's data changed meanwhile: as T1 step 9, focus to the panel |
</details>

<details><summary>T6: the row or the drawer goes away while the dialog is open (edge)</summary>

| # | Start | Event | End | Relies on |
|---|---|---|---|---|
| a | Dialog open on `nl`; a refetch returns no `nl` locale | row unmounts → dialog unmounts → opener detached → panel; the same commit re-renders the owner → shell effect → panel | focus on the panel (both rules agree) | S5, S6 |
| b | Dialog open; the owner unmounts (navigation) | DOM removed in the commit; the cleanup focus on a detached panel is a no-op | focus on `body`, as today | S5 |
| c | Dialog open on `nl`; editor tries the row `de` | ground covers the panel (`absolute; inset: 0`, last child), catcher covers the backdrop, Tab is held | no second dialog can be opened; after Keep, `de` opens its own dialog in the same slot | S1 |
</details>

<details><summary>T7: the row turns failed while the dialog is open, then Rebuild (edge)</summary>

Start: dialog open on `nl` (row `translated`). Another tab runs `nl`; polls show queued → translating → failed (failed does not poll). `documentRunLive: false` → `confirmReason: null`.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | Row | render | kind `failed`; items `[]` (failed not in `REBUILDS`); More rendered by `askingRebuild` | — | S5 | — |
| 2 | Editor | Rebuild | `settleRebuild()`; `mutateAsync` | commit: `askingRebuild: false`, `pending: false` (notify in `setTimeout(0)`), items 0, kind `failed` → **More unmounts** | S5 (`commands.pending` clause) **UNSTATED** | finding 3 |
| 3 | Dialog | cleanup | opener detached → panel | focus on the panel | S5 | — |
| 4 | Cache | `setTimeout(0)` | `pending: true` → More mounts again, a new node | focus not on More | — | — |
</details>

<details><summary>T8: can the test doubles express each scenario? (edge, test)</summary>

| # | Scenario | Expressible in jsdom 26.1.0 with `panel.fixture.tsx`? |
|---|---|---|
| 1 | `window` capture listener sees `fireEvent.keyDown(target, Escape)` first; `stopPropagation` hides it from `document` capture and bubble stand-ins | yes |
| 2 | Escape on an open More menu or Help closes only it | yes (Radix `document` capture works in jsdom; `ResizeObserver` already stubbed in the fixture) |
| 3 | `activeElement` is the trigger inside `onSelect`; after an item and a `setTimeout(0)`, focus is where the item left it | yes (real timers, `await` one tick) |
| 4 | Focus on Keep after opening, "left More", then back on More after Keep | yes; the dialog's own focus moves need no layout |
| 5 | Focus on More after Rebuild once the row shows queued (T1) | yes, and with the design as written it goes **red** at T1 step 9: the fixture renders `TranslateDocument` with a real cache, so the refetch re-renders the owner |
| 6 | "The panel re-renders after the dialog opens, Escape still removes only the dialog" | yes via `rerender()` or `visibilitychange`; but as planned it asserts only Escape, so it passes while focus has moved to the panel (T3 step 3) |
| 7 | A run goes live while the dialog is open (T3) | yes: `repository.enqueueDocument` for `de`, then `visibilitychange`; no step-5 test is planned for it |
| 8 | The pending gap (T7) | yes with the real `QueryClient`; not planned |
| 9 | Clicks on the ground and the catcher do nothing | the handler only: jsdom has no hit testing, so whether the catcher covers the backdrop is W2 |
| 10 | No Payload page-level handler marks Escape handled | no — W1 |
</details>

<details><summary>Growth: row action with a confirmation, "Clear this translation" then "Cancel queued"</summary>

| # | Part | Must change | Because it knows | Seam contract changes? | Grows with each addition? |
|---|---|---|---|---|---|
| 1 | Row (`useLocaleActions`) | one `askingX` state and its settle | which actions ask first | no | flat |
| 2 | Row (`LocaleActions`) | mount a `ConfirmDialog` for `askingX`; add `\|\| askingX` to More's render rule | that More must outlive every open dialog | no | flat (one appended clause) |
| 3 | Menu items | one item | the list of actions | no | flat |
| 4 | Words | question, consequence, confirm label | the consequence | no | flat |
| 5 | `MoreMenu` (Cancel queued only) | per-item not operable | More is not operable as a whole while `pending` | no | once |
</details>

<details><summary>Growth: a second drawer adopts the dialog, the bulk panel's drawer then `CancelViewStep`'s</summary>

| # | Part | Must change | Because it knows | Seam contract changes? | Grows with each addition? |
|---|---|---|---|---|---|
| 1 | Bulk `PanelActions` | `ConfirmDialog` instead of `Confirm`; keep its opener mounted while the dialog is open | the dialog returns focus to its opener | no | flat |
| 2 | Bulk drawer owner | nothing in the design; but it passes `close = () => setStage("closed")` (new per render) and re-renders on every list read (`useListTranslationState`) | — | no | — (finding 1 applies to it unchanged) |
| 3 | Guard list (D9 rule 7) | shrink | — | no | flat |
</details>

<details><summary>Growth: a new popover kind, a select then a tooltip</summary>

| # | Part | Must change | Because it knows | Seam contract changes? | Grows with each addition? |
|---|---|---|---|---|---|
| 1 | The new part | nothing about Escape: Radix marks it; D9 rule 4 forbids `stopPropagation` | — | no | flat |
</details>

<details><summary>Growth: a second dialog kind inside a drawer, a "choose" dialog then one in the bulk list</summary>

| # | Part | Must change | Because it knows | Seam contract changes? | Grows with each addition? |
|---|---|---|---|---|---|
| 1 | New shared part | its own `window` capture listener, or `ConfirmDialog` grows a cancel label | `ConfirmDialog` hard-codes "Keep" and `alertdialog` | no | flat |
| 2 | Guard rules 4–6 | name the new file | the rules list allowed files by name | no | flat (append) |
</details>

### Next

`/sp-architect` on `2026-12-08-the-panel-on-shared-parts`: reopens D4 for finding 1 (`SideDrawer` focuses its panel once per opening; two step-5 tests gain focus assertions) and finding 2 (whether the dialog shows a blocked reason as visible text). Findings 3, 4 and 6 are build-time notes for step 5's contract; finding 5 is a note for a future row action. Step 1 does not depend on any of them.
