# Task — the rights follow the signed-in user

Source: 2026-12-11-the-rights-follow-the-signed-in-user.source.local.md

Prior art: `./2026-12-10-the-controls-match-the-users-rights.design.md` (D2) and its seam walk introduced the sign-in refresh (commit d607cc03d, hook `useRefreshOnSignIn`). That hook reads presence only, on purpose; this task changes that, so the existing test that forbids the hook from reading an id or using the owner key is superseded (see Risks). No earlier attempt at this defect found in `docs/plans/` or `git log`.

## Problem Statement

The admin draws the per-field and panel controls from two rights (`translate`, `manageJobs`) that the server computes once, when it renders the root admin layout, and hands to the client provider. Client navigation does not re-render that layout, so the rights are only as fresh as the last server render. The hook meant to refresh them watches for the signed-in user going from nobody to somebody in the browser. It misses the case where the server rendered without a user while the browser already has one (a navigation that arrives from another site is not given the session cookie, so the server sees nobody and Payload redirects to the login view, which signs the user in on the client and sends them back). Then the rights stay false and the controls never appear until a full reload. The reverse also happens: after a sign-out the rights of the previous user remain. The underlying need: the rights shown must always be the rights of the user the browser is signed in as.

## Codebase map (all under `packages/payload-plugin-translator/src`)

- `client/app/cache/useRefreshOnSignIn.ts` — the hook to fix: tracks none-to-user in a ref, calls `router.refresh()`, and resets the document reads in the query cache when nobody is signed in.
- `client/app/cache/CacheProvider.server.tsx` — computes `rights` through `holdsGateInPanel`; the user comes from `panelPrincipal` (memoised per render in `server/shared/access/panelPrincipal.ts`, not exposed to the provider today). Renders the client provider.
- `client/app/cache/CacheProvider.tsx` — client provider; has `ownerOf(user)` (`collection:id`, or the bare id when the collection is not a string; null without an id), `useLastSignedInUserId`, and calls the hook.
- `types/wire/TranslateKitConfig.ts`, `types/wire/UserRights.types.ts` — the wire shape that carries `rights`.
- Tests: `client/app/cache/__tests__/useRefreshOnSignIn.test.tsx`, `CacheProvider.server.test.tsx`, `CacheProvider.test.tsx`, `theNewUserNeverSeesThePreviousUsersRun.test.tsx`; server doubles in `server/shared/access/__tests__/panelDoubles.ts`.
- Reuse: `ownerOf` already names a user the way the design wants; the server's user object carries `collection` and `id`, so one shared function could name both sides.

## External dependencies

- Payload `useAuth` (client user; installed `@payloadcms/ui`) and Next `router.refresh()` — existing integration in the same hook; behaviour of the login-form path (refresh lands before the redirect) was observed in the browser. A cross-site navigation reaching the server without a session cookie rests on Payload's cookie extraction refusing it when the origin check fails (`payload/dist/auth/extractJWT.js:26-37`, read during the investigation).

## Requirements

- R1 (in) After a navigation that reaches the server without the session but with the browser signed in, the rights become those of the signed-in user without a full reload.
- R2 (in) The server tells the client which user its rights were computed for (nobody, or one user identified by auth collection and id) together with the rights.
- R3 (in) The client asks the server to recompute the rights whenever Payload's client user differs from the user the rights were computed for.
- R4 (in) For one value of the client user the client asks at most once, so a user the server never recognises cannot cause a loop of refreshes.
- R5 (in) Signing in through the login form keeps working: the rights are those of the new user before the redirect lands.
- R6 (in) Switching from user A to user B in one tab recomputes the rights for B.
- R7 (in) After a sign-out the rights of the signed-out user are replaced by the rights of nobody.
- R8 (in) A token refresh (same user, new object) and a full load that agrees with the server cause no refresh.
- R9 (in) The query cache still forgets document reads when nobody is signed in.
- R10 (in) No new endpoint; the existing server render is the only source of rights.
- R11 (in) [inferred] The package README is not edited by this task; the text that would change is proposed in the final report — rests on: the owner's instruction that README is theirs and the request saying "proposed as text only".
- R12 (out) Reading rights over an endpoint, or changing how the server decides a right.
- R13 (out) Detecting a user switched in another tab (the user in this tab does not change).

