## Seam trace — the admin controls match the user's rights

Round 2 — re-trace of revision 2 (D2 and D4 re-decided, D5 extended with `queuedAt` on the failed bar state, build steps 2 and 5 amended)

Source: `2026-12-10-the-controls-match-the-users-rights.design.md` (revision 2), with the code it names read for interfaces only
Saved: `docs/plans/2026-12-10-the-controls-match-the-users-rights.seam-trace.md`
Model: 17 parts · 17 seams (6 global) · 8 shared values (round 1's model, with the changes below)
Confirmed by: NOBODY. 2 assumptions carried, listed under Open questions
Lenses: ui-state, security, concurrency (the revised decisions are about how long a value lives and what the screen shows after a refusal) · stack packs: nextjs (advisory)
Runs: runtime + growth
Scenarios: 4 traced (the scenarios behind round-1 findings 2, 3 and 4, plus one new one through the refusal's key) · kinds skipped: growth-only kinds, unchanged since round 1
Growth axes: unchanged since round 1, except one row added to A2 (below)
Breaker: 6 breaks returned · 2 admitted (merged into finding 1) · 4 dropped (listed below)

### Round-1 findings

| # | Round-1 finding | Now |
|---|---|---|
| 1 | Retry, Run now and Cancel act on the newest run at press time, not the run shown | still open — owner note (design open question 9); the D4 sentence now counts it as "this document's runs changed", which is true |
| 2 | logout and login as the same user keeps the earlier session's flags | closed by D2 (sign-in trigger on presence, not id) — trace R1 |
| 3 | two of the four 403 causes got a sentence naming the wrong cause | closed by D4 (sentences that hold for every cause) — trace R2 |
| 4 | the refusal outlives its run and hides the run's own failure | closed for the cases traced by D4 (key per run, refusal on its own line) — trace R3; the key mechanism has a new gap, finding 1 below |
| 5 | the D1 parity test does not see the wiring | closed by the amended D1 guard and build step 2 (built through `createTranslationRoutes`) |
| 6 | a per-locale run control is invasive across the read | still open — owner note (D1's reversibility line now says so) |
| 7 | the per-user flag list is kept in two or three places | closed by build step 5 (`rightGates` typed from the keys of `UserRights`) |

### The model — what changed since round 1

Round 1's five tables stand except for these rows.

**Parts, added or changed**

| Part | Responsibility | Runs |
|---|---|---|
| P16 Sign-in refresh (`useRefreshOnSignIn`, new) | `wasSignedOut = ref(user == null)` at mount; when `signedIn` becomes true and `wasSignedOut` is true, calls `router.refresh()` once; then `wasSignedOut = !signedIn`; reads presence only | browser, inside P4 |
| P17 Auth state (`useAuth`, Payload) | starts from the server's user at a full load; `null` on logout, failed token refresh, inactivity; a token refresh gives a new object with the same id; the login form calls `setUser(data)` then `router.push`; logout is `router.push(loginRoute)` (soft) | browser, third party |
| P13a Run commands (`useRunCommands`, changed) | takes `bar`; holds `useActionError`'s `error` (a new `Error` per failure, cleared when the next command starts); private anchor `{ error, key }` re-adopted during render whenever `error !== anchor.error`; returns the error only while `keyOf(bar) === anchor.key` | browser |
| P13b Run bar (changed) | `BarLine` shows only the state's text; `RunBar` draws the returned refusal as its own `role="alert"` line first, and alone where the state draws nothing | browser |

`keyOf`: queued or translating → `live:<queuedAt>`; failed → `failed:<queuedAt>`; unread → `unread`; loading → `loading`; every idle kind (including `no-right` and `nothing-joinable`) → `idle`.

**Seams, added**

| # | From → To | What crosses | Kind |
|---|---|---|---|
| S16 | P17 → P16 | `user: ClientUser \| null` | → (render) |
| S17 | P16 → P2 | `router.refresh()` | ⇥ re-renders the root layout with the cookie of that moment |
| S18 | P12 → P13a | `bar` derived from the read; the error is set after the mutation's refetch is in the cache | → (render) |

**State, added or changed**

| Value | Owner | Readers | Lives | Reader learns of a change |
|---|---|---|---|---|
| `rights` | P2 | P5 | P4 context | full load, or the refresh P16 fires on every sign-in |
| refusal and its anchor | P13a | P13b | component state above `RunBar` | cleared only by the next command; visibility derived from key equality |
| `mayAct` (unchanged owner) | P7 | P13 | P12 query cache, key `document(collection, id)` — no user in the key; `staleTime` 30 s, `gcTime` 10 min, one `QueryClient` per provider mount, kept across a soft sign-out and sign-in | poll while live, focus, any mutation, mount when stale |

**Promises, added or changed**

| Seam | Provider guarantees | Consumer assumes |
|---|---|---|
| S16 | the transitions listed under P17 | every sign-in is a null → user move it sees while mounted |
| S17 | the root layout is rendered again for the request's cookie | the refresh sees the new session cookie |
| S18 | the first render that sees the error already holds the refetched read (pinned by a D4 test) | the anchored key names the run the refusal was about, and the refusal is "cleared by the next command or when that key changes" |
| S6 (changed reader) | `mayAct` for the user who sent the read | the cached `mayAct` is for the user signed in now |

**Growth:** A2 (run control) gains one row: a per-locale refusal needs a key per locale, since `keyOf` names one run per document. Its class stays `invasive`. A1 and A3 unchanged since round 1.

**Smells:** unchanged since round 1; finding 7 of round 1 is closed by build step 5.

### Your worry

None given. The architect's concern for this round — that the revised D2 and D4 close round-1 findings 2, 3 and 4 — holds under R1, R2 and R3; the new findings are in mechanisms the revision introduced or touched.

### Findings

#### 1. mismatch — a refusal comes back, unprompted, when the bar returns to the key it was raised on

Seam: run commands → run bar (S18) · Scenario: R4, steps 3–6
At that step: anchor `{ E1, live:10:00 }` from users:9's refused Run now on users:1's `h3 { queuedAt: 10:00 }`; `h3` fails → `failed:10:00`, refusal hidden; users:1 presses Retry, which re-runs the same row (the run route calls `runner.run(handle)` on the existing run; `queuedAt` is set only at enqueue, `recordThenNotify.ts:66`) → users:9's next read gives `live:10:00` → `keyOf(bar) === anchor.key` again.
Guarantee: "returns the error only while `keyOf(bar) === anchor.key`" · Assumption (D4, UI state): "tied to the run it was raised on … and cleared by the next command or when that key changes"
Consequence: users:9, who pressed nothing for ten minutes, gets "The server did not run this translation…" announced again as a `role="alert"` above another user's retried run. The same happens with `idle`, which every idle kind shares: a read-only user's "You may not change this document, so nothing was queued." hides while an editor's run is live and comes back when the document is idle again; a Retry refusal on `failed:Q` comes back after an owner's Retry fails again (`failed:Q → live:Q → failed:Q`, breaker B1); and an `unread` anchor (a revoked `translate`, later granted again) comes back on any later read that fails, a network error included, as "The server did not run this translation…" drawn alone (breaker B2b). The anchor is never dropped when the key moves, so the D4 test list (live to failed, failed(q1) to failed(q2), busy to idle) all pass while this case fails.
Decision needed: none at design level if the stated invariant ("cleared … when that key changes") wins over the stated mechanism — a build-time note for step 4: the anchor is dropped on the first render whose key differs, and the tests add `live:Q → failed:Q → live:Q`, `failed:Q → live:Q → failed:Q`, `idle → live → idle` and `unread → idle → unread`. The ADR's Lifetime paragraph states the mechanism that fails, so its sentence needs correcting — `/sp-architect`, reopens D4 (the mechanism only; the decision to tie the refusal to its run stands).

#### 2. race — after a soft sign-out and sign-in as another user, the run bar draws the previous user's controls from the query cache

Seam: client read cache → run bar (S6 as read by P13), with the sign-in refresh (S17) · Scenario: R5, steps 1–5
At that step: users:7 (no `manageJobs`) reads `posts/42` at 10:00:00 → cached `run { failed, queuedAt: 09:50, mayAct: true }` (own run); logout is `router.push(loginRoute)`, a soft navigation, so the `QueryClient` in `CacheProvider` survives; users:12 (an editor without `manageJobs`) signs in at 10:00:20; P16 refreshes the layout (`rights` now for users:12) but nothing touches the query cache; users:12 opens `posts/42` at 10:00:25: the key `document(posts, 42)` holds data 25 s old, inside `staleTime` 30 s, so no refetch on mount; a failed run does not poll.
Guarantee: S6 "`mayAct` for the user who sent the read" · Assumption: "the cached `mayAct` is for the user signed in now"
Consequence: users:12 sees Retry on users:7's failed run until a window focus, a press or a reload. A press gets the run sentence, then the refetch hides the button. Past `staleTime` (up to `gcTime`, 10 min) the same appears for one round trip while the mount refetch runs. Display only — the route refuses — but it is the one per-user value the design puts in a cache keyed without a user, and D2's sign-in refresh, which exists to make the display follow a sign-in, covers `rights` and not `mayAct`. Before this design the read carried nothing per user except the `translate` gate.
Decision needed: what a sign-in asks again — does D2's trigger also drop or invalidate the document reads (still presence only, no id), or is a soft user switch accepted as a stale display bounded by the next focus or press — `/sp-architect`, reopens D2.

### Growth

| Axis | Next addition traced | Parts edited (2nd → 3rd) | Seam contracts changed | Central points edited | Class | Why |
|---|---|---|---|---|---|---|
| A1 per-user flag | unchanged since round 1 | — | — | 1 after build step 5 (`UserRights`, with `rightGates` typed from it) | registered | — |
| A2 run control | retry one locale, then per-locale Cancel | 3 → 7 (round 1's six, plus `keyOf` per locale for a per-locale refusal) | 1 → 3 | none | invasive | round-1 finding 6, still an owner note |
| A3 refusal wording | unchanged since round 1 | 2 → 2 | — | none | registered | each sentence beside its one caller |

### Model smells

Unchanged since round 1, except the central switch of round 1 (the flag list kept in two or three places) falls to one list once build step 5 types `rightGates` from `UserRights`. Below threshold: no new smell from P16 (one caller, one effect) or from the anchor (one owner, one reader).

### Seams that held

| Seam | Scenarios | Result |
|---|---|---|
| S16, S17, S3 | R1 | logout and login as the same user: null → users:7 fires one refresh; `rights.translate` is asked again; full load while signed in and a token refresh fire nothing |
| S11, S12, S18 | R2 | every 403 cause of `/run` and the cancel `refused` get a sentence that is true for that cause; the no-requester case reads "this document's runs changed", which it did |
| S18, P13b | R3 | live → failed hides the refusal and shows the failure line; busy → idle hides it; `unread` after a revoked `translate` draws it alone |

### Breaks dropped

| Break | Dropped because — the model row or trace step that stops it |
|---|---|
| B3: Cancel cancels the user's own run and is refused on another live run, and the bar says nothing was cancelled | round-1 table 1, P14: "at most one live run per document (enqueue and auto-translate refuse a busy document)", so two live runs need the non-atomic insert already listed under round 1's Not knowable |
| B4: Retry on a failed run starts a newer run the view did not show, with a 204 | round-1 finding 1, still open as an owner note (design open question 9); no new cause |
| B5a: rights change with no sign-in and the field control stays as rendered | design, Accepted deviations UI1 and D2 Consequences: "A change of rights without a sign-in stays unseen until a full load"; the routes refuse in words |
| B5b: another tab switches the user; this tab's `useAuth` never goes null, so no refresh | design, ui-state gate (d): "a sign-in in another tab is not seen here until this tab's own sign-in or a reload, and the routes still refuse"; accepted |
| B6: a refusal anchored `idle` on one document shows on another after a soft navigation | depends on whether the panel's `useRunCommands` survives a navigation between documents; moved to Not knowable |

### Open questions

1. **The refresh lands after the login form's `router.push`** (design open question 3) — scenarios: R1 · assumed: yes. The effect runs after the render that follows `setUser`, which is after `router.push` was called; the session cookie is set by the login response before `setUser`, so whichever of the refresh and the push lands first, the layout rendered by the refresh sees the new cookie. Settled by the step-5 walk.
2. **The anchor drops on a key change** — scenarios: R4 · assumed: the mechanism as written (it does not drop), which is what finding 1 traces. If the builder follows the invariant instead, finding 1 closes at step 4.

### Not knowable from the model

- Whether `router.refresh()` queued behind an in-flight `router.push` runs against the new URL or the login URL in the Next.js version the host uses. Either renders the root layout with the new cookie; it matters only if the refresh is dropped. How to settle it: the step-5 walk in `apps/dev`.
- Whether `TranslationsPanel` (and so the refusal's anchor) stays mounted across a soft navigation from one document to another. If it does, an `idle` refusal raised on one document shows on the next idle one (breaker B6), and the key needs the document too. How to settle it: a step-4 walk in `apps/dev` (Start refused, follow a link to another document with the panel open).
- Whether TanStack's observer result for the refetched read is in the render that first sees the error (D4's pinned assumption). How to settle it: the D4 `useRunCommands` test with a real `QueryClient`.

### Traces

<details><summary>R1 logout and login as the same user, no reload — round-1 finding 2</summary>

Start: users:7 loaded at 09:00 with `rights.translate: false`; the host grants `translate` at 10:00.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | P16 | mount | `user: users:7` → `wasSignedOut = false` | no refresh | S16 | — |
| 2 | P17 | logout, `router.push(loginRoute)` | `user: null` | effect: `signedIn false`, no refresh, `wasSignedOut = true` | S16 | — |
| 3 | P17 | login form: `setUser(data)`, `router.push(/admin)` | `user: users:7` | effect: `signedIn && wasSignedOut` → `router.refresh()`; `wasSignedOut = false` | S16 | refresh dropped: flags stay as rendered until a reload (design D2 Consequences) |
| 4 | P2 | root layout rendered again with the new cookie | `rights.translate: true` | P4 context updated | S17, S3 | open question 1 |
| 5 | P5 | field control drawn | — | — | S4 | — |

Variant: a token refresh (`users:7` → a new object for `users:7`) fires nothing; a full load while signed in fires nothing. Held.
</details>

<details><summary>R2 stale press on a run with no requester, and a revoked `translate` — round-1 finding 3</summary>

Start: view shows own `h4 { live:Q4, mayAct: true }`; `h4` finished; a save with no user queued `h13 { requester: null, queuedAt: Q13 }`.
1. Run now → 403 (no requester) → "The server did not run this translation: your rights or this document's runs changed since the panel last loaded." — true: the document's runs changed.
2. Refetch → `live:Q13, mayAct: false` → no buttons; anchor `{ E, live:Q13 }` → refusal line first, status line below.
Variant: `translate` revoked → Run now → 403 from the guard → same sentence, true (rights changed) → the read 403s (`retry: 0`, so at once) → `unread` → anchor `unread` → refusal drawn alone (build step 4 removes `RunBar`'s early `return null` for `unread` and `no-right`). Held.
</details>

<details><summary>R3 refusal, then the run fails; busy, then idle — round-1 finding 4</summary>

Start: users:9 read `h3 { users:1, queuedAt: 10:00, pending }` with `mayAct: true`; `manageJobs` revoked at 10:01.
1. Run now → 403 → refetch `live:10:00, mayAct: false` → anchor `{ E1, live:10:00 }`; refusal shown, status line kept.
2. 10:06 `h3` fails "quota exceeded" → `failed:10:00` ≠ anchor → refusal hidden; "Translation to German failed: quota exceeded" shown. Held.
Busy: idle view; Start → `{ queued: 0 }`, busy, empty `refused` → "The server queued nothing for this document." → refetch shows `live:Q8` → anchor `live:Q8`; the run ends → `idle` → hidden. Held.
</details>

<details><summary>R4 the run the refusal was about is retried by its owner — new</summary>

Start: as R3 after step 2: anchor `{ E1, live:10:00 }`, bar `failed:10:00`, refusal hidden.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 3 | P9 | users:1 presses Retry on `h3` | `runner.run(handle)` on the same row | `h3` running, `queuedAt: 10:00` unchanged | S11 | — |
| 4 | P12 | users:9's read refetches (focus) | `run { running, queuedAt: 10:00, mayAct: false }` | bar `translating` | S6 | — |
| 5 | P13a | `keyOf(bar) = live:10:00`; `error === anchor.error`, so no re-adoption | key equal → returns `E1` | — | S18 | — |
| 6 | P13b | draws the refusal line, `role="alert"` | "The server did not run this translation…" | shown again; announced | — | **finding 1** |

Variant `idle`: read-only users:5's Start → `refused: [42]` → anchor `idle`; an editor's run → `live:Q9`, hidden; done → `idle` → "You may not change this document, so nothing was queued." shown again.
</details>

<details><summary>R5 soft sign-out and sign-in as another user — new (D2's trigger and the query cache)</summary>

Start: users:7 reads `posts/42` at 10:00:00 → cache `run { failed, queuedAt: 09:50, mayAct: true }`.

| # | Part | Does | What crosses / changes | State after | Relies on | If that fails |
|---|---|---|---|---|---|---|
| 1 | P17 | logout, `router.push(loginRoute)` | `user: null` | `CacheProvider` stays mounted; `QueryClient` kept | S16 | — |
| 2 | P17 | users:12 logs in | `user: users:12` | P16 fires `router.refresh()` | S16 | — |
| 3 | P2 | layout rendered again | `rights` for users:12 | query cache untouched | S17 | — |
| 4 | P12 | users:12 opens `posts/42` at 10:00:25 | key `document(posts, 42)`, data 25 s old, `staleTime` 30 s → no refetch; failed → no poll | bar `failed:09:50, mayAct: true` | S6 | **finding 2** |
| 5 | P13b | draws Retry | — | Retry on another user's run until focus, press or reload | — | a press: 403, run sentence, refetch hides it |
</details>

### Next

`/sp-architect` on this slug — reopens D2 (finding 2: whether a sign-in also invalidates the document reads) and D4 (finding 1: the anchor drops when the key changes; the Lifetime mechanism sentence only). Round-1 findings 1 and 6 stay owner notes.
