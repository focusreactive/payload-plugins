## Task — the rights follow the signed-in user

Requirements: 2026-12-11-the-rights-follow-the-signed-in-user.task.md

Prior art: `2026-12-10-the-controls-match-the-users-rights.design.md` (D2) introduced the sign-in refresh (commit d607cc03d). That hook reads presence only, on purpose. This task reverses that choice; the existing hook test that forbids reading an id or using the bulk-selection owner key states the old rule and is replaced. Nothing in `git log` or `docs/plans/` shipped this change.

### Task restatement

The admin draws its controls from two rights the server computes once, when it renders the root layout. The browser refreshes them only when the client user goes from nobody to somebody, so it misses a server render made without the session while the browser is signed in, and it keeps the previous user's rights after a sign-out. The rights shown must be the rights of the user the browser is signed in as. The server will say which user its rights were computed for; the client compares that with Payload's client user and asks the server to render again when they differ, at most once per client user.

### What already exists

- Platform: `router.refresh()` is the only way to re-run the root layout; no endpoint is wanted (R10).
- Installed: Payload's `useAuth().user` is the client user (already read by the hook). Payload's server user (`AuthStrategyResult["user"]`) carries `collection` and `id`.
- Project: `panelPrincipal(panel, collaborators)` returns the user the gates were asked for and is memoised per render, so calling it again from the provider costs no second authentication. `ownerOf` in `CacheProvider.tsx` already names a client user as `collection:id`. No other function names a user this way (`server/shared/payload/identityOf.ts` builds an attributable requester for writes, a different job).
- Verdict: reuse both; the only new code is moving the naming function to one shared place and the comparison in the hook.

### Decisions

D1. One shared pure function `userKey(user)` in `src/types/wire/userKey.ts`, moved from `ownerOf` in `CacheProvider.tsx` without changing its result (null without an id, `collection:id`, or the bare id when the collection is not a string). Chosen: the server provider and the client both import it, so the two sides cannot disagree. Rejected: a second naming function on the server (a mismatch would only show as a capped refresh and a missing control); rejected: leaving `ownerOf` private and comparing ids only (two auth collections can share an id). Constraint: the client layers allow a client file to import values from `types/wire`, and a `.server.tsx` boundary file may import it too. Two callers: the server provider and the client (hook and selection provider).

D2. The identity travels as a separate prop `rightsFor: string | null` on the client provider, not inside `TranslateKitConfig` or `UserRights`. Chosen: only the provider's hook reads it; the components read `useTranslateKitConfig()` and never need it, and `UserRights` is built by hand in many tests. Rejected: a field in `rights` (rights flags and their owner always set together, but a flag type that also carries an id changes every reader and every test double). The shape check fired (a field always set together with another) and the two shapes were compared. The prop is required, not optional, so a provider without it fails to compile.

D3. The server provider calls `panelPrincipal(panel, collaborators)` and passes `userKey(principal)` as `rightsFor` (null when nobody). Rejected: reading the user inside `holdsGateInPanel`, which would widen its return type for one caller. Constraint: the provider already holds the same `panel` and `collaborators`, and the principal is memoised per render.

D4. The hook `useRefreshOnSignIn(queryClient, rightsFor)` compares `rightsFor` with the client key. The client key is null when `useAuth().user` is absent, `userKey(user)` when it has an id, and a named constant for a signed-in user without an id. The hook keeps one ref, `asked`, holding the client key it last asked for:
  - client key equals `rightsFor`: nothing to do, and `asked` is cleared (so the same user can sign in again after a sign-out that agreed);
  - otherwise, when `asked` differs from the client key: set `asked`, call `router.refresh()`.
  The effect depends on the client key and `rightsFor`, so a token refresh (same key) does not run it. Chosen over the none-to-user ref (misses the stale-server cases) and over a refresh keyed only on the client key (would refresh on every mount that agrees). Constraint: R4 requires one refresh per client key; a signed-in user without an id has a key no server identity equals, so the cap is what stops the loop (AC4, AC10).

D5. The reset of document reads stays: when nobody is signed in the hook resets the document reads in its own effect, keyed on whether a user is present (unchanged behaviour, R9).

D6. `SelectionProvider` and `useLastSignedInUserId` keep their behaviour and import `userKey` instead of the local `ownerOf`.

D7. The README is not edited (R11); the proposed text is in the task definition's last section and goes into the final report.

New surface: `userKey` (two callers named in D1) and the prop `rightsFor` (D2). Not exported from `src/index.ts`. A written contract is owed by `userKey` (equal string on both sides, null without an id) and by the hook (the rule in D4); both are covered by criteria. Escalation to a design pass: no — one package, no new seam, no data-model change; the change stays inside the admin cache provider and one wire helper.

### Acceptance criteria

All commands run from `packages/payload-plugin-translator`.