## Acceptance Criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1, R3 | Given the server rendered rights for nobody and the client user is set when the hook mounts, then `router.refresh()` is called once | hook test |
| AC2 | R2 | The provider's server component passes the identity of the user its gates were asked for (`collection:id`), and a null identity when nobody is signed in | server provider test |
| AC3 | R3, R6 | Given rights computed for user A and the client user becomes B, one refresh is called | hook test |
| AC4 | R4 | Given the client user stays one the server's identity does not match after a refresh, no second refresh is called while that client user is unchanged | hook test |
| AC5 | R5 | Given rights for nobody and the client user goes from none to user 7, one refresh is called | hook test |
| AC6 | R7 | Given rights for user 7 and the client user becomes none, one refresh is called and the document reads are reset | hook test |
| AC7 | R8 | Given rights for user 7, a new object for the same user, or a mount where the client user equals the identity, calls no refresh | hook test |
| AC8 | R9 | A sign-out resets the document reads and leaves the other reads | hook test (existing) |
| AC9 | R1, R5, R6, R7 | In `apps/dev`, a cross-site navigation to the Header global shows the `announcement` translate control without a reload; login via the form still does; logout then login as another user shows that user's rights | walk in the browser |
| AC10 | R4 | Given a client user object with no id, the hook does not refresh in a loop | hook test |
| AC11 | R10 | The change adds no route to the plugin's registered routes | review of the diff (`git diff` shows no new endpoint) |
| AC12 | R11 | `README.md` is unchanged in the diff; the proposed text is in the report | `git diff --stat` |

## Non-functional scan

- Performance: relevant — one extra server render per mismatch; bounded by R4.
- Security / access control: relevant — the identity is a display aid; routes keep refusing on their own, a wrong identity cannot grant anything. The identity is sent to the browser that already holds that user.
- Accessibility: N/A.
- i18n: N/A.
- Observability: N/A.

## Open Questions

1. **Refresh on sign-out** *[non-blocking]* — by the approved rule, sign-out (client none, identity a user) refreshes once. Recommended: yes, that is what fixes R7; the refresh goes to the login view. Matters because: an extra render on logout.
2. **A client user without an id** *[non-blocking]* — `ownerOf` reads it as nobody, so it would equal an identity of nobody and never refresh. Recommended: treat "signed in without id" as a distinct value so it refreshes once, as the existing test requires. Matters because: the existing test "refreshes for a user object that carries no id".
3. **Where the identity travels** *[non-blocking]* — on the wire config next to `rights`, or as a separate provider prop. Recommended: decided in the task contract, not here. Matters because: `TranslateKitConfig` is a shared wire type.
4. **One naming function for both sides** *[non-blocking]* — the server user and the client user must produce the same string. Recommended: one shared pure function. Matters because: a mismatch would refresh forever (capped by R4) and show nothing wrong.
5. **Same user back after logout** *[non-blocking]* — with rights kept for user 7 after logout (before the logout refresh lands), signing in as 7 needs no refresh. Recommended: accept; the comparison is by identity. Matters because: the existing test "logs out and the same user logs in again" expects one refresh and will change.

## Risks & Constraints

- `useRefreshOnSignIn.test.tsx` forbids the hook from reading an id or using `ownerOf`; this task reverses that and must replace that test with one that states the new rule.
- Tests must be written from the contract and shown red first; the walk in the browser (AC9) needs a rebuilt `dist` before `apps/dev`.
- The hook must not loop: the guard in R4 is the only protection against a user the server cannot see on a same-origin refresh.
- Do not touch `README.md`; do not commit or stage.

## Readiness

Unresolved `[blocking]` questions: 0. IN requirements with no criterion: 0.

## Suggested Next Step

Ready for `/sp-task`. Likely vector hint: `ui-state` (where a client value lives, a refresh keyed by the client user); structure otherwise.

Next: sp-task

## Proposed README text (for the owner, not applied)

None needed unless the README describes the sign-in refresh: it does not mention it today (searched for "sign" and "refresh"). The owner decides whether the behaviour deserves a line.
