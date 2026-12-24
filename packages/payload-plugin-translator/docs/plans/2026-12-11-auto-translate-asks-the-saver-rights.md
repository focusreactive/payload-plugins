# Auto-translate asks the saver's rights again

Source: 2026-12-11-auto-translate-asks-the-saver-rights.source.local.md
Task note it grew from: 2026-12-11-auto-translate-asks-the-saver-rights.task.md
Next: sp-architect

## Problem statement

Since 2.0.0 every save that changes the default locale's translatable content queues a paid translation run, whoever saved. A save with no user (seed, script, Local API call) queues one too, and a publish by anyone makes the run publish. In 1.0.1 only a save by an admin-panel user who held the `translate` right queued a run. The fix restores that gate for auto-translate without touching the routes.

## Findings from the code (verified at HEAD)

- 1.0.1 `AutoTranslateEnqueue.hook.ts` took the requester from the shared guard (`principalOf`, panel only) and `holds(access.translate, req)`; no user or no right returned no requester and queued nothing. That came with the shared guard (#295). The 2.0 line rolled the guard back for its own access layer and rewrote the hook; `enqueueAfterSave.ts` now queues for any identity, `requesterOf(identity)` being `null` for no user. No single commit that dropped it was found (`git log -S"holds(access.translate"` shows only #295); the cause is the guard rollback plus the rewrite, with no decision record.
- The run already acts as the saver when a requester is recorded: `translator-runs` stores `requesterId` and `requesterCollection`; the worker (`wireTranslateRunner.ts`) rebuilds the user, throws `RequesterMissing` if the user is gone, reads with that user (`fetchDocumentLocale`) and asks the collection's `update` rule before each write (`targetDocument.ts`). With a null requester it asks nothing. So R4 and the "user is gone / lost the document right" half of R7 hold today; what is missing is the save-time ask and the null-requester case.
- Nothing asks the `translate` gate or `publish` right at save time. `publishOnTranslation` is set from the saved document's `_status` alone (`AutoTranslate.policy.ts`).
- The enqueue route asks `mayPublish` only when the body asks to publish (`enqueue-translation/handler.ts`). `translate` is `pluginConfig.access.translate` (required). `publish` belongs to `documentTranslation({ access })`, reachable only through `ctx.rightCheck(PUBLISH)` inside that module. `configureAutoTranslate` is wired in `plugin.ts` outside modules and gets neither gate: this is the seam to design.
- Gates are asked through `holdsGate(gate, req)` with `channelOf(req.user?._strategy)`; it swallows a throwing gate and logs, so a throw cannot roll back the save.
- `docs/DEPRECATIONS.md` ("An actor we cannot name...") pins that a request with no user is trusted, for in-process callers. This change reverses that for auto-translate only; the routes keep it.
- `types/TranslatorAccess.types.ts` states "A right is asked when the request is made, not when queued work runs." R7 as written conflicts with it for the two gates (see Q3).

## Codebase map

- `src/server/modules/auto-translate/`: `enqueueAfterSave.ts` (single place both hooks call; the change lands here), `AutoTranslateEnqueue.hook.ts`, `AutoTranslateGlobal.hook.ts`, `AutoTranslate.wiring.ts` (`configureAutoTranslate(source, fingerprintOf, taskRunnerFactory, runRecordStoreFactory)` gets no access), `AutoTranslate.policy.ts` (`buildAutoTranslateTasks` sets `publishOnTranslation`), tests in `__tests__/` (`AutoTranslateEnqueue.identity.test.ts` pins today's null-requester behaviour and will need rewriting).
- `src/server/shared/access/`: `holdsGate.ts`, `channelOf.ts`, `authorised.ts` (`authorisedByTheSave`), `permission.ts` (`rebuildRequester`, `mayWrite`, `checkTranslationPermission`).
- `src/server/shared/payload/identityOf.ts`: `identityOf`, `requesterOf`.
- `src/server/modules/plugin-config/` (`moduleContextFor.ts` `rightCheck`, `rights.ts`, `RightTable.ts`), `src/composition/modules/documentTranslation.ts` (PUBLISH, where `mayPublish` is built), `src/plugin.ts` ~l.293 (wiring).
- Run side: `src/server/features/translate-document/` (`wireTranslateRunner.ts`, `targetDocument.ts`, `translateDocument.ts` `publishIfAsked`), `src/server/modules/runs/RunRecord.*`.
- Reuse: the enqueue handler's route-side ask (`features/enqueue-translation/handler.ts`).
- Docs to update: `README.md` (auto-translate section, l.~108), `docs/UPGRADING.md` l.253-259, `docs/DEPRECATIONS.md` (new entry, and the pinned no-user note), `docs/CONFIGURATION.md` if it describes auto-translate.
- Integration: `apps/dev/src/payload.config.ts` (withAutoTranslate on Articles, Playground, Header), `apps/dev/src/integration/translator/auto-translate*.int.test.ts` and `global-auto-translate*.int.test.ts` (save without a user today; they must now save as a user).
- Prior art: 1.0.1 hook (above); `docs/plans/2026-12-11-the-rights-follow-the-signed-in-user*.md` and `2026-12-10-the-controls-match-the-users-rights.*` (rights model for the panel); `2026-09-14-auto-translate-in-the-triggering-transaction.task.md`. Not re-read in depth.

## External dependencies

None. Payload's access evaluation is already used the same way in `permission.ts`.

## Requirements

- R1 (in) A save queues a run only when the saver passes the `translate` gate, asked with the saver's request and the channel it came through.
- R2 (in) A save with no user queues nothing; the skip is logged once.
- R3 (in) There is no option to opt back in for no-user saves; a no-user save queues nothing, always.
- R4 (in) The run reads and writes as the saver, access control on. Holds today for a recorded requester; the change keeps it and pins it by test.
- R5 (in) A run queued by a publish publishes only when the saver passes the `publish` right of `documentTranslation({ access })`; otherwise the translation is a draft.
- R6 (in) When `documentTranslation` is not configured, no publish right can be shown, so the run writes a draft.
- R7 (in) When the job runs, only what the run already asks is asked again: the saver still exists and the document `update` rule allows the write. `translate` and `publish` are decided once at save time, and the publish decision is recorded in the run.
- R8 (in) The same rules for a global saved with auto-translate.
- R9 (in) A refused save never fails or rolls back the editor's save; the skip is logged once.
- R10 (in) `README.md`, `docs/UPGRADING.md` and `docs/DEPRECATIONS.md` describe the new behaviour.
- R13 (in) The docs say how a script gets auto-translate: save as a dedicated user of the admin auth collection (for example an "import-bot") whose role passes `translate` (and `publish` for published translations), passing `user` to the Local API or using that user's API key over REST. The README states this next to the "no user, nothing" rule; UPGRADING warns that scripts saving without a user stop getting translations.
- R11 (out) [inferred] The HTTP routes keep trusting a request with no user. Rests on: the `DEPRECATIONS.md` entry pins that for in-process callers and the task names only auto-translate.
- R12 (out) [inferred] No change to how a run is queued, debounced or written for a permitted saver. Rests on: the task restores a gate and names no other behaviour.

Non-functional scan: performance, relevant, the gate is asked once per save, not once per locale, and only after the cheap checks (changed content, targets) pass; security, relevant, it is the point of the change; accessibility, N/A; i18n, N/A (target locales unchanged); observability, relevant, each refusal logs once with the document fields.

## Acceptance criteria

| AC | Covers | Criterion | How it is checked |
|---|---|---|---|
| AC1 | R1 | Given a saver whose `translate` gate returns true, a content-changing save queues the run; with false, nothing is queued and the save succeeds | unit test on the hook with a stub gate |
| AC2 | R1 | The gate is called with the hook's `req` and the channel derived from `req.user._strategy` | unit test, spy on the gate |
| AC3 | R2, R9 | Given no user, nothing is queued, one warning is logged, the save does not throw | unit test; apps/dev integration: seed run queues nothing |
| AC4 | R1 | A user of another auth collection is queued only if the host's gate says so (the gate sees `req.user.collection`) | unit test with a gate reading the collection |
| AC5 | R9 | A throwing gate or an unnameable user queues nothing, logs once, and the save commits | unit test, transaction test next to `AutoTranslateEnqueue.transaction.test.ts` |
| AC6 | R5 | Given a publish by a saver with the `publish` right, the queued run has `publishOnTranslation: true`; without it, false; the value is stored in the run record | unit test |
| AC7 | R4 | A queued run's reads and writes use the saver (access on): a field the saver cannot read is not translated, a target the saver cannot update is refused | integration test in apps/dev |
| AC8 | R7 | A saver deleted before the job runs: nothing written, run recorded as failed with `RequesterMissing` | unit/integration test |
| AC9 | R7 | A saver who lost update rights on the document before the job runs: nothing written. A saver who lost `translate` or `publish` after the save does not stop the already queued run, and the run keeps the publish decision made at save time | integration test |
| AC10 | R8 | AC1, AC3, AC6 hold for a global saved with auto-translate | unit tests on `AutoTranslateGlobal.hook` |
| AC11 | R3, R6 | A no-user save queues nothing and `withAutoTranslate` has no option to change that; with no `documentTranslation` configured, a publish save queues a run with `publishOnTranslation: false` | unit test per decision; type check that no such option exists |
| AC12 | R10, R13 | The three docs state the new behaviour, the README states the dedicated-user route next to the no-user rule, UPGRADING warns that scripts saving without a user stop getting translations, and `DEPRECATIONS.md` no longer says auto-translate trusts a no-user save | doc review; `bun run lint` |
| AC13 | R1-R9 | `apps/dev`: a save as a user without `translate` queues nothing; a publish by an editor without `publish` leaves the translation a draft | walked in the running app |

## Open questions

1. **No-user opt-in** *[resolved]* — no opt-in in this change; see Decisions by the owner.
2. **Publish right without `documentTranslation`** *[resolved]* — the run writes a draft.
3. **Which rights are asked again at job time** *[resolved]* — only what the run already asks; `translate` and `publish` once at save time.
4. **How the gates reach auto-translate** *[non-blocking]* — `configureAutoTranslate` is wired outside the modules; `translate` is in `access`, `publish` only inside `documentTranslation`. A design question for `/sp-architect`, not for the owner. Also open for design: where the save-time publish decision is recorded in the run (`publishOnTranslation` is the existing field).
5. **Existing integration tests save with no user** *[non-blocking]* — they must switch to a signed-in user; expected, listed so it is not read as a regression.
6. **Release type** *[non-blocking]* — `fix(translator)`, patch on 2.0.x, confirmed by the owner; UPGRADING warns about the lost no-user translations.

## Decisions by the owner

- 2026-12-11 — decided by the owner: no opt-in for no-user saves in this change, because it keeps the release a patch; scripts use a dedicated user whose role passes `translate` (and `publish`), as documented in README and UPGRADING.
- 2026-12-11 — decided by the owner: without `documentTranslation` the run writes a draft, since no publish right can be shown.
- 2026-12-11 — decided by the owner: at job time only the existing checks run (user exists, document `update` rule); `translate` and `publish` are decided at save time and the publish decision is stored in the run, because rights are asked when the request is made.

## Risks and constraints

- Reversal of a pinned decision (no-user trusted) for auto-translate; documented in DEPRECATIONS.
- The hook runs inside the editor's save transaction: no throw, no slow host call beyond one gate call.
- Host gates written for routes may read `req.body`/`req.query` that a save request does not carry; verify against `a-gate-has-its-own-request.int.test.ts` before assuming the save `req` is safe to pass.
- Each public option added needs `@since` and a README note (package CLAUDE.md).

## Readiness

Unresolved blocking questions: 0. IN requirements with no criterion: 0. Still soft: whether the gates are safe to ask with a save-time `req` (risk above).

## Suggested next step

Ready for `/sp-architect`: the seam (how `translate` and `publish` reach `enqueueAfterSave` from a module-less wiring, and where the save-time publish decision is recorded in the run) is a design question. Likely vectors: `security` (who may queue and publish), `contract` (the gate called with a save request, the recorded `publishOnTranslation`), `concurrency` (a right lost between save and job, now decided: not re-asked).