| AC | Covers | Criterion | How it is checked | Passes when |
|---|---|---|---|---|
| AC1 | R1, R3 | Rights for nobody (`rightsFor` null), client user set when the hook mounts: `router.refresh()` is called once | `bunx vitest run src/client/app/cache/__tests__/useRefreshOnSignIn.test.tsx` | exit 0, the case runs |
| AC2 | R2 | The server provider passes `rightsFor` equal to `userKey` of the user its gates were asked for (`users:u1` for the double), and null when nobody is signed in | `bunx vitest run src/client/app/cache/__tests__/CacheProvider.server.test.tsx` | exit 0, both cases run |
| AC3 | R3, R6 | Rights for user A, client user becomes B: one refresh | hook test file | exit 0, the case runs |
| AC4 | R4 | Client user stays one the server never recognises after a refresh (`rightsFor` unchanged, re-render): no second refresh; and after that user signs out and in again with `rightsFor` still null, one refresh again | hook test file | exit 0, both cases run |
| AC5 | R5 | `rightsFor` null, client user goes from none to user 7: one refresh | hook test file | exit 0 |
| AC6 | R7 | `rightsFor` for user 7, client user becomes none: one refresh and the document reads are reset | hook test file | exit 0 |
| AC7 | R8 | `rightsFor` for user 7: a new object for the same user, or a mount where the client key equals `rightsFor`, calls no refresh | hook test file | exit 0 |
| AC8 | R9 | A sign-out resets the document reads and leaves the other reads | hook test file, the existing case kept | exit 0 |
| AC9 | R1, R5, R6, R7 | In `apps/dev` (after rebuilding the plugin `dist`): a cross-site navigation to the Header global shows the `announcement` translate control without a reload; login through the form still does; logout then login as another user shows that user's rights | walk in the browser | observed; otherwise recorded not-verified |
| AC10 | R4 | A client user object with no id causes exactly one refresh, not a loop, while it stays | hook test file | exit 0 |
| AC11 | R10 | The change registers no new route | `git diff --stat` and `git diff -- src/plugin.ts src/server` show no new route or endpoint file | no added route |
| AC12 | R11 | `README.md` is unchanged | `git diff --stat -- README.md` | empty output |
| AC13 | R2, R3 | `userKey` returns null without an id, `collection:id` for a string collection, the bare id otherwise, and the same string for a server user and a client user of the same account | `bunx vitest run src/types/wire/__tests__/userKey.test.ts` | exit 0, the cases run |
| AC14 | R4, R8 | The bulk selection still keys by the last signed-in user (behaviour kept) | `bunx vitest run src/client/app/cache` | exit 0, the existing selection tests green |
| AC15 | — | No new type or lint errors in changed files | `bun run check-types` and `bun run lint` | no error naming a changed file |

### Pre-flight

Run on the untouched tree on 2026-12-11.

- AC1, AC3, AC4, AC5 (stale-server part), AC6, AC10 (as stated), AC13: the cases do not exist yet and `userKey` does not exist; they fail now by absence — change.
- AC2: `bunx vitest run .../CacheProvider.server.test.tsx` passes today, but no case asserts `rightsFor`; the new cases fail now — change.
- AC5 (none to user 7 with null identity), AC7, AC8: the existing hook cases pass today (6 files, 29 tests green under `src/client/app/cache`) — invariant. AC7's mount case with equal identity is new and fails now.
- AC9: needs the running sandbox and a cross-site navigation; not run in pre-flight — not-verified until the walk.
- AC11, AC12: `git diff --stat -- README.md` is empty today and the diff holds no route — invariant.
- AC14: `bunx vitest run src/client/app/cache` — 6 files, 29 tests passed — invariant.
- AC15: not run in pre-flight; both commands are run at the end and compared with their output before the change.

### Risk notes

- Risk: low. One package, a client hook and a server provider; no data, no access decision (the identity is a display aid and the routes keep refusing on their own). Existing tests cover the area. Seam checked: the server and client keys must be equal strings for one account; D1 and AC13 guard it, and R4 caps the damage if they are not.
- Size: normal — the unit owes callers a written contract (the key function and the hook rule) and a new prop crosses the server-to-client boundary.
- The existing hook test is replaced, not edited: its two cases ("logs out and the same user logs in again refreshes once" and "reads no id and does not use the owner key") state the old rule. Under the new rule a same-user logout and login whose rights already follow that user refreshes once (the logout) and the login agrees without a refresh only when the server's answer arrived in between; the new test states this case from the contract.
- Existing tests that build the client provider (`CacheProvider.test.tsx`, `theNewUserNeverSeesThePreviousUsersRun.test.tsx`, `BulkSelectionUser.test.tsx`) must pass the new required prop.
- Tests are written from this contract and shown red before the code. The browser walk needs a rebuilt `dist` before `apps/dev`.

### Open questions

None. The five questions of the definition are answered above: sign-out refreshes once (D4), a user without an id refreshes once (D4, AC10), the identity is a separate prop (D2), one shared naming function (D1), and a same-user return after the rights already follow it needs no refresh (D4, the comparison is by key).

### Decisions by the owner

2026-12-11 — approved by the owner: build as written.
